// ═══════════════════════════════════════════════════════════════════════════
// MOBILE/TABLET ÖZEL THUMBNAIL WORKER
// ═══════════════════════════════════════════════════════════════════════════
// Bu worker sadece mobil ve tablet cihazlar için kullanılır.
// PC'deki thumbRenderWorker.ts'e DOKUNULMAZ.
//
// Akıllı Özellikler:
// - Cihaz tier'ına göre otomatik kalite ayarlama
// - Bellek basıncında otomatik küçülme
// - LRU doc cache (bellek sınırlı cihazlar için)
// - OffscreenCanvas ile ana thread'i bloklamama
// ═══════════════════════════════════════════════════════════════════════════

// ─── TIER AYARLARI (SDM ile aynı) ────────────────────────────────────────
interface TierConfig {
  thumbnailSize: number;
  quality: number;
  docCacheMax: number;
  chunkSize: number;
}

import '../lib/polyfills';
import { readFileBytes } from '../lib/FileReadGate';
import { openPdfLazy, shouldUseLazy } from '../lib/LazyPdf';
import { installOffscreenCap } from '../lib/OffscreenCap';

// DEV GÖRSEL KAPAĞI (PC ile AYNI): decode'da dev tuval 2048px'te sınır —
// telefonda/tablette "ImageBitmap construction failed" + bellek çökmesi kapanır.
installOffscreenCap();

// ═══════════════════════════════════════════════════════════════════════════
// PDFIUM MOTORU (MADDE 3) — Google Chrome'un C++ PDF motoru, WASM'e çevrilmiş
// ═══════════════════════════════════════════════════════════════════════════
// • ≤24MB dosyalarda pdf.js YERİNE PDFium: sayfa render 0.2-5ms (pdf.js
//   100-500ms) → resimler anında gelir.
// • >24MB dosyalar LazyPdf (range) ile pdf.js'te KALIR — 1GB telefonda
//   bellek taşmasın (PDFium tam okuma ister).
// • PDFium açılmazsa her zaman pdf.js'e düşülür (fallback) — bozulma yok.
// WASM dosyası public/pdfium.wasm altında (paket exports engeli aşıldı —
// doğrudan import çözülemiyordu, build'i kırıyordu).
const pdfiumWasmUrl = '/pdfium.wasm';

let pdfiumMod: any = null;
let pdfiumInitPromise: Promise<any> | null = null;

async function getPdfium(): Promise<any | null> {
  if (pdfiumMod) return pdfiumMod;
  if (!pdfiumInitPromise) {
    pdfiumInitPromise = (async () => {
      try {
        const res = await fetch(pdfiumWasmUrl);
        const wasmBinary = await res.arrayBuffer();
        const mod = await (await import('@embedpdf/pdfium')).init({ wasmBinary });
        mod.PDFiumExt_Init(); // zorunlu — aksi halde tüm PDFium çağrıları çöker
        pdfiumMod = mod;
        console.log('[MobileThumbWorker] ✅ PDFium MOTORU hazır (Chrome motoru)');
        return mod;
      } catch (e) {
        console.warn('[MobileThumbWorker] PDFium açılamadı → pdf.js devrede:', e);
        return null;
      }
    })();
  }
  return pdfiumInitPromise;
}

// ── PDFIUM ↔ PDF.JS UYUMLU SARMALAYICILAR ──
// pdf.js API'si (numPages/getPage/getViewport/render().promise/cleanup/destroy)
// ile PDFium'u konuşturur → grid, kuyruk ve protokol HİÇ DEĞİŞMEZ.
class PdfiumSayfa {
  pagePtr: any = 0;
  constructor(private pmod: any, private docPtr: any, idx0: number) {
    try { this.pagePtr = pmod.FPDF_LoadPage(docPtr, idx0); } catch { this.pagePtr = 0; }
  }
  getViewport({ scale }: { scale: number }) {
    const w = this.pmod.FPDF_GetPageWidthF(this.pagePtr) * scale;
    const h = this.pmod.FPDF_GetPageHeightF(this.pagePtr) * scale;
    return { width: w, height: h };
  }
  render(opts: { canvasContext: any; viewport: { width: number; height: number } }) {
    const mod = this.pmod;
    const w = Math.max(1, Math.round(opts.viewport.width));
    const h = Math.max(1, Math.round(opts.viewport.height));
    let bmp: any = 0;
    try {
      bmp = mod.FPDFBitmap_Create(w, h, 0);
      if (!bmp) return { promise: Promise.reject(new Error('FPDFBitmap_Create başarısız')) };
      mod.FPDFBitmap_FillRect(bmp, 0, 0, w, h, 0xFFFFFFFF); // beyaz zemin
      // 16 = FPDF_REVERSE_BYTE_ORDER → buffer doğrudan RGBA (ImageData uyumlu)
      mod.FPDF_RenderPageBitmap(bmp, this.pagePtr, 0, 0, w, h, 0, 16);
      const bufPtr = mod.FPDFBitmap_GetBuffer(bmp);
      const size = w * h * 4;
      // KOPYA zorunlu (dokümantasyon): view doğrudan kullanılırsa WASM
      // belleği serbest bırakılırken bozulur → .slice() ile kopyala.
      const buf = new Uint8Array(mod.pdfium.HEAPU8.buffer, mod.pdfium.HEAPU8.byteOffset + bufPtr, size).slice();
      opts.canvasContext.putImageData(new ImageData(new Uint8ClampedArray(buf.buffer), w, h), 0, 0);
      return { promise: Promise.resolve() };
    } catch (e) {
      return { promise: Promise.reject(e) };
    } finally {
      if (bmp) { try { mod.FPDFBitmap_Destroy(bmp); } catch {} }
    }
  }
  cleanup() {
    if (this.pagePtr) { try { this.pmod.FPDF_ClosePage(this.pagePtr); } catch {} this.pagePtr = 0; }
  }
}

class PdfiumDoc {
  motor = 'pdfium';
  numPages: number;
  constructor(private pmod: any, private docPtr: any, private filePtr: any, private len: number) {
    this.numPages = pmod.FPDF_GetPageCount(docPtr) || 0;
  }
  static ac(pmod: any, bytes: Uint8Array): PdfiumDoc {
    const filePtr = pmod.pdfium.wasmExports.malloc(bytes.length);
    pmod.pdfium.HEAPU8.set(bytes, filePtr);
    const docPtr = pmod.FPDF_LoadMemDocument(filePtr, bytes.length, 0);
    if (!docPtr) {
      const err = pmod.FPDF_GetLastError();
      pmod.pdfium.wasmExports.free(filePtr);
      const e: any = new Error('PDFium açılamadı (hata ' + err + ')');
      if (err === 4) { e.name = 'PasswordException'; e.code = 1; } // şifreli → AYNI hata katmanı
      throw e;
    }
    return new PdfiumDoc(pmod, docPtr, filePtr, bytes.length);
  }
  getPage(p1baz: number) { return new PdfiumSayfa(this.pmod, this.docPtr, p1baz - 1); }
  destroy() {
    try { this.pmod.FPDF_CloseDocument(this.docPtr); } catch {}
    try { this.pmod.pdfium.wasmExports.free(this.filePtr); } catch {}
  }
}

const TIER_CONFIGS: Record<string, TierConfig> = {
  S0: { thumbnailSize: 220, quality: 0.8, docCacheMax: 5, chunkSize: 65536 },
  S1: { thumbnailSize: 210, quality: 0.75, docCacheMax: 4, chunkSize: 65536 },
  S2: { thumbnailSize: 190, quality: 0.7, docCacheMax: 3, chunkSize: 65536 },
  S3: { thumbnailSize: 170, quality: 0.6, docCacheMax: 3, chunkSize: 65536 },
  S4: { thumbnailSize: 160, quality: 0.55, docCacheMax: 3, chunkSize: 32768 },
  'S4+': { thumbnailSize: 140, quality: 0.45, docCacheMax: 3, chunkSize: 16384 },
  S5: { thumbnailSize: 100, quality: 0.3, docCacheMax: 2, chunkSize: 8192 },
};

// ─── DURUM ────────────────────────────────────────────────────────────────
let currentTier: string = 'S4'; // Varsayılan: orta düşük
let pdfjsLib: any = null;
const docCache = new Map<string, any>();
const docMetaCache = new Map<string, number>();
const docBytes = new Map<string, number>();
let docCacheBytes = 0;
const inFlightByDoc = new Map<string, number>();
function markDocBusy(docKey: string) {
  inFlightByDoc.set(docKey, (inFlightByDoc.get(docKey) || 0) + 1);
}
function markDocIdle(docKey: string) {
  const c = (inFlightByDoc.get(docKey) || 1) - 1;
  if (c <= 0) inFlightByDoc.delete(docKey);
  else inFlightByDoc.set(docKey, c);
}
function getDocByteBudget(): number {
  if (currentTier === 'S5' || currentTier === 'S4+') return 24 * 1024 * 1024;
  if (currentTier === 'S4') return 48 * 1024 * 1024;
  return 96 * 1024 * 1024;
}

// ─── WORKER-İÇİ SERİ RENDER KUYRUĞU (birebir iosThumbWorker.ts ile aynı) ────
// pdf.js görseli TAM çözünürlükte decode eder (tarama sayfası = yüzlerce MB);
// worker içi eşzamanlı render anlık bellek patlaması → telefonda/tablette de
// "ImageBitmap construction failed" + sekme ölümü üretiyordu. Tek worker'da
// tek sayfa; diğer istekler sıraya girer.
// ANDROID-1: eski yarış (Promise.race + 90s timeout) zinciri ERKEN serbest
// bırakıyordu → job çalışırken sıradaki başlıyor (eşzamanlı çizim + geç yanıt
// ana tarafta kayboluyordu). Artık zincir job BİTENE kadar bağlı: takılı job
// olsa bile sıradaki asla eşzamanlı başlamaz.
let renderChain: Promise<void> = Promise.resolve();
const enqueueRenderJob = (job: () => Promise<void>): Promise<void> => {
  const result = renderChain.then(() => job()).catch(() => {});
  renderChain = result.catch(() => {});
  return result;
};
const docOrder: string[] = [];
// ANDROID-2: bekleyen dosya açma paylaşımı (iosThumbWorker.ts:184 ile aynı)
const inflightDocs = new Map<string, Promise<any>>();
let memoryPressure: 'ok' | 'warn' | 'critical' = 'ok';

// ─── PDF.JS İÇİN GERÇEK OffscreenCanvas FABRİKASI (thumbRenderWorker ile AYNI)───
// pdf.js 5.x getDocument varsayılanı DOMCanvasFactory'dır: worker'da sahte
// document shim'i üzerinden sahte canvas üretir → getContext null → resimli
// sayfalarda "Cannot read properties of null (reading 'drawImage')" + sonsuz
// retry churn. Fabrikayı BİZ veriyoruz: her iç canvas gerçek OffscreenCanvas.
class WorkerCanvasFactory {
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

// ─── PDF.JS YÜKLEME ───────────────────────────────────────────────────────
async function initPdfjs() {
  if (!pdfjsLib) {
    if (typeof self !== 'undefined' && typeof window === 'undefined') {
      (self as any).window = self;
    }
    if (typeof self !== 'undefined' && typeof document === 'undefined') {
      // SAHTE document — PC thumbRenderWorker.ts (satır 118-160) ile AYNI alanlar.
      // pdfjs-dist dep dosyası /@vite/client import ettiği için (dev-only) Vite'ın
      // cspNonce satırı `document.querySelector` ÇAĞIRIR; alan yoksa TypeError →
      // tüm render'lar null → telefonda thumbnail hiç gelmezdi. Telefon sistemine
      // (tier/kalite/kuyruk) buradan DOKUNULMAZ; sadece sahte evrak tamamlanır.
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
    // PDF.JS İÇİN WORKER SRC ZORUNLU: Aksi halde getDocument "No GlobalWorkerOptions.workerSrc
    // specified" hatası fırlatır ve init-doc sessizce numPages:0 dönerdi.
    // URL.createObjectURL YASAK: workerSrc doğrudan mutlak yol.
    // pdf-worker-cap.js = 2048px dev-görsel kapağını kuran bootstrap.
    try {
      (pdfjsLib as any).GlobalWorkerOptions.workerSrc = new URL('/pdf-worker-cap.js', self.location.href).href;
    } catch (e) {
      console.error('[MobileThumbWorker] workerSrc ayarlanamadı:', e);
    }
  }
  return pdfjsLib;
}

// ─── BELLEK BASKINSI KONTROLÜ ─────────────────────────────────────────────
function checkMemoryPressure(): 'ok' | 'warn' | 'critical' {
  const perf = (performance as any);
  if (!perf.memory) return 'ok';
  const used = perf.memory.usedJSHeapSize;
  const limit = perf.memory.jsHeapSizeLimit;
  if (!used || !limit) return 'ok';
  const ratio = used / limit;
  if (ratio > 0.85) return 'critical';
  if (ratio > 0.65) return 'warn';
  return 'ok';
}

// ─── TIER AYARLA (DIŞARDAN GELEN BİLGİ) ──────────────────────────────────
function setTier(tier: string) {
  if (TIER_CONFIGS[tier]) {
    currentTier = tier;
    // Bellek basıncı varsa tier'ı düşür
    const pressure = checkMemoryPressure();
    if (pressure === 'critical' && tier !== 'S5') {
      const tiers = ['S0', 'S1', 'S2', 'S3', 'S4', 'S4+', 'S5'];
      const idx = tiers.indexOf(tier);
      if (idx < tiers.length - 1) {
        currentTier = tiers[idx + 1];
      }
    }
    memoryPressure = pressure;
    // Cache limitini ayarla
    trimDocCache();
  }
}

function getConfig(): TierConfig {
  return TIER_CONFIGS[currentTier] || TIER_CONFIGS.S4;
}

// ─── DOC CACHE YÖNETİMİ (LRU + BAYT BÜTÇESİ + BELLEK BASINCI) ───────────
function trimDocCache() {
  const config = getConfig();
  const maxDocs = memoryPressure === 'critical' ? 1 : config.docCacheMax;
  const byteBudget = memoryPressure === 'critical' ? 8 * 1024 * 1024 : getDocByteBudget();

  while (docOrder.length > maxDocs || (docCacheBytes > byteBudget && docOrder.length > 1)) {
    let evictIdx = -1;
    for (let i = 0; i < docOrder.length; i++) {
      if (!inFlightByDoc.has(docOrder[i])) { evictIdx = i; break; }
    }
    if (evictIdx === -1) break;
    const oldKey = docOrder.splice(evictIdx, 1)[0];
    const oldDoc = docCache.get(oldKey);
    if (oldDoc) {
      try { oldDoc.destroy(); } catch {}
      docCache.delete(oldKey);
    }
    docCacheBytes = Math.max(0, docCacheBytes - (docBytes.get(oldKey) || 0));
    docBytes.delete(oldKey);
    docMetaCache.delete(oldKey);
  }
}

async function ensureDoc(docKey: string, kaynak?: any): Promise<any> {
  let doc = docCache.get(docKey);
  if (doc) {
    // LRU: en sona taşı
    const idx = docOrder.indexOf(docKey);
    if (idx !== -1) {
      docOrder.splice(idx, 1);
      docOrder.push(docKey);
    }
    return doc;
  }

  if (!kaynak) throw new Error('No doc cached and no file source provided');

  // ANDROID-2: ÇİFT AÇMA KORUMASI — init-doc / render / get-num-pages AYNI
  // anda aynı docKey'i isteyebilir. İkisi de cache miss görüp DOSYAYI İKİ KEZ
  // açıyordu → hem RAM hem zaman kaybı. Artık bekleyen yükleme paylaşılır.
  const pending = inflightDocs.get(docKey);
  if (pending) return pending;

  const load = (async () => {
  // Bellek basıncı varsa mevcut doc'ları temizle
  if (memoryPressure !== 'ok') {
    trimDocCache();
  }

  // Kaynak ArrayBuffer (eski yol) veya File/Blob (yeni yol) olabilir.
  // 24MB üstü: TAM okuma YERİNE range/stream (LazyPdf) — 1GB PDF mobilde bile
  // RAM'e dolmaz, sadece görünen sayfa okunur. Küçük dosya: hızlı tam okuma.
  // BOZUK PDF KALKANI: range başarısız olursa sessizce TAM okuma moduna düş.
  // P1: pdf.js BİLEŞENİ sadece pdfium açamazsa yüklenir (pdfium yolunda
  // gereksiz ~1MB'lık import + derleme beklemesi kalkar → ilk resim hızlanır).
  const config = getConfig();

  // ── PDFIUM ÖNCE (MADDE 3) ──
  // ≤24MB dosya (LazyPdf dışı): dünyanın en hızlı motoru PDFium denenir;
  // başarısızsa (bozuk/desteklenmeyen) pdf.js fallback AYNI yerde çalışır.
  // >24MB dosyalar LazyPdf (range) ile kalır — PDFium tam okuma isterdi,
  // 1GB telefonda bellek patlamasın diye o yola girilmez.
  if (!(kaynak instanceof Blob && shouldUseLazy(kaynak))) {
    const pdfium = await getPdfium();
    if (pdfium) {
      try {
        const bytes = kaynak instanceof ArrayBuffer
          ? new Uint8Array(kaynak)
          : new Uint8Array(await readFileBytes(kaynak as Blob));
        doc = PdfiumDoc.ac(pdfium, bytes);
      } catch (pe: any) {
        if (pe?.name === 'PasswordException') throw pe; // şifreli → hata katmanı korunur
        console.warn('[MobileThumbWorker] PDFium açamadı → pdf.js fallback:', pe);
        doc = null;
      }
    }
  }

  const loadFull = async (): Promise<any> => {
    const pdfjs = await initPdfjs();
    let fileData: ArrayBuffer;
    if (kaynak instanceof ArrayBuffer) {
      fileData = kaynak;
    } else if (typeof kaynak.arrayBuffer === 'function') {
      fileData = await readFileBytes(kaynak);
    } else {
      throw new Error('Unsupported file source');
    }
    const data = new Uint8Array(fileData);
    return pdfjs.getDocument({
      data,
      useSystemFonts: true,
      disableFontFace: true,
      rangeChunkSize: config.chunkSize,
      disableAutoFetch: true,
      standardFontDataUrl: '/standard_fonts/',
      cMapUrl: '/cmaps/',
      // RESİMLİ SAYFA DÜZELTMESİ: pdf.js 5.x getDocument varsayılanı
      // DOMCanvasFactory'dır; worker'da sahte document shim'i üzerinden sahte
      // canvas üretir → getContext null → resim XObject'lerinde
      // "Cannot read properties of null (reading 'drawImage')" + sonsuz retry.
      // Kendi OffscreenCanvas fabrika SINIFIMIZI veriyoruz (örnek DEĞİL —
      // pdf.js `new CanvasFactory({ownerDocument})` ile kendisi örnekler).
      CanvasFactory: WorkerCanvasFactory as any,
      isOffscreenCanvasSupported: true,
    }).promise;
  };

  if (!doc) {
    // PDFium açmadıysa (bozuk/desteklenmeyen) veya >24MB LazyPdf dosyası ise
    // pdf.js devrede — mevcut akış AYNEN korunur.
    const pdfjs = await initPdfjs();
    if (kaynak instanceof Blob && shouldUseLazy(kaynak)) {
      try {
        doc = await openPdfLazy(pdfjs, kaynak, docKey, {
          rangeChunkSize: config.chunkSize,
          standardFontDataUrl: '/standard_fonts/',
          cMapUrl: '/cmaps/',
          CanvasFactory: WorkerCanvasFactory as any,
          isOffscreenCanvasSupported: true,
        });
      } catch (lazyErr) {
        // FALLBACK: bozuk XREF / non-linearized → tam okuma (sessiz kurtarma)
        doc = await loadFull();
      }
    } else {
      doc = await loadFull();
    }
  }

  docCache.set(docKey, doc);
  docMetaCache.set(docKey, doc.numPages);
  docOrder.push(docKey);
  const srcBytes = (kaynak && typeof kaynak.size === 'number')
    ? (kaynak.size > 24 * 1024 * 1024 ? 2 * 1024 * 1024 : kaynak.size)
    : (kaynak && typeof kaynak.byteLength === 'number' ? kaynak.byteLength : 1024 * 1024);
  docBytes.set(docKey, srcBytes);
  docCacheBytes += srcBytes;

  // ANDROID-2: yükleme BİTİNCE de limit uygula (iOS:15 ile aynı)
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

// ─── THUMBNAIL RENDER ─────────────────────────────────────────────────────
async function renderThumbnail(
  fileData: ArrayBuffer,
  pageIndex: number,
  maxWidth: number,
  quality: number,
  docKey: string,
  dpr: number = 1
): Promise<{ bitmap: ImageBitmap; w: number; h: number } | null> {
  let canvas: OffscreenCanvas | null = null;
  let page: any = null;

  try {
    const doc = await ensureDoc(docKey, fileData);
    page = await doc.getPage(pageIndex + 1);

    const nat = page.getViewport({ scale: 1 });
    // RETINA: maxWidth×dpr piksel çizilir, CSS maxWidth'e küçültünce keskin olur.
    const cappedDpr = Math.min(dpr, 2);
    const target = maxWidth * cappedDpr;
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

    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    // FAZ B / DÜNYANIN EN İYİSİ: blob:URL + JPEG encode + createObjectURL YOK.
    // Doğrudan zero-copy ImageBitmap TRANSFERİ (PC thumbRenderWorker ile AYNI).
    // Pikseller hiç klonlanmaz, ana thread'e bayt olarak geçmez; grid canvas'a
    // drawImage yapar. blob:URL / <img> / data:URL tamamen kalkar.
    const bitmap = canvas.transferToImageBitmap();
    return { bitmap, w, h };
  } catch (e) {
    console.error('[MobileThumbWorker] Render error:', e);
    return null;
  } finally {
    if (canvas) {
      try {
        (canvas as any).width = 0;
        (canvas as any).height = 0;
      } catch {}
    }
    if (page) {
      try { page.cleanup(); } catch {}
    }
  }
}

// ── PDF AÇMA HATA SINIFLANDIRMA (P2) ──
// get-num-pages hatasını ana thread'e SINIFLANMIŞ olarak taşı → grid,
// şifreli/bozuk dosyada ana thread'de tam dosya okumadan hata katmanını
// çalıştırır (getSharedDoc fallback'i bu durumda hiç çağrılanmaz).
function classifyDocError(err: any): { kind: 'password' | 'damaged'; message: string } {
  const msg = String(err?.message || err || '');
  const name = String(err?.name || '');
  const code = err?.code;
  if (
    name === 'PasswordException' ||
    code === 1 || code === 2 ||
    /password|şifre|encrypt|encrypted/i.test(msg)
  ) {
    return { kind: 'password', message: 'Password required' };
  }
  return { kind: 'damaged', message: msg.slice(0, 160) || 'Damaged file' };
}

// ── 0-RAM İKİLİ SAYFA SAYISI OKUYUCU (Android Toplu PDF Koruması) ───────────
// 830 PDF / 250 MB gibi büyük seçimler yalnızca sayfa sayısını almak için
// dosyanın tamamını WASM/PDFium belleğine açarsa worker havuzu kilitlenir ve
// önizlemeler timeout'a düşer. Yalnız ilk 32 KB ve son 64 KB okunarak
// şifresiz standart PDF'lerin sayfa sayısı <1 ms'de, 0 WASM RAM ile bulunur.
// Şifreli (/Encrypt), geçersiz başlık veya sıkıştırılmış nesne akışı varsa
// null döner → mevcut ensureDoc yolu tam hata/sayfa sınıflandırmasını yapar.
function extractRootPagesCount(text: string): number | null {
  const typePagesRe = /\/Type\s*\/Pages(?![A-Za-z0-9_])/g;
  let m: RegExpExecArray | null;
  while ((m = typePagesRe.exec(text)) !== null) {
    const pos = m.index;
    // Geriye gidip kapsayan `<<` başlangıcını bul
    let depth = 0;
    let dictStart = -1;
    const minScan = Math.max(0, pos - 8192);
    for (let i = pos - 1; i >= minScan; i--) {
      const c1 = text.charCodeAt(i);
      const c0 = i > 0 ? text.charCodeAt(i - 1) : 0;
      if (c1 === 62 && c0 === 62) { // '>>'
        depth++;
        i--;
      } else if (c1 === 60 && c0 === 60) { // '<<'
        if (depth === 0) {
          dictStart = i - 1;
          break;
        }
        depth--;
        i--;
      }
    }
    if (dictStart === -1) continue;

    // İleriye gidip eşleşen `>>` sonunu bul
    depth = 1;
    let dictEnd = -1;
    const maxScan = Math.min(text.length - 1, pos + 32768);
    for (let i = pos; i < maxScan; i++) {
      const c0 = text.charCodeAt(i);
      const c1 = text.charCodeAt(i + 1);
      if (c0 === 60 && c1 === 60) {
        depth++;
        i++;
      } else if (c0 === 62 && c1 === 62) {
        depth--;
        i++;
        if (depth === 0) {
          dictEnd = i + 1;
          break;
        }
      }
    }
    if (dictEnd === -1) continue;

    const dictSlice = text.slice(dictStart, dictEnd);
    // Kök /Pages düğümünde /Parent bulunmaz; alt düğümleri kök sanmamak için /Parent varsa atla
    if (/\/Parent(?![A-Za-z0-9_])/.test(dictSlice)) continue;
    const countMatch = dictSlice.match(/\/Count\s+(\d+)/);
    if (countMatch && countMatch[1]) {
      const n = parseInt(countMatch[1], 10);
      if (n >= 1 && n < 100000) return n;
    }
  }
  return null;
}

async function fastGetPdfPageCountBinary(kaynak: any, docKey: string): Promise<number | null> {
  if (!(kaynak instanceof Blob) || typeof kaynak.size !== 'number' || kaynak.size <= 16) {
    return null;
  }
  try {
    const size = kaynak.size;
    const headLen = Math.min(size, 32768);
    const headBuf = await readFileBytes(kaynak.slice(0, headLen), `${docKey}-head`);
    const headText = new TextDecoder('latin1').decode(headBuf);

    // Başlık %PDF- değilse bozuk dosya hata katmanına düşsün
    if (headText.slice(0, 1024).indexOf('%PDF-') === -1) return null;
    // Şifreli PDF ise ensureDoc'a düşsün ki PasswordException katmanı çalışsın
    if (/\/Encrypt(?![A-Za-z0-9_])/.test(headText)) return null;

    // 1) Linearized (web-optimize) PDF → /N sayfa sayısı baştaki sözlüktedir
    const linMatch = headText.match(/\/Linearized[\s\S]{0,400}?\/N\s+(\d+)/);
    if (linMatch && linMatch[1]) {
      const n = parseInt(linMatch[1], 10);
      if (n >= 1 && n < 100000) return n;
    }

    // 2) Dosya <= 32KB ise tamamı zaten headText içinde
    if (size <= headLen) {
      return extractRootPagesCount(headText);
    }

    // 3) Son 64 KB'ı oku ve /Encrypt + kök /Pages /Count ara
    const tailStart = Math.max(0, size - 65536);
    const tailBuf = await readFileBytes(kaynak.slice(tailStart, size), `${docKey}-tail`);
    const tailText = new TextDecoder('latin1').decode(tailBuf);
    if (/\/Encrypt(?![A-Za-z0-9_])/.test(tailText)) return null;

    return extractRootPagesCount(tailText) ?? extractRootPagesCount(headText);
  } catch {
    return null;
  }
}

// ─── ANA MESAJ İŞLEYİCİ ──────────────────────────────────────────────────
(self as any).onmessage = async (e: MessageEvent) => {
  const msg = e.data;

  // ── TIER AYARLA ──
  if (msg.type === 'set-tier') {
    setTier(msg.tier);
    (self as any).postMessage({
      type: 'tier-ack',
      tier: currentTier,
      config: getConfig(),
    });
    return;
  }

  // ── BELLEK BİLDİRİMİ ──
  if (msg.type === 'memory-pressure') {
    memoryPressure = msg.pressure;
    if (memoryPressure === 'critical') {
      const keys = Array.from(docCache.keys());
      for (const k of keys) {
        if (inFlightByDoc.has(k)) continue;
        const d = docCache.get(k);
        if (d) { try { d.destroy(); } catch {} docCache.delete(k); }
        const oi = docOrder.indexOf(k);
        if (oi !== -1) docOrder.splice(oi, 1);
        docCacheBytes = Math.max(0, docCacheBytes - (docBytes.get(k) || 0));
        docBytes.delete(k);
        docMetaCache.delete(k);
      }
    } else {
      trimDocCache();
    }
    return;
  }

  // ── DOKÜMAN HAZIRLA ──
  if (msg.type === 'init-doc') {
    const { id, fileData, file, docKey } = msg;
    markDocBusy(docKey);
    try {
      const doc = await ensureDoc(docKey, fileData || file);
      (self as any).postMessage({
        type: 'doc-ready',
        id,
        numPages: doc.numPages,
        tier: currentTier,
      });
    } catch (err) {
      // Sessiz yutma THUMBNAIL'leri görünmez kılmıştı (ana thread'e sessiz düşüş) —
      // kök nedeni görebilmek için HATA ARTIK LOG'LANIR.
      console.error('[MobileThumbWorker] init-doc hatası:', err);
      (self as any).postMessage({ type: 'doc-ready', id, numPages: 0, error: String(err) });
    } finally {
      markDocIdle(docKey);
    }
    return;
  }

  // ── THUMBNAIL RENDER ──
  if (msg.type === 'render') {
    const { id, fileData, file, pageIndex, quality, docKey } = msg;
    const config = getConfig();

    // Cihaz tier'ından gelen ayarları kullan
    const effectiveMaxWidth = Math.min(msg.maxWidth || config.thumbnailSize, config.thumbnailSize);
    const effectiveQuality = Math.min(msg.quality || config.quality, config.quality);

    // Sıraya al (worker içi eşzamanlı decode YOK — bellek patlaması koruması)
    return enqueueRenderJob(async () => {
      markDocBusy(docKey);
      try {
        const result = await renderThumbnail(
          fileData || file,
          pageIndex,
          effectiveMaxWidth,
          effectiveQuality,
          docKey,
          msg.dpr || 1
        );
        if (result && result.bitmap) {
          // zero-copy TRANSFER: pikseller klonlanmaz, ana thread'e bayt geçmez
          (self as any).postMessage(
            { type: 'thumb-ready', id, bitmap: result.bitmap, width: result.w, height: result.h, tier: currentTier },
            [result.bitmap as any]
          );
        } else {
          (self as any).postMessage({ type: 'thumb-ready', id, bitmap: null, blob: null });
        }
      } catch {
        (self as any).postMessage({ type: 'thumb-ready', id, bitmap: null, blob: null });
      } finally {
        markDocIdle(docKey);
      }
    });
  }

  // ── SAYFA SAYISI AL ──
  if (msg.type === 'get-num-pages') {
    const { id, fileData, file, docKey } = msg;
    const cachedDoc = docCache.get(docKey);
    if (cachedDoc) {
      (self as any).postMessage({ type: 'num-pages', id, numPages: cachedDoc.numPages });
      return;
    }
    const cachedMeta = docMetaCache.get(docKey);
    if (typeof cachedMeta === 'number' && cachedMeta > 0) {
      (self as any).postMessage({ type: 'num-pages', id, numPages: cachedMeta });
      return;
    }
    markDocBusy(docKey);
    try {
      const src = fileData || file;
      const fastCount = await fastGetPdfPageCountBinary(src, docKey);
      if (fastCount !== null && fastCount > 0) {
        docMetaCache.set(docKey, fastCount);
        (self as any).postMessage({ type: 'num-pages', id, numPages: fastCount });
        return;
      }
      const doc = await ensureDoc(docKey, src);
      (self as any).postMessage({ type: 'num-pages', id, numPages: doc.numPages });
    } catch (err) {
      // P2: neden sınıflanarak gelsin → ana thread dosya okumaz
      (self as any).postMessage({ type: 'num-pages', id, numPages: 0, errorReason: classifyDocError(err) });
    } finally {
      markDocIdle(docKey);
    }
    return;
  }

  // ── SAYFA BOYUTU AL ──
  if (msg.type === 'get-page-size') {
    const { id, fileData, file, pageIndex, docKey } = msg;
    markDocBusy(docKey);
    let page: any = null;
    try {
      const doc = await ensureDoc(docKey, fileData || file);
      page = await doc.getPage(pageIndex + 1);
      const vp = page.getViewport({ scale: 1 });
      (self as any).postMessage({
        type: 'page-size',
        id,
        width: vp.width,
        height: vp.height,
      });
    } catch {
      (self as any).postMessage({ type: 'page-size', id, width: 0, height: 0 });
    } finally {
      if (page) { try { page.cleanup(); } catch {} }
      markDocIdle(docKey);
    }
    return;
  }

  // ── TEMİZLİK ──
  if (msg.type === 'cleanup') {
    const { docKey } = msg;
    if (docKey) {
      if (!inFlightByDoc.has(docKey)) {
        const doc = docCache.get(docKey);
        if (doc) {
          try { doc.destroy(); } catch {}
          docCache.delete(docKey);
        }
        docCacheBytes = Math.max(0, docCacheBytes - (docBytes.get(docKey) || 0));
        docBytes.delete(docKey);
        docMetaCache.delete(docKey);
        const idx = docOrder.indexOf(docKey);
        if (idx !== -1) docOrder.splice(idx, 1);
      }
    } else {
      const keys = Array.from(docCache.keys());
      for (const k of keys) {
        if (inFlightByDoc.has(k)) continue;
        const d = docCache.get(k);
        if (d) { try { d.destroy(); } catch {} docCache.delete(k); }
        const oi = docOrder.indexOf(k);
        if (oi !== -1) docOrder.splice(oi, 1);
        docCacheBytes = Math.max(0, docCacheBytes - (docBytes.get(k) || 0));
        docBytes.delete(k);
        docMetaCache.delete(k);
      }
    }
    return;
  }

  // ── DURDUR ──
  if (msg.type === 'terminate') {
    docCache.forEach(d => { try { d.destroy(); } catch {} });
    docCache.clear();
    docMetaCache.clear();
    docBytes.clear();
    docCacheBytes = 0;
    docOrder.length = 0;
    return;
  }
};

// ─── SICAK BAŞLATMA (P1) ──────────────────────────────────────────────────
// Worker sayfa açılır açılmaz oluşur (ToolView warm-up) → motor da o an
// arka planda yüklensin. İlk dosya seçiminde WASM indirme/derleme bekleme
// sıfır olur. Hata olursa pdfiumInitPromise sessizce null kalır, ilk
// dosyada pdf.js fallback devreye girer (mevcut akış değişmez).
getPdfium().catch(() => {});
