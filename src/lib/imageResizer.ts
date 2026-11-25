/**
 * High-performance, zero-latency, off-thread image resizer
 * Designed specifically to prevent UI freezing on mobile/tablet devices
 * when loading large high-resolution camera images.
 *
 * F1 YASAKLARI: FileReader / <img src> / data-URL YOK. Çözümleme yalnızca
 * createImageBitmap (worker'da decode) + OffscreenCanvas üzerinden yapılır.
 */
export async function resizeImageAsync(file: File, maxSize: number, quality: number): Promise<Blob | null> {
  // Use createImageBitmap to decode image completely off the main thread (supported in all modern browsers)
  if (typeof createImageBitmap !== 'undefined') {
    try {
      const imgBitmap = await createImageBitmap(file);
      const { width, height } = imgBitmap;
      
      // Calculate scaled dimensions maintaining aspect ratio
      const scale = Math.min(maxSize / width, maxSize / height);
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      
      let canvas: HTMLCanvasElement;
      // Use OffscreenCanvas if supported to optimize memory and run completely off-screen
      if (typeof OffscreenCanvas !== 'undefined') {
        canvas = new OffscreenCanvas(w, h) as any;
      } else {
        canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
      }
      
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(imgBitmap, 0, 0, w, h);
        imgBitmap.close(); // Free resources immediately
        
        let blob: Blob | null = null;
        if (typeof (canvas as any).convertToBlob === 'function') {
          blob = await (canvas as any).convertToBlob({ type: 'image/jpeg', quality });
        } else {
          blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        }
        if (blob) return blob;
      }
    } catch (e) {
      // Silently falling back without warning to avoid confusing users on corrupted images
    }
  }

  // FileReader/img/data-URL yolu KALDIRILDI (yasak). Çözümlenemeyen görüntü → null.
  return null;
}
