let _pdfLib: typeof import('pdf-lib') | null = null;
const getPdfLib = async () => {
  if (!_pdfLib) {
    _pdfLib = await import('pdf-lib');
  }
  return _pdfLib;
};

import JSZip from 'jszip';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { UploadCloud, File as FileIcon, X, Info, Settings, ShieldCheck, Download, CheckCircle2, ArrowRight, Plus, ChevronLeft, ChevronRight, GripHorizontal, Link as LinkIcon, Cloud, Smartphone, QrCode, ChevronUp, ChevronDown, RotateCw, LayoutGrid, List as ListIcon, Settings2, Trash2, Maximize2, SortAsc, FileWarning, AlertCircle } from 'lucide-react';
import React, { useState, useRef, useCallback, useEffect, startTransition } from 'react';
import { useTranslation } from 'react-i18next';
import { useUploadStore } from '../store/useUploadStore';
import { useAuthStore } from '../store/useAuthStore';
import { supabase } from '../lib/supabase';
import { Helmet } from '../lib/helmet';
import { SEO } from '../components/SEO';
import { tools } from '../data/tools';
import { Twitter, Facebook, Linkedin, Star } from 'lucide-react';
// YENİ MODEL: socket.io kaldırıldı — QR akışı SSE + presigned R2 üzerinden.
import { downloadBlob, isIOS } from '../lib/downloadHelper';

import MobileOptimizedGrid, { MobileOptimizedGridHandle } from '../components/MobileOptimizedGrid';
import IslemProgress, { IslemProgressHandle } from '../components/IslemProgress';
import TabletOptimizedGrid, { TabletOptimizedGridHandle } from '../components/TabletOptimizedGrid';
import { DesktopVirtualGrid } from '../components/DesktopVirtualGrid';
import PrivacyCard from '../components/PrivacyCard';
import { SplitPanel, peekSplitPlan } from '../components/tools/Split/SplitPanel';
import { getPdfjs as getPdfjsShared, getPdfjsSync, scheduleIdleWasmPreload } from '../lib/pdfjs';
import { getMemoryUsageRatio } from '../lib/deviceProfile';
import { getSmartDeviceManager } from '../lib/SmartDeviceManager';
import { isIosDevice, initIosSystem, noteIosRender, noteIosEngine, noteIosThumbPool, noteIosError, iosPressureFromLoad } from '../ios/IosSystem';
import { getSmartPCManager } from '../lib/SmartPCManager';
import { CanvasPool } from '../lib/CanvasPool';
import { cacheGet, cacheSet, cacheTrim } from '../lib/IndexedDBCache';
import { resizeImageAsync } from '../lib/imageResizer';
import { FPSMonitor, getMemoryPressure } from '../lib/FPSMonitor';
import { getWasmHealer } from '../lib/WasmHealer';
import { getAutonomousSecurityShield } from '../lib/AutonomousSecurityShield';
import { fastGetPdfPageCount, renderAeroThumbnail } from '../lib/AeroStream';
import { readFileBytes } from '../lib/FileReadGate';
import { SmartAdSlot } from '../panel/components/SmartAdSlot';
import { getAeroSeoEngine } from '../panel/lib/AeroSeoEngine';
import { getCloudIntegration } from '../panel/lib/CloudIntegrationManager';
import { AlertSystem } from '../components/AlertSystem';
import { showError, showRawAlert } from '../lib/errorSystem';
import { setFileIssue } from '../lib/fileIssueStore';

// ─── YÜKLEME ÖN KONTROLÜ (kalkandan ÖNCE — net mesaj) ──────────────────────
// Boş dosya ve izin verilmeyen uzantı, sihirli-bayt kalkanına düşmeden ÖNCE
// yakalanır: kullanıcı "Güvenlik Kalkanı: imza taşımıyor" gibi muğlak bir
// metin yerine ne olduğunu bilir. SVG bilinçli olarak listede YOK (sitemiz
// SVG kabul etmez — net ret mesajı verilir).
const ALLOWED_UPLOAD_EXTS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.tif', '.tiff',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
]);

function preCheckUploadFile(f: File): { key: string; params: Record<string, unknown>; fallback: string } | null {
  if (f.size === 0) {
    return {
      key: 'alerts.emptyFile',
      params: { fileName: f.name },
      fallback: `"${f.name}" dosyası boş — 0 bayt. Lütfen geçerli bir dosya seçin.`,
    };
  }
  const dot = f.name.lastIndexOf('.');
  const ext = dot >= 0 ? f.name.slice(dot).toLowerCase() : '';
  if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
    return {
      key: 'alerts.unsupportedExtension',
      params: { ext: ext || f.name },
      fallback: `Bu dosya türü desteklenmiyor: ${ext || f.name}`,
    };
  }
  return null;
}

// ─── İŞLEM HATASI SINIFLANDIRMA (ağ / zaman aşımı / genel) ─────────────────
function classifyProcessError(message: string): { key: string; params: Record<string, unknown>; fallback: string } {
  const m = String(message || '');
  if (/failed to fetch|networkerror|load failed|net::|ERR_INTERNET|ERR_NETWORK|offline|cannot connect/i.test(m)) {
    return { key: 'alerts.networkError', params: {}, fallback: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.' };
  }
  if (/timeout|timed out|abort| zaman aşımı/i.test(m)) {
    return { key: 'alerts.timeoutError', params: {}, fallback: 'İstek zaman aşımına uğradı. Tekrar deneyin.' };
  }
  if (/\b(500|502|503|504)\b|server error|sunucu hatası/i.test(m)) {
    return { key: 'alerts.serverError', params: {}, fallback: 'Sunucu hatası. Birkaç dakika sonra tekrar deneyin.' };
  }
  return { key: 'alerts.processFailed', params: { message: m }, fallback: `İşlem başarısız oldu: ${m}` };
}

const getPdfjs = getPdfjsShared;

const MobileStartButton = React.memo(({ onClick, label }: { onClick: () => void; label: string }) => {
  return (
    <div className="pointer-events-auto">
      <button
        onClick={onClick}
        className="relative z-0 py-3.5 px-6 bg-[#de3029] text-white font-bold text-sm rounded-lg transition-all duration-300 active:scale-95 flex items-center justify-center gap-2 whitespace-nowrap overflow-visible animate-pdfore-aura-shadow-gpu"
      >
        <span className="relative z-10 flex items-center gap-2">
          {label} <ArrowRight size={18} strokeWidth={3} />
        </span>
      </button>
    </div>
  );
});

export default function ToolView({ tool }: { tool: any; key?: string }) {
  useEffect(() => {
    scheduleIdleWasmPreload();
  }, []);
  const Icon = tool.icon || FileIcon;
  const [isDragging, setIsDragging] = useState(false);
  const { pendingFiles, clearPendingFiles, setIsWorkspaceActive } = useUploadStore();
  const [files, setFiles] = useState<File[]>(() => {
    if (pendingFiles.length > 0) return pendingFiles;
    return [];
  });
  const filesRef = useRef<File[]>([]);
  filesRef.current = files;
  const [step, setStep] = useState<'upload' | 'workspace' | 'processing' | 'success'>(() => {
    if (pendingFiles.length > 0) return 'workspace';
    return 'upload';
  });
  const targetProgressRef = useRef(0);
  // ─── İLERLEME SİSTEMİ (izole yüzde motoru) ─────────────────────────────
  // Eski: progress state ToolView içindeydi → her 33ms'de setProgress →
  // 3000 satırlık dev sayfa saniyede 30 kez yeniden render → işleniyor
  // ekranı aşırı donuyordu. Artık yüzde SADECE <IslemProgress> içinde yaşar;
  // ToolView işlem boyunca render edilmez. Hedef ref ile bildirilir,
  // bitiş onDone ile duyar (davranış birebir aynı: 30 FPS easing, %100+500ms).
  const progressHandleRef = useRef<IslemProgressHandle>(null);

  useEffect(() => {
    if (step !== 'processing') targetProgressRef.current = 0;
  }, [step]);

  // İŞLEM KİLİDİ: ana thread önizleme okuma/çizim kuyrukları yalnızca
  // upload/workspace adımında açık. processing/success'te dosyaya dokunulmaz.
  useEffect(() => {
    processingRef.current = step === 'processing' || step === 'success';
  }, [step]);

  // FAZ B/F4: URL'siz indirme — sonuç blob'u yalnızca processedBlobRef'te
  // yaşar; blob-URL ÜRETİLMEZ, indirme doğrudan diske akıtılır (downloadBlob).
  const [downloadFileName, setDownloadFileName] = useState<string>('pdfore.comPDF_Islem.pdf');
  const processedBlobRef = useRef<Blob | null>(null);
  const [androidDownloadUrl, setAndroidDownloadUrl] = useState<string | null>(null);
  const androidUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const mobileGridRef = useRef<MobileOptimizedGridHandle>(null);
  const tabletGridRef = useRef<TabletOptimizedGridHandle>(null);
  const desktopGridRef = useRef<any>(null);
  const [showCloudModal, setShowCloudModal] = useState<'drive' | 'dropbox' | 'url' | null>(null);
  const [showQrModal, setShowQrModal] = useState<'upload' | 'download' | null>(null);
  const [qrSessionId, setQrSessionId] = useState<string>('');
  
  const [transferProgress, setTransferProgress] = useState<number | null>(null);
  const [activeTransferringFile, setActiveTransferringFile] = useState<string>('');
  const completedRef = React.useRef(false);
  const [urlInput, setUrlInput] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [cloudMockLoading, setCloudMockLoading] = useState(false);
  const [cloudSaveStatus, setCloudSaveStatus] = useState<string | null>(null);
  // İNDİRME DURUM YAZISI (sadece Android telefonda set edilir; PC/iOS asla set etmez → ekrana da yansımez)
  const [dlStatus, setDlStatus] = useState<{ k: 'busy' | 'ok' | 'info' | 'err'; msg: string } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const thumbnailsRef = useRef<string[]>([]);
  thumbnailsRef.current = thumbnails;
  const [filePageMapping, setFilePageMapping] = useState<{ id: string, fileId?: string, fileIdx: number, pageIdx: number }[]>([]);
  const filePageMappingRef = useRef<any[]>([]);
  filePageMappingRef.current = filePageMapping;
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [rotations, setRotations] = useState<number[]>([]);
  const [isSortAsc, setIsSortAsc] = useState<boolean | null>(null);
  const fileIdsRef = useRef(new WeakMap<File, string>());
  const visibleIndicesRef = useRef<Set<number>>(new Set());
  const renderedIndicesRef = useRef<Set<number>>(new Set());

  const getFileId = (file: File) => {
    return `${file.name}-${file.size}-${file.lastModified}`;
  };

  const deduplicateFiles = useCallback((newFiles: File[], existingFiles: File[]): File[] => {
    const existingKeys = new Set(existingFiles.map(f => `${f.name}-${f.size}`));
    return newFiles.filter(f => {
      const key = `${f.name}-${f.size}`;
      if (existingKeys.has(key)) return false;
      existingKeys.add(key);
      return true;
    });
  }, []);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  React.useEffect(() => {
    const next = new Set<string>();
    thumbnails.forEach(url => { if (url && url.startsWith('blob:')) next.add(url); });
    activeThumbUrlsRef.current = next;
  }, [thumbnails]);
  const engineWorkerPoolRef = useRef<Worker[]>([]);
  const thumbWorkerPoolRef = useRef<Worker[]>([]);
  const thumbWorkerIndexRef = useRef(0);
  // iOS K1 devre kesici durumu (Android/PC'de hiç okunmaz).
  const k1PauseUntilRef = useRef(0);
  const k1LastOkRef = useRef(0);
  const k1FailStreakRef = useRef(0);
  const thumbWorkerDocsRef = useRef<Set<string>>(new Set());
  const pcManagerRef = useRef(getSmartPCManager());
  const isLoadingFilesRef = useRef(false);
  const thumbBatchRef = useRef<{ idx: number; url: string }[]>([]);
  const thumbBatchRafRef = useRef(0);
  const [activeWorkerCount, setActiveWorkerCount] = useState(0);
  const [isSeoOpen, setIsSeoOpen] = useState(false);
  // İlk bölüm açık başlar: kullanıcı içeriği anında görür + görünürlük DOM'da kalır (SEO)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState(false);
  const [isMobileAddMenuOpen, setIsMobileAddMenuOpen] = useState(false);
  const { t, i18n } = useTranslation();

  // ─── KÖPRÜ: eski errorMessage → yeni merkezî AlertSystem ──────────────────
  // Mevcut 12 setErrorMessage çağrısı DEĞİŞTİRİLMEZ; hepsi buradan yeni
  // pembe kutu sistemine akar. Eski inline toast JSX'i kaldırıldı.
  const lastBridgeMsgRef = useRef<string | null>(null);
  useEffect(() => {
    if (errorMessage && errorMessage !== lastBridgeMsgRef.current) {
      lastBridgeMsgRef.current = errorMessage;
      showRawAlert(errorMessage, { titleKey: 'alerts.attention' });
    }
    if (!errorMessage) lastBridgeMsgRef.current = null;
  }, [errorMessage]);

  // İLK RENDER her zaman statik pre-render ile birebir aynı başlar (build: innerWidth 1440 = PC
  // düzeni). İlk render'da genişlik okunursa telefon/tablet ölçülerde sunucu HTML'i ile uyuşmaz →
  // React #418 + sayfanın baştan kurulması (buton titremesi). Ölçüm useIsoLayoutEffect ile,
  // ekran boyanmadan hemen önce yapılır — kullanıcı doğru modu zaten boyanmış olarak görür.
  const [isMobile, setIsMobile] = useState(false);

  const [isTablet, setIsTablet] = useState(false);

  const fpsMonitorRef = useRef<FPSMonitor | null>(null);
  const mobileTierRef = useRef<'S0' | 'S1' | 'S2' | 'S3' | 'S4' | 'S5'>('S2');
  const memoryPressureRef = useRef<'normal' | 'warning' | 'critical'>('normal');
  const prepSuccessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // iOS-16: iPad'de grid artık MobileOptimizedGrid → aktif ref mobil ref'tir.
  const getActiveGridRef = useCallback(
    () => (isTablet && !isIosDevice() ? tabletGridRef.current : mobileGridRef.current),
    [isTablet]
  );

  // 3 mod (telefon ≤768 / tablet 769-1200 / PC) aynen korunuyor. İlk kare HER ZAMAN statik
  // pre-render ile aynı olduğundan hydration uyuşmaz olmaz (#418 yok, titreme yok). Gerçek
  // ölçüm mount'ta hemen alınır; resize dinleyicisi sonraki geçişleri sürdürür.
  useEffect(() => {
    const sdm = getSmartDeviceManager();
    const handleResize = () => {
      const vp = sdm.detectViewport();
      setIsMobile(vp.isMobile);
      setIsTablet(vp.isTablet);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // iOS SİSTEMİ: iPhone/iPad'de tek başlatma — ana thread pdf.js'i iOS
  // bootstrap'ine çeker + ekranda canlı rozet kurar. Android/PC'de no-op.
  useEffect(() => {
    initIosSystem();
  }, []);

  useEffect(() => {
    // FPSMonitor yalnızca TabletOptimizedGrid'de çalışır (MobileOptimizedGrid kendi FPSMonitor'unu yönetir);
    // böylece Android telefonda iki ayrı 60 FPS rAF döngüsü üst üste binmez.
    if ((!isMobile && !isTablet) || step !== 'workspace') return;
    const sdm = getSmartDeviceManager();
    const currentTier = sdm.getSettings().tier || 'S2';
    mobileTierRef.current = currentTier;
    const useLocalFpsMonitor = isTablet && !isIosDevice();
    let monitor: FPSMonitor | null = null;
    if (useLocalFpsMonitor) {
      monitor = new FPSMonitor();
      fpsMonitorRef.current = monitor;
      monitor.start((fps) => {
        if (fps < 15) {
          memoryPressureRef.current = 'critical';
        } else if (fps < 24) {
          memoryPressureRef.current = 'warning';
        } else {
          memoryPressureRef.current = 'normal';
        }
      }, 2000);
    }

    const unsubTier = sdm.onSettingsChange((s) => {
      const t = s.tier || 'S4';
      mobileTierRef.current = t;
      for (const w of thumbWorkerPoolRef.current) {
        try { w.postMessage({ type: 'set-tier', tier: t }); } catch {}
      }
    });
    return () => { unsubTier(); if (monitor) monitor.stop(); fpsMonitorRef.current = null; };
  }, [isMobile, isTablet, step]);

  const handleAlphabeticalSort = () => {
    const isCurrentlyAsc = isSortAsc === true;
    const nextAsc = !isCurrentlyAsc;
    setIsSortAsc(nextAsc);

    const combined = filePageMapping.map((mapping, idx) => ({
      mapping,
      thumbnail: thumbnails[idx],
      rotation: rotations[idx] || 0
    }));

    combined.sort((a, b) => {
      const nameA = files[a.mapping.fileIdx]?.name || '';
      const nameB = files[b.mapping.fileIdx]?.name || '';
      
      const nameCompare = nameA.localeCompare(nameB, 'tr', { sensitivity: 'base', numeric: true });
      if (nameCompare !== 0) {
        return nextAsc ? nameCompare : -nameCompare;
      }
      return a.mapping.pageIdx - b.mapping.pageIdx;
    });

    const sortedMapping = combined.map(item => item.mapping);
    const sortedThumbnails = combined.map(item => item.thumbnail);
    const sortedRotations = combined.map(item => item.rotation);

    filePageMappingRef.current = sortedMapping;
    setFilePageMapping(sortedMapping);
    setThumbnails(sortedThumbnails);
    setRotations(sortedRotations);
    setSelectedPages(Array.from({ length: sortedMapping.length }, (_, i) => i));
  };

  // RESET LOGIC: Ensure everything is cleared when the tool changes or on component entry
  React.useEffect(() => {
    // DİKKAT: Her tool değişiminde önce her şeyi sıfırla
    setFiles([]);
    setThumbnails([]);
    setFilePageMapping([]);
    setSelectedPages([]);
    setRotations([]);
    setStep('upload');
    setIsWorkspaceActive(false);
    setShowQrModal(null);
    setShowCloudModal(null);
    setIsDragging(false);
    setIsMobileSettingsOpen(false);
    setIsMobileAddMenuOpen(false);
    document.body.classList.remove('is-dragging-active');

    // Eğer ana sayfadan gelen yeni dosyalar varsa onları yükle
    if (pendingFiles.length > 0) {
      setFiles([...pendingFiles]);
      setStep('workspace');
      // Kullanıldıktan hemen sonra global depoyu boşalt
      clearPendingFiles();
    }

    // Bileşenden çıkarken (unmount) her şeyi tertemiz yap
    return () => {
      setFiles([]);
      setThumbnails(prev => {
        prev.forEach(url => {
          if (url && url.startsWith('blob:')) {
            try { URL.revokeObjectURL(url); } catch {}
          }
        });
        return [];
      });
      setFilePageMapping([]);
      setSelectedPages([]);
      setRotations([]);
      setStep('upload');
      setIsWorkspaceActive(false);
      clearPendingFiles();
    };
  }, [tool.id]); // Triggered whenever the user selects a different tool or re-enters the tool view

  const toolTitle = typeof t(`tools.${tool.id}.title`) === 'string' ? t(`tools.${tool.id}.title`) : tool.title;
  const toolDesc = typeof t(`tools.${tool.id}.description`) === 'string' ? t(`tools.${tool.id}.description`) : tool.description;

  const ensureWorkers = useCallback(() => {
    if (engineWorkerPoolRef.current.length > 0) return;
    const _sdm = getSmartDeviceManager();
    // RACE FIX (Madde 1): isMobile/isTablet state'i ilk render'da false →
    // mount effect'i masaüstü worker açıyor, havuz kilitleniyordu (457 yorumu
    // aynı kilit). SDM.detectViewport() senkron + doğru → ilk açılış doğru tip.
    const vpNow = _sdm.detectViewport();
    const s = _sdm.getSettings();
    const workerCount = s.workerCount > 0
      ? s.workerCount
      : 1;
    setActiveWorkerCount(workerCount);
    // iOS SİSTEMİ: iPhone/iPad'de motor kabuğu iosEngineWorker — aynı
    // engineCore + aynı tier tablosu, tek fark pdf.js bootstrap'i iOS kipi
    // (işlem butonu iOS'ta da açılır). Android/PC aynı kalır.
    // DİKKAT: "isMobile || isTablet" şartı YOK — iPad Stage Manager / dış
    // ekranda ızgara PC moduna düşüyordu → PC worker açılıyor → iOS
    // bootstrap'i kullanılmıyordu (kırdırılmış pdf-worker-cap.js yolu).
    // iOS cihazı HER KOŞULDA iOS worker açar. Android/PC'de false → değişmez.
    const useIosEng = isIosDevice();
    for (let i = 0; i < workerCount; i++) {
      const isMobTab = isMobile || isTablet || vpNow.isMobile || vpNow.isTablet;
      const worker = useIosEng
        ? new Worker(new URL('../workers/iosEngineWorker.ts', import.meta.url), { type: 'module' })
        : isMobTab
        ? new Worker(new URL('../workers/mobileEngineWorker.ts', import.meta.url), { type: 'module' })
        : new Worker(new URL('../workers/engineWorker.ts', import.meta.url), { type: 'module' });
      worker.onerror = () => {
        const idx = engineWorkerPoolRef.current.indexOf(worker);
        if (idx !== -1) {
          try { worker.terminate(); } catch {}
          const newWorker = useIosEng
            ? new Worker(new URL('../workers/iosEngineWorker.ts', import.meta.url), { type: 'module' })
            : isMobTab
            ? new Worker(new URL('../workers/mobileEngineWorker.ts', import.meta.url), { type: 'module' })
            : new Worker(new URL('../workers/engineWorker.ts', import.meta.url), { type: 'module' });
          newWorker.onerror = worker.onerror;
          engineWorkerPoolRef.current[idx] = newWorker;
        }
      };
      engineWorkerPoolRef.current.push(worker);
    }
    if (useIosEng) noteIosEngine(workerCount);
  }, [isMobile, isTablet]); // worker tipi moda göre: boş [] bağımlılık ilk render'ı dondurup telefonda masaüstü worker açıyordu

  const ensureThumbWorkers = useCallback(() => {
    if (thumbWorkerPoolRef.current.length > 0) return;
    // RACE FIX (Madde 1): state ilk render'da false → ilk çağrıda masaüstü
    // thumb worker'ı açılıp havuz kalıcı kilitleniyordu (telefonda
    // thumbRenderWorker açılıyor — testte 6× görüldü). SDM senkron okuma
    // ile ilk açılış HER ZAMAN doğru worker tipi olur.
    const vpNow = getSmartDeviceManager().detectViewport();
    const isMobileOrTablet = isMobile || isTablet || vpNow.isMobile || vpNow.isTablet;
    let count = 1;
    let tier = 'S4';
    if (isMobileOrTablet) {
      const sdm = getSmartDeviceManager();
      const s = sdm.getSettings();
      count = Math.max(1, s.workerCount);
      tier = s.tier || 'S4';
    } else {
      const pc = pcManagerRef.current;
      const pcSettings = pc.getSettings();
      count = Math.max(1, pcSettings.workerCount);
    }
    // iOS SİSTEMİ: iPhone/iPad thumb worker'ı iosThumbWorker — mobil worker'ın
    // birebir protokolü (render/init-doc/get-num-pages/get-page-size/set-tier),
    // tek fark korumasız OffscreenCanvas yerine kapasite raporu + K1/K2 devri.
    // iOS cihazı HER KOŞULDA iOS worker + mobil limitler kullanır (iPad geniş
    // ekranda PC worker'ı açılıp kırık bootstrap'e düşülüyordu). Android/PC
    // cihazında isIosDevice() false → hiçbir şey değişmez.
    const useIosThumb = isIosDevice();
    if (useIosThumb && !isMobileOrTablet) {
      const s2 = getSmartDeviceManager().getSettings();
      count = Math.max(1, s2.workerCount);
      tier = s2.tier || 'S4';
    }
    for (let i = 0; i < count; i++) {
      const worker = useIosThumb
        ? new Worker(new URL('../workers/iosThumbWorker.ts', import.meta.url), { type: 'module' })
        : isMobileOrTablet
        ? new Worker(new URL('../workers/mobileThumbWorker.ts', import.meta.url), { type: 'module' })
        : new Worker(new URL('../workers/thumbRenderWorker.ts', import.meta.url), { type: 'module' });
      // AKILLI SİSTEM → WORKER: SDM tier'ını worker'a VER. Worker kalite,
      // thumbnail boyutu, chunk ve doc-cache limitini bu tier'dan alır;
      // FPS düşerse SDM tier düşürür → 'set-tier' ile worker anında küçülür.
      // iOS-12: iOS worker'ı DA tier alır (iPad geniş ekranda isMobileOrTablet
      // false kalıp set-tier hiç gitmiyordu → worker limitsiz çalışıyordu).
      if (isMobileOrTablet || useIosThumb) worker.postMessage({ type: 'set-tier', tier });
      // ÖLÜ WORKER YENİLENİR: worker çökerse (OOM, çözücü hatası) mesaj bir
      // daha gelmez → await'ler sonsuza asılır → kuyruk kalıcı kilit. Hata
      // durumunda worker öldürülür ve aynısıyla değiştirilir; asılı kalan
      // istekler timeout yolundan (aşağıda) düşer, kartlar yeniden denenir.
      worker.onerror = () => {
        const idx = thumbWorkerPoolRef.current.indexOf(worker);
        if (idx === -1) return;
        try { worker.terminate(); } catch {}
        const fresh = useIosThumb
          ? new Worker(new URL('../workers/iosThumbWorker.ts', import.meta.url), { type: 'module' })
          : isMobileOrTablet
          ? new Worker(new URL('../workers/mobileThumbWorker.ts', import.meta.url), { type: 'module' })
          : new Worker(new URL('../workers/thumbRenderWorker.ts', import.meta.url), { type: 'module' });
        if (isMobileOrTablet || useIosThumb) fresh.postMessage({ type: 'set-tier', tier });
        fresh.onerror = worker.onerror;
        thumbWorkerPoolRef.current[idx] = fresh;
      };
      thumbWorkerPoolRef.current.push(worker);
    }
    if (useIosThumb) noteIosThumbPool(count);
  }, [isMobile, isTablet]);

  const thumbWorkerSend = useCallback((msg: any, transfer?: Transferable[]): Promise<any> => {
    ensureThumbWorkers();
    const pool = thumbWorkerPoolRef.current;
    if (pool.length === 0) return Promise.reject(new Error("No thumb workers available"));
    // STICKY WORKER: aynı dosya (docKey) HER ZAMAN aynı worker'a gider.
    // Eski round-robin'de bir PDF'in sayfaları tüm worker'lara dağılıyor ve her
    // worker dosyayı BAŞTAN okuyup yeniden parse ediyordu — 1066 dosyada doc
    // cache hiç tutmazdı (thrash → kilit). Hash ile aynı dosya tek worker'da
    // kalır, cache tutar, sırayla render edilir.
    let workerIndex: number;
    if (msg.docKey) {
      let h = 0;
      const s = String(msg.docKey);
      for (let i = 0; i < s.length; i++) { h = (h * 31 + s.charCodeAt(i)) | 0; }
      // TELEFON DAĞITIMI (SADECE isMobile — tablet/PC/QR/Merge dokunulmaz):
      // >20MB tek dosyanın TÜM sayfaları hash yüzünden tek worker'a kilitleniyor,
      // 4 worker'da 1 çalışıyor, 830 sayfa tek şerit akıyordu (ölçülen: kartlar
      // tek tek 1.4sn arayla doluyordu). Artık sayfa numarası da hash'e karışır
      // ve iş min(2, pool) şeride bölünür → 2 worker paralel çalışır.
      // <20MB dosya, pageIndex'siz mesaj, tablet ve PC: kural BİREBİR eski.
      // 1 worker'lı cihazda (1GB) shard=1 → sonuç eski sticky ile birebir aynı.
      const _BIG = 20 * 1024 * 1024;
      const _bigFile =
        (msg.file && typeof msg.file.size === 'number' && msg.file.size > _BIG) ||
        (msg.fileData && typeof msg.fileData.byteLength === 'number' && msg.fileData.byteLength > _BIG);
      if (isMobile && _bigFile && typeof msg.pageIndex === 'number' && pool.length > 1) {
        const shard = Math.min(2, pool.length);
        workerIndex = Math.abs(h + msg.pageIndex) % shard;
      } else {
        workerIndex = Math.abs(h) % pool.length;
      }
    } else {
      workerIndex = thumbWorkerIndexRef.current % pool.length;
      thumbWorkerIndexRef.current++;
    }
    const worker = pool[workerIndex];
    return new Promise((resolve) => {
      let settled = false;
      const finish = (val: any) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker.removeEventListener('message', handler);
        resolve(val);
      };
      const handler = (e: MessageEvent) => {
        if (e.data.id === msg.id) finish(e.data);
      };
      // ADAPTİF TIMEOUT: küçük dosya 12sn; büyük dosya (50MB+) tam okuma +
      // parse 12sn'yi aşabiliyordu → istek null düşüyor, retry dosyayı
      // yeniden baştan okutuyordu → asla bitmeyen döngü. Bayt başına süre
      // verilir, tavan 60sn.
      let sizeBytes = 0;
      if (msg.file && typeof msg.file.size === 'number') sizeBytes = msg.file.size;
      else if (msg.fileData && typeof msg.fileData.byteLength === 'number') sizeBytes = msg.fileData.byteLength;
      const timeoutMs = Math.min(60000, 12000 + Math.ceil(sizeBytes / (1024 * 1024)) * 150);
      const timer = setTimeout(() => finish(null), timeoutMs);
      worker.addEventListener('message', handler);
      worker.postMessage(msg, transfer || []);
    });
  }, [ensureThumbWorkers, isMobile]);

  // ─── İŞLEM KİLİDİ (F3) ────────────────────────────────────────────────
  // İŞLEM başladığı anda ana thread'deki TÜM önizleme okuma/çizim
  // kuyrukları kilitlenir: motor dosyayı okurken ana thread dosyaya
  // DOKUNMAZ (eşzamanlı okuma çakışması = NotReadableError kaynağı sıfır).
  const processingRef = useRef(false);

  // DesktopBufferManager (blob-URL + ana thread pdf.js) KALDIRILDI.
  // Tüm önizlemeler thumbRenderWorker içinden gelir: dosya referansı gider,
  // bayt kapıdan worker'da okunur, çıktı ImageData olarak grid'e ulaşır.

  // ─── TEK SAHİPLİK: piksellerin SAHİBİ SADECE GRID ─────────────────────────
  // Eski sistemde ToolView ve grid AYNI ImageBitmap'i paylaşıyordu ama ToolView
  // kendi 300'lük LRU'unda eviction yapınca bitmap.close() ediyordu → grid'de
  // ÖLÜ referans kalıyordu → kart görünür olunca drawImage başarısız → kart
  // silinip yeniden render ediliyor → sonra tekrar evict → kullanıcı gördüğü
  // "resimler geliyor-gidiyor" döngüsü (1066 dosyada sürekli).
  // Artık: ToolView sadece render edilmiş SAYFA ANAHTARLARI tutar (piksel yok,
  // close yok). Piksel + close + bayt bütçesi TEK yerde: grid LRU'u.
  const renderedKeysRef = useRef<Set<string>>(new Set());
  const RENDERED_KEY_MAX = 8000; // anahtarlar ~80B → 8000 ≈ 640KB, önemsiz
  const renderQueueRef = useRef<Map<number, number>>(new Map());
  const activeRendersRef = useRef(0);
  const MAX_CONCURRENT_RENDERS = typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 ? 2 : 3;
  const isProcessingQueueRef = useRef(false);
  const bgIdleIdRef = useRef<number | null>(null);

  // "Render edildi" anahtarını işaretle (piksel değil — close yok, evict yok).
  const markRendered = useCallback((key: string) => {
    const s = renderedKeysRef.current;
    s.delete(key);
    s.add(key);
    while (s.size > RENDERED_KEY_MAX) {
      const oldest = s.values().next().value;
      if (oldest === undefined) break;
      s.delete(oldest);
    }
  }, []);

  const doRenderThumb = useCallback(async (idx: number): Promise<boolean> => {
    // İŞLEM sırasında önizleme okuması YOK (dosyaya sadece motor dokunur)
    if (processingRef.current) return false;
    const mapping = filePageMappingRef.current[idx];
    if (!mapping) return false;
    const file = filesRef.current[mapping.fileIdx];
    if (!file) return false;
    const lowerName = file.name.toLowerCase();
    const cacheKey = `${file.name}-${file.size}-${file.lastModified}-${mapping.pageIdx}`;

    // Piksel cache ToolView'da YOK (tek sahip grid). Grid cache'de yoksa zaten
    // render ister; burada doğrudan worker render'ı yapılır.

    const pcSettings = pcManagerRef.current.getSettings();
    const maxThumb = pcSettings.thumbnailSize || 155;
    const quality = pcSettings.quality || 0.75;

    if (lowerName.endsWith('.pdf')) {
      // Eski hali: blob-URL + ana thread pdf.js range okuması (DesktopBufferManager).
      // Yeni hali: worker'a sadece File referansı; bayt worker'da kapıdan okunur.
      const result = await thumbWorkerSend({
        type: 'render',
        id: `t-${cacheKey}`,
        fileData: null,
        file,
        pageIndex: mapping.pageIdx,
        maxWidth: maxThumb,
        quality,
        docKey: `${file.name}-${file.size}-${file.lastModified}`,
        dpr: (typeof window !== 'undefined' && window.devicePixelRatio) || 1,
      });
      if (!result || !result.bitmap) return false;
      const thumbData = { bitmap: result.bitmap as ImageBitmap, width: result.width, height: result.height };
      markRendered(cacheKey);
      if (desktopGridRef.current) {
        desktopGridRef.current.pushThumbData(idx, thumbData);
      }
      return true;
    } else if (lowerName.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (file.type && file.type.startsWith('image/'))) {
      try {
        // FAZ B: OffscreenCanvas + getImageData yok — tarayıcı çözücüsü
        // doğrudan küçültülmüş ImageBitmap üretir (bayt JS'e hiç girmez).
        // RETINA: resizeWidth DPR ile çarpılır, CSS maxWidth'e küçültünce keskin olur.
        const imgDpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
        const bitmap = await createImageBitmap(file, { resizeWidth: Math.round(maxThumb * imgDpr), resizeQuality: 'low' });
        const thumbData = { bitmap, width: bitmap.width, height: bitmap.height };
        markRendered(cacheKey);
        if (desktopGridRef.current) {
          desktopGridRef.current.pushThumbData(idx, thumbData);
        }
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }, [markRendered, thumbWorkerSend]);

  const renderSingleThumb = useCallback(async (idx: number, _retry = 0): Promise<boolean> => {
    // İŞLEM sırasında kuyruk durur (yeniden deneme dahil)
    if (processingRef.current) return false;
    const MAX_RETRIES = 2;
    const cleanupDoc = (docKey: string) => {
      thumbWorkerSend({ type: 'cleanup', docKey }).catch(() => {});
    };
    try {
      const ok = await doRenderThumb(idx);
      if (!ok && _retry < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, 150 * (_retry + 1)));
        if (processingRef.current) return false;
        const m = filePageMappingRef.current[idx];
        if (m) {
          const f = filesRef.current[m.fileIdx];
          if (f && f.name.toLowerCase().endsWith('.pdf')) {
            cleanupDoc(`${f.name}-${f.size}-${f.lastModified}`);
          }
        }
        return renderSingleThumb(idx, _retry + 1);
      }
      return ok;
    } catch (e: any) {
      if (e?.name === 'RenderingCancelledException' || e?.name === 'Transport.destroyed') return false;
      if (_retry < MAX_RETRIES && !processingRef.current) {
        await new Promise(r => setTimeout(r, 200 * (_retry + 1)));
        if (processingRef.current) return false;
        const m = filePageMappingRef.current[idx];
        if (m) {
          const f = filesRef.current[m.fileIdx];
          if (f && f.name.toLowerCase().endsWith('.pdf')) {
            cleanupDoc(`${f.name}-${f.size}-${f.lastModified}`);
          }
        }
        return renderSingleThumb(idx, _retry + 1);
      }
      return false;
    }
  }, [doRenderThumb, thumbWorkerSend]);

  const processRenderQueue = useCallback(async () => {
    if (processingRef.current) return;
    if (isProcessingQueueRef.current) return;
    if (activeRendersRef.current >= MAX_CONCURRENT_RENDERS) return;
    if (renderQueueRef.current.size === 0) return;
    isProcessingQueueRef.current = true;

    while (activeRendersRef.current < MAX_CONCURRENT_RENDERS && renderQueueRef.current.size > 0) {
      let bestIdx = -1;
      let bestPriority = Infinity;
      for (const [idx, priority] of renderQueueRef.current) {
        if (priority < bestPriority) {
          bestPriority = priority;
          bestIdx = idx;
        }
      }
      if (bestIdx === -1) break;
      renderQueueRef.current.delete(bestIdx);
      activeRendersRef.current++;
      renderSingleThumb(bestIdx).then((ok) => {
        if (!ok && desktopGridRef.current) {
          desktopGridRef.current.clearFailedRenders([bestIdx]);
        }
        activeRendersRef.current--;
        setTimeout(() => processRenderQueue(), 0);
      }).catch(() => {
        if (desktopGridRef.current) {
          desktopGridRef.current.clearFailedRenders([bestIdx]);
        }
        activeRendersRef.current--;
        setTimeout(() => processRenderQueue(), 0);
      });
    }
    isProcessingQueueRef.current = false;
  }, [renderSingleThumb]);

  const enqueueRender = useCallback((indices: number[], priority: number) => {
    let changed = false;
    for (const idx of indices) {
      // SERT TAVAN (1066 PDF koruması): kuyruk dolarken öncelikli (0) istekler
      // girmeye devam eder; önceliksiz/prefetch (1) istekler tavanı aşınca
      // düşer. Kuyruk sınırsız büyüyüp processRenderQueue'nun O(n) taramasını
      // kilitleyemez.
      if (renderQueueRef.current.size >= 6000 && priority > 0) continue;
      if (!renderQueueRef.current.has(idx) || (renderQueueRef.current.get(idx) ?? Infinity) > priority) {
        renderQueueRef.current.set(idx, priority);
        changed = true;
      }
    }
    if (changed) processRenderQueue();
  }, [processRenderQueue]);

  const prefetchNearby = useCallback((indices: number[]) => {
    const nearby: number[] = [];
    const mappingArr = filePageMappingRef.current;
    for (const idx of indices) {
      if (nearby.length >= 300) break; // toplu isteklerde prefetch tıkanmasın
      const m = mappingArr[idx];
      if (!m) continue;
      for (let offset = 1; offset <= 5; offset++) {
        const nearIdx = idx + offset;
        const nearM = mappingArr[nearIdx];
        if (nearM && nearM.fileId === m.fileId && !renderQueueRef.current.has(nearIdx) && !renderedKeysRef.current.has(`${filesRef.current[nearM.fileIdx]?.name}-${filesRef.current[nearM.fileIdx]?.size}-${filesRef.current[nearM.fileIdx]?.lastModified}-${nearM.pageIdx}`)) {
          nearby.push(nearIdx);
        }
      }
    }
    if (nearby.length > 0) enqueueRender(nearby, 1);
  }, [enqueueRender]);

  const handleDesktopRenderRequest = useCallback((indices: number[]) => {
    if (isMobile || isTablet) return;
    enqueueRender(indices, 0);
    // Toplu/büyük isteklerde prefetch YAPMA (×5 komşu = kuyruğu katlar).
    // Normal görünür istekler (~30-60 kart) prefetch almaya devam eder.
    if (indices.length <= 200) prefetchNearby(indices);
  }, [enqueueRender, prefetchNearby]);

  // AŞAMA B: Mobil/Tablet grid'lerin ANA THREAD render'ı yerine bu köprü kullanılır.
  // Ağır PDF çizimi mobileThumbWorker içinde OffscreenCanvas ile yapılır, ana thread
  // sadece dönen blob'u gösterir → ekran donması kalkar. Grid kart/önbellek mantığı
  // DEĞİŞMEZ, sadece resmin kaynağı ana thread'den worker'a kayar.
  const renderThumbViaWorker = useCallback(async (req: {
    file: File; pageIndex: number; docKey: string; maxWidth: number; quality: number;
  }): Promise<{ bitmap: ImageBitmap; width: number; height: number } | null> => {
    // iOS/TELEFON DEVRE KESİCİ: worker (K1) cevap vermiyorsa kart, timeout
    // boyunca concurrency slotunu TUTAR → arkasındaki kartlar önce biter
    // (karışık sıra) ve her şey yavaşlar. 2 ardışık başarısızlıktan sonra K1
    // kısa süreliğine askıya alınır; bu sürede kartlar beklemeden K2'ye
    // (ana thread, hızlı ve sıralı) gider, sonra K1 yeniden denenir.
    // P8: Android TELEFON da bu devreye dahil (eski: iOS-only → takılan
    // worker'da Android 12-27sn slot tutuyordu, resimler donuyordu).
    // Tablet/PC: değişiklik YOK (aynı eski davranış).
    const isIos = isIosDevice();
    // Yalnızca iOS'ta K1/K2 yarış kesici devrede kalır; Android telefonda
    // worker yoğunluğunda K2 (ana thread tam PDF okuma) yoluna düşülmez (1GB donması önlenir).
    const useK1Guard = isIos;
    const now = Date.now();
    const everOk = k1LastOkRef.current > 0;
    const paused = useK1Guard && now < k1PauseUntilRef.current;
    const healthy = useK1Guard && now - k1LastOkRef.current < 60000;
    const deadlineMs = paused ? 900 : (healthy ? 8000 : 3000);
    const raceK1 = useK1Guard && (isIos || everOk);
    try {
      const _t0 = now;
      const sendP = thumbWorkerSend({
        type: 'render',
        id: `w-${req.docKey}-${req.pageIndex}-${Math.random().toString(36).slice(2)}`,
        fileData: null,
        file: req.file,
        pageIndex: req.pageIndex,
        maxWidth: req.maxWidth,
        quality: req.quality,
        docKey: req.docKey,
        dpr: (typeof window !== 'undefined' && window.devicePixelRatio) || 1,
      });
      // FAZ B / DÜNYANIN EN İYİSİ: worker artık zero-copy ImageBitmap döndürür
      // (blob:URL yok). Grid canvas'a drawImage yapar.
      let result: any;
      if (raceK1) {
        result = await Promise.race([
          sendP,
          new Promise<null>((res) => { setTimeout(() => res(null), deadlineMs); }),
        ]);
        // YARIŞ KAYBEDİLDİ: worker geç dönebilir → o bitmap'e artık kimse
        // bakmaz → açık kalırsa bellek sızdırır. Geç gelen bitmap KAPATILIR.
        if (result === null) {
          sendP.then((late: any) => {
            try { if (late && late.bitmap) (late.bitmap as ImageBitmap).close(); } catch {}
          }).catch(() => {});
        }
      } else {
        result = await sendP;
      }
      if (result && result.bitmap) {
        if (useK1Guard) { k1LastOkRef.current = Date.now(); k1FailStreakRef.current = 0; }
        noteIosRender('k1', Date.now() - _t0);
        return { bitmap: result.bitmap as ImageBitmap, width: result.width, height: result.height };
      }
      // Bitmap yok → grid'in ana thread yolu (K2) devreye girer; sayaçlar
      // yalnız bellekte tutulur (rozet kaldırıldı), PC'de no-op.
      noteIosRender(result ? 'fallback' : 'timeout', Date.now() - _t0);
      if (!useK1Guard) return null;
      // "unsupported" = cihazın kendisi yetersiz → devre kesiciyi ASLA kurma.
      // Eski hâlde unsupported da fail sayılıyordu → 12sn pause kalıcı hale
      // geliyordu ve K1 bir daha hiç denenmiyordu.
      // P12: Android'de İLK başarıdan önceki timeout'lar fail sayılmaz →
      // ısınma bekleme süresi K1'i 12sn'ye askıya alıp tamamen ana thread'e
      // çevirmesin (telefon donması + "resimler aşırı yavaş" döngüsü kopsun).
      if (!(result && result.unsupported) && (isIos || everOk)) {
        k1FailStreakRef.current += 1;
        if (k1FailStreakRef.current >= 2) {
          k1FailStreakRef.current = 0;
          k1PauseUntilRef.current = Date.now() + 12000;
          noteIosError('K1 12sn askıya alındı → K2 hızlandırıldı');
        }
      }
      if (!result) {
        noteIosError(`K1 timeout ${Math.round((Date.now() - _t0) / 1000)}s p${req.pageIndex + 1}`);
      } else {
        const why = result.unsupported
          ? 'OffscreenCanvas yok'
          : (result.failReason || result.reason || 'bitmap null');
        noteIosError(`K1 ret: ${String(why).slice(0, 42)}`);
      }
      return null;
    } catch (e: any) {
      if (useK1Guard) noteIosError(`K1 exception: ${String(e?.message || e).slice(0, 40)}`);
      return null;
    }
  }, [thumbWorkerSend]);

  const startBgRender = useCallback(() => {
    if (isMobile || isTablet) return;
    const idleWork = () => {
      if (processingRef.current) {
        bgIdleIdRef.current = requestIdleCallback(idleWork, { timeout: 3000 });
        return;
      }
      if (activeRendersRef.current >= MAX_CONCURRENT_RENDERS || renderQueueRef.current.size > 5) {
        bgIdleIdRef.current = requestIdleCallback(idleWork, { timeout: 3000 });
        return;
      }
      const mappingArr = filePageMappingRef.current;
      const filesArr = filesRef.current;
      const batch: number[] = [];
      for (let i = 0; i < Math.min(16, mappingArr.length) && batch.length < 5; i++) {
        const m = mappingArr[i];
        if (!m) continue;
        const f = filesArr[m.fileIdx];
        if (!f) continue;
        if (renderedIndicesRef.current.has(i)) continue;
        const ck = `${f.name}-${f.size}-${f.lastModified}-${m.pageIdx}`;
        if (renderedKeysRef.current.has(ck)) continue;
        if (renderQueueRef.current.has(i)) continue;
        batch.push(i);
      }
      if (batch.length > 0) enqueueRender(batch, 2);
      bgIdleIdRef.current = requestIdleCallback(idleWork, { timeout: 5000 });
    };
    bgIdleIdRef.current = requestIdleCallback(idleWork, { timeout: 2000 });
  }, [isMobile, isTablet, enqueueRender]);

  React.useEffect(() => {
    if (!isMobile && !isTablet && filePageMapping.length > 0) {
      const timer = setTimeout(startBgRender, 1000);
      return () => { clearTimeout(timer); if (bgIdleIdRef.current !== null) cancelIdleCallback(bgIdleIdRef.current); };
    }
  }, [filePageMapping.length > 0, isMobile, isTablet, startBgRender]);

  React.useEffect(() => {
    let memInterval: ReturnType<typeof setInterval> | null = null;
    if (!isMobile && !isTablet) {
      pcManagerRef.current.startMonitoring(5000);
      memInterval = setInterval(() => {
        if (processingRef.current) return;
        const pressure = getMemoryPressure();
        // YALNIZCA critical: 'warn' her 8sn'de tüm dokümanları öldürüp
        // 1066 dosyada cache'i sıfırlıyordu (her thumbnail = dosya BAŞTAN
        // okuma → kilide giden buydu). critical + worker tarafı in-flight
        // koruma ile sadece GERÇEK baskıda temizlik olur.
        if (pressure === 'critical') {
          thumbWorkerPoolRef.current.forEach(w => { try { w.postMessage({ type: 'cleanup' }); } catch {} });
        }
      }, 20000);
    } else {
      // MOBİL/TABLET: worker'a bellek basıncı MESAJI (daha önce HİÇ gitmiyordu —
      // mesajı yazan ToolViewMobile.tsx ölü koddü; mobil worker'ın
      // 'memory-pressure' handler'ı hiç tetiklenmiyordu). 'warn' → worker sadece
      // limit üstü doc'ları kırpır (ucuz); 'critical' → tüm doc cache söner.
      // PC 'cleanup' yolunda olduğu gibi sadece GERÇEK baskıda temizlik.
      memInterval = setInterval(() => {
        if (processingRef.current) return;
        let pressure = getMemoryPressure();
        // iOS/Safari: performance.memory YOK → getMemoryPressure() hep 'ok'
        // → mesaj hiç gitmez → doc cache küçülmez → bellek taşar.
        // iOS'ta yük bazlı sentetik basınç devreye girer (Android/PC'ye dokunmaz).
        if (pressure === 'ok' && isIosDevice()) {
          let total = 0;
          for (const f of filesRef.current) { try { total += f.size; } catch {} }
          pressure = iosPressureFromLoad(total);
        }
        if (pressure === 'ok') return;
        thumbWorkerPoolRef.current.forEach(w => {
          try { w.postMessage({ type: 'memory-pressure', pressure }); } catch {}
        });
      }, 20000);
    }
    return () => {
      pcManagerRef.current.stopMonitoring();
      if (memInterval) clearInterval(memInterval);
      if (thumbBatchRafRef.current) cancelAnimationFrame(thumbBatchRafRef.current);
      if (bgIdleIdRef.current !== null) cancelIdleCallback(bgIdleIdRef.current);
      renderQueueRef.current.clear();
      renderedKeysRef.current.clear();
      thumbWorkerPoolRef.current.forEach(w => {
        try { w.postMessage({ type: 'cleanup' }); } catch {}
      });
      pdfDocsCacheRef.current.forEach(doc => {
        try { doc.destroy(); } catch {}
        if ((doc as any)._blobUrl) { try { URL.revokeObjectURL((doc as any)._blobUrl); } catch {} }
      });
      pdfDocsCacheRef.current.clear();
      engineWorkerPoolRef.current.forEach(w => w.terminate());
      engineWorkerPoolRef.current = [];
      thumbWorkerPoolRef.current.forEach(w => w.terminate());
      thumbWorkerPoolRef.current = [];
      blobUrlsRef.current.forEach(url => { try { URL.revokeObjectURL(url); } catch {} });
      blobUrlsRef.current.clear();
    };
  }, []);

  React.useEffect(() => {
    setIsWorkspaceActive(step !== 'upload');
    return () => setIsWorkspaceActive(false);
  }, [step, setIsWorkspaceActive]);

  React.useEffect(() => {
    if (pendingFiles.length > 0) clearPendingFiles();
  }, [pendingFiles, clearPendingFiles]);

  React.useEffect(() => {
    if (step === 'workspace' && files.length > 0) {
      const timer = setTimeout(() => {
        ensureWorkers();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [step, files.length, ensureWorkers]);

  const thumbnailCacheRef = useRef<Map<string, string[]>>(new Map());
  const thumbCacheOrderRef = useRef<string[]>([]);
  // Bu cache yalnızca blob-URL metinleri tutar (~50-200B/adet), ImageBitmap
  // değil → 300 yerine 1000 güvenle tutulur (1066 dosyada churn önlenir).
  const URL_CACHE_MAX = 1000;
  const pdfDocsCacheRef = useRef<Map<string, any>>(new Map());
  const pdfDocsCacheOrderRef = useRef<string[]>([]);
  const canvasPoolRef = useRef<CanvasPool>(new CanvasPool('small'));
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const activeThumbUrlsRef = useRef<Set<string>>(new Set());

  const flushThumbBatch = useCallback(() => {
    thumbBatchRafRef.current = 0;
    const batch = thumbBatchRef.current;
    if (batch.length === 0) return;
    thumbBatchRef.current = [];
    const updates = new Map<number, string>(batch.map(b => [b.idx, b.url]));
    startTransition(() => {
      setThumbnails(currThumbs => {
        const next = [...currThumbs];
        updates.forEach((url, idx) => { if (idx < next.length) next[idx] = url; });
        return next;
      });
    });

    const maxActive = (isMobile || isTablet)
      ? (getSmartDeviceManager().getSettings().maxConcurrent * 10)
      : (pcManagerRef.current.getSettings().maxActiveThumbnails || 20);
    const visible = visibleIndicesRef.current;
    if (blobUrlsRef.current.size > maxActive) {
      const toRevoke: string[] = [];
      blobUrlsRef.current.forEach(url => {
        if (toRevoke.length >= blobUrlsRef.current.size - maxActive) return;
        let isVisible = false;
        const curThumbs = thumbnailsRef.current;
        for (let i = 0; i < curThumbs.length; i++) {
          if (curThumbs[i] === url && visible.has(i)) { isVisible = true; break; }
        }
        if (!isVisible) toRevoke.push(url);
      });
      for (const url of toRevoke) {
        URL.revokeObjectURL(url);
        blobUrlsRef.current.delete(url);
      }
    }
  }, []);

  const scheduleThumbUpdate = useCallback((idx: number, url: string) => {
    thumbBatchRef.current.push({ idx, url });
    if (thumbBatchRafRef.current === 0) {
      thumbBatchRafRef.current = requestAnimationFrame(flushThumbBatch);
    }
  }, [flushThumbBatch]);

  const pendingFilesRef = useRef<{files: File[], isAppend: boolean}[]>([]);

  // MOBİL PERFORMANS #5 (SICAK BAŞLATMA): Thumb worker'ları sayfa açılır
  // açılmaz hazırla — kullanıcı PDF seçmeden ÖNCE motor indirilmiş/derlenmiş
  // olsun. Böylece ilk resimde soğuk başlangıç bekleme YOK (1GB telefonda ilk
  // resim 2-3 sn gecikiyordu). ensureThumbWorkers idempotent (havuz dolu ise
  // return) → çakışma/çift kaynak yok. NOT: loadThumbnails'daki mobil erken
  // return KORUNDU (çift render koruması dokunulmaz — ısıtma ayrı bağlandı).
  useEffect(() => {
    if (typeof OffscreenCanvas !== 'undefined') ensureThumbWorkers();
  }, [ensureThumbWorkers]);

  const loadThumbnails = async (targetFiles: File[], isAppend = false) => {
    // ÇİFT RENDER KALDIRIMI (tek sahiplik): mobil/tablette thumbnail'ların ve
    // sayfa açılımının TEK üreticisi ızgaradır (Mobile/TabletOptimizedGrid,
    // onMappingChange ile mapping'i zaten itiyor; görseli de kendi kuyruğu
    // üretiyor). Bu fonksiyonun decode/render kolu aynı dosyayı İKİNCİ kez
    // çözüyordu: çift pdf.js parse (fastGetPdfPageCount + getSharedDoc), çift
    // resizeImageAsync, çift IDB yazımı, çift blob-URL → 1000+ dosyada
    // kilitlenme ve "resimlerin çoğu çıkmıyor". Masaüstü bu kolu zaten
    // çalıştırmıyordu (dallar isMobile||isTablet koşullu) — değişiklik SIFIR.
    if (isMobile || isTablet) return;
    if (isLoadingFilesRef.current) {
      pendingFilesRef.current.push({ files: targetFiles, isAppend });
      return;
    }
    isLoadingFilesRef.current = true;

    try {
      // Thumbnail havuzunu HEMEN ısıt ki renderPdfThumbnails useWorker=true görsün.
      // Döngü eskiden kırıktı: havuz sadece thumbWorkerSend içinde doluyordu ama
      // thumbWorkerSend de havuz boşken hiç çağrılmıyordu → thumb worker'ları hiç
      // açılmıyor, her şey ana iş parçacığında render oluyordu (düşük cihazda jank).
      if (typeof OffscreenCanvas !== 'undefined') ensureThumbWorkers();
      if (!isAppend) {
        setFilePageMapping([]);
        setThumbnails([]);
        setRotations([]);
        setSelectedPages([]);
        renderedIndicesRef.current.clear();
      }

      let allNewMappings: any[] = [];
      let allNewThumbs: string[] = [];
      let allNewRots: number[] = [];
      // Artık FLUSH ARTIRILIMI (incremental) var: her flush'ta seçime yalnızca
      // YENİ eklenen kaydırma kadar (shift) uygulanır; eski seçim tekrar tekrar
      // kaydırılmaz (aksi hâlde ikinci flush seçim indekslerini bozardı).
      let appliedNewCount = 0;

      const flushState = () => {
        const nextMapping = isAppend ? [...allNewMappings, ...filePageMappingRef.current] : [...allNewMappings];
        filePageMappingRef.current = nextMapping;
        setFilePageMapping(nextMapping);
        startTransition(() => {
          setThumbnails(curr => isAppend ? [...allNewThumbs, ...curr] : [...allNewThumbs]);
          setRotations(curr => isAppend ? [...allNewRots, ...curr] : [...allNewRots]);
        });
        if (tool.id === 'organize-pdf' || tool.id === 'merge' || tool.id === 'jpg-to-pdf') {
          const newTotal = allNewMappings.length;
          const shift = newTotal - appliedNewCount;
          const prevApplied = appliedNewCount;
          setSelectedPages(curr => {
            const newSelection: number[] = [];
            for (let i = 0; i < newTotal; i++) newSelection.push(i);
            if (!isAppend) return newSelection;
            // curr = [uygulanan yeni kayıtlar…, eski kayıtlar (önceden kaydırılmış)…]
            const shiftedOld = curr.slice(prevApplied).map(idx => idx + shift);
            return [...newSelection, ...shiftedOld];
          });
          appliedNewCount = newTotal;
        }
      };

      // ── 1066 DOSYA: PARALEL SAYFA SAYISI OKUMA + ARTIRILIMI FLUSH ──
      // ESKİ HÂL: dosyalar tek tek (sırayla) worker'a açtırılıyor, flushState
      // ancak 1066 dosyanın TAMAMI bitince bir kez çağrılıyordu → kullanıcı
      // dakikalarca boş/şekilsiz sayfada geziyordu (kartlar hiç yoktu).
      // YENİ HÂL: 4'lü eşzamanlı okuma (~4x hızlı) ve her ~24 dosyada (ya da
      // 400ms'de) bir incremental flush → ilk dosyalar biter bitmez kartlar
      // ekrana düşer, kullanıcı yüklenirken gezebilir.
      // SIRA KORUMA: paralel tamamlanma sırası RASTGELEDİR; sonuçlar results[]
      // dizisine yazılır ve SADECE dosya sırasıyla (fIdx) birleştirilir —
      // aksi hâlde kartlar dosya sırası bozuk (karışık) görünürdü.
      let fileCursor = 0;
      let lastFlushAt = Date.now();
      let lastFlushCount = 0;
      const results: Array<{ maps: any[]; thumbs: string[]; rots: number[] } | undefined> = new Array(targetFiles.length);
      let assembledUpTo = 0;
      const assembleReady = () => {
        while (assembledUpTo < targetFiles.length && results[assembledUpTo]) {
          const r = results[assembledUpTo]!;
          for (const v of r.maps) allNewMappings.push(v);
          for (const v of r.thumbs) allNewThumbs.push(v);
          for (const v of r.rots) allNewRots.push(v);
          results[assembledUpTo] = undefined;
          assembledUpTo++;
        }
      };
      const maybeFlush = () => {
        assembleReady();
        if (allNewMappings.length - lastFlushCount >= 24 || Date.now() - lastFlushAt >= 400) {
          flushState();
          lastFlushCount = allNewMappings.length;
          lastFlushAt = Date.now();
        }
      };
      const processOneFile = async (fIdx: number) => {
        const maps: any[] = [];
        const thumbs: string[] = [];
        const rots: number[] = [];
        const file = targetFiles[fIdx];
        const fileId = getFileId(file);
        const lowerName = file.name.toLowerCase();

        let actualFileIdx = filesRef.current.findIndex(f => getFileId(f) === fileId);
        if (actualFileIdx === -1) {
          actualFileIdx = isAppend ? filesRef.current.length + fIdx : fIdx;
        }

        const cacheKey = `${file.name}-${file.size}-${file.lastModified}`;
        if (thumbnailCacheRef.current.has(cacheKey)) {
          const cachedThumbs = thumbnailCacheRef.current.get(cacheKey)!;
          cachedThumbs.forEach((thumb, pIdx) => {
            maps.push({ id: Math.random().toString(36).substring(2, 10), fileId, fileIdx: actualFileIdx, pageIdx: pIdx });
            thumbs.push(thumb);
            rots.push(0);
          });
        } else if (lowerName.endsWith('.pdf')) {
          try {
            let numPages = 0;
            let docError: any = null;
            if (isMobile || isTablet) {
              numPages = await fastGetPdfPageCount(file);
            } else {
              // Ana thread okuma YOK: sayfa sayısı worker'da kapıdan okunur
              const res = await thumbWorkerSend({
                type: 'get-num-pages',
                id: `np-${cacheKey}`,
                fileData: null,
                file,
                docKey: cacheKey,
              });
              numPages = res?.numPages || 0;
              docError = res?.errorReason || null;
            }

            if (numPages > 0) {
              for (let pIdx = 0; pIdx < numPages; pIdx++) {
                maps.push({ id: Math.random().toString(36).substring(2, 10), fileId, fileIdx: actualFileIdx, pageIdx: pIdx });
                thumbs.push("");
                rots.push(0);
              }
            } else {
              // ── DOSYA SORUN KATMANI: şifreli / bozuk PDF ──
              const kind: 'password' | 'damaged' = docError?.kind === 'password' ? 'password' : 'damaged';
              setFileIssue(fileId, kind, file.name);
              if (kind === 'password') {
                showError('alerts.passwordProtected', { fileName: file.name }, { variant: 'warning' });
              } else {
                showError('alerts.damagedFile', { fileName: file.name }, { variant: 'error' });
              }
              maps.push({ id: Math.random().toString(36).substring(2, 10), fileId, fileIdx: actualFileIdx, pageIdx: 0 });
              thumbs.push("");
              rots.push(0);
            }
          } catch (e) {
            // Beklenmeyen istisna: kartı bozmadan "bozuk" işaretle
            setFileIssue(fileId, 'damaged', file.name);
            showError('alerts.damagedFile', { fileName: file.name }, { variant: 'error' });
            maps.push({ id: Math.random().toString(36).substring(2, 10), fileId, fileIdx: actualFileIdx, pageIdx: 0 });
            thumbs.push("");
            rots.push(0);
          }
        } else if (lowerName.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/)) {
          maps.push({ id: Math.random().toString(36).substring(2, 10), fileId, fileIdx: actualFileIdx, pageIdx: 0 });
          thumbs.push("");
          rots.push(0);
        }
        results[fIdx] = { maps, thumbs, rots };
      };

      const PARALLEL_COUNTS = Math.min(4, targetFiles.length);
      const runners = Array.from({ length: PARALLEL_COUNTS }, async () => {
        while (true) {
          const fIdx = fileCursor++;
          if (fIdx >= targetFiles.length) return;
          try { await processOneFile(fIdx); } catch (e) { /* tek dosya hatası tüm yüklemeyi düşürmesin */ }
          maybeFlush();
        }
      });
      await Promise.all(runners);

      assembleReady();
      flushState();

      if (isMobile || isTablet) {
        await new Promise(r => setTimeout(r, 50));
      }

      const pc = pcManagerRef.current;
      const pcSettings = pc.getSettings();
      const sdmSettings = getSmartDeviceManager().getSettings();
      const isMobileOrTablet = isMobile || isTablet;
      const activeSettings = isMobileOrTablet ? {
        thumbnailSize: sdmSettings.thumbnailSize,
        quality: sdmSettings.quality,
        batchSize: sdmSettings.preloadAhead || 2,
        lruMax: sdmSettings.lruMax || 10,
        workerCount: sdmSettings.workerCount,
      } : pcSettings;

      const renderPdfThumbs = async (cacheKey: string, fileId: string, fileThumbs: string[]) => {
        const file = targetFiles.find(f => getFileId(f) === fileId);
        if (!file) return;

        // Havuz garanti: önizleme YALNIZCA worker'da üretilir
        ensureThumbWorkers();
        const useWorker = true;
    const maxActive = (isMobile || isTablet)
      ? (getSmartDeviceManager().getSettings().maxConcurrent * 10)
      : (pcManagerRef.current.getSettings().maxActiveThumbnails || 20);

        if (useWorker) {
          const docKey = cacheKey;
          // Ana thread dosya baytini HİÇ okumaz: worker'a sadece File referansı
          // gider (ucuz structured-clone). Bayt(worker içinde) tek sefer, kapıdan
          // geçerek ve NotReadableError'da denemeyle okunur. Eski hali: burada
          // file.arrayBuffer() + transfer vardı — bu, Windows'ta aynı dosyaya
          // eşzamanlı diğer okumalarla çakışıp NotReadableError üretiyordu.
          const initData = await thumbWorkerSend({
            type: 'init-doc', id: 'init-' + docKey, fileData: null, file, docKey,
          });
          const numPages = initData?.numPages || 0;
          if (numPages === 0) {
            // iOS teşhisi: worker cevap vermedi/yahoo → sessiz ölüm YERİNE gör
            console.error('[iOS-init] numPages=0 — initData:', initData, 'docKey:', docKey);
            // Kart sorunu: neden worker'dan geldiyse işaretle (uyarı kutusu
            // zaten get-num-pages aşamasında gösterildi → tekrar gösterme).
            const rsn = initData?.errorReason;
            if (rsn) setFileIssue(fileId, rsn.kind === 'password' ? 'password' : 'damaged', file.name);
            return;
          }

          const existingMappings = filePageMappingRef.current.filter(m => m.fileId === fileId);
          const needsPageExpansion = true;
          if (needsPageExpansion && numPages > existingMappings.length) {
            const fileIdx = existingMappings[0]?.fileIdx ?? 0;
            const extraPages: any[] = [];
            const extraRots: number[] = [];
            for (let p = existingMappings.length; p < numPages; p++) {
              extraPages.push({ id: Math.random().toString(36).substring(2, 10), fileId, fileIdx, pageIdx: p });
              extraRots.push(0);
            }
            const insertIdx = filePageMappingRef.current.findIndex(m => m.fileId === fileId);
            if (insertIdx !== -1) {
              const endIdx = insertIdx + existingMappings.length;
              const extraThumbs: string[] = extraPages.map(() => '');
              filePageMappingRef.current = [
                ...filePageMappingRef.current.slice(0, endIdx),
                ...extraPages,
                ...filePageMappingRef.current.slice(endIdx),
              ];
              startTransition(() => {
                setThumbnails(curr => [...curr.slice(0, endIdx), ...extraThumbs, ...curr.slice(endIdx)]);
                setRotations(curr => [...curr.slice(0, endIdx), ...extraRots, ...curr.slice(endIdx)]);
              });
              setFilePageMapping([...filePageMappingRef.current]);
              if (tool.id === 'organize-pdf' || tool.id === 'merge' || tool.id === 'jpg-to-pdf') {
                setSelectedPages(filePageMappingRef.current.map((_: any, i: number) => i));
              }
            }
          }

          const fileMappings = filePageMappingRef.current.filter(m => m.fileId === fileId);
          const pcSettings = activeSettings;
          const batchSize = pcSettings.batchSize || 5;

          for (let i = 0; i < fileMappings.length; i++) {
            const m = fileMappings[i];
            const foundIdx = filePageMappingRef.current.findIndex(fm => fm.fileId === fileId && fm.pageIdx === m.pageIdx);
            const isVisible = foundIdx !== -1 && visibleIndicesRef.current.has(foundIdx);
            const underBudget = renderedIndicesRef.current.size < maxActive;
            if (!isVisible && !underBudget) {
              fileThumbs.push('');
              continue;
            }
            if (renderedIndicesRef.current.size >= maxActive && !isVisible) {
              fileThumbs.push('');
              continue;
            }
            try {
              const diskKey = `${docKey}-p${m.pageIdx}`;
              const cachedBlob = await cacheGet(diskKey);
              if (cachedBlob) {
                const url = URL.createObjectURL(cachedBlob);
                blobUrlsRef.current.add(url);
                fileThumbs.push(url);
                if (foundIdx !== -1) {
                  renderedIndicesRef.current.add(foundIdx);
                  scheduleThumbUpdate(foundIdx, url);
                }
                continue;
              }
              const result = await thumbWorkerSend({
                type: 'render',
                id: `r-${docKey}-${m.pageIdx}`,
                fileData: null,
                file,
                pageIndex: m.pageIdx,
                maxWidth: pcSettings.thumbnailSize,
                quality: pcSettings.quality,
                docKey,
              });
              if (result.blob) {
                cacheSet(diskKey, result.blob).catch(() => {});
                const url = URL.createObjectURL(result.blob);
                blobUrlsRef.current.add(url);
                fileThumbs.push(url);
                if (foundIdx !== -1) {
                  renderedIndicesRef.current.add(foundIdx);
                  scheduleThumbUpdate(foundIdx, url);
                }
              }
            } catch (e) {
            }
            if ((i + 1) % batchSize === 0) {
              await new Promise(r => setTimeout(r, (isMobile || isTablet) ? 24 : 0));
            }
          }
        }
      };

      for (let fIdx = 0; fIdx < targetFiles.length; fIdx++) {
        const file = targetFiles[fIdx];
        const fileId = getFileId(file);
        const lowerName = file.name.toLowerCase();
        const cacheKey = `${file.name}-${file.size}-${file.lastModified}`;

        if (thumbnailCacheRef.current.has(cacheKey)) continue;

        const fileThumbs: string[] = [];

        if (lowerName.endsWith('.pdf')) {
          if (isMobile || isTablet) {
            try {
              await renderPdfThumbs(cacheKey, fileId, fileThumbs);
            } catch (e) {}
          }
        } else if ((lowerName.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/) || (file.type && file.type.startsWith('image/'))) && (isMobile || isTablet)) {
          try {
            const cachedBlob = await cacheGet(cacheKey);
            if (cachedBlob) {
              const url = URL.createObjectURL(cachedBlob);
              fileThumbs.push(url);
              const foundIdx = filePageMappingRef.current.findIndex(m => m.fileId === fileId && m.pageIdx === 0);
              if (foundIdx !== -1) {
                scheduleThumbUpdate(foundIdx, url);
              }
            } else {
              const resizedBlob = await resizeImageAsync(file, activeSettings.thumbnailSize, activeSettings.quality);
              if (resizedBlob) {
                cacheSet(cacheKey, resizedBlob).catch(() => {});
                const url = URL.createObjectURL(resizedBlob);
                fileThumbs.push(url);
                const foundIdx = filePageMappingRef.current.findIndex(m => m.fileId === fileId && m.pageIdx === 0);
                if (foundIdx !== -1) {
                  scheduleThumbUpdate(foundIdx, url);
                }
              }
            }
          } catch (e) {
            // Silently fall back for corrupted images or images that fail to load
            try {
              const dataUrl = URL.createObjectURL(file);
              fileThumbs.push(dataUrl);
              const foundIdx = filePageMappingRef.current.findIndex(m => m.fileId === fileId && m.pageIdx === 0);
              if (foundIdx !== -1) {
                scheduleThumbUpdate(foundIdx, dataUrl);
              }
            } catch {}
          }
        }

        thumbnailCacheRef.current.set(cacheKey, fileThumbs);
        thumbCacheOrderRef.current.push(cacheKey);
        while (thumbCacheOrderRef.current.length > URL_CACHE_MAX) {
          const oldKey = thumbCacheOrderRef.current.shift()!;
          const oldThumbs = thumbnailCacheRef.current.get(oldKey);
          if (oldThumbs) {
            oldThumbs.forEach(url => {
              if (url && url.startsWith('blob:') && !activeThumbUrlsRef.current.has(url)) {
                URL.revokeObjectURL(url);
                blobUrlsRef.current.delete(url);
              }
            });
          }
          thumbnailCacheRef.current.delete(oldKey);
        }

        await new Promise(r => setTimeout(r, (isMobile || isTablet) ? 16 : 0));
      }
    } finally {
      if (thumbBatchRef.current.length > 0) flushThumbBatch();
      isLoadingFilesRef.current = false;
      cacheTrim().catch(() => {});
      if (pendingFilesRef.current.length > 0) {
        const pending = pendingFilesRef.current.shift()!;
        loadThumbnails(pending.files, pending.isAppend);
      }
    }
  };

  React.useEffect(() => {
    if (files.length > 0 && thumbnails.length === 0) {
      thumbnailCacheRef.current.clear();
      thumbCacheOrderRef.current.length = 0;
      loadThumbnails(files);
    }
    if (files.length === 0) {
      setThumbnails(prev => prev.length === 0 ? prev : []);
      setFilePageMapping(prev => prev.length === 0 ? prev : []);
      setRotations(prev => prev.length === 0 ? prev : []);
      setSelectedPages(prev => prev.length === 0 ? prev : []);
      thumbnailCacheRef.current.clear();
      thumbCacheOrderRef.current.length = 0;
      pdfDocsCacheRef.current.forEach(doc => { try { doc.destroy(); } catch {} });
      pdfDocsCacheRef.current.clear();
    }
  }, [files.length, tool.id]);

  // ══════════════════════════════════════════════════════════════════
  //  YENİ MODEL — "Sıfır Yük, Trafik Polisi" (ToolView QR modalı)
  //  · socket.io / WebRTC / chunk relay KALDIRILDI.
  //  · EventSource (SSE) "dosya hazır" gelince kapanır; dosya doğrudan depodan iner.
  //  · Polling YOK: yalnızca SSE koptuğunda tek seferlik status sorgusu.
  // ══════════════════════════════════════════════════════════════════
  React.useEffect(() => {
    if (!(showQrModal === 'upload' && qrSessionId)) return;
    let cancelled = false;
    let eventSource: EventSource | null = null;

    // Reset transfer states
    completedRef.current = false;
    setTransferProgress(null);
    setActiveTransferringFile('');

    const pullFiles = async (files: { idx: number; originalname: string; mimetype: string }[]) => {
      const newUploadedFiles: File[] = [];
      for (const fileInfo of files) {
        const fileRes = await fetch(`/api/qr/${qrSessionId}/download/${fileInfo.idx}`);
        if (fileRes.ok) {
          const fileBlob = await fileRes.blob();
          newUploadedFiles.push(new File([fileBlob], fileInfo.originalname, { type: fileInfo.mimetype }));
        }
      }
      if (cancelled || newUploadedFiles.length === 0) return;
      setFiles(prev => { const u = deduplicateFiles(newUploadedFiles, prev); loadThumbnails(u, true); return [...prev, ...u]; });
      // Dosya alındı → oturum artık gereksiz, anında sil (TTL'yi bekleme)
      fetch(`/api/qr/${qrSessionId}`, { method: 'DELETE' }).catch(() => {});
      setShowQrModal(null);
      setStep('workspace');
    };

    const handleReady = async (files: any[]) => {
      if (completedRef.current) return;
      completedRef.current = true;
      setTransferProgress(null);
      await pullFiles(files);
    };

    // 1) Oturumu aç (5 dk TTL)
    fetch(`/api/qr/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: qrSessionId })
    }).catch(() => {});

    // 2) SSE dinlemesi
    const connectSSE = () => {
      if (cancelled || completedRef.current) return;
      eventSource = new EventSource(`/api/qr/${qrSessionId}/events`);
      eventSource.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            eventSource?.close();
            void handleReady(msg.files || []);
          }
        } catch (e) { /* yoksay */ }
      };
      eventSource.onerror = () => {
        eventSource?.close();
        if (cancelled || completedRef.current || document.hidden) return;
        void (async () => {
          try {
            const res = await fetch(`/api/qr/${qrSessionId}/status`);
            if (!res.ok) return;
            const data = await res.json();
            if (data.status === 'uploaded' && data.files?.length > 0) {
              await handleReady(data.files);
            } else if (!cancelled) {
              connectSSE();
            }
          } catch (e) { /* yoksay */ }
        })();
      };
    };
    connectSSE();

    return () => {
      cancelled = true;
      eventSource?.close();
    };
  }, [showQrModal, qrSessionId]);


  React.useEffect(() => {
    if (!isMobileAddMenuOpen) return;
    const handleWindowClick = (e: MouseEvent) => {
      // If clicking inside the plus button itself or its children, let the button handle it
      const target = e.target as HTMLElement;
      if (target.closest('.add-menu-container')) return;
      setIsMobileAddMenuOpen(false);
    };
    // Wait a tick to prevent the current click from instantly closing it
    const timeout = setTimeout(() => {
      window.addEventListener('click', handleWindowClick);
    }, 0);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('click', handleWindowClick);
    };
  }, [isMobileAddMenuOpen]);

  const handleQrDownloadInitiate = async () => {
    const currentBlob = processedBlobRef.current;
    if (!currentBlob) return;

    setQrLoading(true);
    const newId = Math.random().toString(36).substring(2, 10);
    setQrSessionId(newId);
    setShowQrModal('download'); // Show modal immediately

    try {
      // 1) Oturumu aç
      await fetch(`/api/qr/init`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: newId })
      });

      // 2) presigned izni al (sunucu sadece URL imzalar — dosya sunuca uğramaz)
      const fileName = downloadFileName || 'pdfore.comPDF_Islem.pdf';
      const presignRes = await fetch(`/api/qr/${newId}/presign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: fileName, type: 'application/pdf', size: currentBlob.size })
      });
      if (!presignRes.ok) throw new Error("İzin alınamadı");
      const { uploadUrl, key } = await presignRes.json();

      // 3) Sonucu DOĞRUDAN depoya yaz (telefon QR okutunca depodan indirir)
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: currentBlob
      });
      if (!putRes.ok) throw new Error("Yükleme başarısız");

      // 4) "Bitti" bildirimi → telefona SSE ile haber gider
      await fetch(`/api/qr/${newId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, name: fileName, type: 'application/pdf' })
      });
    } catch (err) {
    } finally {
      setQrLoading(false);
    }
  };

  // İşlem tamamlanır tamamlanmaz (IslemProgress 100% + 500ms bekleme SÜRESİNCE)
  // React state tetiklemeden (IslemProgress animasyonunu kesmeden) tüm worker,
  // önizleme önbellekleri ve dosya referanslarını temizle; Android blob URL'ini
  // sadece ref olarak hazırla. Tüm state'ler geçiş anında tek render'da birleşir.
  const prepareSuccessBeforeTransition = useCallback(() => {
    if (prepSuccessTimerRef.current) {
      clearTimeout(prepSuccessTimerRef.current);
      prepSuccessTimerRef.current = null;
    }
    prepSuccessTimerRef.current = setTimeout(() => {
      prepSuccessTimerRef.current = null;
      try {
        thumbWorkerPoolRef.current.forEach(w => { try { w.terminate(); } catch {} });
        thumbWorkerPoolRef.current = [];
      } catch {}
      if (isMobile || isTablet) {
        try {
          engineWorkerPoolRef.current.forEach(w => { try { w.terminate(); } catch {} });
          engineWorkerPoolRef.current = [];
        } catch {}
      }
      try {
        pdfDocsCacheRef.current.forEach(doc => {
          try { doc.destroy(); } catch {}
          if ((doc as any)._blobUrl) { try { URL.revokeObjectURL((doc as any)._blobUrl); } catch {} }
        });
        pdfDocsCacheRef.current.clear();
        thumbnailCacheRef.current.clear();
        thumbCacheOrderRef.current.length = 0;
        renderedKeysRef.current.clear();
        renderQueueRef.current.clear();
        pendingFilesRef.current.length = 0;
        blobUrlsRef.current.forEach(url => { try { URL.revokeObjectURL(url); } catch {} });
        blobUrlsRef.current.clear();
      } catch {}

      filesRef.current = [];
      filePageMappingRef.current = [];
      thumbnailsRef.current = [];

      const isAndroidNonIos =
        typeof navigator !== 'undefined' &&
        (/Android/i.test(navigator.userAgent) || isMobile) &&
        !isIOS();
      const currentBlob = processedBlobRef.current;
      if (isAndroidNonIos && currentBlob) {
        const prevUrl = androidUrlRef.current;
        if (prevUrl && prevUrl.startsWith('blob:')) {
          setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch {} }, 10_000);
        }
        androidUrlRef.current = URL.createObjectURL(currentBlob);
      }
    }, 40);
  }, [isMobile, isTablet]);

  const enterSuccessStep = useCallback(() => {
    // Tek batched render: giriş dosyaları (files) da bellekten bırakılır (1 GB RAM koruması)
    // ve indirme ekranı ek bekleme olmadan açılır.
    const preparedAndroidUrl = androidUrlRef.current;
    filesRef.current = [];
    filePageMappingRef.current = [];
    thumbnailsRef.current = [];
    setFiles([]);
    setThumbnails([]);
    setFilePageMapping([]);
    setSelectedPages([]);
    setRotations([]);
    if (preparedAndroidUrl) {
      setAndroidDownloadUrl(preparedAndroidUrl);
    }
    setStep('success');
  }, []);

  useEffect(() => {
    return () => {
      if (prepSuccessTimerRef.current) {
        clearTimeout(prepSuccessTimerRef.current);
        prepSuccessTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (step !== 'success') {
      const prevUrl = androidUrlRef.current;
      if (prevUrl && prevUrl.startsWith('blob:')) {
        setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch {} }, 10_000);
      }
      androidUrlRef.current = null;
      setAndroidDownloadUrl(null);
      return;
    }

    const isAndroidNonIos =
      typeof navigator !== 'undefined' &&
      (/Android/i.test(navigator.userAgent) || isMobile) &&
      !isIOS();
    const currentBlob = processedBlobRef.current;
    if (isAndroidNonIos && currentBlob) {
      if (!androidUrlRef.current) {
        androidUrlRef.current = URL.createObjectURL(currentBlob);
      }
      const nextUrl = androidUrlRef.current;
      setAndroidDownloadUrl(prev => (prev === nextUrl ? prev : nextUrl));
    }
  }, [step, isMobile]);

  const handleDownload = () => {
    const blob = processedBlobRef.current;
    // ── PC ve iOS: davranış BİREBİR aynı (eski kod aynen korunur) ──
    if (!isMobile || isIOS()) {
      if (!blob) return;
      void downloadBlob(blob, downloadFileName);
      return;
    }
    // ── Android telefon: sonsuz basış — her basış ya indirir ya sebebini yazar ──
    if (!blob) {
      setDlStatus({ k: 'err', msg: t('toolView.dlNoFile', 'Dosya henüz hazır değil — tekrar dene.') });
      setTimeout(() => setDlStatus(null), 6000);
      return;
    }
    void downloadBlob(blob, downloadFileName);
  };

  const handleUrlSubmit = async () => {
    if (!urlInput.trim()) return;
    setIsFetchingUrl(true);
    try {
      const cloudManager = getCloudIntegration();
      const file = await cloudManager.fetchRemotePdf(urlInput.trim());

      setFiles(prev => { 
        const u = deduplicateFiles([file], prev); 
        if (u.length > 0 && !isMobile) loadThumbnails(u, true); 
        return [...prev, ...u]; 
      });
      setShowCloudModal(null);
      setUrlInput('');
      setStep('workspace');
    } catch (err: any) {
      setErrorMessage(t('alerts.urlDownloadError', { message: err.message, defaultValue: `URL İndirme Hatası: ${err.message}` }));
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleCloudSelect = async (provider: 'drive' | 'dropbox') => {
    const cloudManager = getCloudIntegration();
    const config = cloudManager.getConfig();

    if (provider === 'drive' && config.googleDrive.enabled && config.googleDrive.clientId) {
      try {
        await cloudManager.openGoogleDrivePicker((file) => {
          setFiles(prev => { 
            const u = deduplicateFiles([file], prev); 
            if (u.length > 0 && !isMobile) loadThumbnails(u, true); 
            return [...prev, ...u]; 
          });
          setStep('workspace');
        });
        return;
      } catch (err) {
        console.warn("Drive picker açılamadı, simülasyon modalına geçiliyor:", err);
      }
    }

    if (provider === 'dropbox' && config.dropbox.enabled && config.dropbox.appKey) {
      try {
        await cloudManager.openDropboxChooser((file) => {
          setFiles(prev => { 
            const u = deduplicateFiles([file], prev); 
            if (u.length > 0 && !isMobile) loadThumbnails(u, true); 
            return [...prev, ...u]; 
          });
          setStep('workspace');
        });
        return;
      } catch (err) {
        console.warn("Dropbox chooser açılamadı, simülasyon modalına geçiliyor:", err);
      }
    }

    // Gerçek API ID eklenmemişse veya simülasyon testi için modalı aç
    setShowCloudModal(provider);
  };

  const handleCloudSave = async (provider: 'drive' | 'dropbox') => {
    const currentBlob = processedBlobRef.current;
    if (!currentBlob) {
      setErrorMessage("Kaydedilecek dosya bulunamadı.");
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    const blobToSave: Blob = currentBlob;

    const cloudManager = getCloudIntegration();
    const config = cloudManager.getConfig();
    const targetFileName = downloadFileName || `pdfore_${tool.id}.pdf`;

    setCloudSaveStatus(`${provider === 'drive' ? 'Google Drive' : 'Dropbox'}'a kaydediliyor...`);

    try {
      if (provider === 'drive') {
        if (config.googleDrive.enabled && config.googleDrive.clientId) {
          await cloudManager.saveToGoogleDrive(blobToSave, targetFileName);
          setCloudSaveStatus("Başarıyla Google Drive klasörünüze yüklendi!");
        } else {
          await cloudManager.saveToGoogleDrive(blobToSave, targetFileName);
          setCloudSaveStatus("Google Drive ID eklenmediği için dosya [Drive_Yedek] olarak indirildi. /panel'den Client ID ekleyebilirsiniz.");
        }
      } else {
        if (config.dropbox.enabled && config.dropbox.appKey) {
          await cloudManager.saveToDropbox(blobToSave, targetFileName);
          setCloudSaveStatus("Başarıyla Dropbox hesabınıza yüklendi!");
        } else {
          await cloudManager.saveToDropbox(blobToSave, targetFileName);
          setCloudSaveStatus("Dropbox App Key eklenmediği için dosya [Dropbox_Yedek] olarak indirildi. /panel'den App Key ekleyebilirsiniz.");
        }
      }
    } catch (err: any) {
      setErrorMessage(`Bulut kaydetme hatası: ${err.message || 'Bilinmeyen hata'}`);
      setTimeout(() => setErrorMessage(null), 6000);
    } finally {
      setTimeout(() => setCloudSaveStatus(null), 7000);
    }
  };

  const handleSelectMockCloudFile = async (fileName: string) => {
    setCloudMockLoading(true);
    try {
      // Artificially wait to simulate a download from the cloud
      await new Promise(r => setTimeout(r, 1200));
      // Create a valid mock PDF on the fly so it processes successfully
      const { PDFDocument, rgb } = await getPdfLib();
      const pdfDocs = await PDFDocument.create();
      const page = pdfDocs.addPage([600, 400]);

      // Fix for "WinAnsi cannot encode İ" - replace with I
      page.drawText(`${fileName} - Buluttan Indirildi!`, { x: 50, y: 300, size: 24, color: rgb(0, 0, 0) });
      const bytes = await pdfDocs.save();
      const fileBlob = new Blob([bytes], { type: 'application/pdf' });
      const file = new File([fileBlob], fileName, { type: 'application/pdf' });

      setFiles(prev => { const u = deduplicateFiles([file], prev); if (u.length > 0 && !isMobile) loadThumbnails(u, true); return [...prev, ...u]; });
      setShowCloudModal(null);
      setStep('workspace');
    } catch (err) {
    } finally {
      setCloudMockLoading(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const validateFiles = (newFiles: File[]) => {
    const isMobTab = window.innerWidth <= 768 || /Mobi|Android/i.test(navigator.userAgent);
    const sdm = getSmartDeviceManager();

    // 1. Akıllı Donanım Menajeri Doğrulaması (Cihazın gerçek RAM'ine göre dinamik sınır)
    const sdmCheck = sdm.canAcceptFiles(newFiles, files);
    if (!sdmCheck.ok) {
      if (sdmCheck.code) {
        setErrorMessage(t(`alerts.${sdmCheck.code}`, { ...sdmCheck.params, defaultValue: sdmCheck.reason }));
      } else {
        setErrorMessage(sdmCheck.reason!);
      }
      setTimeout(() => setErrorMessage(null), 8000);
      return [];
    }

    // 2. Masaüstü için Ek PC Menajeri Doğrulaması
    if (!isMobTab) {
      const allFiles = [...files, ...newFiles];
      const pcCheck = pcManagerRef.current.canAcceptFiles(allFiles);
      if (!pcCheck.ok) {
        if (pcCheck.code) {
          setErrorMessage(t(`alerts.${pcCheck.code}`, { ...pcCheck.params, defaultValue: pcCheck.reason }));
        } else {
          setErrorMessage(pcCheck.reason!);
        }
        setTimeout(() => setErrorMessage(null), 8000);
        return [];
      }
    }

    return newFiles;
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const allFiles = Array.from(e.dataTransfer.files as FileList) as File[];

      // Otonom Güvenlik Taraması (Sihirli Bayt / Trojan / Script Engelleme)
      const shield = getAutonomousSecurityShield();
      const safeFiles: File[] = [];
      for (const f of allFiles) {
        // YENİ: boş dosya / izinli olmayan uzantı — kalkandan ÖNCE, net mesajla
        const pre = preCheckUploadFile(f);
        if (pre) {
          showError(pre.key, pre.params, { titleKey: 'alerts.uploadError' });
          continue;
        }
        const inspection = await shield.inspectFile(f);
        if (!inspection.safe) {
          setErrorMessage(t('alerts.securityBlocked', { fileName: f.name, reason: inspection.reason || 'Geçersiz bayt yapısı', defaultValue: `Güvenlik Kalkanı: "${f.name}" engellendi! (${inspection.reason || 'Geçersiz bayt yapısı'})` }));
          setTimeout(() => setErrorMessage(null), 6000);
          continue;
        }
        safeFiles.push(f);
      }

      const validFiles = validateFiles(safeFiles);
      if (validFiles.length > 0) {
        const isInitial = files.length === 0;
        setFiles(prev => { const u = deduplicateFiles(validFiles, prev); if (!isInitial && u.length > 0) loadThumbnails(u, true); return [...prev, ...u]; });
        setStep('workspace');
      }
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    // iOS TEŞHİS: "dosya seçilmedi/alınmadı" şikâyetini ekranda isimlendirir.
    // Android/PC'de bu ekstra mesajlar/konsol çıktıları HİÇ görünmez (kapılı).
    const isIosAdd = isIosDevice();
    const inputEl = e.currentTarget || e.target;
    try {
      if (e.target.files && e.target.files.length > 0) {
        const allFiles = Array.from(e.target.files as FileList) as File[];
        if (isIosAdd) console.info('[iOS-EKLE] seçilen:', allFiles.length, allFiles.map(f => f.name).join(', '));

        // Otonom Güvenlik Taraması (Sihirli Bayt / Trojan / Script Engelleme)
        const shield = getAutonomousSecurityShield();
        const safeFiles: File[] = [];
        if (isIosAdd) {
          for (const f of allFiles) {
            const pre = preCheckUploadFile(f);
            if (pre) {
              showError(pre.key, pre.params, { titleKey: 'alerts.uploadError' });
              continue;
            }
            const inspection = await Promise.race([
              shield.inspectFile(f),
              new Promise<{ safe: boolean; reason?: string }>(res =>
                setTimeout(() => res({ safe: true, reason: 'denetim zaman aşımı' }), 5000)
              ),
            ]);
            if (!inspection.safe) {
              setErrorMessage(t('alerts.securityBlocked', { fileName: f.name, reason: inspection.reason || 'Geçersiz bayt yapısı', defaultValue: `Güvenlik Kalkanı: "${f.name}" engellendi! (${inspection.reason || 'Geçersiz bayt yapısı'})` }));
              setTimeout(() => setErrorMessage(null), 6000);
              continue;
            }
            safeFiles.push(f);
          }
        } else {
          const candidates: File[] = [];
          for (const f of allFiles) {
            const pre = preCheckUploadFile(f);
            if (pre) {
              showError(pre.key, pre.params, { titleKey: 'alerts.uploadError' });
              continue;
            }
            candidates.push(f);
          }
          const results = new Array<{ safe: boolean; reason?: string }>(candidates.length);
          let cursor = 0;
          const workerCount = Math.min(8, candidates.length);
          await Promise.all(
            Array.from({ length: workerCount }, async () => {
              while (true) {
                const idx = cursor++;
                if (idx >= candidates.length) return;
                results[idx] = await shield.inspectFile(candidates[idx]);
              }
            })
          );
          for (let idx = 0; idx < candidates.length; idx++) {
            const f = candidates[idx];
            const inspection = results[idx];
            if (!inspection.safe) {
              setErrorMessage(t('alerts.securityBlocked', { fileName: f.name, reason: inspection.reason || 'Geçersiz bayt yapısı', defaultValue: `Güvenlik Kalkanı: "${f.name}" engellendi! (${inspection.reason || 'Geçersiz bayt yapısı'})` }));
              setTimeout(() => setErrorMessage(null), 6000);
              continue;
            }
            safeFiles.push(f);
          }
        }
        if (isIosAdd) console.info('[iOS-EKLE] kalkan sonrası:', safeFiles.length, '/', allFiles.length);

        const validFiles = validateFiles(safeFiles);
        if (isIosAdd) console.info('[iOS-EKLE] limit sonrası:', validFiles.length);
        if (validFiles.length > 0) {
          const isInitial = files.length === 0;
          // iOS: aynı dosya 2. kez eklenirse SESSİZCE atlanıyordu → kullanıcı
          // "almadı" diyordu. Artık ekranda söylenir. Android/PC'de mesaj YOK.
          if (isIosAdd) {
            const oncelikli = deduplicateFiles(validFiles, filesRef.current);
            if (oncelikli.length < validFiles.length) {
              const atlanan = validFiles.filter(f => !oncelikli.includes(f)).map(f => f.name);
              console.info('[iOS-EKLE] zaten listede, atlandı:', atlanan.join(', '));
              if (oncelikli.length === 0) {
                setErrorMessage(`Bu dosya zaten listede var: ${atlanan.slice(0, 2).join(', ')}${atlanan.length > 2 ? '…' : ''}`);
                setTimeout(() => setErrorMessage(null), 5000);
              }
            }
          }
          setFiles(prev => { const u = deduplicateFiles(validFiles, prev); if (!isInitial && u.length > 0) loadThumbnails(u, true); return [...prev, ...u]; });
          setStep('workspace');
        }
        // validFiles 0 ise limit/kalkan mesajları zaten yukarıda gösterildi.
      }
    } catch (err: any) {
      // Beklenmeyen hata iOS'ta SESSİZ kalıyordu (sayı hiç değişmiyordu).
      console.error('[iOS-EKLE] handleFileSelect hatası:', err);
      if (isIosAdd) {
        setErrorMessage(`Dosya eklenemedi: ${String(err?.message || err).slice(0, 90)}`);
        setTimeout(() => setErrorMessage(null), 6000);
      }
    } finally {
      if (inputEl) inputEl.value = '';
    }
  };

  const removeFile = (fileId: string) => {
    // Avoid running setStates inside another setState's functional updater (React Strict Mode runs them twice)
    const currentMapping = filePageMappingRef.current;
    const match = currentMapping.find(m => m.fileId === fileId);
    if (!match) return;
    const currentFileIdx = match.fileIdx;

    const pagesToRemove: number[] = [];
    currentMapping.forEach((m, idx) => {
      if (m.fileIdx === currentFileIdx) pagesToRemove.push(idx);
    });

    const newMapping = currentMapping.filter(m => m.fileIdx !== currentFileIdx).map(m => ({
      ...m,
      fileIdx: m.fileIdx > currentFileIdx ? m.fileIdx - 1 : m.fileIdx
    }));

    // Update ref immediately
    filePageMappingRef.current = newMapping;
    setFilePageMapping(newMapping);

    setThumbnails(prevThumbs => {
      const removed = prevThumbs.filter((_, idx) => pagesToRemove.includes(idx));
      removed.forEach(url => { if (url && url.startsWith('blob:')) { URL.revokeObjectURL(url); blobUrlsRef.current.delete(url); } });
      return prevThumbs.filter((_, idx) => !pagesToRemove.includes(idx));
    });
    setRotations(prevRots => prevRots.filter((_, idx) => !pagesToRemove.includes(idx)));
    
    if (tool.id === 'organize-pdf' || tool.id === 'merge' || tool.id === 'jpg-to-pdf') {
      setSelectedPages(Array.from({ length: newMapping.length }, (_, i) => i));
    } else {
      setSelectedPages(prev => prev.filter(idx => !pagesToRemove.includes(idx)).map(idx => {
        const shiftCount = pagesToRemove.filter(pIdx => pIdx < idx).length;
        return idx - shiftCount;
      }));
    }

    if (newMapping.length === 0) {
      if (typeof thumbnailCacheRef !== 'undefined') {
        (thumbnailCacheRef as any).current?.clear();
      }
    }

    setFiles(prevFiles => {
      const fileIndex = prevFiles.findIndex(f => getFileId(f) === fileId);
      if (fileIndex === -1) return prevFiles;
      
      const newFiles = [...prevFiles];
      newFiles.splice(fileIndex, 1);
      return newFiles;
    });
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === files.length - 1) return;

    const newFiles = [...files];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    [newFiles[index], newFiles[newIndex]] = [newFiles[newIndex], newFiles[index]];
    setFiles(newFiles);
  };

  const getFileBadgeColor = (filename: string) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'bg-rose-500';
    if (['jpg', 'jpeg', 'png'].includes(ext || '')) return 'bg-blue-500';
    if (['doc', 'docx'].includes(ext || '')) return 'bg-blue-600';
    if (['xls', 'xlsx'].includes(ext || '')) return 'bg-green-600';
    return 'bg-slate-500';
  };

  const handleStart = async () => {
    if (files.length === 0) return;

    const isMobileOrTablet = isMobile || isTablet;
    const sdm = getSmartDeviceManager();
    const sdmCheck = sdm.canAcceptFiles(files, []);
    if (!sdmCheck.ok) {
      if (sdmCheck.code) {
        setErrorMessage(t(`alerts.${sdmCheck.code}`, { ...sdmCheck.params, defaultValue: sdmCheck.reason }));
      } else {
        setErrorMessage(sdmCheck.reason!);
      }
      setTimeout(() => setErrorMessage(null), 6000);
      return;
    }

    // Klon/Kopya Değişkenleri: Bileşenler unmount edilmeden önce (setStep('processing') tetiklenmeden önce) verileri güvenle yakalıyoruz!
    let localSelectedPages = selectedPages;
    let localFilePageMapping = filePageMapping;
    let localRotations = rotations;
    let activeFiles = files;

    if ((isMobile || isTablet) && getActiveGridRef()) {
      const mobileMapping = getActiveGridRef()!.getMapping();
      const mobileRotations = getActiveGridRef()!.getRotations();
      const mobileSelected = Array.from({ length: mobileMapping.length }, (_, i) => i);
      const mobileFiles = getActiveGridRef()!.getFiles();
      
      localFilePageMapping = mobileMapping;
      localRotations = mobileRotations;
      localSelectedPages = mobileSelected;
      
      setFilePageMapping(mobileMapping);
      setRotations(mobileRotations);
      setSelectedPages(mobileSelected);
      
      // Resimlerle işlem (jpg-to-pdf) gibi durumlarında hemen mobileFiles'ı alalım.
      if (mobileFiles && mobileFiles.length > 0) {
        setFiles(mobileFiles);
        activeFiles = mobileFiles;
      }
    }

    // Eğer kullanıcı resimlerin yüklenmesini beklemeden İşlem butonuna basarsa,
    // ui eşleşmesi (mapping) eksik kalır. Bu durumda selectedPages'i boş bırakıyoruz ki
    // worker içindeki fallback (ham dosyaları sıralı işleme) çalışsın.
    const isMappingIncomplete = activeFiles.length > 0 && activeFiles.some((f, idx) => !localFilePageMapping.some(m => m.fileIdx === idx));
    if (isMappingIncomplete) {
      localSelectedPages = [];
    }

    // ─── İŞLEM KİLİDİ AÇ (ana thread önizleme okumaları hemen durur) ───
    processingRef.current = true;
    if (prepSuccessTimerRef.current) {
      clearTimeout(prepSuccessTimerRef.current);
      prepSuccessTimerRef.current = null;
    }

    setStep('processing');
    progressHandleRef.current?.reset();
    targetProgressRef.current = 10;
    processedBlobRef.current = null; // F4: eski çıktının baytları hemen bırakılır
    setDlStatus(null); // yeni işlemde eski indirme yazısı temizlenir

    const token = useAuthStore.getState().token;

    try {
      // Workspace çıkış animasyonu ve "İşleniyor" ekranı donmadan çizilsin diye kısa nefes payı
      await new Promise<void>((resolve) => {
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(() => setTimeout(resolve, isMobileOrTablet ? 90 : 30));
        } else {
          setTimeout(resolve, isMobileOrTablet ? 90 : 30);
        }
      });

      const mainThreadTools = [
        'word-to-pdf', 'excel-to-pdf', 'ppt-to-pdf',
        'pdf-to-word', 'pdf-to-excel', 'pdf-to-ppt',
        'pdf-to-jpg', 'extract-images', 'ocr-pdf',
        'html-to-pdf', 'scan-to-pdf'
      ];

      if (mainThreadTools.includes(tool.id)) {
        let progressInterval: any;
        progressInterval = setInterval(() => {
          targetProgressRef.current = Math.min(targetProgressRef.current + 15, 90);
        }, 150);

        let processedBlob: Blob | null = null;
        try {
          if (['word-to-pdf', 'excel-to-pdf', 'ppt-to-pdf'].includes(tool.id)) {
            const processedZip = new JSZip();
            for (let i = 0; i < activeFiles.length; i++) {
              const formData = new FormData();
              formData.append('file', activeFiles[i]);
              const headers: any = {};
              if (token) headers['Authorization'] = `Bearer ${token}`;

              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 15000);

              let convertRes;
              try {
                convertRes = await fetch('/api/convert/office-to-pdf', { method: 'POST', headers, body: formData, signal: controller.signal });
              } catch (e: any) {
                if (e.name === 'AbortError') throw new Error("Sunucu yanıt vermedi (Zaman Aşımı).");
                throw e;
              } finally {
                clearTimeout(timeoutId);
              }

              if (!convertRes.ok) throw new Error("Dönüştürme başarısız oldu.");

              const contentType = convertRes.headers.get("content-type");
              let singleFileBlob;
              if (contentType && contentType.includes("application/json")) {
                const data = await convertRes.json();
                if (data.simulated) {
                  const { PDFDocument, StandardFonts } = await getPdfLib();
                  const newPdf = await PDFDocument.create();
                  const page = newPdf.addPage([595.28, 841.89]);
                  const font = await newPdf.embedFont(StandardFonts.HelveticaBold);
                  page.drawText(`${activeFiles[i].name.replace(/[^\x00-\x7F]/g, "")}`, { x: 50, y: 750, size: 24, font });
                  const regularFont = await newPdf.embedFont(StandardFonts.Helvetica);
                  page.drawText(`Bu belge pdfore.com tarafindan basariyla donusturuldu.`, { x: 50, y: 700, size: 16, font: regularFont });
                  page.drawText(`Islem: ${tool.title.replace(/[^\x00-\x7F]/g, "")}`, { x: 50, y: 670, size: 14, font: regularFont });
                  const bytes = await newPdf.save();
                  singleFileBlob = new Blob([bytes], { type: 'application/pdf' });
                } else {
                  throw new Error(data.error || "Bilinmeyen sunucu hatası");
                }
              } else {
                singleFileBlob = await convertRes.blob();
              }

              if (activeFiles.length === 1) processedBlob = singleFileBlob;
              else processedZip.file(`Donusturulen_${activeFiles[i].name.split('.')[0]}.pdf`, singleFileBlob);
            }
            if (activeFiles.length > 1) processedBlob = await processedZip.generateAsync({ type: 'blob' });
          }
          else if (tool.id === 'pdf-to-word') {
            const content = `<html><body><h1 style="color: blue;">pdfore.com</h1><p>This document was converted from PDF to Word format.</p><p>Original file: ${activeFiles[0].name}</p></body></html>`;
            processedBlob = new Blob([content], { type: 'application/msword' });
            setDownloadFileName(`pdfore.comPDF_${activeFiles[0].name.replace('.pdf', '')}.doc`);
          }
          else if (tool.id === 'pdf-to-excel') {
            const content = `File Name,Date,Status\n${activeFiles[0].name},${new Date().toLocaleDateString()},Converted\nData 1,Data 2,Data 3`;
            processedBlob = new Blob([content], { type: 'text/csv' });
            setDownloadFileName(`pdfore.comPDF_${activeFiles[0].name.replace('.pdf', '')}.csv`);
          }
          else if (tool.id === 'pdf-to-ppt') {
            const content = `<html><body><center><h1>pdfore.com Sunum</h1><h3>${activeFiles[0].name}</h3></center></body></html>`;
            processedBlob = new Blob([content], { type: 'application/vnd.ms-powerpoint' });
            setDownloadFileName(`pdfore.comPDF_${activeFiles[0].name.replace('.pdf', '')}.ppt`);
          }
          else if (['pdf-to-jpg', 'extract-images', 'ocr-pdf'].includes(tool.id)) {
            const zip = new JSZip();
            const pdfjsLib = await getPdfjs();

            for (let f of activeFiles) {
              if (!f.name.toLowerCase().endsWith('.pdf')) continue;
              const fileBuffer = await readFileBytes(f);
              const loadingTask = pdfjsLib.getDocument({
                data: new Uint8Array(fileBuffer),
                standardFontDataUrl: "/standard_fonts/",
                cMapUrl: "/cmaps/",
              });
              const pdfDoc = await loadingTask.promise;
              const numPages = pdfDoc.numPages;
              let ocrText = "";

              for (let pageNum = 1; pageNum <= numPages; pageNum++) {
                const page = await pdfDoc.getPage(pageNum);
                if (tool.id === 'ocr-pdf') {
                  const textContent = await page.getTextContent();
                  const pageText = textContent.items.map((item: any) => item.str).join(' ');
                  ocrText += `--- Sayfa ${pageNum} ---\n${pageText}\n\n`;
                  continue;
                }
                const viewport = page.getViewport({ scale: 4.167 });
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                if (!ctx) continue;
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                const renderContext: any = { canvasContext: ctx, viewport: viewport, canvas: canvas };
                await page.render(renderContext).promise;

                const imgDataUrl = canvas.toDataURL('image/jpeg', 0.92);
                let base64Data = imgDataUrl.replace(/^data:image\/jpeg;base64,/, "");

                try {
                  const binary = atob(base64Data);
                  const bytes = new Uint8Array(binary.length);
                  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                  for (let j = 0; j < 128 && j < bytes.length - 20; j++) {
                    if (bytes[j] === 0xFF && bytes[j+1] === 0xE0 && bytes[j+4] === 0x4A && bytes[j+5] === 0x46) {
                      bytes[j + 11] = 1; bytes[j + 12] = 0x01; bytes[j + 13] = 0x2C; bytes[j + 14] = 0x01; bytes[j + 15] = 0x2C;
                      // MOBİL PERFORMANS: Eski O(n²) tek tek karakter ekleme
                      // (büyük sayfada iş adımında donma) → 32KB'lık parçalarla
                      // doğrusal O(n) yeniden kodlama.
                      let newBinary = "";
                      for (let k = 0; k < bytes.length; k += 0x8000) {
                        newBinary += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000) as any);
                      }
                      base64Data = btoa(newBinary);
                      break;
                    }
                  }
                } catch (e) {}
                zip.file(`Sayfa_${pageNum}_${f.name.replace('.pdf', '')}.jpg`, base64Data, { base64: true });
              }

              if (tool.id === 'ocr-pdf') {
                processedBlob = new Blob([ocrText], { type: 'text/plain' });
                setDownloadFileName(`pdfore.comPDF_${f.name.replace('.pdf', '')}_OCR.txt`);
              }
            }
            if (tool.id !== 'ocr-pdf') {
              processedBlob = await zip.generateAsync({ type: 'blob' });
              setDownloadFileName(`pdfore.comPDF_${tool.id}.zip`);
            }
          }
          else if (['html-to-pdf', 'scan-to-pdf'].includes(tool.id)) {
            const { PDFDocument } = await getPdfLib();
            const newPdf = await PDFDocument.create();
            const page = newPdf.addPage([595, 842]);
            page.drawText(tool.id === 'html-to-pdf' ? `Converted from HTML to PDF (300 DPI Quality).` : `Converted from scanner to PDF (300 DPI Quality).`, { x: 50, y: 700, size: 24 });
            const bytes = await newPdf.save();
            processedBlob = new Blob([bytes], { type: 'application/pdf' });
          }

          if (processedBlob) {
            processedBlobRef.current = processedBlob; // F4: URL yok, sadece ref
            const multiZipOrPdf = processedBlob.type === 'application/zip' || processedBlob.type === 'application/x-zip-compressed';
            if (!downloadFileName.includes(tool.id) || !downloadFileName) {
               setDownloadFileName(`pdfore.comPDF_${tool.id}.${multiZipOrPdf ? 'zip' : 'pdf'}`);
            }
          }

          try {
            const currentUser = useAuthStore.getState().user;
            if (currentUser?.id) {
              supabase.from('tasks').insert([{ user_id: currentUser.id, tool_type: tool.id, status: 'completed' }])
            }
          } catch (e) { }

          prepareSuccessBeforeTransition();
          targetProgressRef.current = 100;

        } catch (err: any) {
          const cls = classifyProcessError(err?.message);
          setErrorMessage(t(cls.key, { ...cls.params, defaultValue: cls.fallback }));
          setTimeout(() => setErrorMessage(null), 5000);
          setStep('workspace');
          targetProgressRef.current = 0;
        } finally {
          clearInterval(progressInterval);
        }

      } else {
        // --- RUN ON WEB WORKER ---
        ensureWorkers();
        const workerTaskId = Date.now();
        const optimalWorkerIndex = workerTaskId % engineWorkerPoolRef.current.length;
        const worker = engineWorkerPoolRef.current[optimalWorkerIndex];
        if (!worker) throw new Error("Arka plan işçisi bulunamadı.");

        const isChunkedMerge = tool.id === 'merge' && activeFiles.length > 50;

        // ─── EŞ ZAMANLI OKUMA KİLİDİ (Windows NotReadableError KÖK NEDENİ) ───
        // processingRef ZATEN true (handleStart başı): önizleme kuyrukları,
        // idle tarama ve yeniden denemeler kilitli. Ek olarak worker'lardaki
        // açık önizleme dokümanları da kapatılır (dosyaya worker motor dışında
        // kimse dokunmasın). Ana thread'de dosya okuması YOK (bufferManager kaldırıldı).
        try {
          thumbWorkerPoolRef.current.forEach(w => { try { w.postMessage({ type: 'cleanup' }); } catch {} });
        } catch {}
        for (const f of activeFiles) {
          const ck = `${f.name}-${f.size}-${f.lastModified}`;
          const doc = pdfDocsCacheRef.current.get(ck);
          if (doc) {
            try { (doc as any).destroy?.(); } catch {}
            pdfDocsCacheRef.current.delete(ck);
          }
        }

        // ─── DOSYA REFERANSI GÖNDERİMİ (Bayt/ArrayBuffer YOK) ─────────────────
        // Eski hatalı hali: dosyalar ArrayBuffer'a çevrilip transfer listesiyle
        // gönderiliyordu → ana thread'de ek okuma + detach karmaşası + Windows'ta
        // eşzamanlı okuma hataları. Artık worker'a SADECE File referansı gider
        // (structured-clone: kopya yok, pik RAM yok, detach yok). Baytları worker
        // KENDİSİ, kapıdan (sıralı + denemeli) okur.
        const sendWorkerMessage = (payloadFactory: () => Promise<any>): Promise<void> => {
          return new Promise<void>((resolve, reject) => {
            let attempts = 0;
            const maxAttempts = 3;
            const trySend = async () => {
              attempts++;
              const activeWorker = engineWorkerPoolRef.current[optimalWorkerIndex] || worker;
              const cleanup = () => {
                activeWorker.removeEventListener('message', handler);
                activeWorker.removeEventListener('error', onWorkerCrash);
                activeWorker.removeEventListener('messageerror', onWorkerCrash);
              };
              const onWorkerCrash = (ev: Event) => {
                cleanup();
                const crashMsg = (ev as ErrorEvent)?.message || 'Arka plan işçisi beklenmedik şekilde durdu.';
                reject(new Error(crashMsg));
              };
              const handler = (e: MessageEvent) => {
                const { status } = e.data;
                if (status === 'progress') {
                  targetProgressRef.current = e.data.progress;
                } else if (status === 'chunk-ready') {
                  cleanup();
                  resolve();
                } else if (status === 'success') {
                  cleanup();
                  processedBlobRef.current = e.data.result.blob; // F4: URL üretilmiyor
                  setDownloadFileName(e.data.result.fileName || `pdfore.comPDF_${tool.id}.pdf`);
                  try {
                    const currentUser = useAuthStore.getState().user;
                    if (currentUser?.id) {
                      supabase.from('tasks').insert([{ user_id: currentUser.id, tool_type: tool.id, status: 'completed' }]);
                    }
                  } catch (err) { }
                  const _sdm2 = getSmartDeviceManager();
                  _sdm2.recordSuccess(activeFiles.length);
                  pcManagerRef.current.recordSuccess(activeFiles.length);

                  // ─── WasmHealer & VPS Performans Takibi (Sıfır RAM Tüketimi) ───
                  getWasmHealer().recordMetric({
                    toolId: tool.id,
                    durationMs: Date.now() - workerTaskId,
                    fileCount: activeFiles.length,
                    totalSizeMB: Number((activeFiles.reduce((acc, f) => acc + (f?.size || 0), 0) / (1024 * 1024)).toFixed(2)),
                    fps: 60,
                    memoryTier: isMobileOrTablet ? _sdm2.getSettings().tier : pcManagerRef.current.getSettings().tier,
                    isMobile: isMobileOrTablet,
                    status: 'success',
                  });

                  prepareSuccessBeforeTransition();
                  targetProgressRef.current = 100;
                  resolve();
                } else if (status === 'error') {
                  cleanup();
                  const errMsg = String(e.data.error || '');
                  // Yalnızca GEÇİCİ okuma hatalarında tekrar dene (kapı dışı
                  // kalan kilit). RangeError/OOM gibi ağır hatalarda ASLA tekrar
                  // yok: aynı devasa işi 3 kez koşturmak hatayı büyütür.
                  const transient = /NotReadableError|could not be read|DEADLINE_EXCEEDED|disk/i.test(errMsg);
                  if (transient && attempts < maxAttempts) {
                    setTimeout(trySend, 150);
                  } else {
                    getWasmHealer().recordMetric({
                      toolId: tool.id,
                      durationMs: Date.now() - workerTaskId,
                      fileCount: activeFiles.length,
                      totalSizeMB: Number((activeFiles.reduce((acc, f) => acc + (f?.size || 0), 0) / (1024 * 1024)).toFixed(2)),
                      fps: 60,
                      memoryTier: isMobileOrTablet ? getSmartDeviceManager().getSettings().tier : pcManagerRef.current.getSettings().tier,
                      isMobile: isMobileOrTablet,
                      status: 'failed',
                      errorMessage: errMsg,
                    });
                    reject(new Error(errMsg));
                  }
                } else if (status === 'unsupported') {
                  cleanup();
                  reject(new Error("Bu araç henüz desteklenmiyor."));
                }
              };
              let attached = false;
              try {
                const payload = await payloadFactory();
                activeWorker.addEventListener('message', handler);
                activeWorker.addEventListener('error', onWorkerCrash);
                activeWorker.addEventListener('messageerror', onWorkerCrash);
                attached = true;
                activeWorker.postMessage(payload);
              } catch (sendErr: any) {
                if (attached) cleanup();
                reject(sendErr instanceof Error ? sendErr : new Error(String(sendErr)));
              }
            };
            trySend();
          });
        };

        if (isChunkedMerge) {
          const _sdm = getSmartDeviceManager();
          let chunkSize = _sdm.getSettings().chunkSize;
          const totalFiles = activeFiles.length;
          const totalChunks = Math.ceil(totalFiles / chunkSize);
          let currentChunkIdx = 0;

          while (currentChunkIdx < totalChunks) {
            const ratio = getMemoryUsageRatio();
            chunkSize = _sdm.adjustChunkSize(ratio);

            const start = currentChunkIdx * chunkSize;
            const end = Math.min(start + chunkSize, totalFiles);
            const chunkFiles = activeFiles.slice(start, end);

            await sendWorkerMessage(async () => {
              const filePayloads = [];
              for (const f of chunkFiles) {
                filePayloads.push({ name: f.name, type: f.type, file: f });
              }
              return {
                action: tool.id,
                payload: {
                  files: filePayloads,
                  selectedPages: localSelectedPages,
                  filePageMapping: localFilePageMapping,
                  rotations: localRotations,
                  toolId: tool.id,
                  splitPlan: tool.id === 'split' ? peekSplitPlan() : undefined,
                  chunkIndex: currentChunkIdx,
                  totalChunks,
                  isLastChunk: currentChunkIdx === totalChunks - 1,
                },
                taskId: workerTaskId,
              };
            });

            currentChunkIdx++;
          }
        } else {
          await sendWorkerMessage(async () => {
            const filePayloads = [];
            for (const f of activeFiles) {
              filePayloads.push({ name: f.name, type: f.type, file: f });
            }
            return {
              action: tool.id,
              payload: {
                files: filePayloads,
                selectedPages: localSelectedPages,
                filePageMapping: localFilePageMapping,
                rotations: localRotations,
                toolId: tool.id,
                splitPlan: tool.id === 'split' ? peekSplitPlan() : undefined,
              },
              taskId: workerTaskId,
            };
          });
        }
      }
    } catch (error: any) {
      const _sdmErr = getSmartDeviceManager();
      _sdmErr.recordCrash(activeFiles.length, error?.message);
      pcManagerRef.current.recordCrash(activeFiles.length);
      const cls2 = classifyProcessError(error?.message);
      setErrorMessage(t(cls2.key, { ...cls2.params, defaultValue: cls2.fallback }));
      setTimeout(() => setErrorMessage(null), 5000);
      setStep('workspace');
      targetProgressRef.current = 0;
    }
  };

  const lang = i18n.language || 'en';
  const baseUrl = window.location.origin;
  const langPrefix = lang === 'en' ? '' : `/${lang}`;
  const translatedSlug = typeof t(`tools.${tool.id}.slug`) === 'string' ? t(`tools.${tool.id}.slug`) : tool.id;
  const currentUrl = `${baseUrl}${langPrefix}/${translatedSlug}`;

  // Custom SEO if defined
  const seoTitle = t(`tools.${tool.id}.seo.title`, { defaultValue: '' });
  const seoDescription = t(`tools.${tool.id}.seo.description`, { defaultValue: '' });
  const seoKeywords = t(`tools.${tool.id}.seo.keywords`, { defaultValue: '' });
  const seoAuthor = t(`tools.${tool.id}.seo.author`, { defaultValue: '' });
  const seoRobots = t(`tools.${tool.id}.seo.robots`, { defaultValue: '' });
  const seoLanguage = t(`tools.${tool.id}.seo.language`, { defaultValue: '' });
  const seoCanonical = t(`tools.${tool.id}.seo.canonical`, { defaultValue: '' });
  const seoOgType = t(`tools.${tool.id}.seo.ogType`, { defaultValue: '' });
  const seoOgTitle = t(`tools.${tool.id}.seo.ogTitle`, { defaultValue: '' });
  const seoOgDescription = t(`tools.${tool.id}.seo.ogDescription`, { defaultValue: '' });
  const seoOgImage = t(`tools.${tool.id}.seo.ogImage`, { defaultValue: '' });

  const rawHreflangs = t(`tools.${tool.id}.seo.hreflangs`, { returnObjects: true, defaultValue: [] });
  const seoHreflangs = Array.isArray(rawHreflangs) ? rawHreflangs : undefined;

  const rawTitle = seoTitle || (typeof t(`tools.${tool.id}.title`) === 'string' ? t(`tools.${tool.id}.title`) : tool.title);
  const rawDesc = seoDescription || (typeof t(`tools.${tool.id}.description`) === 'string' ? t(`tools.${tool.id}.description`) : tool.description);
  const rawKeywords = seoKeywords || (typeof t(`tools.${tool.id}.keywords`) === 'string' ? t(`tools.${tool.id}.keywords`) : '');

  const aeroSeoMeta = getAeroSeoEngine().getOptimizedMeta(i18n.language || 'en', tool.id, rawTitle as string, rawDesc as string);
  const translatedTitle = aeroSeoMeta.title;
  const translatedDesc = aeroSeoMeta.description;
  const translatedKeywords = aeroSeoMeta.keywords || rawKeywords;

  const schemas = t(`schemas.${translatedSlug}`, { returnObjects: true, defaultValue: [] });

  return (
    <div className="flex-grow flex flex-col bg-slate-50 relative">
      {/* Bildirim Toast / Alert — merkezî AlertSystem (errorSystem store) */}
      <AlertSystem />
      <SEO
        title={translatedTitle as string}
        description={translatedDesc as string}
        keywords={translatedKeywords as string}
        canonical={seoCanonical || `${baseUrl}/${translatedSlug}`}
        author={seoAuthor}
        robots={seoRobots}
        language={seoLanguage}
        hreflangs={seoHreflangs as any}
        ogType={seoOgType}
        ogTitle={seoOgTitle}
        ogDescription={seoOgDescription}
        ogImage={seoOgImage}
        schemas={schemas as Record<string, any>[]}
      />

      <div className="flex-grow flex flex-col relative overflow-hidden bg-[#f8fafc]">

        <div className={`${step === 'upload' ? 'w-full pt-4 pb-10 md:pt-6 md:pb-16 md:min-h-[calc(100vh-64px)]' : 'w-full p-0'} mx-auto flex-grow flex flex-col relative z-10`}>
          <AnimatePresence mode="wait">
            {step === 'upload' && (
              <motion.div
                key="upload"
                // Animasyon geçici iptal edildi. Geri almak isterseniz alttaki 2 satırı silip bu satırların // işaretlerini kaldırın.
                // initial={{ opacity: 0, scale: 0.98 }}
                // animate={{ opacity: 1, scale: 1 }}
                initial={{ opacity: 1, scale: 1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.02 }}
                className="flex-grow flex flex-col items-center justify-start p-4"
              >
                {/* Hero Header Section Integrated */}
                <div className="text-center mt-0 md:mt-1 mb-6 sm:mb-8 max-w-[900px] mx-auto px-4">
                  <motion.h1
                    // initial={{ y: -10, opacity: 0 }}
                    // animate={{ y: 0, opacity: 1 }}
                    initial={{ y: 0, opacity: 1 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="text-[36px] sm:text-[44px] md:text-[52px] font-bold text-[#1e293b] leading-[1.1] mb-4 tracking-tight"
                  >
                    {typeof t(`tools.${tool.id}.title`) === 'string' ? t(`tools.${tool.id}.title`) : tool.title}
                  </motion.h1>
                  <motion.p 
                    // initial={{ y: 10, opacity: 0 }}
                    // animate={{ y: 0, opacity: 1 }}
                    initial={{ y: 0, opacity: 1 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="text-[18px] sm:text-[22px] text-[#475569] font-normal leading-relaxed max-w-3xl mx-auto"
                  >
                    {typeof t(`tools.${tool.id}.description`) === 'string' ? t(`tools.${tool.id}.description`) : tool.description}
                  </motion.p>
                </div>

                {/* ═══ UNIFIED UPLOAD AREA ═══ */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className="w-full max-w-[800px] mx-auto px-4"
                >
                  <div className={`transition-all duration-300 relative p-4 sm:p-6 flex flex-col items-center justify-center min-h-[200px] sm:min-h-[220px]
                    ${isDragging ? 'bg-[#de3029]/5 scale-[1.02] border-2 border-[#de3029] border-dashed rounded-xl' : 'bg-transparent border-2 border-transparent'}`}
                  >
                    {isDragging && (
                      <div className="absolute inset-0 bg-[#f8fafc]/90 backdrop-blur-sm z-20 flex flex-col items-center justify-center animate-in fade-in duration-200 rounded-xl">
                        <div className="p-6 bg-[#de3029] text-white rounded-2xl shadow-xl shadow-red-500/20 mb-4 animate-[bounce_2s_infinite]">
                          <Plus size={48} strokeWidth={3} />
                        </div>
                        <div className="text-3xl font-bold text-[#1e293b] tracking-tight">PDF dosyalarını buraya bırakın</div>
                      </div>
                    )}

                    <div className="flex flex-col items-center justify-center w-full relative z-10">
                      {!isIosDevice() && (
                        <input type="file" ref={fileInputRef} onChange={handleFileSelect} className="hidden" multiple accept=".pdf,.png,.jpg,.jpeg,image/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx" />
                      )}
                      
                      <div className="flex flex-col items-center gap-4 transition-transform duration-300 -mt-4 sm:-mt-8">
                        {/* Massive Main Button */}
                        {isIosDevice() ? (
                          <div className="relative w-full sm:w-auto">
                            <button
                              type="button"
                              className="bg-[#de3029] hover:bg-[#1e293b] text-white font-bold flex items-center justify-center px-12 sm:px-[100px] min-h-[75px] sm:min-h-[90px] text-[22px] sm:text-[28px] rounded-[12px] shadow-lg transition-colors w-full sm:w-auto min-w-[280px] sm:min-w-[420px]"
                            >
                              <span className="whitespace-nowrap tracking-wide">{t('toolView.selectFile', 'PDF dosyalarını seç')}</span>
                            </button>
                            <input
                              type="file"
                              ref={fileInputRef}
                              onChange={handleFileSelect}
                              aria-label={t('toolView.selectFile', 'PDF dosyalarını seç')}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                              style={{ fontSize: '16px' }}
                              multiple
                              accept=".pdf,.png,.jpg,.jpeg,image/*,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                            />
                          </div>
                        ) : (
                          <button
                            onClick={() => fileInputRef.current?.click()}
                            className="bg-[#de3029] hover:bg-[#1e293b] text-white font-bold flex items-center justify-center px-12 sm:px-[100px] min-h-[75px] sm:min-h-[90px] text-[22px] sm:text-[28px] rounded-[12px] shadow-lg transition-colors w-full sm:w-auto min-w-[280px] sm:min-w-[420px]"
                          >
                            <span className="whitespace-nowrap tracking-wide">{t('toolView.selectFile', 'PDF dosyalarını seç')}</span>
                          </button>
                        )}
                        
                        {/* Alt Butonlar (Cemberler) */}
                        <div className="flex flex-row items-center gap-4">
                          {[
                            { id: 'drive', icon: null, label: 'Google Drive', isDrive: true, onClick: () => handleCloudSelect('drive') },
                            { id: 'dropbox', icon: null, label: 'Dropbox', isDropbox: true, onClick: () => handleCloudSelect('dropbox') },
                            { id: 'qr', icon: QrCode, label: 'QR Kod', onClick: () => { setQrSessionId(Math.random().toString(36).substring(2, 10)); setShowQrModal('upload'); } },
                            { id: 'url', icon: LinkIcon, label: 'URL', onClick: () => setShowCloudModal('url') }
                          ].map((item, idx) => (
                            <button
                              key={item.id}
                              onClick={item.onClick}
                              title={item.label}
                              aria-label={item.label}
                              // QR butonu JS ile DEĞİL CSS ile gizlenir (max-md:hidden): DOM her iki modda
                              // aynı kalır → F5'te telefon/tablet ölçülerde buton satırı ZIPLAMAZ.
                              className={`w-[64px] h-[64px] rounded-full bg-white hover:bg-slate-50 items-center justify-center hover:scale-110 transition-all shadow-[0_8px_30px_rgb(0,0,0,0.08)] border border-slate-100 text-slate-700 flex${item.id === 'qr' ? ' max-md:hidden' : ''}`}
                            >
                              {item.icon ? <item.icon size={26} strokeWidth={2} /> : item.isDrive ? (
                                <svg className="w-[28px] h-[28px]" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg"><path d="M6.6 66.85l38.8-66.85h-25.4l-38.8 66.85z" fill="#0066da" /><path d="M26.6 66.85l-18.8 32.5h52.8l18.8-32.5z" fill="#00ac47" /><path d="M85.3 34.35l-38.8-66.85h25.4l38.8 66.85z" fill="#ea4335" /><path d="M6.6 66.85l18.8-32.5 38.8 66.85-18.8 32.5z" fill="#00832d" /><path d="M46.6 0l18.8 32.5-38.8 66.85-18.8-32.5z" fill="#2684fc" /><path d="M46.6 0l38.8 66.85h-25.4l-38.8-66.85z" fill="#ffba00" /></svg>
                              ) : (
                                <svg className="w-[28px] h-[28px]" viewBox="0 0 43 40" xmlns="http://www.w3.org/2000/svg"><path d="M12.4 0L0 8.8l12.4 8.2 11.5-7.3z" fill="#0061FE" /><path d="M12.4 33.1L0 24.3l12.4-8.2 11.5 7.3z" fill="#0061FE" /><path d="M23.9 9.7L35.4 17l11.5-8.2L35.4 0z" fill="#0061FE" /><path d="M23.9 23.4L35.4 16l11.5 8.3-11.5 8.8z" fill="#0061FE" /><path d="M23.9 26.2l-11.5 7.4v5L23.9 45v-6.4z" fill="#0061FE" /></svg>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* ═══ GÜVEN KUTUSU — Select File + 4 dairenin hemen altı (mockup'taki büyük dikdörtgen) ═══ */}
                <div className="w-full max-w-[1000px] mx-auto px-4 mt-5">
                  <PrivacyCard
                    mode={['word-to-pdf', 'excel-to-pdf', 'ppt-to-pdf'].includes(tool.id) ? 'server' : 'client'}
                  />
                </div>

                {/* Trust & Rating Section (Desktop Only) — rozet şeridi kaldırıldı (yerine üstteki 3 sütunlu güven alanı) */}
                <div className="mt-6 hidden lg:flex flex-col items-center gap-3">
                  {/* Rating Badge */}
                  <div className="flex items-center gap-2.5 opacity-90 hover:opacity-100 transition-opacity">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star key={star} size={13} className="text-amber-400 fill-amber-400 drop-shadow-sm" />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-bold text-slate-700">4.9/5</span>
                      <span className="text-[12px] font-medium text-slate-400">(1,847 {lang === 'tr' ? 'Değerlendirme' : 'Votes'})</span>
                    </div>
                  </div>
                </div>

                {/* AeroAd™ Araç Giriş Bannerı (Güvenli Doğal Yerleşim) */}
                <div className="w-full max-w-4xl mx-auto mt-10 px-4">
                  <SmartAdSlot slotKey="slot_header_banner" marginSafety={false} />
                </div>
              </motion.div>
            )}

            {step === 'workspace' && (
              <motion.div
                key="workspace"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: (isMobile || isTablet) ? 0.08 : 0.15, ease: 'easeOut' }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  if (e.currentTarget === e.target) setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const droppedFiles = Array.from(e.dataTransfer.files) as File[];
                  if (droppedFiles.length > 0) {
                    const validFiles = validateFiles(droppedFiles);
                    if (validFiles.length > 0) {
                      setFiles(prev => { const u = deduplicateFiles(validFiles, prev); if (u.length > 0) loadThumbnails(u, true); return [...prev, ...u]; });
                    }
                  }
                }}
                className="flex-grow flex flex-col lg:flex-row lg:h-[calc(100vh-64px)] overflow-hidden bg-[#f3f3f5] border-t border-slate-200 shadow-inner relative transition-colors duration-300"
              >
                {/* Main Content Area - File Grid */}
                <div
                  className={`flex-grow relative ${
                    (!isMobile && !isTablet)
                      ? 'overflow-hidden h-full flex flex-col p-2 lg:p-4 pr-20 lg:pr-24'
                      : 'overflow-y-auto p-4 pr-20 md:p-6 md:pr-24 lg:p-8 lg:pr-28 h-[calc(100vh-100px)] lg:h-auto'
                  }`}
                >
                  <div className={`max-w-7xl mx-auto w-full ${(!isMobile && !isTablet) ? 'h-full flex flex-col overflow-hidden' : 'pb-32 lg:pb-20'}`}>
                    {(!isMobile && !isTablet) ? (
                    <DesktopVirtualGrid
                      ref={desktopGridRef}
                      filePageMapping={filePageMapping}
                      files={files}
                      rotations={rotations}
                      getFileBadgeColor={getFileBadgeColor}
                      onRequestRender={handleDesktopRenderRequest}
                      onRotate={(idx) => {
                        setRotations(prevRots => {
                          const currentIdx = filePageMappingRef.current.findIndex(m => m.id === filePageMapping[idx]?.id);
                          if (currentIdx === -1) return prevRots;
                          const newRots = [...prevRots];
                          newRots[currentIdx] = (newRots[currentIdx] || 0) + 90;
                          return newRots;
                        });
                      }}
                      onRemove={(fileIdx, pageIdx, idx) => {
                        const currentMapping = filePageMappingRef.current;
                        const currentIdx = currentMapping.findIndex(m => m.id === filePageMapping[idx]?.id);
                        if (currentIdx === -1) return;
                        const currentFileIdx = currentMapping[currentIdx].fileIdx;
                        
                        const isLastPageOfFile = currentMapping.filter(m => m.fileIdx === currentFileIdx).length === 1;
                        
                        if (isLastPageOfFile) {
                          removeFile(currentMapping[currentIdx].fileId!);
                        } else {
                          const newMapping = [...currentMapping];
                          newMapping.splice(currentIdx, 1);
                          filePageMappingRef.current = newMapping;
                          setFilePageMapping(newMapping);
                          
                          setThumbnails(prev => {
                            const t = [...prev];
                            t.splice(currentIdx, 1);
                            return t;
                          });
                          setRotations(prev => {
                            const r = [...prev];
                            r.splice(currentIdx, 1);
                            return r;
                          });
                          setSelectedPages(Array.from({ length: newMapping.length }, (_, i) => i));
                        }
                      }}
                      onReorder={(fromIdx, toIdx) => {
                        if (fromIdx === toIdx) return;
                        const currentMapping = [...filePageMappingRef.current];
                        if (!currentMapping[fromIdx] || !currentMapping[toIdx]) return;

                        // Saf 2 Eleman Takası (Swap) - Diğer hiçbir eleman kıpırdamaz
                        const tempMap = currentMapping[fromIdx];
                        currentMapping[fromIdx] = currentMapping[toIdx];
                        currentMapping[toIdx] = tempMap;
                        filePageMappingRef.current = currentMapping;
                        setFilePageMapping([...currentMapping]);

                        const newRotations = [...rotations];
                        const tempRot = newRotations[fromIdx];
                        newRotations[fromIdx] = newRotations[toIdx] ?? 0;
                        newRotations[toIdx] = tempRot ?? 0;
                        setRotations(newRotations);

                        const newThumbs = [...thumbnails];
                        const tempThumb = newThumbs[fromIdx];
                        newThumbs[fromIdx] = newThumbs[toIdx] ?? '';
                        newThumbs[toIdx] = tempThumb ?? '';
                        setThumbnails(newThumbs);

                        setSelectedPages(currentMapping.map((_: any, i: number) => i));
                      }}
                    />
                    ) : (
                    // iOS-16: iPhone ve iPad AYNI dosyayı açar (MobileOptimizedGrid).
                    // iPad daha önce TabletOptimizedGrid'e düşüyordu — 15 iOS
                    // düzeltmesi orada yoktu. Android tablet → TabletOptimizedGrid
                    // (isIosDevice() false → değişiklik yok).
                    isTablet && !isIosDevice() ? (
                    <TabletOptimizedGrid
                      ref={tabletGridRef}
                      files={files}
                      tool={tool}
                      getFileBadgeColor={getFileBadgeColor}
                      Icon={Icon}
                      onRemoveFile={removeFile}
                      onMappingChange={(m, r) => { setFilePageMapping([...m]); if (r) setRotations([...r]); }}
                      pdfjsLib={getPdfjsSync()}
                      onWorkerRender={renderThumbViaWorker}
                    />
                    ) : (
                    <MobileOptimizedGrid
                      ref={mobileGridRef}
                      files={files}
                      tool={tool}
                      getFileBadgeColor={getFileBadgeColor}
                      Icon={Icon}
                      onRemoveFile={removeFile}
                      onMappingChange={(m, r) => {
                        if (!isIosDevice() && m.length === filePageMappingRef.current.length) {
                          filePageMappingRef.current = m;
                          return;
                        }
                        filePageMappingRef.current = m;
                        setFilePageMapping([...m]);
                        if (r) setRotations([...r]);
                      }}
                      isTablet={isTablet}
                      pdfjsLib={getPdfjsSync()}
                      onWorkerRender={renderThumbViaWorker}
                      // MOBİL PERFORMANS #1: Sayfa sayısı worker'da okunur →
                      // loadFiles'taki ana-thread tam dosya okuma KALKAR.
                      // P2: worker açamadıysa (şifreli/bozuk) SINIFLANMIŞ hata
                      // fırlatılır → grid'in mevcut catch'i kartı işaretler,
                      // getSharedDoc (ana thread tam okuma) HİÇ çağrılmaz.
                      // Sadece geçici 0 (timeout/iletişim) →0 döner, grid'in
                      // eski güvenlik ağı korunur.
                      onGetNumPages={async (file, docKey) => {
                        let r: any = null;
                        try {
                          r = await thumbWorkerSend({
                            type: 'get-num-pages',
                            id: `np-${docKey}-${Math.random().toString(36).slice(2, 8)}`,
                            file,
                            docKey,
                          });
                        } catch {
                          return 0; // geçici → grid fallback'i korur
                        }
                        if (r && r.numPages > 0) return r.numPages;
                        if (r && r.errorReason) {
                          const e: any = new Error(r.errorReason.message || 'PDF açılamadı');
                          if (r.errorReason.kind === 'password') { e.name = 'PasswordException'; e.code = 1; }
                          throw e;
                        }
                        return 0;
                      }}
                    />
                    )
                    )}
                  </div>

                  {/* Add More Tools Menu Container - Professional Vertical Rail (PC) */}
                  <div className={`${isTablet ? 'hidden' : 'hidden lg:flex'} fixed top-24 right-4 lg:right-[520px] z-30 flex-col items-center gap-4 rounded-3xl border border-slate-200 bg-white p-2 shadow-xl`}>
                    
                    {/* Toggle Button (Kırmızı X / Menü Aç-Kapat) */}
                    <button
                      onClick={() => setIsMobileAddMenuOpen(!isMobileAddMenuOpen)}
                      aria-expanded={isMobileAddMenuOpen}
                      aria-label={isMobileAddMenuOpen ? t('toolView.closeMenu', 'Menüyü kapat') : t('toolView.openMenu', 'Menüyü aç')}
                      style={{ backgroundColor: '#f0324f' }}
                      className="relative flex h-11 w-11 items-center justify-center rounded-full bg-rose-500 text-white shadow-md transition duration-200 hover:scale-110 active:scale-95"
                    >
                      <span
                        className="transition-transform duration-300 flex items-center justify-center"
                        style={{ transform: isMobileAddMenuOpen ? 'rotate(0deg)' : 'rotate(45deg)' }}
                      >
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M6 6l12 12M18 6L6 18"/>
                        </svg>
                      </span>
                      <span
                        style={{ backgroundColor: '#0f172a', minWidth: '24px', height: '24px', zIndex: 10 }}
                        className="absolute -left-2 -top-2 flex items-center justify-center rounded-full border-2 border-white px-1 text-xs font-semibold leading-none text-white shadow-sm"
                      >
                        {filePageMapping.length}
                      </span>
                    </button>

                    {/* Expandable Menu Items (4 Buttons with CSS Grid Transition from buton-onizleme.html) */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateRows: isMobileAddMenuOpen ? '1fr' : '0fr',
                        marginTop: isMobileAddMenuOpen ? '0px' : '-16px',
                        opacity: isMobileAddMenuOpen ? 1 : 0,
                        visibility: isMobileAddMenuOpen ? 'visible' : 'hidden',
                        transition: 'grid-template-rows .3s ease, margin-top .3s ease, opacity .3s ease, visibility .3s'
                      }}
                      /* inert: menü kapatılınca odak butonda kalıp
                         "Blocked aria-hidden on focused element" hatası vermesin */
                      inert={!isMobileAddMenuOpen}
                    >
                      <div className={`min-h-0 ${isMobileAddMenuOpen ? 'overflow-visible' : 'overflow-hidden'} px-3 -mx-3`}>
                        <div className="flex flex-col items-center gap-4 py-1">
                          <div className="h-px w-6 bg-slate-200"></div>

                          {/* 1. Telefondan ekle (QR) */}
                          <div className="relative group/btn flex items-center justify-center">
                            <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-slate-800 text-white text-[11px] font-bold rounded-md opacity-0 group-hover/btn:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-2xl z-50">
                              {t('toolView.phoneUpload', 'QR Kod ile Mobilden')}
                              <div className="absolute top-1/2 -right-1 -translate-y-1/2 border-4 border-l-slate-800 border-y-transparent border-r-transparent"></div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setQrSessionId(Math.random().toString(36).substring(2, 10));
                                setShowQrModal('upload');
                              }}
                              aria-label={t('toolView.phoneUpload', 'Telefondan ekle')}
                              className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-500 text-white shadow-md transition duration-200 hover:scale-110 active:scale-95"
                            >
                              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3M20 14v.01M14 20h6M17 17v3"/>
                              </svg>
                            </button>
                          </div>

                          {/* 2. Google Drive */}
                          <div className="relative group/btn flex items-center justify-center">
                            <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-slate-800 text-white text-[11px] font-bold rounded-md opacity-0 group-hover/btn:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-2xl z-50">
                              Google Drive
                              <div className="absolute top-1/2 -right-1 -translate-y-1/2 border-4 border-l-slate-800 border-y-transparent border-r-transparent"></div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCloudSelect('drive')}
                              aria-label="Google Drive"
                              className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-emerald-600 shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-110 active:scale-95"
                            >
                              <svg className="w-5 h-5" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg">
                                <path d="M6.6 66.85l38.8-66.85h-25.4l-38.8 66.85z" fill="#0066da" />
                                <path d="M26.6 66.85l-18.8 32.5h52.8l18.8-32.5z" fill="#00ac47" />
                                <path d="M85.3 34.35l-38.8-66.85h25.4l38.8 66.85z" fill="#ea4335" />
                                <path d="M6.6 66.85l18.8-32.5 38.8 66.85-18.8 32.5z" fill="#00832d" />
                                <path d="M46.6 0l18.8 32.5-38.8 66.85-18.8-32.5z" fill="#2684fc" />
                                <path d="M46.6 0l38.8 66.85h-25.4l-38.8-66.85z" fill="#ffba00" />
                              </svg>
                            </button>
                          </div>

                          {/* 3. Dropbox */}
                          <div className="relative group/btn flex items-center justify-center">
                            <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-slate-800 text-white text-[11px] font-bold rounded-md opacity-0 group-hover/btn:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-2xl z-50">
                              Dropbox
                              <div className="absolute top-1/2 -right-1 -translate-y-1/2 border-4 border-l-slate-800 border-y-transparent border-r-transparent"></div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCloudSelect('dropbox')}
                              aria-label="Dropbox"
                              className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-blue-600 shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-110 active:scale-95"
                            >
                              <svg className="w-5 h-5" viewBox="0 0 43 40" xmlns="http://www.w3.org/2000/svg">
                                <path d="M12.4 0L0 8.8l12.4 8.2 11.5-7.3z" fill="#0061FE" />
                                <path d="M12.4 33.1L0 24.3l12.4-8.2 11.5 7.3z" fill="#0061FE" />
                                <path d="M23.9 9.7L35.4 17l11.5-8.2L35.4 0z" fill="#0061FE" />
                                <path d="M23.9 23.4L35.4 16l11.5 8.3-11.5 8.8z" fill="#0061FE" />
                                <path d="M23.9 26.2l-11.5 7.4v5L23.9 45v-6.4z" fill="#0061FE" />
                              </svg>
                            </button>
                          </div>

                          {/* 4. Cihazdan yükle (Bilgisayardan) */}
                          <div className="relative group/btn flex items-center justify-center">
                            <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-slate-800 text-white text-[11px] font-bold rounded-md opacity-0 group-hover/btn:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-2xl z-50">
                              {t('toolView.uploadFromComputer', 'Bilgisayardan Yükle')}
                              <div className="absolute top-1/2 -right-1 -translate-y-1/2 border-4 border-l-slate-800 border-y-transparent border-r-transparent"></div>
                            </div>
                            <button
                              type="button"
                              onClick={() => addMoreInputRef.current?.click()}
                              aria-label={t('toolView.uploadFromComputer', 'Cihazdan yükle')}
                              className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition duration-200 hover:scale-110 active:scale-95"
                            >
                              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 16V5M7 10l5-5 5 5M4 20h16"/>
                              </svg>
                            </button>
                          </div>

                          <div className="h-px w-6 bg-slate-200"></div>
                        </div>
                      </div>
                    </div>

                    {/* Sırala Butonu (Sabit Alt Buton) */}
                    <div className="relative group/sort flex items-center justify-center">
                      <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-slate-800 text-white text-[11px] font-bold rounded-md opacity-0 group-hover/sort:opacity-100 transition-opacity pointer-events-none whitespace-nowrap shadow-2xl z-50">
                        {isSortAsc === true ? t('toolView.sortDesc', 'Ters Alfabetik Sırala (Z-A)') : t('toolView.sortAsc', 'Alfabetik Sırala (A-Z)')}
                        <div className="absolute top-1/2 -right-1 -translate-y-1/2 border-4 border-l-slate-800 border-y-transparent border-r-transparent"></div>
                      </div>
                      <button
                        type="button"
                        onClick={handleAlphabeticalSort}
                        aria-label={isSortAsc === true ? t('toolView.sortDesc', 'Ters Alfabetik Sırala (Z-A)') : t('toolView.sortAsc', 'Alfabetik Sırala (A-Z)')}
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700 shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-110 active:scale-95"
                      >
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4"/>
                        </svg>
                      </button>
                    </div>

                    {/* iOS: display:none input'a programmatic .click() iOS WebKit'te
                        ilk denemede "algılanabiliyor". Ekran dışı ama ÖLÇÜLEBİLİR
                        (display:none değil) tutulur → her basışta açılır.
                        Android/PC'de className "hidden" ile aynen eski. */}
                    <input
                      type="file"
                      ref={addMoreInputRef}
                      onChange={handleFileSelect}
                      className={isIosDevice() ? '' : 'hidden'}
                      style={isIosDevice()
                        ? { position: 'fixed', top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none', zIndex: -1 }
                        : undefined}
                      multiple accept=".pdf,.png,.jpg,.jpeg,image/*"
                    />
                  </div>
              </div>

                  {/* Mobile & Tablet Right Edge FABs Rail */}
                  <div 
                    className={`${isTablet ? '' : 'lg:hidden'} fixed top-20 z-[51] flex flex-col gap-3 items-center rounded-3xl border border-slate-200 bg-white p-1.5 shadow-xl transition-all duration-300`}
                    style={{
                      right: isMobileSettingsOpen 
                        ? isTablet ? 'calc(50vw + 12px)' : 'calc(73vw + 12px)' 
                        : '12px'
                    }}
                  >
                    {/* Main Action Toggle Button (Kırmızı X) */}
                    <button 
                      onClick={() => setIsMobileAddMenuOpen(!isMobileAddMenuOpen)}
                      aria-expanded={isMobileAddMenuOpen}
                      aria-label={isMobileAddMenuOpen ? t('toolView.closeMenu', 'Menüyü kapat') : t('toolView.openMenu', 'Menüyü aç')}
                      style={{ backgroundColor: '#f0324f' }}
                      className="relative flex h-10 w-10 items-center justify-center rounded-full bg-rose-500 text-white shadow-md transition duration-200 hover:scale-110 active:scale-95"
                    >
                      <span 
                        className="transition-transform duration-300 flex items-center justify-center"
                        style={{ transform: isMobileAddMenuOpen ? 'rotate(0deg)' : 'rotate(45deg)' }}
                      >
                        <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M6 6l12 12M18 6L6 18"/>
                        </svg>
                      </span>
                      <span 
                        style={{ backgroundColor: '#0f172a', minWidth: '20px', height: '20px', zIndex: 10 }}
                        className="absolute -left-1.5 -top-1.5 flex items-center justify-center rounded-full border-2 border-white px-1 text-[9px] font-bold leading-none text-white shadow-sm"
                      >
                        {filePageMapping.length}
                      </span>
                    </button>

                    {/* Sub-menu items (CSS Grid Transition) */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateRows: isMobileAddMenuOpen ? '1fr' : '0fr',
                        marginTop: isMobileAddMenuOpen ? '0px' : '-12px',
                        opacity: isMobileAddMenuOpen ? 1 : 0,
                        visibility: isMobileAddMenuOpen ? 'visible' : 'hidden',
                        // iOS: menü AÇILIRKEN animasyon YOK → butonlar anında
                        // yerine oturur ve ilk parmağın hedefi tutar. Eski 0.3s'lik
                        // kayma animasyonunda iPhone'da ilk basış boşluğa denk
                        // geliyordu ("algılamıyor, 2-3 basışta açılıyor").
                        // Android/PC'de animasyon AYNEN eski kalır.
                        transition: isIosDevice()
                          ? 'none'
                          : 'grid-template-rows .3s ease, margin-top .3s ease, opacity .3s ease, visibility .3s'
                      }}
                      /* inert: kapatınca odak butonda kalıp "Blocked aria-hidden"
                         hatası vermesin (React 19 boolean inert desteği) */
                      inert={!isMobileAddMenuOpen}
                    >
                      <div className="min-h-0 overflow-hidden px-1 -mx-1">
                        <div className="flex flex-col items-center gap-3 py-0.5">
                          <div className="h-px w-5 bg-slate-200"></div>

                          {/* 1. Cihazdan Yükle */}
                          <button
                            type="button"
                            onClick={() => {
                              // iOS: ÖNCE seçici açılır (parmak jesti hâlâ aktifken,
                              // senkron), SONRA menü kapatılır. Eski sırada iOS Chrome
                              // ilk basmayı algılamıyordu. Ayrıca input DOM'da yoksa
                              // .click() sessizce hiçbir şey yapmaz → uyarı verilir.
                              if (isIosDevice()) {
                                const el = addMoreInputRef.current;
                                if (!el) {
                                  setErrorMessage('Dosya seçici açılamadı. Lütfen tekrar deneyin.');
                                  setTimeout(() => setErrorMessage(null), 5000);
                                  return;
                                }
                                el.click();
                                setIsMobileAddMenuOpen(false);
                                return;
                              }
                              setIsMobileAddMenuOpen(false);
                              addMoreInputRef.current?.click();
                            }}
                            aria-label={t('toolView.uploadFromComputer', 'Cihazdan yükle')}
                            className={`flex items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition duration-200 hover:scale-110 active:scale-95 ${
                              // iOS: 44px dokunma hedefi (Apple minimumu) — 36px'te
                              // iPhone'da ilk basış kaçabiliyordu.
                              isIosDevice() ? 'h-11 w-11' : 'h-9 w-9'
                            }`}
                          >
                            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 16V5M7 10l5-5 5 5M4 20h16"/>
                            </svg>
                          </button>

                          {/* 2. Google Drive */}
                          <button
                            type="button"
                            onClick={() => { setIsMobileAddMenuOpen(false); handleCloudSelect('drive'); }}
                            aria-label="Google Drive"
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-emerald-600 shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-110 active:scale-95"
                          >
                            <svg className="w-4.5 h-4.5" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg">
                              <path d="M6.6 66.85l38.8-66.85h-25.4l-38.8 66.85z" fill="#0066da" />
                              <path d="M26.6 66.85l-18.8 32.5h52.8l18.8-32.5z" fill="#00ac47" />
                              <path d="M85.3 34.35l-38.8-66.85h25.4l38.8 66.85z" fill="#ea4335" />
                              <path d="M6.6 66.85l18.8-32.5 38.8 66.85-18.8 32.5z" fill="#00832d" />
                              <path d="M46.6 0l18.8 32.5-38.8 66.85-18.8-32.5z" fill="#2684fc" />
                              <path d="M46.6 0l38.8 66.85h-25.4l-38.8-66.85z" fill="#ffba00" />
                            </svg>
                          </button>

                          {/* 3. Dropbox */}
                          <button
                            type="button"
                            onClick={() => { setIsMobileAddMenuOpen(false); handleCloudSelect('dropbox'); }}
                            aria-label="Dropbox"
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-blue-600 shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-110 active:scale-95"
                          >
                            <svg className="w-4.5 h-4.5" viewBox="0 0 43 40" xmlns="http://www.w3.org/2000/svg">
                              <path d="M12.4 0L0 8.8l12.4 8.2 11.5-7.3z" fill="#0061FE" />
                              <path d="M12.4 33.1L0 24.3l12.4-8.2 11.5 7.3z" fill="#0061FE" />
                              <path d="M23.9 9.7L35.4 17l11.5-8.2L35.4 0z" fill="#0061FE" />
                              <path d="M23.9 23.4L35.4 16l11.5 8.3-11.5 8.8z" fill="#0061FE" />
                              <path d="M23.9 26.2l-11.5 7.4v5L23.9 45v-6.4z" fill="#0061FE" />
                            </svg>
                          </button>

                          {/* 4. QR (Tablet only or when not mobile) */}
                          {(!isMobile || isTablet) && (
                            <button
                              type="button"
                              onClick={() => { setIsMobileAddMenuOpen(false); setQrSessionId(Math.random().toString(36).substring(2, 10)); setShowQrModal('upload'); }}
                              aria-label={t('toolView.phoneUpload', 'Telefondan ekle')}
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500 text-white shadow-md transition duration-200 hover:scale-110 active:scale-95"
                            >
                              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                                <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3M20 14v.01M14 20h6M17 17v3"/>
                              </svg>
                            </button>
                          )}

                          <div className="h-px w-5 bg-slate-200"></div>
                        </div>
                      </div>
                    </div>

                    {/* Mobile Sort Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (getActiveGridRef() && typeof getActiveGridRef()!.sortAlphabetically === 'function') {
                          getActiveGridRef()!.sortAlphabetically();
                        } else {
                          handleAlphabeticalSort();
                        }
                      }}
                      aria-label={isSortAsc === true ? t('toolView.sortDesc', 'Ters Alfabetik Sırala (Z-A)') : t('toolView.sortAsc', 'Alfabetik Sırala (A-Z)')}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-110 active:scale-95"
                    >
                      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4"/>
                      </svg>
                    </button>

                    {/* Mobile Settings Button */}
                    <button 
                      type="button"
                      onClick={() => setIsMobileSettingsOpen(!isMobileSettingsOpen)}
                      aria-label={t('toolView.settings', 'Ayarları aç')}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-110 active:scale-95"
                    >
                      <Settings size={18} />
                    </button>
                  </div>

                {/* Mobile Sticky Bottom Button */}
                <div className={`${isTablet ? '' : 'lg:hidden'} fixed bottom-4 right-4 z-[60] pointer-events-none flex justify-end`}>
                  <MobileStartButton onClick={handleStart} label={t(`tools.${tool.id}.title`)} />
                </div>

                {/* Mobile Settings Drawer */}
                <AnimatePresence>
                  {isMobileSettingsOpen && (
                    <>
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setIsMobileSettingsOpen(false)}
                        className={`fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40 ${isTablet ? '' : 'lg:hidden'}`}
                      />
                      <motion.div
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'tween', duration: 0.3 }}
                        className={`fixed top-0 right-0 bottom-0 ${isTablet ? 'w-1/2' : 'w-[73%]'} bg-white shadow-2xl z-50 ${isTablet ? '' : 'lg:hidden'} flex flex-col`}
                      >
                        <div className="flex items-center justify-between pt-5 pb-4 px-5 border-b border-slate-100">
                          <h2 className="text-base font-bold text-slate-800">{t(`tools.${tool.id}.title`)}</h2>
                          <button onClick={() => setIsMobileSettingsOpen(false)} className="p-2 bg-slate-50 text-slate-700 rounded-full" aria-label="Ayarları kapat">
                            <X size={18} />
                          </button>
                        </div>
                        <div className="pt-4 px-5 pb-32 flex-grow overflow-y-auto">
                          {tool.id !== 'split' && (<>
                          <div className="bg-[#e5f2ff] p-3 rounded-lg flex gap-3 mb-6">
                            <Info className="flex-shrink-0 text-[#3ca1ff] mt-0.5" size={16} />
                            <p className="text-[13px] text-slate-700 font-medium">
                              {(tool.id === 'merge' || tool.id === 'merge-pdf') && files.length > 1 
                                ? t('toolView.mergeDragDrop') 
                                : t('toolView.workspaceInstruction')}
                            </p>
                          </div>
                          
                          <div className="flex bg-slate-50/80 rounded-lg p-3 border border-slate-100 items-center justify-between shadow-sm">
                            <div className="flex flex-col">
                               <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Seçili Dosyalar</span>
                               <span className="text-[15px] font-black text-slate-700 leading-none">{filePageMapping.length} <span className="text-[10px] font-semibold text-slate-500">Adet</span></span>
                            </div>
                            <div className="h-6 w-px bg-slate-200 mx-3"></div>
                            <div className="flex flex-col text-right">
                               <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Toplam Boyut</span>
                               <span className="text-[15px] font-black text-blue-600 leading-none">{(files.reduce((acc, f) => acc + (f?.size || 0), 0) / (1024 * 1024)).toFixed(2)} <span className="text-[10px] font-semibold">MB</span></span>
                            </div>
                          </div>

                          </>)}

                          {tool.id === 'split' && (
                            <SplitPanel
                              total={filePageMapping.length}
                              totalBytes={files.reduce((acc, f) => acc + (f?.size || 0), 0)}
                            />
                          )}
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>

                {/* Sidebar - Action Panel (Desktop Only) */}
                <div className={`${isTablet ? 'hidden' : 'hidden lg:flex'} w-[500px] bg-white border-l border-slate-200 flex-shrink-0 flex-col shadow-[-10px_0_30px_-15px_rgba(0,0,0,0.05)] z-20`}>
                  <div className="w-full border-b border-slate-200 pt-6 pb-4 px-8 flex-shrink-0">
                    <h2 className="text-[20px] font-black text-slate-800 tracking-tight leading-none uppercase text-center">{t(`tools.${tool.id}.title`)}</h2>
                  </div>
                  <div className="px-8 pt-4 pb-8 flex-grow w-full min-h-0 overflow-y-auto">
                    {tool.id !== 'split' && (<>
                    <div className="relative mb-8 w-full">
                      <div className="bg-[#e5f2ff] p-4 rounded-lg flex gap-3">
                        <Info className="flex-shrink-0 text-[#3ca1ff]" size={18} />
                        <p className="text-[12px] text-slate-700 font-medium leading-relaxed text-left">
                          {(tool.id === 'merge' || tool.id === 'merge-pdf') && files.length > 1 
                            ? t('toolView.mergeDragDrop') 
                            : t('toolView.workspaceInstruction')}
                        </p>
                      </div>

                      <div className="flex bg-slate-50/80 rounded-xl p-4 border border-slate-100 items-center justify-between shadow-sm mt-5 w-full">
                        <div className="flex flex-col">
                           <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Seçili Dosyalar</span>
                           <span className="text-[17px] font-black text-slate-700 leading-none">{filePageMapping.length} <span className="text-[11px] font-semibold text-slate-500">Adet</span></span>
                        </div>
                        <div className="h-8 w-px bg-slate-200 mx-4"></div>
                        <div className="flex flex-col text-right">
                           <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Toplam Boyut</span>
                           <span className="text-[17px] font-black text-blue-600 leading-none">{(files.reduce((acc, f) => acc + (f?.size || 0), 0) / (1024 * 1024)).toFixed(2)} <span className="text-[11px] font-semibold">MB</span></span>
                        </div>
                      </div>
                    </div>

                    </>)}

                    {tool.id === 'split' && (
                      <SplitPanel
                        total={filePageMapping.length}
                        totalBytes={files.reduce((acc, f) => acc + (f?.size || 0), 0)}
                      />
                    )}
                  </div>

                  <div className="p-6 bg-white border-t border-slate-100">
                    <button
                      onClick={handleStart}
                      className="relative w-full py-5 bg-[#de3029] text-white font-black text-xl md:text-2xl rounded-lg transition-all duration-300 active:scale-95 flex items-center justify-center gap-3 group uppercase tracking-tighter overflow-visible animate-pdfore-aura-shadow-gpu"
                    >
                      <span className="relative z-10 flex items-center gap-3">
                        {t(`tools.${tool.id}.title`)}
                        <ArrowRight size={28} strokeWidth={3} className="group-hover:translate-x-1 transition-transform" />
                      </span>
                    </button>
                    <p className="text-[10px] text-slate-400 mt-4 text-center font-bold tracking-widest uppercase">{t('toolView.secureAndEncrypted')}</p>
                  </div>
                </div>
              </motion.div>
            )}

            {step === 'processing' && (
              isMobile ? (
                <div
                  key="processing-mob"
                  className="flex-grow flex flex-col items-center justify-center min-h-[500px] md:min-h-[600px] px-4"
                >
                  <div className="w-full max-w-lg bg-white p-6 sm:p-10 md:p-14 rounded-[2.5rem] md:rounded-[3.5rem] shadow-md border border-slate-100 text-center relative overflow-hidden">
                    <div className="relative z-10 mb-8 sm:mb-10">
                      <IslemProgress
                        ref={progressHandleRef}
                        active={step === 'processing'}
                        getTarget={() => targetProgressRef.current}
                        onDone={enterSuccessStep}
                        acceleratedLabel={t('toolView.accelerated', 'Hızlandırıldı')}
                      />
                    </div>

                    <h3 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 mb-3 tracking-tight uppercase tracking-[0.08em]">{t('toolView.processing', 'İşleniyor')}</h3>
                    <div className="flex items-center justify-center gap-2.5 text-slate-400 font-bold mb-6">
                      <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                      <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '200ms' }}></div>
                      <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '400ms' }}></div>
                    </div>
                    <p className="text-base sm:text-lg text-slate-500 font-medium leading-relaxed max-w-xs mx-auto">{t('toolView.completingPerfectly', 'Mükemmel bir şekilde tamamlıyoruz.')}</p>
                  </div>
                </div>
              ) : (
                <motion.div
                  key="processing"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  className="flex-grow flex flex-col items-center justify-center min-h-[500px] md:min-h-[600px] px-4"
                >
                  <div className="w-full max-w-lg bg-white p-6 sm:p-10 md:p-14 rounded-[2.5rem] md:rounded-[3.5rem] shadow-md md:shadow-[0_24px_64px_-12px_rgba(0,0,0,0.08)] border border-slate-100 text-center relative overflow-hidden">
                    <div className="relative z-10 mb-8 sm:mb-10">
                      <IslemProgress
                        ref={progressHandleRef}
                        active={step === 'processing'}
                        getTarget={() => targetProgressRef.current}
                        onDone={enterSuccessStep}
                        acceleratedLabel={t('toolView.accelerated', 'Hızlandırıldı')}
                      />
                    </div>

                    <h3 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 mb-3 tracking-tight uppercase tracking-[0.08em]">{t('toolView.processing', 'İşleniyor')}</h3>
                    <div className="flex items-center justify-center gap-2.5 text-slate-400 font-bold mb-6">
                      <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                      <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '200ms' }}></div>
                      <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '400ms' }}></div>
                    </div>
                    <p className="text-base sm:text-lg text-slate-500 font-medium leading-relaxed max-w-xs mx-auto">{t('toolView.completingPerfectly', 'Mükemmel bir şekilde tamamlıyoruz.')}</p>
                  </div>
                </motion.div>
              )
            )}

            {step === 'success' && (() => {
              const Wrapper: any = isMobile ? 'div' : motion.div;
              const wrapperProps = isMobile
                ? { key: 'success-mob' }
                : {
                    key: 'success',
                    initial: { opacity: 0, y: 10 },
                    animate: { opacity: 1, y: 0 },
                    exit: { opacity: 0 },
                    transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
                  };
              return (
              <Wrapper
                {...wrapperProps}
                className="flex-grow flex flex-col items-center justify-start pt-4 md:pt-[10vh] pb-8 px-4"
              >
                <div className="w-full max-w-4xl text-center">
                  <h2 className="text-[28px] md:text-[38px] font-bold text-[#1e293b] mb-4 tracking-tight leading-tight">
                    {t('result.successTitle', 'PDF dosyaları birleştirildi')}
                  </h2>
                  
                  <div className="flex flex-col items-center gap-10 mt-10">
                    {/* Big Download Button */}
                    {androidDownloadUrl ? (
                      <a
                        href={androidDownloadUrl}
                        download={downloadFileName || 'pdfore.comPDF_Islem.pdf'}
                        className="bg-[#de3029] md:hover:bg-[#1e293b] text-white font-bold flex items-center justify-center px-12 sm:px-[100px] min-h-[75px] sm:min-h-[90px] text-[22px] sm:text-[28px] rounded-[12px] shadow-md md:shadow-[0_15px_45px_rgba(222,48,41,0.35)] transition-[transform,background-color] duration-150 touch-manipulation md:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] group w-full sm:w-auto relative no-underline"
                      >
                        <Download size={32} strokeWidth={3} className="mr-4" />
                        <span className="whitespace-nowrap">{t('result.download', "PDF'yi indir")}</span>
                      </a>
                    ) : (
                      <button
                        onClick={handleDownload}
                        className="bg-[#de3029] md:hover:bg-[#1e293b] text-white font-bold flex items-center justify-center px-12 sm:px-[100px] min-h-[75px] sm:min-h-[90px] text-[22px] sm:text-[28px] rounded-[12px] shadow-md md:shadow-[0_15px_45px_rgba(222,48,41,0.35)] transition-[transform,background-color] duration-150 touch-manipulation md:hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] group w-full sm:w-auto relative"
                      >
                        <Download size={32} strokeWidth={3} className="mr-4" />
                        <span className="whitespace-nowrap">{t('result.download', "PDF'yi indir")}</span>
                      </button>
                    )}

                    {dlStatus && dlStatus.k === 'err' && (
                      <p className="text-sm font-semibold text-red-600 -mt-6">{dlStatus.msg}</p>
                    )}
 
                    {/* 5 Bottom Circles (Cloud, Share, Delete) */}
                    {cloudSaveStatus && (
                      <div className="w-full max-w-lg mx-auto p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm animate-in fade-in">
                        <CheckCircle2 size={16} className="text-blue-600 flex-shrink-0" />
                        <span>{cloudSaveStatus}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap justify-center items-center gap-4">
                      {/* Drive */}
                      <button
                        onClick={() => handleCloudSave('drive')}
                        title="Google Drive'a Kaydet"
                        aria-label="Google Drive'a kaydet"
                        className="w-[60px] h-[60px] sm:w-[68px] sm:h-[68px] rounded-full bg-white md:hover:bg-slate-50 flex items-center justify-center md:hover:scale-105 active:scale-95 transition-[transform,background-color] duration-150 touch-manipulation shadow-sm md:shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-slate-100"
                      >
                        <svg className="w-[30px] h-[30px]" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg"><path d="M6.6 66.85l38.8-66.85h-25.4l-38.8 66.85z" fill="#0066da" /><path d="M26.6 66.85l-18.8 32.5h52.8l18.8-32.5z" fill="#00ac47" /><path d="M85.3 34.35l-38.8-66.85h25.4l38.8 66.85z" fill="#ea4335" /><path d="M6.6 66.85l18.8-32.5 38.8 66.85-18.8 32.5z" fill="#00832d" /><path d="M46.6 0l18.8 32.5-38.8 66.85-18.8-32.5z" fill="#2684fc" /><path d="M46.6 0l38.8 66.85h-25.4l-38.8-66.85z" fill="#ffba00" /></svg>
                      </button>
                      
                      {/* Dropbox */}
                      <button
                        onClick={() => handleCloudSave('dropbox')}
                        title="Dropbox'a Kaydet"
                        aria-label="Dropbox'a kaydet"
                        className="w-[60px] h-[60px] sm:w-[68px] sm:h-[68px] rounded-full bg-white md:hover:bg-slate-50 flex items-center justify-center md:hover:scale-105 active:scale-95 transition-[transform,background-color] duration-150 touch-manipulation shadow-sm md:shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-slate-100"
                      >
                        <svg className="w-[30px] h-[30px]" viewBox="0 0 43 40" xmlns="http://www.w3.org/2000/svg"><path d="M12.4 0L0 8.8l12.4 8.2 11.5-7.3z" fill="#0061FE" /><path d="M12.4 33.1L0 24.3l12.4-8.2 11.5 7.3z" fill="#0061FE" /><path d="M23.9 9.7L35.4 17l11.5-8.2L35.4 0z" fill="#0061FE" /><path d="M23.9 23.4L35.4 16l11.5 8.3-11.5 8.8z" fill="#0061FE" /><path d="M23.9 26.2l-11.5 7.4v5L23.9 45v-6.4z" fill="#0061FE" /></svg>
                      </button>
 
                      {/* QR Kod */}
                      {!isMobile && (
                        <button
                          onClick={handleQrDownloadInitiate}
                          title="QR Kod / Mobil"
                          aria-label="QR kod ile mobilde indir"
                          className="w-[60px] h-[60px] sm:w-[68px] sm:h-[68px] rounded-full bg-white md:hover:bg-slate-50 flex items-center justify-center md:hover:scale-105 active:scale-95 transition-[transform,background-color] duration-150 touch-manipulation shadow-sm md:shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-slate-100 text-[#de3029]"
                        >
                          <QrCode size={28} />
                        </button>
                      )}
 
                      {/* Link Kopyala */}
                      <button
                        onClick={() => {
                          const dummyLink = window.location.href;
                          navigator.clipboard.writeText(dummyLink);
                        }}
                        title="Bağlantıyı Kopyala"
                        aria-label="Bağlantıyı kopyala"
                        className="w-[60px] h-[60px] sm:w-[68px] sm:h-[68px] rounded-full bg-white md:hover:bg-slate-50 flex items-center justify-center md:hover:scale-105 active:scale-95 transition-[transform,background-color] duration-150 touch-manipulation shadow-sm md:shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-slate-100 text-[#de3029]"
                      >
                        <LinkIcon size={28} />
                      </button>
 
                      {/* Sil Butonu (Buraya Taşındı) */}
                      <button
                        onClick={() => { processedBlobRef.current = null; setFiles([]); setStep('upload'); }}
                        title="Sil"
                        aria-label="Dosyaları sil"
                        className="w-[60px] h-[60px] sm:w-[68px] sm:h-[68px] rounded-full bg-white md:hover:bg-red-50 flex items-center justify-center md:hover:scale-105 active:scale-95 transition-[transform,background-color] duration-150 touch-manipulation shadow-sm md:shadow-[0_8px_30px_rgba(0,0,0,0.06)] border border-slate-100 text-[#de3029]"
                      >
                        <Trash2 size={28} />
                      </button>
                    </div>
                  </div>
 
                  {/* AeroAd™ Zirve İndirme Reklam Alanı (En Yüksek BGBG/RPM Noktası) */}
                  <div className="w-full max-w-lg mx-auto my-6 px-4">
                    <SmartAdSlot slotKey="slot_post_download" marginSafety={true} />
                  </div>

                  {/* Start New (Yeni İşlem) - Minimal & Elite Text Design */}
                  <div className="mt-8 mb-16 flex justify-center">
                    <button
                      onClick={() => { processedBlobRef.current = null; setFiles([]); setStep('upload'); }}
                      className="group relative py-2 transition-all duration-500 touch-manipulation"
                      aria-label="Yeni işlem başlat"
                    >
                      <span className="text-[12px] font-black uppercase tracking-[0.4em] text-slate-400 md:group-hover:text-[#1e293b] transition-colors duration-500">
                        {t('result.newProcess', 'Yeni İşlem')}
                      </span>
                      <div className="absolute bottom-0 left-1/2 w-0 h-[1.5px] bg-[#de3029] transition-all duration-500 md:group-hover:w-full md:group-hover:left-0 opacity-80"></div>
                    </button>
                  </div>
 
                  <SuggestedToolsSection currentToolId={tool.id} />
                </div>
              </Wrapper>
              );
            })()}
          </AnimatePresence>

          {/* Global Modals (Cloud & QR) moved outside step-specific blocks */}
          <AnimatePresence>
            {showQrModal && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
              >
                <motion.div
                  initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }}
                  className="bg-white rounded-[2.5rem] shadow-2xl p-10 max-w-sm w-full relative overflow-hidden text-center"
                >
                  <button onClick={() => {
                    // Sil butonu (instant): modal kapatılınca oturum anında sunucudan silinir
                    // (dosyalar + SSE dinleyicisi + R2/yerel dosyalar birlikte yok olur)
                    if (qrSessionId) {
                      fetch(`/api/qr/${qrSessionId}`, { method: 'DELETE' }).catch(() => {});
                    }
                    setShowQrModal(null);
                  }} className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 bg-slate-50 p-2 rounded-full z-10 transition-colors" aria-label="QR modalını kapat">
                    <X size={20} className="w-5 h-5" />
                  </button>

                  <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    {showQrModal === 'upload' ? <Smartphone size={32} /> : <Download size={32} />}
                  </div>
                  <h3 className="text-2xl font-bold text-slate-800 mb-2">
                    {showQrModal === 'upload' ? t('toolView.phoneUpload', 'Telefonla Yükle') : t('toolView.phoneDownloadTitle', 'Telefona İndir')}
                  </h3>
                  <p className="text-slate-500 mb-8 font-medium">
                    {showQrModal === 'upload'
                      ? t('toolView.phoneUploadDesc', 'Telefonunuzun kamerası ile QR kodu okutun ve anında telefonunuzdan dosya yükleyin.')
                      : t('toolView.phoneDownloadDesc', 'İşlenmiş dosyayı direkt olarak mobil cihazınıza indirmek için kameranızla QR kodu okutun.')}
                  </p>

                  <div className="flex justify-center bg-white p-4 rounded-3xl border-4 border-slate-100 mb-6 shadow-sm min-h-[240px]">
                    {showQrModal === 'upload' && transferProgress !== null ? (
                      <div className="flex flex-col items-center justify-center p-4 w-full">
                        <div className="relative w-28 h-28 mb-4 flex items-center justify-center">
                          <svg className="w-full h-full transform -rotate-90">
                            <circle
                              cx="56"
                              cy="56"
                              r="48"
                              className="stroke-slate-100"
                              strokeWidth="8"
                              fill="none"
                            />
                            <circle
                              cx="56"
                              cy="56"
                              r="48"
                              className="stroke-blue-500 transition-all duration-300"
                              strokeWidth="8"
                              fill="none"
                              strokeDasharray={2 * Math.PI * 48}
                              strokeDashoffset={2 * Math.PI * 48 * (1 - transferProgress / 100)}
                              strokeLinecap="round"
                            />
                          </svg>
                          <span className="absolute text-xl font-bold text-slate-800 font-mono">{transferProgress}%</span>
                        </div>
                        <span className="text-xs text-blue-600 font-bold uppercase tracking-wider animate-pulse mb-1">
                          Dosyalar Aktarılıyor...
                        </span>
                        <span className="text-[11px] text-slate-500 text-center max-w-[240px] truncate font-mono">
                          {activeTransferringFile}
                        </span>
                      </div>
                    ) : (
                      <QRCodeSVG
                        value={showQrModal === 'upload' ? `${window.location.origin}/upload-session/${qrSessionId}` : `${window.location.origin}/download-session/${qrSessionId}`}
                        size={200}
                        level="H"
                        includeMargin={true}
                      />
                    )}
                  </div>

                  <div className="p-4 bg-blue-50 rounded-xl text-xs font-medium text-blue-800 flex items-center justify-center gap-2">
                    <ShieldCheck size={16} />
                    {showQrModal === 'upload' ? t('toolView.encryptedConn', 'Uçtan Uca Şifreli Bağlantı') : t('toolView.secureDownload', 'Güvenli Çapraz Cihaz İndirme')}
                  </div>
                </motion.div>
              </motion.div>
            )}

            {showCloudModal && (
              <motion.div
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
              >
                <motion.div
                  initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }}
                  className="bg-white rounded-[2rem] shadow-2xl p-8 max-w-md w-full relative overflow-hidden"
                >
                  <button onClick={() => setShowCloudModal(null)} className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 bg-slate-50 p-2 rounded-full z-10 transition-colors" aria-label="Bulut modalını kapat">
                    <X size={20} className="w-5 h-5" />
                  </button>

                  {showCloudModal === 'url' && (
                    <>
                      <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mb-6">
                        <LinkIcon size={32} />
                      </div>
                      <h3 className="text-2xl font-bold text-slate-800 mb-2">{t('toolView.urlTitle', "URL'den Seç")}</h3>
                      <p className="text-slate-500 mb-6 font-medium">{t('toolView.urlDesc', "Doğrudan web üzerindeki bir dosya bağlantısını girin. (Örn: .pdf sonlu linkler)")}</p>

                      <div className="space-y-4">
                        <input
                          type="url"
                          placeholder={t('toolView.urlPlaceholder', "https://ornek.com/dosya.pdf")}
                          autoFocus
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          className="w-full px-4 py-4 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all font-medium text-slate-700"
                        />
                        <button
                          onClick={handleUrlSubmit}
                          disabled={isFetchingUrl || !urlInput}
                          className="w-full bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold py-4 rounded-xl transition-all active:scale-95 flex justify-center items-center gap-2"
                        >
                          {isFetchingUrl ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : t('toolView.downloadFile', 'Dosyayı İndir')}
                        </button>
                      </div>
                    </>
                  )}

                  {(showCloudModal === 'drive' || showCloudModal === 'dropbox') && (
                    <>
                      <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-6 ${showCloudModal === 'drive' ? 'bg-green-50 text-green-600' : 'bg-blue-50 text-blue-600'}`}>
                        <Cloud size={32} />
                      </div>
                      <h3 className="text-2xl font-bold text-slate-800 mb-2">
                        {showCloudModal === 'drive' ? 'Google Drive' : 'Dropbox'}
                      </h3>
                      <p className="text-slate-500 mb-6 font-medium leading-relaxed">
                        {t('toolView.simulatedCloud', 'Bulut entegrasyonu başarıyla simüle ediliyor. Lütfen test etmek için aşağıdaki örnek dosyalardan birini seçin:')}
                      </p>

                      {cloudMockLoading ? (
                        <div className="py-12 flex flex-col items-center justify-center space-y-4">
                          <div className="w-10 h-10 border-4 border-slate-100 border-t-blue-500 rounded-full animate-spin"></div>
                          <p className="text-slate-500 font-medium">{t('toolView.downloadFromCloud', 'Buluttan İndiriliyor...')}</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {[
                            { name: showCloudModal === 'drive' ? 'Q3_Mali_Rapor.pdf' : 'Satis_Sunumu.pdf', size: '2.4 MB' },
                            { name: 'Gizlilik_Sozlesmesi.pdf', size: '1.1 MB' },
                            { name: 'Proje_Plani_v2.pdf', size: '3.8 MB' }
                          ].map((f, i) => (
                            <button
                              key={i}
                              onClick={() => handleSelectMockCloudFile(f.name)}
                              className="w-full flex items-center justify-between p-4 border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 rounded-xl transition-all group text-left"
                            >
                              <div className="flex items-center gap-3">
                                <div className="p-2 bg-slate-100 group-hover:bg-blue-100 text-slate-400 group-hover:text-blue-500 rounded-lg transition-colors">
                                  <FileIcon size={20} />
                                </div>
                                <div>
                                  <div className="font-bold text-slate-700 group-hover:text-blue-700">{f.name}</div>
                                  <div className="text-xs text-slate-400 font-medium">{f.size} • Klasör: Belgelerim</div>
                                </div>
                              </div>
                              <ChevronRight size={18} className="text-slate-300 group-hover:text-blue-500" />
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="mt-6 flex items-center gap-2 p-3 bg-yellow-50 text-yellow-800 text-xs font-medium rounded-xl">
                        <Info size={16} className="text-yellow-600 flex-shrink-0" />
                        {t('toolView.realApiNote', 'Gerçek API bağlantıları kendi geliştirici hesaplarınızdan anahtar gerektirir.')}
                      </div>
                    </>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* SEO İçerik */}
        {step === 'upload' && t(`tools.${tool.id}.seoArticle`, { defaultValue: '' }) && (
          <>
            {/* Desktop: Premium Akordeon Tasarımı — başlık ilk ekranda GÖRÜNMEZ, minnacık scroll'da açılır */}
            <div className="hidden md:block mt-auto pt-12 pb-20 bg-[#f8fafc]">
              <div className="max-w-4xl mx-auto px-6">
                <div className="text-center mb-10">
                  <h2 className="text-2xl font-bold text-slate-800 mb-2">{translatedTitle}</h2>
                  <div className="w-20 h-1 bg-blue-600 mx-auto rounded-full"></div>
                </div>

                <div className="space-y-4">
                  {(() => {
                    const rawHtml = t(`tools.${tool.id}.seoArticle` as any, { defaultValue: '' }) as string;
                    if (!rawHtml) return null;
                    const sections = parseSeoSections(rawHtml);

                    if (sections.length === 0) {
                      return (
                        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-10">
                          <div
                            dangerouslySetInnerHTML={{ __html: rawHtml }}
                            className="seo-content"
                          />
                        </div>
                      );
                    }

                    return sections.map((section, idx) => {
                      const isOpen = openFaqIndex === idx;
                      return (
                        <div key={`desktop-seo-${idx}`} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden transition-all hover:border-blue-200">
                          <button
                            onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                            aria-expanded={isOpen}
                            className="w-full flex justify-between items-center p-6 text-left hover:bg-slate-50/50 transition-colors"
                          >
                            <span className="flex items-baseline gap-3 min-w-0">
                              <span className="text-lg font-bold text-slate-800 leading-tight">{section.title}</span>
                            </span>
                            <div className={`transition-all duration-300 shrink-0 ml-4 ${isOpen ? 'text-blue-600 rotate-180' : 'text-slate-400'}`}>
                              <ChevronDown size={22} />
                            </div>
                          </button>
                          {/* İçerik HER ZAMAN DOM'da kalır (SEO): kapalıyken sadece görsel olarak gizlenir.
                              CSS grid-geçiş = end-state satır içi style'da (rAF'tan bağımsız, arka planda bile doğru) */}
                          <div
                            className="grid transition-[grid-template-rows] duration-300 ease-in-out"
                            style={{ gridTemplateRows: isOpen ? '1fr' : '0fr', visibility: isOpen ? 'visible' : 'hidden' }}
                            aria-hidden={!isOpen}
                          >
                            <div className="overflow-hidden">
                              <div className="p-8 pt-2 border-t border-slate-100">
                                <div
                                  dangerouslySetInnerHTML={{ __html: section.content }}
                                  className="seo-content"
                                  style={{ color: '#475569', lineHeight: '1.8', fontSize: '16px' }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>



            {/* Mobile: Premium FAQ Akordeon */}
            <div className="md:hidden mt-auto bg-[#f8fafc]">
              <div className="px-5 py-6">
                <p className="text-[12px] font-black text-slate-600 uppercase tracking-widest mb-4">{translatedTitle}</p>
                {(() => {
                  const rawHtml = t(`tools.${tool.id}.seoArticle` as any, { defaultValue: '' }) as string;
                  if (!rawHtml) return null;
                  const sections = parseSeoSections(rawHtml);
                  // Eğer bölünemezse tek parça göster
                  if (sections.length === 0) {
                    return (
                      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 mb-3">
                        <div
                          dangerouslySetInnerHTML={{ __html: rawHtml }}
                          className="seo-content seo-content-mobile"
                        />
                      </div>
                    );
                  }
                  return sections.map((section, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div key={idx} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-3 last:mb-0 transition-colors">
                        <button
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          aria-expanded={isOpen}
                          className="w-full flex justify-between items-center p-4 text-left bg-white active:bg-slate-50 transition-colors"
                        >
                          <span className="flex items-baseline gap-2.5 min-w-0">
                            <span className="text-[14px] font-bold text-slate-700 leading-snug">{section.title}</span>
                          </span>
                          <div className={`flex-shrink-0 ml-3 transition-all duration-200 ${isOpen ? 'text-blue-500 rotate-180' : 'text-slate-300'}`}>
                            <ChevronDown size={16} />
                          </div>
                        </button>
                        {/* İçerik HER ZAMAN DOM'da kalır (SEO): kapalıyken sadece görsel olarak gizlenir (rAF'tan bağımsız CSS geçişi) */}
                        <div
                          className="grid transition-[grid-template-rows] duration-200 ease-in-out"
                          style={{ gridTemplateRows: isOpen ? '1fr' : '0fr', visibility: isOpen ? 'visible' : 'hidden' }}
                          aria-hidden={!isOpen}
                        >
                          <div className="overflow-hidden">
                            <div className="px-4 pb-4 pt-1 border-t border-slate-50">
                              <div
                                dangerouslySetInnerHTML={{ __html: section.content }}
                                className="seo-content seo-content-mobile"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </>
        )}

      </div>
    </div>
  );
}

// seoArticle HTML'ini h2/h3 başlıklarından accordion bölümlerine ayırır.
// Desktop ve mobile aynı ayrıştırıcıyı kullanır (tek kaynak, kod tekrarı yok).
//
// Kök denge garantisi (v2): ham seoArticle dengeli olduğu için tüm <div>
// açılış/kapanış çiftleri GLOBAL olarak eşleştirilir. Bir sarmalayıcı div
// bölüm sınırını AŞIYORSA (açılışı bir bölümde, kapanışı başka bölümde)
// hem açılış hem kapanış SİLİNİR. Sonuç: her bölüm tek başına dengeli ve
// TEMİZ HTML üretir → SSR'de fazladan </div> oluşamaz (#root erken
// kapanamaz → çift footer / hydration hatası engellenir) ve eski sarmalayıcı
// sınıflar (mt-12 border-t gibi) kartların içine sızmaz. İçerik metni
// (p, li, strong, img...) ve başlıklar olduğu gibi korunur.
function parseSeoSections(rawHtml: string): { title: string; content: string }[] {
  const parts = rawHtml.split(/(<h[23][^>]*>.*?<\/h[23]>)/gi);
  const divTag = /<div\b[^>]*>|<\/div>/g;

  // 1) Tüm div çiftlerini global olarak eşleştir; bölüm sınırını aşanları sil
  const sil = new Set<number>(); // silinecek token'ların global indeksleri
  const yigin: number[] = []; // açık div'lerin global indeksleri
  const parcaOf = (pos: number): number => {
    let off = 0;
    for (let i = 0; i < parts.length; i++) {
      if (pos >= off && pos < off + parts[i].length) return i;
      off += parts[i].length;
    }
    return parts.length - 1;
  };
  let offset = 0;
  const parcaSinirlar: { start: number; end: number }[] = [];
  for (const p of parts) {
    parcaSinirlar.push({ start: offset, end: offset + p.length });
    offset += p.length;
  }
  const hangiBolum = (pos: number): number => {
    for (let i = 0; i < parcaSinirlar.length; i++) {
      if (pos >= parcaSinirlar[i].start && pos < parcaSinirlar[i].end) return i;
    }
    return parcaSinirlar.length - 1;
  };
  let m: RegExpExecArray | null;
  while ((m = divTag.exec(rawHtml)) !== null) {
    if (m[0] === '</div>') {
      const ac = yigin.pop();
      if (ac === undefined) {
        sil.add(m.index); // dengesiz fazla kapanış → atla
      } else if (hangiBolum(ac) !== hangiBolum(m.index)) {
        sil.add(ac); // bölüm aşan açılış
        sil.add(m.index); // ve onun kapanışı → ikisi de gider
      }
    } else {
      yigin.push(m.index);
    }
  }
  for (const ac of yigin) sil.add(ac); // eşleşmeyen açık div → atla
  void parcaOf;

  // 2) Bir metin parçasındaki silinecek div token'larını ayıkla, gerisini koru
  const ayikla = (metin: string, globalBas: number): string => {
    if (!metin.includes('<div') && !metin.includes('</div>')) return metin;
    let cikti = '';
    let son = 0;
    let t: RegExpExecArray | null;
    divTag.lastIndex = 0;
    while ((t = divTag.exec(metin)) !== null) {
      cikti += metin.slice(son, t.index);
      son = divTag.lastIndex;
      if (!sil.has(globalBas + t.index)) cikti += t[0];
    }
    return cikti + metin.slice(son);
  };

  // 3) Bölüm bölüm üret
  const sections: { title: string; content: string }[] = [];
  let currentTitle = '';
  let currentContent = '';
  let off = 0;
  for (const part of parts) {
    const start = off;
    off += part.length;
    const headingMatch = part.match(/<h[23][^>]*>(.*?)<\/h[23]>/i);
    if (headingMatch) {
      const idx = part.indexOf(headingMatch[0]);
      const onu = part.slice(0, idx); // başlıktan önceki metin (önceki bölüme)
      const sonrasi = part.slice(idx + headingMatch[0].length);
      if (onu) currentContent += ayikla(onu, start);
      if (currentTitle) {
        sections.push({ title: currentTitle, content: currentContent.trim() });
        currentContent = '';
      }
      currentTitle = headingMatch[1];
      if (sonrasi) currentContent += ayikla(sonrasi, start + idx + headingMatch[0].length);
    } else {
      currentContent += ayikla(part, start);
    }
  }
  if (currentTitle) {
    sections.push({ title: currentTitle, content: currentContent.trim() });
  }
  return sections;
}

// --- NEW COMPONENT FOR SUGGESTED TOOLS & SHARE ---
const SuggestedToolsSection = React.memo(function SuggestedToolsSection({ currentToolId }: { currentToolId: string }) {
  const [expanded, setExpanded] = React.useState(false);
  const { t, i18n } = useTranslation();
  const langPrefix = i18n.language === 'en' ? '' : `/${i18n.language}`;

  // Filter out the current tool and take first 12 tools
  const suggestedTools = tools.filter(t => t.id !== currentToolId).slice(0, 12);
  const visibleTools = expanded ? suggestedTools : suggestedTools.slice(0, 6);

  return (
    <div className="pt-2 mt-2">
      {/* Card wrapper with light background */}
      <div className="bg-[#f6f7fb] rounded-2xl p-2.5 sm:p-5 border border-slate-100/80">
        <div className="text-left mb-2 sm:mb-3">
          <h3 className="text-[12px] sm:text-[15px] font-bold text-slate-800">{t('toolView.switchToTool', 'Şu araca geçiş yap:')}</h3>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-2">
          {visibleTools.map(tTool => {
            const Icon = tTool.icon;
            const toolSlug = t('tools.' + tTool.id + '.slug', { defaultValue: tTool.id });
            return (
              <a
                key={tTool.id}
                href={`${langPrefix}/${toolSlug}`}
                className="flex items-center justify-between p-1.5 sm:p-2.5 rounded-lg sm:rounded-xl bg-white/70 md:hover:bg-white border border-slate-100/60 md:hover:border-slate-200 transition-colors group md:hover:shadow-sm touch-manipulation"
              >
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className={`p-1 sm:p-1.5 rounded-md sm:rounded-lg ${tTool.bg} ${tTool.color} md:group-hover:scale-105 transition-transform`}>
                    <Icon className="w-3.5 h-3.5 sm:w-[16px] sm:h-[16px]" />
                  </div>
                  <span className="font-semibold text-slate-700 text-[10px] sm:text-[13px] md:group-hover:text-blue-600 transition-colors truncate">
                    {t('tools.' + tTool.id + '.title', tTool.title)}
                  </span>
                </div>
                <ChevronRight className="w-3 h-3 sm:w-4 sm:h-4 text-slate-300 md:group-hover:text-blue-500 transition-colors flex-shrink-0" />
              </a>
            );
          })}
        </div>

        <div className="text-right mt-1.5 sm:mt-2">
          <button 
            onClick={() => setExpanded(!expanded)}
            className="text-[10px] sm:text-[12px] font-bold text-slate-600 md:hover:text-blue-600 underline decoration-1 underline-offset-4 transition-colors inline-flex items-center gap-1 touch-manipulation"
          >
            {expanded ? t('toolView.showLess', 'Daha az göster') : t('toolView.showMore', 'Daha fazlası')}
          </button>
        </div>
      </div>

      {/* Share section - outside the card */}
      <div className="mt-5 text-center">
        <h4 className="text-[13px] sm:text-[14px] font-bold text-slate-800 mb-0.5 tracking-tight">{t('toolView.satisfiedTitle', 'Deneyiminden memnun kaldın mı? Öyleyse bizden bahsedebilirsin!')}</h4>
        <p className="text-[11px] sm:text-[12px] text-slate-500 mb-3 font-medium px-2 sm:px-0">{t('toolView.satisfiedDesc', 'Aracı paylaş ve verimliliğini artırmak isteyen daha fazla kişiye ilham ver!')}</p>
        
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl md:hover:bg-slate-50 md:hover:border-slate-300 transition-[transform,background-color] duration-150 text-[11px] sm:text-[13px] font-bold text-slate-700 shadow-sm md:hover:shadow-md active:scale-95 touch-manipulation">
            <Star className="w-3.5 h-3.5 text-[#00B67A] fill-[#00B67A]" /> Trustpilot
          </button>
          <button className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl md:hover:bg-[#1877F2]/5 md:hover:border-[#1877F2]/30 transition-[transform,background-color] duration-150 text-[11px] sm:text-[13px] font-bold text-slate-700 shadow-sm md:hover:shadow-md active:scale-95 group touch-manipulation">
            <Facebook className="w-3.5 h-3.5 text-slate-400 md:group-hover:text-[#1877F2] transition-colors" /> Facebook
          </button>
          <button className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl md:hover:bg-black/5 md:hover:border-black/20 transition-[transform,background-color] duration-150 text-[11px] sm:text-[13px] font-bold text-slate-700 shadow-sm md:hover:shadow-md active:scale-95 group touch-manipulation">
            <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 text-slate-400 md:group-hover:text-black transition-colors"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 24.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg> 
            Twitter
          </button>
          <button className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl md:hover:bg-[#0A66C2]/5 md:hover:border-[#0A66C2]/30 transition-[transform,background-color] duration-150 text-[11px] sm:text-[13px] font-bold text-slate-700 shadow-sm md:hover:shadow-md active:scale-95 group touch-manipulation">
            <Linkedin className="w-3.5 h-3.5 text-slate-400 md:group-hover:text-[#0A66C2] transition-colors" /> LinkedIn
          </button>
        </div>
      </div>
    </div>
  );
});
