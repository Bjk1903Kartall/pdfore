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
  isTablet?: boolean;
  pdfjsLib: any;
  onWorkerRender?: (req: { file: File; pageIndex: number; docKey: string; maxWidth: number; quality: number }) => Promise<{ bitmap: ImageBitmap; width: number; height: number } | null>;
  // MOBİL PERFORMANS #1: Sayfa sayısı artık worker'da okunur (ana thread'e
  // sıfır bayt). 0 dönerse loadFiles eski getSharedDoc yoluna düşer (fallback).
  onGetNumPages?: (file: File, docKey: string) => Promise<number>;
}

export interface MobileOptimizedGridHandle {
  getMapping: () => MappingItem[];
  getRotations: () => number[];
  getSelectedPages: () => number[];
  getFiles: () => File[];
  reverseItems: () => void;
  sortAlphabetically: () => void;
}

let _id = 0;
const uid = () => 'm' + (++_id) + Math.random().toString(36).slice(2, 6);

const GAP = 20;
const MOBILE_GAP = 16;

const _sdm = getSmartDeviceManager();
const getProfile = () => {
  const s = _sdm.getSettings();
  return {
    thumbnailSize: s.thumbnailSize,
    quality: s.quality,
    lruMax: s.lruMax,
    maxConcurrent: s.maxConcurrent,
    buffer: s.preloadAhead + 1,
    preloadAhead: s.preloadAhead,
    workerCount: s.workerCount,
    canvasClass: s.ram <= 2 ? 'small' as const : s.ram <= 4 ? 'medium' as const : 'large' as const,
  };
};

const ZOOM_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>';
const ROT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85.83 6.72 2.24L21 7"></path><path d="M21 3v4h-4"></path></svg>';
const DEL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';

// ImageBitmap LRU — byte bütçeli, evict'te bitmap.close(). blob:URL YOK.
// Tek sahiplik: bu cache bitmap'e sahiptir; görünmeyen en eski bitmap anında
// donanım seviyesinde imha edilir (VRAM/bellek sızmaz). Bayt bütçesi sayfa
// yerine BAYT'a bakar → 100.000 sayfalık PDF'te bile RAM sabit kalır.
interface CachedThumb { bmp: ImageBitmap; bytes: number; }
function getAndroidLruByteCap(): number {
  if (isIosDevice()) return 96 * 1024 * 1024;
  const ram = _sdm.getSettings().ram || 2;
  if (ram <= 1) return 20 * 1024 * 1024;
  if (ram <= 2) return 32 * 1024 * 1024;
  if (ram <= 4) return 64 * 1024 * 1024;
  return 96 * 1024 * 1024;
}
class LRUCache {
  private cache = new Map<string, CachedThumb>();
  private maxSize: number;
  private bytes = 0;
  private byteCap: number;
  constructor(maxSize: number, byteCap = getAndroidLruByteCap()) {
    this.maxSize = Math.max(40, maxSize);
    this.byteCap = byteCap;
  }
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
    // bayt veya adet tavanı aşılırsa en ESKİ bitmap'i kapat+imha et
    while ((this.bytes + bytes > this.byteCap || this.cache.size >= this.maxSize) && this.cache.size > 0) {
      const k = this.cache.keys().next().value as string | undefined;
      if (k === undefined) break;
      const old = this.cache.get(k)!;
      this.cache.delete(k);
      this.bytes -= old.bytes;
      try { old.bmp.close(); } catch {} // donanım seviyesinde anında imha
    }
    this.cache.set(key, { bmp, bytes });
    this.bytes += bytes;
  }
  has(key: string) { return this.cache.has(key); }
  trimOffscreen(keepKeys: Set<string>) {
    for (const [k, old] of Array.from(this.cache.entries())) {
      if (keepKeys.has(k)) continue;
      this.cache.delete(k);
      this.bytes = Math.max(0, this.bytes - old.bytes);
      try { old.bmp.close(); } catch {}
    }
  }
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
  el.className = 'mob-grid-card';
  el.style.cssText = 'position:absolute;';

  const badgeColor = badge.startsWith('#') ? badge : '#3b82f6';
  const isIos = isIosDevice();
  const cardShadow = isIos
    ? 'shadow-[0_2px_6px_rgba(15,23,42,0.03),0_6px_16px_rgba(15,23,42,0.02)] transition-colors duration-200'
    : 'shadow-xs';
  const paperShadow = isIos
    ? 'shadow-[inset_0_1px_3px_rgba(15,23,42,0.04),0_2px_6px_rgba(15,23,42,0.03)]'
    : 'shadow-xs';
  const canvasExtraClass = isIos
    ? 'opacity-0 transition-opacity duration-150 drop-shadow-md rounded-xs'
    : 'opacity-0 rounded-xs';

  el.innerHTML = `
    <div class="w-full h-full bg-gradient-to-b from-[#fcfdfe] to-[#f1f5f9] rounded-xl border border-slate-300/75 flex flex-col ${cardShadow} overflow-hidden active:border-red-300">
      <div class="relative w-full flex-grow overflow-hidden">
        <!-- pdfore sayfa numarası rozeti (masaüstü desk-badge ile aynı) -->
        <span data-badge class="absolute top-2 left-2 z-30 text-[11px] font-bold leading-none text-slate-600 bg-white/90 px-[7px] py-[3px] rounded-md border border-slate-300/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] pointer-events-none">#${idx + 1}</span>
        <!-- Belge kâğıdı önizlemesi (masaüstü desk-thumb A4 oranı — üst 26px rozet payı, alt 4px dosya adı boşluğu; 34px'lik adı barı zaten bu alanın DIŞINDA) -->
        <div data-paper class="absolute top-[26px] left-1/2 -translate-x-1/2 h-[calc(100%-30px)] aspect-[127/180] max-w-[calc(100%-24px)] bg-[#e2e8f0] border border-slate-300/60 rounded-md overflow-hidden flex items-center justify-center ${paperShadow}">
          <!-- Clear Lightweight Placeholder Badge (Crystal clear indicator for low-RAM and fast scrolling) -->
          <div data-placeholder class="absolute inset-0 flex flex-col items-center justify-center p-2 text-center pointer-events-none">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center mb-1 shadow-xs" style="background-color: ${badgeColor}15; color: ${badgeColor};">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                <polyline points="14 2 14 8 20 8"></polyline>
              </svg>
            </div>
            <span class="text-xs font-bold px-2 py-0.5 rounded-full" style="background-color: ${badgeColor}15; color: ${badgeColor};">Sayfa ${pageNum}</span>
          </div>
          <canvas data-img width="120" height="120" style="width:100%;height:100%;object-fit:contain;display:none;z-index:2;" class="${canvasExtraClass}"></canvas>
        </div>
      </div>
      <div class="relative w-full h-[34px] shrink-0 px-2 flex items-center justify-center">
        <p data-filename class="text-[11px] leading-[15px] font-medium text-slate-500 truncate max-w-full text-center" title="${fn}">${fn}</p>
        <!-- P10: 3 buton resmin DIŞINA — kartın alt çubuğunun sağına taşındı.
             Resim alanı artık %100 temiz → basınca ne taşınacağı belli.
             VARSAYILAN GİZLİ: karta çabuk dokununca belirir, başka karta
             dokununca kaybolur. BUTONLARDA pointer-events-auto YOK —
             gizliyken container'ın none'unu miras alır → görünmezken
             TIKLANAMAZ (eski hâlde görünmez butonlara basılıp
             yanlışlıkla silme/döndürme olabiliyordu). -->
        <div data-actions class="absolute right-1 top-1/2 -translate-y-1/2 z-30 flex items-center gap-[2px] px-[5px] py-[2px] rounded-full bg-white/95 border border-slate-200/95 shadow-[0_4px_12px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.05)]" style="opacity:0;pointer-events:none;">
          <button data-action="zoom" data-gidx="${idx}" aria-label="Büyüt" class="w-6 h-6 flex items-center justify-center rounded-full text-slate-500 transition-transform duration-150 active:scale-90 hover:bg-slate-100 hover:text-slate-900">${ZOOM_SVG}</button>
          <button data-action="rotate" data-gidx="${idx}" aria-label="Döndür" class="w-6 h-6 flex items-center justify-center rounded-full text-slate-500 transition-transform duration-150 active:scale-90 hover:bg-blue-50 hover:text-blue-600">${ROT_SVG}</button>
          <button data-action="remove" data-gidx="${idx}" aria-label="Sil" class="w-6 h-6 flex items-center justify-center rounded-full text-red-500 transition-transform duration-150 active:scale-90 hover:bg-red-50 hover:text-red-600">${DEL_SVG}</button>
        </div>
      </div>
    </div>`;
  return el;
}

// P11 + DÜZELTME A: encode (JPEG küçültme + disk yazımı) SERİ KUYRUK.
// Eski hâl: sürükleme boyunca her iş için ayrı setInterval(250ms) kuruluyordu →
// bırakınca TÜM encode'lar AYNI tick'te patlıyordu (117-134ms donma) ve
// yükleme sırasında hepsi hemen satır içi çalışıyordu (150-304ms uzun görev).
// Yeni: TEK kuyruk, iş başına 30ms boşluk, sürükleme sürerken kuyruk bekler.
// Sadece disk önbelleği yazılır — ekrandaki resim LRU'dan gelir, gecikme
// görünmez. Kuyruk 200 işi geçerse EN ESKİ iş düşer (disk cache opsiyoneldir).
const encodeQueue: Array<() => void | Promise<void>> = [];
let encodePumpRunning = false;
const ENCODE_QUEUE_MAX = 200;

function whenNotDragging(fn: () => void | Promise<void>) {
  if (encodeQueue.length >= ENCODE_QUEUE_MAX) encodeQueue.shift();
  encodeQueue.push(fn);
  if (!encodePumpRunning) {
    encodePumpRunning = true;
    (async () => {
      try {
        while (encodeQueue.length) {
          // Sürükleme sürerse bekle (en fazla 10sn → sonra yine çalıştır).
          let waited = 0;
          while (document.body.classList.contains('is-dragging-active') && waited < 10000) {
            await new Promise((r) => setTimeout(r, 100));
            waited += 100;
          }
          const job = encodeQueue.shift();
          if (!job) break;
          try { await job(); } catch { /* encode hatası sessiz — görsel etkilenmez */ }
          // İşler arası boşluk: ana thread'in nefes alması (frame düşmesin).
          await new Promise((r) => setTimeout(r, 30));
        }
      } finally {
        encodePumpRunning = false;
      }
    })();
  }
}

function showThumb(card: HTMLElement, bmp: ImageBitmap, rot: number, knownBox?: { w: number; h: number }) {
  // P11: sürükleme boyunca ana thread'e ÇİZİM YOK. canvas.width yazımı +
  // drawImage + style güncellemesi parmağın altında frame düşürüyordu
  // ("yer değiştirme donuyor/kasıyor"). Bitmap zaten LRU'da → bırakınca
  // onEnd → setRefreshKey → syncVisibleCards aynı bitmap'i çizer (1 kare
  // gecikme). Sürükleme kopyasının doldurulması showThumb'dan BAĞIMSIZ
  // (fillDragCopies) → parmağın altındaki resim eksilmez.
  if (document.body.classList.contains('is-dragging-active')) return;
  const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
  if (!cv) return;
  const placeholder = card.querySelector('[data-placeholder]') as HTMLElement | null;
  try {
    const w = bmp.width, h = bmp.height;
    if (w <= 0 || h <= 0) return;
    // Aynı bitmap zaten çiziliyse canvas'a dokunma. cv.width ataması canvas'ı
    // TEMİZLER → kart yer değiştirdiğinde/rotate edildiğinde onlarca kart
    // boşalıp yeniden doluyordu (bırakınca takılma + "resim alanı dönüp
    // kasıyor" şikayeti). Pikseller aynıysa yalnız sığdırma + dönüş güncellenir.
    const alreadyDrawn = (card as any)._bmp === bmp && cv.width === w && cv.height === h;
    const box = cv.parentElement;
    const boxW = knownBox && knownBox.w > 0 ? knownBox.w : (box ? box.clientWidth : 0);
    const boxH = knownBox && knownBox.h > 0 ? knownBox.h : (box ? box.clientHeight : 0);
    // ERKEN ÇIKIŞ: resim, ölçü ve dönüş aynıysa HİÇ dokunma. (5. düzeltme)
    // Aynı kart üzerine tekrar sığdırma → canvas width ataması, display ve
    // transform yazımı tekrarlanıyor, resim silişip yeniden doluyordu
    // → "resim hareket ediyor + kalitesi bozuluyor + donuyor".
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
      ctx.drawImage(bmp, 0, 0); // zero-copy GPU çizim — blob:URL/img YOK
    }
    // A4 kâğıt kutusu dikdörtgen → 90° döndürmede contain hesabı TERS çevrilir
    // (yoksa döndürülmüş önizleme kenarlardan kırpılır). Kutu ölçüsü alınıp
    // bitmap orana göre sığdırılır; dönüş CSS transform ile uygulanır.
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
  } catch {
    // kapatılmış (close edilmiş) bitmap: kart boş kalmasın, yeniden iste
  }
  if (placeholder) placeholder.style.opacity = '0';
}

function hideThumb(card: HTMLElement) {
  const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
  if (cv) { cv.classList.add('opacity-0'); cv.style.display = 'none'; }
  const placeholder = card.querySelector('[data-placeholder]') as HTMLElement | null;
  if (placeholder) placeholder.style.opacity = '1';
}

// Blob/File → ImageBitmap (blob:URL asla üretilmez). Başarısızsa null.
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

// Görsel dosyasından RETINA ölçekli bitmap: DPR×thumbSize pikselde çözülür,
// ekranda CSS boyutuna küçültülünce keskin olur. Seçenek desteklemeyen
// tarayıcılarda (eski Safari) sade createImageBitmap'a düşer.
async function bitmapFromImageFile(file: Blob, thumbSize: number): Promise<ImageBitmap | null> {
  if (isIosDevice()) {
    const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
    const target = Math.round(thumbSize * dpr);
    try {
      return await createImageBitmap(file, { resizeWidth: target, resizeQuality: 'high' } as any);
    } catch {
      return blobToBitmap(file);
    }
  }
  const dprCap = _sdm.isLowEndDevice() ? 1.5 : 2;
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, dprCap);
  const target = Math.max(96, Math.round(thumbSize * dpr));
  try {
    return await createImageBitmap(file, {
      resizeWidth: target,
      resizeQuality: 'medium',
      imageOrientation: 'from-image',
    } as any);
  } catch {
    try {
      return await createImageBitmap(file, { resizeWidth: target, resizeQuality: 'low' } as any);
    } catch {
      try {
        const resized = await resizeImageAsync(file as File, target, 0.75);
        return resized ? await blobToBitmap(resized) : null;
      } catch {
        return null;
      }
    }
  }
}

// Bitmap'i kalıcı (disk) önbelleğe JPEG olarak yaz — YALNIZCA diske; ekrana
// asla blob verilmez. Yavaş/desteklenmiyorsa sessizce atlanır.
async function cacheSetThumb(
  key: string,
  bmp: ImageBitmap,
  quality: number,
  setFn?: (k: string, v: Blob) => Promise<void>
) {
  if (!setFn) return;
  try {
    if (typeof OffscreenCanvas === 'undefined') return;
    const oc = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = oc.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(bmp, 0, 0);
    const blob = await oc.convertToBlob({ type: 'image/jpeg', quality });
    await setFn(key, blob);
  } catch {}
}

const MobileOptimizedGrid = forwardRef<MobileOptimizedGridHandle, Props>(
  ({ files, tool, getFileBadgeColor, Icon, onRemoveFile, onMappingChange, isTablet, onWorkerRender, onGetNumPages }, ref) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    const zoomingRef = useRef(false);   // iOS-10: yaklaştırma sırasında RO ölçümü askıda
    const zoomEndRef = useRef(false);   // yaklaştırma bitince layout tazelensin
    const sortableRef = useRef<ReturnType<typeof Sortable.create> | null>(null);
    const filesPoolRef = useRef<File[]>([]);
    const mappingRef = useRef<MappingItem[]>([]);
    const rotationsRef = useRef<number[]>([]);
    const selectedPagesRef = useRef<number[]>([]);
    const docsRef = useRef<Map<number, any>>(new Map());
    const lruRef = useRef(new LRUCache(getProfile().lruMax));
    const getFileId = useCallback((file: File) => `${file.name}-${file.size}-${file.lastModified}`, []);
    const runningRenders = useRef(0);
    const renderProgressRef = useRef(Date.now());
    const renderQueueRef = useRef<{ id: string; priority: number }[]>([]);
    // iOS: başarısız kart TEKRAR denenir (kalıcı boş kart yok).
    // Android/PC'de bu harita hiç okunmaz → davranış değişmez.
    const renderRetryRef = useRef<Map<string, number>>(new Map());
    const inflightThumbsRef = useRef<Set<string>>(new Set());
    const paperBoxRef = useRef<{ cardW: number; cardH: number; w: number; h: number } | null>(null);
    const renderedCardsRef = useRef<Map<string, HTMLElement>>(new Map());
    const idToIdxRef = useRef<Map<string, number>>(new Map());
    const queuedIdsRef = useRef<Set<string>>(new Set());
    const queueDirtyRef = useRef(false);
    const activeDragIdRef = useRef<string | null>(null);
    const rebuildIdMap = useCallback(() => {
      const map = new Map<string, number>();
      const arr = mappingRef.current;
      for (let i = 0; i < arr.length; i++) map.set(arr[i].id, i);
      idToIdxRef.current = map;
    }, []);
    // getFileBadgeColor her ToolView render'ında YENİ kimlik alıyordu →
    // syncVisibleCards kimliği de değişiyor → effect her render'da rAF ile
    // full sync çağırıyordu (kart çalkantısı). Ref ile kimlik sabitlenir.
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
    const fileInputRef = useRef<HTMLInputElement>(null);
    const visibleRangeRef = useRef({ start: 0, end: 0 });
    const lastDragPosRef = useRef({ x: 0, y: 0 });
    const lastDragSrcIdxRef = useRef(-1);
    // Sürükleme hedefi (onMove) — her harekette TÜM document'i taramak yerine
    // O(1): eski hâlde her touchmove'ta querySelectorAll tüm DOM'u geziyordu
    // → iPhone'da sürüklerken kasma. Sınıf davranışı AYNEN aynı.
    const swapTargetRef = useRef<HTMLElement | null>(null);
    const layoutRef = useRef<{ containerW: number; viewH: number; cols: number; offsetX: number; cardW: number; cardH: number; gap: number; rowH: number } | null>(null);
    const layoutChangedRef = useRef(true);
    const isSortAscRef = useRef<boolean | null>(null);
    const [previewIndex, setPreviewIndex] = useState(-1);
    const [previewThumb, setPreviewThumb] = useState('');
    // ── MOBİL PERFORMANS #7 (Bellek hijyeni — kasılma sızıntısı) ──
    // Zoom'da üretilen blob URL'ler revoke EDİLMİYORDU → her sayfa
    // gezintisinde bellek sızıyor, 10 dakika kullanınca kasılma başlıyordu.
    // previewUrlRef aktif blob URL'i tutar; her yeni değer öncesi eskisi
    // serbest bırakılır (revoke idempotent → çift çağrım zararsız).
    const previewUrlRef = useRef<string>('');
    const setPreviewThumbSafe = useCallback((v: string) => {
      if (previewUrlRef.current) {
        try { URL.revokeObjectURL(previewUrlRef.current); } catch {}
        previewUrlRef.current = '';
      }
      if (v.startsWith('blob:')) previewUrlRef.current = v;
      setPreviewThumb(v);
    }, []);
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
            : (_sdm.isLowEndDevice() ? 1 : 3);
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
    // P7: sürükleme sırasında ertelenen flush (sayfa ekleme) — bırakınca uygulanır
    const pendingFlushFnRef = useRef<(() => void) | null>(null);
    // P9: sürükleme bitiş zamanı — hemen ardından gelen sahte tıklama iptal edilir
    const lastDragEndRef = useRef(0);
    // HYPER-SCROLL FRENİ: kaydırma hızı (px/ms) ölçülür; hızlı kaydırmada render
    // kuyruğu tamamen durur, parmak YAVAŞLAYINCA/DURUNCA ekrandakiler render edilir.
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
        rebuildIdMap();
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
        rebuildIdMap();
        const len = mappingRef.current.length;
        selectedPagesRef.current = mappingRef.current.map((_, i) => i);
        setTotalItems(len);
        setRefreshKey(k => k + 1);
        if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
      }
    }));

    const updateLayout = useCallback(() => {
      const scroll = scrollRef.current;
      const containerW = scroll ? scroll.clientWidth : 360;
      const viewH = scroll ? scroll.clientHeight : 400;
      let layout;
      if (isTablet) {
        // iOS-16: iPad AYNI dosyayı açar → sütun ve kart GENİŞLİĞE göre seçilir.
        // 500-820px → 3 sütun, 820-1100 → 4, 1100+ → 5. Kart her genişlikte
        // satırı tam doldurur (boşluk kalmaz), tavan 260px (dev kart olmaz).
        const gap = 16;
        const pad = 8;
        const avail = Math.max(240, containerW - pad * 2);
        const cols = avail >= 1100 ? 5 : avail >= 820 ? 4 : 3;
        const cardW = Math.max(140, Math.min(260, Math.floor((avail - (cols - 1) * gap) / cols)));
        const cardH = Math.round(cardW * 1.2);
        const rowH = cardH + gap;
        const totalGridW = cols * cardW + (cols - 1) * gap;
        const offsetX = Math.max(0, (containerW - totalGridW) / 2);
        layout = { containerW, viewH, cols, offsetX, cardW, cardH, gap, rowH };
      } else {
        const isMobile = containerW < 500;
        const cardW = isMobile ? 180 : 170;
        const cardH = isMobile ? Math.round(cardW * 1.2) : 215;
        const gap = isMobile ? MOBILE_GAP : 16;
        const rowH = cardH + gap;
        const cols = isMobile ? 1 : Math.max(1, Math.floor((containerW + gap) / (cardW + gap)));
        const totalGridW = cols * cardW + (cols - 1) * gap;
        const offsetX = Math.max(0, (containerW - totalGridW) / 2);
        layout = { containerW, viewH, cols, offsetX, cardW, cardH, gap, rowH };
      }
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
    }, [isTablet]);

    const getCardPos = useCallback((index: number, cols: number, offsetX: number, cardW: number, gap: number, cardH: number) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      return { top: row * (cardH + gap), left: offsetX + col * (cardW + gap) };
    }, []);

    const processRenderQueue = useCallback(() => {
      if (deadRef.current) return;
      if (isLoadingFilesRef.current) return;
      // MOBİL PERFORMANS #2: Scroll'da kuyruk DURMAZ (eski: return → hiçbir
      // resim üretilmiyordu, parmak ekrandayken kartlar boş kalıyordu).
      // Artık sadece YAVAŞLAR (concurrentLimit 1'e düşer) → resim üretimi
      // kesintisiz sürer, ekran akıcı kalır.
      const isDragActive = document.body.classList.contains('is-dragging-active');
      // P3 (TÜM cihazlar): sürükleme (yer değiştirme) sırasında YENİ render
      // başlatılmaz. Biten render'ların showThumb/fillDragCopies çizimleri
      // ana thread'i parmağın altında kastırıyordu → "yer değiştirme donması"
      // (önce sadece iOS'taydı; Android'de idle-callback kalkınca koruma
      // kalmamıştı). Sürükleme kendi thumbnailsini zaten doğrudan worker'dan
      // alır (renderDragThumb) → kuyruk dolu olsa bile sürükleme akar.
      // Bırakınca onEnd zaten processRenderQueue çağırır → sıra kaybı yok.
      if (isDragActive) return;
      // Scroll sırasında hızlı mod → 1'e düşür (durdurma YOK, yavaşlatma var)
      const baseConcurrent = poolRef.current ? poolRef.current.getMaxConcurrent() : 1;
      const concurrentLimit = scrollPausedRef.current ? 1 : baseConcurrent;
      if (runningRenders.current >= concurrentLimit) {
        if (Date.now() - renderProgressRef.current > 15000) { runningRenders.current = 0; renderProgressRef.current = Date.now(); }
        else return;
      }
      const queue = renderQueueRef.current;
      if (queue.length === 0) return;
      if (queueDirtyRef.current) {
        queue.sort((a, b) => b.priority - a.priority);
        queueDirtyRef.current = false;
      }
      const knownBox = paperBoxRef.current ? { w: paperBoxRef.current.w, h: paperBoxRef.current.h } : undefined;

      while (runningRenders.current < concurrentLimit && queue.length > 0) {
        const item = queue.shift()!;
        queuedIdsRef.current.delete(item.id);
        let mIdx = idToIdxRef.current.get(item.id) ?? -1;
        if (mIdx === -1 || mappingRef.current[mIdx]?.id !== item.id) {
          mIdx = mappingRef.current.findIndex(m => m.id === item.id);
        }
        if (mIdx === -1) continue;
        const card = renderedCardsRef.current.get(item.id);
        if (!card) continue;
        const mapping = mappingRef.current[mIdx];
        const file = filesPoolRef.current[mapping.fileIdx];
        if (!file) continue;
        const cacheKey = `${mapping.fileId}_${mapping.pageIdx}`;
        const cached = lruRef.current.get(cacheKey);
        if (cached) {
          showThumb(card, cached, rotationsRef.current[mIdx] || 0, knownBox);
          continue;
        }
        const low = file.name.toLowerCase();
        // iOS: iPhone'un varsayılan fotoğraf biçimi HEIC (+HEIF) ve SVG/TIFF
        // daha önce hiçbir dala girmiyordu → kart hiç oluşmuyordu (sessiz kayıp).
        // iOS'a özel genişletilmiş liste; Android/PC'de liste AYNEN eski kalır.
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
          if (!isIos && inflightThumbsRef.current.has(cacheKey)) continue;

          runningRenders.current++;
          if (!isIos) inflightThumbsRef.current.add(cacheKey);
          renderProgressRef.current = Date.now();
          const processImage = async () => {
            try {
              if (isIos) {
                const cachedBlob = await cacheGet(cacheKey);
                if (cachedBlob && !deadRef.current) {
                  const bmp = await blobToBitmap(cachedBlob);
                  if (bmp) {
                    lruRef.current.set(cacheKey, bmp);
                    const liveCard = renderedCardsRef.current.get(item.id);
                    if (liveCard) {
                      let liveIdx = idToIdxRef.current.get(item.id) ?? -1;
                      if (liveIdx === -1 || mappingRef.current[liveIdx]?.id !== item.id) {
                        liveIdx = mappingRef.current.findIndex(m2 => m2.id === item.id);
                      }
                      showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0, knownBox);
                    }
                  }
                  return;
                }
              }

              const _prof = getProfile();
              const thumbSize = poolRef.current ? poolRef.current.getThumbnailSize() : _prof.thumbnailSize;
              const thumbQuality = poolRef.current ? poolRef.current.getQuality() : _prof.quality;
              
              if (!renderedCardsRef.current.has(item.id)) return;
              // RETINA: DPR ile ölçekli bitmap (createImageBitmap resizeOptions)
              const bmp = await bitmapFromImageFile(file, thumbSize);
              if (bmp && !deadRef.current) {
                lruRef.current.set(cacheKey, bmp);
                // Android'de ana thread JPEG encode + eMMC disk yazımı yapılmaz (yağ gibi akış);
                // iOS yolu birebir korunur.
                if (isIos) {
                  whenNotDragging(async () => {
                    if (typeof OffscreenCanvas === 'undefined') return;
                    try {
                      const oc = new OffscreenCanvas(bmp.width, bmp.height);
                      oc.getContext('2d')?.drawImage(bmp, 0, 0);
                      const b = await oc.convertToBlob({ type: 'image/jpeg', quality: thumbQuality });
                      cacheSet(cacheKey, b).catch(() => {});
                    } catch {}
                  });
                }
                const liveCard = renderedCardsRef.current.get(item.id);
                if (liveCard) {
                  let liveIdx = idToIdxRef.current.get(item.id) ?? -1;
                  if (liveIdx === -1 || mappingRef.current[liveIdx]?.id !== item.id) {
                    liveIdx = mappingRef.current.findIndex(m2 => m2.id === item.id);
                  }
                  showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0, knownBox);
                }
              } else if (isIosDevice()) {
                noteIosError(`Görsel boş: ${file.name.slice(0, 24)}`);
                const tries = (renderRetryRef.current.get(item.id) || 0) + 1;
                if (tries <= 4 && !deadRef.current) {
                  renderRetryRef.current.set(item.id, tries);
                  const rid = item.id;
                  setTimeout(() => {
                    if (deadRef.current) return;
                    if (!queuedIdsRef.current.has(rid)) {
                      renderQueueRef.current.push({ id: rid, priority: 30 });
                      queuedIdsRef.current.add(rid);
                      queueDirtyRef.current = true;
                    }
                    processRenderQueue();
                  }, 700 * tries);
                }
              } else {
                renderRetryRef.current.delete(item.id);
              }
            } catch (err) {
              console.error("Async image resize error:", err);
              if (!deadRef.current && isIos) {
                try {
                  const bmp = await blobToBitmap(file);
                  if (bmp) {
                    lruRef.current.set(cacheKey, bmp);
                    const liveCard = renderedCardsRef.current.get(item.id);
                    if (liveCard) {
                      let liveIdx = idToIdxRef.current.get(item.id) ?? -1;
                      if (liveIdx === -1 || mappingRef.current[liveIdx]?.id !== item.id) {
                        liveIdx = mappingRef.current.findIndex(m2 => m2.id === item.id);
                      }
                      showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0, knownBox);
                    }
                  }
                } catch {}
              }
            } finally {
              if (!isIos) inflightThumbsRef.current.delete(cacheKey);
              runningRenders.current = isIosDevice()
                ? Math.max(0, runningRenders.current - 1)
                : Math.max(0, runningRenders.current - 1);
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

        const _prof = getProfile();
        const thumbSize = poolRef.current ? poolRef.current.getThumbnailSize() : _prof.thumbnailSize;
        const thumbQuality = poolRef.current ? poolRef.current.getQuality() : _prof.quality;

        const renderViaPool = async () => {
          let canvas: HTMLCanvasElement | null = null;
          try {
            let bmp: ImageBitmap | null = null;
            if (onWorkerRender) {
              const istek = {
                file,
                pageIndex: mapping.pageIdx,
                docKey: mapping.fileId,
                maxWidth: thumbSize,
                quality: thumbQuality,
              };
              const result = await onWorkerRender(istek);
              bmp = result ? result.bitmap : null;
              if (!bmp && isIos) {
                const tekrar = await onWorkerRender(istek);
                bmp = tekrar ? tekrar.bitmap : null;
              }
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
              bmp = await canvasToBitmap(canvas);

              if (canvasPoolRef.current && canvas) {
                canvasPoolRef.current.release(canvas);
              }
            }

            runningRenders.current = Math.max(0, runningRenders.current - 1);
            if (bmp && !deadRef.current) {
              if (isIosDevice()) noteIosK2('ok');
              renderRetryRef.current.delete(item.id);
              lruRef.current.set(cacheKey, bmp);
              if (isIos) {
                whenNotDragging(() => { cacheSetThumb(cacheKey, bmp, thumbQuality, cacheSet); });
              }
              const liveCard = renderedCardsRef.current.get(item.id);
              if (liveCard) {
                let liveIdx = idToIdxRef.current.get(item.id) ?? -1;
                if (liveIdx === -1 || mappingRef.current[liveIdx]?.id !== item.id) {
                  liveIdx = mappingRef.current.findIndex(m2 => m2.id === item.id);
                }
                showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0, knownBox);
              }
            } else if (isIosDevice()) {
              noteIosError(`K2 boş: ${file.name.slice(0, 24)} p${mapping.pageIdx + 1}`);
              const tries = (renderRetryRef.current.get(item.id) || 0) + 1;
              if (tries <= 4 && !deadRef.current) {
                renderRetryRef.current.set(item.id, tries);
                const rid = item.id;
                setTimeout(() => {
                  if (deadRef.current) return;
                  if (!queuedIdsRef.current.has(rid)) {
                    renderQueueRef.current.push({ id: rid, priority: 30 });
                    queuedIdsRef.current.add(rid);
                    queueDirtyRef.current = true;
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
            runningRenders.current = Math.max(0, runningRenders.current - 1);
            if (isIosDevice()) {
              noteIosError(`K2 hata: ${String(err?.message || err).slice(0, 40)}`);
              console.error('[iOS/K2] render hatası:', err);
              const rid = item.id;
              const tries = (renderRetryRef.current.get(rid) || 0) + 1;
              if (tries <= 4 && !deadRef.current) {
                renderRetryRef.current.set(rid, tries);
                setTimeout(() => {
                  if (deadRef.current) return;
                  if (!queuedIdsRef.current.has(rid)) {
                    renderQueueRef.current.push({ id: rid, priority: 30 });
                    queuedIdsRef.current.add(rid);
                    queueDirtyRef.current = true;
                  }
                  processRenderQueue();
                }, 700 * tries);
              }
            }
            requestAnimationFrame(() => { if (!deadRef.current) processRenderQueue(); });
          }
        };

        if (!isIos) {
          renderViaPool();
        } else {
          const cacheBlob = async () => {
            try {
              const cachedBlob = await cacheGet(cacheKey);
              if (cachedBlob && !deadRef.current) {
                const bmp = await blobToBitmap(cachedBlob);
                if (bmp) {
                  lruRef.current.set(cacheKey, bmp);
                  const liveCard = renderedCardsRef.current.get(item.id);
                  if (liveCard) {
                    let liveIdx = idToIdxRef.current.get(item.id) ?? -1;
                    if (liveIdx === -1 || mappingRef.current[liveIdx]?.id !== item.id) {
                      liveIdx = mappingRef.current.findIndex(m2 => m2.id === item.id);
                    }
                    showThumb(liveCard, bmp, rotationsRef.current[liveIdx] || 0, knownBox);
                  }
                  runningRenders.current = Math.max(0, runningRenders.current - 1);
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
      }
    }, []);

    const queueRender = useCallback((id: string, priority: number, deferProcess = false) => {
      if (queuedIdsRef.current.has(id)) {
        const existing = renderQueueRef.current.findIndex(q => q.id === id);
        if (existing !== -1 && priority > renderQueueRef.current[existing].priority) {
          renderQueueRef.current[existing].priority = priority;
          queueDirtyRef.current = true;
        }
      } else {
        renderQueueRef.current.push({ id, priority });
        queuedIdsRef.current.add(id);
        queueDirtyRef.current = true;
      }
      if (!deferProcess) processRenderQueue();
    }, [processRenderQueue]);

    const deferredRender = useCallback((id: string, priority: number, deferProcess = false) => {
      queueRender(id, priority, deferProcess);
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

      const newH = Math.ceil(totalItems / cols) * rowH;
      const yeniYukseklik = newH + 'px';
      if (inner.style.height !== yeniYukseklik) inner.style.height = yeniYukseklik;

      const existing = renderedCardsRef.current;
      const needed = new Set<string>();
      const cachedPaper = paperBoxRef.current && paperBoxRef.current.cardW === cardW && paperBoxRef.current.cardH === cardH
        ? { w: paperBoxRef.current.w, h: paperBoxRef.current.h }
        : undefined;
      let queuedAny = false;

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
            showThumb(card, cachedUrl, rotationsRef.current[i] || 0, cachedPaper);
            if (!cachedPaper && (card as any)._boxW > 0 && (card as any)._boxH > 0) {
              paperBoxRef.current = { cardW, cardH, w: (card as any)._boxW, h: (card as any)._boxH };
            }
          } else {
            deferredRender(m.id, i < 10 ? 100 : i < 20 ? 50 : 10, true);
            queuedAny = true;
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
          }
          {
            const badgeEl = card.querySelector('[data-badge]');
            const want = `#${i + 1}`;
            if (badgeEl && badgeEl.textContent !== want) badgeEl.textContent = want;
          }
          if (currentIdx !== i || layoutChanged) {
            const drawnBmp = (card as any)._bmp;
            if (drawnBmp) showThumb(card, drawnBmp, rotationsRef.current[i] || 0, cachedPaper);
          }

          if (cachedUrl) {
            const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
            if (!cv || cv.classList.contains('opacity-0') || (card as any)._bmp !== cachedUrl) {
              showThumb(card, cachedUrl, rotationsRef.current[i] || 0, cachedPaper);
              if (!cachedPaper && (card as any)._boxW > 0 && (card as any)._boxH > 0) {
                paperBoxRef.current = { cardW, cardH, w: (card as any)._boxW, h: (card as any)._boxH };
              }
            }
          } else {
            const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
            const alreadyRendered = cv && (cv.width > 0) && !cv.classList.contains('opacity-0');
            if (!alreadyRendered) {
              if (!queuedIdsRef.current.has(m.id)) {
                const dragPriority = isDragging ? 200 : 0;
                deferredRender(m.id, Math.max(i < 10 ? 100 : i < 20 ? 50 : 10, dragPriority), true);
                queuedAny = true;
              }
            }
          }
        }
      }

      existing.forEach((card, id) => {
        if (!needed.has(id)) {
          if (document.body.classList.contains('is-dragging-active')) {
            if (isIosDevice() || id === activeDragIdRef.current) return;
          }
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
          queueRender(m.id, 5, true);
          queuedAny = true;
        }
      }
      if (queuedAny) processRenderQueue();
    }, [totalItems, updateLayout, getCardPos, queueRender, deferredRender, processRenderQueue]);

    // iOS SİSTEMİ: ana thread pdf.js'i iOS bootstrap'ine çeker + rozet kurar.
    // ToolView OLMAYAN sayfalarda (Workspace) da çalışır. Android/PC no-op.
    useEffect(() => {
      initIosSystem();
    }, []);

    // ANDROID-11: sürükleme CSS kapsamı cihaza bağlansın. iOS HTML'i asla bu
    // sınıfı ALMAZ → `html:not(.is-android-device)` ile eski kurallar iOS'ta
    // aynen uygulanır (sıfır görsel değişiklik). Android'de bırakma anındaki
    // "tüm sayfa yeniden hesabı" (80.8ms) kesilir.
    useEffect(() => {
      if (!isIosDevice()) document.documentElement.classList.add('is-android-device');
    }, []);

    // iOS-8: visualViewport dinleyicisi — yakınlaştırma sırasında köke HİÇ
    // dokunulmaz (eski telafi her karede köyü geri itiyordu → titreme +
    // garip yakınlaşma/uzaklaşma). Sadece zoom BİTTİĞİNDE konum sıfırlanıp
    // layout/bir kez tazelenir.
    useEffect(() => {
      const vv = window.visualViewport;
      const root = rootRef.current;
      if (!vv || !root) return;
      let raf = 0;
      const apply = () => {
        raf = 0;
        const z = vv.scale > 1.01 || vv.offsetLeft > 0.5 || vv.offsetTop > 0.5;
        if (z && !zoomingRef.current) {
          zoomingRef.current = true;   // RO askıya (ölçüm tutarsız)
          root.style.setProperty('--mob-vv-x', '0px');
          root.style.setProperty('--mob-vv-y', '0px');
        }
        if (!z && zoomingRef.current) {
          zoomingRef.current = false;
          root.style.setProperty('--mob-vv-x', '0px');
          root.style.setProperty('--mob-vv-y', '0px');
          updateLayout();          // zoom sonrası doğru ölçümle yeniden kur
          syncVisibleCards();
        }
      };
      const onVV = () => { if (!raf) raf = requestAnimationFrame(apply); };
      vv.addEventListener('resize', onVV);
      vv.addEventListener('scroll', onVV);
      apply();
      return () => {
        if (raf) cancelAnimationFrame(raf);
        vv.removeEventListener('resize', onVV);
        vv.removeEventListener('scroll', onVV);
        root.style.removeProperty('--mob-vv-x');
        root.style.removeProperty('--mob-vv-y');
        zoomingRef.current = false;
      };
    }, [updateLayout, syncVisibleCards]);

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

        // HIZ ÖLÇ: px/ms — 1.0 üstü "deli gibi kaydırma" sayılır
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        const top = scroll.scrollTop;
        const prev = scrollSampleRef.current;
        if (prev.t > 0) {
          const dt = now - prev.t;
          if (dt > 0 && dt < 400) {
            // son örneğin üstel ağırlıklı ortalaması (ani sıçramalara dayanıklı)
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

        // HIZA GÖRE DUR-kalk SÜRESİ: hızlı → uzun fren (render yok), yavaş → kısa
        const fast = scrollVelRef.current > 1.0;
        const settleMs = fast ? 220 : 80;
        scrollTimerRef.current = setTimeout(() => {
          scrollPausedRef.current = false;
          scrollVelRef.current = 0;
          scrollSampleRef.current = { t: 0, top: 0 };
          processRenderQueue(); // parmak durunca ekrandakileri render et
        }, settleMs);
      };
      scroll.addEventListener('scroll', onScroll, { passive: true });

      // RO döngü kırıcı: boyut GERÇEKTEN değişmedikçe layout/sync çalışmaz.
      // (inner.style.height yazımı scroll'u yeniden boyutlandırıp RO'yu
      // tekrar tetikleyebiliyordu → sonsuz kart çalkantısı)
      let sonRoW = -1;
      let sonRoH = -1;
      const ro = new ResizeObserver(() => {
        if (zoomingRef.current) return; // iOS-10: yaklaştırmada ölçüm tutarsız — atla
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
      if (isIosDevice()) {
        getPdfjs().catch(() => {});
      }
      try {
        poolRef.current = new ThumbPoolManager();
      } catch {}
      try {
        canvasPoolRef.current = new CanvasPool(getProfile().canvasClass);
      } catch {}
      const getKeepKeys = () => {
        const keep = new Set<string>();
        const vr = visibleRangeRef.current;
        for (let i = Math.max(0, vr.start); i < Math.min(mappingRef.current.length, vr.end); i++) {
          const m = mappingRef.current[i];
          if (m) keep.add(`${m.fileId}_${m.pageIdx}`);
        }
        return keep;
      };
      try {
        fpsRef.current = new FPSMonitor();
        fpsRef.current.start((fps, tier) => {
          _sdm.reportFps(fps, tier);
          if (poolRef.current) {
            poolRef.current.adjustForFPS(tier);
            const pressure = getMemoryPressure();
            if (pressure === 'critical') {
              if (isIosDevice()) {
                lruRef.current.clear();
              } else {
                lruRef.current.trimOffscreen(getKeepKeys());
              }
              poolRef.current.destroy();
              poolRef.current = new ThumbPoolManager();
            }
          }
        });
      } catch {}
      if (isIosDevice()) {
        try { cacheTrim(); } catch {}
      }

      const unsubMemory = _sdm.onMemoryChange((level) => {
        if (level === 'critical' || level === 'emergency') {
          if (isIosDevice() || level === 'emergency') {
            lruRef.current.clear();
          } else {
            lruRef.current.trimOffscreen(getKeepKeys());
          }
          if (canvasPoolRef.current) { canvasPoolRef.current.releaseAll(); }
          canvasPoolRef.current = new CanvasPool('small');
          if (poolRef.current) { poolRef.current.destroy(); }
          poolRef.current = new ThumbPoolManager();
        }
      });

      return () => {
        unsubMemory();
        if (poolRef.current) { poolRef.current.destroy(); poolRef.current = null; }
        if (fpsRef.current) { fpsRef.current.stop(); fpsRef.current = null; }
        if (canvasPoolRef.current) { canvasPoolRef.current.releaseAll(); canvasPoolRef.current = null; }
      };
    }, []);

    useEffect(() => {
      const inner = innerRef.current;
      const scroll = scrollRef.current;
      if (!inner || !scroll) return;
      deadRef.current = false;

      const onClick = (e: Event) => {
        const target = e.target as HTMLElement;

        // P9: sürükleme hemen bitti → parmağın bıraktığı an düşen sahte
        // tıklama YOK SAYILIR (butonlar yanlışlıkla açılmasın, silme/döndür
        // tuşuna denk gelmesin). 400ms sonra normal dokunuşlar çalışır.
        if (Date.now() - lastDragEndRef.current < 400) return;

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
            rebuildIdMap();
            queuedIdsRef.current.delete(item.id);
            renderQueueRef.current = renderQueueRef.current.filter(q => q.id !== item.id);
            const oldCard = renderedCardsRef.current.get(item.id);
            if (oldCard) { oldCard.remove(); renderedCardsRef.current.delete(item.id); }
            setTotalItems(mappingRef.current.length);
            if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
          }
          return;
        }

        const card = target.closest('.mob-grid-card') as HTMLElement;
        if (card) {
          if (isIosDevice()) {
            // Güvenlik ağı: sürükleme iptal olursa kırmızı çerçeve/ölçek sınıfları
            // kartta donup kalmasın — ilk dokunuşta temizlenir.
            document.querySelectorAll('.mob-swap-target, .mob-sortable-chosen, .mob-sortable-drag, .mob-sortable-fallback')
              .forEach(el => el.classList.remove('mob-swap-target', 'mob-sortable-chosen', 'mob-sortable-drag', 'mob-sortable-fallback'));
          } else if (swapTargetRef.current) {
            swapTargetRef.current.classList.remove('mob-swap-target');
            swapTargetRef.current = null;
          }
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
      if (isIosDevice()) {
        sortableRef.current = Sortable.create(inner, {
        animation: 0, // Kartların sürükleme anında oynamasını/kaymasını engelle
        // P9: 50ms → 300ms. Eskiden 50ms neredeyse her dokunuşta sürükleme
        // başlıyordu (normal dokunuş 80-300ms) → "taşımaya mı basıyorum,
        // buton mu açıyorum" karmaşası. Artık: ÇABUK dokunuş = butonlar,
        // 300ms basılı tut = taşı. Parmak 300mden önce kayarsa sürükleme
        // iptal → normal kaydırma (scroll) olarak davranır.
        delay: 300,
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        forceFallback: true,
        fallbackOnBody: true,
        fallbackClass: 'mob-sortable-fallback',
        fallbackTolerance: 3,
        filter: 'button, [data-action], svg, path',
        preventOnFilter: true,
        scroll: false,
        ghostClass: 'mob-sortable-ghost',
        chosenClass: 'mob-sortable-chosen',
        dragClass: 'mob-sortable-drag',
        onMove: (evt) => {
          // Kartların yerinden oynamasını kesinlikle durdur.
          // O(1) hedef takibi: her harekette tüm document taraması YOK.
          const prevSwap = swapTargetRef.current;
          // ANDROID-10: Hedef DEĞİŞMEDİYSE hiçbir DOM işi yok. Sortable'ın
          // 50ms emülasyonu + ham hareketler aynı kartta saniyede ~270 kez
          // sil+ekle yapıyordu (ölçüm: tek sürükmede 239 stil hesabı/233ms).
          // Hedef aynıysa önceki vurgu zaten duruyor → tekrar hesap yok.
          if (evt.related && evt.related === prevSwap) return false;
          if (prevSwap) { prevSwap.classList.remove('mob-swap-target'); swapTargetRef.current = null; }
          if (evt.related) {
            evt.related.classList.add('mob-swap-target');
            swapTargetRef.current = evt.related as HTMLElement;
          }
          return false;
        },
        onClone: (evt: any) => {
          const clone = evt.clone;
          if (!clone) return;
          const srcItem = evt.item;
          if (!srcItem) return;
          // blob:URL YOK: kaynaktaki ImageBitmap'i clone canvas'ına çiz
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
          const origEvt = evt?.originalEvent;
          if (origEvt) {
            if (origEvt.touches && origEvt.touches.length > 0) {
              lastDragPosRef.current = { x: origEvt.touches[0].clientX, y: origEvt.touches[0].clientY };
            } else if (typeof origEvt.clientX === 'number' && typeof origEvt.clientY === 'number') {
              lastDragPosRef.current = { x: origEvt.clientX, y: origEvt.clientY };
            }
          }
          renderedCardsRef.current.forEach((c) => {
            const a = c.querySelector('[data-actions]') as HTMLElement;
            if (a && a.style.opacity !== '0') { a.style.opacity = '0'; a.style.pointerEvents = 'none'; }
          });
          const srcCard = evt.item;
          const srcId = srcCard?.getAttribute('data-id');
          lastDragSrcIdxRef.current = srcCard ? parseInt(srcCard.getAttribute('data-idx') ?? '-1', 10) : -1;

          const fillDragCopies = (src: CanvasImageSource | null | undefined): boolean => {
            if (!src) return false;
            let ok = false;
            document.querySelectorAll('.mob-sortable-fallback [data-img], .mob-sortable-drag [data-img]').forEach((el) => {
              const cc = el as HTMLCanvasElement;
              if ((cc as any) === src) return;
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
                    bitmapFromImageFile(file, getProfile().thumbnailSize).then((bmp) => {
                      if (!bmp) return;
                      lruRef.current.set(cacheKey, bmp);
                      (srcCard as any)._bmp = bmp;
                      const liveCv = srcCard.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
                      if (liveCv && (isIosDevice() || !document.body.classList.contains('is-dragging-active'))) {
                        liveCv.width = bmp.width; liveCv.height = bmp.height;
                        liveCv.getContext('2d')?.drawImage(bmp, 0, 0);
                        liveCv.classList.remove('opacity-0'); liveCv.style.display = 'block';
                      }
                      fillDragCopies(bmp);
                    });
                  } else if (low.endsWith('.pdf')) {
                    const renderDragThumb = async () => {
                      try {
                        if (!onWorkerRender) return;
                        const _prof2 = getProfile();
                        const thumbSize = poolRef.current ? poolRef.current.getThumbnailSize() : _prof2.thumbnailSize;
                        const result = await onWorkerRender({
                          file,
                          pageIndex: srcMapping.pageIdx,
                          docKey: srcMapping.fileId,
                          maxWidth: thumbSize,
                          quality: _prof2.quality,
                        });
                        if (!result) return;
                        const bmp = result.bitmap;
                        lruRef.current.set(cacheKey, bmp);
                        (srcCard as any)._bmp = bmp;
                        const liveCv = srcCard.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
                        if (liveCv && (isIosDevice() || !document.body.classList.contains('is-dragging-active'))) {
                          liveCv.width = bmp.width; liveCv.height = bmp.height;
                          liveCv.getContext('2d')?.drawImage(bmp, 0, 0);
                          liveCv.classList.remove('opacity-0'); liveCv.style.display = 'block';
                        }
                        fillDragCopies(bmp);
                      } catch (err) {
                        console.error('onChoose drag render error:', err);
                      }
                    };
                    renderDragThumb();
                  }
                }
              } else if (cached && isIosDevice()) {
                showThumb(srcCard, cached, rotationsRef.current[srcMapping ? mappingRef.current.indexOf(srcMapping) : 0] || 0);
              }

              dragFilledSync =
                fillDragCopies((srcCard as any)._bmp) ||
                fillDragCopies(cached) ||
                fillDragCopies(cv && cv.width > 0 && !cv.classList.contains('opacity-0') ? cv : null);
            }
          }

          if (!dragFilledSync) {
            setTimeout(() => {
              const srcBmp = (srcCard as any)._bmp as ImageBitmap | undefined;
              if (!srcBmp) return;
              const cvs = document.querySelectorAll('.mob-sortable-fallback [data-img], .mob-sortable-drag [data-img]');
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
          }

          let dragActive = true;
          let currentX = lastDragPosRef.current.x;
          let currentY = lastDragPosRef.current.y;
          const scroller = scrollRef.current;
          const sRect = scroller ? scroller.getBoundingClientRect() : null;
          let autoScrollRaf = 0;

          const calcScrollAmt = (dragY: number): number => {
            if (!scroller || !sRect || dragY <= 0) return 0;
            const hz = 100;
            const relativeToScrollerTop = dragY - sRect.top;
            const relativeToScrollerBottom = sRect.bottom - dragY;
            if (relativeToScrollerTop < hz && relativeToScrollerTop > -50) {
              return -Math.round(Math.max(0, (hz - relativeToScrollerTop) / hz) * 25);
            }
            if (relativeToScrollerBottom < hz && relativeToScrollerBottom > -50) {
              return Math.round(Math.max(0, (hz - relativeToScrollerBottom) / hz) * 25);
            }
            return 0;
          };

          const ss = () => {
            autoScrollRaf = 0;
            if (!dragActive || !scroller) return;
            const amt = calcScrollAmt(lastDragPosRef.current.y);
            if (amt !== 0) {
              scroller.scrollTop += amt;
              autoScrollRaf = requestAnimationFrame(ss);
            }
          };

          const hp = (e: TouchEvent | MouseEvent) => {
            if ('touches' in e && e.touches.length > 0) {
              currentX = e.touches[0].clientX;
              currentY = e.touches[0].clientY;
            } else if ('clientY' in e) {
              currentX = (e as MouseEvent).clientX;
              currentY = (e as MouseEvent).clientY;
            }
            lastDragPosRef.current = { x: currentX, y: currentY };
            if (dragActive && !autoScrollRaf && calcScrollAmt(currentY) !== 0) {
              autoScrollRaf = requestAnimationFrame(ss);
            }
          };
          window.addEventListener('touchmove', hp, { passive: true });
          window.addEventListener('mousemove', hp, { passive: true });
          if (calcScrollAmt(currentY) !== 0) {
            autoScrollRaf = requestAnimationFrame(ss);
          }
          (window as any)._mobGridStop = () => {
            dragActive = false;
            if (autoScrollRaf) { cancelAnimationFrame(autoScrollRaf); autoScrollRaf = 0; }
            window.removeEventListener('touchmove', hp);
            window.removeEventListener('mousemove', hp);
          };
        },
        onEnd: () => {
          lastDragEndRef.current = Date.now();
          if (swapTargetRef.current) {
            swapTargetRef.current.classList.remove('mob-swap-target');
            swapTargetRef.current = null;
          }
          if (isIosDevice()) {
            document.querySelectorAll('.mob-swap-target').forEach(el => el.classList.remove('mob-swap-target'));
          }
          document.body.classList.remove('is-dragging-active');
          if (typeof (window as any)._mobGridStop === 'function') try { (window as any)._mobGridStop(); } catch {}

          if (pendingFlushFnRef.current) {
            const flushFn = pendingFlushFnRef.current;
            pendingFlushFnRef.current = null;
            setTimeout(() => { if (!deadRef.current) flushFn(); }, 0);
          }

          if (isIosDevice()) {
            renderedCardsRef.current.forEach(card => {
              card.style.transform = '';
              card.style.transition = '';
              card.style.scale = '';
            });
          }

          {
            const vr = visibleRangeRef.current;
            const onScreen = renderedCardsRef.current;
            for (const q of renderQueueRef.current) {
              if (!onScreen.has(q.id)) continue;
              const qi = mappingRef.current.findIndex(mm => mm.id === q.id);
              if (qi >= vr.start && qi < vr.end) q.priority = Math.max(q.priority, 1000);
            }
          }

          const m = mappingRef.current;
          const srcIdx = lastDragSrcIdxRef.current;
          lastDragSrcIdxRef.current = -1;

          const scroll = scrollRef.current;
          let targetIdx = srcIdx;
          if (m.length >= 2 && srcIdx >= 0 && srcIdx < m.length && scroll) {
            const rect = scroll.getBoundingClientRect();
            const { x: dropX, y: dropY } = lastDragPosRef.current;
            if (dropX !== 0 || dropY !== 0) {
              const layout = layoutRef.current || updateLayout();
              const { cols, cardW, cardH, offsetX, gap } = layout;
              const rowH = cardH + gap;
              const relativeY = dropY - rect.top + scroll.scrollTop;
              const relativeX = dropX - rect.left;
              const row = Math.max(0, Math.floor(relativeY / rowH));
              const col = Math.max(0, Math.min(Math.floor((relativeX - offsetX) / (cardW + gap)), cols - 1));
              targetIdx = Math.max(0, Math.min(row * cols + col, m.length - 1));
            }
          }

          if (targetIdx === srcIdx) {
            processRenderQueue();
            if (isIosDevice()) {
              setRefreshKey(k => k + 1);
            } else {
              // Android: sürükleme boyunca bekleyen yüklenmiş bitmap varsa kartlara bas
              renderedCardsRef.current.forEach((card, id) => {
                const idx = mappingRef.current.findIndex(mm => mm.id === id);
                if (idx === -1) return;
                const item = mappingRef.current[idx];
                const bmp = lruRef.current.get(`${item.fileId}_${item.pageIdx}`);
                if (bmp) {
                  const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
                  if (!cv || cv.classList.contains('opacity-0') || (card as any)._bmp !== bmp) {
                    showThumb(card, bmp, rotationsRef.current[idx] || 0);
                  }
                }
              });
            }
            return;
          }

          // Saf 2 Eleman Takası (Swap)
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

          if (isIosDevice()) {
            processRenderQueue();
            setRefreshKey(k => k + 1);
            if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
            return;
          }

          // Android O(1) anında DOM takası — tüm kartları ve ToolView'i yeniden çizmeden tek karede swap
          const layout = layoutRef.current || updateLayout();
          const { cols, offsetX, cardW, gap, cardH } = layout;
          const updateCardAt = (idx: number) => {
            const item = m[idx];
            if (!item) return false;
            const card = renderedCardsRef.current.get(item.id);
            if (!card) return false;
            const pos = getCardPos(idx, cols, offsetX, cardW, gap, cardH);
            card.style.top = pos.top + 'px';
            card.style.left = pos.left + 'px';
            card.setAttribute('data-idx', String(idx));
            card.querySelectorAll('[data-gidx]').forEach(btn => { (btn as HTMLElement).dataset.gidx = String(idx); });
            const badgeEl = card.querySelector('[data-badge]');
            if (badgeEl) badgeEl.textContent = `#${idx + 1}`;
            const bmp = lruRef.current.get(`${item.fileId}_${item.pageIdx}`) || (card as any)._bmp;
            if (bmp) showThumb(card, bmp, rotationsRef.current[idx] || 0);
            return true;
          };
          const ok1 = updateCardAt(srcIdx);
          const ok2 = updateCardAt(targetIdx);
          if (!ok1 || !ok2) {
            setRefreshKey(k => k + 1);
          }
          processRenderQueue();
          if (onMappingChange) onMappingChange(mappingRef.current, rotationsRef.current);
        },
      });
      return () => {
        deadRef.current = true;
        if (typeof (window as any)._mobGridStop === 'function') try { (window as any)._mobGridStop(); } catch {}
        inner.removeEventListener('click', onClick);
        inner.removeEventListener('contextmenu', blockCtx);
        if (sortableRef.current) { sortableRef.current.destroy(); sortableRef.current = null; }
        document.body.classList.remove('is-dragging-active');
        renderedCardsRef.current.forEach(card => card.remove());
        renderedCardsRef.current.clear();
        lruRef.current.clear();
      };
      }

      // ─── ANDROID SIFIR-LAYOUT GPU SÜRÜKLE-BIRAK MOTORU ───────────────────
      // SortableJS (forceFallback:true) Android'de her touchmove'da kartı
      // display:none yapıp document.elementFromPoint() çağırır ve top/left
      // mutasyonuyla 830+ kartlı gridi dondurur. Bu motor:
      //  • elementFromPoint ve display:none SIFIR
      //  • Tek requestAnimationFrame ile salt GPU translate3d(x,y,0)
      //  • Hedef kartı layoutRef + scrollTop üzerinden O(1) matematikle bulur
      //  • Yalnızca 2 kartın DOM pozisyonunu değiştirir (tüm listeyi yeniden çizmez)
      const ds: {
        phase: 'idle' | 'pending' | 'dragging';
        srcCard: HTMLElement | null;
        srcId: string;
        srcIdx: number;
        startX: number;
        startY: number;
        curX: number;
        curY: number;
        baseX: number;
        baseY: number;
        sRect: DOMRect | null;
        layout: NonNullable<typeof layoutRef.current> | null;
        floatingEl: HTMLElement | null;
        holdTimer: ReturnType<typeof setTimeout> | null;
        rafId: number;
      } = {
        phase: 'idle',
        srcCard: null,
        srcId: '',
        srcIdx: -1,
        startX: 0,
        startY: 0,
        curX: 0,
        curY: 0,
        baseX: 0,
        baseY: 0,
        sRect: null,
        layout: null,
        floatingEl: null,
        holdTimer: null,
        rafId: 0,
      };

      const drawToClone = (clone: HTMLElement, src: CanvasImageSource | null | undefined): boolean => {
        if (!src) return false;
        const sw = (src as any).width, sh = (src as any).height;
        if (!sw || !sh) return false;
        const cc = clone.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
        if (!cc) return false;
        try {
          cc.width = sw;
          cc.height = sh;
          cc.getContext('2d')?.drawImage(src, 0, 0);
          cc.classList.remove('opacity-0');
          cc.style.display = 'block';
          const ph = clone.querySelector('[data-placeholder]') as HTMLElement | null;
          if (ph) ph.style.opacity = '0';
          return true;
        } catch {
          return false;
        }
      };

      const computeTargetIdx = (x: number, y: number, fallbackIdx: number): number => {
        const mLen = mappingRef.current.length;
        if (mLen < 2 || fallbackIdx < 0 || fallbackIdx >= mLen) return fallbackIdx;
        const sRect = ds.sRect || scroll.getBoundingClientRect();
        const layout = ds.layout || layoutRef.current || updateLayout();
        const { cols, cardW, offsetX, gap, rowH } = layout;
        const relativeY = y - sRect.top + scroll.scrollTop;
        const relativeX = x - sRect.left;
        const row = Math.max(0, Math.floor(relativeY / rowH));
        const col = Math.max(0, Math.min(Math.floor((relativeX - offsetX) / (cardW + gap)), cols - 1));
        return Math.max(0, Math.min(row * cols + col, mLen - 1));
      };

      const tickDrag = () => {
        ds.rafId = 0;
        if (ds.phase !== 'dragging' || !ds.floatingEl || !ds.sRect || !ds.layout) return;

        const dx = Math.round(ds.curX - ds.startX);
        const dy = Math.round(ds.curY - ds.startY);
        ds.floatingEl.style.transform = `translate3d(${ds.baseX + dx}px, ${ds.baseY + dy}px, 0) scale(1.04)`;

        // Kenar otomatik kaydırma (cached sRect — reflow YOK)
        let scrollAmt = 0;
        const hz = 100;
        const relTop = ds.curY - ds.sRect.top;
        const relBot = ds.sRect.bottom - ds.curY;
        if (relTop < hz && relTop > -50) {
          scrollAmt = -Math.round(Math.max(0, (hz - relTop) / hz) * 25);
        } else if (relBot < hz && relBot > -50) {
          scrollAmt = Math.round(Math.max(0, (hz - relBot) / hz) * 25);
        }
        if (scrollAmt !== 0) {
          scroll.scrollTop += scrollAmt;
        }

        // O(1) hedef kart vurgusu — document.elementFromPoint YOK
        const tIdx = computeTargetIdx(ds.curX, ds.curY, ds.srcIdx);
        const tItem = tIdx !== ds.srcIdx ? mappingRef.current[tIdx] : undefined;
        const nextTarget = tItem ? (renderedCardsRef.current.get(tItem.id) || null) : null;
        if (nextTarget !== swapTargetRef.current) {
          if (swapTargetRef.current) swapTargetRef.current.classList.remove('mob-swap-target');
          if (nextTarget) nextTarget.classList.add('mob-swap-target');
          swapTargetRef.current = nextTarget;
        }

        if (scrollAmt !== 0) {
          ds.rafId = requestAnimationFrame(tickDrag);
        }
      };

      const onWindowTouchMove = (e: TouchEvent) => {
        if (ds.phase === 'pending') {
          if (e.touches.length !== 1) {
            endDragSequence(false);
            return;
          }
          const tx = e.touches[0].clientX;
          const ty = e.touches[0].clientY;
          if (Math.hypot(tx - ds.startX, ty - ds.startY) > 6) {
            endDragSequence(false);
          }
          return;
        }
        if (ds.phase !== 'dragging') return;
        if (e.touches.length !== 1) {
          endDragSequence(false);
          return;
        }
        if (e.cancelable) e.preventDefault();
        ds.curX = e.touches[0].clientX;
        ds.curY = e.touches[0].clientY;
        lastDragPosRef.current = { x: ds.curX, y: ds.curY };
        if (!ds.rafId) {
          ds.rafId = requestAnimationFrame(tickDrag);
        }
      };

      const endDragSequence = (commitSwap: boolean) => {
        if (ds.holdTimer) { clearTimeout(ds.holdTimer); ds.holdTimer = null; }
        if (ds.rafId) { cancelAnimationFrame(ds.rafId); ds.rafId = 0; }
        window.removeEventListener('touchmove', onWindowTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchCancel);
        window.removeEventListener('blur', onWinBlur);

        const wasDragging = ds.phase === 'dragging';
        const srcCard = ds.srcCard;
        const srcIdx = ds.srcIdx;
        const dropX = ds.curX;
        const dropY = ds.curY;
        const cachedBox = paperBoxRef.current ? { w: paperBoxRef.current.w, h: paperBoxRef.current.h } : undefined;

        if (ds.floatingEl) {
          try { ds.floatingEl.remove(); } catch {}
          ds.floatingEl = null;
        }
        if (srcCard) {
          srcCard.classList.remove('mob-sortable-ghost');
        }
        if (swapTargetRef.current) {
          swapTargetRef.current.classList.remove('mob-swap-target');
          swapTargetRef.current = null;
        }

        ds.phase = 'idle';
        ds.srcCard = null;
        ds.srcId = '';
        ds.srcIdx = -1;
        activeDragIdRef.current = null;

        if (!wasDragging) return;

        lastDragEndRef.current = Date.now();
        document.body.classList.remove('is-dragging-active');
        lastDragSrcIdxRef.current = -1;

        if (pendingFlushFnRef.current) {
          const flushFn = pendingFlushFnRef.current;
          pendingFlushFnRef.current = null;
          setTimeout(() => { if (!deadRef.current) flushFn(); }, 0);
        }

        // Görünen sıradaki işlere öncelik ver (O(1) id map)
        {
          const vr = visibleRangeRef.current;
          const onScreen = renderedCardsRef.current;
          for (const q of renderQueueRef.current) {
            if (!onScreen.has(q.id)) continue;
            const qi = idToIdxRef.current.get(q.id) ?? -1;
            if (qi >= vr.start && qi < vr.end && q.priority < 1000) {
              q.priority = 1000;
              queueDirtyRef.current = true;
            }
          }
        }

        const m = mappingRef.current;
        const targetIdx = commitSwap ? computeTargetIdx(dropX, dropY, srcIdx) : srcIdx;
        ds.sRect = null;
        ds.layout = null;

        if (!commitSwap || targetIdx === srcIdx || srcIdx < 0 || targetIdx < 0 || srcIdx >= m.length || targetIdx >= m.length) {
          processRenderQueue();
          renderedCardsRef.current.forEach((card, id) => {
            const idx = idToIdxRef.current.get(id) ?? -1;
            if (idx === -1) return;
            const item = m[idx];
            if (!item) return;
            const bmp = lruRef.current.get(`${item.fileId}_${item.pageIdx}`);
            if (bmp) {
              const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
              if (!cv || cv.classList.contains('opacity-0') || (card as any)._bmp !== bmp) {
                showThumb(card, bmp, rotationsRef.current[idx] || 0, cachedBox);
              }
            }
          });
          return;
        }

        // Saf O(1) 2-Eleman Takası (Swap)
        const r = rotationsRef.current;
        const s = selectedPagesRef.current;

        const tempM = m[srcIdx];
        m[srcIdx] = m[targetIdx];
        m[targetIdx] = tempM;
        idToIdxRef.current.set(m[srcIdx].id, srcIdx);
        idToIdxRef.current.set(m[targetIdx].id, targetIdx);

        const tempR = r[srcIdx];
        r[srcIdx] = r[targetIdx] ?? 0;
        r[targetIdx] = tempR ?? 0;

        if (s.length > 0 && s[srcIdx] !== undefined && s[targetIdx] !== undefined) {
          const tempS = s[srcIdx];
          s[srcIdx] = s[targetIdx];
          s[targetIdx] = tempS;
        }

        const layout = layoutRef.current || updateLayout();
        const { cols, offsetX, cardW, gap, cardH } = layout;
        const updateCardAt = (idx: number) => {
          const item = m[idx];
          if (!item) return false;
          const card = renderedCardsRef.current.get(item.id);
          if (!card) return false;
          const pos = getCardPos(idx, cols, offsetX, cardW, gap, cardH);
          card.style.top = pos.top + 'px';
          card.style.left = pos.left + 'px';
          card.setAttribute('data-idx', String(idx));
          card.querySelectorAll('[data-gidx]').forEach(btn => { (btn as HTMLElement).dataset.gidx = String(idx); });
          const badgeEl = card.querySelector('[data-badge]');
          if (badgeEl) badgeEl.textContent = `#${idx + 1}`;
          const bmp = lruRef.current.get(`${item.fileId}_${item.pageIdx}`) || (card as any)._bmp;
          if (bmp) showThumb(card, bmp, rotationsRef.current[idx] || 0, cachedBox);
          return true;
        };

        const ok1 = updateCardAt(srcIdx);
        const ok2 = updateCardAt(targetIdx);
        if (!ok1 || !ok2) {
          setRefreshKey(k => k + 1);
        }
        processRenderQueue();
        if (onMappingChange) onMappingChange(mappingRef.current, rotationsRef.current);
      };

      const onTouchEnd = () => endDragSequence(true);
      const onTouchCancel = () => endDragSequence(false);
      const onWinBlur = () => endDragSequence(false);

      const startDrag = () => {
        ds.holdTimer = null;
        if (deadRef.current || ds.phase !== 'pending' || !ds.srcCard || !ds.srcCard.isConnected) {
          endDragSequence(false);
          return;
        }
        const srcCard = ds.srcCard;
        const srcId = ds.srcId;
        const idx = idToIdxRef.current.get(srcId) ?? parseInt(srcCard.getAttribute('data-idx') ?? '-1', 10);
        if (idx < 0 || idx >= mappingRef.current.length) {
          endDragSequence(false);
          return;
        }

        ds.phase = 'dragging';
        ds.srcIdx = idx;
        activeDragIdRef.current = srcId;
        lastDragSrcIdxRef.current = idx;
        lastDragPosRef.current = { x: ds.curX, y: ds.curY };

        if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
        document.body.classList.add('is-dragging-active');

        renderedCardsRef.current.forEach((c) => {
          const a = c.querySelector('[data-actions]') as HTMLElement;
          if (a && a.style.opacity !== '0') { a.style.opacity = '0'; a.style.pointerEvents = 'none'; }
        });

        const layout = layoutRef.current || updateLayout();
        const sRect = scroll.getBoundingClientRect();
        const cardRect = srcCard.getBoundingClientRect();
        ds.layout = layout;
        ds.sRect = sRect;
        ds.baseX = Math.round(cardRect.left);
        ds.baseY = Math.round(cardRect.top);

        // GPU yüzen kart klonu (tek sefer oluşturulur, sonra yalnızca translate3d değişir)
        const clone = srcCard.cloneNode(true) as HTMLElement;
        clone.removeAttribute('data-id');
        clone.removeAttribute('data-idx');
        clone.className = 'mob-grid-card mob-android-floating';
        clone.style.cssText = `position:fixed;left:0;top:0;width:${layout.cardW}px;height:${layout.cardH}px;margin:0;pointer-events:none;z-index:999999;will-change:transform;transform:translate3d(${ds.baseX}px,${ds.baseY}px,0) scale(1.04);`;

        const srcMapping = mappingRef.current[idx];
        const cached = srcMapping ? lruRef.current.get(`${srcMapping.fileId}_${srcMapping.pageIdx}`) : undefined;
        const cv = srcCard.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
        const filled =
          drawToClone(clone, (srcCard as any)._bmp) ||
          drawToClone(clone, cached) ||
          drawToClone(clone, cv && cv.width > 0 && !cv.classList.contains('opacity-0') ? cv : null);

        if (!filled && srcMapping) {
          const cacheKey = `${srcMapping.fileId}_${srcMapping.pageIdx}`;
          const file = filesPoolRef.current[srcMapping.fileIdx];
          if (file) {
            const low = file.name.toLowerCase();
            if (low.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/)) {
              bitmapFromImageFile(file, getProfile().thumbnailSize).then((bmp) => {
                if (!bmp) return;
                lruRef.current.set(cacheKey, bmp);
                (srcCard as any)._bmp = bmp;
                if (ds.floatingEl === clone) drawToClone(clone, bmp);
              });
            } else if (low.endsWith('.pdf') && onWorkerRender) {
              const _prof2 = getProfile();
              const thumbSize = poolRef.current ? poolRef.current.getThumbnailSize() : _prof2.thumbnailSize;
              onWorkerRender({
                file,
                pageIndex: srcMapping.pageIdx,
                docKey: srcMapping.fileId,
                maxWidth: thumbSize,
                quality: _prof2.quality,
              }).then((result) => {
                if (!result || !result.bitmap) return;
                lruRef.current.set(cacheKey, result.bitmap);
                (srcCard as any)._bmp = result.bitmap;
                if (ds.floatingEl === clone) drawToClone(clone, result.bitmap);
              }).catch(() => {});
            }
          }
        }

        ds.floatingEl = clone;
        document.body.appendChild(clone);
        srcCard.classList.add('mob-sortable-ghost');

        window.addEventListener('blur', onWinBlur);

        if (!ds.rafId) ds.rafId = requestAnimationFrame(tickDrag);
      };

      const onTouchStart = (e: TouchEvent) => {
        if (ds.phase !== 'idle') return;
        if (e.touches.length !== 1) return;
        const target = e.target as HTMLElement | null;
        if (!target || target.closest('button, [data-action]')) return;
        const card = target.closest('.mob-grid-card') as HTMLElement | null;
        if (!card) return;
        const srcId = card.getAttribute('data-id') || '';
        if (!srcId) return;

        const t = e.touches[0];
        ds.phase = 'pending';
        ds.srcCard = card;
        ds.srcId = srcId;
        ds.startX = t.clientX;
        ds.startY = t.clientY;
        ds.curX = t.clientX;
        ds.curY = t.clientY;

        window.addEventListener('touchmove', onWindowTouchMove, { passive: false });
        window.addEventListener('touchend', onTouchEnd, { passive: true });
        window.addEventListener('touchcancel', onTouchCancel, { passive: true });
        ds.holdTimer = setTimeout(startDrag, 300);
      };

      inner.addEventListener('touchstart', onTouchStart, { passive: true });

      return () => {
        deadRef.current = true;
        endDragSequence(false);
        inner.removeEventListener('touchstart', onTouchStart);
        inner.removeEventListener('click', onClick);
        inner.removeEventListener('contextmenu', blockCtx);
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
        idToIdxRef.current.clear();
        docsRef.current.clear();
        docPromisesRef.current.clear();
        lruRef.current.clear();
        runningRenders.current = 0;
        renderQueueRef.current = [];
        queuedIdsRef.current.clear();
        queueDirtyRef.current = false;
        renderedCardsRef.current.forEach(c => c.remove());
        renderedCardsRef.current.clear();
      }

      filesPoolRef.current = isAppend ? [...filesPoolRef.current, ...targetFiles] : [...targetFiles];

      const placeholders: MappingItem[] = [];
      const pdfFileInfos: { f: File; actualFi: number; fid: string; placeholderId: string }[] = [];
      const knownBox = paperBoxRef.current ? { w: paperBoxRef.current.w, h: paperBoxRef.current.h } : undefined;

      for (let fi = 0; fi < targetFiles.length; fi++) {
        const actualFi = startIndex + fi;
        const f = targetFiles[fi];
        const fid = getFileId(f);
        const low = f.name.toLowerCase();
        const itemId = uid();

        placeholders.push({ id: itemId, fileId: fid, fileIdx: actualFi, pageIdx: 0 });

        if (low.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/)) {
          if (fi < 4) {
            const ck = `${fid}_0`;
            if (isIosDevice()) {
              bitmapFromImageFile(f, getProfile().thumbnailSize).then((bmp) => {
                if (bmp) lruRef.current.set(ck, bmp);
              });
            } else if (!inflightThumbsRef.current.has(ck) && !lruRef.current.has(ck)) {
              inflightThumbsRef.current.add(ck);
              bitmapFromImageFile(f, getProfile().thumbnailSize).then((bmp) => {
                if (bmp && !deadRef.current) {
                  lruRef.current.set(ck, bmp);
                  const card = renderedCardsRef.current.get(itemId);
                  if (card) showThumb(card, bmp, 0, knownBox);
                }
              }).finally(() => {
                inflightThumbsRef.current.delete(ck);
              });
            }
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
      rebuildIdMap();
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
            if (isIosDevice()) {
              await getPdfjs();
              if (deadRef.current) return;
            }

            let cursor = 0;
            let completedCount = 0;
            let dirtyFlush = false;
            let lastFlushAt = Date.now();
            let lastParentSyncAt = Date.now();
            const isAndroidLargeBatch = !isIosDevice() && pdfFileInfos.length > 40;
            const flushCountStep = isAndroidLargeBatch ? 48 : 24;
            const flushTimeMs = isAndroidLargeBatch ? 700 : 400;

            const flushMappings = (forceParentSync = false) => {
              if (document.body.classList.contains('is-dragging-active')) {
                pendingFlushFnRef.current = () => flushMappings(true);
                return;
              }
              const now = Date.now();
              setTotalItems(mappingRef.current.length);
              if (
                !isAndroidLargeBatch ||
                forceParentSync ||
                now - lastParentSyncAt >= 1200
              ) {
                selectedPagesRef.current = mappingRef.current.map((_, i) => i);
                if (onMappingChange) onMappingChange([...mappingRef.current], [...rotationsRef.current]);
                lastParentSyncAt = now;
              }
              processRenderQueue();
              dirtyFlush = false;
              lastFlushAt = now;
            };

            const processOnePdf = async (info: { f: File; actualFi: number; fid: string; placeholderId: string }) => {
              const { f, actualFi, fid, placeholderId } = info;
              try {
                let numPages = 0;
                if (onGetNumPages) {
                  numPages = await onGetNumPages(f, fid);
                }
                if (numPages <= 0) {
                  const doc = await getSharedDoc(f, actualFi);
                  numPages = doc.numPages;
                }
                if (deadRef.current) return;

                while (!deadRef.current && document.body.classList.contains('is-dragging-active')) {
                  await new Promise(resolve => setTimeout(resolve, 120));
                }
                if (deadRef.current) return;

                if (numPages > 1) {
                  let placeholderIdx = idToIdxRef.current.get(placeholderId) ?? -1;
                  if (placeholderIdx === -1 || mappingRef.current[placeholderIdx]?.id !== placeholderId) {
                    placeholderIdx = mappingRef.current.findIndex(m => m.id === placeholderId);
                  }
                  if (placeholderIdx !== -1) {
                    const extraPages: MappingItem[] = [];
                    for (let p = 1; p < numPages; p++) {
                      extraPages.push({ id: uid(), fileId: fid, fileIdx: actualFi, pageIdx: p });
                    }
                    mappingRef.current.splice(placeholderIdx + 1, 0, ...extraPages);
                    rotationsRef.current.splice(placeholderIdx + 1, 0, ...extraPages.map(() => 0));
                    for (let k = placeholderIdx + 1; k < mappingRef.current.length; k++) {
                      idToIdxRef.current.set(mappingRef.current[k].id, k);
                    }
                    dirtyFlush = true;
                  }
                }
                completedCount++;
                if (dirtyFlush && (completedCount % flushCountStep === 0 || Date.now() - lastFlushAt >= flushTimeMs)) {
                  flushMappings(false);
                }
              } catch (e: any) {
                console.error('PDF fetch doc error:', e);
                completedCount++;
                const msg = String(e?.message || e || '');
                const isPw = e?.name === 'PasswordException' || e?.code === 1 || e?.code === 2 || /password|şifre|encrypt/i.test(msg);
                setFileIssue(fid, isPw ? 'password' : 'damaged', f.name);
                if (isPw) {
                  showError('alerts.passwordProtected', { fileName: f.name }, { variant: 'warning' });
                } else {
                  showError('alerts.damagedFile', { fileName: f.name }, { variant: 'error' });
                }
              }
            };

            const runner = async () => {
              while (!deadRef.current) {
                const i = cursor++;
                if (i >= pdfFileInfos.length) return;
                await processOnePdf(pdfFileInfos[i]);
              }
            };
            const runnerCount = isIosDevice()
              ? 4
              : (_sdm.isLowEndDevice()
                  ? Math.max(2, Math.min(2, getProfile().workerCount || 2))
                  : Math.max(2, Math.min(6, getProfile().workerCount || 4)));
            await Promise.all(Array.from({ length: runnerCount }, () => runner()));
            if ((dirtyFlush || isAndroidLargeBatch) && !deadRef.current) flushMappings(true);
          } catch (e) {
            console.error('PDF init/processing error:', e);
          } finally {
            isLoadingFilesRef.current = false;
            processRenderQueue();
          }
        }, 150);
      }

    }, [onMappingChange, onGetNumPages, rebuildIdMap]);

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
        rebuildIdMap();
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

    const closePreview = useCallback(() => { setPreviewIndex(-1); setPreviewThumbSafe(''); }, [setPreviewThumbSafe]);

    const updatePreviewThumb = useCallback((idx: number) => {
      if (idx < 0 || idx >= mappingRef.current.length) {
        setPreviewThumbSafe('');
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
            setPreviewThumbSafe(cv.toDataURL('image/jpeg', 0.9));
            return;
          }
        } catch {}
      }
      const file = filesPoolRef.current[m.fileIdx];
      if (file) {
        const low = file.name.toLowerCase();
        if (low.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/)) {
          // blob URL artık güvenli sarmalayıcıdan geçer → gezintide revoke edilir
          setPreviewThumbSafe(URL.createObjectURL(file));
          return;
        }
      }
      setPreviewThumbSafe('');
    }, [setPreviewThumbSafe]);

    const previewNav = useCallback((dir: number) => {
      setPreviewIndex(prev => {
        const next = prev + dir;
        if (next < 0 || next >= mappingRef.current.length) return prev;
        updatePreviewThumb(next);
        return next;
      });
    }, [updatePreviewThumb]);

    return (
      <div ref={rootRef} className="mob-grid-root w-full max-w-4xl mx-auto lg:px-4 lg:pb-32">
        <style dangerouslySetInnerHTML={{ __html: `
          @media (max-width: 499px) {
            /* iOS-7/8: --mob-vv-x/y yaklaştırma sırasında JS ile doldurulur (kök kaymasın) */
            .mob-grid-root { position: fixed; top: calc(64px + var(--mob-vv-y, 0px)); left: var(--mob-vv-x, 0px); right: calc(0px - var(--mob-vv-x, 0px)); bottom: calc(0px - var(--mob-vv-y, 0px)); z-index: 50; max-width: none; margin: 0; padding: 0; background: #f3f3f5; }
            .mob-grid-scroll { height: 100% !important; overflow-x: hidden; scrollbar-width: none; padding-top: 8px; }
            .mob-grid-scroll::-webkit-scrollbar { display: none; }
          }
          @media (min-width: 500px) and (max-width: 1200px) {
            /* iOS-7/8: aynı kaydırma değişkeni (yaklaştırmada kök kaymasın) */
            .mob-grid-root { position: fixed; top: calc(64px + var(--mob-vv-y, 0px)); left: var(--mob-vv-x, 0px); right: calc(0px - var(--mob-vv-x, 0px)); bottom: calc(0px - var(--mob-vv-y, 0px)); z-index: 50; max-width: none; margin: 0; padding: 0 60px 0 8px; background: #f3f3f5; }
            .mob-grid-scroll { height: 100% !important; box-sizing: border-box; overflow-x: hidden; padding-top: 16px; padding-bottom: 100px; }
            .mob-grid-scroll::-webkit-scrollbar { display: none; }
          }
          @media (min-width: 500px) {
            .mob-grid-scroll { scrollbar-width: none; }
            .mob-grid-scroll::-webkit-scrollbar { display: none; }
          }
          /* iOS-2/4: ghost opacity 0.15 → 0.5 (rozet kaybolmasın), ölü seçici kaldırıldı
             (kart içinde [data-thumb] diye eleman yok). */
          .mob-sortable-ghost { opacity: 0.5 !important; scale: 0.97 !important; background: #f8fafc !important; border: 2px dashed #cbd5e1 !important; box-shadow: none !important; transition: none !important; animation: none !important; }
          .mob-sortable-ghost p { visibility: hidden !important; opacity: 0 !important; }
          /* ── PC desk-card:hover ile aynı kırmızı çerçeve (port).
             SADECE gerçek fare varsa: dokunmatikte :hover yapışkan kalır ve
             her dokunulan kartta kırmızı çerçeve donup kalıyordu. ── */
          @media (hover: hover) and (pointer: fine) {
            .mob-grid-card:hover > div { border-color: #fca5a5 !important; box-shadow: 0 10px 24px -4px rgba(222,48,41,0.1), 0 4px 10px rgba(15,23,42,0.03) !important; }
            .mob-grid-card:hover [data-badge] { color: #de3029 !important; border-color: rgba(254,202,202,0.9) !important; background: #ffffff !important; }
            .mob-grid-card:hover [data-filename] { color: #334155 !important; }
          }
          /* ── Sürükleme: kırmızı çerçeve İÇ div'de (kökte eski gri kenarla çiftlenmesin) ── */
          .mob-sortable-chosen { scale: 1.05 !important; box-shadow: 0 4px 16px rgba(222,48,41,0.15) !important; z-index: 999999 !important; transition: none !important; animation: none !important; will-change: transform; }
          /* transition: none — iç div'deki transition-colors 200ms'lik geçişi sürükleme
             durumlarında soluk iz + sürekli repaint (takılma) yapıyordu; PC'de anında. */
          .mob-sortable-chosen > div { border: 2px dashed #de3029 !important; background: rgba(254,242,242,0.6) !important; transition: none !important; }
          .mob-sortable-chosen [data-actions] { opacity: 0 !important; pointer-events: none !important; }
          .mob-sortable-drag { opacity: 1 !important; scale: 1.05 !important; box-shadow: 0 4px 16px rgba(222,48,41,0.15) !important; z-index: 999999 !important; transition: none !important; animation: none !important; will-change: transform; }
          .mob-sortable-drag > div { border: 2px dashed #de3029 !important; background: rgba(254,242,242,0.6) !important; transition: none !important; }
          .mob-sortable-drag [data-actions] { opacity: 0 !important; pointer-events: none !important; }
          .mob-sortable-fallback { pointer-events: none !important; z-index: 999999 !important; opacity: 0.97 !important; scale: 1.06 !important; box-shadow: 0 16px 36px rgba(15,23,42,0.25), 0 4px 12px rgba(222,48,41,0.2) !important; transition: none !important; animation: none !important; will-change: top, left; }
          .mob-sortable-fallback > div { border: 2px solid #de3029 !important; border-radius: 12px !important; background: #ffffff !important; transition: none !important; }
          .mob-sortable-fallback [data-actions] { opacity: 0 !important; pointer-events: none !important; }
          .mob-swap-target { transform: scale(1.03) !important; transition: transform 0.1s ease !important; }
          /* P11: hedef kartın İÇİ artık tamamen boyanmıyor (rgba dolgu +
             box-shadow her parmak hareketinde kart alanını baştan boyayıp
             GPU'yu şişiriyordu → yer değiştirme kasıyordu). Yalnız kırmızı
             kesikli çerçeve kalır — hedef net görünür, boyama yükü yok. */
          /* ANDROID-10: border yerine outline — outline kartın ölçüsünü DEĞİŞTİRMEZ.
             Eski border 2px ekleyip kartın boyunu büyütüyor, tarayıcı her vurguda
             kartı baştan hesaplıyordu (kasıntı). outline-offset -2px ile aynı
             kesikli kırmızı çerçeve İÇ kenarda görünür, ölçü aynı kalır. */
          .mob-swap-target > div { outline: 2px dashed #de3029 !important; outline-offset: -2px !important; transition: none !important; }
          /* iOS 1-6: content-visibility auto + contain-intrinsic-size kaldırıldı —
             iOS kartı boyamayı atlayıp rozet (sayfa no) kaybına yol açıyordu;
             pinch-zoom kartın üzerinden de çalışsın diye pan-y'ye pinch-zoom eklendi. */
          .mob-grid-card { touch-action: pan-y pinch-zoom !important; -webkit-tap-highlight-color: transparent !important; user-select: none !important; -webkit-user-select: none !important; cursor: grab; contain: layout style; }
          .mob-grid-inner { transition: height 0.2s ease-out; }
          /* ── iOS/PC (html.is-android-device sınıfı YOK): eski hali, aynen. ── */
          html:not(.is-android-device) body.is-dragging-active { user-select: none !important; -webkit-user-select: none !important; touch-action: none !important; }
          html:not(.is-android-device) body.is-dragging-active .mob-grid-card { touch-action: none !important; transition: none !important; }
          /* Sürükleme boyunca İÇ div'de tüm geçişler kapalı: sınıf ekleme/çıkarma
             (swap-target her onMove'da) anında olsun — soluk iz + repaint yok. */
          html:not(.is-android-device) body.is-dragging-active .mob-grid-card > div { transition: none !important; }
          /* ── ANDROID-11: BIRAKMA ANINDA TÜM SAYFA HESAPLANMASIN ───────────
             Eski kurallar body sınıfı silinirken 3 katmanı birden kirletiyordu:
             (1) body user-select → kalıtsal özellik → SAYFADAKİ HER ŞEY,
             (2) her kart, (3) her kartın iç div'i → ölçüm: tek görevde
             553 element + 513 süsleme = 80.8ms donma. Android'de:
             • user-select zaten .mob-grid-card'de KALICI (yukarıda) → gereksiz
             • touch-action: Sortable touchmove'u preventDefault ediyor
             • iç div geçişleri: Android'de KALICI kapalı (aşağıda) → kurala gerek yok
             Geriye kalan tek kural body'nin KENDİSİ (1 element) → hesap ~0. */
          html.is-android-device body.is-dragging-active { touch-action: none !important; }
          html.is-android-device .mob-grid-inner { transition: none !important; }
          html.is-android-device .mob-grid-card > div { transition: none !important; contain: layout style paint; }
          html.is-android-device .mob-swap-target { transition: none !important; will-change: transform; }
          html.is-android-device .mob-sortable-fallback { will-change: transform !important; box-shadow: 0 10px 24px rgba(15,23,42,0.18) !important; }
          html.is-android-device .mob-android-floating { pointer-events: none !important; z-index: 999999 !important; opacity: 0.97 !important; box-shadow: 0 10px 24px rgba(15,23,42,0.18) !important; will-change: transform !important; }
          html.is-android-device .mob-android-floating > div { border: 2px solid #de3029 !important; border-radius: 12px !important; background: #ffffff !important; transition: none !important; }
          html.is-android-device .mob-android-floating [data-actions] { opacity: 0 !important; pointer-events: none !important; }
          /* iOS-11: önizlemede touch-action none → pinch-zoom (yakınlaştırma kapalıydı) */
          .mob-preview-overlay { position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,0.96);display:flex;align-items:center;justify-content:center;flex-direction:column;animation:mobFadeIn .15s ease;touch-action:pinch-zoom; }
          @keyframes mobFadeIn{from{opacity:0}to{opacity:1}}
          .mob-preview-img{max-width:95vw;max-height:85vh;object-fit:contain;border-radius:8px;box-shadow:0 0 80px rgba(0,0,0,0.6);touch-action:pinch-zoom;}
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
          className="w-full overflow-y-auto mob-grid-scroll"
          style={{ height: 'calc(100vh - 160px)', WebkitOverflowScrolling: 'touch' }}
        >
          <div
            ref={innerRef}
            className="relative w-full mob-grid-inner"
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

MobileOptimizedGrid.displayName = 'MobileOptimizedGrid';
export default MobileOptimizedGrid;
