// ─────────────────────────────────────────────────────────────────────────────
// OFFSCREEN CANVAS "DEV GÖRSEL" KAPAĞI — dünyanın en iyi önizleme sistemi için
// ─────────────────────────────────────────────────────────────────────────────
// pdf.js görseli TAM çözünürlükte decode eder: tarama PDF'lerinde tek sayfa =
// tek dev görsel (5000×7000 vb.) = yüzlerce MB RGBA + aynı boyda canvas +
// aynı boyda ImageBitmap. Chrome sınır/VRAM düşünce:
//   "transferToImageBitmap: ImageBitmap construction failed"
// ve biriken bitmap'ler sekme/PC'yi çökertiyordu (kullanıcı hatası bunuydu).
//
// BU KATMAN NE YAPIYOR:
//  Worker içinde (pdf.js decode ettiği yerde) OffscreenCanvas sınıfını
//  sarıyoruz. Tuval, 2048 pikseli (kenar) aşarsa ORAN KORUNARAK küçük
//  kurulur; putImageData gelen dev veriyi tuvale ORANSAL ölçekleyerek yazar.
//  Yani dev görsel HİÇ ZAMAN tam boyutta GPU'ya oturmaz:
//    · Tuvale düşen ≈ en fazla 2048×2048×4B = 16MB (sınır garantili)
//    · transferToImageBitmap küçük bitmap üretir → o hata KALKAR
//    · pdf.js çizim kodu imgData.width/height üzerinden HESAPLEDİĞİ için
//      (ctx.scale(1/width) + açık hedef dikdörtgen) küçük bitmap sayfada
//      AYNI yerde/boyutta çizilir — thumbnail'de kayıp yok (thumbnail
//      zaten ≤ ~880px, kaynak ≥ 2048px = retina için fazlasıyla yeterli).
//
// 2048 altındaki TÜM tuvaller tamamen native kalır (dokunulmaz) — normal
// içerikte davranış %100 aynı, risk sıfır.
// ─────────────────────────────────────────────────────────────────────────────

const CAP_MAX_SIDE = 2048;

export function installOffscreenCap(): void {
  const g = globalThis as any;
  if (g.__offscreenCapInstalled) return;
  const Native: typeof OffscreenCanvas = g.OffscreenCanvas;
  if (typeof Native !== 'function') return;
  g.__offscreenCapInstalled = true;

  const capDims = (w: number, h: number): [number, number, boolean] => {
    if (w <= CAP_MAX_SIDE && h <= CAP_MAX_SIDE) return [w, h, false];
    const s = Math.min(CAP_MAX_SIDE / w, CAP_MAX_SIDE / h);
    return [
      Math.max(1, Math.round(w * s)),
      Math.max(1, Math.round(h * s)),
      true,
    ];
  };

  class CappedOffscreenCanvas extends Native {
    // Bu tuval "mantıksal" (pdf.js'in istediği) tam boyutu — putImageData
    // koordinatları bu uzayda gelir; cap'li tuvale oransal çevrilir.
    __fullW: number;
    __fullH: number;
    __capped: boolean;
    __ctx: any = null;

    constructor(w: number, h: number) {
      const iw = Math.max(1, Math.floor(w));
      const ih = Math.max(1, Math.floor(h));
      const [cw, ch, capped] = capDims(iw, ih);
      super(cw, ch);
      this.__fullW = iw;
      this.__fullH = ih;
      this.__capped = capped;
    }

    getContext(type: string, options?: any): any {
      if (type !== '2d') {
        return super.getContext(type as any, options as any) as any;
      }
      if (this.__ctx) return this.__ctx;
      const ctx = super.getContext('2d', options as any) as any;
      if (!ctx) return ctx;

      if (!this.__capped) {
        // Kapalı tuval: %100 native, tek satır ek yük yok.
        this.__ctx = ctx;
        return ctx;
      }

      const canvas = this;
      const nativePut = ctx.putImageData.bind(ctx);
      ctx.putImageData = (src: ImageData, dx = 0, dy = 0, ...rest: number[]) => {
        try {
          const cw = canvas.width as number;   // cap'li gerçek tuval
          const ch = canvas.height as number;
          const fw = canvas.__fullW;
          const fh = canvas.__fullH;
          const sw = src?.width | 0;
          const sh = src?.height | 0;
          if (!src || sw <= 0 || sh <= 0) return nativePut(src, dx, dy, ...rest);

          // HIZLI YOL: kaynak zaten tuvale tam oturuyor (veya dirty-rect var)
          if (rest.length > 0 || (sw === cw && sh === ch && dx === 0 && dy === 0)) {
            return nativePut(src, dx, dy, ...rest);
          }

          // Genel dönüşüm: pdf.js'in "tam uzay" (fw×fh) koordinatlarını
          // cap'li tuvale (cw×ch) oransal çevir. putImageData chunk'lı
          // (dy ≠ 0) yazsa bile mutlak koordinat sayesinde doğru yerleşir.
          const sxK = cw / fw;
          const syK = ch / fh;
          const dstX = Math.round(dx * sxK);
          const dstY = Math.round(dy * syK);
          const dstW = Math.max(1, Math.round(sw * sxK));
          const dstH = Math.max(1, Math.round(sh * syK));
          // Tuval sınırlarına kırp
          const x0 = Math.max(0, dstX);
          const y0 = Math.max(0, dstY);
          const x1 = Math.min(cw, dstX + dstW);
          const y1 = Math.min(ch, dstY + dstH);
          if (x1 <= x0 || y1 <= y0) return; // tamamen tuval dışı

          const outW = x1 - x0;
          const outH = y1 - y0;
          const sd = src.data;
          const out = new ImageData(outW, outH);
          const dd = out.data;
          // En-yakın-komşu örnekleme (thumbnail için yeterli; ~1M piksel max)
          for (let y = 0; y < outH; y++) {
            const gy = y + y0;
            const sy = Math.min(sh - 1, Math.max(0, Math.floor((gy - dstY) * (sh / dstH))));
            const sRow = sy * sw;
            let di = y * outW * 4;
            for (let x = 0; x < outW; x++) {
              const gx = x + x0;
              const sxI = Math.min(sw - 1, Math.max(0, Math.floor((gx - dstX) * (sw / dstW))));
              const si = (sRow + sxI) * 4;
              dd[di] = sd[si];
              dd[di + 1] = sd[si + 1];
              dd[di + 2] = sd[si + 2];
              dd[di + 3] = sd[si + 3];
              di += 4;
            }
          }
          return nativePut(out, x0, y0);
        } catch {
          // Her koşulda native'e düş: tuvali asla bozma.
          return nativePut(src, dx, dy, ...rest);
        }
      };
      this.__ctx = ctx;
      return ctx;
    }
  }

  g.OffscreenCanvas = CappedOffscreenCanvas;
}
