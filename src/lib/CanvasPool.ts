interface CanvasEntry {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  inUse: boolean;
}

export class CanvasPool {
  private pool: CanvasEntry[] = [];
  private sizeClass: 'small' | 'medium' | 'large';

  constructor(sizeClass: 'small' | 'medium' | 'large' = 'medium') {
    this.sizeClass = sizeClass;
  }

  private getDimensions(): { w: number; h: number } {
    switch (this.sizeClass) {
      case 'small': return { w: 100, h: 120 };
      case 'medium': return { w: 200, h: 240 };
      case 'large': return { w: 280, h: 336 };
    }
  }

  acquire(w?: number, h?: number): HTMLCanvasElement {
    const targetW = w || this.getDimensions().w;
    const targetH = h || this.getDimensions().h;

    for (const entry of this.pool) {
      if (!entry.inUse && entry.width >= targetW && entry.height >= targetH) {
        entry.inUse = true;
        entry.canvas.width = targetW;
        entry.canvas.height = targetH;
        const ctx = entry.ctx;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        return entry.canvas;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    this.pool.push({ canvas, ctx, width: targetW, height: targetH, inUse: true });
    while (this.pool.length > 4) {
      const oldest = this.pool.find(e => !e.inUse);
      if (oldest) { this.pool.splice(this.pool.indexOf(oldest), 1); } else break;
    }
    return canvas;
  }

  release(canvas: HTMLCanvasElement): void {
    const entry = this.pool.find(e => e.canvas === canvas);
    if (entry) {
      entry.inUse = false;
      canvas.width = entry.width;
      canvas.height = entry.height;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, entry.width, entry.height);
    }
  }

  releaseAll(): void {
    for (const entry of this.pool) {
      entry.inUse = false;
      const ctx = entry.ctx;
      ctx.clearRect(0, 0, entry.width, entry.height);
    }
  }

  setSizeClass(sizeClass: 'small' | 'medium' | 'large'): void {
    if (this.sizeClass === sizeClass) return;
    this.sizeClass = sizeClass;
    this.pool.forEach(e => {
      const canvas = e.canvas;
      const ctx = canvas.getContext('2d')!;
      e.inUse = false;
    });
    this.pool = [];
  }

  get activeCount(): number {
    return this.pool.filter(e => e.inUse).length;
  }

  get totalCount(): number {
    return this.pool.length;
  }
}
