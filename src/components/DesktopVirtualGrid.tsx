import React, { useRef, useEffect, useCallback, forwardRef, useImperativeHandle, useState } from 'react';
import Sortable from 'sortablejs';
import ZoomPreviewModal from './ZoomPreviewModal';
import { useFileIssueStore, applyIssueToCard } from '../lib/fileIssueStore';

interface MappingItem {
  id: string;
  fileId: string;
  fileIdx: number;
  pageIdx: number;
}

export interface ThumbData {
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

interface DesktopVirtualGridProps {
  filePageMapping: MappingItem[];
  files: File[];
  rotations: number[];
  getFileBadgeColor: (name: string) => string;
  onRotate: (index: number) => void;
  onRemove: (fileIdx: number, pageIdx: number, index: number) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onRequestRender?: (indices: number[]) => void;
}

export interface DesktopVirtualGridHandle {
  pushThumbData: (idx: number, data: ThumbData) => void;
  clearFailedRenders: (indices: number[]) => void;
}

const CARD_W = 198; // Grid kart genişliği
const CARD_H = 244; // Grid kart yüksekliği
const GAP = 8; // Kartlar arası yatay ve dikey boşluk
const ROW_H = CARD_H + GAP;
const THUMB_W = 127; // Önizleme belge kutusu genişliği
const THUMB_H = 180; // Önizleme belge kutusu yüksekliği (A4 oranı)

// pdfore özgün modern vektör ikonları (Lucide standart)
const ZOOM_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>';
const ROT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85.83 6.72 2.24L21 7"></path><path d="M21 3v4h-4"></path></svg>';
const DEL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>';

function escapeAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function makeCardEl(mapping: MappingItem, idx: number, fileName: string, _badgeColor: string): HTMLElement {
  const card = document.createElement('div');
  card.setAttribute('data-id', mapping.id);
  card.setAttribute('data-idx', String(idx));
  card.setAttribute('data-file-id', mapping.fileId);
  card.className = 'desk-card';

  const safeName = escapeAttr(fileName);
  card.innerHTML = `
    <span class="desk-badge">#${idx + 1}</span>
    <div class="desk-thumb">
      <div class="desk-spinner" style="width:26px;height:26px;border:2.5px solid #f1f5f9;border-top-color:#de3029;border-radius:50%;animation:deskSpin .6s linear infinite;"></div>
      <canvas data-img width="1" height="1" style="display:none;pointer-events:none;position:relative;z-index:1;background:#ffffff;"></canvas>
    </div>
    <div class="desk-overlay">
      <button class="desk-btn zoom" data-action="zoom" data-idx="${idx}" title="Büyüt">${ZOOM_SVG}</button>
      <button class="desk-btn rot" data-action="rotate" data-idx="${idx}" title="Döndür">${ROT_SVG}</button>
      <button class="desk-btn del" data-action="remove" data-idx="${idx}" title="Sil">${DEL_SVG}</button>
    </div>
    <div class="desk-info">
      <p class="desk-filename" title="${safeName}">${escapeHtmlText(fileName)}</p>
    </div>
  `;

  return card;
}

function escapeHtmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ─── DOSYA SORUN ROZETİ (şifreli / bozuk) — ortak helper: fileIssueStore ────

const DesktopVirtualGrid = forwardRef<DesktopVirtualGridHandle, DesktopVirtualGridProps>(({
  filePageMapping,
  files,
  rotations,
  getFileBadgeColor,
  onRotate,
  onRemove,
  onReorder,
  onRequestRender,
}, ref) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const sortableRef = useRef<Sortable | null>(null);

  // pdfore tam ekran zoom modalı — açık kartın indeksi (bağımsız, thumb pipeline'ına dokunmaz)
  const [zoomIdx, setZoomIdx] = useState<number | null>(null);

  // Canlı DOM kartları havuzu (Sadece ekrandakiler burada durur)
  const renderedCardsRef = useRef<Map<string, HTMLElement>>(new Map());

  // Dosya sorunları (şifreli/bozuk) — kartlara kırmızı çerçeve + rozet basar
  const fileIssues = useFileIssueStore((s) => s.issues);

  useEffect(() => {
    // Var olan TÜM kartları güncel sorun durumuna göre yeniden boyala
    renderedCardsRef.current.forEach((card) => {
      const fid = card.getAttribute('data-file-id') || '';
      applyIssueToCard(card, fid ? fileIssues[fid] : undefined);
    });
  }, [fileIssues]);

  // FAZ B: Bitmap önbelleği (bayt bütçeli LRU) — tek SAHİP grid'dir.
  // pushThumbData owned=true ile gelir; grid evict/close eder. ToolView artık
  // piksel tutmaz → ölü referans imkânsız ("geliyor-gidiyor" döngüsü bitti).
  // 300 kart SABITI YOK: bayt bütçesi (varsayılan 192MB) ne kadar sayfa
  // sığdırırsa o kadar tutulur → 1066 dosyada da tutarlı.
  const thumbBitmapCacheRef = useRef<Map<string, { bmp: ImageBitmap; owned: boolean; bytes: number }>>(new Map());
  const thumbBitmapOrderRef = useRef<string[]>([]);
  const thumbBitmapBytesRef = useRef(0);
  const THUMB_BYTE_BUDGET = 192 * 1024 * 1024;
  const pendingRequestsRef = useRef<Set<number>>(new Set());

  // Boyutlar
  const [containerW, setContainerW] = useState(1000);
  const [viewH, setViewH] = useState(600);

  // Sürükle-bırak takibi
  const lastDragSrcIdxRef = useRef<number>(-1);
  const lastHoverTargetIdxRef = useRef<number>(-1);
  const lastDragPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Prop Referansları
  const mappingRef = useRef(filePageMapping);
  mappingRef.current = filePageMapping;
  const rotationsRef = useRef(rotations);
  rotationsRef.current = rotations;
  const filesRef = useRef(files);
  filesRef.current = files;
  const onRequestRenderRef = useRef(onRequestRender);
  onRequestRenderRef.current = onRequestRender;
  const onRotateRef = useRef(onRotate);
  onRotateRef.current = onRotate;
  const onRemoveRef = useRef(onRemove);
  onRemoveRef.current = onRemove;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const totalItems = filePageMapping.length;

  // Izgara Geometrisi
  const cols = Math.max(1, Math.floor((containerW + GAP) / (CARD_W + GAP)));
  const totalGridW = cols * CARD_W + (cols - 1) * GAP;
  const offsetX = Math.max(GAP, Math.floor((containerW - totalGridW) / 2));
  const totalRows = Math.ceil(totalItems / cols);
  const virtualHeight = totalRows * ROW_H + GAP * 2;

  // Bitmap LRU Ekleme — bayt bütçeli
  const setCachedBitmap = useCallback((key: string, bmp: ImageBitmap, owned: boolean) => {
    const cache = thumbBitmapCacheRef.current;
    const order = thumbBitmapOrderRef.current;
    const bmpBytes = Math.max(0, bmp.width * bmp.height * 4);
    if (cache.has(key)) {
      const idx = order.indexOf(key);
      if (idx !== -1) order.splice(idx, 1);
      const prev = cache.get(key)!;
      thumbBitmapBytesRef.current -= prev.bytes;
      if (prev.owned && prev.bmp !== bmp) {
        try { prev.bmp.close(); } catch {}
      }
      cache.delete(key);
    }
    // Bayt bütçesi aşılırsa en eskiden close+evict (sadece sahip grid ise)
    while (thumbBitmapBytesRef.current + bmpBytes > THUMB_BYTE_BUDGET && order.length > 0) {
      const oldestKey = order.shift()!;
      const old = cache.get(oldestKey);
      if (old) {
        thumbBitmapBytesRef.current -= old.bytes;
        if (old.owned) {
          try { old.bmp.close(); } catch {}
        }
        cache.delete(oldestKey);
      }
    }
    cache.set(key, { bmp, owned, bytes: bmpBytes });
    thumbBitmapBytesRef.current += bmpBytes;
    order.push(key);
  }, []);

  // syncVisibleCards gecikmeli tetikleyici (applyThumb hata yolundan çağırır)
  const syncRef = useRef<() => void>(() => {});

  // Kart Küçük Resmini Güncelleme — İZNİ TEK YÜZEY: havuzlu canvas'a
  // drawImage(ImageBitmap). img/blob-URL/ana-thread-dosya-okuma YOK.
  const applyThumbToCard = useCallback((card: HTMLElement, bitmap: ImageBitmap, rot: number, mappingId?: string) => {
    const wrap = card.querySelector('.desk-thumb');
    if (!wrap) return;
    const spinner = wrap.querySelector('.desk-spinner');
    if (spinner) spinner.remove();

    const cv = wrap.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
    if (!cv) return;
    try {
      const bw = bitmap.width;
      const bh = bitmap.height;
      if (bw <= 0 || bh <= 0) return;
      cv.width = bw;
      cv.height = bh;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0);
      // object-fit:contain muadili — canvas kutusu bitmap en-boy oranına kilitlenir
      const boxW = THUMB_W; // thumbnail canvas: 127×180
      const boxH = THUMB_H;
      const scale = Math.min(boxW / bw, boxH / bh);
      cv.style.width = `${Math.round(bw * scale)}px`;
      cv.style.height = `${Math.round(bh * scale)}px`;
      cv.style.display = 'block';
      cv.style.transition = 'transform 0.15s ease';
      cv.style.transform = `rotate(${rot}deg)`;
      (card as any)._bmp = bitmap;
    } catch {
      // Ölü (close edilmiş) bitmap: önbellek girdisini DÜŞÜR ve yeniden
      // iste — sync bu kez ıskalayıp taze bitmap/worker render'ı çektirir.
      // (Eski davranış: ıskalamayan ölü girdi → kart sonsuza dek boş.)
      if (mappingId) {
        const oi = thumbBitmapOrderRef.current.indexOf(mappingId);
        if (oi !== -1) thumbBitmapOrderRef.current.splice(oi, 1);
        thumbBitmapCacheRef.current.delete(mappingId);
      }
      setTimeout(() => syncRef.current(), 0);
    }
  }, []);

  // Handle: Dışarıdan Thumbnail İtildiğinde (Push) — grid artık bitmap'e
  // SAHİPTİR (owned=true): evict/close grid LRU'unun işi; ölü referans yok.
  const pushThumbData = useCallback((idx: number, data: ThumbData) => {
    const m = mappingRef.current[idx];
    if (!m) return;
    pendingRequestsRef.current.delete(idx);

    setCachedBitmap(m.id, data.bitmap, true);

    // Eğer bu kart şu anda ekranda canlıysa hemen göster
    const liveCard = renderedCardsRef.current.get(m.id);
    if (liveCard) {
      applyThumbToCard(liveCard, data.bitmap, rotationsRef.current[idx] || 0, m.id);
    }
  }, [setCachedBitmap, applyThumbToCard]);

  const clearFailedRenders = useCallback((indices: number[]) => {
    for (const idx of indices) pendingRequestsRef.current.delete(idx);
  }, []);

  useImperativeHandle(ref, () => ({
    pushThumbData,
    clearFailedRenders,
  }), [pushThumbData, clearFailedRenders]);

  // Resim Çözümleme Yardımcısı (Tekil İstek / Deduplicated)
  // Görsel dosyalar: ana thread bayt okuma YOK — createImageBitmap dosyayı
  // doğrudan tarayıcı çözücüsüne verir; JS'e buffer girmez, blob-URL yok.
  const decodeFailCountRef = useRef<Map<number, number>>(new Map());

  // Bozuk/desteklenmeyen görsel (HEIC, hasarlı JPEG…) için kalıcı yer
  // tutucu — asla boş kart / sonsuz spinner bırakma.
  const paintPlaceholder = useCallback((card: HTMLElement) => {
    const wrap = card.querySelector('.desk-thumb');
    if (!wrap) return;
    const spinner = wrap.querySelector('.desk-spinner');
    if (spinner) spinner.remove();
    const cv = wrap.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
    if (!cv) return;
    cv.width = 140; cv.height = 110;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#eef2f7'; ctx.fillRect(0, 0, 140, 110);
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2; ctx.strokeRect(10, 14, 120, 76);
    ctx.beginPath(); ctx.moveTo(24, 78); ctx.lineTo(58, 48); ctx.lineTo(86, 74); ctx.lineTo(104, 58); ctx.lineTo(118, 72); ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(46, 40, 7, 0, Math.PI * 2); ctx.fill();
    cv.style.width = '110px'; cv.style.height = '86px'; cv.style.display = 'block'; // 127×180 kutusuna sığar
    (card as any)._bmp = undefined;
  }, []);

  const decodeImageAsync = useCallback((idx: number, m: MappingItem, file: File, rot: number) => {
    if (pendingRequestsRef.current.has(idx)) return;
    pendingRequestsRef.current.add(idx);

    // RETINA: resizeWidth DPR ile çarpılır, CSS kutusuna küçültünce keskin olur.
    const imgDpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
    createImageBitmap(file, { resizeWidth: Math.round(THUMB_W * imgDpr), resizeQuality: 'low' }).then((bmp) => {
      decodeFailCountRef.current.delete(idx);
      pendingRequestsRef.current.delete(idx);
      setCachedBitmap(m.id, bmp, true); // grid'e ait → grid close eder
      const liveCard = renderedCardsRef.current.get(m.id);
      if (liveCard) applyThumbToCard(liveCard, bmp, rot, m.id);
    }).catch(() => {
      pendingRequestsRef.current.delete(idx);
      // Yavaş/sorunlu çözücü: 2 kez geri çekilerek tekrar dene; kalıcı
      // başarısızlıkta yer tutucu çiz (boş kart asla görünmesin).
      const fails = (decodeFailCountRef.current.get(idx) || 0) + 1;
      if (fails <= 2) {
        decodeFailCountRef.current.set(idx, fails);
        setTimeout(() => decodeImageAsync(idx, m, file, rot), 700 * fails);
      } else {
        const liveCard = renderedCardsRef.current.get(m.id);
        if (liveCard) paintPlaceholder(liveCard);
      }
    });
  }, [setCachedBitmap, applyThumbToCard, paintPlaceholder]);

  // Sanal Görünüm Kart Senkronizasyonu (DOM Recycling)
  const syncVisibleCards = useCallback(() => {
    const scroll = scrollRef.current;
    const inner = innerRef.current;
    if (!scroll || !inner) return;

    const sTop = scroll.scrollTop;
    const startRow = Math.max(0, Math.floor((sTop - GAP) / ROW_H) - 2);
    const endRow = Math.min(totalRows, Math.ceil((sTop + viewH) / ROW_H) + 2);

    const startIdx = Math.max(0, startRow * cols);
    const endIdx = Math.min(totalItems, endRow * cols);

    inner.style.height = `${virtualHeight}px`;

    const existing = renderedCardsRef.current;
    const needed = new Set<string>();
    const missingIndices: number[] = [];

    for (let i = startIdx; i < endIdx; i++) {
      const m = mappingRef.current[i];
      if (!m) continue;
      needed.add(m.id);

      const col = i % cols;
      const row = Math.floor(i / cols);
      const cardX = offsetX + col * (CARD_W + GAP);
      const cardY = GAP + row * ROW_H;
      const rot = rotationsRef.current[i] || 0;
      const cachedBmp = thumbBitmapCacheRef.current.get(m.id);

      if (!existing.has(m.id)) {
        const file = filesRef.current[m.fileIdx];
        const fileName = file ? file.name : `Dosya ${m.fileIdx + 1}`;
        const badgeColor = getFileBadgeColor(fileName);

        const card = makeCardEl(m, i, fileName, badgeColor);
        card.style.left = `${cardX}px`;
        card.style.top = `${cardY}px`;

        // Dosya sorunluysa (şifreli/bozuk) hemen işaretle
        const issueNow = useFileIssueStore.getState().issues[m.fileId];
        if (issueNow) applyIssueToCard(card, issueNow);

        inner.appendChild(card);
        existing.set(m.id, card);

        if (cachedBmp) {
          applyThumbToCard(card, cachedBmp.bmp, rot, m.id);
        } else {
          const file = filesRef.current[m.fileIdx];
          const isImg = file && (file.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (file.type && file.type.startsWith('image/')));
          if (isImg && file) {
            decodeImageAsync(i, m, file, rot);
          } else {
            if (!pendingRequestsRef.current.has(i)) {
              missingIndices.push(i);
            }
          }
        }
      } else {
        const card = existing.get(m.id)!;
        const currentIdx = parseInt(card.getAttribute('data-idx') || '-1', 10);
        if (currentIdx !== i) {
          card.setAttribute('data-idx', String(i));
          card.querySelectorAll('[data-idx]').forEach(el => el.setAttribute('data-idx', String(i)));
          const badge = card.querySelector('.desk-badge');
          if (badge) badge.textContent = `#${i + 1}`;
        }
        card.style.left = `${cardX}px`;
        card.style.top = `${cardY}px`;

        if (cachedBmp) {
          if ((card as any)._bmp !== cachedBmp.bmp) {
            applyThumbToCard(card, cachedBmp.bmp, rot, m.id);
          } else {
            const cv = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
            if (cv) cv.style.transform = `rotate(${rot}deg)`;
          }
        } else {
          const file = filesRef.current[m.fileIdx];
          const isImg = file && (file.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (file.type && file.type.startsWith('image/')));
          if (isImg && file) {
            decodeImageAsync(i, m, file, rot);
          } else {
            if (!pendingRequestsRef.current.has(i)) {
              missingIndices.push(i);
            }
          }
        }
      }
    }

    // Görünüm dışına çıkan kartları DOM'dan kaldır (RAM'i korur!)
    if (!document.body.classList.contains('is-desktop-dragging')) {
      existing.forEach((card, id) => {
        if (!needed.has(id)) {
          card.remove();
          existing.delete(id);
        }
      });
    }

    // Eksik küçük resimleri işçiden (Worker) iste.
    // HYPER-SCROLL: hızlı kaydırmada istek ERTELENİR (worker kilitlenmesin),
    // sadece görünür kartların DOM senkronu + bitmap çizimi devam eder.
    if (missingIndices.length > 0 && onRequestRenderRef.current) {
      if (fastScrollRef.current) {
        for (const idx of missingIndices) {
          // DİKKAT (1066 PDF çökme düzeltmesi): bu küme SADECE ara tampon
          // görevi görür. Büyüklüğü sınırlı tutulur; asıl liste flush'ta
          // yeniden görünüm taramasıyla üretilir (aşağıdaki flushDeferred).
          if (deferredMissingRef.current.size >= 600) break;
          if (!pendingRequestsRef.current.has(idx)) deferredMissingRef.current.add(idx);
        }
      } else {
        for (const idx of missingIndices) pendingRequestsRef.current.add(idx);
        onRequestRenderRef.current(missingIndices);
      }
    }
  }, [totalRows, viewH, cols, totalItems, virtualHeight, offsetX, getFileBadgeColor, applyThumbToCard]);
  syncRef.current = syncVisibleCards;

  // Boyut İzleme
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          setContainerW(entry.contentRect.width);
          setViewH(entry.contentRect.height);
        }
      }
      syncVisibleCards();
    });

    ro.observe(scroll);
    return () => ro.disconnect();
  }, [syncVisibleCards]);

  // Veriler güncellendiğinde senkronize et
  useEffect(() => {
    syncVisibleCards();
  }, [filePageMapping, rotations, files, syncVisibleCards]);

  // SPINNER WATCHDOG (15sn): görünür kart hâlâ spinner'da ise istek ya
  // kayboldu ya da worker cevapsız kaldı — pending kilidi düşürülür ve kart
  // yeniden istenir. Eski halde: tek cevapsız istek kartı sonsuza dek boş
  // bırakırdı (kullanıcının gördüğü "resmin çoğu yok" tablosu buydu).
  useEffect(() => {
    const iv = setInterval(() => {
      const scroll = scrollRef.current;
      if (!scroll) return;
      const requeue: number[] = [];
      renderedCardsRef.current.forEach((card, id) => {
        const sp = card.querySelector('.desk-spinner');
        if (!sp) return;
        const r = card.getBoundingClientRect();
        const sr = scroll.getBoundingClientRect();
        const visible = r.bottom > sr.top && r.top < sr.bottom && r.right > sr.left && r.left < sr.right;
        if (!visible) return;
        const idx = parseInt(card.getAttribute('data-idx') || '-1', 10);
        if (idx >= 0) {
          pendingRequestsRef.current.delete(idx);
          requeue.push(idx);
        }
      });
      if (requeue.length > 0 && onRequestRenderRef.current) {
        onRequestRenderRef.current(requeue);
      }
    }, 15000);
    return () => clearInterval(iv);
  }, []);

  // Kaydırma Olayı — HYPER-SCROLL FRENİ: hız ölçülür; hızlı kaydırmada render
  // istekleri ertelenir, parak durunca ekrandakiler worker'a gönderilir.
  const scrollVelRef = useRef(0);
  const scrollSampleRef = useRef<{ t: number; top: number }>({ t: 0, top: 0 });
  const fastScrollRef = useRef(false);
  const scrollSettleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deferredMissingRef = useRef<Set<number>>(new Set());

  const flushDeferred = useCallback(() => {
    if (deferredMissingRef.current.size === 0) return;
    deferredMissingRef.current.clear();
    // 1066 PDF ÇÖKMESİİNİN KÖKÜ BURAYDI: eski hâlde birikmiş TÜM indeksler
    // tek seferde render kuyruğuna basılıyordu. Hızlı scroll sayesinde küme
    // dosya sayfaları boyunca binleri (10k+) buluyordu → kuyruk 50k'ya taşar,
    // processRenderQueue her pop'ta tüm kuyruğu tarıyordu (O(n²) ≈ milyarlarca
    // işlem) → ana thread kilitleniyor → tarayıcı "sayfa yanıt vermiyor"/çökme.
    // ÇÖZÜM: birikmi AT, görünümü YENİDEN tara. fastScroll burada zaten false
    // (settle zamanlayıcısı önce kapatıyor) → sadece o an ekranda olan eksik
    // kartlar istenir; kuyruk ≈ görünür kart sayısıyla sınırlı kalır.
    syncRef.current?.();
  }, []);

  const handleScroll = () => {
    const scroll = scrollRef.current;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (scroll) {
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
    }
    fastScrollRef.current = scrollVelRef.current > 1.2; // PC için biraz daha toleranslı

    if (scrollSettleRef.current) clearTimeout(scrollSettleRef.current);
    const fast = fastScrollRef.current;
    scrollSettleRef.current = setTimeout(() => {
      fastScrollRef.current = false;
      scrollVelRef.current = 0;
      scrollSampleRef.current = { t: 0, top: 0 };
      flushDeferred(); // parmak/tekerlek durdu: ekrandakileri render et
    }, fast ? 200 : 60);

    requestAnimationFrame(syncVisibleCards);
  };

  // Buton Tıklamaları ve SortableJS Entegrasyonu
  useEffect(() => {
    const inner = innerRef.current;
    const scroll = scrollRef.current;
    if (!inner || !scroll) return;

    // Buton Tıklama Dinleyicisi
    const handleInnerClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const btn = target.closest('[data-action]') as HTMLElement | null;
      if (!btn) return;

      e.stopPropagation();
      e.preventDefault();

      const action = btn.dataset.action;
      const idx = parseInt(btn.dataset.idx || '-1', 10);
      if (idx === -1) return;

      if (action === 'rotate') {
        onRotateRef.current(idx);
      } else if (action === 'remove') {
        const m = mappingRef.current[idx];
        if (m) onRemoveRef.current(m.fileIdx, m.pageIdx, idx);
      } else if (action === 'zoom') {
        setZoomIdx(idx);
      }
    };

    inner.addEventListener('click', handleInnerClick);

    // SortableJS Sürükle-Bırak Motoru (Masaüstü Özel)
    if (sortableRef.current) {
      sortableRef.current.destroy();
      sortableRef.current = null;
    }

    sortableRef.current = Sortable.create(inner, {
      animation: 0, // Kartların sürükleme esnasında yer değiştirmesini engelle (sıfır animasyon/kayma)
      filter: '[data-action], svg, path',
      preventOnFilter: true,
      ghostClass: 'desk-sort-ghost',
      chosenClass: 'desk-sort-chosen',
      dragClass: 'desk-sort-drag',
      forceFallback: true,
      fallbackOnBody: true,
      fallbackClass: 'desk-sort-fallback',
      scroll: false,
      onMove: (evt) => {
        // Sürükleme esnasında arkadaki kartların kaymasını / yer değiştirmesini iptal et!
        // Sadece hedef kartın üzerine hafif bir vurgu (highlight) ekle ve hedefin indeksini yakala
        document.querySelectorAll('.desk-swap-target').forEach(el => el.classList.remove('desk-swap-target'));
        if (evt.related) {
          evt.related.classList.add('desk-swap-target');
          const hIdx = parseInt(evt.related.getAttribute('data-idx') || '-1', 10);
          if (hIdx !== -1) {
            lastHoverTargetIdxRef.current = hIdx;
          }
        }
        return false; // Sortable'ın aradaki kartları itmesini/kaydırmasını KESİNLİKLE durdurur!
      },
      onStart: (evt) => {
        document.body.classList.add('is-desktop-dragging');
        const card = evt.item;
        lastDragSrcIdxRef.current = parseInt(card.getAttribute('data-idx') || '-1', 10);
        lastHoverTargetIdxRef.current = -1;

        // ARTIK TEMİZLİĞİ (sadece düzeltme): önceki sürüklemede drop nadiren
        // kaçtıysa DOM'da kalan ESKİ seçili kart / kopya artıklarını temizle.
        // Koruma: yeni drag'ın kendi kartı ve klonu (data-id eşleşmesi) ASLA
        // silinmez. Sıralama mantığına, idx tutmaya, onReorder'a DOKUNMAZ.
        const activeId = card.getAttribute('data-id');
        document.querySelectorAll<HTMLElement>('.desk-sort-chosen, .desk-sort-ghost').forEach((el) => {
          if (el !== card && el.getAttribute('data-id') !== activeId) {
            el.classList.remove('desk-sort-chosen', 'desk-sort-ghost');
          }
        });
        document.querySelectorAll<HTMLElement>('.desk-sort-fallback').forEach((el) => {
          if (el.getAttribute('data-id') !== activeId && el.parentNode) {
            el.parentNode.removeChild(el);
          }
        });
        syncRef.current();

        // SADECE GÖRSEL: SortableJS kopyayı cloneNode ile yapar → canvas'ın
        // piksel içeriği klonlanmaz (boş kart). Hazır thumbnail, kopyanın
        // canvas'ına drawImage ile aktarılır. YENİ RENDER YOK, worker/render
        // kuyrusu/LRU'ya dokunuş YOK — sadece ekrandaki pikselin kopyası.
        let paintTries = 0;
        const paintClone = () => {
          const clone = document.querySelector('.desk-sort-fallback') as HTMLElement | null;
          if (clone) {
            const src = card.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
            const dst = clone.querySelector('canvas[data-img]') as HTMLCanvasElement | null;
            if (src && dst && src.width > 1 && src.height > 1) {
              try {
                dst.width = src.width;
                dst.height = src.height;
                const dctx = dst.getContext('2d');
                if (dctx) dctx.drawImage(src, 0, 0);
              } catch { /* yoksay */ }
              return;
            }
            return;
          }
          if (paintTries++ < 12) requestAnimationFrame(paintClone);
        };
        requestAnimationFrame(paintClone);

        // Canlı sürükleme pozisyonu ve otomatik kenar kaydırma
        let dragActive = true;
        const onMouseMove = (e: MouseEvent) => {
          lastDragPosRef.current = { x: e.clientX, y: e.clientY };
        };
        window.addEventListener('mousemove', onMouseMove, { passive: true });

        const autoScrollLoop = () => {
          if (!dragActive) return;
          const s = scrollRef.current;
          if (s) {
            const rect = s.getBoundingClientRect();
            const mouseY = lastDragPosRef.current.y;
            if (mouseY > 0) {
              const topDist = mouseY - rect.top;
              const btmDist = rect.bottom - mouseY;
              const threshold = 80;
              let speed = 0;

              if (topDist < threshold && topDist > -40) {
                speed = -Math.round((1 - Math.max(0, topDist) / threshold) * 24);
              } else if (btmDist < threshold && btmDist > -40) {
                speed = Math.round((1 - Math.max(0, btmDist) / threshold) * 24);
              }

              if (speed !== 0) {
                s.scrollTop += speed;
                syncVisibleCards();
              }
            }
          }
          requestAnimationFrame(autoScrollLoop);
        };
        requestAnimationFrame(autoScrollLoop);

        (window as any)._stopDeskDrag = () => {
          dragActive = false;
          window.removeEventListener('mousemove', onMouseMove);
          document.querySelectorAll('.desk-swap-target').forEach(el => el.classList.remove('desk-swap-target'));
        };
      },
      onEnd: () => {
        document.body.classList.remove('is-desktop-dragging');
        document.querySelectorAll('.desk-swap-target').forEach(el => el.classList.remove('desk-swap-target'));
        if (typeof (window as any)._stopDeskDrag === 'function') {
          (window as any)._stopDeskDrag();
        }

        const srcIdx = lastDragSrcIdxRef.current;
        let targetIdx = lastHoverTargetIdxRef.current;

        // Eger hover uzerinden hedef alinamadiysa koordinat hesabiyla yedekle
        if (targetIdx === -1 && totalItems >= 2) {
          const scroll = scrollRef.current;
          if (scroll) {
            const rect = scroll.getBoundingClientRect();
            const dropX = lastDragPosRef.current.x;
            const dropY = lastDragPosRef.current.y;
            if (dropX > 0 || dropY > 0) {
              const relativeY = dropY - rect.top + scroll.scrollTop - GAP;
              const relativeX = dropX - rect.left - offsetX;
              const row = Math.max(0, Math.floor(relativeY / ROW_H));
              const col = Math.max(0, Math.min(cols - 1, Math.floor((relativeX + CARD_W / 2) / (CARD_W + GAP))));
              targetIdx = Math.min(totalItems - 1, Math.max(0, row * cols + col));
            }
          }
        }

        lastDragSrcIdxRef.current = -1;
        lastHoverTargetIdxRef.current = -1;

        if (srcIdx !== -1 && targetIdx !== -1 && srcIdx !== targetIdx) {
          onReorderRef.current(srcIdx, targetIdx);
        }
        syncVisibleCards();
      },
    });

    return () => {
      inner.removeEventListener('click', handleInnerClick);
      if (sortableRef.current) {
        sortableRef.current.destroy();
        sortableRef.current = null;
      }
      if (typeof (window as any)._stopDeskDrag === 'function') {
        (window as any)._stopDeskDrag();
      }
      document.body.classList.remove('is-desktop-dragging');
    };
  }, [totalItems, cols, offsetX, syncVisibleCards]);

  // ── GÜVENLİK AĞI (sadece düzeltme): Sortable drop'u nadiren kaçarsa takılı
  // kalan kartın GÖRSEL artığını temizler. onReorder/SIRALAMA mantığına,
  // render kuyruğuna, worker'a, LRU'ya DOKUNMAZ. Normal bırakmada kirlilik
  // olmadığı için tamamen no-op'tur (hiçbir şey yapmaz).
  useEffect(() => {
    let timer: number | undefined;
    const cleanupStuck = () => {
      if (timer) window.clearTimeout(timer);
      // 120ms gecikme: Sortable kendi drop'unu aynı olayda SENKRON yapar;
      // gecikmeden sonra hâlâ kirlilik varsa gerçek takılma demektir.
      timer = window.setTimeout(() => {
        try {
          // Aktif sürükleme sürerken ASLA dokunma (yeni drag'ın kartı/klonu korunur).
          // Sürükleme bitmişse (body kilidi kalkmışsa) kalan artıkları temizle.
          if (lastDragSrcIdxRef.current >= 0 && document.body.classList.contains('is-desktop-dragging')) return;
          const stuck = document.querySelector('.desk-sort-chosen, .desk-sort-ghost, .desk-sort-fallback');
          const dragging = document.body.classList.contains('is-desktop-dragging');
          if (!stuck && !dragging) return; // normal bırakma → no-op
          // Artık klonu sil (Sortable kendi satırında parentNode kontrolü yapar → güvenli)
          document.querySelectorAll('.desk-sort-fallback').forEach((el) => {
            if (el.parentNode) el.parentNode.removeChild(el);
          });
          // Sadece görsel sınıfları temizle (sıra indeksine dokunulmaz)
          document.querySelectorAll('.desk-sort-chosen, .desk-sort-ghost').forEach((el) => {
            el.classList.remove('desk-sort-chosen', 'desk-sort-ghost');
          });
          document.body.classList.remove('is-desktop-dragging');
          if (typeof (window as any)._stopDeskDrag === 'function') {
            try { (window as any)._stopDeskDrag(); } catch { /* yoksay */ }
          }
          syncRef.current(); // kartlar yerine otursun
        } catch { /* yoksay */ }
      }, 120);
    };
    window.addEventListener('mouseup', cleanupStuck);
    return () => {
      window.removeEventListener('mouseup', cleanupStuck);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const zoomItem = zoomIdx !== null ? filePageMapping[zoomIdx] : undefined;
  const zoomFile = zoomItem ? files[zoomItem.fileIdx] : undefined;

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden">
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes deskSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes deskPillIn {
          0% { opacity: 0; transform: translateY(-4px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }

        /* ── pdfore Masaüstü Kart Tasarımı ── */
        .desk-card {
          position: absolute;
          width: ${CARD_W}px;
          height: ${CARD_H}px;
          background: linear-gradient(180deg, #fcfdfe 0%, #f1f5f9 100%);
          border-radius: 12px;
          border: 1px solid rgba(203, 213, 225, 0.75);
          box-sizing: border-box;
          cursor: grab;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03), 0 6px 16px rgba(15, 23, 42, 0.02);
          transition: border-color 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
          user-select: none !important;
          -webkit-user-select: none !important;
          -webkit-user-drag: none !important;
          touch-action: none !important;
          contain: layout style;
        }
        .desk-card:hover {
          border-color: #fca5a5 !important;
          box-shadow: 0 10px 24px -4px rgba(222, 48, 41, 0.1), 0 4px 10px rgba(15, 23, 42, 0.03) !important;
          z-index: 5;
        }
        .desk-card:hover .desk-overlay {
          display: inline-flex !important;
        }
        .desk-card:hover .desk-thumb {
          border-color: rgba(226, 232, 240, 0.9) !important;
          box-shadow: inset 0 1px 2px rgba(15, 23, 42, 0.02), 0 4px 12px rgba(15, 23, 42, 0.06) !important;
        }
        .desk-card:hover .desk-badge {
          color: #de3029 !important;
          border-color: rgba(254, 202, 202, 0.9) !important;
          background: #ffffff !important;
        }

        /* ── pdfore Sayfa Numarası Rozeti ── */
        .desk-badge {
          position: absolute;
          top: 8px;
          left: 8px;
          z-index: 10;
          font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 11px;
          font-weight: 700;
          color: #475569;
          background: rgba(255, 255, 255, 0.92);
          backdrop-filter: blur(6px);
          -webkit-backdrop-filter: blur(6px);
          padding: 2px 7px;
          border-radius: 6px;
          border: 1px solid rgba(203, 213, 225, 0.8);
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
          letter-spacing: -0.02em;
          transition: all 0.2s ease;
          pointer-events: none;
        }

        /* ── pdfore Belge/Paper Önizleme Kâğıdı ── */
        .desk-thumb {
          position: absolute;
          top: 26px;
          left: 50%;
          transform: translateX(-50%);
          width: ${THUMB_W}px;
          height: ${THUMB_H}px;
          background: #e2e8f0;
          border-radius: 6px;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 1px solid rgba(203, 213, 225, 0.6);
          box-shadow: inset 0 1px 3px rgba(15, 23, 42, 0.04), 0 2px 6px rgba(15, 23, 42, 0.03);
          transition: all 0.2s ease;
          pointer-events: none !important;
          user-select: none !important;
          -webkit-user-select: none !important;
          -webkit-user-drag: none !important;
          touch-action: none !important;
        }
        .desk-thumb img {
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
          border-radius: 2px;
        }

        /* ── pdfore Floating Action Island (Kapsül) ── */
        .desk-overlay {
          display: none;
          position: absolute;
          top: 6px;
          right: 6px;
          z-index: 20;
          align-items: center;
          gap: 2px;
          padding: 3px 5px;
          background: rgba(255, 255, 255, 0.96);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          border: 1px solid rgba(226, 232, 240, 0.95);
          border-radius: 9999px;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(15, 23, 42, 0.05);
          animation: deskPillIn 0.15s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .desk-btn {
          width: 24px;
          height: 24px;
          flex: 0 0 24px;
          box-sizing: border-box;
          padding: 0;
          background: transparent;
          border: 0;
          border-radius: 9999px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #64748b;
          transition: all 0.15s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .desk-btn:hover {
          transform: scale(1.1);
        }
        .desk-btn.zoom:hover {
          background: #f1f5f9;
          color: #0f172a;
        }
        .desk-btn.rot:hover {
          background: #eff6ff;
          color: #2563eb;
        }
        .desk-btn.del:hover {
          background: #fef2f2;
          color: #dc2626;
        }
        .desk-btn svg {
          display: block;
          pointer-events: none;
        }

        /* ── pdfore Dosya Adı ve Tooltip ── */
        .desk-info {
          position: absolute;
          bottom: 0;
          left: 0;
          width: 100%;
          height: 34px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0 8px;
          box-sizing: border-box;
          z-index: 10;
          pointer-events: none !important;
          user-select: none !important;
          -webkit-user-select: none !important;
        }
        .desk-filename {
          display: block;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          font-size: 11px;
          line-height: 15px;
          font-weight: 500;
          color: #64748b;
          padding: 4px 6px;
          margin: 0;
          border-radius: 4px;
          border: 1px solid transparent;
          box-sizing: border-box;
          text-align: center;
          max-width: 100%;
          cursor: default;
          transition: color 0.15s ease;
        }
        .desk-card:hover .desk-filename {
          color: #334155;
        }
        .desk-info:hover .desk-filename {
          background: #0f172a;
          color: #f8fafc;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 6px;
          position: absolute;
          bottom: 6px;
          left: 50%;
          transform: translateX(-50%);
          width: max-content;
          min-width: 140px;
          max-width: 220px;
          white-space: pre-wrap;
          overflow: visible;
          text-overflow: clip;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.25);
          font-size: 11px;
          line-height: 15px;
          padding: 6px 10px;
          z-index: 100;
          word-break: break-all;
        }

        /* ── pdfore Sürükle-Bırak Görsel Durumları ── */
        .desk-sort-ghost .desk-thumb,
        .desk-sort-ghost .desk-info,
        .desk-sort-ghost .desk-badge {
          opacity: 0.35 !important;
        }
        .desk-sort-chosen {
          border-color: #de3029 !important;
          border-style: dashed !important;
          border-width: 2px !important;
          background: rgba(254, 242, 242, 0.6) !important;
          box-shadow: 0 4px 16px rgba(222, 48, 41, 0.15) !important;
          z-index: 9999 !important;
        }
        .desk-sort-chosen .desk-overlay,
        .desk-sort-chosen:hover .desk-overlay {
          display: none !important;
        }
        .desk-swap-target {
          border-color: #de3029 !important;
          border-style: dashed !important;
          border-width: 2px !important;
          background: rgba(254, 242, 242, 0.5) !important;
          box-shadow: 0 4px 16px rgba(222, 48, 41, 0.15) !important;
          transition: border-color 0.15s ease, background 0.15s ease !important;
        }
        .desk-sort-fallback {
          border: 2px solid #de3029 !important;
          border-radius: 12px !important;
          background: #ffffff !important;
          box-shadow: 0 16px 36px rgba(15, 23, 42, 0.25), 0 4px 12px rgba(222, 48, 41, 0.2) !important;
          z-index: 999999 !important;
          pointer-events: none !important;
          opacity: 0.96 !important;
          transition: none !important;
          animation: none !important;
          will-change: top, left;
        }
        .desk-sort-drag {
          opacity: 1 !important;
        }
        body.is-desktop-dragging {
          user-select: none !important;
          -webkit-user-select: none !important;
          cursor: grabbing !important;
        }
      `}} />

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="w-full h-full overflow-y-auto overflow-x-hidden select-none outline-none pr-1"
        style={{
          WebkitOverflowScrolling: 'touch',
          scrollBehavior: 'auto',
        }}
      >
        <div
          ref={innerRef}
          className="relative w-full"
          style={{
            height: `${virtualHeight}px`,
            minHeight: '100%',
          }}
        />
      </div>

      {/* pdfore tam ekran zoom modalı — bağımsız akış (thumb pipeline'ına dokunmaz) */}
      {zoomItem && zoomFile ? (
        <ZoomPreviewModal
          file={zoomFile}
          pageIdx={zoomItem.pageIdx}
          rotation={rotations[zoomIdx as number] || 0}
          fileName={zoomFile.name}
          onClose={() => setZoomIdx(null)}
        />
      ) : null}
    </div>
  );
});

DesktopVirtualGrid.displayName = 'DesktopVirtualGrid';

export { DesktopVirtualGrid };
export default DesktopVirtualGrid;
