type FpsCallback = (fps: number, tier: 'low' | 'mid' | 'high') => void;

export class FPSMonitor {
  private frames: number[] = [];
  private writeIdx = 0;
  private frameCount = 0;
  private maxFrames = 120;
  private rafId: number | null = null;
  private callback: FpsCallback | null = null;
  private running = false;
  private _fps = 60;
  private _tier: 'low' | 'mid' | 'high' = 'high';

  start(callback: FpsCallback, intervalMs = 1000): void {
    if (this.running) return;
    this.running = true;
    this.callback = callback;
    this.frames = new Array(this.maxFrames);
    this.writeIdx = 0;
    this.frameCount = 0;
    let lastCheck = 0;
    const tick = (ts: number) => {
      if (!this.running) return;
      this.frames[this.writeIdx] = ts;
      this.writeIdx = (this.writeIdx + 1) % this.maxFrames;
      this.frameCount = Math.min(this.frameCount + 1, this.maxFrames);
      if (ts - lastCheck >= intervalMs) {
        lastCheck = ts;
        let count = 0;
        const cutoff = ts - intervalMs;
        for (let i = 0; i < this.frameCount; i++) {
          const idx = (this.writeIdx - 1 - i + this.maxFrames) % this.maxFrames;
          if (this.frames[idx] >= cutoff) count++;
          else break;
        }
        this._fps = count;
        if (this._fps <= 25) this._tier = 'low';
        else if (this._fps <= 45) this._tier = 'mid';
        else this._tier = 'high';
        this.callback?.(this._fps, this._tier);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.callback = null;
    this.frames = [];
  }

  get fps(): number { return this._fps; }
  get tier(): 'low' | 'mid' | 'high' { return this._tier; }
}

export function getMemoryPressure(): 'ok' | 'warn' | 'critical' {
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

export function getDeviceProfile(): {
  workerCount: number;
  maxConcurrent: number;
  thumbnailSize: number;
  quality: number;
  lruMax: number;
  buffer: number;
  preloadAhead: number;
  pdfBatchSize: number;
  canvasClass: 'small' | 'medium' | 'large';
  hasOffscreenCanvas: boolean;
} {
  const mem = (navigator as any).deviceMemory || 2;
  const cores = navigator.hardwareConcurrency || 2;
  const hasOffscreen = typeof OffscreenCanvas !== 'undefined';

  if (mem <= 1) {
    return {
      workerCount: 1,
      maxConcurrent: 1,
      thumbnailSize: 100,
      quality: 0.3,
      lruMax: 40,
      buffer: 2,
      preloadAhead: 1,
      pdfBatchSize: 1,
      canvasClass: 'small',
      hasOffscreenCanvas: false,
    };
  }

  if (mem <= 2 || cores <= 2) {
    return {
      workerCount: 2,
      maxConcurrent: 2,
      thumbnailSize: 160,
      quality: 0.55,
      lruMax: 120,
      buffer: 2,
      preloadAhead: 2,
      pdfBatchSize: 1,
      canvasClass: 'small',
      hasOffscreenCanvas: true,
    };
  }

  if (mem <= 3 || cores <= 4) {
    return {
      workerCount: 3,
      maxConcurrent: 2,
      thumbnailSize: 170,
      quality: 0.6,
      lruMax: 150,
      buffer: 3,
      preloadAhead: 2,
      pdfBatchSize: 2,
      canvasClass: 'medium',
      hasOffscreenCanvas: true,
    };
  }

  if (mem <= 4) {
    return {
      workerCount: 4,
      maxConcurrent: 3,
      thumbnailSize: 190,
      quality: 0.7,
      lruMax: 180,
      buffer: 3,
      preloadAhead: 3,
      pdfBatchSize: 2,
      canvasClass: 'medium',
      hasOffscreenCanvas: true,
    };
  }

  if (mem <= 6) {
    return {
      workerCount: Math.min(cores, 5),
      maxConcurrent: 3,
      thumbnailSize: 210,
      quality: 0.75,
      lruMax: 200,
      buffer: 4,
      preloadAhead: 4,
      pdfBatchSize: 3,
      canvasClass: 'large',
      hasOffscreenCanvas: true,
    };
  }

  return {
    workerCount: Math.min(cores, 6),
    maxConcurrent: 4,
    thumbnailSize: 220,
    quality: 0.8,
    lruMax: 250,
    buffer: 5,
    preloadAhead: 5,
    pdfBatchSize: 3,
    canvasClass: 'large',
    hasOffscreenCanvas: true,
  };
}
