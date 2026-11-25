import { getMemoryPressure } from './FPSMonitor';

export type PCDeviceTier = 'D1' | 'D2' | 'D3' | 'D4' | 'D5';
export type PCMemoryLevel = 'ok' | 'warning' | 'critical' | 'emergency';

export interface PCSettings {
  tier: PCDeviceTier;
  ram: number;
  cores: number;
  thumbnailSize: number;
  quality: number;
  maxConcurrent: number;
  workerCount: number;
  preloadAhead: number;
  batchSize: number;
  lruMax: number;
  buffer: number;
  memoryLevel: PCMemoryLevel;
  batterySaving: boolean;
  maxTotalFileSizeMB: number;
  maxFileCount: number;
  maxActiveThumbnails: number;
}

type PCSettingsCallback = (settings: PCSettings) => void;
type PCMemoryCallback = (level: PCMemoryLevel) => void;

const PC_TIER_CONFIGS: Record<PCDeviceTier, {
  ramMin: number;
  coresMin: number;
  thumbnailSize: number;
  quality: number;
  maxConcurrent: number;
  workerCount: number;
  preloadAhead: number;
  batchSize: number;
  lruMax: number;
  buffer: number;
  maxTotalFileSizeMB: number;
  maxFileCount: number;
  maxActiveThumbnails: number;
}> = {
  D1: {
    ramMin: 16, coresMin: 8,
    thumbnailSize: 280, quality: 0.85,
    maxConcurrent: 6, workerCount: 6, preloadAhead: 5,
    batchSize: 50, lruMax: 300, buffer: 5,
    maxTotalFileSizeMB: 4096, maxFileCount: 20000,
    maxActiveThumbnails: 300,
  },
  D2: {
    ramMin: 8, coresMin: 6,
    thumbnailSize: 240, quality: 0.75,
    maxConcurrent: 4, workerCount: 4, preloadAhead: 4,
    batchSize: 30, lruMax: 200, buffer: 4,
    maxTotalFileSizeMB: 2048, maxFileCount: 20000,
    maxActiveThumbnails: 150,
  },
  D3: {
    ramMin: 4, coresMin: 4,
    thumbnailSize: 180, quality: 0.55,
    maxConcurrent: 2, workerCount: 2, preloadAhead: 2,
    batchSize: 10, lruMax: 10, buffer: 2,
    maxTotalFileSizeMB: 1024, maxFileCount: 20000,
    maxActiveThumbnails: 80,
  },
  D4: {
    ramMin: 2, coresMin: 2,
    thumbnailSize: 140, quality: 0.4,
    maxConcurrent: 1, workerCount: 1, preloadAhead: 1,
    batchSize: 5, lruMax: 5, buffer: 1,
    maxTotalFileSizeMB: 500, maxFileCount: 20000,
    maxActiveThumbnails: 40,
  },
  D5: {
    ramMin: 0, coresMin: 1,
    thumbnailSize: 100, quality: 0.25,
    maxConcurrent: 1, workerCount: 1, preloadAhead: 1,
    batchSize: 2, lruMax: 2, buffer: 1,
    maxTotalFileSizeMB: 200, maxFileCount: 20000,
    maxActiveThumbnails: 20,
  },
};

class SmartPCManager {
  private settings: PCSettings;
  private callbacks: PCSettingsCallback[] = [];
  private memoryCallbacks: PCMemoryCallback[] = [];
  private monitorInterval: ReturnType<typeof setInterval> | null = null;
  private battery: any = null;
  private currentTier: PCDeviceTier;
  private downgraded = false;
  private fps = 60;
  private fpsTier: 'low' | 'mid' | 'high' = 'high';
  private memoryLevel: PCMemoryLevel = 'ok';
  private sessionKey = 'pdfore_pc_session';

  constructor() {
    const ram = this.detectRam();
    const cores = this.detectCores();
    const tier = this.classifyTier(ram, cores);
    this.currentTier = tier;
    this.settings = this.buildSettings(tier, ram, cores);
    this.loadSessionData();
  }

  private loadSessionData(): void {
    try {
      const data = localStorage.getItem(this.sessionKey);
      if (data) {
        const parsed = JSON.parse(data);
        // Çökme → batchSize adet zehri kaldırıldı (aynı kısır döngü:
        // çök → batch küçül → kullanıcı tekrar dene → ...). Bayt bütçesi yeterli.
        if (parsed.lastCrashRam && parsed.lastCrashRam < this.settings.ram) {
          this.currentTier = this.classifyTier(parsed.lastCrashRam, this.settings.cores);
          this.settings = this.buildSettings(this.currentTier, this.settings.ram, this.settings.cores);
        }
      }
    } catch {}
  }

  recordCrash(fileCount: number): void {
    try {
      const data = { lastCrashFiles: fileCount, lastCrashRam: this.settings.ram, timestamp: Date.now() };
      localStorage.setItem(this.sessionKey, JSON.stringify(data));
    } catch {}
  }

  recordSuccess(fileCount: number): void {
    try {
      const existing = localStorage.getItem(this.sessionKey);
      const parsed = existing ? JSON.parse(existing) : {};
      parsed.lastSuccess = Math.max(parsed.lastSuccess || 0, fileCount);
      parsed.consecutiveSuccesses = (parsed.consecutiveSuccesses || 0) + 1;
      if (parsed.consecutiveSuccesses >= 5) {
        parsed.lastCrashFiles = 0;
        parsed.consecutiveSuccesses = 0;
      }
      localStorage.setItem(this.sessionKey, JSON.stringify(parsed));
    } catch {}
  }

  private detectRam(): number {
    const ram = (navigator as any).deviceMemory;
    if (typeof ram === 'number' && ram > 0) return ram;
    try {
      if ((performance as any).memory) {
        const limit = (performance as any).memory.jsHeapSizeLimit;
        if (limit) return Math.round(limit / (1024 * 1024 * 1024));
      }
    } catch {}
    return 4;
  }

  private detectCores(): number {
    return navigator.hardwareConcurrency || 4;
  }

  private classifyTier(ram: number, cores: number): PCDeviceTier {
    if (ram >= 16 && cores >= 8) return 'D1';
    if (ram >= 8 && cores >= 6) return 'D2';
    if (ram >= 4 && cores >= 4) return 'D3';
    if (ram >= 2 && cores >= 2) return 'D4';
    return 'D5';
  }

  private buildSettings(tier: PCDeviceTier, ram: number, cores: number): PCSettings {
    const cfg = PC_TIER_CONFIGS[tier];
    return {
      tier,
      ram,
      cores,
      thumbnailSize: cfg.thumbnailSize,
      quality: cfg.quality,
      maxConcurrent: cfg.maxConcurrent,
      workerCount: cfg.workerCount,
      preloadAhead: cfg.preloadAhead,
      batchSize: cfg.batchSize,
      lruMax: cfg.lruMax,
      buffer: cfg.buffer,
      memoryLevel: 'ok' as PCMemoryLevel,
      batterySaving: false,
      maxTotalFileSizeMB: cfg.maxTotalFileSizeMB,
      maxFileCount: cfg.maxFileCount,
      maxActiveThumbnails: cfg.maxActiveThumbnails,
    };
  }

  startMonitoring(intervalMs = 5000): void {
    if (this.monitorInterval) return;
    this.monitorBattery();
    this.monitorInterval = setInterval(() => {
      this.checkMemory();
    }, intervalMs);
  }

  stopMonitoring(): void {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval);
      this.monitorInterval = null;
    }
  }

  reportFps(fps: number, tier: 'low' | 'mid' | 'high'): void {
    this.fps = fps;
    this.fpsTier = tier;
    if (tier === 'low' && !this.downgraded && !this.settings.batterySaving) {
      this.downgrade();
    } else if (tier === 'high' && this.downgraded) {
      this.upgrade();
    }
  }

  canAcceptFiles(files: File[]): { ok: boolean; reason?: string; code?: string; params?: any } {
    const maxMB = this.settings.maxTotalFileSizeMB;
    const maxCount = this.settings.maxFileCount;
    if (maxMB === 0 && maxCount === 0) return { ok: true };

    if (maxCount > 0 && files.length > maxCount) {
      return { 
        ok: false, 
        code: 'pcCountLimitExceeded',
        params: { maxCount, ram: this.settings.ram, currentCount: files.length },
        reason: `Maksimum ${maxCount} dosya yükleyebilirsiniz (RAM: ${this.settings.ram}GB). Şu an ${files.length} dosya seçtiniz.` 
      };
    }

    if (maxMB > 0) {
      let totalBytes = 0;
      for (const f of files) totalBytes += f.size;
      const totalMB = Math.round(totalBytes / (1024 * 1024));
      if (totalMB > maxMB) {
        return { 
          ok: false, 
          code: 'pcRamLimitExceeded',
          params: { maxMB, ram: this.settings.ram, totalMB },
          reason: `Maksimum ${maxMB}MB dosya yükleyebilirsiniz (RAM: ${this.settings.ram}GB). Seçilen dosyalar: ${totalMB}MB` 
        };
      }
    }

    return { ok: true };
  }

  private async monitorBattery(): Promise<void> {
    try {
      const nav = navigator as any;
      if (nav.getBattery) {
        this.battery = await nav.getBattery();
        this.battery.addEventListener('levelchange', () => this.handleBatteryChange());
        this.battery.addEventListener('chargingchange', () => this.handleBatteryChange());
      }
    } catch {}
  }

  private handleBatteryChange(): void {
    if (!this.battery) return;
    const level = this.battery.level;
    const charging = this.battery.charging;
    const wasSaving = this.settings.batterySaving;

    if (!charging && level <= 0.2) {
      this.settings = { ...this.settings, batterySaving: true };
    } else if (charging || level > 0.3) {
      this.settings = { ...this.settings, batterySaving: false };
    }

    if (this.settings.batterySaving !== wasSaving) {
      if (this.settings.batterySaving) {
        this.applyBatterySaving();
      } else {
        this.restoreFromBatterySaving();
      }
      this.notifyCallbacks();
    }
  }

  private checkMemory(): void {
    const pressure = getMemoryPressure();
    let newLevel: PCMemoryLevel = 'ok';

    if (pressure === 'critical') {
      newLevel = 'critical';
    } else if (pressure === 'warn') {
      newLevel = 'warning';
    }

    try {
      const perf = (performance as any);
      if (perf.memory) {
        const ratio = perf.memory.usedJSHeapSize / perf.memory.jsHeapSizeLimit;
        if (ratio > 0.92) newLevel = 'emergency';
        else if (ratio > 0.85) newLevel = 'critical';
        else if (ratio > 0.70) newLevel = 'warning';
      }
    } catch {}

    if (newLevel !== this.memoryLevel) {
      this.memoryLevel = newLevel;
      this.settings = { ...this.settings, memoryLevel: newLevel };
      this.notifyMemoryCallbacks(newLevel);

      if (newLevel === 'warning' && !this.downgraded) {
        this.downgrade();
      } else if (newLevel === 'emergency') {
        this.emergencyMode();
      } else if (newLevel === 'ok' && this.downgraded && !this.settings.batterySaving) {
        this.upgrade();
      }
    }
  }

  private downgrade(): void {
    if (this.downgraded) return;
    this.downgraded = true;
    const base = PC_TIER_CONFIGS[this.currentTier];
    this.settings = {
      ...this.settings,
      thumbnailSize: Math.max(80, Math.floor(base.thumbnailSize * 0.5)),
      quality: Math.max(0.15, base.quality * 0.5),
      maxConcurrent: 1,
      workerCount: 1,
      lruMax: Math.max(1, Math.floor(base.lruMax * 0.3)),
      batchSize: Math.max(1, Math.floor(base.batchSize * 0.3)),
      preloadAhead: 0,
    };
    this.notifyCallbacks();
  }

  private emergencyMode(): void {
    this.downgraded = true;
    this.settings = {
      ...this.settings,
      thumbnailSize: 80,
      quality: 0.2,
      maxConcurrent: 1,
      workerCount: 1,
      lruMax: 1,
      batchSize: 1,
      preloadAhead: 0,
    };
    this.notifyCallbacks();
  }

  private upgrade(): void {
    this.downgraded = false;
    this.settings = this.buildSettings(this.currentTier, this.settings.ram, this.settings.cores);
    this.notifyCallbacks();
  }

  private applyBatterySaving(): void {
    this.settings = {
      ...this.settings,
      thumbnailSize: Math.max(100, Math.floor(this.settings.thumbnailSize * 0.6)),
      quality: Math.max(0.2, this.settings.quality * 0.6),
      maxConcurrent: 1,
      workerCount: 1,
      batchSize: Math.max(3, Math.floor(this.settings.batchSize * 0.5)),
      preloadAhead: 0,
    };
  }

  private restoreFromBatterySaving(): void {
    const base = PC_TIER_CONFIGS[this.currentTier];
    this.settings = {
      ...this.settings,
      thumbnailSize: base.thumbnailSize,
      quality: base.quality,
      maxConcurrent: base.maxConcurrent,
      workerCount: base.workerCount,
      batchSize: base.batchSize,
      preloadAhead: base.preloadAhead,
      batterySaving: false,
    };
  }

  onSettingsChange(callback: PCSettingsCallback): () => void {
    this.callbacks.push(callback);
    return () => { this.callbacks = this.callbacks.filter(cb => cb !== callback); };
  }

  onMemoryChange(callback: PCMemoryCallback): () => void {
    this.memoryCallbacks.push(callback);
    return () => { this.memoryCallbacks = this.memoryCallbacks.filter(cb => cb !== callback); };
  }

  private notifyCallbacks(): void {
    for (const cb of this.callbacks) {
      try { cb(this.settings); } catch {}
    }
  }

  private notifyMemoryCallbacks(level: PCMemoryLevel): void {
    for (const cb of this.memoryCallbacks) {
      try { cb(level); } catch {}
    }
  }

  getSettings(): PCSettings {
    return { ...this.settings };
  }

  getTier(): PCDeviceTier {
    return this.currentTier;
  }

  getFps(): number {
    return this.fps;
  }

  getFpsTier(): 'low' | 'mid' | 'high' {
    return this.fpsTier;
  }

  isLowEndPC(): boolean {
    return this.currentTier === 'D4' || this.currentTier === 'D5';
  }

  isHighEndPC(): boolean {
    return this.currentTier === 'D1' || this.currentTier === 'D2';
  }
}

let _pcInstance: SmartPCManager | null = null;

export function getSmartPCManager(): SmartPCManager {
  if (!_pcInstance) {
    _pcInstance = new SmartPCManager();
  }
  return _pcInstance;
}
