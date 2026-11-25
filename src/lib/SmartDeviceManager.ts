import { getMemoryPressure } from './FPSMonitor';

export type DeviceTier = 'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S4+' | 'S5';
export type MemoryLevel = 'ok' | 'warning' | 'critical' | 'emergency';

export interface DeviceSettings {
  tier: DeviceTier;
  ram: number;
  cores: number;
  chunkSize: number;
  maxFileSize: number;
  maxTotalFileSizeMB?: number;
  maxFileCount: number;
  thumbnailSize: number;
  quality: number;
  maxConcurrent: number;
  canvasPool: number;
  lruMax: number;
  workerCount: number;
  preloadAhead: number;
  parallelWorkers: number;
  batterySaving: boolean;
  memoryLevel: MemoryLevel;
  isMobile: boolean;
  isTablet: boolean;
}

type SettingsCallback = (settings: DeviceSettings) => void;
type MemoryCallback = (level: MemoryLevel) => void;

const TIER_CONFIGS: Record<DeviceTier, {
  ramMin: number;
  coresMin: number;
  chunkSize: number;
  thumbnailSize: number;
  quality: number;
  maxConcurrent: number;
  canvasPool: number;
  lruMax: number;
  workerCount: number;
  preloadAhead: number;
  parallelWorkers: number;
}> = {
  S0: {
    ramMin: 8, coresMin: 6,
    chunkSize: 300, thumbnailSize: 220, quality: 0.8,
    maxConcurrent: 4, canvasPool: 6, lruMax: 250,
    workerCount: 6, preloadAhead: 5, parallelWorkers: 3,
  },
  S1: {
    ramMin: 6, coresMin: 4,
    chunkSize: 250, thumbnailSize: 210, quality: 0.75,
    maxConcurrent: 3, canvasPool: 5, lruMax: 200,
    workerCount: 5, preloadAhead: 4, parallelWorkers: 3,
  },
  S2: {
    ramMin: 4, coresMin: 4,
    chunkSize: 200, thumbnailSize: 190, quality: 0.7,
    maxConcurrent: 3, canvasPool: 4, lruMax: 180,
    workerCount: 4, preloadAhead: 3, parallelWorkers: 2,
  },
  S3: {
    ramMin: 3, coresMin: 2,
    chunkSize: 150, thumbnailSize: 170, quality: 0.6,
    maxConcurrent: 2, canvasPool: 3, lruMax: 150,
    workerCount: 3, preloadAhead: 2, parallelWorkers: 2,
  },
  S4: {
    ramMin: 2, coresMin: 2,
    chunkSize: 100, thumbnailSize: 160, quality: 0.55,
    maxConcurrent: 2, canvasPool: 3, lruMax: 120,
    workerCount: 2, preloadAhead: 2, parallelWorkers: 1,
  },
  'S4+': {
    ramMin: 1, coresMin: 2,
    chunkSize: 50, thumbnailSize: 140, quality: 0.45,
    maxConcurrent: 1, canvasPool: 2, lruMax: 80,
    workerCount: 1, preloadAhead: 2, parallelWorkers: 1,
  },
  S5: {
    ramMin: 0, coresMin: 1,
    chunkSize: 25, thumbnailSize: 100, quality: 0.3,
    maxConcurrent: 1, canvasPool: 2, lruMax: 40,
    workerCount: 1, preloadAhead: 1, parallelWorkers: 1,
  },
};

class SmartDeviceManager {
  private settings: DeviceSettings;
  private callbacks: SettingsCallback[] = [];
  private memoryCallbacks: MemoryCallback[] = [];
  private monitorInterval: ReturnType<typeof setInterval> | null = null;
  private battery: any = null;
  private currentTier: DeviceTier;
  private downgraded = false;
  private fps = 60;
  private fpsTier: 'low' | 'mid' | 'high' = 'high';
  private memoryLevel: MemoryLevel = 'ok';
  private sessionKey = 'pdfore_device_session';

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
        // ÇÖKME HAFIZASI → ADET KOTASI YOK (kaldırıldı).
        // Eski davranış: son çökmede dosya sayısı ×0.8 kalıcı tavana dönüşüyordu
        // (ör. 4 dosyada RangeError → ömür boyu max 3 dosya). Bu, kullanıcı
        // çöktükçe kotaların küçüldüğü kısır döngüydü. Artık tek yasa BAYT
        // BÜTÇESİ'dir (maxTotalFileSizeMB); dosya sayısı fold motor için önemsiz.
        //
        // ÇÖKME SONRASI OTOMATİK KÜÇÜLME (eski hata düzeltildi): eskiden
        // lastCrashRam kaydediliyordu ama değer HER ZAMAN mevcut ram'in aynısıydı
        // → `lastCrashRam < ram` koşulu asla doğru olmuyordu → çökme hafızası
        // fiilen ölüydü. Artık TIER kaydedilir: çökme tazeyse (<24sa) ve mevcut
        // kademe çökme kademesinde/y üstündeyse BİR ALT kademeye inilir.
        // 5 üst üste başarılı işlemden sonra çökme hafızası silinir (recordSuccess).
        const allTiers: DeviceTier[] = ['S0', 'S1', 'S2', 'S3', 'S4', 'S4+', 'S5'];
        const crashTier = parsed.lastCrashTier;
        const taze = typeof parsed.timestamp === 'number' && (Date.now() - parsed.timestamp) < 24 * 60 * 60 * 1000;
        if (taze && typeof crashTier === 'string' && (allTiers as string[]).includes(crashTier)) {
          const crashIdx = allTiers.indexOf(crashTier as DeviceTier);
          const curIdx = allTiers.indexOf(this.currentTier);
          if (curIdx !== -1 && curIdx <= crashIdx) {
            const nextTier = allTiers[Math.min(crashIdx + 1, allTiers.length - 1)];
            this.currentTier = nextTier;
            this.settings = this.buildSettings(nextTier, this.settings.ram, this.settings.cores);
          }
        }
      }
    } catch {}
  }

  // ─── AKILLI ÇÖKME KAPISI ───────────────────────────────────────────────
  // Eski hata: catch'e DÜŞEN HER HATA (ağ, zaman aşımı, sunucu 500, iptal)
  // "çökme" sayılıyordu → tek masum hata 24 saat boyunca limit düşürüyordu.
  // Artık 3 yasa var:
  //   1) Sadece GERÇEK bellek hatası sayılır (diğerleri hiç kayıt açmaz).
  //   2) 1 saat içinde ÜST ÜSTE 2. bellek hatası gelirse kayıt açılır
  //      (ilk hata sadece not edilir, limit değişmez).
  //   3) 3 başarılı işlem → çökme hafızası tamamen silinir.
  private isMemoryError(message?: string): boolean {
    const m = String(message || '').toLowerCase();
    if (!m) return false;
    return /out of memory|allocation failed|array buffer|heap|rangeerror|invalid array length|maximum call stack|internal error|worker.*(died|killed|crash|terminat)|page.*terminat|bellek|out of memory|oom/.test(m);
  }

  recordCrash(fileCount: number, errorMessage?: string): void {
    try {
      // Yasa 1: masum hata (ağ/zaman aşımı/sunucu/iptal) → kayıt YOK.
      if (!this.isMemoryError(errorMessage)) return;

      const existing = localStorage.getItem(this.sessionKey);
      const parsed = existing ? JSON.parse(existing) : {};
      const now = Date.now();
      const ONE_HOUR = 60 * 60 * 1000;
      const pending = typeof parsed.memErrorPending === 'number' ? parsed.memErrorPending : 0;

      if (pending && now - pending < ONE_HOUR) {
        // Yasa 2: üst üste 2. bellek hatası → GERÇEK kayıt açılır.
        const data = {
          lastCrashFiles: fileCount,
          lastCrashRam: this.settings.ram,
          lastCrashTier: this.currentTier, // çökmenin kademesi — geri yükleme bundan okunur
          timestamp: now,
        };
        localStorage.setItem(this.sessionKey, JSON.stringify(data));
      } else {
        // İlk bellek hatası → sadece not, limit DEĞİŞMEZ.
        parsed.memErrorPending = now;
        localStorage.setItem(this.sessionKey, JSON.stringify(parsed));
      }
    } catch {}
  }

  recordSuccess(fileCount: number): void {
    try {
      const existing = localStorage.getItem(this.sessionKey);
      const parsed = existing ? JSON.parse(existing) : {};
      parsed.lastSuccess = Math.max(parsed.lastSuccess || 0, fileCount);
      parsed.consecutiveSuccesses = (parsed.consecutiveSuccesses || 0) + 1;
      delete parsed.memErrorPending; // başarılı işlem → hata serisi sıfırlanır
      if (parsed.consecutiveSuccesses >= 3) {
        parsed.lastCrashFiles = 0;
        delete parsed.lastCrashTier; // 3 başarılı → çökme hafızası silinir, kademeler normale döner
        parsed.consecutiveSuccesses = 0;
      }
      localStorage.setItem(this.sessionKey, JSON.stringify(parsed));
    } catch {}
  }

  private detectRam(): number {
    const reportedRam = (navigator as any).deviceMemory;
    let ram = reportedRam;
    // Chrome Android'de deviceMemory GİZLİLİK için bilerek AŞAĞI yuvarlanır:
    // 4GB'lık A50 gibi 8 çekirdekli bir telefon "2" raporlayabilir → sistem
    // onu en düşük (S4, 80MB) kademesine düşürüyordu. Çekirdek sayısına göre
    // RAM'e GERÇEKÇİ TABAN koy: 8 çekirdek ≈ ≥4GB, 6 çekirdek ≈ ≥3GB. PC bu
    // yolu kullanmaz (SmartPCManager ayrı) — sadece mobil/tablet etkilenir.
    const cores = (navigator as any).hardwareConcurrency || 0;
    if (typeof ram !== 'number' || ram <= 0) {
      if (this.isIOS()) ram = 3;
      else ram = cores >= 8 ? 4 : cores >= 6 ? 3 : 2;
    }
    // 1GB veya altı cihazlarda (deviceMemory <= 1) çekirdek sayısına göre RAM'i şişirme
    if (typeof reportedRam === 'number' && reportedRam > 0 && reportedRam <= 1) {
      return reportedRam;
    }
    if (cores >= 8 && ram < 4) ram = 4;
    else if (cores >= 6 && ram < 3) ram = 3;
    return ram;
  }

  private detectCores(): number {
    return navigator.hardwareConcurrency || 2;
  }

  private isIOS(): boolean {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
  }

  private classifyTier(ram: number, cores: number): DeviceTier {
    if (ram >= 8 && cores >= 6) return 'S0';
    if (ram >= 6 && cores >= 4) return 'S1';
    if (ram >= 4 && cores >= 4) return 'S2';
    if (ram >= 3 && cores >= 2) return 'S3';
    if (ram >= 2 && cores >= 2) return 'S4';
    if (ram >= 1 && cores >= 2) return 'S4+';
    return 'S5';
  }

  private buildSettings(tier: DeviceTier, ram: number, cores: number): DeviceSettings {
    const cfg = TIER_CONFIGS[tier];
    const isMobile = this.isMobile();
    const isTablet = this.isTablet();

    let maxSingleMB = 1024;
    let maxTotalMB = 2048;
    // ADET KOTASI YOK — gerçek yasa BAYT BÜTÇESİ. (Fold motor sayesinde tepe
    // bellek dosya sayısına değil, en büyük dosyaya + çıktıya bağlıdır.)
    let maxFileCount = 20000;

    if (isMobile || isTablet) {
      if (tier === 'S5') {
        maxSingleMB = 25;
        maxTotalMB = 50;
      } else if (tier === 'S4+') {
        maxSingleMB = 40;
        maxTotalMB = 80;
      } else if (tier === 'S4') {
        maxSingleMB = 80;
        maxTotalMB = 150;
      } else if (tier === 'S3') {
        maxSingleMB = 100;
        maxTotalMB = 200;
      } else if (tier === 'S2') {
        maxSingleMB = 150;
        maxTotalMB = 300;
      } else if (tier === 'S1') {
        maxSingleMB = 200;
        maxTotalMB = 400;
      } else {
        // S0 (High-end mobile/tablet 8GB+)
        maxSingleMB = 250;
        maxTotalMB = 500;
      }
      maxFileCount = 5000;
    } else {
      if (ram <= 4) {
        maxSingleMB = 300;
        maxTotalMB = 600;
        maxFileCount = 10000;
      } else if (ram <= 8) {
        maxSingleMB = 500;
        maxTotalMB = 1200;
        maxFileCount = 15000;
      } else {
        maxSingleMB = 1024;
        maxTotalMB = 4096;
        maxFileCount = 20000;
      }
    }

    return {
      tier,
      ram,
      cores,
      chunkSize: isMobile ? Math.floor(cfg.chunkSize * 0.8) : cfg.chunkSize,
      maxFileSize: maxSingleMB * 1024 * 1024,
      maxTotalFileSizeMB: maxTotalMB,
      maxFileCount,
      thumbnailSize: cfg.thumbnailSize,
      quality: cfg.quality,
      maxConcurrent: cfg.maxConcurrent,
      canvasPool: cfg.canvasPool,
      lruMax: cfg.lruMax,
      workerCount: cfg.workerCount,
      preloadAhead: cfg.preloadAhead,
      parallelWorkers: cfg.parallelWorkers,
      batterySaving: false,
      memoryLevel: 'ok' as MemoryLevel,
      isMobile,
      isTablet,
    };
  }

  // ─── TEK DOĞRULUK KAYNAĞI: CİHAZ TİPİ (bayt bütçesi / performans için) ───
  // Bu iki metod BYTE BÜTÇESİ ve worker tier'ını belirler. Pencere genişliğinden
  // bağımsız, cihazın KENDİSİNE (UA + dokunma) bakar — masaüstünde pencere
  // daraltınca mobil bütçesine düşmesin.
  private hasTouch(): boolean {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
  }

  private isTabletUA(): boolean {
    const ua = navigator.userAgent;
    return /iPad/.test(ua) ||
      (/Android/.test(ua) && !/Mobile/.test(ua)) ||
      (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
  }

  isMobile(): boolean {
    if (typeof window === 'undefined') return false;
    // Telefon = UA'sında mobil işareti var VEYA dokunmatik + dar ekran.
    const uaMobile = /iPhone|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      (/Android/.test(navigator.userAgent) && /Mobile/.test(navigator.userAgent));
    return uaMobile || window.innerWidth <= 768;
  }

  isTablet(): boolean {
    if (typeof window === 'undefined') return false;
    // Tablet = tablet UA'sı VEYA (dokunmatik + 769-1200 arası ekran).
    return this.isTabletUA() || (this.hasTouch() && window.innerWidth > 768 && window.innerWidth <= 1200);
  }

  // ─── TEK DOĞRULUK KAYNAĞI: GÖRÜNÜM (hangi grid / hangi render yolu) ───
  // Bu, EKRAN GENİŞLİĞİNE bakar ve ToolView/Workspace'teki 4 farklı kuralın
  // yerine geçer. hydration için ilk kare PC (false/false) döner, gerçek ölçüm
  // useEffect içinde alınır.
  detectViewport(): { isMobile: boolean; isTablet: boolean } {
    if (typeof window === 'undefined') return { isMobile: false, isTablet: false };
    const w = window.innerWidth;
    const touch = this.hasTouch();
    const tabletUA = this.isTabletUA();

    if (w <= 768) {
      // Telefon genişliği → mobil grid (worker yolu).
      return { isMobile: true, isTablet: false };
    }
    if (w <= 1200) {
      // 769-1200: gerçek dokunmatik/tablet cihazsa TABLET grid, değilse
      // daraltılmış masaüstü → PC grid (hızlı worker yolu). Eski hata: PC
      // penceresi daralınca tablet sayılıp ana thread render'a düşüyordu.
      return { isMobile: false, isTablet: touch || tabletUA };
    }
    // >1200: masaüstü. Nadir büyük tablet (iPad Pro yatay ~1366) hariç.
    if (tabletUA && touch && w <= 1400) {
      return { isMobile: false, isTablet: true };
    }
    return { isMobile: false, isTablet: false };
  }

  canAcceptFiles(newFiles: File[], currentFiles: File[] = []): { ok: boolean; reason?: string; code?: string; params?: any } {
    const isMob = this.isMobile() || this.isTablet();
    const ram = this.settings.ram;
    const maxSingleMB = Math.round(this.settings.maxFileSize / (1024 * 1024));
    const maxTotalMB = this.settings.maxTotalFileSizeMB || (isMob ? 150 : 1024);
    const maxCount = this.settings.maxFileCount;

    const totalCount = currentFiles.length + newFiles.length;
    if (totalCount > maxCount) {
      return {
        ok: false,
        code: 'maxCountExceeded',
        params: { maxCount, currentCount: totalCount },
        reason: `En fazla ${maxCount} dosya yükleyebilirsiniz. Şu an ${totalCount} dosya var.`
      };
    }

    for (const f of newFiles) {
      if (f.size > this.settings.maxFileSize) {
        return {
          ok: false,
          code: 'fileSizeExceeded',
          params: { fileName: f.name, maxMB: maxSingleMB },
          reason: `${f.name} boyutu limiti aşıyor. (Maksimum: ${maxSingleMB} MB)`
        };
      }
    }

    let currentBytes = 0;
    for (const f of currentFiles) currentBytes += f.size;
    let newBytes = 0;
    for (const f of newFiles) newBytes += f.size;
    const combinedBytes = currentBytes + newBytes;
    const combinedMB = Math.round(combinedBytes / (1024 * 1024));

    if (combinedBytes > maxTotalMB * 1024 * 1024) {
      if (isMob) {
        return {
          ok: false,
          code: 'lowMemoryMobileLimit',
          params: { maxMB: maxTotalMB, currentMB: combinedMB },
          reason: `Cihazınızın donmasını ve çökmesini önlemek için bu cihazda maksimum ${maxTotalMB} MB dosya işlenebilir. (Seçilen: ${combinedMB} MB)`
        };
      } else {
        return {
          ok: false,
          code: 'pcRamLimitExceeded',
          params: { maxMB: maxTotalMB, ram, totalMB: combinedMB },
          reason: `Maksimum ${maxTotalMB} MB dosya yükleyebilirsiniz (Cihaz RAM: ${ram} GB). Seçilen dosyalar: ${combinedMB} MB`
        };
      }
    }

    return { ok: true };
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

  private fpsLowCount = 0;

  reportFps(fps: number, tier: 'low' | 'mid' | 'high'): void {
    this.fps = fps;
    this.fpsTier = tier;

    if (tier === 'low') {
      this.fpsLowCount++;
      if (this.fpsLowCount >= 3 && !this.downgraded && !this.settings.batterySaving) {
        this.downgrade();
      }
    } else if (tier === 'mid') {
      this.fpsLowCount = Math.max(0, this.fpsLowCount - 1);
    } else if (tier === 'high') {
      this.fpsLowCount = 0;
      if (this.downgraded && !this.settings.batterySaving) {
        this.upgrade();
      }
    }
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
    let newLevel: MemoryLevel = 'ok';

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

    const base = TIER_CONFIGS[this.currentTier];
    this.settings = {
      ...this.settings,
      thumbnailSize: Math.max(80, Math.floor(base.thumbnailSize * 0.5)),
      quality: Math.max(0.2, base.quality * 0.5),
      maxConcurrent: Math.max(1, Math.floor(base.maxConcurrent * 0.5)),
      canvasPool: base.canvasPool,
      lruMax: Math.max(10, Math.floor(base.lruMax * 0.5)),
      chunkSize: Math.max(10, Math.floor(base.chunkSize * 0.5)),
      preloadAhead: Math.max(1, Math.floor(base.preloadAhead * 0.5)),
    };
    this.notifyCallbacks();
  }

  private emergencyMode(): void {
    this.downgraded = true;
    const base = TIER_CONFIGS[this.currentTier];
    this.settings = {
      ...this.settings,
      thumbnailSize: 60,
      quality: 0.2,
      maxConcurrent: 1,
      canvasPool: Math.max(1, base.canvasPool),
      lruMax: 5,
      chunkSize: 5,
      preloadAhead: 0,
      workerCount: Math.max(1, base.workerCount),
    };
    this.notifyCallbacks();
  }

  private upgrade(): void {
    this.downgraded = false;
    this.settings = this.buildSettings(
      this.currentTier,
      this.settings.ram,
      this.settings.cores
    );
    this.notifyCallbacks();
  }

  private applyBatterySaving(): void {
    this.settings = {
      ...this.settings,
      thumbnailSize: Math.max(80, Math.floor(this.settings.thumbnailSize * 0.6)),
      quality: Math.max(0.2, this.settings.quality * 0.6),
      maxConcurrent: 1,
      canvasPool: this.settings.canvasPool,
      chunkSize: Math.max(10, Math.floor(this.settings.chunkSize * 0.5)),
      preloadAhead: 0,
    };
  }

  private restoreFromBatterySaving(): void {
    const base = TIER_CONFIGS[this.currentTier];
    this.settings = {
      ...this.settings,
      thumbnailSize: base.thumbnailSize,
      quality: base.quality,
      maxConcurrent: base.maxConcurrent,
      canvasPool: base.canvasPool,
      workerCount: base.workerCount,
      chunkSize: base.chunkSize,
      preloadAhead: base.preloadAhead,
      batterySaving: false,
    };
  }

  onSettingsChange(callback: SettingsCallback): () => void {
    this.callbacks.push(callback);
    return () => {
      this.callbacks = this.callbacks.filter(cb => cb !== callback);
    };
  }

  onMemoryChange(callback: MemoryCallback): () => void {
    this.memoryCallbacks.push(callback);
    return () => {
      this.memoryCallbacks = this.memoryCallbacks.filter(cb => cb !== callback);
    };
  }

  private notifyCallbacks(): void {
    for (const cb of this.callbacks) {
      try { cb(this.settings); } catch {}
    }
  }

  private notifyMemoryCallbacks(level: MemoryLevel): void {
    for (const cb of this.memoryCallbacks) {
      try { cb(level); } catch {}
    }
  }

  getSettings(): DeviceSettings {
    return { ...this.settings };
  }

  getTier(): DeviceTier {
    return this.currentTier;
  }

  getMemoryPressure(): 'ok' | 'warn' | 'critical' {
    return getMemoryPressure();
  }

  getFps(): number {
    return this.fps;
  }

  getFpsTier(): 'low' | 'mid' | 'high' {
    return this.fpsTier;
  }

  adjustChunkSize(memoryRatio: number): number {
    let size = this.settings.chunkSize;
    if (memoryRatio > 0.75) {
      size = Math.max(10, Math.floor(size * 0.5));
    } else if (memoryRatio < 0.35) {
      size = Math.min(300, Math.floor(size * 1.5));
    }
    return size;
  }

  isLowEndDevice(): boolean {
    return this.currentTier === 'S4' || this.currentTier === 'S4+' || this.currentTier === 'S5';
  }

  isHighEndDevice(): boolean {
    return this.currentTier === 'S0' || this.currentTier === 'S1';
  }
}

let _instance: SmartDeviceManager | null = null;

export function getSmartDeviceManager(): SmartDeviceManager {
  if (!_instance) {
    _instance = new SmartDeviceManager();
  }
  return _instance;
}
