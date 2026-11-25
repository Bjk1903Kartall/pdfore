import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import localforage from 'localforage';
import { useAuthStore } from '../store/useAuthStore';
import { 
  FileText, UploadCloud, Settings, Download, Trash2, Maximize2, 
  Menu, X, Smartphone, Cloud, Search, Grid, List, Plus, Play,
  FolderOpen, CloudLightning, PauseCircle, Clock, CheckCircle2, RotateCw, QrCode
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tools } from '../data/tools';
import { SEO } from '../components/SEO';
import MobileOptimizedGrid, { MobileOptimizedGridHandle } from '../components/MobileOptimizedGrid';
import TabletOptimizedGrid, { TabletOptimizedGridHandle } from '../components/TabletOptimizedGrid';
import { getPdfjs as getPdfjsShared, getPdfjsSync } from '../lib/pdfjs';
import { triggerDownload } from '../lib/downloadHelper';
import { getSmartDeviceManager } from '../lib/SmartDeviceManager';
import { isIosDevice } from '../ios/IosSystem';

const WorkspaceFilePreview = React.memo(({ file, rotation, isCompact }: { file: File; rotation: number; isCompact?: boolean }) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const isPdf = file.name.toLowerCase().endsWith('.pdf');
  const isImage = file.type.startsWith('image/') || file.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|gif|bmp)$/);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (isImage) {
      if (typeof createImageBitmap !== 'undefined') {
        createImageBitmap(file, { resizeWidth: 180, resizeQuality: 'low' }).then((bmp) => {
          if (!active) { bmp.close(); return; }
          const canvas = document.createElement('canvas');
          canvas.width = bmp.width;
          canvas.height = bmp.height;
          const ctx = canvas.getContext('2d');
          if (ctx) ctx.drawImage(bmp, 0, 0);
          bmp.close();
          canvas.toBlob((blob) => {
            if (active && blob) {
              const u = URL.createObjectURL(blob);
              createdUrl = u;
              setThumbUrl(u);
            }
          }, 'image/jpeg', 0.8);
        }).catch(() => {
          if (active) {
            const u = URL.createObjectURL(file);
            createdUrl = u;
            setThumbUrl(u);
          }
        });
      } else {
        const u = URL.createObjectURL(file);
        createdUrl = u;
        setThumbUrl(u);
      }
    }

    return () => {
      active = false;
      if (createdUrl) {
        try { URL.revokeObjectURL(createdUrl); } catch {}
      }
    };
  }, [file, isImage]);

  return (
    <motion.div animate={{ rotate: rotation }} className="w-full h-full flex items-center justify-center">
      {thumbUrl ? (
        <img src={thumbUrl} alt="" className="w-full h-full object-cover rounded-sm" />
      ) : isPdf ? (
        <div className="flex flex-col items-center justify-center gap-1 text-rose-500">
          <FileText size={isCompact ? 22 : 44} strokeWidth={1.5} />
          {!isCompact && <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded">PDF</span>}
        </div>
      ) : isImage ? (
        <div className="flex flex-col items-center justify-center gap-1 text-blue-500">
          <FileText size={isCompact ? 22 : 44} strokeWidth={1.5} />
          {!isCompact && <span className="text-[10px] font-bold bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">GÖRSEL</span>}
        </div>
      ) : (
        <FileText size={isCompact ? 22 : 44} strokeWidth={1} className="text-slate-400 opacity-60" />
      )}
    </motion.div>
  );
});

export default function Workspace({ onNavigate }: { onNavigate: (route: string) => void }) {
  const { t } = useTranslation();
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [files, setFiles] = useState<{file: File, rotation: number}[]>([]);
  const [viewMode, setViewMode] = useState<'grid' | 'thumbnail'>('grid');
  const [isDragging, setIsDragging] = useState(false);
  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
  const mobileGridRef = useRef<MobileOptimizedGridHandle>(null);
  const tabletGridRef = useRef<TabletOptimizedGridHandle>(null);
  // İLK RENDER her zaman statik pre-render ile birebir aynı başlar (build: innerWidth 1440 = PC
  // düzeni). İlk render'da genişlik okunursa telefon/tablet ölçülerde React #418 hydration
  // uyuşmazlığı oluşur. Ölçüm useIsoLayoutEffect ile, ekran boyanmadan hemen önce yapılır.
  const [isMobile, setIsMobile] = useState(false);

  const [isTablet, setIsTablet] = useState(false);

  // iOS-16: iPad'de aktif grid mobil ref'tir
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
  
  // İşlem durumları
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isDone, setIsDone] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultFileName, setResultFileName] = useState<string | null>(null);
  
  const [toolOptions, setToolOptions] = useState<any>({});
  
  const isAuthenticated = useAuthStore(state => state.isAuthenticated);
  const isInitialized = useAuthStore(state => state.isInitialized);
  const user = useAuthStore(state => state.user);

  useEffect(() => {
    if (isInitialized && !isAuthenticated) {
      onNavigate('login');
    }
  }, [isInitialized, isAuthenticated, onNavigate]);

  // Oturum kurtarma bölümü
  useEffect(() => {
    if (isAuthenticated) {
      localforage.getItem('pdfore_saved_workspace').then((savedState: any) => {
        if (savedState && savedState.files && savedState.files.length > 0) {
          if (window.confirm(t('workspace.unfinishedProcessConfirm'))) {
            setFiles(savedState.files);
            if (savedState.activeToolId) {
              setActiveToolId(savedState.activeToolId);
            }
          } else {
            localforage.removeItem('pdfore_saved_workspace');
          }
        }
      }).catch(err => console.error('LocalForage Hatası:', err));
    }
  }, [isAuthenticated]);

  // Oturum değiştiğinde kaydet
  useEffect(() => {
    if (isAuthenticated) {
      if (files.length > 0) {
        localforage.setItem('pdfore_saved_workspace', { files, activeToolId });
      } else {
        localforage.removeItem('pdfore_saved_workspace');
      }
    }
  }, [files, activeToolId, isAuthenticated]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const workerPoolRef = useRef<Worker[]>([]);
  const [activeWorkerCount, setActiveWorkerCount] = useState(0);

  useEffect(() => {
    // WORKER OPTİMİZASYONU: Akıllı Motor Ölçekleme (Kullanıcı Talebi)
    const sdm = getSmartDeviceManager();
    const settings = sdm.getSettings();
    const ram = settings.ram;
    const cores = settings.cores || 4;

    // Akıllı RAM & CPU tabanlı motor sayısı hesaplama:
    // 1GB RAM ve altı -> 1 Motor (Tamamen çökmeleri ve donmaları engeller)
    // 2GB RAM -> 2 Motor
    // 3GB RAM -> 3 Motor
    // 4GB RAM -> 4 Motor
    // 5-6GB RAM -> 5 Motor
    // 7-8GB RAM -> 6 Motor
    // 8GB üstü / PC -> En fazla 8 Motor (Cores sayısına göre)
    let dynamicWorkersCount = 1;
    if (ram <= 1) {
      dynamicWorkersCount = 1;
    } else if (ram <= 2) {
      dynamicWorkersCount = 2;
    } else if (ram <= 3) {
      dynamicWorkersCount = 3;
    } else if (ram <= 4) {
      dynamicWorkersCount = 4;
    } else if (ram <= 6) {
      dynamicWorkersCount = 5;
    } else if (ram <= 8) {
      dynamicWorkersCount = 6;
    } else {
      dynamicWorkersCount = Math.min(8, cores);
    }

    setActiveWorkerCount(dynamicWorkersCount);

    const TOTAL_ENGINES = dynamicWorkersCount;
    
    for (let i = 0; i < TOTAL_ENGINES; i++) {
       // iOS SİSTEMİ: iPhone/iPad'de motor kabuğu iosEngineWorker (aynı
       // engineCore, pdf.js bootstrap'i iOS kipi). Android/PC aynı kalır.
       const worker = isIosDevice()
         ? new Worker(new URL('../workers/iosEngineWorker.ts', import.meta.url), { type: 'module' })
         : new Worker(new URL('../workers/engineWorker.ts', import.meta.url), { type: 'module' });
       
       worker.onmessage = (e) => {
         const { status, progress, result, error } = e.data;
         if (status === 'progress') {
            setProgress(progress);
         } else if (status === 'success') {
            if (result.blob) {
               const url = URL.createObjectURL(result.blob);
               setResultUrl(url);
               setResultFileName(result.fileName);
            }
            setIsProcessing(false);
            setIsDone(true);
            setProgress(100);
         } else if (status === 'error') {
            console.error(`[pdfore.com Motor ${i+1}] İşlem Hatası:`, error);
            alert(t('workspace.processError'));
            setIsProcessing(false);
            setIsDone(false);
            setProgress(0);
         }
       };
       
       workerPoolRef.current.push(worker);
    }

    return () => {
      // Bileşen ayrıldığında tüm motorları kapatıp sistemi temizle
      workerPoolRef.current.forEach(w => w.terminate());
      workerPoolRef.current = [];
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, []);

  const activeTool = tools.find(t => t.id === activeToolId);

  const bytesToSize = (bytes: number) => {
    if (bytes === 0) return '0 Byte';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const checkFileSize = (fileList: File[]) => {
    const sdm = getSmartDeviceManager();
    const s = sdm.getSettings();
    const maxSingle = s.maxFileSize; // byte sistemi: cihazın gücüne göre tek dosya limiti
    const maxTotalMB = s.maxTotalFileSizeMB || (s.isMobile || s.isTablet ? 150 : 1024);

    // Tek dosya limiti (byte bütçesi)
    const invalidFiles = fileList.filter(f => f.size > maxSingle);
    if (invalidFiles.length > 0) {
      const limitMB = Math.round(maxSingle / (1024 * 1024));
      alert(t('workspace.maxSizeExceeded', { limit: `${limitMB} MB` }));
      return false;
    }

    // Toplam byte bütçesi (mevcut + yeni)
    let newTotal = 0;
    for (const f of fileList) newTotal += f.size;
    let currentTotal = 0;
    for (const f of files) currentTotal += f.file ? f.file.size : 0;
    if ((currentTotal + newTotal) > maxTotalMB * 1024 * 1024) {
      alert(t('workspace.maxSizeExceeded', { limit: `${maxTotalMB} MB` }));
      return false;
    }
    return true;
  };

  const startProcessing = async () => {
    if (!workerPoolRef.current.length || !activeToolId || files.length === 0) return;
    
    setIsProcessing(true);
    setProgress(0);
    setIsDone(false);
    if (resultUrl) {
       URL.revokeObjectURL(resultUrl);
       setResultUrl(null);
    }

    try {
       // Dosya BAYTLARI ana thread'de asla okunmaz: worker'a sadece File
       // referansı gider (structured-clone: kopya/detach/pik RAM yok). Baytı
       // worker kapıdan (sıralı + NotReadableError'da denemeli) okur.
       const fileData = files.map((f) => ({
          name: f.file.name,
          type: f.file.type,
          file: f.file
       }));

       // 18 Motorluk havuzdan, cihazın kapasitesine uygun olan motoru (Round-Robin mantığıyla) seç
       // Düşük donanımlı cihazlarda (telefonlar vb.) sadece activeWorkerCount kadarını aktif kullanarak çökmesini engelleriz
       const taskId = Date.now();
       const optimalWorkerIndex = taskId % activeWorkerCount;
       const selectedWorker = workerPoolRef.current[optimalWorkerIndex];
       
       console.log(`[pdfore.com] İşlem ${optimalWorkerIndex + 1}. motora atandı. (Aktif Kapsite: ${activeWorkerCount} / 18 Motor)`);

       selectedWorker.postMessage({
         action: activeToolId,
         taskId: taskId.toString(),
         payload: {
           files: fileData,
           options: toolOptions
         }
       });
    } catch (err) {
       console.error("Dosya okunurken hata oluştu:", err);
       setIsProcessing(false);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedItemIndex) setIsDragging(true); // Only for external files
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
       const rawFiles = Array.from(e.dataTransfer.files as unknown as File[]);
       if (!checkFileSize(rawFiles)) return;
      const newFiles = rawFiles.filter(f => 
        f.name.toLowerCase().endsWith('.pdf') || 
        f.name.toLowerCase().match(/\.(jpg|jpeg|png|doc|docx|xls|xlsx|ppt|pptx)$/)
      ).map(file => ({ file, rotation: 0 }));
      setFiles(prev => [...prev, ...newFiles]);
    }
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const rawFiles = Array.from(e.target.files) as File[];
      if (!checkFileSize(rawFiles)) return;
      const newFiles = rawFiles.map(file => ({ file, rotation: 0 }));
      setFiles(prev => [...prev, ...newFiles]);
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };
  
  const rotateFile = (index: number) => {
     setFiles(prev => {
        const newArr = [...prev];
        newArr[index].rotation = (newArr[index].rotation + 90) % 360;
        return newArr;
     });
  };

  const getFileBadgeColor = (filename: string) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'bg-rose-500';
    if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(ext || '')) return 'bg-blue-500';
    if (['doc', 'docx'].includes(ext || '')) return 'bg-blue-600';
    if (['xls', 'xlsx'].includes(ext || '')) return 'bg-green-600';
    return 'bg-slate-500';
  };

  const removeFileById = (fileId: string) => {
    setFiles(prev => prev.filter(f => {
      const fid = `${f.file.name}-${f.file.size}-${f.file.lastModified}`;
      return fid !== fileId;
    }));
  };

  const mobileFiles = useMemo(() => files.map(f => f.file), [files]);

  const handleDragStartItem = (index: number) => {
     setDraggedItemIndex(index);
  };

  const handleDropItem = (index: number) => {
     if (draggedItemIndex === null) return;
     setFiles(prev => {
        const newArr = [...prev];
        const draggedItem = newArr[draggedItemIndex];
        newArr.splice(draggedItemIndex, 1);
        newArr.splice(index, 0, draggedItem);
        return newArr;
     });
     setDraggedItemIndex(null);
  };

  const handleDragOverItem = (e: React.DragEvent) => {
     e.preventDefault();
  };

  if (!isInitialized || !isAuthenticated) {
    return (
      <div className="h-[100dvh] w-screen bg-slate-50 flex items-center justify-center fixed inset-0 z-50">
         <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-screen bg-slate-50 flex flex-col overflow-hidden font-sans fixed inset-0 z-50">
      <SEO 
        title={t('pages.workspace.title')}
        description={t('pages.workspace.description')}
        keywords={t('pages.workspace.keywords')}
        canonical={window.location.href}
      />
      {/* HEADER - Gelişmiş Navigasyon */}
      <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-4 shrink-0 z-20">
        <div className="flex items-center gap-2 sm:gap-4">
          <button 
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2 text-slate-700 hover:text-slate-800 transition-colors"
            aria-label="Ana sayfaya dön"
          >
            <div className="w-8 h-8 bg-blue-600 text-white flex items-center justify-center rounded-lg">
               <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
            </div>
            <span className="font-bold text-slate-800 text-lg hidden sm:block">pdfore.com Workspace</span>
          </button>
          
          <button 
            onClick={() => setSidebarOpen(!isSidebarOpen)}
            className="p-1.5 text-slate-700 hover:bg-slate-100 rounded-md transition-colors hidden sm:block ml-2"
            title="Araçları Gizle/Göster"
            aria-label="Araçları gizle veya göster"
          >
            <Menu size={20} />
          </button>
          
          <div className="h-4 w-px bg-slate-300 mx-2 hidden sm:block"></div>
          
          <div className="hidden sm:flex items-center gap-1 bg-slate-100 rounded-md p-1">
            <button className="px-3 py-1 text-sm font-medium bg-white shadow-sm rounded-sm text-slate-800" aria-label="Geçerli proje">
              {t('workspace.activeProject', 'Geçerli Proje')}
            </button>
            <button className="px-3 py-1 text-sm font-medium text-slate-700 hover:text-slate-800" aria-label="Geçmiş">
              <Clock size={14} className="inline mr-1"/> {t('workspace.history', 'Geçmiş')}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          {/* Pause / Resume Session (User requested: "işlem yarım kalırsa") */}
          <button onClick={() => alert("Oturumunuz yerel arabelleğe (IndexedDB) kaydedildi. Tarayıcıyı kapatsanız bile daha sonra kaldığınız yerden devam edebilirsiniz.")} className="flex items-center gap-1.5 text-sm font-medium text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full hover:bg-amber-100 transition-colors" aria-label="Oturumu bekle">
            <PauseCircle size={16} />
            <span className="hidden sm:inline">{t('workspace.pauseSession', 'Oturumu Beklet')}</span>
          </button>

          <div className="relative group cursor-pointer">
            <button className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold" aria-label="Kullanıcı menüsü">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </button>
            <div className="absolute right-0 top-10 w-48 bg-white border border-slate-200 rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
               <div className="px-4 py-3 border-b border-slate-100">
                  <p className="text-sm font-semibold text-slate-800 truncate">{user?.name || 'Kullanıcı'}</p>
                  <p className="text-xs text-slate-500 truncate">{user?.email || 'kullanici@deneme.com'}</p>
               </div>
               <div className="py-1">
                   <button onClick={() => onNavigate('dashboard')} className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50" aria-label="Hesap ayarları">Hesap Ayarları</button>
               </div>
            </div>
          </div>
        </div>
      </header>

      {/* WORKSPACE BODY */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        
        {/* Mobile Sidebar Overlay */}
        {isSidebarOpen && (
           <div className="md:hidden fixed inset-0 bg-slate-900/50 z-20" onClick={() => setSidebarOpen(false)}></div>
        )}

        {/* LEFT SIDEBAR - Tüm Motorlar Burada */}
        <aside className={`${isSidebarOpen ? 'translate-x-0 w-64 border-r' : '-translate-x-full w-0 border-none'} absolute md:relative z-30 h-full bg-white border-slate-200 transition-all duration-300 flex flex-col shrink-0 overflow-hidden`}>
          <div className="p-3 border-b border-slate-100 flex items-center justify-between whitespace-nowrap">
            {/* Sadece açıkken göster */}
            <span className="font-bold text-slate-700 text-xs uppercase tracking-wider pl-1">{t('workspace.tools', 'Araçlar')}</span>
            <button onClick={() => setSidebarOpen(false)} className="md:hidden p-1.5 text-slate-400 hover:text-blue-600 rounded-md hover:bg-blue-50 ml-auto mx-auto md:mx-0" aria-label="Paneli kapat">
              <X size={18} />
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-2 scrollbar-thin space-y-1">
            {tools.map((tool) => {
              const Icon = tool.icon;
              const isActive = activeToolId === tool.id;
              return (
                <button 
                  key={tool.id}
                  onClick={() => {
                     setActiveToolId(tool.id);
                     if (window.innerWidth < 768) setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-lg transition-all ${
                    isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                  title={t(`tools.${tool.id}.title`, tool.title)}
                >
                  <Icon size={18} className={isActive ? 'text-blue-600 shrink-0' : tool.color.split(' ')[0] + ' shrink-0'} />
                  {/* Mobilde hep göster, desktop'ta açıksa göster */}
                  <span className={`text-sm font-medium text-left truncate flex-1 md:${isSidebarOpen ? 'block' : 'hidden'} ${isSidebarOpen ? 'block' : 'hidden'}`}>
                    {t(`tools.${tool.id}.title`, tool.title)}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* MAIN CANVAS - İşlem Alanı */}
        <main className="flex-1 flex flex-col relative bg-slate-50/50 min-h-0">
          
          {/* Olay Yeri Toolbar (Mobile'de hamburger menü için) */}
          <div className="h-12 border-b border-slate-200 bg-white flex items-center px-4 justify-between shrink-0">
             <div className="flex items-center gap-2">
                <button className="md:hidden p-1.5 -ml-2 text-slate-700" onClick={() => setSidebarOpen(true)} aria-label="Paneli aç">
                   <Menu size={18}/>
                </button>
                <span className="text-sm font-medium text-slate-700 truncate max-w-[150px] sm:max-w-xs">
                  {activeToolId ? t(`tools.${activeToolId}.title`) : t('workspace.selectTool', 'Lütfen Bir Araç Seçin')}
                </span>
             </div>
             
             <div className="flex items-center gap-2">
                <select 
                  className="p-1 px-2 border rounded-md text-sm text-slate-600 bg-slate-50 outline-none"
                  onChange={(e) => setViewMode(e.target.value as any)}
                  value={viewMode}
                >
                   <option value="thumbnail">1 Sıra Liste</option>
                   <option value="grid2">2 Sıra Grid</option>
                   <option value="grid3">3 Sıra Grid</option>
                   <option value="grid5">5 Sıra Grid</option>
                </select>
                <div className="w-px h-4 bg-slate-200 mx-1"></div>
                <button className="flex items-center gap-1.5 text-xs font-semibold bg-white border border-slate-200 px-3 py-1.5 rounded-md hover:bg-slate-50 text-slate-700">
                  <CloudLightning size={14} className="text-blue-500"/>
                  Hızlı İşlem
                </button>
             </div>
          </div>

          {/* DROPZONE / İÇERİK ALANI */}
          <div 
            className={`flex-1 overflow-auto p-4 sm:p-8 flex items-center justify-center relative transition-colors ${isDragging ? 'bg-blue-50/80 border-2 border-blue-400 border-dashed m-4 rounded-3xl' : ''}`}
            onDragEnter={handleDragEnter}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            
            {files.length === 0 ? (
              <div className="w-full max-w-4xl border-2 border-dashed border-slate-300 rounded-2xl bg-white p-12 text-center flex flex-col items-center justify-center shadow-sm">
                <input 
                  type="file" 
                  multiple 
                  className="hidden" 
                  ref={fileInputRef}
                  onChange={handleFileInput}
                  accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                />
                <div className={`w-24 h-24 rounded-full flex items-center justify-center mb-6 transition-colors duration-500 shadow-inner ${activeToolId && activeTool ? activeTool.bg : 'bg-blue-50'}`}>
                  {activeToolId && activeTool ? (
                     <activeTool.icon className={`w-12 h-12 ${activeTool.color.split(' ')[0]}`} strokeWidth={1.5} />
                  ) : (
                     <UploadCloud className="w-12 h-12 text-blue-600" />
                  )}
                </div>
                <h3 className="text-2xl font-bold text-slate-800 mb-3">
                  {activeToolId && activeTool ? t('workspace.selectFilesFor', { toolName: t(`tools.${activeTool.id}.title`), defaultValue: `${t(`tools.${activeTool.id}.title`)} için Dosya Seçin` }) : t('workspace.dragAndDrop', 'Sürükle ve Bırak')}
                </h3>
                <p className="text-slate-500 mb-8 max-w-md">
                  {activeToolId && activeTool 
                     ? t(`tools.${activeTool.id}.description`) 
                     : t('workspace.dropzoneDesc', 'Milyonlarca dosyayı buraya bırakabilirsiniz. İşlemler tarayıcınızda veya güvenli sunucularımızda anında gerçekleşir.')}
                </p>
                
                <div className="flex flex-wrap items-center justify-center gap-4">
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200"
                  >
                    <FolderOpen size={20} />
                    Cihazdan Seç
                  </button>
                  <button className="flex items-center gap-2 bg-slate-100 text-slate-700 px-6 py-3 rounded-xl font-bold hover:bg-slate-200 transition-colors">
                    <QrCode size={20} className="text-slate-500" />
                    Telefondan Gönder
                  </button>
                </div>

                <div className="flex items-center gap-4 mt-8 pt-6 border-t border-slate-100">
                  <button onClick={() => alert("Google Drive Entegrasyonu Supabase altyapısına bağlanmaktadır. Geçici olarak dosyalarınızı yerel cihazdan yükleyebilirsiniz.")} className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600">
                     <img src="https://upload.wikimedia.org/wikipedia/commons/d/da/Google_Drive_logo.png" className="w-5 h-5 object-contain" alt="Drive" width="20" height="20" />
                    Google Drive
                  </button>
                  <button onClick={() => alert("Dropbox Entegrasyonu aktifleştirildi ancak istemci anahtarlarınız (API Keys) beklenmektedir.")} className="flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600">
                      <img src="https://upload.wikimedia.org/wikipedia/commons/7/78/Dropbox_Icon.svg" className="w-5 h-5 object-contain" alt="Dropbox" width="20" height="20" />
                    Dropbox
                  </button>
                </div>
              </div>
            ) : (
               <div className="w-full h-full flex flex-col">
                  {/* File List / Grid Header */}
                  <div className="flex items-center justify-between mb-4">
                     <h3 className="text-lg font-bold text-slate-800">
                        {files.length} Dosya Seçildi
                     </h3>
                     <div className="flex items-center gap-2">
                         <button 
                            onClick={() => fileInputRef.current?.click()}
                            className="flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg"
                         >
                            <Plus size={16} /> Dosya Ekle
                         </button>
                         <button 
                            onClick={() => setFiles([])}
                            className="flex items-center gap-1.5 text-sm font-medium text-rose-600 hover:text-rose-700 bg-rose-50 px-3 py-1.5 rounded-lg"
                         >
                            <Trash2 size={16} /> Tümünü Sil
                         </button>
                     </div>
                  </div>

                   {/* Grid: Mobil → MobileOptimizedGrid, Tablet → TabletOptimizedGrid, PC → Mevcut Grid
                       iOS-16: iPad de MobileOptimizedGrid açar (aynı dosya, genişliğe göre yerleşim) */}
                   {(isMobile || isTablet) ? (
                      isTablet && !isIosDevice() ? (
                      <TabletOptimizedGrid
                        ref={tabletGridRef}
                        files={mobileFiles}
                        tool={activeTool || { id: 'merge', title: 'Merge' }}
                        getFileBadgeColor={getFileBadgeColor}
                        Icon={FileText}
                        onRemoveFile={removeFileById}
                        pdfjsLib={getPdfjsSync()}
                      />
                      ) : (
                      <MobileOptimizedGrid
                        ref={mobileGridRef}
                        files={mobileFiles}
                        tool={activeTool || { id: 'merge', title: 'Merge' }}
                        getFileBadgeColor={getFileBadgeColor}
                        Icon={FileText}
                        onRemoveFile={removeFileById}
                        isTablet={isTablet}
                        pdfjsLib={getPdfjsSync()}
                      />
                      )
                   ) : (
                   <div className={
                     viewMode === 'thumbnail' ? "flex flex-col gap-3" : 
                     viewMode === 'grid2' ? "grid grid-cols-2 gap-4 auto-rows-max" :
                     viewMode === 'grid3' ? "grid grid-cols-3 gap-4 auto-rows-max" : 
                     "grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 auto-rows-max"
                   }>
                      <AnimatePresence>
                         {files.map((item, idx) => (
                           <motion.div 
                              key={`${item.file.name}-${idx}`}
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              draggable
                              onDragStart={() => handleDragStartItem(idx)}
                              onDragOver={handleDragOverItem}
                              onDrop={() => handleDropItem(idx)}
                              className={`bg-white border border-slate-200 rounded-xl p-3 group relative shadow-sm hover:shadow-md transition-shadow cursor-move ${draggedItemIndex === idx ? 'opacity-50' : ''} ${viewMode !== 'thumbnail' ? 'flex flex-col' : 'flex items-center gap-4'}`}
                           >
                              {viewMode !== 'thumbnail' ? (
                                <>
                                  <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity z-10 flex flex-col gap-1 bg-white/90 rounded-full shadow-sm p-1">
                                     <button onClick={() => rotateFile(idx)} className="p-1 text-slate-700 hover:bg-slate-100 rounded-full" title="Döndür">
                                        <RotateCw size={14} strokeWidth={2.5} />
                                     </button>
                                     <button onClick={() => removeFile(idx)} className="p-1 text-rose-500 hover:bg-rose-50 rounded-full" title="Sil">
                                        <X size={14} strokeWidth={2.5} />
                                     </button>
                                  </div>
                                  <div className="aspect-[3/4] bg-slate-100 rounded-lg flex items-center justify-center mb-3 text-slate-400 overflow-hidden relative">
                                     <motion.div animate={{ rotate: item.rotation }} className="w-full h-full flex items-center justify-center">
                                       {item.file.name.toLowerCase().endsWith('.pdf') ? (
                                          <iframe src={`${URL.createObjectURL(item.file)}#toolbar=0&navpanes=0&scrollbar=0`} className="w-full h-full pointer-events-none border-none opacity-90 scale-[1.2] origin-top" title="PDF Preview" />
                                       ) : item.file.type.startsWith('image/') ? (
                                          <img src={URL.createObjectURL(item.file)} alt="" className="w-full h-full object-cover" />
                                       ) : (
                                          <FileText size={48} strokeWidth={1} className="text-blue-400 opacity-50" />
                                       )}
                                     </motion.div>
                                  </div>
                                  <div className="truncate text-sm font-semibold text-slate-800" title={item.file.name}>
                                     {item.file.name}
                                  </div>
                                  <div className="flex items-center justify-between mt-1">
                                    <div className="text-xs text-slate-500 font-medium whitespace-nowrap">
                                       {bytesToSize(item.file.size)}
                                    </div>
                                    <div className="text-xs font-bold text-slate-300 bg-slate-100 px-1.5 rounded">{idx + 1}</div>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="w-12 h-16 bg-slate-100 rounded-md flex items-center justify-center flex-shrink-0">
                                    <motion.div animate={{ rotate: item.rotation }} className="flex items-center justify-center">
                                       {item.file.name.toLowerCase().endsWith('.pdf') ? (
                                          <iframe src={`${URL.createObjectURL(item.file)}#toolbar=0&navpanes=0&scrollbar=0`} className="w-full h-full pointer-events-none border-none opacity-90 scale-[1.2]" title="PDF Preview" />
                                       ) : item.file.type.startsWith('image/') ? (
                                          <img src={URL.createObjectURL(item.file)} alt="" className="w-full h-full object-cover rounded-sm" />
                                       ) : (
                                          <FileText size={20} strokeWidth={1.5} className="text-blue-400" />
                                       )}
                                    </motion.div>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                     <div className="truncate text-sm font-semibold text-slate-800 mb-0.5" title={item.file.name}>
                                        {item.file.name}
                                     </div>
                                     <div className="text-xs text-slate-500 font-medium">
                                        {bytesToSize(item.file.size)}
                                     </div>
                                  </div>
                                  <div className="flex items-center gap-2">
                                     <div className="text-xs font-bold text-slate-400 bg-slate-100 w-6 h-6 flex items-center justify-center rounded-full mr-2">{idx + 1}</div>
                                     <button onClick={() => rotateFile(idx)} className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors" title="Döndür">
                                        <RotateCw size={18} />
                                     </button>
                                     <button onClick={() => removeFile(idx)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors" title="Sil">
                                        <Trash2 size={18} />
                                     </button>
                                  </div>
                                </>
                              )}
                           </motion.div>
                        ))}
                      </AnimatePresence>
                   </div>
                   )}
               </div>
            )}
            
          </div>

        </main>

        {/* RIGHT SIDEBAR - İşlem Butonu ve Ayarlar */}
        <aside className="w-full md:w-[400px] bg-white border-t md:border-t-0 md:border-l border-slate-200 flex flex-col shrink-0 z-10 md:h-full max-h-[50vh] md:max-h-none shadow-[-4px_0_15px_-3px_rgba(0,0,0,0.02)]">
          <div className="p-4 border-b border-slate-100 shadow-sm z-10 hidden md:block">
            <h3 className="font-bold text-slate-800">{t('workspace.processSettingsTitle', 'İşlem Ayarları')}</h3>
            <p className="text-xs text-slate-500">{t('workspace.processSettingsDesc', 'Seçili araç için gelişmiş ayarlar')}</p>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 bg-slate-50/50">
             {activeToolId ? (
                <div className="space-y-6">
                  {/* Dinamik ayarlar burada belirecek */}
                  {activeToolId === 'compress' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                           <span className="text-sm font-bold text-slate-800">Sıkıştırma Seviyesi</span>
                        </div>
                        <div className="space-y-3">
                           <label className="flex items-center gap-3 p-3 border border-blue-200 bg-blue-50 rounded-lg cursor-pointer">
                              <input type="radio" name="compression" className="w-4 h-4 text-blue-600 focus:ring-blue-500" defaultChecked />
                              <div>
                                 <div className="text-sm font-semibold text-slate-800">Önerilen</div>
                                 <div className="text-xs text-slate-500">İyi kalite, optik boyut</div>
                              </div>
                           </label>
                           <label className="flex items-center gap-3 p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50">
                              <input type="radio" name="compression" className="w-4 h-4 text-blue-600 focus:ring-blue-500" />
                              <div>
                                 <div className="text-sm font-semibold text-slate-800">Ekstrem Sıkıştırma</div>
                                 <div className="text-xs text-slate-500">Düşük kalite, en küçük boyut</div>
                              </div>
                           </label>
                        </div>
                     </div>
                  )}

                  {activeToolId === 'remove-pages' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                           <span className="text-sm font-bold text-slate-800">Silinecek Sayfalar</span>
                        </div>
                        <div className="space-y-4">
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Sayfa Numaraları (virgülle ayırın)</label>
                              <input type="text" value={toolOptions.pagesToRemove || ''} onChange={e => setToolOptions({...toolOptions, pagesToRemove: e.target.value})} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" placeholder="Örn: 1, 3, 5" />
                           </div>
                        </div>
                     </div>
                  )}

                  {activeToolId === 'split' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                           <span className="text-sm font-bold text-slate-800">Sayfa Aralığı</span>
                        </div>
                        <div className="space-y-4">
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Başlangıç</label>
                              <input type="number" min="1" value={toolOptions.startPage || 1} onChange={e => setToolOptions({...toolOptions, startPage: parseInt(e.target.value) || 1})} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" />
                           </div>
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Bitiş</label>
                              <input type="number" min="1" value={toolOptions.endPage || ''} onChange={e => setToolOptions({...toolOptions, endPage: parseInt(e.target.value) || undefined})} className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" placeholder="Son sayfa" />
                           </div>
                        </div>
                     </div>
                  )}

                  {activeToolId === 'protect' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                           <span className="text-sm font-bold text-slate-800">Şifre Belirle</span>
                        </div>
                        <div className="space-y-4">
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Yeni Şifre</label>
                              <input type="password" value={toolOptions.password || ''} onChange={e => setToolOptions({...toolOptions, password: e.target.value})} autoComplete="off" placeholder="••••••••" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" />
                           </div>
                        </div>
                     </div>
                  )}

                  {activeToolId === 'watermark' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                           <span className="text-sm font-bold text-slate-800">Filigran Ayarları</span>
                        </div>
                        <div className="space-y-4">
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Metin</label>
                              <input type="text" value={toolOptions.watermarkText || ''} onChange={e => setToolOptions({...toolOptions, watermarkText: e.target.value})} placeholder="Örn: GİZLİ" className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500" />
                           </div>
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Yerleşim</label>
                              <div className="grid grid-cols-3 gap-1">
                                 {[...Array(9)].map((_, i) => (
                                    <button key={i} className={`aspect-square border border-slate-200 rounded flex items-center justify-center hover:bg-blue-50 ${i === 4 ? 'bg-blue-100 border-blue-400' : 'bg-slate-50'}`}>
                                       {i === 4 && <div className="w-2 h-2 bg-blue-500 rounded-full"></div>}
                                    </button>
                                 ))}
                              </div>
                           </div>
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Saydamlık</label>
                              <input type="range" className="w-full accent-blue-600" />
                           </div>
                        </div>
                     </div>
                  )}

                  {activeToolId === 'page-numbers' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                           <span className="text-sm font-bold text-slate-800">Sayfa Numarası</span>
                        </div>
                        <div className="space-y-4">
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Konum</label>
                              <select className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500">
                                 <option>Sağ Alt</option>
                                 <option>Orta Alt</option>
                                 <option>Sol Alt</option>
                                 <option>Sağ Üst</option>
                              </select>
                           </div>
                           <div>
                              <label className="text-xs font-semibold text-slate-500 mb-1 block">Format</label>
                              <select className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500">
                                 <option>1, 2, 3</option>
                                 <option>Sayfa 1</option>
                                 <option>1 / 5</option>
                              </select>
                           </div>
                        </div>
                     </div>
                  )}

                  {activeToolId === 'merge' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center gap-3 mb-2 text-blue-600">
                           <List size={18} />
                           <span className="text-sm font-bold text-slate-800">Sıralamayı Düzenle</span>
                        </div>
                        <p className="text-xs text-slate-500 mb-4">Dosyaları sürükleyerek veya ok tuşlarıyla birleştirme sırasını belirleyebilirsiniz.</p>
                     </div>
                  )}

                  {activeToolId === 'rotate' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center gap-3 mb-2 text-blue-600">
                           <RotateCw size={18} />
                           <span className="text-sm font-bold text-slate-800">Toplu Yön Belirle</span>
                        </div>
                        <div className="space-y-2 mt-4">
                           <button className="w-full flex items-center justify-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-700">Sağa Döndür (90°)</button>
                           <button className="w-full flex items-center justify-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-700">Sola Döndür (-90°)</button>
                           <button className="w-full flex items-center justify-center gap-2 p-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-700">Ters Çevir (180°)</button>
                        </div>
                     </div>
                  )}

                  {activeToolId === 'organize-pdf' && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center gap-3 mb-2 text-blue-600">
                           <Grid size={18} />
                           <span className="text-sm font-bold text-slate-800">Sayfaları Düzenle</span>
                        </div>
                        <p className="text-xs text-slate-500 mb-4">Sayfaları sürükle-bırak yöntemiyle yeniden sıralayın, istemediklerinizi silin veya yeni sayfalar ekleyin.</p>
                     </div>
                  )}

                  {(activeToolId === 'word-to-pdf' || activeToolId === 'excel-to-pdf' || activeToolId === 'ppt-to-pdf') && (
                     <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                           <span className="text-sm font-bold text-slate-800">Dönüştürme Kalitesi</span>
                        </div>
                        <select className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ring-blue-500/20 focus:border-blue-500">
                           <option>Standart (Önerilen)</option>
                           <option>Yüksek Kalite (Baskı İçin)</option>
                           <option>Düşük Boyut (Web İçin)</option>
                        </select>
                     </div>
                  )}

                  {(!['compress', 'split', 'protect', 'watermark', 'page-numbers', 'merge', 'rotate', 'organize-pdf', 'word-to-pdf', 'excel-to-pdf', 'ppt-to-pdf'].includes(activeToolId)) && (
                     <div className="p-4 border border-slate-200 bg-white rounded-xl shadow-sm">
                        <div className="flex items-start gap-3">
                           <div className="mt-0.5 text-blue-500"><Settings size={18} /></div>
                           <div>
                              <h4 className="text-sm font-bold text-slate-800">Hazır!</h4>
                              <p className="text-xs text-slate-500 mt-1">Bu araç için ekstra bir ayar gerekmiyor. Dosyalarınızı yükleyip işlemi başlatabilirsiniz.</p>
                           </div>
                        </div>
                     </div>
                  )}
                </div>
             ) : (
                <div className="flex items-center justify-center h-full text-slate-400 text-sm text-center">
                   Lütfen soldan bir araç seçerek başlayın
                </div>
             )}
          </div>

          <div className="p-4 bg-white border-t border-slate-200">
            <button 
                onClick={startProcessing}
                className="w-full flex justify-center items-center gap-2 bg-slate-900 text-white px-4 py-3.5 rounded-xl font-bold hover:bg-slate-800 transition-transform active:scale-95 shadow-lg shadow-slate-200 disabled:opacity-50" 
                disabled={!activeToolId || files.length === 0 || isProcessing}
            >
               <Play size={18} fill="currentColor" />
               {activeToolId ? `${t(`tools.${activeToolId}.title`)} Başlat` : 'İşlemi Başlat'}
            </button>
          </div>
        </aside>

      </div>

      {/* Processing Modal Overlay */}
      <AnimatePresence>
         {(isProcessing || isDone) && (
            <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
            >
               <motion.div 
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl flex flex-col items-center text-center relative overflow-hidden"
               >
                  {!isDone && (
                     <>
                        <div className="w-20 h-20 mb-6 relative">
                           <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                              <circle cx="50" cy="50" r="40" className="stroke-slate-200" strokeWidth="8" fill="none" />
                              <motion.circle 
                                 cx="50" cy="50" r="40" 
                                 className="stroke-blue-600" 
                                 strokeWidth="8" fill="none" 
                                 strokeLinecap="round"
                                 strokeDasharray={251.2}
                                 strokeDashoffset={251.2 - (251.2 * progress) / 100}
                              />
                           </svg>
                           <div className="absolute inset-0 flex items-center justify-center font-bold text-slate-800 text-xl">
                              {Math.round(progress)}%
                           </div>
                        </div>
                        <h3 className="text-xl font-bold text-slate-800 mb-2">{t('workspace.processing', 'İşleniyor...')}</h3>
                        <p className="text-slate-500 mb-6">{t('workspace.dontCloseBrowser', 'Lütfen tarayıcıyı kapatmayın.')}</p>
                        
                        <div className="w-full space-y-3">
                           <div className="flex items-center gap-3 text-sm font-medium text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                              <Cloud size={18} className="text-blue-500" />
                              {t('workspace.filesPreparing', 'Dosyalar Hazırlanıyor')}
                              <CheckCircle2 size={16} className="ml-auto text-emerald-500" />
                           </div>
                           <div className="flex items-center gap-3 text-sm font-medium text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                              <Settings size={18} className={`text-blue-500 ${progress < 50 ? 'animate-spin' : ''}`} />
                              {t('workspace.processApplying', 'İşlem Uygulanıyor')}
                              {progress >= 50 && <CheckCircle2 size={16} className="ml-auto text-emerald-500" />}
                           </div>
                        </div>
                     </>
                  )}

                  {isDone && (
                     <>
                        <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mb-6">
                           <CheckCircle2 size={40} className="text-emerald-600" />
                        </div>
                        <h3 className="text-2xl font-bold text-slate-800 mb-2">{t('result.successTitle', 'Başarıyla Tamamlandı!')}</h3>
                        <p className="text-slate-500 mb-8 max-w-[280px]">{t('result.successSubtitle', 'Dosyalarınız hazır. Cihazınıza indirebilirsiniz.')}</p>
                        
                        <div className="w-full flex flex-col gap-3">
                           {resultUrl ? (
                              <button 
                                 onClick={() => triggerDownload(resultUrl, resultFileName || 'dosya.pdf')}
                                 className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-4 rounded-xl font-bold hover:bg-blue-700 transition-transform active:scale-95 shadow-lg shadow-blue-200"
                              >
                                 <Download size={20} />
                                 {t('result.download', 'Dosyayı İndir')}
                              </button>
                           ) : (
                              <button 
                                 className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-6 py-4 rounded-xl font-bold hover:bg-blue-700 transition-transform active:scale-95 shadow-lg shadow-blue-200"
                              >
                                 <Download size={20} />
                                 {t('result.download', 'Dosyayı İndir')}
                              </button>
                           )}
                           <button 
                              onClick={() => {
                                 setFiles([]);
                                 setIsDone(false);
                                 if (resultUrl) {
                                    URL.revokeObjectURL(resultUrl);
                                    setResultUrl(null);
                                 }
                              }}
                              className="w-full flex items-center justify-center gap-2 bg-white border-2 border-slate-200 text-slate-700 px-6 py-3.5 rounded-xl font-bold hover:bg-slate-50 transition-colors"
                           >
                              {t('result.newProcess', 'Yeni İşlem Başlat')}
                           </button>
                        </div>
                     </>
                  )}
               </motion.div>
            </motion.div>
         )}
      </AnimatePresence>
    </div>
  );
}
