// ─── TEMBEL (LAZY) PDF AÇICI — RANGE/STREAM OKUMA ──────────────────────────
// Dünyanın en iyi byte davranışı: 1GB PDF bile ASLA tamamen RAM'e yüklenmez.
// pdf.js `PDFDataRangeTransport` ile sadece İHTİYAÇ DUYDUĞU byte parçalarını
// `file.slice()` ile okur (xref + görünen sayfalar). 1GB dosya = ~ birkaç MB
// RAM. Ne tam ArrayBuffer, ne blob:URL, ne data:URL.
//
// Kullanım worker içinde (DOM yoksun) güvenlidir: sadece Blob/File + pdf.js.

const HEADER_CHUNK = 128 * 1024; // başlık + xref için ilk parça

interface RangeLike {
  requestDataRange(begin: number, end: number): void;
  abort?(): void;
  onDataRange?(begin: number, chunk: Uint8Array): void;
  onDataProgress?(loaded: number, total: number): void;
}

// pdf.js'in range transport'u: biz sadece requestDataRange'i dolduruyoruz.
export function openPdfLazy(
  pdfjs: any,
  file: Blob,
  docKey: string,
  extraParams: Record<string, any> = {}
): Promise<any> {
  const length = file.size;

  // İlk parçayı (başlık/xref) senkron oku gibi veriyoruz — pdf.js bunu ister.
  return file.slice(0, Math.min(HEADER_CHUNK, length)).arrayBuffer().then((initial) => {
    const initialBytes = new Uint8Array(initial);

    let transport: RangeLike | null = null;
    let destroyed = false;

    transport = new pdfjs.PDFDataRangeTransport(length, initialBytes);

    // pdf.js buradan parça ister: biz file.slice ile okur, geri yollarız.
    (transport as any).requestDataRange = (begin: number, end: number) => {
      if (destroyed) return;
      // Aynı aralığı eşzamanlı tekrar okuma (gateworker içinde basit kuyruk)
      file.slice(begin, Math.min(end, length)).arrayBuffer().then((buf) => {
        if (destroyed) return;
        (transport as any)?.onDataRange?.(begin, new Uint8Array(buf));
      }).catch(() => {
        // okuma hatası: pdf.js timeout/hata yoluna düşer, döngü kırılmaz
      });
    };
    (transport as any).abort = () => { destroyed = true; };

    const params: Record<string, any> = {
      // pdf.js 5.x: range transport `range` anahtarıyla verilir (NOT rangeTransport)
      range: transport,
      // range kullanılırken data/stream verilmez, kapalı tut:
      disableStream: true,
      disableAutoFetch: true,
      disableFontFace: true,
      useSystemFonts: true,
      isEvalSupported: false,
      ...extraParams,
    };

    return pdfjs.getDocument(params).promise;
  });
}

// Küçük dosyalarda range transport gereksiz yük — eşik altı doğrudan byte.
export function shouldUseLazy(file: Blob): boolean {
  return file.size > 24 * 1024 * 1024; // 24MB üstü dosyalar lazy açılır
}
