// src/lib/polyfills.ts
if (typeof Promise !== "undefined" && typeof Promise.withResolvers === "undefined") {
  Promise.withResolvers = function() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}
var M = typeof Map !== "undefined" ? Map.prototype : null;
if (M) {
  const anyM = M;
  if (typeof anyM.getOrInsertComputed !== "function") {
    anyM.getOrInsertComputed = function(key, make) {
      if (this.has(key)) return this.get(key);
      const val = make(key);
      this.set(key, val);
      return val;
    };
  }
  if (typeof anyM.getOrInsert !== "function") {
    anyM.getOrInsert = function(key, value) {
      if (this.has(key)) return this.get(key);
      this.set(key, value);
      return value;
    };
  }
  if (typeof anyM.getOrInsertAll !== "function") {
    anyM.getOrInsertAll = function(key, values) {
      if (this.has(key)) return this.get(key);
      const arr = Array.from(values);
      this.set(key, arr);
      return arr;
    };
  }
}

// src/lib/OffscreenCap.ts
var CAP_MAX_SIDE = 2048;
function installOffscreenCap() {
  const g = globalThis;
  if (g.__offscreenCapInstalled) return;
  const Native = g.OffscreenCanvas;
  if (typeof Native !== "function") return;
  g.__offscreenCapInstalled = true;
  const capDims = (w, h) => {
    if (w <= CAP_MAX_SIDE && h <= CAP_MAX_SIDE) return [w, h, false];
    const s = Math.min(CAP_MAX_SIDE / w, CAP_MAX_SIDE / h);
    return [
      Math.max(1, Math.round(w * s)),
      Math.max(1, Math.round(h * s)),
      true
    ];
  };
  class CappedOffscreenCanvas extends Native {
    constructor(w, h) {
      const iw = Math.max(1, Math.floor(w));
      const ih = Math.max(1, Math.floor(h));
      const [cw, ch, capped] = capDims(iw, ih);
      super(cw, ch);
      this.__ctx = null;
      this.__fullW = iw;
      this.__fullH = ih;
      this.__capped = capped;
    }
    getContext(type, options) {
      if (type !== "2d") {
        return super.getContext(type, options);
      }
      if (this.__ctx) return this.__ctx;
      const ctx = super.getContext("2d", options);
      if (!ctx) return ctx;
      if (!this.__capped) {
        this.__ctx = ctx;
        return ctx;
      }
      const canvas = this;
      const nativePut = ctx.putImageData.bind(ctx);
      ctx.putImageData = (src, dx = 0, dy = 0, ...rest) => {
        try {
          const cw = canvas.width;
          const ch = canvas.height;
          const fw = canvas.__fullW;
          const fh = canvas.__fullH;
          const sw = src?.width | 0;
          const sh = src?.height | 0;
          if (!src || sw <= 0 || sh <= 0) return nativePut(src, dx, dy, ...rest);
          if (rest.length > 0 || sw === cw && sh === ch && dx === 0 && dy === 0) {
            return nativePut(src, dx, dy, ...rest);
          }
          const sxK = cw / fw;
          const syK = ch / fh;
          const dstX = Math.round(dx * sxK);
          const dstY = Math.round(dy * syK);
          const dstW = Math.max(1, Math.round(sw * sxK));
          const dstH = Math.max(1, Math.round(sh * syK));
          const x0 = Math.max(0, dstX);
          const y0 = Math.max(0, dstY);
          const x1 = Math.min(cw, dstX + dstW);
          const y1 = Math.min(ch, dstY + dstH);
          if (x1 <= x0 || y1 <= y0) return;
          const outW = x1 - x0;
          const outH = y1 - y0;
          const sd = src.data;
          const out = new ImageData(outW, outH);
          const dd = out.data;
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
          return nativePut(src, dx, dy, ...rest);
        }
      };
      this.__ctx = ctx;
      return ctx;
    }
  }
  g.OffscreenCanvas = CappedOffscreenCanvas;
}

// src/lib/offscreenCapInstall.ts
installOffscreenCap();

// src/lib/pdfWorkerCapEntry.ts
import "/pdf.worker.min.mjs";
