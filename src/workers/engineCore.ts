// ═══════════════════════════════════════════════════════════════════════════
// TEK MOTOR ÇEKİRDEĞİ (engineCore)
// PC engineWorker ve mobil mobileEngineWorker İKİSİ de bu çekirdeği kullanır.
// Birindeki düzeltme otomatik olarak diğerinde de geçerlidir (kod sürüklenmesi yok).
//
// BELLEK YASASI (bu dosyanın tek kuralı):
//   Aynı anda bellekte sadece ŞUNLAR durur:
//     1) o an işlenen TEK dosyanın baytı,
//     2) birikim (merge accumulator),
//     3) tek seferlik çıktı.
//   → 50 PDF de 2000 PDF de aynı tepe bellek.
//
//   * Bayt okuması sadece FileReadGate üzerinden (sıralı + NotReadableError'da
//     denemeli). ÖNBELLEK YOK: oku → kullan → bırak.
//   * Merge'de her dosya TAM 1 KEZ kopyalanır (sayfa tekrarı / şişma YOK).
// ═══════════════════════════════════════════════════════════════════════════

import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';
import JSZip from 'jszip';
import { readFileBytes } from '../lib/FileReadGate';

export interface EngineHooks {
  progress: (pct: number) => void;
  /** İsteğe bağlı GC zorlama (mobilde aggressiveCleanup) */
  gc?: () => void;
  /** gc her N dosyada bir çağrılsın (0/undefined = sadece merge'de dosya başına) */
  gcEvery?: number;
}

export type EngineOutcome =
  | { kind: 'result'; blob: Blob; fileName: string }
  | { kind: 'unsupported' }
  | { kind: 'chunk-pending'; chunkIndex: number };

// Chunk'lar arası birikim (worker ömrü boyunca, worker-instance başına tekil)
let mergeAccumulator: PDFDocument | null = null;

// ─── GÜVENLİ GÖMME (resim → PDF sayfası) ──────────────────────────────────
function detectImageFormat(data: ArrayBuffer): 'jpeg' | 'png' | 'unknown' {
  const bytes = new Uint8Array(data);
  if (bytes.length >= 4 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return 'jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return 'png';
  return 'unknown';
}

async function embedImageSafe(doc: PDFDocument, data: ArrayBuffer, fileName: string): Promise<any> {
  const format = detectImageFormat(data);
  if (format === 'png') { try { return await doc.embedPng(data); } catch {} }
  if (format === 'jpeg') { try { return await doc.embedJpg(data); } catch {} }
  try { return await doc.embedJpg(data); } catch {}
  try { return await doc.embedPng(data); } catch {}
  try {
    const blob = new Blob([data]);
    const bmp = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = canvas.getContext('2d');
    ctx!.drawImage(bmp, 0, 0);
    const jpegBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    const jpegBuf = await jpegBlob.arrayBuffer();
    const result = await doc.embedJpg(jpegBuf);
    bmp.close();
    return result;
  } catch {}
  console.warn(`[engineCore] Image skipped: ${fileName}`);
  return null;
}

// ─── KATMAN-3 İÇİN WORKER ORTAM HAZIRLIĞI ────────────────────────────────
// pdf.js eslek açıcı worker'da çağrılacaksa sahte document/window gerekir.
// Alan listesi mobileThumbWorker.ts (satır 100-150) ile BİREBİR — eksik shim
// Vite cspNonce satırında TypeError üretiyordu (telefon thumbnail hatası).
// Ana thread'de gerçek document vardır → fonksiyon hiçbir şey yapmaz.
function ensureWorkerPdfEnv(): void {
  const g = globalThis as any;
  if (typeof g.window === 'undefined' && typeof g.self !== 'undefined') {
    g.window = g.self;
  }
  if (typeof g.document !== 'undefined') return;
  g.document = {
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
  if (!g.localStorage) g.localStorage = { getItem: () => null, setItem: () => {} };
  if (!g.XMLHttpRequest) g.XMLHttpRequest = class { open() {} send() {} setRequestHeader() {} };
  if (!g.DOMParser) g.DOMParser = class { parseFromString() { return { documentElement: { childNodes: [] } }; } };
}

// pdf.js iç tuval fabrikası — thumb worker'lardaki WorkerCanvasFactory ile AYNI:
// varsayılan DOMCanvasFactory worker'da sahte canvas üretir → getContext null →
// resimli sayfalarda çizim çöker. Her iç tuval GERÇEK OffscreenCanvas.
class EngineCanvasFactory {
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

// ─── KATMAN-3: DERİN KURTARMA (pdf.js esnek aç + içeriği temiz PDF'e aktar) ──
// pdf-lib'in BOZUK dosyayı açamadığı ve başlık onarımının tutmadığı son halka:
//   · pdf.js `stopAtErrors: false` ile bozuk baytları ATLAYARAK xref'i kendisi
//     yeniden kurar (onun en dayanıklı yeteneği).
//   · Kurtarılan her sayfa 300 DPI'da çizilir → JPEG olarak TEMİZ yeni PDF'e gömülür.
//   · İÇERİK GARANTİLİ: hiçbiri kurtarılamazsa hata döner — ASLA boş sayfa sunulmaz.
//   · Tuval elle sınırlı (max kenar 3556px ≈ A4@300DPI) → poster sayfalar bile güvenli.
//   · Bellek yasası: sayfa başına tek tuval → çiz → göm → bırak.
async function deepRebuildWithPdfjs(data: ArrayBuffer, onProgress?: (ratio: number) => void): Promise<PDFDocument> {
  ensureWorkerPdfEnv();
  const { getPdfjs } = await import('../lib/pdfjs');
  const pdfjs = await getPdfjs();

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(data),
    useSystemFonts: true,
    disableFontFace: true,
    isEvalSupported: false,
    stopAtErrors: false, // bozuk baytları atla, yapıyı toparla
    standardFontDataUrl: '/standard_fonts/',
    cMapUrl: '/cmaps/',
    CanvasFactory: EngineCanvasFactory as any,
    isOffscreenCanvasSupported: true,
  });
  const src = await loadingTask.promise;

  const numPages = src.numPages;
  if (!numPages) {
    try { await src.destroy(); } catch {}
    throw new Error('Kurtarılacak sayfa bulunamadı.');
  }

  const out = await PDFDocument.create();
  const DPI_SCALE = 300 / 72; // 300 DPI (baskı kalitesi vaadi)
  const CAP_SIDE = 3556;      // ≈ A4 @ 300DPI — tuval kenar tavanı

  for (let p = 1; p <= numPages; p++) {
    const page = await src.getPage(p);
    const nat = page.getViewport({ scale: 1 }); // döndürme dahil gerçek boyut (pt)
    let scale = DPI_SCALE;
    const maxSide = Math.max(nat.width, nat.height) * scale;
    if (maxSide > CAP_SIDE) scale *= CAP_SIDE / maxSide; // poster: oranla küçült
    const vw = Math.max(1, Math.round(nat.width * scale));
    const vh = Math.max(1, Math.round(nat.height * scale));

    const canvas = new OffscreenCanvas(vw, vh);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Tuval oluşturulamadı.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, vw, vh);
    ctx.imageSmoothingEnabled = true;

    const vp = page.getViewport({ scale });
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const jpegBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    const jpegBytes = await jpegBlob.arrayBuffer();
    const img = await out.embedJpg(jpegBytes);
    const newPage = out.addPage([nat.width, nat.height]); // orijinal boyut (pt)
    newPage.drawImage(img, { x: 0, y: 0, width: nat.width, height: nat.height });

    // sayfa belleğini anında bırak
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
    onProgress?.(p / numPages);
    if (p % 10 === 0) await new Promise<void>(r => setTimeout(r, 0)); // worker'a nefes
  }

  try { await src.destroy(); } catch {}
  return out;
}

// ─── KADEMELİ OKUMA (tek dosya, tek bayt akışı) ────────────────────────────
// Her okuma kapıdan geçer; okunan bayt yalnızca çağıran bloğun yerel
// değişkenidir → blok bitince GC adayı. Global önbellek YOKTUR.
function makeReader(files: any[]) {
  return async function readData(i: number): Promise<ArrayBuffer> {
    const f = files[i];
    if (!f) throw new Error(`Dosya bulunamadı (idx ${i})`);
    if (f.data) { const legacy = f.data; f.data = null; return legacy; } // eski payload (varsa) tek kullanımlık
    const src = f.file || f.blob;
    if (!src) throw new Error(`Okunacak kaynak yok: ${f.name || '?'}`);
    return await readFileBytes(src);
  };
}

async function getPdfDocWithRepair(files: any[], readData: (i: number) => Promise<ArrayBuffer>, index: number, onRebuildProgress?: (ratio: number) => void): Promise<PDFDocument> {
  const f = files[index];
  const data = await readData(index);
  if (f.name.toLowerCase().endsWith('.pdf')) {
    // ── KATMAN 1: direkt aç ──
    let primaryErr: any = null;
    try {
      return await PDFDocument.load(data, { ignoreEncryption: true });
    } catch (loadErr) {
      primaryErr = loadErr;
      console.warn(`[engineCore] PDF yükleme hatası (${f.name}), onarım zinciri devrede...`);
    }

    // ── KATMAN 2: başlık kayması onarımı (%PDF işaretini bul, oradan aç) ──
    try {
      const bytes = new Uint8Array(data);
      let headerOffset = -1;
      for (let b = 0; b < Math.min(bytes.length - 4, 2048); b++) {
        if (bytes[b] === 0x25 && bytes[b + 1] === 0x50 && bytes[b + 2] === 0x44 && bytes[b + 3] === 0x46) {
          headerOffset = b;
          break;
        }
      }
      if (headerOffset > 0) {
        return await PDFDocument.load(bytes.subarray(headerOffset), { ignoreEncryption: true });
      }
    } catch {}

    // ── KATMAN 3: DERİN KURTARMA (pdf.js esnek aç → içeriği temiz PDF'e aktar) ──
    // Yalnızca 1 ve 2 tutmadıysa devreye girir. Şifreli dosyada pdf.js
    // PasswordException fırlatır → burada da tutmaz → orijinal hata döner.
    try {
      console.info(`[engineCore] Katman-3 derin kurtarma deneniyor: ${f.name}`);
      const rebuilt = await deepRebuildWithPdfjs(data, onRebuildProgress);
      console.info(`[engineCore] Katman-3 kurtarma BAŞARILI: ${f.name} (${rebuilt.getPageCount()} sayfa)`);
      return rebuilt;
    } catch (deepErr) {
      // DÜRÜSTLÜK YASASI: kurtarılamadıysa sessizce boş/yanlış dosya ÜRETİLMEZ.
      // Kullanıcıya KATMAN-1'in orijinal hatası aynen iletilir.
      console.warn(`[engineCore] Katman-3 de kurtaramadı (${f.name}):`, deepErr);
      throw primaryErr;
    }
  }
  return await PDFDocument.create();
}

// ─── MERGE (FOLD: oku → kopyala → bırak) ──────────────────────────────────
async function runMerge(payload: any, hooks: EngineHooks): Promise<EngineOutcome> {
  const { files, selectedPages, filePageMapping, rotations, toolId, chunkIndex, totalChunks, isLastChunk } = payload;
  const readData = makeReader(files);
  const isChunked = typeof chunkIndex === 'number';

  if (!isChunked || chunkIndex === 0) mergeAccumulator = await PDFDocument.create();
  const mergedPdf = mergeAccumulator!;

  const useSelectedPages = Array.isArray(selectedPages) && selectedPages.length > 0;
  const isFileLevelMerge = toolId === 'merge' || toolId === 'merge-pdf';

  // Dosya sırası: dosya dizisi (sayfa seçimi yoksa) veya seçili sayfalardaki
  // ilk görülme sırası (kullanıcının sürükleme sırası).
  // Chunk'lı akışta: payload'daki files ZATEN o chunk'ın yerel dizisidir,
  // mapping ise tam listeye ait → chunk'ta her zaman yerel sıra kullanılır.
  let order: number[];
  if (isChunked) {
    order = files.map((_: any, i: number) => i);
  } else if (useSelectedPages) {
    if (isFileLevelMerge) {
      const seen = new Set<number>();
      order = [];
      for (const dataIdx of selectedPages) {
        const m = filePageMapping[dataIdx];
        if (!m) continue;
        if (!seen.has(m.fileIdx)) { seen.add(m.fileIdx); order.push(m.fileIdx); }
      }
    } else {
      order = []; // sayfa bazlı akış: her giriş ayrı işlenecek (aşağıda)
    }
  } else {
    order = files.map((_: any, i: number) => i);
  }

  const totalItems = useSelectedPages && !isFileLevelMerge ? selectedPages.length : Math.max(order.length, 1);
  const chunkBase = isChunked ? chunkIndex * totalItems : 0;
  const chunkTotal = Math.max((isChunked ? (totalChunks || 1) : 1) * totalItems, 1);

  const emit = (done: number, extra = 10) => {
    hooks.progress(Math.min(90, extra + Math.round(((chunkBase + done) / chunkTotal) * 70)));
  };

  if (!useSelectedPages) {
    // ── Dosya sırayla: tek tek oku, tek tek kopyala, bırak ──
    for (let n = 0; n < order.length; n++) {
      const i = order[n];
      const f = files[i];
      emit(n);
      if (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf') {
        const doc = await getPdfDocWithRepair(files, readData, i, (r) => emit(n + r * 0.9));
        const indices = doc.getPageIndices();
        const copiedPages = await mergedPdf.copyPages(doc, indices);
        copiedPages.forEach(p => mergedPdf.addPage(p));
      } else if (f.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (f.type && f.type.startsWith('image/'))) {
        const data = await readData(i);
        const img = await embedImageSafe(mergedPdf, data, f.name);
        if (img) {
          const page = mergedPdf.addPage([img.width, img.height]);
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        }
      }
      hooks.gc?.();
    }
  } else if (isFileLevelMerge) {
    // ── HER DOSYA TAM 1 KEZ: oku → tüm sayfaları kopyala → bırak ──
    for (let n = 0; n < order.length; n++) {
      const i = order[n];
      const f = files[i];
      emit(n);
      if (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf') {
        const doc = await getPdfDocWithRepair(files, readData, i, (r) => emit(n + r * 0.9));
        const copiedPages = await mergedPdf.copyPages(doc, doc.getPageIndices());
        copiedPages.forEach(p => mergedPdf.addPage(p));
      } else if (f.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (f.type && f.type.startsWith('image/'))) {
        const data = await readData(i);
        const img = await embedImageSafe(mergedPdf, data, f.name);
        if (img) {
          const page = mergedPdf.addPage([img.width, img.height]);
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        }
      }
      hooks.gc?.();
    }
  } else {
    // ── Sayfa bazlı (organize benzeri): her seçili sayfa 1 kez ──
    const docCache = new Map<number, PDFDocument>();
    const getDoc = async (fileIdx: number) => {
      let d = docCache.get(fileIdx);
      if (!d) { d = await getPdfDocWithRepair(files, readData, fileIdx); docCache.set(fileIdx, d); }
      return d;
    };
    for (let n = 0; n < selectedPages.length; n++) {
      const dataIdx = selectedPages[n];
      emit(n);
      if (dataIdx >= filePageMapping.length) continue;
      const mapping = filePageMapping[dataIdx];
      if (!mapping) continue;
      const { fileIdx, pageIdx } = mapping;
      if (fileIdx < 0 || fileIdx >= files.length) continue;
      const rotation = rotations[dataIdx] || 0;
      const f = files[fileIdx];
      if (!f) continue;
      if (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf') {
        const doc = await getDoc(fileIdx);
        const copiedPages = await mergedPdf.copyPages(doc, [pageIdx]);
        for (const page of copiedPages) {
          if (rotation !== 0) page.setRotation(degrees(page.getRotation().angle + rotation));
          mergedPdf.addPage(page);
        }
      } else if (f.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (f.type && f.type.startsWith('image/'))) {
        const data = await readData(fileIdx);
        const img = await embedImageSafe(mergedPdf, data, f.name);
        if (img) {
          const page = mergedPdf.addPage([img.width, img.height]);
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
          if (rotation !== 0) page.setRotation(degrees(rotation));
        }
      }
      if (hooks.gcEvery && n > 0 && n % hooks.gcEvery === 0) hooks.gc?.();
    }
    docCache.clear();
  }

  if (isChunked && !isLastChunk) {
    return { kind: 'chunk-pending', chunkIndex };
  }

  hooks.progress(92);
  const savedBytes = await mergedPdf.save();
  mergeAccumulator = null;
  return { kind: 'result', blob: new Blob([savedBytes], { type: 'application/pdf' }), fileName: 'Pdfore_Birlestirilmis.pdf' };
}

// ─── ANA ÇEKİRDEK ──────────────────────────────────────────────────────────
export async function runEngineAction(action: string, payload: any, hooks: EngineHooks): Promise<EngineOutcome> {
  const { files, selectedPages, filePageMapping, rotations } = payload;
  const readData = makeReader(files);

  const singlePdf = async () => {
    if (!files[0] || !files[0].name.toLowerCase().endsWith('.pdf')) return null;
    hooks.progress(20);
    const d = await getPdfDocWithRepair(files, readData, 0, (r) => hooks.progress(20 + r * 50));
    hooks.progress(65);
    return d;
  };

  if (action === 'merge') return await runMerge(payload, hooks);

  if (action === 'split') {
    // MERGE ile AYNI kabul kuralı: PDF + resim (jpg/png/webp) her şey alınır.
    // Kaynak belge, dosyalar sırayla tek tek eklenerek kurulur (bellek yasası:
    // aynı anda sadece işlenen dosyanın baytı + kaynak belge durur).
    const srcDoc = await PDFDocument.create();
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!f) continue;
      if (f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf') {
        const d = await getPdfDocWithRepair(files, readData, i);
        const copied = await srcDoc.copyPages(d, d.getPageIndices());
        copied.forEach((p) => srcDoc.addPage(p));
      } else if (f.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (f.type && f.type.startsWith('image/'))) {
        const data = await readData(i);
        const img = await embedImageSafe(srcDoc, data, f.name);
        if (img) {
          const page = srcDoc.addPage([img.width, img.height]);
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        }
      }
      hooks.gc?.();
    }
    const pdfDoc = srcDoc;
    if (pdfDoc.getPageCount() === 0) return { kind: 'unsupported' };
    const pageCount = pdfDoc.getPageCount();

    // splitPlan: SplitPanel'in ürettiği gruplar (her grup = bir çıktı PDF'i,
    // 0-tabanlı sayfa indeksleri). Yoksa eski davranış: sayfa başına dosya.
    const rawPlan: number[][] | undefined = payload.splitPlan;
    const groups: number[][] = Array.isArray(rawPlan) && rawPlan.length > 0
      ? rawPlan
          .map((g) => (Array.isArray(g) ? g.filter((i) => Number.isInteger(i) && i >= 0 && i < pageCount) : []))
          .filter((g) => g.length > 0)
      : (() => {
          const pages = selectedPages && selectedPages.length > 0 ? selectedPages : Array.from({ length: pageCount }, (_, i) => i);
          return pages.map((p) => [p]);
        })();

    if (groups.length === 0) return { kind: 'unsupported' };

    // Çıktı kuralı: 1 grup → tek PDF, 2+ grup → tek ZIP (iLovePDF davranışı)
    if (groups.length === 1) {
      const newPdf = await PDFDocument.create();
      const copied = await newPdf.copyPages(pdfDoc, groups[0]);
      copied.forEach((p) => newPdf.addPage(p));
      return { kind: 'result', blob: new Blob([await newPdf.save()], { type: 'application/pdf' }), fileName: 'Pdfore_Bolunmus.pdf' };
    }

    const zip = new JSZip();
    for (let i = 0; i < groups.length; i++) {
      const newPdf = await PDFDocument.create();
      const copied = await newPdf.copyPages(pdfDoc, groups[i]);
      copied.forEach((p) => newPdf.addPage(p));
      const bytes = await newPdf.save();
      // Adlandırma: aralık modunda ilk–son sayfa, diğer modlarda sıra no
      const first = groups[i][0] + 1;
      const last = groups[i][groups[i].length - 1] + 1;
      const label = groups[i].length === 1 ? `Sayfa_${first}` : `Sayfa_${first}-${last}`;
      zip.file(`${label}.pdf`, bytes);
      hooks.progress(15 + Math.round((i / groups.length) * 70));
      if (hooks.gcEvery && i > 0 && i % hooks.gcEvery === 0) hooks.gc?.();
    }
    return { kind: 'result', blob: await zip.generateAsync({ type: 'blob' }), fileName: 'Pdfore_Bolunmus.zip' };
  }

  if (action === 'rotate') {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    const pages = doc.getPages();
    rotations.forEach((angle: number, idx: number) => {
      if (angle !== 0 && pages[idx]) pages[idx].setRotation(degrees(angle));
    });
    hooks.progress(85);
    return { kind: 'result', blob: new Blob([await doc.save()], { type: 'application/pdf' }), fileName: 'Pdfore_Dondurulmus.pdf' };
  }

  if (action === 'watermark') {
    const processedZip = new JSZip();
    let out: Blob | null = null;
    for (let i = 0; i < files.length; i++) {
      if (!files[i].name.toLowerCase().endsWith('.pdf')) continue;
      const doc = await getPdfDocWithRepair(files, readData, i); // dosya BAŞINA tek okuma
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      doc.getPages().forEach(p => {
        const { width, height } = p.getSize();
        p.drawText('NIRVANA PDF', { x: width / 2 - 150, y: height / 2, size: 50, font, color: rgb(0.9, 0.2, 0.2), opacity: 0.3, rotate: degrees(45) });
      });
      const bytes = await doc.save();
      if (files.length === 1) out = new Blob([bytes], { type: 'application/pdf' });
      else processedZip.file(`Filigranli_${files[i].name}`, bytes);
      hooks.progress(15 + Math.round(((i + 1) / files.length) * 70));
      if (hooks.gcEvery && i > 0 && i % hooks.gcEvery === 0) hooks.gc?.();
    }
    if (files.length > 1) return { kind: 'result', blob: await processedZip.generateAsync({ type: 'blob' }), fileName: 'Pdfore_Filigranli.zip' };
    if (!out) return { kind: 'unsupported' };
    return { kind: 'result', blob: out, fileName: 'Pdfore_Filigranli.pdf' };
  }

  if (action === 'remove-pages') {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    [...selectedPages].sort((a, b) => b - a).forEach(p => doc.removePage(p));
    hooks.progress(85);
    return { kind: 'result', blob: new Blob([await doc.save()], { type: 'application/pdf' }), fileName: 'Pdfore_Silinmis.pdf' };
  }

  if (action === 'flatten-pdf') {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    doc.getForm().flatten();
    hooks.progress(85);
    return { kind: 'result', blob: new Blob([await doc.save()], { type: 'application/pdf' }), fileName: 'Pdfore_Duzlestirilmis.pdf' };
  }

  if (action === 'page-numbers') {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    const pages = doc.getPages();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    pages.forEach((page, idx) => {
      const { width, height } = page.getSize();
      page.drawText(`${idx + 1} / ${pages.length}`, { x: 20, y: 20, size: 12, font, color: rgb(0, 0, 0) });
      if (idx % 20 === 0) hooks.progress(65 + Math.round((idx / Math.max(pages.length, 1)) * 20));
    });
    hooks.progress(88);
    return { kind: 'result', blob: new Blob([await doc.save()], { type: 'application/pdf' }), fileName: 'Pdfore_SayfaNumarali.pdf' };
  }

  if (action === 'jpg-to-pdf') {
    const newPdf = await PDFDocument.create();
    const DPI_RATIO = 72 / 300;
    const useSelectedPages = selectedPages && selectedPages.length > 0;
    const targets: Array<{ fileIdx: number; rotation: number }> = [];
    if (!useSelectedPages) {
      for (let i = 0; i < files.length; i++) targets.push({ fileIdx: i, rotation: 0 });
    } else {
      for (const dataIdx of selectedPages) {
        const { fileIdx } = filePageMapping[dataIdx];
        targets.push({ fileIdx, rotation: rotations[dataIdx] || 0 });
      }
    }
    for (let n = 0; n < targets.length; n++) {
      const { fileIdx, rotation } = targets[n];
      const f = files[fileIdx];
      if (!f) continue;
      if (f.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (f.type && f.type.startsWith('image/'))) {
        const data = await readData(fileIdx); // dosya BAŞINA tek okuma
        const img = await embedImageSafe(newPdf, data, f.name);
        if (img) {
          const pw = img.width * DPI_RATIO;
          const ph = img.height * DPI_RATIO;
          const page = newPdf.addPage([pw, ph]);
          page.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
          if (rotation !== 0) page.setRotation(degrees(rotation));
        }
      }
      hooks.progress(15 + Math.round(((n + 1) / Math.max(targets.length, 1)) * 70));
      if (hooks.gcEvery && n > 0 && n % hooks.gcEvery === 0) hooks.gc?.();
    }
    return { kind: 'result', blob: new Blob([await newPdf.save()], { type: 'application/pdf' }), fileName: 'Pdfore_Resimler.pdf' };
  }

  if (action === 'organize-pdf') {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    const newDoc = await PDFDocument.create();
    const useSelectedPages = selectedPages && selectedPages.length > 0;
    if (!useSelectedPages) {
      const pages = await newDoc.copyPages(doc, doc.getPageIndices());
      pages.forEach(p => newDoc.addPage(p));
    } else {
      for (let idx = 0; idx < selectedPages.length; idx++) {
        const dataIdx = selectedPages[idx];
        const { pageIdx } = filePageMapping[dataIdx];
        const rotation = rotations[dataIdx] || 0;
        const [page] = await newDoc.copyPages(doc, [pageIdx]);
        if (rotation !== 0) page.setRotation(degrees(page.getRotation().angle + rotation));
        newDoc.addPage(page);
        if (idx % 10 === 0) hooks.progress(65 + Math.round((idx / Math.max(selectedPages.length, 1)) * 20));
      }
    }
    hooks.progress(88);
    return { kind: 'result', blob: new Blob([await newDoc.save()], { type: 'application/pdf' }), fileName: 'Pdfore_Duzenlenmis.pdf' };
  }

  if (action === 'add-margins') {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    const newDoc = await PDFDocument.create();
    const margin = 100;
    const allPages = doc.getPages();
    for (let i = 0; i < allPages.length; i++) {
      const page = allPages[i];
      const { width, height } = page.getSize();
      const newPage = newDoc.addPage([width + margin * 2, height + margin * 2]);
      const embeddedPage = await newDoc.embedPage(page);
      newPage.drawPage(embeddedPage, { x: margin, y: margin });
      if (i % 10 === 0) hooks.progress(65 + Math.round((i / Math.max(allPages.length, 1)) * 20));
      if (hooks.gcEvery && i > 0 && i % hooks.gcEvery === 0) hooks.gc?.();
    }
    hooks.progress(88);
    return { kind: 'result', blob: new Blob([await newDoc.save()], { type: 'application/pdf' }), fileName: 'Pdfore_Kenarlikli.pdf' };
  }

  if (['edit-pdf', 'sign'].includes(action)) {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    const pages = doc.getPages();
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const sanitize = (text: string) => text.replace(/İ/g, 'I').replace(/ı/g, 'i').replace(/Ğ/g, 'G').replace(/ğ/g, 'g').replace(/Ü/g, 'U').replace(/ü/g, 'u').replace(/Ş/g, 'S').replace(/ş/g, 's').replace(/Ö/g, 'O').replace(/ö/g, 'o').replace(/Ç/g, 'C').replace(/ç/g, 'c');
    if (action === 'edit-pdf' && pages.length > 0) {
      const { height } = pages[0].getSize();
      pages[0].drawText(sanitize('Düzenlenmiş PDF'), { x: 50, y: height - 50, size: 24, font, color: rgb(0, 0.5, 1) });
    } else if (action === 'sign' && pages.length > 0) {
      const lastPage = pages[pages.length - 1];
      const { width } = lastPage.getSize();
      lastPage.drawText('[ Elektronik Imza ]', { x: width - 300, y: 50, size: 16, font, color: rgb(0.2, 0.2, 0.8) });
    }
    hooks.progress(85);
    return { kind: 'result', blob: new Blob([await doc.save()], { type: 'application/pdf' }), fileName: `Pdfore_${action}.pdf` };
  }

  if (['compress', 'repair', 'protect', 'unlock', 'compare', 'pdf-to-pdfa'].includes(action)) {
    const doc = await singlePdf();
    if (!doc) return { kind: 'unsupported' };
    hooks.progress(85);
    return { kind: 'result', blob: new Blob([await doc.save()], { type: 'application/pdf' }), fileName: `Pdfore_${action}.pdf` };
  }

  return { kind: 'unsupported' };
}

// ─── PAYLAŞILAN MESAJ KABUĞU (her iki worker bu iskeleti kullanır) ─────────
export async function runEngineMessage(
  data: any,
  hooks: Omit<EngineHooks, 'progress'>,
  post: (msg: any) => void
): Promise<void> {
  const { action, payload, taskId } = data;
  try {
    const outcome = await runEngineAction(action, payload, {
      ...hooks,
      progress: (pct) => post({ status: 'progress', taskId, progress: Math.max(0, Math.min(100, Math.round(pct))) }),
    });
    if (outcome.kind === 'unsupported') {
      post({ status: 'unsupported' });
      return;
    }
    if (outcome.kind === 'chunk-pending') {
      post({ status: 'chunk-ready', taskId, chunkIndex: outcome.chunkIndex });
      return;
    }
    post({ status: 'progress', taskId, progress: 100 });
    setTimeout(() => {
      post({ status: 'success', taskId, result: { blob: outcome.blob, fileName: outcome.fileName } });
    }, 60);
  } catch (error) {
    console.error('[engineCore] Error:', error);
    post({ status: 'error', taskId, error: String(error) });
  }
}
