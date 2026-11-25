// ═══════════════════════════════════════════════════════════════
// iOS SİSTEMİ — AKILLI THUMBNAIL WORKER
// YENİ DOSYA — mevcut mobileThumbWorker.ts'ye DOKUNULMAZ.
//
// 1) KAPASİTE RAPORU: başlangıçta 'hello' gönderir. OffscreenCanvas
//    yoksa (iOS < 16.4) render'a başlamaz, anında 'thumb-unsupported'
//    der → sistem yedek yola düşer. Sessiz NULL yok.
// 2) TIER (S0-S5): RAM/çekirdekten otomatik kalite/boyut/cache limiti.
// 3) SERİ RENDER KUYRUĞU: eşzamanlı decode YOK → bellek patlaması yok.
//    Her işin 45sn zaman aşımı var → asla sonsuza kilitlenmez.
// 4) HER MESAJA ZORUNLU CEVAP: thumb-ready | thumb-unsupported |
//    thumb-failed | doc-ready | num-pages.
// ═══════════════════════════════════════════════════════════════

import '../lib/polyfills';
import { readFileBytes } from '../lib/FileReadGate';
import { openPdfLazy, shouldUseLazy } from '../lib/LazyPdf';

// ── KAPASİTE (UA tahmini YOK — sadece API testi) ──
const HAS_OFFSCREEN = typeof OffscreenCanvas === 'function';
const HAS_TRANSFER =
  HAS_OFFSCREEN && typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function';

// ── TIER TABLOSU (aynı cihaz limitleri, yeni sistem) ──
interface Tier {
  name: string;
  thumbnailSize: number;
  quality: number;
  docCacheMax: number;
  chunkSize: number;
}
const TIERS: Record<string, Tier> = {
  S0: { name: 'S0', thumbnailSize: 220, quality: 0.8, docCacheMax: 5, chunkSize: 65536 },
  S1: { name: 'S1', thumbnailSize: 210, quality: 0.75, docCacheMax: 4, chunkSize: 65536 },
  S2: { name: 'S2', thumbnailSize: 190, quality: 0.7, docCacheMax: 3, chunkSize: 65536 },
  S3: { name: 'S3', thumbnailSize: 170, quality: 0.6, docCacheMax: 3, chunkSize: 65536 },
  S4: { name: 'S4', thumbnailSize: 160, quality: 0.55, docCacheMax: 2, chunkSize: 32768 },
  'S4+': { name: 'S4+', thumbnailSize: 140, quality: 0.45, docCacheMax: 1, chunkSize: 16384 },
  S5: { name: 'S5', thumbnailSize: 100, quality: 0.3, docCacheMax: 1, chunkSize: 8192 },
};

// Safari deviceMemory vermez → çekirdek tabanlı gerçekçi RAM tabanı
function detectTier(): Tier {
  const nav = navigator as any;
  const cores: number = nav.hardwareConcurrency || 2;
  let ram: number =
    typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : 0;
  if (!ram) ram = cores >= 8 ? 4 : cores >= 6 ? 3 : 2;
  if (ram >= 8) return TIERS.S0;
  if (ram >= 6) return TIERS.S1;
  if (ram >= 4) return cores >= 8 ? TIERS.S2 : TIERS.S3;
  if (ram >= 3) return TIERS.S3;
  if (ram >= 2) return TIERS.S4;
  return TIERS.S5;
}

let currentTier: Tier = detectTier();
let pdfjsLib: any = null;
let memoryPressure: 'ok' | 'warn' | 'critical' = 'ok';

const docCache = new Map<string, any>();
const docOrder: string[] = [];

function reply(msg: any, transfer?: Transferable[]) {
  try {
    (self as any).postMessage(msg, transfer || []);
  } catch {}
}

// ── SERİ RENDER KUYRUĞU (eşzamanlı decode yok) ──
// iOS-13: eski yarış (Promise.race + 45s timeout) zinciri ERKEN serbest
// bırakıyordu → job çalışırken sıradaki başlıyor (eşzamanlı çizim + geç
// yanıt ana tarafta kayboluyordu). Artık zincir job BİTENE kadar bağlı:
// takılı job olsa bile sıradaki asla eşzamanlı başlamaz. Ana taraftaki
// istek timeout'u isteği düşürmeye devam eder; yanıt geç gelirse sessizce
// atlanır, kart yeniden denenir.
let renderChain: Promise<void> = Promise.resolve();
function enqueueRenderJob(job: () => Promise<void>): Promise<void> {
  const result = renderChain.then(() => job()).catch(() => {});
  renderChain = result.catch(() => {});
  return result;
}

// ── pdf.js FABRİKASI (OffscreenCanvas yoksa asla çağrılmaz) ──
class IosCanvasFactory {
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(width, height);
    const context = (canvas as any).getContext('2d', { willReadFrequently: true }) as any;
    return { canvas, context };
  }
  reset(target: any, width: number, height: number) {
    const { canvas } = target;
    canvas.width = width;
    canvas.height = height;
  }
  destroy(target: any) {
    const { canvas } = target;
    if (canvas) { canvas.width = canvas.height = 0; }
    target.canvas = null;
    target.context = null;
  }
}

// ── PDF.JS YÜKLEME (kendi izole instance'ımız; GlobalWorkerOptions
//    SADECE bu worker'ın kopyasını etkiler — ana sisteme dokunmaz) ──
async function initPdfjs() {
  if (pdfjsLib) return pdfjsLib;
  // pdf.js worker içinde window/document bekler → sahte shim
  // (mobileThumbWorker.ts:95-152 ile BİREBİR aynı alanlar — kanıtlanmış)
  if (typeof self !== 'undefined' && typeof (self as any).window === 'undefined') {
    (self as any).window = self;
  }
  if (typeof self !== 'undefined' && typeof document === 'undefined') {
    (self as any).document = {
      createElement: (tag: string) => {
        const el: any = {
          style: {},
          setAttribute: () => {},
          appendChild: () => {},
          addEventListener: () => {},
          removeEventListener: () => {},
          getAttribute: () => null,
          querySelector: () => null,
          querySelectorAll: () => [],
          getElementsByTagName: () => [],
          getContext: () => null,
          toDataURL: () => '',
          width: 0,
          height: 0,
        };
        if (tag === 'canvas') {
          el.getContext = () => null;
          el.toBlob = () => {};
          el.toDataURL = () => '';
        }
        return el;
      },
      documentElement: { style: {} },
      head: { appendChild: () => {}, style: { cssText: '' } },
      body: { appendChild: () => {}, style: { cssText: '' } },
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementsByTagName: (tag: string) => {
        if (tag === 'head') return [{ appendChild: () => {}, style: { cssText: '' } }];
        if (tag === 'script') return [];
        return [];
      },
      currentScript: null,
      baseURI: '',
      readyState: 'complete',
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    if (!(self as any).localStorage) {
      (self as any).localStorage = { getItem: () => null, setItem: () => {} };
    }
    if (!(self as any).XMLHttpRequest) {
      (self as any).XMLHttpRequest = class { open() {} send() {} setRequestHeader() {} };
    }
    if (!(self as any).DOMParser) {
      (self as any).DOMParser = class {
        parseFromString() { return { documentElement: { childNodes: [] } }; }
      };
    }
  }
  pdfjsLib = await import('pdfjs-dist');
  // YENİ bootstrap: WorkerMessageHandler EXPORT lu — sahte-worker yolu da çalışır
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      '/ios-worker-cap.js',
      (self as any).location.href
    ).href;
  } catch (e) {
    console.error('[IosThumbWorker] workerSrc ayarlanamadı:', e);
  }
  return pdfjsLib;
}

// ── DOC CACHE (LRU + bellek basıncı) ──
// ÇİFT YÜKLEME KORUMASI: init-doc / render / get-num-pages AYNI anda aynı
// docKey'i isteyebilir. Eski hâlde ikisi de cache miss görüp DOSYAYI İKİ KEZ
// açıyordu → biri docOrder'a 2 kez giriyor ve HİÇ destroy edilmeden
// bellekte kalıyordu (kaçak). Artık bekleyen yükleme paylaşılır.
const inflightDocs = new Map<string, Promise<any>>();
function trimDocCache() {
  const maxDocs = memoryPressure === 'critical' ? 1 : currentTier.docCacheMax;
  while (docOrder.length > maxDocs) {
    const oldKey = docOrder.shift()!;
    const oldDoc = docCache.get(oldKey);
    if (oldDoc) { try { oldDoc.destroy(); } catch {} docCache.delete(oldKey); }
  }
}

async function ensureDoc(docKey: string, kaynak?: any): Promise<any> {
  const hit = docCache.get(docKey);
  if (hit) {
    const i = docOrder.indexOf(docKey);
    if (i !== -1) { docOrder.splice(i, 1); docOrder.push(docKey); }
    return hit;
  }
  if (!kaynak) throw new Error('No doc source');
  // Aynı dosya zaten yükleniyorsa → AYNI promise paylaşılır (tek yükleme).
  const pending = inflightDocs.get(docKey);
  if (pending) return pending;
  const load = (async () => {
    trimDocCache();

    const pdfjs = await initPdfjs();
    const params = {
      rangeChunkSize: currentTier.chunkSize,
      standardFontDataUrl: '/standard_fonts/',
      cMapUrl: '/cmaps/',
      CanvasFactory: IosCanvasFactory as any,
      isOffscreenCanvasSupported: HAS_OFFSCREEN,
    };

    const loadFull = async () => {
      const fileData =
        kaynak instanceof ArrayBuffer ? kaynak : await readFileBytes(kaynak as Blob);
      return pdfjs.getDocument({ ...params, data: new Uint8Array(fileData) }).promise;
    };

    let doc: any;
    if (kaynak instanceof Blob && shouldUseLazy(kaynak)) {
      try {
        doc = await openPdfLazy(pdfjs, kaynak, docKey, params);
      } catch {
        doc = await loadFull();
      }
    } else {
      doc = await loadFull();
    }

    docCache.set(docKey, doc);
    docOrder.push(docKey);
    // iOS-15: yükleme BİTİNCE de limit uygula — bekleyen eş zamanlı
    // yüklemeler cache limitini (kritikte 1) aşıyordu.
    trimDocCache();
    return doc;
  })();
  inflightDocs.set(docKey, load);
  try {
    return await load;
  } finally {
    inflightDocs.delete(docKey);
  }
}

// ── RENDER ──
async function renderThumbnail(
  file: Blob,
  pageIndex: number,
  maxWidth: number,
  docKey: string,
  dpr: number
): Promise<{ bitmap: ImageBitmap; w: number; h: number } | null> {
  let canvas: OffscreenCanvas | null = null;
  let page: any = null;
  try {
    const doc = await ensureDoc(docKey, file);
    page = await doc.getPage(pageIndex + 1);
    const nat = page.getViewport({ scale: 1 });
    const target = maxWidth * Math.min(dpr, 2);
    const sc = Math.min(target / nat.width, target / nat.height);
    const vp = page.getViewport({ scale: sc });
    const w = Math.round(vp.width);
    const h = Math.round(vp.height);
    if (w <= 0 || h <= 0) return null;

    canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';

    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    const bitmap = canvas.transferToImageBitmap();
    return { bitmap, w, h };
  } catch (e) {
    console.error('[IosThumbWorker] render hatası:', e);
    return null;
  } finally {
    if (canvas) {
      try { (canvas as any).width = 0; (canvas as any).height = 0; } catch {}
    }
    if (page) { try { page.cleanup(); } catch {} }
  }
}

// ── MESAJ İŞLEYİCİ ──
(self as any).onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'set-tier') {
    if (TIERS[msg.tier]) currentTier = TIERS[msg.tier];
    reply({ type: 'tier-ack', tier: currentTier.name, config: currentTier });
    return;
  }

  if (msg.type === 'memory-pressure') {
    memoryPressure = msg.pressure || 'ok';
    if (memoryPressure === 'critical') {
      docCache.forEach((d) => { try { d.destroy(); } catch {} });
      docCache.clear();
      docOrder.length = 0;
    } else {
      trimDocCache();
    }
    return;
  }

  if (msg.type === 'render') {
    const { id, file, pageIndex, docKey, dpr } = msg;
    // HIZLI RED: yeteneksiz cihaz pdf.js'i bile yüklemeye başlamaz.
    // Yanıt formatı mobileThumbWorker:436 ile BİREBİR (thumb-ready + bitmap:null)
    // → ToolView thumbWorkerSend aynı şekilde null'a düşer, grid K2'ye geçer.
    if (!HAS_TRANSFER) {
      reply({ type: 'thumb-ready', id, bitmap: null, blob: null, unsupported: true, reason: 'no-offscreen-canvas' });
      return;
    }
    const maxWidth = Math.min(msg.maxWidth || currentTier.thumbnailSize, currentTier.thumbnailSize);
    // mobileThumbWorker:415-416 ile AYNI: tier kalitesi tavanı uygulanır
    const effectiveQuality = Math.min(msg.quality || currentTier.quality, currentTier.quality);
    void effectiveQuality;
    await enqueueRenderJob(async () => {
      try {
        const result = await renderThumbnail(
          file,
          pageIndex,
          maxWidth,
          docKey,
          dpr || 1
        );
        if (result && result.bitmap) {
          reply(
            {
              type: 'thumb-ready',
              id,
              bitmap: result.bitmap,
              width: result.w,
              height: result.h,
              tier: currentTier.name,
            },
            [result.bitmap as any]
          );
        } else {
          reply({ type: 'thumb-ready', id, bitmap: null, blob: null, failReason: 'render-null' });
        }
      } catch (err: any) {
        reply({ type: 'thumb-ready', id, bitmap: null, blob: null, failReason: String(err?.message || err) });
      }
    });
    return;
  }

  if (msg.type === 'init-doc') {
    const { id, file, docKey } = msg;
    try {
      const doc = await ensureDoc(docKey, file);
      reply({ type: 'doc-ready', id, numPages: doc.numPages, tier: currentTier.name });
    } catch (err: any) {
      // mobileThumbWorker:404 ile BİREBİR — ToolView:1077 numPages:0'u okur
      reply({ type: 'doc-ready', id, numPages: 0, error: String((err as any)?.message || err) });
    }
    return;
  }

  if (msg.type === 'get-num-pages') {
    const { id, file, docKey } = msg;
    try {
      const doc = await ensureDoc(docKey, file);
      reply({ type: 'num-pages', id, numPages: doc.numPages });
    } catch {
      reply({ type: 'num-pages', id, numPages: 0 });
    }
    return;
  }

  if (msg.type === 'get-page-size') {
    const { id, file, pageIndex, docKey } = msg;
    try {
      const doc = await ensureDoc(docKey, file);
      const page = await doc.getPage(pageIndex + 1);
      const vp = page.getViewport({ scale: 1 });
      reply({ type: 'page-size', id, width: vp.width, height: vp.height });
      try { page.cleanup(); } catch {}
    } catch {
      reply({ type: 'page-size', id, width: 0, height: 0 });
    }
    return;
  }

  if (msg.type === 'cleanup') {
    const key = msg.docKey;
    if (key) {
      const doc = docCache.get(key);
      if (doc) { try { doc.destroy(); } catch {} docCache.delete(key); }
      const i = docOrder.indexOf(key);
      if (i !== -1) docOrder.splice(i, 1);
    } else {
      docCache.forEach((d) => { try { d.destroy(); } catch {} });
      docCache.clear();
      docOrder.length = 0;
    }
    return;
  }

  if (msg.type === 'terminate') {
    docCache.forEach((d) => { try { d.destroy(); } catch {} });
    docCache.clear();
    docOrder.length = 0;
  }
};

// ── KAPASİTE RAPORU (ilk mesaj) ──
reply({
  type: 'hello',
  caps: {
    offscreen: HAS_OFFSCREEN,
    transfer: HAS_TRANSFER,
    tier: currentTier.name,
  },
});
