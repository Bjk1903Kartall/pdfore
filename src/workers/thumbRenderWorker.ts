import '../lib/polyfills';
import { readFileBytes } from '../lib/FileReadGate';
import { openPdfLazy, shouldUseLazy } from '../lib/LazyPdf';
import { installOffscreenCap } from '../lib/OffscreenCap';

// DEV GÖRSEL KAPAĞI: pdf.js'in decode sırasında açtığı dev tuvalleri 2048px'te
// sınırla (OffscreenCap.ts) — "ImageBitmap construction failed" + bellek
// patlaması çökmesi bu katmanda kapanır. pdf.js mesaj işlenmeden ÖNCE kurulur.
installOffscreenCap();

const docCache = new Map<string, any>();
const docOrder: string[] = [];
const docBytes = new Map<string, number>();
const DOC_CACHE_MAX = 6;
// BAYT BÜTÇESİ: önizleme dokümanları toplamı asla bu sınırı aşmaz
// (1000 sayfa da açılsa, 2000 dosya da gelse worker RAM'i sabit kalır).
const DOC_CACHE_BYTE_BUDGET = 192 * 1024 * 1024;
let docCacheBytes = 0;
let pdfjsLib: any = null;

// ─── WORKER-İÇİ RENDER SERİLEŞTİRME ──────────────────────────────────────────
// pdf.js, görseli SAYFA BOYUTUNDA (tarama PDF'lerde tek görsel = tüm sayfa,
// yüzlerce MB RGBA) decode eder; OffscreenCanvas(putImageData) →
// transferToImageBitmap anlık 2-3 kat bellek demektir. Aynı worker'da
// eşzamanlı N sayfa render = anlık bellek patlaması → Chrome/GPU
// "ImageBitmap construction failed" üretir ve en sonunda sekme/PC çöker.
// Artık bu worker'da TEK ZAMANDA tek sayfa render edilir; diğer istekler
// sıraya girer (görünen kartlar zaten hazır bitince çizilir — gecikme minimal).
let renderChain: Promise<void> = Promise.resolve();
const RENDER_JOB_TIMEOUT_MS = 90000; // askıda kalan render kuyruğu sonsuza kilitlemesin
const enqueueRenderJob = (job: () => Promise<void>): Promise<void> => {
  const result = renderChain.then(() => job()).catch(() => {});
  renderChain = Promise.race([
    result,
    new Promise<void>(res => { setTimeout(res, RENDER_JOB_TIMEOUT_MS); }),
  ]);
  return result;
};

// ─── ÇALIŞAN (in-flight) İŞ TAKİBİ — 1066 DOSYA KİLİDİ ÇÖZÜMÜ ──────────────
// Eski hata: ana thread hafıza baskısında TÜM dokümanları öldürüyordu; o sırada
// render olan doküman destroy edilince sayfa "Cannot read properties of null"
// ile düşüyor, retry dosyayı yeniden baştan okutuyordu → kilit. Artık:
//  • inFlightByDoc: sıfırda olmayan doküman ASLA destroy/evict edilmez.
//  • readSlot: worker içinde eşzamanlı TAM dosya okuması 2 ile sınırlı —
//    1066 dosyada bellek/cpu düzensizliği önlenir.
const inFlightByDoc = new Map<string, number>();

function markDocBusy(docKey: string) {
  inFlightByDoc.set(docKey, (inFlightByDoc.get(docKey) || 0) + 1);
}
function markDocIdle(docKey: string) {
  const c = (inFlightByDoc.get(docKey) || 1) - 1;
  if (c <= 0) inFlightByDoc.delete(docKey);
  else inFlightByDoc.set(docKey, c);
}

let activeReads = 0;
const readWaiters: Array<() => void> = [];
const MAX_CONCURRENT_READS = 2;

async function acquireReadSlot(): Promise<void> {
  if (activeReads < MAX_CONCURRENT_READS) { activeReads++; return; }
  await new Promise<void>(res => readWaiters.push(res));
  activeReads++;
}
function releaseReadSlot(): void {
  activeReads--;
  const next = readWaiters.shift();
  if (next) next();
}

// Aynı dosyanın tekrar tam okunmasını engel: zaten okuma kuyruğunda bekleyen
// veya tamamlanmış bir okuma varsa ona katılır (FileReadGate zaten dosya
// bazlı sıralıyor; burada worker-içi genel eşzamanlılık sınırı ekliyoruz).
async function readBytesLimited(blob: Blob): Promise<ArrayBuffer> {
  await acquireReadSlot();
  try {
    return await readFileBytes(blob);
  } finally {
    releaseReadSlot();
  }
}

// ─── PDF.JS İÇİN GERÇEK OffscreenCanvas FABRİKASI ──────────────────────────
// pdf.js 5.x getDocument VARSAYILANINI DOMCanvasFactory seçer (isNodeJS değilse
// hep document'e gider). Worker'da sahte document shim'i yüzünden iç resim
// decode canvas'ları sahte obje oluyordu → getContext null → resimli sayfalarda
// "TypeError: Cannot read properties of null (reading 'drawImage')" + sonsuz
// render retry. ÇÖZÜM: fabrikayı BİZ veriyoruz — her iç canvas gerçek
// OffscreenCanvas olur; DOM'a, shim'e ve ana thread'e hiç dokunulmaz.
class WorkerCanvasFactory {
  create(width: number, height: number) {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true }) as any;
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

async function initPdfjs() {
  if (!pdfjsLib) {
    (self as any).window = self;
    // navigator ATAMASI YASAK/TEHLİKELİ: module worker strict mode'da
    // WorkerGlobalScope.navigator getter-only'dır → atma THROWS → initPdfjs
    // tümüyle düşer → her ensureDoc "pdfjs failed to load" → numPages:0 +
    // thumb-ready:null + sonsuz retry churn. Worker'da zaten yerel
    // navigator.userAgent/platform bulunur, taklit gerekmez.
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
    (self as any).localStorage = { getItem: () => null, setItem: () => {} };
    (self as any).XMLHttpRequest = class { open() {} send() {} setRequestHeader() {} };
    (self as any).DOMParser = class { parseFromString() { return { documentElement: { childNodes: [] } } } };

    try {
      pdfjsLib = await import('pdfjs-dist');
      if (pdfjsLib.GlobalWorkerOptions) {
        // PDF.JS İÇİN WORKER SRC ZORUNLU (boş string → "No GlobalWorkerOptions.workerSrc
        // specified" → tüm thumbnail istekleri numPages:0 ile düşerdi).
        // URL.createObjectURL YASAK (ana yasa): doğrudan mutlak URL verilir —
        // pdf.js yeni Worker(workerSrc) ile kendi iç worker'ını açar; worker
        // /assets/ altından servis edilse bile göreli olmayan kök yol
        // origin'e çözülür. (Eski blob URL kalıbı bilinen iki sorundu:
        // yasak + blob worker içinde göreli URL çözülemez.)
        try {
          // pdf-worker-cap.js: pdf.js iç worker'ını AÇAN bootstrap — önce
          // 2048px "dev görsel kapağı" (OffscreenCap) kurar, sonra
          // pdf.worker.min.mjs'yi yükler → decode asla dev tuval açmaz.
          pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('/pdf-worker-cap.js', self.location.href).href;
        } catch (e) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf-worker-cap.js';
        }
        (pdfjsLib as any).GlobalWorkerOptions.workerPort = null;
      }
    } catch (e) {
      console.error('[thumbWorker] pdfjs import failed:', e);
    }
  }
  return pdfjsLib;
}

/**
 * PDF açma hatasını iki kategoriye ayırır:
 *   password → şifre korumalı (pdf.js PasswordException / "encrypted" mesajı)
 *   damaged  → bozuk, okunamayan, geçersiz yapı
 * Hata metni ana thread'e taşınır; UI katmanı buna göre kart rozeti verir.
 */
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

async function ensureDoc(docKey: string, kaynak?: any): Promise<any> {
  let doc = docCache.get(docKey);
  if (doc) {
    const idx = docOrder.indexOf(docKey);
    if (idx !== -1) { docOrder.splice(idx, 1); docOrder.push(docKey); }
    return doc;
  }
  if (!kaynak) throw new Error('No doc cached and no file source provided');
  // Kaynak ArrayBuffer (eski yol) veya File/Blob (yeni yol) olabilir.
  // 24MB üstü: TAM okuma YERİNE range/stream (LazyPdf) — 1GB PDF bile RAM'e
  // dolmaz, sadece görünen sayfa okunur. Küçük dosya: hızlı tam okuma.
  // BOZUK PDF KALKANI: range yüklemesi bozuk XREF / linearize olmayan dosyada
  // başarısız olabilir → sessizce TAM okuma (akış) moduna düş (kullanıcı
  // hissetmez, döküman asla kilitlenmez/çökmez).
  const pdfjs = await initPdfjs();
  if (!pdfjs) throw new Error('pdfjs failed to load');

  const loadFull = async (): Promise<any> => {
    let fileData: ArrayBuffer;
    if (kaynak instanceof ArrayBuffer) {
      fileData = kaynak;
    } else if (typeof kaynak.arrayBuffer === 'function') {
      fileData = await readBytesLimited(kaynak);
    } else {
      throw new Error('Unsupported file source');
    }
    const data = new Uint8Array(fileData);
    return pdfjs.getDocument({
      data,
      useSystemFonts: true,
      disableFontFace: true,
      isEvalSupported: false,
      disableAutoFetch: true,
      disableStream: true,
      // Resimli sayfalarda pdf.js kendi ara canvas'larını bu fabrikadan alır
      // (yoksa DOMCanvasFactory + sahte document → null ctx → drawImage crash).
      // SINIF gönderilir — pdf.js `new CanvasFactory({ownerDocument})` ile
      // kendisi örnekler (örnek gönderilirse "X is not a constructor" hatası).
      CanvasFactory: WorkerCanvasFactory as any,
      isOffscreenCanvasSupported: true,
    }).promise;
  };

  let fileDataForBytes: ArrayBuffer | null = null;
  if (kaynak instanceof Blob && shouldUseLazy(kaynak)) {
    try {
      doc = await openPdfLazy(pdfjs, kaynak, docKey, {
        CanvasFactory: WorkerCanvasFactory as any,
        isOffscreenCanvasSupported: true,
      });
    } catch (lazyErr) {
      // FALLBACK: bozuk XREF / non-linearized → tam okuma modu (sessiz kurtarma)
      doc = await loadFull();
    }
  } else {
    if (kaynak instanceof ArrayBuffer) fileDataForBytes = kaynak;
    else if (typeof kaynak.arrayBuffer === 'function') fileDataForBytes = await readBytesLimited(kaynak);
    doc = await loadFull();
  }
  docCache.set(docKey, doc);
  docOrder.push(docKey);
  const bytes = (kaynak && kaynak.size) || (fileDataForBytes ? fileDataForBytes.byteLength : 0) || 0;
  docBytes.set(docKey, bytes);
  docCacheBytes += bytes;
  // EVICT: asla o an render/parse olan (in-flight) dokümanı öldürme — yoksa
  // sayfa "destroyed" hatasıyla düşer ve retry tüm dosyayı yeniden okuturdu.
  while (docOrder.length > DOC_CACHE_MAX || (docCacheBytes > DOC_CACHE_BYTE_BUDGET && docOrder.length > 1)) {
    let evictIdx = -1;
    for (let i = 0; i < docOrder.length; i++) {
      if (!inFlightByDoc.has(docOrder[i])) { evictIdx = i; break; }
    }
    if (evictIdx === -1) break; // hepsi meşgul — şimdilik dokunma
    const oldKey = docOrder.splice(evictIdx, 1)[0];
    const oldDoc = docCache.get(oldKey);
    if (oldDoc) { try { oldDoc.destroy(); } catch {} docCache.delete(oldKey); }
    const oldBytes = docBytes.get(oldKey) || 0;
    docCacheBytes -= oldBytes;
    docBytes.delete(oldKey);
  }
  return doc;
}

(self as any).onmessage = async (e: MessageEvent) => {
  const msg = e.data;

  if (msg.type === 'render') {
    const { id, fileData, file, pageIndex, maxWidth, quality, docKey } = msg;
    // Sıraya al: bu worker'da eşzamanlı sayfa render'ı YOK (enqueueRenderJob
    // açıklaması — eşzamanlı tam-çözünürlük decode = bellek patlaması/çökme).
    return enqueueRenderJob(async () => {
      markDocBusy(docKey);
      let page: any = null;
      try {
        const doc = await ensureDoc(docKey, fileData || file);
        page = await doc.getPage(pageIndex + 1);
        const nat = page.getViewport({ scale: 1 });
        // RETINA: caller DPR'ı gönderir (1-2 arası). Yüksek-DPI ekranlarda thumbnail
        // maxWidth×dpr piksel çizilir, CSS maxWidth'e küçültünce keskin olur.
        const dpr = Math.min(msg.dpr || 1, 2);
        const target = maxWidth * dpr;
        const sc = Math.min(target / nat.width, target / nat.height);
        const vp = page.getViewport({ scale: sc });
        const w = Math.round(vp.width);
        const h = Math.round(vp.height);
        if (w <= 0 || h <= 0) {
          (self as any).postMessage({ type: 'thumb-ready', id, imageData: null, blob: null });
          return;
        }
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        // FAZ B: ImageData (structured clone) + ana thread canvas yerine
        // zero-copy ImageBitmap TRANSFERİ. Pikseller hiç klonlanmaz, ana
        // thread'e bayt olarak geçmez; grid doğrudan drawImage(ImageBitmap)
        // yapar (izinli tek yüzey: havuzlu canvas).
        const bitmap = canvas.transferToImageBitmap();
        (self as any).postMessage({ type: 'thumb-ready', id, bitmap, width: w, height: h }, [bitmap as any]);
      } catch (err) {
        console.error('[thumbWorker] render failed:', msg.docKey, msg.pageIndex, err);
        (self as any).postMessage({ type: 'thumb-ready', id, imageData: null, blob: null });
      } finally {
        // HER YOLDA CLEANUP: pdf.js decode ettiği TAM çözünürlüklü görselleri
        // (tarama PDF'de tek görsel = yüzlerce MB) sayfanın objs deposunda tutar.
        // Eski hâlde cleanup sadece BAŞARILI yoldaydı → hata yollarında bu
        // bitmap'ler doküman destroy edilene dek yaşıyordu → worker belleği/GPU
        // birikip "ImageBitmap construction failed" + sekme çökmesi üretiyordu.
        if (page) { try { page.cleanup(); } catch {} }
        markDocIdle(docKey);
      }
    });
  }

  if (msg.type === 'init-doc') {
    const { id, fileData, file, docKey } = msg;
    markDocBusy(docKey);
    try {
      const doc = await ensureDoc(docKey, fileData || file);
      (self as any).postMessage({ type: 'doc-ready', id, numPages: doc.numPages });
    } catch (err) {
      console.error('[thumbWorker] init-doc failed:', docKey, err);
      (self as any).postMessage({ type: 'doc-ready', id, numPages: 0, errorReason: classifyDocError(err) });
    } finally {
      markDocIdle(docKey);
    }
    return;
  }

  if (msg.type === 'get-num-pages') {
    const { id, fileData, file, docKey } = msg;
    markDocBusy(docKey);
    try {
      const doc = await ensureDoc(docKey, fileData || file);
      (self as any).postMessage({ type: 'num-pages', id, numPages: doc.numPages });
    } catch (err) {
      console.error('[thumbWorker] get-num-pages failed:', docKey, err);
      (self as any).postMessage({ type: 'num-pages', id, numPages: 0, errorReason: classifyDocError(err) });
    } finally {
      markDocIdle(docKey);
    }
    return;
  }

  if (msg.type === 'cleanup') {
    const { docKey } = msg;
    if (docKey) {
      // Tek doküman temizliği: o an render olan dokümana DOKUNMA (retry
      // döngüsü ve "destroyed" çökmesi böyle kilitleniyordu).
      if (!inFlightByDoc.has(docKey)) {
        const doc = docCache.get(docKey);
        if (doc) { try { doc.destroy(); } catch {} docCache.delete(docKey); }
        const idx = docOrder.indexOf(docKey);
        if (idx !== -1) docOrder.splice(idx, 1);
        docCacheBytes -= docBytes.get(docKey) || 0;
        docBytes.delete(docKey);
      }
    } else {
      // Toplu temizlik (hafıza baskısı): yalnızca BOŞTA olan dokümanları
      // öldür; render/devam eden parse'lar korunur → sonsuz retry yok.
      const keys = Array.from(docCache.keys());
      for (const key of keys) {
        if (inFlightByDoc.has(key)) continue;
        const d = docCache.get(key);
        if (d) { try { d.destroy(); } catch {} docCache.delete(key); }
        const oi = docOrder.indexOf(key);
        if (oi !== -1) docOrder.splice(oi, 1);
        docCacheBytes -= docBytes.get(key) || 0;
        docBytes.delete(key);
      }
    }
    return;
  }

  if (msg.type === 'terminate') {
    docCache.forEach(d => { try { d.destroy(); } catch {} });
    docCache.clear();
    docOrder.length = 0;
    docBytes.clear();
    docCacheBytes = 0;
    return;
  }
};
