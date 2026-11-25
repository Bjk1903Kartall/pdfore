// ═══════════════════════════════════════════════════════════════
// iOS SİSTEMİ — KAPASİTE TESPİTİ (feature detection)
// YENİ DOSYA — mevcut hiçbir sisteme dokunmaz.
//
// Kural: asla userAgent/CIHAZ TAHMİNİ yok. Yalnızca "bu API
// çalışıyor mu?" PROBE edilir. Böylece tüm iOS sürümleri ve tüm
// iPhone/iPad modelleri AYNI kodla çalışır.
// ═══════════════════════════════════════════════════════════════

export interface IosCapabilities {
  offscreenCanvas: boolean;
  transferToImageBitmap: boolean;
  createImageBitmap: boolean;
  createImageBitmapResize: boolean;
  toBlob: boolean;
}

export function detectCapabilities(): IosCapabilities {
  const hasOffscreen = typeof OffscreenCanvas === 'function';
  const hasTransfer =
    hasOffscreen && typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function';
  const hasCreate = typeof createImageBitmap === 'function';
  const hasToBlob =
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.toBlob === 'function';

  return {
    offscreenCanvas: hasOffscreen,
    transferToImageBitmap: hasTransfer,
    createImageBitmap: hasCreate,
    createImageBitmapResize: false, // probeResizeOptions() doldurur
    toBlob: hasToBlob,
  };
}

// 1×1 geçerli PNG (bilinen iyi baytlar)
const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let resizeProbePromise: Promise<boolean> | null = null;

/**
 * createImageBitmap'ın resize seçeneklerini (resizeWidth/resizeQuality)
 * gerçekten destekleyip desteklemediğini bir kez ölçer. Sonuç önbelleğe
 * alınır. Desteklenmiyorsa sistem küçültmeyi kendi çizer — hata değil.
 */
export function probeResizeOptions(): Promise<boolean> {
  if (resizeProbePromise) return resizeProbePromise;
  resizeProbePromise = (async () => {
    if (typeof createImageBitmap !== 'function') return false;
    try {
      const res = await fetch(PNG_1X1);
      const blob = await res.blob();
      const bmp = await createImageBitmap(blob, {
        resizeWidth: 2,
        resizeQuality: 'low',
      } as any);
      const ok = bmp.width === 2;
      if (typeof (bmp as any).close === 'function') (bmp as any).close();
      return ok;
    } catch {
      return false;
    }
  })();
  return resizeProbePromise;
}
