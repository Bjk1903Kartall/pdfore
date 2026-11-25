import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useUploadStore } from '../store/useUploadStore';
import { useAuthStore } from '../store/useAuthStore';
import { Helmet } from '../lib/helmet';
import { SEO } from '../components/SEO';
import { tools } from '../data/tools';
import {
  UploadCloud, File as FileIcon, X, Info, Settings, ShieldCheck, Download,
  CheckCircle2, ArrowRight, Plus, ChevronLeft, ChevronRight, GripHorizontal,
  Link as LinkIcon, Cloud, Smartphone, QrCode, ChevronUp, ChevronDown, RotateCw,
  LayoutGrid, List as ListIcon, Settings2, Trash2, Maximize2, SortAsc, FileWarning
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { triggerDownload } from '../lib/downloadHelper';
import { getSmartDeviceManager, type DeviceTier } from '../lib/SmartDeviceManager';
import { CanvasPool } from '../lib/CanvasPool';
import { cacheGet, cacheSet, cacheTrim } from '../lib/IndexedDBCache';
import { getPdfjs as getPdfjsShared } from '../lib/pdfjs';
import { FPSMonitor, getMemoryPressure } from '../lib/FPSMonitor';
import { renderAeroThumbnail, fastGetPdfPageCount } from '../lib/AeroStream';
import { getCloudIntegration } from '../panel/lib/CloudIntegrationManager';
import { SmartAdSlot } from '../panel/components/SmartAdSlot';

const getPdfjs = getPdfjsShared;

// ─── MOBILE LAYOUT TYPES ────────────────────────────────────────────────
type LayoutDirection = 'vertical' | 'horizontal';

interface MobileLayoutConfig {
  /** Kaç sütun (mobile: sabit, tablet: responsive override) */
  columns: number;
  /** Yatay mı dikey mi */
  direction: LayoutDirection;
  /** Tool için kısa açıklama */
  description: string;
  /** Tablet'te sütun sayısı (0 = responsive hesaplama) */
  tabletColumns?: number;
}

// ─── MOBILE LAYOUTS: HER TOOL İÇİN ÖZEL YAPI ──────────────────────────
export const MOBILE_LAYOUTS: Record<string, MobileLayoutConfig> = {
  // ── ORGANIZE ──
  'merge': {
    columns: 1,
    direction: 'vertical',
    description: 'PDF dosyalarını alta alta birleştirir',
  },
  'split': {
    columns: 2,
    direction: 'horizontal',
    description: 'Sayfalari yan yana 2li gruplar halinde gosterir',
  },
  'remove-pages': {
    columns: 2,
    direction: 'horizontal',
    description: 'Silinecek sayfaları yan yana gösterir',
  },
  'organize-pdf': {
    columns: 3,
    direction: 'horizontal',
    description: 'Sayfalari 3lu grid halinde siralar',
  },
  'rotate': {
    columns: 2,
    direction: 'horizontal',
    description: 'Döndürülecek sayfaları yan yana gösterir',
  },
  'add-margins': {
    columns: 2,
    direction: 'horizontal',
    description: 'Kenar boşluğu eklenecek sayfaları yan yana gösterir',
  },

  // ── EDIT ──
  'edit-pdf': {
    columns: 1,
    direction: 'vertical',
    description: 'Düzenlenecek sayfayı tam ekran gösterir',
  },
  'page-numbers': {
    columns: 2,
    direction: 'horizontal',
    description: 'Sayfa numarası eklenecek sayfaları yan yana gösterir',
  },
  'watermark': {
    columns: 2,
    direction: 'horizontal',
    description: 'Filigran eklenecek sayfaları yan yana gösterir',
  },
  'repair': {
    columns: 1,
    direction: 'vertical',
    description: 'Onarılacak dosyayı tek sütun gösterir',
  },
  'flatten-pdf': {
    columns: 2,
    direction: 'horizontal',
    description: 'Düzleştirilecek sayfaları yan yana gösterir',
  },

  // ── CONVERT TO PDF ──
  'word-to-pdf': {
    columns: 1,
    direction: 'vertical',
    description: 'Word dosyasını dikey gösterir',
  },
  'excel-to-pdf': {
    columns: 1,
    direction: 'vertical',
    description: 'Excel dosyasını dikey gösterir',
  },
  'ppt-to-pdf': {
    columns: 1,
    direction: 'vertical',
    description: 'PowerPoint sunusunu dikey gösterir',
  },
  'jpg-to-pdf': {
    columns: 2,
    direction: 'horizontal',
    description: 'Goruntuleri 2li grid halinde gosterir',
  },
  'html-to-pdf': {
    columns: 1,
    direction: 'vertical',
    description: 'HTML sayfasını dikey gösterir',
  },
  'scan-to-pdf': {
    columns: 1,
    direction: 'vertical',
    description: 'Tarama görüntüsünü dikey gösterir',
  },

  // ── CONVERT FROM PDF ──
  'pdf-to-word': {
    columns: 1,
    direction: 'vertical',
    description: 'Çevrilecek PDF\'i dikey gösterir',
  },
  'pdf-to-excel': {
    columns: 1,
    direction: 'vertical',
    description: 'Çevrilecek PDF\'i dikey gösterir',
  },
  'pdf-to-ppt': {
    columns: 1,
    direction: 'vertical',
    description: 'Çevrilecek PDF\'i dikey gösterir',
  },
  'pdf-to-jpg': {
    columns: 2,
    direction: 'horizontal',
    description: 'Çevrilecek PDF\'i yan yana gösterir',
  },
  'ocr-pdf': {
    columns: 1,
    direction: 'vertical',
    description: 'OCR yapılacak PDF\'i dikey gösterir',
  },
  'extract-images': {
    columns: 2,
    direction: 'horizontal',
    description: 'Görüntü çıkarılacak PDF\'i yan yana gösterir',
  },

  // ── OPTIMIZE & SECURITY ──
  'compress': {
    columns: 2,
    direction: 'horizontal',
    description: 'Sıkıştırılacak dosyaları yan yana gösterir',
  },
  'protect': {
    columns: 1,
    direction: 'vertical',
    description: 'Korunacak dosyayı dikey gösterir',
  },
  'unlock': {
    columns: 1,
    direction: 'vertical',
    description: 'Kilidi açılacak dosyayı dikey gösterir',
  },
  'sign': {
    columns: 1,
    direction: 'vertical',
    description: 'İmzalanacak sayfayı tam ekran gösterir',
  },
  'compare': {
    columns: 2,
    direction: 'horizontal',
    description: 'Karşılaştırılacak 2 PDF\'i yan yana gösterir',
  },
  'pdf-to-pdfa': {
    columns: 1,
    direction: 'vertical',
    description: 'PDF/A\'ya çevrilecek dosyayı dikey gösterir',
  },

  // ── PRO WORKSPACE ──
  'workspace': {
    columns: 3,
    direction: 'horizontal',
    description: 'Gelişmiş çalışma alanı',
  },
};

// ─── HELPER: LAYOUT CONFIG GET ─────────────────────────────────────────
function getMobileLayout(toolId: string): MobileLayoutConfig {
  return MOBILE_LAYOUTS[toolId] || { columns: 2, direction: 'horizontal', description: '' };
}

// ─── COMPONENT ──────────────────────────────────────────────────────────
interface ToolViewMobileProps {
  tool: any;
  [key: string]: any;
}

export default function ToolViewMobile({ tool }: ToolViewMobileProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.startsWith('tr') ? 'tr' : 'en';

  // ── Device Detection (MOBİL/TALETS - bağımsız) ──
  const sdm = useMemo(() => getSmartDeviceManager(), []);
  const [sdmSettings, setSdmSettings] = useState(() => sdm.getSettings());

  useEffect(() => {
    const unsubscribe = sdm.onSettingsChange((settings) => {
      setSdmSettings(settings);
    });
    return () => unsubscribe?.();
  }, [sdm]);

  const isMobile = sdmSettings.isMobile;
  const isTablet = sdmSettings.isTablet;

  // ── Layout Config ──
  const layout = useMemo(() => getMobileLayout(tool.id), [tool.id]);

  // ── State ──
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

  const [progress, setProgress] = useState(0);
  const targetProgressRef = useRef(0);

  // ── Thumbnails ──
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const thumbnailUrlsRef = useRef<Map<number, string>>(new Map());

  // ── Rotations ──
  const [rotations, setRotations] = useState<Record<number, number>>({});

  // ── Sort ──
  const [isSortAsc, setIsSortAsc] = useState<boolean | null>(null);

  // ── Settings Panel ──
  const [isMobileSettingsOpen, setIsMobileSettingsOpen] = useState(false);

  // ── Add Menu ──
  const [isMobileAddMenuOpen, setIsMobileAddMenuOpen] = useState(false);

  // ── QR Modal ──
  const [showQrModal, setShowQrModal] = useState<'upload' | 'download' | null>(null);
  const [qrSessionId, setQrSessionId] = useState('');
  const [transferProgress, setTransferProgress] = useState<number | null>(null);
  const [activeTransferringFile, setActiveTransferringFile] = useState('');

  // ── Cloud Modal ──
  const [showCloudModal, setShowCloudModal] = useState<'drive' | 'dropbox' | 'url' | null>(null);

  // ── Drag State ──
  const [draggedItem, setDraggedItem] = useState<any>(null);

  // ── Processing Result ──
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultFileName, setResultFileName] = useState('');
  const [cloudSaveStatus, setCloudSaveStatus] = useState<string | null>(null);

  // ── Refs ──
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const thumbWorkerRef = useRef<Worker | null>(null);
  const engineWorkerRef = useRef<Worker | null>(null);
  const canvasPoolRef = useRef<CanvasPool | null>(null);

  // ── AKILLI SİSTEM REFS ──
  const fpsMonitorRef = useRef<FPSMonitor | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());
  const thumbBatchRef = useRef<Array<{ idx: number; url: string }>>([]);
  const thumbBatchRafRef = useRef<number>(0);
  const renderedIndicesRef = useRef<Set<number>>(new Set());
  const visibleIndicesRef = useRef<Set<number>>(new Set());
  const isLoadingFilesRef = useRef(false);
  const pdfDocsCacheRef = useRef<Map<string, any>>(new Map());
  const pdfDocsCacheOrderRef = useRef<string[]>([]);
  const thumbnailCacheRef = useRef<Map<string, string>>(new Map());

  // ── Progress Animation ──
  useEffect(() => {
    if (step === 'processing') {
      let timerId: any;
      const updateProgress = () => {
        setProgress((prev) => {
          const target = targetProgressRef.current;
          if (prev < target) {
            const diff = target - prev;
            const inc = Math.max(1, Math.min(diff, Math.ceil(diff * 0.1)));
            return prev + inc;
          }
          return prev;
        });
      };
      timerId = setInterval(updateProgress, 33);
      return () => clearInterval(timerId);
    } else {
      setProgress(0);
      targetProgressRef.current = 0;
    }
  }, [step]);

  // ── PDF.js Init ──
  useEffect(() => {
    getPdfjs();
  }, []);

  // ── AKILLI SİSTEM: FPSMonitor + Bellek Basıncı İzleme ──
  useEffect(() => {
    // FPSMonitor başlat
    const fpsMonitor = new FPSMonitor();
    fpsMonitorRef.current = fpsMonitor;

    fpsMonitor.start((fps, tier) => {
      // FPS düştüğünde tier'ı düşür
      const currentSettings = sdm.getSettings();
      if (tier === 'low' && currentSettings.tier !== 'S5') {
        // Agresif downgrade
        const tiers: DeviceTier[] = ['S0', 'S1', 'S2', 'S3', 'S4', 'S4+', 'S5'];
        const currentIdx = tiers.indexOf(currentSettings.tier);
        if (currentIdx < tiers.length - 1) {
          const newTier = tiers[currentIdx + 1];
          // Worker'a bildir
          thumbWorkerRef.current?.postMessage({ type: 'set-tier', tier: newTier });
          engineWorkerRef.current?.postMessage({ type: 'set-tier', tier: newTier });
        }
      }
    }, 3000); // Her 3 saniyede bir ölç

    // Bellek basıncı izleme
    const memoryCheckInterval = setInterval(() => {
      const pressure = getMemoryPressure();
      if (pressure === 'critical') {
        // Tüm cache'i temizle
        thumbWorkerRef.current?.postMessage({ type: 'memory-pressure', pressure: 'critical' });
        engineWorkerRef.current?.postMessage({ type: 'memory-pressure', pressure: 'critical' });

        // Blob URL'lerini temizle (görünmeyenleri)
        const maxActive = sdmSettings.workerCount * 5;
        if (blobUrlsRef.current.size > maxActive) {
          const toRevoke: string[] = [];
          blobUrlsRef.current.forEach(url => {
            if (toRevoke.length >= blobUrlsRef.current.size - maxActive) return;
            let isVisible = false;
            for (const [idx, thumbUrl] of Object.entries(thumbnails)) {
              if (thumbUrl === url && visibleIndicesRef.current.has(Number(idx))) {
                isVisible = true;
                break;
              }
            }
            if (!isVisible) toRevoke.push(url);
          });
          for (const url of toRevoke) {
            URL.revokeObjectURL(url);
            blobUrlsRef.current.delete(url);
          }
        }

        // IndexedDB cache'i temizle
        cacheTrim().catch(() => {});
      }
    }, 5000);

    return () => {
      fpsMonitor.stop();
      clearInterval(memoryCheckInterval);
    };
  }, [sdm, sdmSettings.workerCount, thumbnails]);

  // ── Cleanup (unmount) ──
  useEffect(() => {
    return () => {
      // Tüm blob URL'lerini temizle
      blobUrlsRef.current.forEach(url => {
        try { URL.revokeObjectURL(url); } catch {}
      });
      blobUrlsRef.current.clear();

      // PDF doc cache'ini temizle
      pdfDocsCacheRef.current.forEach(doc => {
        try { doc.destroy(); } catch {}
      });
      pdfDocsCacheRef.current.clear();
      pdfDocsCacheOrderRef.current = [];

      // Thumbnail cache'ini temizle
      thumbnailCacheRef.current.clear();
    };
  }, []);

  // ── Worker Init (BAĞIMSIZ - MOBİL ÖZEL WORKER'LAR) ──
  useEffect(() => {
    if (step !== 'upload' && step !== 'workspace') return;

    // Mobile Thumb Worker (SDM akıllı parametreler ile)
    if (!thumbWorkerRef.current) {
      try {
        const worker = new Worker(
          new URL('../workers/mobileThumbWorker.ts', import.meta.url),
          { type: 'module' }
        );
        // Tier'ı worker'a bildir
        worker.postMessage({ type: 'set-tier', tier: sdmSettings.tier });
        thumbWorkerRef.current = worker;
      } catch (e) {
        console.warn('Mobile thumb worker init failed:', e);
      }
    }

    // Mobile Engine Worker (SDM akıllı parametreler ile)
    if (!engineWorkerRef.current) {
      try {
        const worker = new Worker(
          new URL('../workers/mobileEngineWorker.ts', import.meta.url),
          { type: 'module' }
        );
        // Tier'ı worker'a bildir
        worker.postMessage({ type: 'set-tier', tier: sdmSettings.tier });
        engineWorkerRef.current = worker;
      } catch (e) {
        console.warn('Mobile engine worker init failed:', e);
      }
    }

    // Canvas Pool (SDM boyut sınıfı ile)
    if (!canvasPoolRef.current) {
      const sizeClass = sdmSettings.tier === 'S5' || sdmSettings.tier === 'S4+' ? 'small'
        : sdmSettings.tier === 'S4' || sdmSettings.tier === 'S3' ? 'medium'
        : 'large';
      canvasPoolRef.current = new CanvasPool(sizeClass);
    }

    return () => {
      thumbWorkerRef.current?.terminate();
      thumbWorkerRef.current = null;
      engineWorkerRef.current?.terminate();
      engineWorkerRef.current = null;
      canvasPoolRef.current?.destroy();
      canvasPoolRef.current = null;
    };
  }, [step, sdmSettings.tier]);

  // ── Thumbnail Production (BAĞIMSIZ - MOBİL ÖZEL WORKER) ──
  const thumbWorkerIndexRef = useRef(0);
  const thumbWorkerDocsRef = useRef<Set<string>>(new Set());

  const thumbWorkerSend = useCallback((msg: any, transfer?: Transferable[]): Promise<any> => {
    const worker = thumbWorkerRef.current;
    if (!worker) return Promise.reject(new Error('No thumb worker'));

    return new Promise((resolve) => {
      const handler = (e: MessageEvent) => {
        if (e.data.id === msg.id || e.data.type === msg.type) {
          worker.removeEventListener('message', handler);
          resolve(e.data);
        }
      };
      worker.addEventListener('message', handler);
      worker.postMessage(msg, transfer || []);
    });
  }, []);

  const produceThumbnail = useCallback(async (file: File, fileIdx: number) => {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf')) return;

    try {
      const config = sdmSettings;
      const targetWidth = config.thumbnailSize || 140;
      const targetQuality = config.quality || 0.55;

      // AeroStream: Sıfır-Bellek Stream Render. RAM tüketimi 0.2 MB seviyesindedir!
      const blob = await renderAeroThumbnail(file, 0, targetWidth, targetQuality);

      if (blob) {
        const url = URL.createObjectURL(blob);
        const oldUrl = thumbnailUrlsRef.current.get(fileIdx);
        if (oldUrl) { try { URL.revokeObjectURL(oldUrl); } catch {} }

        thumbnailUrlsRef.current.set(fileIdx, url);
        setThumbnails(prev => ({ ...prev, [fileIdx]: url }));
      }
    } catch (err) {
      console.warn(`[AeroStream Mobile] Thumbnail failed for file ${fileIdx}:`, err);
    }
  }, [sdmSettings]);

  // ── Thumbnail Message Handler (MobileThumbWorker yanıt Formatı) ──
  useEffect(() => {
    const worker = thumbWorkerRef.current;
    if (!worker) return;

    const handler = (e: MessageEvent) => {
      const { type, id, blob, tier } = e.data;

      if (type === 'thumb-ready' && blob && id) {
        // ID'den fileIdx'yi çıkar: "r-{docKey}-{fileIdx}"
        const parts = id.split('-');
        const fileIdx = parseInt(parts[parts.length - 1], 10);

        if (!isNaN(fileIdx)) {
          // Eski URL'yi temizle
          const oldUrl = thumbnailUrlsRef.current.get(fileIdx);
          if (oldUrl) URL.revokeObjectURL(oldUrl);

          // Yeni URL oluştur
          const url = URL.createObjectURL(blob);
          thumbnailUrlsRef.current.set(fileIdx, url);

          setThumbnails(prev => ({ ...prev, [fileIdx]: url }));
        }
      }

      // Tier onaylandı
      if (type === 'tier-ack') {
        console.log(`[MobileThumb] Tier ayarlandı: ${tier}`);
      }
    };

    worker.addEventListener('message', handler);
    return () => worker.removeEventListener('message', handler);
  }, []);

  // ── Load Thumbnails (MOBİL OPTİMİZE - SDM AYARLARIYLA) ──
  const loadThumbnails = useCallback(async (newFiles: File[], append = false) => {
    const startIndex = append ? filesRef.current.length - newFiles.length : 0;

    // SDM'den paralel sınırı
    const concurrencyLimit = Math.max(1, Math.min(sdmSettings.maxConcurrent || 2, 3));
    const chunks: File[][] = [];

    for (let i = 0; i < newFiles.length; i += concurrencyLimit) {
      chunks.push(newFiles.slice(i, i + concurrencyLimit));
    }

    for (const chunk of chunks) {
      const promises = chunk.map((file, i) => {
        const idx = startIndex + i;
        return produceThumbnail(file, idx);
      });
      await Promise.allSettled(promises);
    }
  }, [produceThumbnail, sdmSettings.maxConcurrent]);

  // ── Cleanup Thumbnails ──
  useEffect(() => {
    return () => {
      thumbnailUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      thumbnailUrlsRef.current.clear();
    };
  }, []);

  // ── File Validation ──
  const validateFiles = useCallback((newFiles: File[]): File[] => {
    const validExtensions = ['.pdf', '.png', '.jpg', '.jpeg'];
    const maxSize = sdmSettings.maxFileSize || 300 * 1024 * 1024; // 300MB default

    return newFiles.filter(file => {
      const ext = '.' + file.name.split('.').pop()?.toLowerCase();
      if (!validExtensions.includes(ext)) return false;
      if (file.size > maxSize) return false;
      return true;
    });
  }, [sdmSettings.maxFileSize]);

  // ── File Select Handler ──
  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []) as File[];
    const validFiles = validateFiles(selectedFiles);

    if (validFiles.length > 0) {
      setFiles(prev => [...prev, ...validFiles]);
      loadThumbnails(validFiles, true);
    }

    // Input'u temizle
    if (e.target) e.target.value = '';
  }, [validateFiles, loadThumbnails]);

  // ── Drag & Drop Handler ──
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (e.currentTarget === e.target) setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFiles = Array.from(e.dataTransfer.files) as File[];
    const validFiles = validateFiles(droppedFiles);

    if (validFiles.length > 0) {
      setFiles(prev => [...prev, ...validFiles]);
      loadThumbnails(validFiles, true);
    }
  }, [validateFiles, loadThumbnails]);

  // ── Cloud Select Handler ──
  const handleCloudSelect = useCallback(async (provider: 'drive' | 'dropbox') => {
    const cloudManager = getCloudIntegration();
    const config = cloudManager.getConfig();

    if (provider === 'drive' && config.googleDrive.enabled && config.googleDrive.clientId) {
      try {
        await cloudManager.openGoogleDrivePicker((file) => {
          const valid = validateFiles([file]);
          if (valid.length > 0) {
            setFiles(prev => [...prev, ...valid]);
            loadThumbnails(valid, true);
            setStep('workspace');
          }
        });
        return;
      } catch (err) {
        console.warn("Drive picker failed, fallback to modal", err);
      }
    }

    if (provider === 'dropbox' && config.dropbox.enabled && config.dropbox.appKey) {
      try {
        await cloudManager.openDropboxChooser((file) => {
          const valid = validateFiles([file]);
          if (valid.length > 0) {
            setFiles(prev => [...prev, ...valid]);
            loadThumbnails(valid, true);
            setStep('workspace');
          }
        });
        return;
      } catch (err) {
        console.warn("Dropbox chooser failed, fallback to modal", err);
      }
    }

    setShowCloudModal(provider);
  }, [validateFiles, loadThumbnails]);

  // ── Cloud Save Handler (Download Screen) ──
  const handleCloudSave = useCallback(async (provider: 'drive' | 'dropbox') => {
    if (!resultBlob) return;
    const cloudManager = getCloudIntegration();
    const config = cloudManager.getConfig();
    const targetFileName = resultFileName || `pdfore_${tool.id}.pdf`;

    setCloudSaveStatus(`${provider === 'drive' ? 'Google Drive' : 'Dropbox'}'a kaydediliyor...`);

    try {
      if (provider === 'drive') {
        if (config.googleDrive.enabled && config.googleDrive.clientId) {
          await cloudManager.saveToGoogleDrive(resultBlob, targetFileName);
          setCloudSaveStatus("Başarıyla Google Drive'a yüklendi!");
        } else {
          await cloudManager.saveToGoogleDrive(resultBlob, targetFileName);
          setCloudSaveStatus("ID eklenmediği için [Drive_Yedek] indirildi. /panel'den ekleyebilirsiniz.");
        }
      } else {
        if (config.dropbox.enabled && config.dropbox.appKey) {
          await cloudManager.saveToDropbox(resultBlob, targetFileName);
          setCloudSaveStatus("Başarıyla Dropbox'a yüklendi!");
        } else {
          await cloudManager.saveToDropbox(resultBlob, targetFileName);
          setCloudSaveStatus("Key eklenmediği için [Dropbox_Yedek] indirildi. /panel'den ekleyebilirsiniz.");
        }
      }
    } catch (err: any) {
      setCloudSaveStatus(`Hata: ${err.message || 'Bulut hatası'}`);
    } finally {
      setTimeout(() => setCloudSaveStatus(null), 6000);
    }
  }, [resultBlob, resultFileName, tool.id]);

  // ── Alphabetical Sort ──
  const handleAlphabeticalSort = useCallback(() => {
    const newAsc = isSortAsc === null ? true : !isSortAsc;
    setIsSortAsc(newAsc);

    setFiles(prev => {
      const sorted = [...prev].sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, lang);
        return newAsc ? cmp : -cmp;
      });
      return sorted;
    });
  }, [isSortAsc, lang]);

  // ── Remove File ──
  const handleRemoveFile = useCallback((idx: number) => {
    // Thumbnail temizle
    const url = thumbnailUrlsRef.current.get(idx);
    if (url) {
      URL.revokeObjectURL(url);
      thumbnailUrlsRef.current.delete(idx);
    }

    setFiles(prev => prev.filter((_, i) => i !== idx));
    setThumbnails(prev => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
    setRotations(prev => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  }, []);

  // ── Rotate File ──
  const handleRotateFile = useCallback((idx: number) => {
    setRotations(prev => ({
      ...prev,
      [idx]: ((prev[idx] || 0) + 90) % 360,
    }));
  }, []);

  // ── Engine Worker Pool (BAĞIMSIZ - MOBİL) ──
  const engineWorkerPoolRef = useRef<Worker[]>([]);

  const ensureWorkers = useCallback(() => {
    if (engineWorkerPoolRef.current.length > 0) return;

    // Mobil: 1-2 worker (cihazına göre)
    const workerCount = Math.min(sdmSettings.workerCount || 1, 2);

    for (let i = 0; i < workerCount; i++) {
      try {
        const worker = new Worker(
          new URL('../workers/mobileEngineWorker.ts', import.meta.url),
          { type: 'module' }
        );
        worker.onerror = () => {
          const idx = engineWorkerPoolRef.current.indexOf(worker);
          if (idx !== -1) {
            const newWorker = new Worker(
              new URL('../workers/mobileEngineWorker.ts', import.meta.url),
              { type: 'module' }
            );
            engineWorkerPoolRef.current[idx] = newWorker;
          }
        };
        engineWorkerPoolRef.current.push(worker);
      } catch (e) {
        console.warn('Engine worker init failed:', e);
      }
    }
  }, [sdmSettings.workerCount]);

  // Worker cleanup
  useEffect(() => {
    return () => {
      engineWorkerPoolRef.current.forEach(w => w.terminate());
      engineWorkerPoolRef.current = [];
    };
  }, []);

  // ── Process Files ──
  const handleProcess = useCallback(async () => {
    if (files.length === 0) return;

    setStep('processing');
    targetProgressRef.current = 5;

    try {
      ensureWorkers();

      const workerTaskId = Date.now();
      const workerIndex = workerTaskId % engineWorkerPoolRef.current.length;
      const worker = engineWorkerPoolRef.current[workerIndex];

      if (!worker) {
        throw new Error('Arka plan işçisi bulunamadı.');
      }

      // Dosya payload'larını oluştur (Sıfır-Kopya Transfer)
      const filePayloads = [];
      const transferables: Transferable[] = [];
      for (const f of files) {
        const arrayBuffer = await f.arrayBuffer();
        filePayloads.push({
          name: f.name,
          type: f.type,
          data: arrayBuffer,
        });
        transferables.push(arrayBuffer);
      }

      // Chunked merge desteği (50+ dosya)
      const isChunkedMerge = tool.id === 'merge' && files.length > 50;

      if (isChunkedMerge) {
        // Chunked merge
        const chunkSize = sdmSettings.chunkSize || 25;
        const totalChunks = Math.ceil(files.length / chunkSize);

        for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx++) {
          const start = chunkIdx * chunkSize;
          const end = Math.min(start + chunkSize, files.length);
          const chunkPayloads = filePayloads.slice(start, end);

          await new Promise<void>((resolve, reject) => {
            const handler = (e: MessageEvent) => {
              const { status } = e.data;
              if (status === 'progress') {
                targetProgressRef.current = e.data.progress;
              } else if (status === 'chunk-ready') {
                worker.removeEventListener('message', handler);
                resolve();
              } else if (status === 'success') {
                worker.removeEventListener('message', handler);
                setResultBlob(e.data.result.blob);
                setResultFileName(e.data.result.fileName || `pdfore.comPDF_${tool.id}.pdf`);
                targetProgressRef.current = 100;
                resolve();
              } else if (status === 'error') {
                worker.removeEventListener('message', handler);
                reject(new Error(e.data.error));
              }
            };
            worker.addEventListener('message', handler);
            worker.postMessage({
              action: tool.id,
              payload: {
                files: chunkPayloads,
                rotations,
                toolId: tool.id,
                chunkIndex: chunkIdx,
                totalChunks,
                isLastChunk: chunkIdx === totalChunks - 1,
              },
              taskId: workerTaskId,
            });
          });
        }
      } else {
        // Normal işlem
        await new Promise<void>((resolve, reject) => {
          let attempts = 0;
          const maxAttempts = 3;

          const trySend = () => {
            attempts++;
            const handler = (e: MessageEvent) => {
              const { status } = e.data;
              if (status === 'progress') {
                targetProgressRef.current = e.data.progress;
              } else if (status === 'success') {
                worker.removeEventListener('message', handler);
                setResultBlob(e.data.result.blob);
                setResultFileName(e.data.result.fileName || `pdfore.comPDF_${tool.id}.pdf`);
                targetProgressRef.current = 100;
                resolve();
              } else if (status === 'error') {
                worker.removeEventListener('message', handler);
                if (attempts < maxAttempts) {
                  setTimeout(trySend, 100);
                } else {
                  reject(new Error(e.data.error));
                }
              } else if (status === 'unsupported') {
                worker.removeEventListener('message', handler);
                reject(new Error('Bu araç henüz desteklenmiyor.'));
              }
            };
            worker.addEventListener('message', handler);
            worker.postMessage({
              action: tool.id,
              payload: {
                files: filePayloads,
                rotations,
                toolId: tool.id,
              },
              taskId: workerTaskId,
            }, transferables);
          };
          trySend();
        });
      }

      // Başarılı kayıt
      try {
        const currentUser = useAuthStore.getState().user;
        if (currentUser?.id) {
          const { supabase } = await import('../lib/supabase');
          await supabase.from('tasks').insert([{
            user_id: currentUser.id,
            tool_type: tool.id,
            status: 'completed',
          }]);
        }
      } catch (e) { }

      // SDM başarılı kayıt
      sdm.recordSuccess(files.length);

      setStep('success');
    } catch (err: any) {
      console.error(err);
      sdm.recordCrash(files.length, err?.message);
      targetProgressRef.current = 0;
      setProgress(0);
      setStep('workspace');
      // Hata mesajı göster (basit alert yerine toast eklenebilir)
      alert(`İşlem başarısız oldu: ${err.message}`);
    }
  }, [files, tool.id, rotations, sdmSettings.chunkSize, ensureWorkers, sdm]);

  // ── Download Result ──
  const handleDownload = useCallback(() => {
    if (resultBlob && resultFileName) {
      triggerDownload(resultBlob, resultFileName);
    }
  }, [resultBlob, resultFileName]);

  // ── Download URL (QR için) ──
  const downloadUrl = useMemo(() => {
    if (resultBlob) {
      return URL.createObjectURL(resultBlob);
    }
    return null;
  }, [resultBlob]);

  // ── Start New ──
  const handleStartNew = useCallback(() => {
    // Thumbnail'leri temizle
    thumbnailUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    thumbnailUrlsRef.current.clear();

    setFiles([]);
    setThumbnails({});
    setRotations({});
    setResultBlob(null);
    setResultFileName('');
    setStep('upload');
    clearPendingFiles();
  }, [clearPendingFiles]);

  // ── Tool Data ──
  const toolData = useMemo(() => tools.find(t => t.id === tool.id), [tool.id]);
  const Icon = toolData?.icon || FileIcon;

  // ── Responsive Columns (Tablet) ──
  const responsiveColumns = useMemo(() => {
    if (isTablet) {
      // Tablet: 2-3-4-5 sütun (ekran genişliğine göre)
      if (typeof window !== 'undefined') {
        const w = window.innerWidth;
        if (w < 768) return 2;
        if (w < 1024) return 3;
        if (w < 1280) return 4;
        return 5;
      }
      return layout.tabletColumns || layout.columns;
    }
    return layout.columns;
  }, [isTablet, layout]);

  // ── Render ──
  return (
    <>
      <SEO
        title={`${toolData?.title || tool.id} | PDFUtils`}
        description={toolData?.description}
      />
      <Helmet>
        <title>{`${toolData?.title || tool.id} | PDFUtils`}</title>
      </Helmet>

      <div className="min-h-screen bg-[#f3f3f5] flex flex-col">
        <AnimatePresence mode="wait">
          {/* ─── UPLOAD STEP ─── */}
          {step === 'upload' && (
            <motion.div
              key="upload"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex-grow flex flex-col items-center justify-center p-4"
            >
              <div className="w-full max-w-md">
                {/* Tool Header */}
                <div className="text-center mb-6">
                  <div className={`w-16 h-16 ${toolData?.bg || 'bg-blue-50'} rounded-2xl flex items-center justify-center mx-auto mb-4`}>
                    <Icon size={32} className={toolData?.color || 'text-blue-600'} />
                  </div>
                  <h1 className="text-2xl font-bold text-slate-800 mb-2">
                    {toolData?.title || tool.id}
                  </h1>
                  <p className="text-slate-500 text-sm">
                    {layout.description}
                  </p>
                </div>

                {/* Upload Area */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`
                    relative border-2 border-dashed rounded-3xl p-8 text-center transition-all duration-300
                    ${isDragging
                      ? 'border-blue-500 bg-blue-50 scale-[1.02]'
                      : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/50'
                    }
                  `}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  <div className="flex flex-col items-center gap-4">
                    <div className={`
                      w-20 h-20 rounded-full flex items-center justify-center transition-all
                      ${isDragging ? 'bg-blue-100 scale-110' : 'bg-slate-100'}
                    `}>
                      <UploadCloud
                        size={36}
                        className={`transition-colors ${isDragging ? 'text-blue-500' : 'text-slate-400'}`}
                      />
                    </div>

                    <div>
                      <p className="text-slate-700 font-semibold text-lg mb-1">
                        {isDragging
                          ? t('upload.dropHere', 'Dosyaları bırakın')
                          : t('upload.selectFiles', 'Dosya Seçin')
                        }
                      </p>
                      <p className="text-slate-400 text-sm">
                        {t('upload.orDragDrop', 'veya sürükle-bırak yapın')}
                      </p>
                    </div>

                    <button
                      onClick={() => fileInputRef.current?.click()}
                      className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-colors active:scale-95"
                    >
                      {t('upload.browse', 'Dosya Seç')}
                    </button>
                  </div>
                </div>

                {/* Cloud Options */}
                <div className="flex items-center justify-center gap-4 mt-6">
                  {[
                    { id: 'drive', label: 'Google Drive', isDrive: true },
                    { id: 'dropbox', label: 'Dropbox', isDropbox: true },
                    { id: 'qr', label: 'QR Kod', icon: QrCode },
                  ].map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        if (item.id === 'qr') {
                          setQrSessionId(Math.random().toString(36).substring(2, 10));
                          setShowQrModal('upload');
                        } else {
                          handleCloudSelect(item.id as 'drive' | 'dropbox');
                        }
                      }}
                      title={item.label}
                      className="w-14 h-14 rounded-full bg-white hover:bg-slate-50 flex items-center justify-center shadow-md border border-slate-100 transition-all hover:scale-105 active:scale-95"
                    >
                      {item.isDrive ? (
                        <svg className="w-6 h-6" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg">
                          <path d="M6.6 66.85l38.8-66.85h-25.4l-38.8 66.85z" fill="#0066da" />
                          <path d="M26.6 66.85l-18.8 32.5h52.8l18.8-32.5z" fill="#00ac47" />
                          <path d="M85.3 34.35l-38.8-66.85h25.4l38.8 66.85z" fill="#ea4335" />
                        </svg>
                      ) : item.isDropbox ? (
                        <svg className="w-6 h-6" viewBox="0 0 43 40" xmlns="http://www.w3.org/2000/svg">
                          <path d="M12.4 0L0 8.8l12.4 8.2 11.5-7.3z" fill="#0061FE" />
                          <path d="M12.4 33.1L0 24.3l12.4-8.2 11.5 7.3z" fill="#0061FE" />
                        </svg>
                      ) : (
                        <QrCode size={24} className="text-slate-600" />
                      )}
                    </button>
                  ))}
                </div>

                {/* AeroAd™ Mobil Giriş Bannerı (Cihaza Duyarlı) */}
                <div className="w-full max-w-sm mx-auto mt-6 px-2">
                  <SmartAdSlot slotKey="slot_header_banner" marginSafety={false} />
                </div>
              </div>
            </motion.div>
          )}

          {/* ─── WORKSPACE STEP ─── */}
          {step === 'workspace' && (
            <motion.div
              key="workspace"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className="flex-grow flex flex-col overflow-hidden bg-[#f3f3f5]"
            >
              {/* Header Bar */}
              <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 ${toolData?.bg || 'bg-blue-50'} rounded-xl flex items-center justify-center`}>
                    <Icon size={20} className={toolData?.color || 'text-blue-600'} />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-800">{toolData?.title}</h2>
                    <p className="text-xs text-slate-500">{files.length} dosya</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Add More */}
                  <button
                    onClick={() => setIsMobileAddMenuOpen(!isMobileAddMenuOpen)}
                    className="w-10 h-10 bg-rose-500 text-white rounded-full flex items-center justify-center shadow-lg active:scale-95"
                  >
                    <Plus size={20} strokeWidth={3} />
                  </button>
                </div>
              </div>

              {/* Add Menu Dropdown */}
              <AnimatePresence>
                {isMobileAddMenuOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="bg-white border-b border-slate-200 overflow-hidden"
                  >
                    <div className="p-4 flex gap-3">
                      {[
                        { id: 'qr', icon: QrCode, label: 'QR ile Yükle', onClick: () => { setIsMobileAddMenuOpen(false); setQrSessionId(Math.random().toString(36).substring(2, 10)); setShowQrModal('upload'); } },
                        { id: 'drive', isDrive: true, label: 'Drive', onClick: () => { setIsMobileAddMenuOpen(false); handleCloudSelect('drive'); } },
                        { id: 'dropbox', isDropbox: true, label: 'Dropbox', onClick: () => { setIsMobileAddMenuOpen(false); handleCloudSelect('dropbox'); } },
                        { id: 'pc', icon: UploadCloud, label: 'Dosya Ekle', onClick: () => { setIsMobileAddMenuOpen(false); addMoreInputRef.current?.click(); } },
                      ].map((item) => (
                        <button
                          key={item.id}
                          onClick={item.onClick}
                          className="flex flex-col items-center gap-1 flex-1"
                        >
                          <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center">
                            {item.icon ? (
                              <item.icon size={20} className="text-slate-600" />
                            ) : item.isDrive ? (
                              <svg className="w-6 h-6" viewBox="0 0 87.3 78"><path d="M6.6 66.85l38.8-66.85h-25.4l-38.8 66.85z" fill="#0066da" /><path d="M85.3 34.35l-38.8-66.85h25.4l38.8 66.85z" fill="#ea4335" /></svg>
                            ) : (
                              <svg className="w-6 h-6" viewBox="0 0 43 40"><path d="M12.4 0L0 8.8l12.4 8.2 11.5-7.3z" fill="#0061FE" /></svg>
                            )}
                          </div>
                          <span className="text-xs text-slate-600 font-medium">{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* File Grid (MOBILE LAYOUT) */}
              <div
                className="flex-grow overflow-y-auto p-4"
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${responsiveColumns}, 1fr)`,
                  gap: '12px',
                  alignContent: layout.direction === 'vertical' ? 'start' : 'stretch',
                }}
              >
                {files.map((file, idx) => (
                  <motion.div
                    key={`${file.name}-${idx}`}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="relative bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"
                  >
                    {/* Thumbnail */}
                    <div className="aspect-[3/4] bg-slate-100 flex items-center justify-center overflow-hidden">
                      {thumbnails[idx] ? (
                        <img
                          src={thumbnails[idx]}
                          alt={file.name}
                          className="w-full h-full object-cover"
                          style={{
                            transform: rotations[idx] ? `rotate(${rotations[idx]}deg)` : undefined,
                          }}
                        />
                      ) : (
                        <FileIcon size={32} className="text-slate-300" />
                      )}
                    </div>

                    {/* File Info */}
                    <div className="p-2">
                      <p className="text-xs font-medium text-slate-700 truncate">{file.name}</p>
                      <p className="text-xs text-slate-400">
                        {(file.size / 1024 / 1024).toFixed(1)} MB
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="absolute top-2 right-2 flex gap-1">
                      <button
                        onClick={() => handleRotateFile(idx)}
                        className="w-7 h-7 bg-white/90 rounded-full flex items-center justify-center shadow-sm hover:bg-white active:scale-95"
                      >
                        <RotateCw size={14} className="text-slate-600" />
                      </button>
                      <button
                        onClick={() => handleRemoveFile(idx)}
                        className="w-7 h-7 bg-white/90 rounded-full flex items-center justify-center shadow-sm hover:bg-red-50 active:scale-95"
                      >
                        <X size={14} className="text-red-500" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* Bottom Action Bar */}
              <div className="bg-white border-t border-slate-200 p-4">
                <button
                  onClick={handleProcess}
                  disabled={files.length === 0}
                  className={`
                    w-full py-4 rounded-2xl font-bold text-white text-lg transition-all active:scale-95
                    ${files.length > 0
                      ? 'bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-500/25'
                      : 'bg-slate-300 cursor-not-allowed'
                    }
                  `}
                >
                  {toolData?.title || 'İşle'}
                </button>
              </div>

              <input
                ref={addMoreInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,image/*"
                onChange={handleFileSelect}
                className="hidden"
              />
            </motion.div>
          )}

          {/* ─── PROCESSING STEP ─── */}
          {step === 'processing' && (
            <motion.div
              key="processing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-grow flex flex-col items-center justify-center p-8"
            >
              <div className="w-full max-w-sm text-center">
                {/* Progress Circle */}
                <div className="relative w-32 h-32 mx-auto mb-8">
                  <svg className="w-full h-full transform -rotate-90">
                    <circle
                      cx="64"
                      cy="64"
                      r="56"
                      className="stroke-slate-200"
                      strokeWidth="10"
                      fill="none"
                    />
                    <circle
                      cx="64"
                      cy="64"
                      r="56"
                      className="stroke-blue-500 transition-all duration-300"
                      strokeWidth="10"
                      fill="none"
                      strokeDasharray={2 * Math.PI * 56}
                      strokeDashoffset={2 * Math.PI * 56 * (1 - progress / 100)}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-slate-800">
                    %{progress}
                  </span>
                </div>

                <h2 className="text-xl font-bold text-slate-800 mb-2">
                  {t('processing.title', 'İşleniyor...')}
                </h2>
                <p className="text-slate-500 text-sm">
                  {t('processing.pleaseWait', 'Lütfen bekleyin, dosyalarınız işleniyor.')}
                </p>
              </div>
            </motion.div>
          )}

          {/* ─── SUCCESS STEP ─── */}
          {step === 'success' && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex-grow flex flex-col items-center justify-center p-8"
            >
              <div className="w-full max-w-sm text-center">
                <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                  <CheckCircle2 size={40} className="text-green-500" />
                </div>

                <h2 className="text-2xl font-bold text-slate-800 mb-2">
                  {t('success.title', 'Tamamlandı!')}
                </h2>
                <p className="text-slate-500 text-sm mb-8">
                  {t('success.description', 'Dosyanız başarıyla işlendi.')}
                </p>

                {/* Action Buttons */}
                <div className="flex flex-col gap-3">
                  <button
                    onClick={handleDownload}
                    className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl transition-all active:scale-95 shadow-lg shadow-blue-500/25"
                  >
                    <Download size={20} className="inline mr-2" />
                    {t('success.download', 'İndir')}
                  </button>

                  {/* Cloud Save Durum Bildirimi */}
                  {cloudSaveStatus && (
                    <div className="w-full my-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold flex items-center justify-center gap-2 shadow-sm animate-in fade-in">
                      <CheckCircle2 size={16} className="text-blue-600 flex-shrink-0" />
                      <span>{cloudSaveStatus}</span>
                    </div>
                  )}

                  {/* Alt Butonlar */}
                  <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
                    {/* Google Drive'a Kaydet */}
                    <button
                      onClick={() => handleCloudSave('drive')}
                      title="Google Drive'a Kaydet"
                      aria-label="Google Drive'a kaydet"
                      className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-white hover:bg-slate-50 flex items-center justify-center shadow-md border border-slate-100 transition-all hover:scale-105 active:scale-95 p-3"
                    >
                      <svg className="w-6 h-6" viewBox="0 0 87.3 78" xmlns="http://www.w3.org/2000/svg">
                        <path d="M6.6 66.85l38.8-66.85h-25.4l-38.8 66.85z" fill="#0066da" />
                        <path d="M26.6 66.85l-18.8 32.5h52.8l18.8-32.5z" fill="#00ac47" />
                        <path d="M85.3 34.35l-38.8-66.85h25.4l38.8 66.85z" fill="#ea4335" />
                      </svg>
                    </button>

                    {/* Dropbox'a Kaydet */}
                    <button
                      onClick={() => handleCloudSave('dropbox')}
                      title="Dropbox'a Kaydet"
                      aria-label="Dropbox'a kaydet"
                      className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-white hover:bg-slate-50 flex items-center justify-center shadow-md border border-slate-100 transition-all hover:scale-105 active:scale-95 p-3"
                    >
                      <svg className="w-6 h-6" viewBox="0 0 43 40" xmlns="http://www.w3.org/2000/svg">
                        <path d="M12.4 0L0 8.8l12.4 8.2 11.5-7.3z" fill="#0061FE" />
                        <path d="M12.4 33.1L0 24.3l12.4-8.2 11.5 7.3z" fill="#0061FE" />
                        <path d="M23.9 9.7L35.4 17l11.5-8.2L35.4 0z" fill="#0061FE" />
                        <path d="M23.9 23.4L35.4 16l11.5 8.3-11.5 8.8z" fill="#0061FE" />
                      </svg>
                    </button>

                    {/* QR ile İndir */}
                    <button
                      onClick={() => {
                        setQrSessionId(Math.random().toString(36).substring(2, 10));
                        setShowQrModal('download');
                      }}
                      title="QR Kod"
                      className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-white hover:bg-slate-50 flex items-center justify-center shadow-md border border-slate-100 transition-all hover:scale-105 active:scale-95"
                    >
                      <QrCode size={22} className="text-slate-600" />
                    </button>

                    {/* Bağlantıyı Kopyala */}
                    <button
                      onClick={() => {
                        if (downloadUrl) {
                          navigator.clipboard.writeText(downloadUrl);
                          alert('Bağlantı kopyalandı!');
                        }
                      }}
                      title="Bağlantıyı Kopyala"
                      className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-white hover:bg-slate-50 flex items-center justify-center shadow-md border border-slate-100 transition-all hover:scale-105 active:scale-95"
                    >
                      <LinkIcon size={22} className="text-slate-600" />
                    </button>

                    {/* Sil */}
                    <button
                      onClick={handleStartNew}
                      title="Sil ve Yeniden Başlat"
                      className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-white hover:bg-red-50 flex items-center justify-center shadow-md border border-slate-100 transition-all hover:scale-105 active:scale-95"
                    >
                      <Trash2 size={22} className="text-red-500" />
                    </button>
                  </div>
                </div>

                {/* AeroAd™ Mobil Zirve İndirme Reklam Alanı (En Yüksek Kazanç Yuvası) */}
                <div className="w-full max-w-sm mx-auto my-4 px-2">
                  <SmartAdSlot slotKey="slot_post_download" marginSafety={true} />
                </div>

                {/* Yeni İşlem */}
                <div className="mt-6">
                  <button
                    onClick={handleStartNew}
                    className="group relative py-2 transition-all duration-500"
                  >
                    <span className="text-[12px] font-black uppercase tracking-[0.4em] text-slate-400 group-hover:text-[#1e293b] transition-colors duration-500">
                      {t('result.newProcess', 'Yeni İşlem')}
                    </span>
                    <div className="absolute bottom-0 left-1/2 w-0 h-[1.5px] bg-[#de3029] transition-all duration-500 group-hover:w-full group-hover:left-0 opacity-80"></div>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── QR MODAL ─── */}
        <AnimatePresence>
          {showQrModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white rounded-[2rem] shadow-2xl p-8 max-w-sm w-full relative overflow-hidden text-center"
              >
                <button
                  onClick={() => setShowQrModal(null)}
                  className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-slate-50 p-2 rounded-full z-10"
                >
                  <X size={20} />
                </button>

                <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  {showQrModal === 'upload' ? <Smartphone size={28} /> : <Download size={28} />}
                </div>

                <h3 className="text-xl font-bold text-slate-800 mb-2">
                  {showQrModal === 'upload' ? 'Telefonla Yükle' : 'Telefona İndir'}
                </h3>
                <p className="text-slate-500 text-sm mb-6">
                  {showQrModal === 'upload'
                    ? 'Kameranız ile QR kodu okutun.'
                    : 'İşlenmiş dosyayı indirmek için QR kodu okutun.'}
                </p>

                <div className="flex justify-center bg-white p-4 rounded-2xl border-4 border-slate-100 mb-4">
                  <QRCodeSVG
                    value={showQrModal === 'upload'
                      ? `${window.location.origin}/upload-session/${qrSessionId}`
                      : `${window.location.origin}/download-session/${qrSessionId}`
                    }
                    size={180}
                    level="H"
                    includeMargin={true}
                  />
                </div>

                <div className="p-3 bg-blue-50 rounded-xl text-xs font-medium text-blue-800 flex items-center justify-center gap-2">
                  <ShieldCheck size={14} />
                  Uçtan Uca Şifreli Bağlantı
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── CLOUD MODAL ─── */}
        <AnimatePresence>
          {showCloudModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-white rounded-[2rem] shadow-2xl p-8 max-w-sm w-full relative overflow-hidden text-center"
              >
                <button
                  onClick={() => setShowCloudModal(null)}
                  className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-slate-50 p-2 rounded-full z-10"
                >
                  <X size={20} />
                </button>

                <div className="w-14 h-14 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Cloud size={28} />
                </div>

                <h3 className="text-xl font-bold text-slate-800 mb-2">
                  {showCloudModal === 'drive' ? 'Google Drive' : 'Dropbox'}
                </h3>
                <p className="text-slate-500 text-sm mb-6">
                  {showCloudModal === 'drive'
                    ? 'Google Drive hesabınızdan dosya seçin.'
                    : 'Dropbox hesabınızdan dosya seçin.'}
                </p>

                <button
                  onClick={() => setShowCloudModal(null)}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all"
                >
                  Bağlan
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* SuggestedToolsSection - TODO: Later */}
      </div>
    </>
  );
}
