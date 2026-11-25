// ═══════════════════════════════════════════════════════════════
// iOS SİSTEMİ — pdf.js WORKER BOOTSTRAP (ES module, build gerekmez)
// YENİ DOSYA — mevcut /pdf-worker-cap.js'ye DOKUNULMAZ.
//
// 1) Promise.withResolvers polyfill  → eski iOS'ta pdf.js 5.x çökmesin
// 2) 2048px OffscreenCanvas kapağı   → dev tarama sayfaları RAM patlatmasın
// 3) /pdf.worker.min.mjs'yi yükle ve WorkerMessageHandler'ı EXPORT et
//
// NEDEN ÖNEMLİ: pdf.js gerçek worker açamazsa "sahte worker" yoluna düşer
// ve `await import(workerSrc)` → `WorkerMessageHandler` OKUR. Eksik export
// olursa undefined alır → tüm PDF açma red → sayfa sayısı 0 → hiçbir resim
// isteği gönderilmez. Bu dosya o eksiği tamamlar: pdf.js HİÇBİR Safari
// sürümünde worker açamasa bile sistem ayakta kalır.
// ═══════════════════════════════════════════════════════════════

// ── 1) Promise.withResolvers (Safari 17.4'e kadar yok) ──
if (typeof Promise !== 'undefined' && typeof Promise.withResolvers === 'undefined') {
  Promise.withResolvers = function () {
    let resolve, reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

// ── 1b) Map upsert (pdf.js 5.x: `#methodPromises.getOrInsertComputed`) ──
// Safari'de Map.prototype.getOrInsertComputed YOK → pdf.js worker
// "is not a function" atar → tüm PDF açma red. Android/PC'de özellik
// zaten var → bu blok çalışmaz.
(function () {
  const M = typeof Map !== 'undefined' ? Map.prototype : null;
  if (!M) return;
  if (typeof M.getOrInsertComputed !== 'function') {
    M.getOrInsertComputed = function (key, make) {
      if (this.has(key)) return this.get(key);
      const val = make(key);
      this.set(key, val);
      return val;
    };
  }
  if (typeof M.getOrInsert !== 'function') {
    M.getOrInsert = function (key, value) {
      if (this.has(key)) return this.get(key);
      this.set(key, value);
      return value;
    };
  }
  if (typeof M.getOrInsertAll !== 'function') {
    M.getOrInsertAll = function (key, values) {
      if (this.has(key)) return this.get(key);
      const arr = Array.from(values);
      this.set(key, arr);
      return arr;
    };
  }
})();

// ── 2) 2048px "dev görsel" kapağı ──
// Tuval kenarı 2048'ü aşarsa ORAN KORUNARAK küçük kurulur; pdf.js'in TAM
// koordinatlarla çizimi bağlam ölçeğiyle tuvale sığar, putImageData
// (transforma uymaz) elle oransal küçültülür. Tek sayfa asla 16MB'den
// büyük GPU belleği tüketmez.
const IOS_CAP_MAX_SIDE = 2048;
(function installIosOffscreenCap() {
  const g = globalThis;
  if (g.__iosCapInstalled) return;
  const Native = g.OffscreenCanvas;
  if (typeof Native !== 'function') return;
  g.__iosCapInstalled = true;

  class IosCappedOffscreenCanvas extends Native {
    constructor(w, h) {
      const iw = Math.max(1, Math.floor(Number(w) || 1));
      const ih = Math.max(1, Math.floor(Number(h) || 1));
      let cw = iw, ch = ih, s = 1;
      if (iw > IOS_CAP_MAX_SIDE || ih > IOS_CAP_MAX_SIDE) {
        s = Math.min(IOS_CAP_MAX_SIDE / iw, IOS_CAP_MAX_SIDE / ih);
        cw = Math.max(1, Math.round(iw * s));
        ch = Math.max(1, Math.round(ih * s));
      }
      super(cw, ch);
      this.__iosScale = s;
      this.__iosSrcW = iw;
      this.__iosSrcH = ih;
    }
    getContext(type, ...rest) {
      const ctx = super.getContext(type, ...rest);
      if (type === '2d' && ctx && !ctx.__iosCap && this.__iosScale !== 1) {
        ctx.__iosScale = this.__iosScale;
        // pdf.js TAM koordinatlarla çizer → bağlamı baştan ölçekle
        try { ctx.scale(this.__iosScale, this.__iosScale); } catch {}
        // putImageData transforma UYMAZ → elle oransal küçült
        const origPut = ctx.putImageData.bind(ctx);
        const scale = this.__iosScale;
        ctx.putImageData = function (data, x, y, ...rest2) {
          try {
            const cw = ctx.canvas.width, ch = ctx.canvas.height;
            if (!data) return origPut(data, x, y, ...rest2);
            if (scale === 1) return origPut(data, x, y, ...rest2);
            if (data.width <= cw && data.height <= ch) {
              return origPut(data, Math.round(x * scale), Math.round(y * scale), ...rest2);
            }
            // tam çözüm → tuvale en yakın komşu ile ölçekle
            const out = new ImageData(cw, ch);
            const sd = data.data, dd = out.data;
            const sw = data.width, sh = data.height;
            for (let yy = 0; yy < ch; yy++) {
              const sy = Math.min(sh - 1, Math.floor((yy * sh) / ch));
              const sRow = sy * sw;
              const dRow = yy * cw;
              for (let xx = 0; xx < cw; xx++) {
                const sx = Math.min(sw - 1, Math.floor((xx * sw) / cw));
                const si = (sRow + sx) * 4;
                const di = (dRow + xx) * 4;
                dd[di] = sd[si];
                dd[di + 1] = sd[si + 1];
                dd[di + 2] = sd[si + 2];
                dd[di + 3] = sd[si + 3];
              }
            }
            return origPut(out, 0, 0);
          } catch {
            return origPut(data, x, y, ...rest2);
          }
        };
        ctx.__iosCap = true;
      }
      return ctx;
    }
  }
  g.OffscreenCanvas = IosCappedOffscreenCanvas;
})();

// ── 3) worker gövdesi + export (top-level await: Safari 15+) ──
const __iosWorkerModule = await import('/pdf.worker.min.mjs');
export const WorkerMessageHandler = __iosWorkerModule.WorkerMessageHandler;
