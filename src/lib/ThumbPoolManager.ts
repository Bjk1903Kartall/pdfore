import { getSmartDeviceManager } from './SmartDeviceManager';
import { getPdfjs } from './pdfjs';

export class ThumbPoolManager {
  private destroyed = false;
  private docCache = new Map<string, any>();

  constructor() {}

  private get profile() {
    const s = getSmartDeviceManager().getSettings();
    return {
      thumbnailSize: s.thumbnailSize,
      quality: s.quality,
      maxConcurrent: s.maxConcurrent,
      lruMax: s.lruMax,
      buffer: s.preloadAhead + 1,
      preloadAhead: s.preloadAhead,
    };
  }

  get workerMode(): boolean { return false; }
  get workerCount(): number { return 0; }
  get activeRenders(): number { return 0; }

  async getNumPages(
    fileData: ArrayBuffer,
    docKey: string,
    _timeoutMs = 15000
  ): Promise<number> {
    if (this.destroyed) return 0;
    try {
      let doc = this.docCache.get(docKey);
      if (!doc) {
        const ram = (navigator as any).deviceMemory || 2;
        const maxCacheSize = ram <= 2 ? 1 : 3;
        if (this.docCache.size >= maxCacheSize) {
          const firstKey = this.docCache.keys().next().value;
          if (firstKey !== undefined) {
            const oldDoc = this.docCache.get(firstKey);
            if (oldDoc) {
              try { oldDoc.destroy(); } catch {}
            }
            this.docCache.delete(firstKey);
          }
        }
        const pdfjs = await getPdfjs();
        const data = new Uint8Array(fileData);
        doc = await pdfjs.getDocument({
          data,
          useSystemFonts: true,
          disableFontFace: true,
          rangeChunkSize: 65536,
          disableAutoFetch: true,
          standardFontDataUrl: "/standard_fonts/",
          cMapUrl: "/cmaps/",
        }).promise;
        this.docCache.set(docKey, doc);
      }
      return doc.numPages;
    } catch (e) {
      console.error('ThumbPoolManager getNumPages error:', e);
      return 0;
    }
  }

  async renderPage(
    fileData: ArrayBuffer,
    pageIndex: number,
    docKey: string,
    maxWidth: number,
    quality: number,
    _timeoutMs = 5000
  ): Promise<Blob | null> {
    if (this.destroyed) return null;
    let page: any = null;
    let doc: any = null;
    let canvas: HTMLCanvasElement | null = null;
    try {
      doc = this.docCache.get(docKey);
      if (!doc) {
        const ram = (navigator as any).deviceMemory || 2;
        const maxCacheSize = ram <= 2 ? 1 : 3;
        if (this.docCache.size >= maxCacheSize) {
          const firstKey = this.docCache.keys().next().value;
          if (firstKey !== undefined) {
            const oldDoc = this.docCache.get(firstKey);
            if (oldDoc) {
              try { oldDoc.destroy(); } catch {}
            }
            this.docCache.delete(firstKey);
          }
        }
        const pdfjs = await getPdfjs();
        const data = new Uint8Array(fileData);
        doc = await pdfjs.getDocument({
          data,
          useSystemFonts: true,
          disableFontFace: true,
          rangeChunkSize: 65536,
          disableAutoFetch: true,
          standardFontDataUrl: "/standard_fonts/",
          cMapUrl: "/cmaps/",
        }).promise;
        this.docCache.set(docKey, doc);
      }

      page = await doc.getPage(pageIndex + 1);
      const nat = page.getViewport({ scale: 1 });
      const sc = Math.min(maxWidth / nat.width, maxWidth / nat.height);
      const vp = page.getViewport({ scale: sc });

      canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'low';

      const renderTask = page.render({ canvasContext: ctx, viewport: vp, canvas });
      await renderTask.promise;
      
      const blob = await new Promise<Blob | null>((res) => {
        if (canvas) {
          canvas.toBlob(res, 'image/jpeg', quality);
        } else {
          res(null);
        }
      });

      return blob;
    } catch (e) {
      console.error('ThumbPoolManager renderPage error:', e);
      return null;
    } finally {
      if (canvas) {
        try {
          canvas.width = 0;
          canvas.height = 0;
        } catch {}
      }
      if (page) {
        try {
          page.cleanup();
        } catch {}
      }
    }
  }

  adjustForFPS(_tier: 'low' | 'mid' | 'high'): void {
    // SmartDeviceManager already handles FPS-based adjustments
  }

  getThumbnailSize(): number { return this.profile.thumbnailSize; }
  getQuality(): number { return this.profile.quality; }
  getMaxConcurrent(): number { return this.profile.maxConcurrent; }
  getLruMax(): number { return this.profile.lruMax; }
  getBuffer(): number { return this.profile.buffer; }
  getPreloadAhead(): number { return this.profile.preloadAhead; }

  destroy(): void {
    this.destroyed = true;
    this.docCache.forEach(doc => {
      try { doc.destroy(); } catch {}
    });
    this.docCache.clear();
  }
}
