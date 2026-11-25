import React, { useRef, useEffect, useState, forwardRef, useImperativeHandle, useCallback } from 'react';
import Sortable from 'sortablejs';
import { getPdfjs } from '../lib/pdfjs';
import { ThumbPoolManager } from '../lib/ThumbPoolManager';
import { CanvasPool } from '../lib/CanvasPool';
import { FPSMonitor, getMemoryPressure } from '../lib/FPSMonitor';
import { getSmartDeviceManager } from '../lib/SmartDeviceManager';
import { initIosSystem, isIosDevice, noteIosError, noteIosK2 } from '../ios/IosSystem';
import { cacheGet, cacheSet, cacheTrim } from '../lib/IndexedDBCache';
import { resizeImageAsync } from '../lib/imageResizer';
import { readFileBytes } from '../lib/FileReadGate';
import { showError } from '../lib/errorSystem';
import { setFileIssue, useFileIssueStore, applyIssueToCard } from '../lib/fileIssueStore';

interface MappingItem { id: string; fileId: string; fileIdx: number; pageIdx: number; }

interface Props {
  files: File[];
  tool: any;
  getFileBadgeColor: (n: string) => string;
  Icon: any;
  onRemoveFile: (fileId: string) => void;
  onMappingChange?: (m: MappingItem[], r?: number[]) => void;
  pdfjsLib: any;
  onWorkerRender?: (req: { file: File; pageIndex: number; docKey: string; maxWidth: number; quality: number }) => Promise<{ bitmap: ImageBitmap; width: number; height: number } | null>;
}

export interface TabletOptimizedGridHandle {
  getMapping: () => MappingItem[];
  getRotations: () => number[];
  getSelectedPages: () => number[];
  getFiles: () => File[];
  reverseItems: () => void;
  sortAlphabetically: () => void;
}

let _id = 0;
const uid = () => 't' + (++_id) + Math.random().toString(36).slice(2, 6);

const GAP = 16;

const _sdm = getSmartDeviceManager();
const getTabletProfile = () => {
  const s = _sdm.getSettings();
  const isLow = _sdm.isLowEndDevice() || s.ram <= 2;
  return {
    thumbnailSize: isLow ? Math.min(120, s.thumbnailSize) : Math.max(140, s.thumbnailSize),
    quality: isLow ? Math.min(0.4, s.quality) : Math.max(0.55, s.quality),
    lruMax: isLow ? Math.min(40, s.lruMax) : Math.max(150, s.lruMax),
    maxConcurrent: isLow ? 1 : Math.max(2, s.maxConcurrent),
    buffer: isLow ? 1 : Math.max(4, s.preloadAhead + 1),
    preloadAhead: isLow ? 1 : Math.max(2, s.preloadAhead),
    workerCount: isLow ? 1 : Math.max(2, s.workerCount),
    canvasClass: isLow ? 'small' as const : 'medium' as const,
  };
};

const ZOOM_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>';
const ROT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85.83 6.72 2.24L21 7"></path><path d="M21 3v4h-4"></path></svg>';
const DEL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';

// ImageBitmap LRU — byte bütçeli, evict'te bitmap.close(). blob:URL YOK.
// Tek sahiplik: bu cache bitmap'e sahiptir; görünmeyen en eski bitmap anında
// donanım seviyesinde imha edilir (VRAM/bellek sızmaz).
interface CachedThumb { bmp: ImageBitmap; bytes: number; }
class LRUCache {
  private cache = new Map<string, CachedThumb>();
  private maxSize: number;
  private bytes = 0;
  private static readonly BYTE_CAP = 128 * 1024 * 1024; // tablet: 128MB
  constructor(maxSize: number) { this.maxSize = Math.max(40, maxSize); }
  get(key: string): ImageBitmap | undefined {
    const v = this.cache.get(key);
    if (v !== undefined) { this.cache.delete(key); this.cache.set(key, v); return v.bmp; }
    return undefined;
  }
  set(key: string, bmp: ImageBitmap) {
    const bytes = Math.max(0, bmp.width * bmp.height * 4);
    if (this.cache.has(key)) {
      const prev = this.cache.get(key)!;
      this.bytes -= prev.bytes;
      if (prev.bmp !== bmp) { try { prev.bmp.close(); } catch {} }
      this.cache.delete(key);
    }
    while ((this.bytes + bytes > LRUCache.BYTE_CAP || this.cache.size >= this.maxSize) && this.cache.size > 0) {
      const k = this.cache.keys().next().value as string | undefined;
      if (k === undefined) break;
      const old = this.cache.get(k)!;
      this.cache.delete(k);
      this.bytes -= old.bytes;
      try { old.bmp.close(); } catch {}
    }
    this.cache.set(key, { bmp, bytes });
    this.bytes += bytes;
  }
  has(key: string) { return this.cache.has(key); }
  clear() {
    this.cache.forEach(t => { try { t.bmp.close(); } catch {} });
    this.cache.clear();
    this.bytes = 0;
  }
}

function makeCard(id: string, idx: number, fn: string, badge: string, pageNum: number = 1): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-id', id);
  el.setAttribute('data-idx', String(idx));
  el.className = 'tab-grid-card';
  el.style.cssText = 'position:absolute;';

  const badgeColor = badge.startsWith('#') ? badge : '#3b82f6';

  el.innerHTML = `
    <div class="w-full h-full bg-gradient-to-b from-[#fcfdfe] to-[#f1f5f9] rounded-xl border border-slate-300/75 flex flex-col shadow-[0_2px_6px_rgba(15,23,42,0.03),0_6px_16px_rgba(15,23,42,0.02)] overflow-hidden transition-colors duration-200 active:border-red-300">
      <div class="relative w-full flex-grow overflow-hidden">
        <!-- pdfore sayfa numarası rozeti (masaüstü desk-badge ile aynı) -->
        <span data-badge class="absolute top-2 left-2 z-30 text-[11px] font-bold leading-none text-slate-600 bg-white/90 px-[7px] py-[3px] rounded-md border border-slate-300/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] pointer-events-none">#${idx + 1}</span>
        <!-- Belge kâğıdı önizlemesi (masaüstü desk-thumb A4 oranı — üst 26px rozet payı, alt 4px dosya adı boşluğu; 34px'lik adı barı zaten bu alanın DIŞINDA) -->
        <div class="absolute top-[26px] left-1/2 -translate-x-1/2 h-[calc(100%-30px)] aspect-[127/180] max-w-[calc(100%-24px)] bg-[#e2e8f0] border border-slate-300/60 rounded-md overflow-hidden flex items-center justify-center shadow-[inset_0_1px_3px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.03)]">
          <!-- Clear Lightweight Placeholder Badge (Crystal clear indicator for low-RAM and fast scrolling) -->
          <div data-placeholder class="absolute inset-0 flex flex-col items-center justify-center p-2 text-center pointer-events-none transition-opacity duration-150">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-1 shadow-xs" style="background-color: ${badgeColor}15; color: ${badgeColor};">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
              </svg>
            </div>
            <span class="text-xs font-bold px-2 py-0.5 rounded-full" style="background-color: ${badgeColor}15; color: ${badgeColor};">Sayfa ${pageNum}</span>
          </div>
          <canvas data-img width="140" height="140" style="width:100%;height:100%;object-fit:contain;display:none;" class="opacity-0 transition-opacity duration-150 z-2 drop-shadow-md rounded-xs"></canvas>
        </div>
        <!-- Floating Action Island — masaüstü desk-overlay kapsülü -->
        <!-- Butonlar VARSAYILAN GİZLİ: tek dokunuşta açılır (diğer kartlardan otomatik kapanır) -->
        <div data-actions class="absolute top-1.5 right-1.5 z-30 flex items-center gap-[2px] px-[5px] py-[3px] rounded-full bg-white/95 border border-slate-200/95 shadow-[0_4px_12px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.05)]" style="opacity:0;pointer-events:none;">
          <button data-action="zoom" data-gidx="${idx}" aria-label="Büyüt" class="pointer-events-auto w-6 h-6 flex items-center justify-center rounded-full text-slate-500 transition-all active:scale-90 hover:bg-slate-100 hover:text-slate-900">${ZOOM_SVG}</button>
          <button data-action="rotate" data-gidx="${idx}" aria-label="Döndür" class="pointer-events-auto w-6 h-6 flex items-center justify-center rounded-full text-slate-500 transition-all active:scale-90 hover:bg-blue-50 hover:text-blue-600">${ROT_SVG}</button>
          <button data-action="remove" data-gidx="${idx}" aria-label="Sil" class="pointer-events-auto w-6 h-6 flex items-center justify-center rounded-full text-red-500 transition-all active:scale-90 hover:bg-red-50 hover:text-red-600">${DEL_SVG}</button>
        </div>
      </div>
      <div class="w-full h-[34px] shrink-0 px-2 flex items-center justify-center">
        <p data-filename class="text-[11px] leading-[15px] font-medium text-slate-500 truncate max-w-full text-center transition-colors" title="${fn}">${fn}</p>
      </div>
    </div>`;
  return el;
}

function showThumb(card: HTMLElement, bmp: ImageBitmap, rot: number) {
  const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
  if (!cv) return;
  const placeholder = card.querySelector('[data-placeholder]') as HTMLElement | null;
  try {
    const w = bmp.width, h = bmp.height;
    if (w <= 0 || h <= 0) return;
    // Aynı bitmap zaten çiziliyse canvas'a dokunma: cv.width ataması canvas'ı
    // TEMİZLER → yer değiştirmede/rotate'te onlarca kart boşalıp yeniden
    // doluyordu (takılma + "resim alanı dönüyor" şikayeti).
    const alreadyDrawn = (card as any)._bmp === bmp && cv.width === w && cv.height === h;
    const box = cv.parentElement;
    const boxW = box ? box.clientWidth : 0;
    const boxH = box ? box.clientHeight : 0;
    // ERKEN ÇIKIŞ: resim, ölçü ve dönüş aynıysa HİÇ dokunma — tekrar sığdırma
    // (canvas width/display/transform yazımı) resmi silip yeniden dolduruyordu
    // → "resim hareket ediyor + kalitesi bozuluyor".
    if (
      alreadyDrawn &&
      (card as any)._boxW === boxW &&
      (card as any)._boxH === boxH &&
      (card as any)._boxRot === rot &&
      cv.style.display === 'block' &&
      !cv.classList.contains('opacity-0')
    ) {
      return;
    }
    if (alreadyDrawn) {
      cv.style.display = 'block';
      cv.classList.remove('opacity-0');
    } else {
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0);
    }
    // A4 kâğıt kutusu dikdörtgen → 90° döndürmede contain hesabı TERS çevrilir
    // (yoksa döndürülmüş önizleme kenarlardan kırpılır). Kutu ölçüsü alınıp
    //bitmap orana göre sığdırılır; dönüş CSS transform ile uygulanır.
    const rot90 = ((rot % 180) + 180) % 180 === 90;
    const availW = rot90 ? boxH : boxW;
    const availH = rot90 ? boxW : boxH;
    if (boxW > 0 && boxH > 0) {
      const scale = Math.min(availW / w, availH / h);
      cv.style.width = `${Math.round(w * scale)}px`;
      cv.style.height = `${Math.round(h * scale)}px`;
    } else {
      cv.style.width = '100%';
      cv.style.height = '100%';
    }
    cv.style.transform = `rotate(${rot}deg)`;
    cv.style.display = 'block';
    cv.classList.remove('opacity-0');
    (card as any)._bmp = bmp;
    (card as any)._boxW = boxW;
    (card as any)._boxH = boxH;
    (card as any)._boxRot = rot;
  } catch {}
  if (placeholder) placeholder.style.opacity = '0';
}

function hideThumb(card: HTMLElement) {
  const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
  if (cv) { cv.classList.add('opacity-0'); cv.style.display = 'none'; }
  const placeholder = card.querySelector('[data-placeholder]') as HTMLElement | null;
  if (placeholder) placeholder.style.opacity = '1';
}

// Blob/File → ImageBitmap (blob:URL asla üretilmez).
async function blobToBitmap(src: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(src);
  } catch {
    return null;
  }
}

// Canvas → ImageBitmap. SAFARI SINIRLAMASI: Safari createImageBitmap()a
// HTMLCanvasElement VERİLEMEZ (yalnız Blob/ImageData/ImageBitmap kabul eder) →
// doğrudan çağrı TypeError atar ve kart sessizce boş kalırdı. Chrome bunu
// desteklediği için Android/PC'de aynı kod çalışıyordu. Burada önce doğrudan
// denenir, olmazsa canvas → blob → bitmap yoluna düşülür (Blob Safari'de
// desteklenir). Davranış Android/PC'de DEĞİŞMEZ (ilk yol aynı kalır).
async function canvasToBitmap(src: HTMLCanvasElement | OffscreenCanvas): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(src as any);
  } catch {}
  try {
    let blob: Blob | null = null;
    if (typeof (src as any).convertToBlob === 'function') {
      blob = await (src as OffscreenCanvas).convertToBlob({ type: 'image/png' });
    } else if (typeof (src as HTMLCanvasElement).toBlob === 'function') {
      blob = await new Promise<Blob | null>((res) =>
        (src as HTMLCanvasElement).toBlob(res, 'image/png')
      );
    }
    return blob ? await createImageBitmap(blob) : null;
  } catch {
    return null;
  }
}

// RETINA ölçekli bitmap: DPR×thumbSize. Eski Safari'de sade moda düşer.
async function bitmapFromImageFile(file: Blob, thumbSize: number): Promise<ImageBitmap | null> {
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  const target = Math.round(thumbSize * dpr);
  try {
    return await createImageBitmap(file, { resizeWidth: target, resizeQuality: 'high' } as any);
  } catch {
    return blobToBitmap(file);
  }
}

const TabletOptimizedGrid = forwardRef<TabletOptimizedGridHandle, Props>(
  ({ files, tool, getFileBadgeColor, Icon, onRemoveFile, onMappingChange, pdfjsLib, onWorkerRender }, ref) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);
    const sortableRef = useRef<ReturnType<typeof Sortable.create> | null>(null);
    const filesPoolRef = useRef<File[]>([]);
    const mappingRef = useRef<MappingItem[]>([]);
    const rotationsRef = useRef<number[]>([]);
    const selectedPagesRef = useRef<number[]>([]);
    const docsRef = useRef<Map<number, any>>(new Map());
    const lruRef = useRef(new LRUCache(getTabletProfile().lruMax));
    const getFileId = useCallback((file: File) => `${file.name}-${file.size}-${file.lastModified}`, []);
    const runningRenders = useRef(0);
    const renderProgressRef = useRef(Date.now());
    const renderQueueRef = useRef<{ id: string; priority: number }[]>([]);
    // iOS: başarısız kart TEKRAR denenir (kalıcı boş kart yok).
    // Android/PC'de bu harita hiç okunmaz → davranış değişmez.
    const renderRetryRef = useRef<Map<string, number>>(new Map());
    const renderedCardsRef = useRef<Map<string, HTMLElement>>(new Map());
    // getFileBadgeColor her render'da YENİ kimlik alıyordu → syncVisibleCards
    // kimliği değişip her render'da tekrar full sync koşuyordu (kart çalkantısı).
    const getFileBadgeColorRef = useRef(getFileBadgeColor);
    getFileBadgeColorRef.current = getFileBadgeColor;

    // Dosya sorunları (şifreli/bozuk) — kartları kırmızı çerçeve + rozetle işaretle
    const fileIssues = useFileIssueStore((s) => s.issues);
    useEffect(() => {
      renderedCardsRef.current.forEach((card) => {
        const fid = card.getAttribute('data-file-id') || '';
        applyIssueToCard(card, fid ? fileIssues[fid] : undefined);
      });
    }, [fileIssues]);

    const [refreshKey, setRefreshKey] = useState(0);
    const deadRef = useRef(false);
    const isLoadingFilesRef = useRef(false);
    const visibleRangeRef = useRef({ start: 0, end: 0 });
    const lastDragPosRef = useRef({ x: 0, y: 0 });
    const lastDragSrcIdxRef = useRef(-1);
    // Sürükleme hedefi (onMove) — O(1) takip: her harekette tüm document
    // taraması YOK (iPhone'da sürüklerken kasma). Davranış AYNEN aynı.
    const swapTargetRef = useRef<HTMLElement | null>(null);
    const layoutRef = useRef<{ containerW: number; viewH: number; cols: number; offsetX: number; cardW: number; cardH: number; gap: number; rowH: number } | null>(null);
    const layoutChangedRef = useRef(true);
    const isSortAscRef = useRef<boolean | null>(null);
    const [previewIndex, setPreviewIndex] = useState(-1);
    const [previewThumb, setPreviewThumb] = useState('');
    const [totalItems, setTotalItems] = useState(0);

    const poolRef = useRef<ThumbPoolManager | null>(null);
    const docPromisesRef = useRef<Map<number, Promise<any>>>(new Map());
    const getSharedDoc = async (file: File, fileIdx: number) => {
      let promise = docPromisesRef.current.get(fileIdx);
      if (!promise) {
        promise = getPdfjs().then(async pdfjsLib => {
          const buffer = await readFileBytes(file);
          return pdfjsLib.getDocument({
            data: new Uint8Array(buffer),
            standardFontDataUrl: "/standard_fonts/",
            cMapUrl: "/cmaps/",
          }).promise;
        }).then(doc => {
          // iOS: aynı anda 10+ dosya yüklenirken 1-3 belge limiti, SAYFALARI
          // HÂLÂ ÇİZİLMEKTE olan eski belgeyi destroy() ediyordu → o anki
          // page.render() reject → kart sessiz boş + kuyruk kilit.
          // iOS'ta limit yükseltilir; Android/PC aynı kalır.
          const maxDocs = isIosDevice()
            ? 6
            : (getSmartDeviceManager().isLowEndDevice() ? 1 : 3);
          if (docsRef.current.size >= maxDocs) {
            const firstDocKey = docsRef.current.keys().next().value;
            if (firstDocKey !== undefined) {
              const oldDoc = docsRef.current.get(firstDocKey);
              if (oldDoc) { try { oldDoc.destroy(); } catch {} }
              docsRef.current.delete(firstDocKey);
              docPromisesRef.current.delete(firstDocKey);
            }
          }
          docsRef.current.set(fileIdx, doc);
          return doc;
        });
        docPromisesRef.current.set(fileIdx, promise);
      }
      return promise;
    };
    const canvasPoolRef = useRef<CanvasPool | null>(null);
    const fpsRef = useRef<FPSMonitor | null>(null);
    const scrollPausedRef = useRef(false);
    const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // HYPER-SCROLL FRENİ: kaydırma hızı (px/ms) ölçülür; hızlı kaydırmada render
    // kuyruğu durur, parmak yavaşlayınca/durunca ekrandakiler render edilir.
    const scrollVelRef = useRef(0);
    const scrollSampleRef = useRef<{ t: number; top: number }>({ t: 0, top: 0 });

    useImperativeHandle(ref, () => ({
      getMapping: () => mappingRef.current,
      getRotations: () => rotationsRef.current,
      getSelectedPages: () => selectedPagesRef.current,
      getFiles: () => filesPoolRef.current,
      reverseItems: () => {
        mappingRef.current.reverse();
        rotationsRef.current.reverse();
        const len = mappingRef.current.length;
        selectedPagesRef.current = selectedPagesRef.current.map(idx => len - 1 - idx);
        setTotalItems(len);
        setRefreshKey(k => k + 1);
        if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
      },
      sortAlphabetically: () => {
        const isCurrentlyAsc = isSortAscRef.current === true;
        const nextAsc = !isCurrentlyAsc;
        isSortAscRef.current = nextAsc;
        const files = filesPoolRef.current;
        const items = mappingRef.current.map((mapping, idx) => ({
          mapping,
          rotation: rotationsRef.current[idx] || 0
        }));
        items.sort((a, b) => {
          const nameA = files[a.mapping.fileIdx]?.name || '';
          const nameB = files[b.mapping.fileIdx]?.name || '';
          const nameCompare = nameA.localeCompare(nameB, 'tr', { sensitivity: 'base', numeric: true });
          if (nameCompare !== 0) return nextAsc ? nameCompare : -nameCompare;
          return a.mapping.pageIdx - b.mapping.pageIdx;
        });
        mappingRef.current = items.map(item => item.mapping);
        rotationsRef.current = items.map(item => item.rotation);
        const len = mappingRef.current.length;
        selectedPagesRef.current = mappingRef.current.map((_, i) => i);
        setTotalItems(len);
        setRefreshKey(k => k + 1);
        if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
      }
    }));

    const updateLayout = useCallback(() => {
      const scroll = scrollRef.current;
      const containerW = scroll ? scroll.clientWidth : 800;
      const viewH = scroll ? scroll.clientHeight : 600;
      const cardW = 170;
      const cardH = 215;
      const gap = GAP;
      const rowH = cardH + gap;
      const maxCols = 4;
      const cols = Math.max(2, Math.min(maxCols, Math.floor((containerW + gap) / (cardW + gap))));
      const totalGridW = cols * cardW + (cols - 1) * gap;
      const offsetX = Math.max(0, (containerW - totalGridW) / 2);
      const layout = { containerW, viewH, cols, offsetX, cardW, cardH, gap, rowH };
      // Ölçüler GERÇEKTEN değişmedikçe layoutChanged=true yazılmaz — her
      // çağrışta tüm kartların konumu + showThumb sığdırması yenileniyordu
      // (resim hareket ediyor + kalitesi bozuluyor).
      const prev = layoutRef.current;
      const degisti =
        !prev ||
        prev.containerW !== layout.containerW ||
        prev.viewH !== layout.viewH ||
        prev.cols !== layout.cols ||
        prev.offsetX !== layout.offsetX ||
        prev.cardW !== layout.cardW ||
        prev.cardH !== layout.cardH ||
        prev.gap !== layout.gap ||
        prev.rowH !== layout.rowH;
      layoutRef.current = layout;
      if (degisti) layoutChangedRef.current = true;
      return layout;
    }, []);

    const getCardPos = useCallback((index: number, cols: number, offsetX: number, cardW: number, gap: number, cardH: number) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      return { top: row * (cardH + gap), left: offsetX + col * (cardW + gap) };
    }, []);

    const processRenderQueue = useCallback(() => {
      if (deadRef.current) return;
      if (isLoadingFilesRef.current) return;
      if (scrollPausedRef.current) return;
      const isDragActive = document.body.classList.contains('is-dragging-active');
      // iOS: sürükleme sırasında YENİ render başlatma (ana thread'i meşgul
      // eden K2/görsel işleri sürüklemeyi kastırır). Bırakınca onEnd devam
      // ettirir. Android/PC'de bu duraklatma YOK.
      if (isIosDevice() && isDragActive) return;
      const concurrentLimit = poolRef.current ? poolRef.current.getMaxConcurrent() : 1;
      if (runningRenders.current >= concurrentLimit) {
        if (Date.now() - renderProgressRef.current > 15000) { runningRenders.current = 0; renderProgressRef.current = Date.now(); }
        else return;
      }
      const queue = renderQueueRef.current;
      if (queue.length === 0) return;
      queue.sort((a, b) => b.priority - a.priority);

      while (runningRenders.current < concurrentLimit && queue.length > 0) {
        const item = queue.shift()!;
        const mIdx = mappingRef.current.findIndex(m => m.id === item.id);
        if (mIdx === -1) continue;
        const card = renderedCardsRef.current.get(item.id);
        if (!card) continue;
        const mapping = mappingRef.current[mIdx];
        const file = filesPoolRef.current[mapping.fileIdx];
        if (!file) continue;
        const cacheKey = `${mapping.fileId}_${mapping.pageIdx}`;
        const cached = lruRef.current.get(cacheKey);
        if (cached) {
          showThumb(card, cached, rotationsRef.current[mIdx] || 0);
          continue;
        }
        const low = file.name.toLowerCase();
        // iOS: HEIC/HEIF (iPhone varsayılan) + SVG/TIFF daha önce hiçbir dala
        // girmiyordu → kart hiç oluşmuyordu. iOS'a özel genişletme; Android/PC
        // listesi AYNEN eski kalır.
        const isIos = isIosDevice();
        const imgRe = isIos
          ? /\.(jpg|jpeg|png|webp|gif|bmp|heic|heif|svg|tiff|tif)$/
          : /\.(jpg|jpeg|png|webp|gif|bmp)$/;
        if (!low.endsWith('.pdf') && !low.match(imgRe)) continue;

        if (low.match(imgRe)) {
          const cached = lruRef.current.get(cacheKey);
          if (cached) {
            showThumb(card, cached, rotationsRef.current[mIdx] || 0);
            continue;
          }

          runningRenders.current++;
          
          renderProgressRef.current = Date.now();
          const processImage = async () => {
            try {
              const cachedBlob = await cacheGet(cacheKey);
              if (cachedBlob && !deadRef.current) {
                const bmp = await blobToBitmap(cachedBlob);
                if (bmp) {
                  lruRef.current.set(cacheKey, bmp);
                  const liveCard = renderedCardsRef.current.get(item.id);
                  if (liveCard) {
                    const liveMapping = mappingRef.current.find(m2 => m2.id === item.id);
                    const liveIdx = liveMapping ? mappingRef.current.indexOf(liveMapping) : -1;
                    showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0);
                  }
                }
                return;
              }

              const _tp1 = getTabletProfile();
              const thumbSize = poolRef.current ? poolRef.current.getThumbnailSize() : _tp1.thumbnailSize;
              const thumbQuality = poolRef.current ? poolRef.current.getQuality() : _tp1.quality;
              
              if (!renderedCardsRef.current.has(item.id)) return;
              const bmp = await bitmapFromImageFile(file, thumbSize);
              if (bmp && !deadRef.current) {
                lruRef.current.set(cacheKey, bmp);
                if (typeof OffscreenCanvas !== 'undefined') {
                  try {
                    const oc = new OffscreenCanvas(bmp.width, bmp.height);
                    oc.getContext('2d')?.drawImage(bmp, 0, 0);
                    const b = await oc.convertToBlob({ type: 'image/jpeg', quality: thumbQuality });
                    cacheSet(cacheKey, b).catch(() => {});
                  } catch {}
                }
                const liveCard = renderedCardsRef.current.get(item.id);
                if (liveCard) {
                  const liveMapping = mappingRef.current.find(m2 => m2.id === item.id);
                  const liveIdx = liveMapping ? mappingRef.current.indexOf(liveMapping) : -1;
                  showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0);
                }
              } else if (isIosDevice()) {
                // iOS: görsel çözülemedi → kart kalıcı boş kalıyordu. Retry.
                // Android/PC'de bu blok çalışmaz.
                noteIosError(`Görsel boş: ${file.name.slice(0, 24)}`);
                const tries = (renderRetryRef.current.get(item.id) || 0) + 1;
                if (tries <= 4 && !deadRef.current) {
                  renderRetryRef.current.set(item.id, tries);
                  const rid = item.id;
                  setTimeout(() => {
                    if (deadRef.current) return;
                    if (!renderQueueRef.current.some(q => q.id === rid)) {
                      renderQueueRef.current.push({ id: rid, priority: 30 });
                    }
                    processRenderQueue();
                  }, 700 * tries);
                }
              } else {
                renderRetryRef.current.delete(item.id);
              }
            } catch (err) {
              console.error("Async image resize error:", err);
              if (!deadRef.current) {
                try {
                  const bmp = await blobToBitmap(file);
                  if (bmp) {
                    lruRef.current.set(cacheKey, bmp);
                    const liveCard = renderedCardsRef.current.get(item.id);
                    if (liveCard) {
                      const liveMapping = mappingRef.current.find(m2 => m2.id === item.id);
                      const liveIdx = liveMapping ? mappingRef.current.indexOf(liveMapping) : -1;
                      showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0);
                    }
                  }
                } catch {}
              }
            } finally {
              runningRenders.current = isIosDevice()
              ? Math.max(0, runningRenders.current - 1)
              : runningRenders.current - 1;
              // iOS: görsel çözüldü → retry bütçesi sıfırlanır.
              if (isIosDevice()) renderRetryRef.current.delete(item.id);
              requestAnimationFrame(() => { if (!deadRef.current) processRenderQueue(); });
            }
          };

          processImage();
          continue;
        }

        if (!low.endsWith('.pdf')) continue;
        runningRenders.current++;
        renderProgressRef.current = Date.now();

        const _tp1 = getTabletProfile();
        const thumbSize = poolRef.current ? poolRef.current.getThumbnailSize() : _tp1.thumbnailSize;
        const thumbQuality = poolRef.current ? poolRef.current.getQuality() : _tp1.quality;

        const renderViaPool = async () => {
          let canvas: HTMLCanvasElement | null = null;
          try {
            // AŞAMA B: worker bitmap'i doğrudan; ana thread yedeğinde
            // createImageBitmap(canvas). HER İKİ YOL da blob:URL'siz.
            let bmp: ImageBitmap | null = null;
            if (onWorkerRender) {
              const result = await onWorkerRender({
                file,
                pageIndex: mapping.pageIdx,
                // DOC ANAHTARI = DOSYA (PC ve mobil ile AYNI). Sayfa başına
                // özgün anahtar worker doc cache'i HER SAYFADA miss edip
                // dosyayı tekrar tekrar parse ediyordu (tablet de aynı yavaşlığı
                // yaşıyordu). lru/IndexedDB anahtarı `cacheKey` DEĞİŞMEDİ.
                docKey: mapping.fileId,
                maxWidth: thumbSize,
                quality: thumbQuality,
              });
              bmp = result ? result.bitmap : null;
            }
            if (!bmp) {
              if (isIosDevice()) noteIosK2('start');
              const doc = await getSharedDoc(file, mapping.fileIdx);
              const page = await doc.getPage(mapping.pageIdx + 1);
              const nat = page.getViewport({ scale: 1 });
              const sc = Math.min(thumbSize / nat.width, thumbSize / nat.height);
              const vp = page.getViewport({ scale: sc });

              const w = Math.round(vp.width);
              const h = Math.round(vp.height);

              if (canvasPoolRef.current) {
                canvas = canvasPoolRef.current.acquire(w, h);
              } else {
                canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
              }

              const ctx = canvas.getContext('2d')!;
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, w, h);
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'low';

              await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
              // SAFARI: createImageBitmap(canvas) desteklenmez → canvasToBitmap
              // (ilk yol aynı, olmazsa blob üzerinden) → kart asla boş kalmaz.
              bmp = await canvasToBitmap(canvas);

              if (canvasPoolRef.current && canvas) {
                canvasPoolRef.current.release(canvas);
              }
            }

            runningRenders.current = isIosDevice()
              ? Math.max(0, runningRenders.current - 1)
              : runningRenders.current - 1;
            if (bmp && !deadRef.current) {
              if (isIosDevice()) noteIosK2('ok');
              lruRef.current.set(cacheKey, bmp);
              // kalıcı önbellek: YALNIZCA diske blob (ekrana asla blob verilmez)
              if (typeof OffscreenCanvas !== 'undefined') {
                try {
                  const oc = new OffscreenCanvas(bmp.width, bmp.height);
                  oc.getContext('2d')?.drawImage(bmp, 0, 0);
                  const b = await oc.convertToBlob({ type: 'image/jpeg', quality: thumbQuality });
                  cacheSet(cacheKey, b).catch(() => {});
                } catch {}
              }
              const liveCard = renderedCardsRef.current.get(item.id);
              if (liveCard) {
                const liveMapping = mappingRef.current.find(m2 => m2.id === item.id);
                const liveIdx = liveMapping ? mappingRef.current.indexOf(liveMapping) : -1;
                showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0);
              }
            } else if (isIosDevice()) {
              // iOS: K1 worker null + K2 ana thread de bitmap VERMEDİ →
              // kart boş kalırdı (sessiz). Sebebi rozette göster.
              noteIosError(`K2 boş: ${file.name.slice(0, 24)} p${mapping.pageIdx + 1}`);
              // KALICI BOŞ KART YOK: aynı kart sınırlı sayıda tekrar denenir.
              // (Bu blok yalnızca iOS'ta çalışır — Android/PC davranışı değişmez.)
              const tries = (renderRetryRef.current.get(item.id) || 0) + 1;
              if (tries <= 4 && !deadRef.current) {
                renderRetryRef.current.set(item.id, tries);
                const rid = item.id;
                setTimeout(() => {
                  if (deadRef.current) return;
                  if (!renderQueueRef.current.some(q => q.id === rid)) {
                    renderQueueRef.current.push({ id: rid, priority: 30 });
                  }
                  processRenderQueue();
                }, 700 * tries);
              }
            } else {
              renderRetryRef.current.delete(item.id);
            }
            requestAnimationFrame(() => { if (!deadRef.current) processRenderQueue(); });
          } catch (err: any) {
            if (canvasPoolRef.current && canvas) {
              canvasPoolRef.current.release(canvas);
            }
            runningRenders.current = isIosDevice()
              ? Math.max(0, runningRenders.current - 1)
              : runningRenders.current - 1;
            if (isIosDevice()) {
              noteIosError(`K2 hata: ${String(err?.message || err).slice(0, 40)}`);
              console.error('[iOS/K2] render hatası:', err);
            }
            requestAnimationFrame(() => { if (!deadRef.current) processRenderQueue(); });
          }
        };

        const cacheBlob = async () => {
          try {
            const cachedBlob = await cacheGet(cacheKey);
            if (cachedBlob && !deadRef.current) {
              const bmp = await blobToBitmap(cachedBlob);
              if (bmp) {
                lruRef.current.set(cacheKey, bmp);
                const liveCard = renderedCardsRef.current.get(item.id);
                if (liveCard) {
                  const liveMapping = mappingRef.current.find(m2 => m2.id === item.id);
                  const liveIdx = liveMapping ? mappingRef.current.indexOf(liveMapping) : -1;
                  showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0);
                }
                runningRenders.current = isIosDevice()
              ? Math.max(0, runningRenders.current - 1)
              : runningRenders.current - 1;
                requestAnimationFrame(() => { if (!deadRef.current) processRenderQueue(); });
                return true;
              }
            }
          } catch {}
          return false;
        };

        cacheBlob().then(found => {
          if (!found) renderViaPool();
        });
      }
    }, []);

    const queueRender = useCallback((id: string, priority: number) => {
      const existing = renderQueueRef.current.findIndex(q => q.id === id);
      if (existing !== -1) renderQueueRef.current[existing].priority = Math.max(renderQueueRef.current[existing].priority, priority);
      else renderQueueRef.current.push({ id, priority });
      processRenderQueue();
    }, [processRenderQueue]);

    const deferredRender = useCallback((id: string, priority: number) => {
      // iOS: idle-callback gecikmesi YOK (yavaşlık + karışık sıra kaynağı).
      // ANDROID/PC: requestIdleCallback(3000) düşük donanımlı cihazda "boş an"
      // nadiren bulduğu için her resmi3sn'ye kadar bekletiyordu → "resimler
      // çok geç geliyor". Kuyruk + concurrentLimit zaten sırayı koruyor.
      queueRender(id, priority);
    }, [queueRender]);

    const syncVisibleCards = useCallback(() => {
      const inner = innerRef.current;
      if (!inner || deadRef.current) return;
      const isDragging = document.body.classList.contains('is-dragging-active');
      const scroll = scrollRef.current;
      if (!scroll) return;

      const layout = layoutRef.current || updateLayout();
      const { cols, offsetX, cardW, cardH, gap, rowH, viewH } = layout;
      const layoutChanged = layoutChangedRef.current;
      layoutChangedRef.current = false;

      const scrollTop = scroll.scrollTop;
      const activeBuffer = poolRef.current ? poolRef.current.getBuffer() : 2;
      const startRow = Math.max(0, Math.floor(scrollTop / rowH) - activeBuffer);
      const endRow = Math.ceil((scrollTop + viewH) / rowH) + activeBuffer;
      const startIdx = startRow * cols;
      const endIdx = Math.min(totalItems, endRow * cols);
      visibleRangeRef.current = { start: startIdx, end: endIdx };

      const yeniYukseklik = Math.ceil(totalItems / cols) * rowH + 'px';
      if (inner.style.height !== yeniYukseklik) inner.style.height = yeniYukseklik;

      const existing = renderedCardsRef.current;
      const needed = new Set<string>();

      for (let i = startIdx; i < endIdx; i++) {
        if (i >= mappingRef.current.length) break;
        const m = mappingRef.current[i];
        needed.add(m.id);
        const cacheKey = `${m.fileId}_${m.pageIdx}`;
        const cachedUrl = lruRef.current.get(cacheKey);

        if (!existing.has(m.id)) {
          const card = makeCard(m.id, i, filesPoolRef.current[m.fileIdx]?.name || '', getFileBadgeColorRef.current(filesPoolRef.current[m.fileIdx]?.name || ''), m.pageIdx + 1);
          card.setAttribute('data-file-id', m.fileId);
          card.style.width = cardW + 'px';
          card.style.height = cardH + 'px';
          const pos = getCardPos(i, cols, offsetX, cardW, gap, cardH);
          card.style.top = pos.top + 'px';
          card.style.left = pos.left + 'px';
          card.style.cursor = 'grab';
          // Dosya sorunluysa (şifreli/bozuk) hemen kırmızı çerçeve + rozet
          const iss = useFileIssueStore.getState().issues[m.fileId];
          if (iss) applyIssueToCard(card, iss);
          inner.appendChild(card);
          existing.set(m.id, card);

          if (cachedUrl) {
            showThumb(card, cachedUrl, rotationsRef.current[i] || 0);
          } else {
            deferredRender(m.id, i < 10 ? 100 : i < 20 ? 50 : 10);
          }
        } else {
          const card = existing.get(m.id)!;
          const currentIdx = parseInt(card.getAttribute('data-idx') || '-1', 10);
          if (currentIdx !== i || layoutChanged) {
            card.style.width = cardW + 'px';
            card.style.height = cardH + 'px';
            const pos = getCardPos(i, cols, offsetX, cardW, gap, cardH);
            card.style.top = pos.top + 'px';
            card.style.left = pos.left + 'px';
            card.setAttribute('data-idx', String(i));
            card.querySelectorAll('[data-gidx]').forEach(btn => { (btn as HTMLElement).dataset.gidx = String(i); });
            const badgeEl = card.querySelector('[data-badge]');
            if (badgeEl) badgeEl.textContent = `#${i + 1}`;
            // Kart boyutu/konumu değişti → çizili bitmap yeniden sığıdırılır
            // (90° döndürülmüş önizleme eski px ölçüsüyle kenarlardan taşardı)
            const drawnBmp = (card as any)._bmp;
            if (drawnBmp) showThumb(card, drawnBmp, rotationsRef.current[i] || 0);
          }

          if (cachedUrl) {
            const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
            if (!cv || cv.classList.contains('opacity-0') || (card as any)._bmp !== cachedUrl) {
              showThumb(card, cachedUrl, rotationsRef.current[i] || 0);
            }
          } else {
            const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
            const alreadyRendered = cv && (cv.width > 0) && !cv.classList.contains('opacity-0');
            if (!alreadyRendered) {
              const alreadyQueued = renderQueueRef.current.some(q => q.id === m.id);
              if (!alreadyQueued) {
                const dragPriority = isDragging ? 200 : 0;
                deferredRender(m.id, Math.max(i < 10 ? 100 : i < 20 ? 50 : 10, dragPriority));
              }
            }
          }
        }
      }

      existing.forEach((card, id) => {
        if (!needed.has(id) && !document.body.classList.contains('is-dragging-active')) {
          hideThumb(card);
          card.remove();
          existing.delete(id);
        }
      });

      const PRELOAD_AHEAD = poolRef.current ? poolRef.current.getPreloadAhead() : 1;
      const preloadEnd = Math.min(totalItems, endIdx + PRELOAD_AHEAD * cols);
      for (let i = endIdx; i < preloadEnd; i++) {
        if (i >= mappingRef.current.length) break;
        const m = mappingRef.current[i];
        const cacheKey = `${m.fileId}_${m.pageIdx}`;
        if (!lruRef.current.has(cacheKey)) {
          queueRender(m.id, 20);
        }
      }
    }, [totalItems, updateLayout, getCardPos, queueRender]);

    // iOS SİSTEMİ: ana thread pdf.js'i iOS bootstrap'ine çeker + rozet kurar.
    // ToolView OLMAYAN sayfalarda (Workspace) da çalışır. Android/PC no-op.
    useEffect(() => {
      initIosSystem();
    }, []);

    useEffect(() => {
      if (totalItems === 0) return;
      requestAnimationFrame(syncVisibleCards);
    }, [totalItems, refreshKey, syncVisibleCards]);

    useEffect(() => {
      const scroll = scrollRef.current;
      if (!scroll) return;
      let ticking = false;
      const onScroll = () => {
        scrollPausedRef.current = true;
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);

        // HIZ ÖLÇ: px/ms — 1.0 üstü deli gibi kaydırma
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        const top = scroll.scrollTop;
        const prev = scrollSampleRef.current;
        if (prev.t > 0) {
          const dt = now - prev.t;
          if (dt > 0 && dt < 400) {
            const v = Math.abs(top - prev.top) / dt;
            scrollVelRef.current = scrollVelRef.current * 0.6 + v * 0.4;
          }
        }
        scrollSampleRef.current = { t: now, top };

        if (!ticking) {
          requestAnimationFrame(() => {
            syncVisibleCards();
            ticking = false;
          });
          ticking = true;
        }
        // HIZA GÖRE DUR-kalk: hızlı → uzun fren, yavaş → kısa
        const fast = scrollVelRef.current > 1.0;
        const settleMs = fast ? 220 : 150;
        scrollTimerRef.current = setTimeout(() => {
          scrollPausedRef.current = false;
          scrollVelRef.current = 0;
          scrollSampleRef.current = { t: 0, top: 0 };
          processRenderQueue();
        }, settleMs);
      };
      scroll.addEventListener('scroll', onScroll, { passive: true });

      // RO döngü kırıcı: boyut GERÇEKTEN değişmedikçe layout/sync çalışmaz.
      let sonRoW = -1;
      let sonRoH = -1;
      const ro = new ResizeObserver(() => {
        const el = scrollRef.current;
        if (!el) return;
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (w === sonRoW && h === sonRoH) return;
        sonRoW = w;
        sonRoH = h;
        updateLayout();
        syncVisibleCards();
      });
      ro.observe(scroll);

      return () => {
        scroll.removeEventListener('scroll', onScroll);
        ro.disconnect();
        if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      };
    }, [syncVisibleCards, updateLayout, processRenderQueue]);

    useEffect(() => {
      getPdfjs().catch(() => {});
      try {
        poolRef.current = new ThumbPoolManager();
      } catch {}
      try {
        canvasPoolRef.current = new CanvasPool(getTabletProfile().canvasClass);
      } catch {}
      try {
        fpsRef.current = new FPSMonitor();
        const _sdmLocal = getSmartDeviceManager();
        fpsRef.current.start((fps, tier) => {
          _sdmLocal.reportFps(fps, tier);
          if (poolRef.current) {
            poolRef.current.adjustForFPS(tier);
            const pressure = getMemoryPressure();
            if (pressure === 'critical') {
              lruRef.current.clear();
              poolRef.current.destroy();
              poolRef.current = new ThumbPoolManager();
            }
          }
        });

        const unsubMemory = _sdmLocal.onMemoryChange((level) => {
          if (level === 'critical' || level === 'emergency') {
            lruRef.current.clear();
            if (canvasPoolRef.current) { canvasPoolRef.current.releaseAll(); }
            canvasPoolRef.current = new CanvasPool('small');
            if (poolRef.current) { poolRef.current.destroy(); }
            poolRef.current = new ThumbPoolManager();
          }
        });

        try { cacheTrim(); } catch {}

        return () => {
          unsubMemory();
          if (poolRef.current) { poolRef.current.destroy(); poolRef.current = null; }
          if (fpsRef.current) { fpsRef.current.stop(); fpsRef.current = null; }
          if (canvasPoolRef.current) { canvasPoolRef.current.releaseAll(); canvasPoolRef.current = null; }
        };
      } catch {}
    }, []);

    useEffect(() => {
      const inner = innerRef.current;
      const scroll = scrollRef.current;
      if (!inner || !scroll) return;
      deadRef.current = false;

      const onClick = (e: Event) => {
        const target = e.target as HTMLElement;

        if (target.closest('[data-action]')) {
          e.stopPropagation();
          e.preventDefault();
          const btn = target.closest('[data-action]') as HTMLElement;
          const action = btn.dataset.action;
          const i = Number(btn.dataset.gidx);
          const m = mappingRef.current;
          if (i < 0 || i >= m.length) return;

          if (action === 'zoom') {
            setPreviewIndex(i);
            updatePreviewThumb(i);
          } else if (action === 'rotate') {
            rotationsRef.current[i] = (rotationsRef.current[i] || 0) + 90;
            const card = renderedCardsRef.current.get(m[i].id);
            if (card) {
              const bmp = (card as any)._bmp;
              // A4 kutu dikdörtgen → yeniden contain hesabı şart (yoksa kırpılma)
              if (bmp) showThumb(card, bmp, rotationsRef.current[i]);
              else { const img = card.querySelector('[data-img]'); if (img) (img as HTMLElement).style.transform = `rotate(${rotationsRef.current[i]}deg)`; }
            }
            if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
          } else if (action === 'remove') {
            const item = m[i];
            const isLast = m.filter(x => x.fileIdx === item.fileIdx).length === 1;
            if (isLast) {
              const fi = item.fileIdx;
              mappingRef.current = m.filter((_, j) => j !== i).map(x => ({ ...x, fileIdx: x.fileIdx > fi ? x.fileIdx - 1 : x.fileIdx }));
              rotationsRef.current = rotationsRef.current.filter((_, j) => j !== i);
              filesPoolRef.current = filesPoolRef.current.filter((_, j) => j !== fi);
              const newDocs = new Map<number, any>();
              docsRef.current.forEach((doc, oldFi) => { if (oldFi !== fi) newDocs.set(oldFi > fi ? oldFi - 1 : oldFi, doc); });
              docsRef.current = newDocs;
              onRemoveFile(item.fileId);
            } else {
              mappingRef.current = m.filter((_, j) => j !== i);
              rotationsRef.current = rotationsRef.current.filter((_, j) => j !== i);
            }
            selectedPagesRef.current = mappingRef.current.map((_, j) => j);
            renderQueueRef.current = renderQueueRef.current.filter(q => q.id !== item.id);
            const oldCard = renderedCardsRef.current.get(item.id);
            if (oldCard) { oldCard.remove(); renderedCardsRef.current.delete(item.id); }
            setTotalItems(mappingRef.current.length);
            if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
          }
          return;
        }

        const card = target.closest('.tab-grid-card') as HTMLElement;
        if (card) {
          // Güvenlik ağı: sürükleme iptal olursa kırmızı çerçeve/ölçek sınıfları
          // kartta donup kalmasın — ilk dokunuşta temizlenir.
          document.querySelectorAll('.tab-swap-target, .tab-sortable-chosen, .tab-sortable-drag, .tab-sortable-fallback')
            .forEach(el => el.classList.remove('tab-swap-target', 'tab-sortable-chosen', 'tab-sortable-drag', 'tab-sortable-fallback'));
          const actions = card.querySelector('[data-actions]') as HTMLElement;
          if (actions) {
            const isVisible = actions.style.opacity === '1';
            renderedCardsRef.current.forEach((c) => {
              const a = c.querySelector('[data-actions]') as HTMLElement;
              if (a) { a.style.opacity = '0'; a.style.pointerEvents = 'none'; }
            });
            if (!isVisible) {
              actions.style.opacity = '1';
              actions.style.pointerEvents = 'auto';
            }
          }
        }
      };

      inner.addEventListener('click', onClick, { passive: false });
      const blockCtx = (e: Event) => { e.preventDefault(); };
      inner.addEventListener('contextmenu', blockCtx);

      if (sortableRef.current) { sortableRef.current.destroy(); sortableRef.current = null; }
      sortableRef.current = Sortable.create(inner, {
        animation: 0, // Kartların sürükleme esnasında oynamasını/kaymasını engelle
        delay: 50,
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        forceFallback: true,
        fallbackOnBody: true,
        fallbackClass: 'tab-sortable-fallback',
        fallbackTolerance: 3,
        filter: 'button, [data-action], svg, path',
        preventOnFilter: true,
        scroll: false,
        ghostClass: 'tab-sortable-ghost',
        chosenClass: 'tab-sortable-chosen',
        dragClass: 'tab-sortable-drag',
        onMove: (evt) => {
          // Kartların yerinden oynamasını kesinlikle durdur.
          // O(1) hedef takibi: her harekette tüm document taraması YOK.
          const prevSwap = swapTargetRef.current;
          if (prevSwap) { prevSwap.classList.remove('tab-swap-target'); swapTargetRef.current = null; }
          if (evt.related) {
            evt.related.classList.add('tab-swap-target');
            swapTargetRef.current = evt.related as HTMLElement;
          }
          return false;
        },
        onClone: (evt: any) => {
          const clone = evt.clone;
          if (!clone) return;
          const srcItem = evt.item;
          if (!srcItem) return;
          const srcBmp = (srcItem as any)._bmp as ImageBitmap | undefined;
          if (srcBmp) {
            (clone as any)._bmp = srcBmp;
            clone.querySelectorAll('[data-img]').forEach((cc: HTMLCanvasElement) => {
              try {
                cc.width = srcBmp.width;
                cc.height = srcBmp.height;
                cc.getContext('2d')?.drawImage(srcBmp, 0, 0);
                cc.classList.remove('opacity-0');
                cc.style.display = 'block';
              } catch {}
            });
          }
        },
        onStart: (evt: any) => {
          if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
          document.body.classList.add('is-dragging-active');
          renderedCardsRef.current.forEach((c) => {
            const a = c.querySelector('[data-actions]') as HTMLElement;
            if (a) { a.style.opacity = '0'; a.style.pointerEvents = 'none'; }
          });
          const srcCard = evt.item;
          const srcId = srcCard?.getAttribute('data-id');
          lastDragSrcIdxRef.current = srcCard ? parseInt(srcCard.getAttribute('data-idx') ?? '-1', 10) : -1;

          // ── "RESİM FLASH'ı" DÜZELTMESİ (iPhone/iPad sürükleme anında) ──
          // cloneNode canvas pikseli KOPYALAMAZ → parmağın altındaki kopya
          // ilk karelerde boştur; orijinal kart ghost sınıfıyla %15'e iner →
          // göz "resim kaybolup geldi" (flash) görür. ghost 'start' olayından
          // ÖNCE DOM'a girer → aynı görevde, ilk boyamadan ÖNCE doldurulur.
          const fillDragCopies = (src: CanvasImageSource | null | undefined): boolean => {
            if (!src) return false;
            let ok = false;
            // YALNIZCA parmağın altındaki kopya (fallback/drag); asıl karta
            // dokunulmaz (silinme riski + gereksiz yeniden çizim yok).
            document.querySelectorAll('.tab-sortable-fallback [data-img], .tab-sortable-drag [data-img]').forEach((el) => {
              const cc = el as HTMLCanvasElement;
              if ((cc as any) === src) return; // canvas'ı KENDİSİNE çizme → silinir
              try {
                const sw = (src as any).width, sh = (src as any).height;
                if (!sw || !sh) return;
                cc.width = sw; cc.height = sh;
                cc.getContext('2d')?.drawImage(src, 0, 0);
                cc.classList.remove('opacity-0');
                cc.style.display = 'block';
                ok = true;
              } catch {}
            });
            return ok;
          };
          let dragFilledSync = false;

          if (srcId) {
            const srcMapping = mappingRef.current.find(m => m.id === srcId);
            if (srcMapping) {
              const cacheKey = `${srcMapping.fileId}_${srcMapping.pageIdx}`;
              const cached = lruRef.current.get(cacheKey);
              const cv = srcCard.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
              const isLoaded = cv && cv.width > 0 && !cv.classList.contains('opacity-0');

              if (!isLoaded && !cached) {
                const file = filesPoolRef.current[srcMapping.fileIdx];
                if (file) {
                  const low = file.name.toLowerCase();
                  if (low.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/)) {
                    bitmapFromImageFile(file, getTabletProfile().thumbnailSize).then((bmp) => {
                      if (!bmp) return;
                      lruRef.current.set(cacheKey, bmp);
                      (srcCard as any)._bmp = bmp;
                      const liveCv = srcCard.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
                      if (liveCv) {
                        liveCv.width = bmp.width; liveCv.height = bmp.height;
                        liveCv.getContext('2d')?.drawImage(bmp, 0, 0);
                        liveCv.classList.remove('opacity-0'); liveCv.style.display = 'block';
                      }
                    });
                  } else if (low.endsWith('.pdf')) {
                    const renderDragThumb = async () => {
                      try {
                        const _tp2 = getTabletProfile();
                        const thumbSize = poolRef.current ? poolRef.current.getThumbnailSize() : _tp2.thumbnailSize;
                        
                        const doc = await getSharedDoc(file, srcMapping.fileIdx);
                        const page = await doc.getPage(srcMapping.pageIdx + 1);
                        const nat = page.getViewport({ scale: 1 });
                        const sc = Math.min(thumbSize / nat.width, thumbSize / nat.height);
                        const vp = page.getViewport({ scale: sc });
                        const offscreen = document.createElement('canvas');
                        offscreen.width = Math.round(vp.width);
                        offscreen.height = Math.round(vp.height);
                        const ctx = offscreen.getContext('2d')!;
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(0, 0, offscreen.width, offscreen.height);
                        await page.render({ canvasContext: ctx, viewport: vp, canvas: offscreen }).promise;
                        // toBlob + blob:URL YOK → doğrudan ImageBitmap.
                        // SAFARI: createImageBitmap(canvas) desteklenmez → canvasToBitmap.
                        const bmp = await canvasToBitmap(offscreen);
                        lruRef.current.set(cacheKey, bmp);
                        (srcCard as any)._bmp = bmp;
                        const liveCv = srcCard.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
                        if (liveCv) {
                          liveCv.width = bmp.width; liveCv.height = bmp.height;
                          liveCv.getContext('2d')?.drawImage(bmp, 0, 0);
                          liveCv.classList.remove('opacity-0'); liveCv.style.display = 'block';
                        }
                      } catch (err) {
                        console.error('onChoose drag render error:', err);
                      }
                    };
                    renderDragThumb();
                  }
                }
              } else if (cached) {
                showThumb(srcCard, cached, rotationsRef.current[mappingRef.current.indexOf(srcMapping)] || 0);
              }

              // SİNYKRON DOLUM: kopya ilk boyamada BOŞ kalmasın → resim
              // anlık kaybolup geri gelmesin. Kaynak: bitmap → LRU → canvas.
              dragFilledSync =
                fillDragCopies((srcCard as any)._bmp) ||
                fillDragCopies(cached) ||
                fillDragCopies(cv && cv.width > 0 && !cv.classList.contains('opacity-0') ? cv : null);
            }
          }

          setTimeout(() => {
            if (dragFilledSync) return; // zaten doldu — tekrar boyamaya gerek yok
            const srcBmp = (srcCard as any)._bmp as ImageBitmap | undefined;
            if (!srcBmp) return;
            const cvs = document.querySelectorAll('.tab-sortable-fallback [data-img], .tab-sortable-drag [data-img], .tab-sortable-chosen [data-img]');
            cvs.forEach((el) => {
              const cc = el as HTMLCanvasElement;
              try {
                cc.width = srcBmp.width; cc.height = srcBmp.height;
                cc.getContext('2d')?.drawImage(srcBmp, 0, 0);
                cc.classList.remove('opacity-0');
                cc.style.display = 'block';
              } catch {}
            });
          }, 50);

          let dragActive = true;
          let currentX = 0;
          let currentY = 0;
          const hp = (e: TouchEvent | MouseEvent) => {
            if ('touches' in e && e.touches.length > 0) {
              currentX = e.touches[0].clientX;
              currentY = e.touches[0].clientY;
            } else if ('clientY' in e) {
              currentX = (e as MouseEvent).clientX;
              currentY = (e as MouseEvent).clientY;
            }
            lastDragPosRef.current = { x: currentX, y: currentY };
          };
          window.addEventListener('touchmove', hp, { passive: true });
          window.addEventListener('mousemove', hp, { passive: true });
          const scroller = scrollRef.current;
          const sRect = scroller ? scroller.getBoundingClientRect() : null;
          const ss = () => {
            if (!dragActive) return;
            if (scroller && sRect) {
              const dragY = lastDragPosRef.current.y;
              if (dragY > 0) {
                const relativeToScrollerTop = dragY - sRect.top;
                const relativeToScrollerBottom = sRect.bottom - dragY;
                const hz = 100;
                let amt = 0;
                if (relativeToScrollerTop < hz && relativeToScrollerTop > -50) {
                  const ratio = Math.max(0, (hz - relativeToScrollerTop) / hz);
                  amt = -Math.round(ratio * 25);
                } else if (relativeToScrollerBottom < hz && relativeToScrollerBottom > -50) {
                  const ratio = Math.max(0, (hz - relativeToScrollerBottom) / hz);
                  amt = Math.round(ratio * 25);
                }
                if (amt !== 0) {
                  scroller.scrollTop += amt;
                  syncVisibleCards();
                }
              }
            }
            requestAnimationFrame(ss);
          };
          requestAnimationFrame(ss);
          (window as any)._tabGridStop = () => { dragActive = false; window.removeEventListener('touchmove', hp); window.removeEventListener('mousemove', hp); };
        },
        onEnd: (evt) => {
          // swap temizliği ÖNCE (is-dragging-active hâlâ varken → anında, soluk iz yok)
          document.querySelectorAll('.tab-swap-target').forEach(el => el.classList.remove('tab-swap-target'));
          document.body.classList.remove('is-dragging-active');
          if (typeof (window as any)._tabGridStop === 'function') try { (window as any)._tabGridStop(); } catch {}

          renderedCardsRef.current.forEach(card => {
            card.style.transform = '';
            card.style.transition = '';
            card.style.scale = '';
          });

          processRenderQueue();

          const m = mappingRef.current;
          if (m.length < 2) return;

          const srcIdx = lastDragSrcIdxRef.current;
          if (srcIdx < 0 || srcIdx >= m.length) return;

          const scroll = scrollRef.current;
          if (!scroll) return;
          const rect = scroll.getBoundingClientRect();
          const { x: dropX, y: dropY } = lastDragPosRef.current;
          if (dropX === 0 && dropY === 0) return;

          const layout = layoutRef.current || updateLayout();
          const { cols, cardW, cardH, offsetX, gap } = layout;
          const rowH = cardH + gap;

          const relativeY = dropY - rect.top + scroll.scrollTop;
          const relativeX = dropX - rect.left;

          const row = Math.max(0, Math.floor(relativeY / rowH));
          const col = Math.max(0, Math.min(Math.floor((relativeX - offsetX) / (cardW + gap)), cols - 1));
          let targetIdx = Math.min(row * cols + col, m.length - 1);
          targetIdx = Math.max(0, targetIdx);

          if (targetIdx === srcIdx) return;

          // Saf 2 Eleman Takası (Swap) - Aradaki hiçbir eleman yerinden oynamaz
          const r = rotationsRef.current;
          const s = selectedPagesRef.current;

          const tempM = m[srcIdx];
          m[srcIdx] = m[targetIdx];
          m[targetIdx] = tempM;

          const tempR = r[srcIdx];
          r[srcIdx] = r[targetIdx] ?? 0;
          r[targetIdx] = tempR ?? 0;

          if (s.length > 0 && s[srcIdx] !== undefined && s[targetIdx] !== undefined) {
            const tempS = s[srcIdx];
            s[srcIdx] = s[targetIdx];
            s[targetIdx] = tempS;
          }

          lastDragSrcIdxRef.current = -1;
          setRefreshKey(k => k + 1);
          if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
        },
      });

      return () => {
        deadRef.current = true;
        if (typeof (window as any)._tabGridStop === 'function') try { (window as any)._tabGridStop(); } catch {}
        inner.removeEventListener('click', onClick);
        inner.removeEventListener('contextmenu', blockCtx);
        if (sortableRef.current) { sortableRef.current.destroy(); sortableRef.current = null; }
        document.body.classList.remove('is-dragging-active');
        renderedCardsRef.current.forEach(card => card.remove());
        renderedCardsRef.current.clear();
        lruRef.current.clear();
      };
    }, []);

    const loadFiles = useCallback(async (targetFiles: File[], startIndex: number, isAppend: boolean) => {
      isLoadingFilesRef.current = true;
      if (!isAppend) {
        mappingRef.current = [];
        rotationsRef.current = [];
        selectedPagesRef.current = [];
        docsRef.current.clear();
        docPromisesRef.current.clear();
        lruRef.current.clear();
        runningRenders.current = 0;
        renderQueueRef.current = [];
        renderedCardsRef.current.forEach(c => c.remove());
        renderedCardsRef.current.clear();
      }

      filesPoolRef.current = isAppend ? [...filesPoolRef.current, ...targetFiles] : [...targetFiles];

      const placeholders: MappingItem[] = [];
      const pdfFileInfos: { f: File; actualFi: number; fid: string; placeholderId: string }[] = [];

      for (let fi = 0; fi < targetFiles.length; fi++) {
        const actualFi = startIndex + fi;
        const f = targetFiles[fi];
        const fid = getFileId(f);
        const low = f.name.toLowerCase();
        const itemId = uid();

        placeholders.push({ id: itemId, fileId: fid, fileIdx: actualFi, pageIdx: 0 });

        if (low.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/)) {
          if (fi < 6) {
            // ilk 6 görseli ön ısıt: blob:URL YOK, doğrudan retina bitmap
            bitmapFromImageFile(f, getTabletProfile().thumbnailSize).then((bmp) => {
              if (bmp) lruRef.current.set(`${fid}_0`, bmp);
            });
          }
        } else if (low.endsWith('.pdf')) {
          pdfFileInfos.push({ f, actualFi, fid, placeholderId: itemId });
        }
      }

      if (isAppend) {
        mappingRef.current = [...placeholders, ...mappingRef.current];
        rotationsRef.current = [...placeholders.map(() => 0), ...rotationsRef.current];
      } else {
        mappingRef.current = [...placeholders];
        rotationsRef.current = placeholders.map(() => 0);
      }
      selectedPagesRef.current = mappingRef.current.map((_, i) => i);
      setTotalItems(mappingRef.current.length);
      if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);

      if (scrollRef.current) scrollRef.current.scrollTop = 0;

      isLoadingFilesRef.current = false;

      if (pdfFileInfos.length > 0) {
        // PDF işlemeyi setTimeout ile erteleyerek görsellerin ve ilk beyaz kartların anında basılmasını sağlıyoruz!
        setTimeout(async () => {
          if (deadRef.current) return;
          try {
            const pdfjsLib = await getPdfjs();
            if (deadRef.current) return;

            // CPU'nun kilitlenmesini önlemek için PDF dosyalarını sırayla (ardışıl) işliyoruz
            for (const { f, actualFi, fid, placeholderId } of pdfFileInfos) {
              if (deadRef.current) return;
              try {
                const doc = await getSharedDoc(f, actualFi);
                if (deadRef.current) return;
                const numPages = doc.numPages;

                if (numPages > 1) {
                  const placeholderIdx = mappingRef.current.findIndex(m => m.id === placeholderId);
                  if (placeholderIdx !== -1) {
                    const extraPages: MappingItem[] = [];
                    for (let p = 1; p < numPages; p++) {
                      extraPages.push({ id: uid(), fileId: fid, fileIdx: actualFi, pageIdx: p });
                    }
                    mappingRef.current.splice(placeholderIdx + 1, 0, ...extraPages);
                    rotationsRef.current.splice(placeholderIdx + 1, 0, ...extraPages.map(() => 0));
                    selectedPagesRef.current = mappingRef.current.map((_, i) => i);
                    setTotalItems(mappingRef.current.length);
                    if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
                    processRenderQueue();
                  }
                }
                // Diğer PDF dosyasına geçmeden önce tarayıcının render işlemini ve GC'nin çalışması için es veriyoruz
                const sleepMs = getSmartDeviceManager().isLowEndDevice() ? 150 : 50;
                await new Promise(resolve => setTimeout(resolve, sleepMs));
              } catch (e: any) {
                console.error('PDF fetch doc error:', e);
                // ── DOSYA SORUN KATMANI: şifreli / bozuk PDF (tablet) ──
                const msg = String(e?.message || e || '');
                const isPw = e?.name === 'PasswordException' || e?.code === 1 || e?.code === 2 || /password|şifre|encrypt/i.test(msg);
                setFileIssue(fid, isPw ? 'password' : 'damaged', f.name);
                if (isPw) {
                  showError('alerts.passwordProtected', { fileName: f.name }, { variant: 'warning' });
                } else {
                  showError('alerts.damagedFile', { fileName: f.name }, { variant: 'error' });
                }
              }
            }
          } catch (e) {
            console.error('PDF init/processing error:', e);
          } finally {
            isLoadingFilesRef.current = false;
            processRenderQueue();
          }
        }, 150);
      }

    }, [onMappingChange]);

    useEffect(() => {
      if (files.length === 0) {
        mappingRef.current = [];
        rotationsRef.current = [];
        selectedPagesRef.current = [];
        docsRef.current.clear();
        lruRef.current.clear();
        renderedCardsRef.current.forEach(c => c.remove());
        renderedCardsRef.current.clear();
        setTotalItems(0);
        return;
      }

      const prevLen = filesPoolRef.current.length;
      if (files.length > prevLen) {
        const newFiles = files.slice(prevLen);
        loadFiles(newFiles, prevLen, true);
      } else if (files.length < prevLen) {
        const newFileIds = new Set(files.map(f => getFileId(f)));
        for (let fi = filesPoolRef.current.length - 1; fi >= 0; fi--) {
          const f = filesPoolRef.current[fi];
          const fid = getFileId(f);
          if (!newFileIds.has(fid)) {
            const nextMapping: MappingItem[] = [];
            const nextRots: number[] = [];
            for (let j = 0; j < mappingRef.current.length; j++) {
              const item = mappingRef.current[j];
              if (item.fileIdx !== fi) {
                nextMapping.push({
                  ...item,
                  fileIdx: item.fileIdx > fi ? item.fileIdx - 1 : item.fileIdx
                });
                nextRots.push(rotationsRef.current[j] || 0);
              } else {
                const oldCard = renderedCardsRef.current.get(item.id);
                if (oldCard) {
                  oldCard.remove();
                  renderedCardsRef.current.delete(item.id);
                }
              }
            }
            mappingRef.current = nextMapping;
            rotationsRef.current = nextRots;

            const newDocs = new Map<number, any>();
            const newDocPromises = new Map<number, Promise<any>>();
            docsRef.current.forEach((doc, oldFi) => {
              if (oldFi !== fi) {
                newDocs.set(oldFi > fi ? oldFi - 1 : oldFi, doc);
              }
            });
            docPromisesRef.current.forEach((promise, oldFi) => {
              if (oldFi !== fi) {
                newDocPromises.set(oldFi > fi ? oldFi - 1 : oldFi, promise);
              }
            });
            docsRef.current = newDocs;
            docPromisesRef.current = newDocPromises;
            filesPoolRef.current.splice(fi, 1);
          }
        }
        selectedPagesRef.current = mappingRef.current.map((_, i) => i);
        setTotalItems(mappingRef.current.length);
        if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
      } else if (files.length !== prevLen) {
        filesPoolRef.current = [...files];
        loadFiles(files, 0, false);
      }
    }, [files.length, tool.id]);

    useEffect(() => {
      if (files.length > 0 && mappingRef.current.length === 0) {
        loadFiles(files, 0, false);
      }
    }, [tool.id]);

    const closePreview = useCallback(() => { setPreviewIndex(-1); setPreviewThumb(''); }, []);

    const updatePreviewThumb = useCallback((idx: number) => {
      if (idx < 0 || idx >= mappingRef.current.length) {
        setPreviewThumb('');
        return;
      }
      const m = mappingRef.current[idx];
      const cacheKey = `${m.fileId}_${m.pageIdx}`;
      const bmp = lruRef.current.get(cacheKey);
      if (bmp) {
        try {
          const cv = document.createElement('canvas');
          cv.width = bmp.width;
          cv.height = bmp.height;
          const ctx = cv.getContext('2d');
          if (ctx) {
            ctx.drawImage(bmp, 0, 0);
            setPreviewThumb(cv.toDataURL('image/jpeg', 0.9));
            return;
          }
        } catch {}
      }
      const file = filesPoolRef.current[m.fileIdx];
      if (file) {
        const low = file.name.toLowerCase();
        if (low.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/)) {
          setPreviewThumb(URL.createObjectURL(file));
          return;
        }
      }
      setPreviewThumb('');
    }, []);

    const previewNav = useCallback((dir: number) => {
      setPreviewIndex(prev => {
        const next = prev + dir;
        if (next < 0 || next >= mappingRef.current.length) return prev;
        updatePreviewThumb(next);
        return next;
      });
    }, [updatePreviewThumb]);

    return (
      <div className="tab-grid-root w-full max-w-6xl mx-auto lg:px-4 lg:pb-32">
        <style dangerouslySetInnerHTML={{ __html: `
          .tab-grid-root { position: fixed; top: 64px; left: 0; right: 0; bottom: 0; z-index: 50; max-width: none; margin: 0; padding: 0 16px; background: #f3f3f5; }
          .tab-grid-scroll { height: 100% !important; box-sizing: border-box; overflow-x: hidden; scrollbar-width: none; padding-top: 16px; padding-bottom: 100px; }
          .tab-grid-scroll::-webkit-scrollbar { display: none; }
          .tab-grid-card > div { border-radius: 12px !important; }
          .tab-sortable-ghost { opacity: 0.15 !important; scale: 0.97 !important; background: #f8fafc !important; border: 2px dashed #cbd5e1 !important; box-shadow: none !important; transition: none !important; animation: none !important; }
          .tab-sortable-ghost [data-thumb], .tab-sortable-ghost p { visibility: hidden !important; opacity: 0 !important; }
          /* ── PC desk-card:hover ile aynı kırmızı çerçeve (port).
             SADECE gerçek fare varsa: dokunmatikte :hover yapışkan kalıp
             her dokunulan kartta kırmızı çerçeve donuyordu. ── */
          @media (hover: hover) and (pointer: fine) {
            .tab-grid-card:hover > div { border-color: #fca5a5 !important; box-shadow: 0 10px 24px -4px rgba(222,48,41,0.1), 0 4px 10px rgba(15,23,42,0.03) !important; }
            .tab-grid-card:hover [data-badge] { color: #de3029 !important; border-color: rgba(254,202,202,0.9) !important; background: #ffffff !important; }
            .tab-grid-card:hover [data-filename] { color: #334155 !important; }
          }
          /* ── Sürükleme: kırmızı çerçeve İÇ div'de (kökte eski gri kenarla çiftlenmesin) ── */
          .tab-sortable-chosen { scale: 1.05 !important; box-shadow: 0 4px 16px rgba(222,48,41,0.15) !important; z-index: 999999 !important; transition: none !important; animation: none !important; will-change: transform; }
          /* transition: none — iç div'deki transition-colors 200ms'lik geçişi sürükleme
             durumlarında soluk iz + sürekli repaint (takılma) yapıyordu; PC'de anında. */
          .tab-sortable-chosen > div { border: 2px dashed #de3029 !important; background: rgba(254,242,242,0.6) !important; transition: none !important; }
          .tab-sortable-chosen [data-actions] { opacity: 0 !important; pointer-events: none !important; }
          .tab-sortable-drag { opacity: 1 !important; scale: 1.05 !important; box-shadow: 0 4px 16px rgba(222,48,41,0.15) !important; z-index: 999999 !important; transition: none !important; animation: none !important; will-change: transform; }
          .tab-sortable-drag > div { border: 2px dashed #de3029 !important; background: rgba(254,242,242,0.6) !important; transition: none !important; }
          .tab-sortable-drag [data-actions] { opacity: 0 !important; pointer-events: none !important; }
          .tab-sortable-fallback { pointer-events: none !important; z-index: 999999 !important; opacity: 0.97 !important; scale: 1.06 !important; box-shadow: 0 16px 36px rgba(15,23,42,0.25), 0 4px 12px rgba(222,48,41,0.2) !important; transition: none !important; animation: none !important; will-change: top, left; }
          .tab-sortable-fallback > div { border: 2px solid #de3029 !important; border-radius: 12px !important; background: #ffffff !important; transition: none !important; }
          .tab-sortable-fallback [data-actions] { opacity: 0 !important; pointer-events: none !important; }
          .tab-swap-target { transform: scale(1.03) !important; transition: transform 0.1s ease !important; }
          .tab-swap-target > div { border: 2px dashed #de3029 !important; background: rgba(254,242,242,0.5) !important; box-shadow: 0 4px 16px rgba(222,48,41,0.15) !important; transition: none !important; }
          .tab-grid-card { touch-action: pan-y !important; -webkit-tap-highlight-color: transparent !important; user-select: none !important; -webkit-user-select: none !important; cursor: grab; contain: layout style; }
          body.is-dragging-active { user-select: none !important; -webkit-user-select: none !important; touch-action: none !important; }
          body.is-dragging-active .tab-grid-card { touch-action: none !important; transition: none !important; }
          /* Sürükleme boyunca İÇ div'de tüm geçişler kapalı: sınıf ekleme/çıkarma
             (swap-target her onMove'da) anında olsun — soluk iz + repaint yok. */
          body.is-dragging-active .tab-grid-card > div { transition: none !important; }
          .mob-preview-overlay { position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,0.96);display:flex;align-items:center;justify-content:center;flex-direction:column;animation:mobFadeIn .15s ease;touch-action:none; }
          @keyframes mobFadeIn{from{opacity:0}to{opacity:1}}
          .mob-preview-img{max-width:95vw;max-height:85vh;object-fit:contain;border-radius:8px;box-shadow:0 0 80px rgba(0,0,0,0.6);touch-action:none;}
          .mob-preview-close{position:absolute;top:16px;right:16px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,0.12);border:none;color:#fff;font-size:28px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(10px);transition:background .2s;}
          .mob-preview-close:hover{background:rgba(255,255,255,0.3);}
          .mob-preview-nav{position:absolute;top:50%;transform:translateY(-50%);width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,0.1);border:none;color:#fff;font-size:24px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(10px);transition:background .2s;}
          .mob-preview-nav:hover{background:rgba(255,255,255,0.25);}
          .mob-preview-nav.prev{left:12px;}
          .mob-preview-nav.next{right:12px;}
          .mob-preview-counter{position:absolute;bottom:24px;color:rgba(255,255,255,0.8);font-size:14px;font-weight:500;background:rgba(0,0,0,0.5);padding:8px 18px;border-radius:20px;backdrop-filter:blur(10px);}
        `}} />

        <div
          ref={scrollRef}
          className="w-full overflow-y-auto tab-grid-scroll"
          style={{ height: 'calc(100vh - 160px)', WebkitOverflowScrolling: 'touch' }}
        >
          <div
            ref={innerRef}
            className="relative w-full"
          />
        </div>

        {previewIndex >= 0 && (
          <div className="mob-preview-overlay" onClick={closePreview}>
            <button className="mob-preview-close" onClick={closePreview}>&times;</button>
            {previewIndex > 0 && (
              <button className="mob-preview-nav prev" onClick={(e) => { e.stopPropagation(); previewNav(-1); }}>&lsaquo;</button>
            )}
            {previewIndex < mappingRef.current.length - 1 && (
              <button className="mob-preview-nav next" onClick={(e) => { e.stopPropagation(); previewNav(1); }}>&rsaquo;</button>
            )}
            {previewThumb && <img src={previewThumb} className="mob-preview-img" onClick={(e) => e.stopPropagation()} />}
            <div className="mob-preview-counter">{previewIndex + 1} / {mappingRef.current.length}</div>
          </div>
        )}
      </div>
    );
  }
);

TabletOptimizedGrid.displayName = 'TabletOptimizedGrid';
export default TabletOptimizedGrid;
