import { motion, AnimatePresence } from 'motion/react';
import React, { useState, useEffect, useRef } from 'react';
import { categories, tools } from '../data/tools';
import { Search, Sparkles, CheckCircle2, Smartphone, ShieldCheck, FileIcon, X, Files } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { useUploadStore } from '../store/useUploadStore';
import { SEO } from '../components/SEO';
import { SmartAdSlot } from '../panel/components/SmartAdSlot';

interface QRFileTransfer {
  fileName: string;
  mimeType: string;
  chunks: ArrayBuffer[];
  receivedChunks: number;
  totalChunks: number;
}
// NOT: QRFileTransfer tipi artık yalnızca tip güvencesi için tutuluyor;
// chunk relay (socket.io) kaldırıldı — aktarım presigned R2 üzerinden.

export default function Home({ onToolSelect, onNavigate }: { onToolSelect: (id: string) => void; onNavigate?: (route: string) => void }) {
  const { t, i18n } = useTranslation();
  // NOT: SSR ile hydration eşleşmesi için initial HER ZAMAN boş olmalı.
  // Gerçek değer aşağıdaki useEffect'te (client tarafında) üretilir → #418 hydration hatası olmaz.
  const [qrSessionId, setQrSessionId] = useState<string>('');
  const { setPendingFiles } = useUploadStore();
  const [showReceivedModal, setShowReceivedModal] = useState(false);
  const [receivedFileName, setReceivedFileName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Sıfır-depolamalı doğrudan tarayıcıdan tarayıcıya aktarım durumları (Direct Streaming)
  const [transferProgress, setTransferProgress] = useState<number | null>(null);
  const [activeTransferringFile, setActiveTransferringFile] = useState<string>('');
  const completedRef = useRef(false);

  useEffect(() => {
    // Mobil ekranlarda (640px altı) ve mobil cihazlarda QR widget gizlidir.
    const isMobile = window.innerWidth < 640 || /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (!isMobile && !qrSessionId) {
       setQrSessionId(Math.random().toString(36).substring(2, 10));
    }
  }, [qrSessionId]);

  // ══════════════════════════════════════════════════════════════════
  //  YENİ MODEL — "Sıfır Yük, Trafik Polisi" (PC tarafı)
  //  · socket.io / WebRTC / chunk relay KALDIRILDI (sürekli soket yok).
  //  · EventSource (SSE) tek yönlü bağlanır, "dosya hazır" gelince KAPANIR.
  //  · Dosyalar presigned GET ile doğrudan depodan iner — sunucuya bayt uğramaz.
  //  · Polling YOK: yedek olarak yalnızca SSE koptuğunda tek seferlik status.
  // ══════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (!qrSessionId) return;
    let cancelled = false;
    let eventSource: EventSource | null = null;

    completedRef.current = false;
    setTransferProgress(null);
    setActiveTransferringFile('');

    const downloadFiles = async (files: { idx: number; originalname: string; mimetype: string }[]) => {
      const newUploadedFiles: File[] = [];
      for (const fileInfo of files) {
        const fileRes = await fetch(`/api/qr/${qrSessionId}/download/${fileInfo.idx}`);
        if (fileRes.ok) {
          const fileBlob = await fileRes.blob();
          newUploadedFiles.push(new File([fileBlob], fileInfo.originalname, { type: fileInfo.mimetype }));
        }
      }
      if (cancelled || newUploadedFiles.length === 0) return;
      // Dosya alındı → oturum artık gereksiz, anında sil (TTL'yi bekleme)
      fetch(`/api/qr/${qrSessionId}`, { method: 'DELETE' }).catch(() => {});
      setPendingFiles(newUploadedFiles);
      setReceivedFileName(newUploadedFiles.length > 1
        ? `${newUploadedFiles.length} ${t('common.files', 'Dosya')}`
        : newUploadedFiles[0].name
      );
      setShowReceivedModal(true);
    };

    const handleReady = async (files: any[]) => {
      if (completedRef.current) return;
      completedRef.current = true;
      setTransferProgress(null);
      await downloadFiles(files);
    };

    // 1) Oturumu aç (sunucu tarafında Map'e yazılır, 5 dk TTL başlar)
    fetch(`/api/qr/init`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: qrSessionId })
    }).catch(() => {});

    // 2) SSE: telefon "complete" dediği an "ready" gelir → bağlantı hemen kapanır
    const connectSSE = () => {
      if (cancelled || completedRef.current) return;
      eventSource = new EventSource(`/api/qr/${qrSessionId}/events`);

      eventSource.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            eventSource?.close(); // tek seferlik bildirim — amaç bu
            void handleReady(msg.files || []);
          }
        } catch (e) { /* yoksay */ }
      };

      eventSource.onerror = () => {
        // EventSource kendiliğinden yeniden bağlanır; ama sayfa kapalıysa/tamamen
        // koptuysa tek seferlik status sorgusu yedek görevi görür (polling değil).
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
              connectSSE(); // henüz hazır değilse SSE'yi yeniden kur
            }
          } catch (e) { /* yoksay */ }
        })();
      };
    };
    connectSSE();

    return () => {
      cancelled = true;
      eventSource?.close();
      // Sayfadan ayrılınca oturum sarkmasın — anında sil (TTL'yi bekleme)
      fetch(`/api/qr/${qrSessionId}`, { method: 'DELETE' }).catch(() => {});
    };
  }, [qrSessionId, setPendingFiles, t]);


  const handleToolSelectFromModal = (toolId: string) => {
    setShowReceivedModal(false);
    if (toolId === 'workspace') {
      // SPA navigasyon — tam reload yok (flash oluşmaz)
      onNavigate?.('workspace');
    } else {
      onToolSelect(toolId);
    }
  };

  return (
    <div className="relative">
      <SEO 
        title={t('seo.home.title')}
        description={t('seo.home.description')}
        keywords={t('seo.home.keywords')}
        canonical={window.location.origin}
        schemas={[
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "pdfore.com",
            "url": window.location.origin,
            "inLanguage": i18n.language || 'en',
            "potentialAction": {
              "@type": "SearchAction",
              "target": `${window.location.origin}${(!i18n.language || i18n.language === 'en') ? '' : '/' + i18n.language}/search?q={search_term_string}`,
              "query-input": "required name=search_term_string"
            }
          },
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            "name": "pdfore.com",
            "url": window.location.origin,
            "logo": `${window.location.origin}/logo.png`,
            "inLanguage": i18n.language || 'en',
            "sameAs": []
          }
        ]}
      />
      {/* File Received Modal */}
      <AnimatePresence>
        {showReceivedModal && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-center items-end sm:items-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 50 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 50 }}
              className="bg-white rounded-[2rem] shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto relative hidden-scrollbar"
            >
              <div className="sticky top-0 bg-white/80 backdrop-blur-md border-b border-slate-100 p-6 flex items-center justify-between z-10">
                 <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center relative overflow-hidden">
                       <CheckCircle2 size={24} className="relative z-10" />
                       <div className="absolute inset-0 bg-emerald-100 animate-pulse"></div>
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-slate-800">{t('receivedModal.title')}</h2>
                      <p className="text-sm font-medium text-slate-500 truncate max-w-xs sm:max-w-md">{receivedFileName}</p>
                    </div>
                 </div>
                 <button onClick={() => setShowReceivedModal(false)} className="bg-slate-50 p-2 rounded-full text-slate-400 hover:text-slate-600 transition-colors">
                    <X size={20} />
                 </button>
              </div>

              <div className="p-6">
                 <h3 className="text-lg font-semibold text-slate-700 mb-4 px-2">{t('receivedModal.question')}</h3>
                 <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                   {tools.map(tool => {
                     const Icon = tool.icon;
                     return (
                       <button
                         key={tool.id}
                         onClick={() => handleToolSelectFromModal(tool.id)}
                         className="flex items-center gap-3 p-4 rounded-2xl hover:bg-slate-50 border border-slate-100 hover:border-blue-200 transition-all text-left group"
                       >
                         <div className={`p-2 rounded-xl ${tool.bg} ${tool.color} group-hover:scale-110 transition-transform`}>
                           <Icon size={20} />
                         </div>
                         <div>
                           <div className="font-semibold text-slate-800 text-sm group-hover:text-blue-600 transition-colors line-clamp-1">{t(`tools.${tool.id}.title`, tool.title)}</div>
                         </div>
                       </button>
                     );
                   })}
                 </div>
              </div>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ultra-Premium Hero Section */}
      <section className="hidden md:flex relative pt-24 pb-20 px-4 overflow-hidden bg-slate-950 h-[550px] items-center justify-center">
        {/* Stable CSS Background - No Flickering */}
        <div className="absolute inset-0 pointer-events-none" style={{ 
          background: `
            radial-gradient(circle at 50% 50%, rgba(37, 99, 235, 0.15) 0%, transparent 50%),
            radial-gradient(circle at 80% 20%, rgba(79, 70, 229, 0.1) 0%, transparent 40%),
            radial-gradient(circle at 20% 80%, rgba(30, 58, 138, 0.15) 0%, transparent 50%)
          `
        }}>
           <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)]"></div>
        </div>

        <div className="max-w-6xl w-full mx-auto relative z-10 flex flex-col md:flex-row items-center justify-between gap-12">
          
          {/* Left: Premium Typography & Minimalist Intro */}
          {/* SOL SÜTUN: lg:-ml-20 (80px sola taşma) 1024–1343px aralığında
              section'ın overflow-hidden kırpmasıyla yazının SOL kenardan
              kesilmesine yol açıyordu ("ne Future of" / "mart PDF
              Management"). Taşma yalnızca gerçekten sığdığı 1344px+
              ekranlarda uygulanır; altında konteyner kenarında durur. */}
          <div className="flex-1 text-center md:text-left space-y-8 min-[1344px]:-ml-20">
            <div 
              className="inline-flex items-center px-4 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md text-slate-300 text-xs tracking-widest uppercase font-semibold"
            >
              <Sparkles size={14} className="mr-2 text-blue-400" />
              {t('hero.badge')}
            </div>
            
            <h1 
              className="text-4xl sm:text-5xl lg:text-7xl font-extrabold tracking-tighter text-white leading-[1.1]"
            >
              {t('hero.futureTitle')} <br className="hidden sm:block" />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-300 to-white">
                {t('hero.productivity')}
              </span>
            </h1>
            
            <p 
              className="text-lg md:text-xl text-slate-400 max-w-xl mx-auto md:mx-0 font-light pb-6"
            >
              {t('hero.desc')}
            </p>


          </div>

          {/* Right: Glassmorphic QR Widget (Hidden on very small mobile screens)
              QR: lg:-mr-12 (48px sağa taşma) 1024–1279px arasında kartın
              sağ kenarının (ACTIVE rozeti dahil) kesilmesine yol açıyordu.
              1280px+ ekranlarda taşma sığar → korunur. */}
          <div
             className="hidden sm:block relative w-full max-w-[340px] min-h-[440px] group mx-auto md:mx-0 mt-8 md:mt-0 min-[1280px]:-mr-12"
          >
             {qrSessionId ? (
                <>
                  {/* Glowing border effect */}
                  <div className="absolute -inset-0.5 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-[2.5rem] blur opacity-40 group-hover:opacity-70 transition duration-500"></div>
                  
                  {/* Glassmorphic Card */}
                  <div className="relative bg-slate-900/60 backdrop-blur-xl border border-white/10 p-8 rounded-[2.5rem] shadow-2xl flex flex-col items-center">
                     <div className="absolute top-4 right-4 flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></div>
                        <span className="text-[12px] uppercase tracking-wider font-bold text-emerald-400">{t('receivedModal.active')}</span>
                     </div>

                     <div className="w-14 h-14 bg-white/5 border border-white/10 text-white rounded-2xl flex items-center justify-center mb-6">
                        <Smartphone size={28} />
                     </div>
                     
                     <h2 className="font-semibold text-xl text-white text-center mb-1">{t('receivedModal.uploadTitle')}</h2>
                     <p className="text-xs text-slate-400 text-center mb-6 max-w-[200px]">
                        {t('receivedModal.uploadDesc')}
                     </p>
                     
                     {transferProgress !== null ? (
                        <div className="flex flex-col items-center justify-center p-4 min-w-[182px] min-h-[182px] w-full">
                          <div className="relative w-24 h-24 mb-4 flex items-center justify-center">
                            {/* Radial/Circular SVG Progress Indicator */}
                            <svg className="w-full h-full transform -rotate-90">
                              <circle
                                cx="48"
                                cy="48"
                                r="40"
                                className="stroke-slate-800"
                                strokeWidth="8"
                                fill="none"
                              />
                              <circle
                                cx="48"
                                cy="48"
                                r="40"
                                className="stroke-blue-500 transition-all duration-300"
                                strokeWidth="8"
                                fill="none"
                                strokeDasharray={2 * Math.PI * 40}
                                strokeDashoffset={2 * Math.PI * 40 * (1 - transferProgress / 100)}
                                strokeLinecap="round"
                              />
                            </svg>
                            <span className="absolute text-lg font-bold text-white font-mono">{transferProgress}%</span>
                          </div>
                          <span className="text-xs text-blue-400 font-bold uppercase tracking-wider animate-pulse mb-1">
                            Akış Yapılıyor...
                          </span>
                          <span className="text-[11px] text-slate-400 text-center max-w-[200px] truncate font-mono">
                            {activeTransferringFile}
                          </span>
                        </div>
                     ) : (
                        <div className="p-4 bg-white rounded-[1.5rem] shadow-inner transform group-hover:scale-105 transition-transform duration-500">
                           <QRCodeSVG 
                             value={`${window.location.origin}/upload-session/${qrSessionId}`}
                             size={150}
                             level="H"
                             includeMargin={false}
                           />
                        </div>
                     )}
                     
                     <div className="mt-6 flex items-center justify-center gap-2 text-[11px] font-medium text-slate-400 uppercase tracking-widest">
                        <ShieldCheck size={14} className="text-blue-400" /> {t('receivedModal.encrypted')}
                     </div>
                  </div>
                </>
             ) : (
                <div className="h-[400px] rounded-[2.5rem] bg-slate-900/50 backdrop-blur-md border border-white/5 flex items-center justify-center">
                   <div className="w-8 h-8 border-2 border-blue-500/30 border-t-blue-500 rounded-full animate-spin"></div>
                </div>
             )}
          </div>

        </div>
      </section>

      {/* Mobile-Only Search Bar */}
      <div className="md:hidden px-4 pt-6 pb-2">
        {/* Hero md-altında gizli olduğu için telefonda görsel h1 eşleniği (tek H1 kuralı için p) */}
        <p className="sr-only">{t('hero.futureTitle')} {t('hero.productivity')}</p>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search size={18} className="text-slate-400" />
          </div>
          <input
            type="text"
            autoComplete="off"
            className="block w-full pl-11 pr-4 py-3.5 border border-slate-200 rounded-2xl leading-5 bg-white shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all text-[16px]"
            placeholder={t('search.placeholder', 'Araç Ara...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Tools Grid */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 mt-4 md:mt-16 pb-16 space-y-8 md:space-y-16">
        
        {/* Mobile View: Premium List View (App-like) */}
        <div className="md:hidden flex flex-col gap-3">
          {tools
            .filter(tool => {
              if (!searchQuery) return true;
              const title = t(`tools.${tool.id}.title`, tool.title).toLowerCase();
              const desc = t(`tools.${tool.id}.description`, tool.description).toLowerCase();
              const q = searchQuery.toLowerCase();
              return title.includes(q) || desc.includes(q);
            })
            .map((tool, idx) => {
              const Icon = tool.icon;
              return (
                <a
                  key={`mobile-${tool.id}`}
                  href={i18n.language === 'en' ? `/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}` : `/${i18n.language}/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}`}
                  onClick={(e) => {
                    e.preventDefault();
                    if (tool.id === 'workspace') {
                      // SPA navigasyon — tam reload yok (flash oluşmaz)
                      onNavigate?.('workspace');
                    } else {
                      onToolSelect(tool.id);
                    }
                  }}
                  className="group bg-white rounded-[1.25rem] p-4 flex items-center gap-4 border border-slate-100 shadow-sm w-full transition-all duration-150 select-none touch-manipulation active:scale-[0.97] active:bg-blue-50/60 active:border-blue-300/80 active:shadow-inner"
                >
                  {/* Left Icon (Kutu Resmi) */}
                  <div className={`p-3 rounded-xl ${tool.bg} flex-shrink-0 transition-colors duration-150`}>
                    <Icon strokeWidth={2.5} className={`${tool.color} w-6 h-6`} />
                  </div>
                  
                  {/* Texts (Yazı ve Açıklama) */}
                  <div className="flex-grow text-left">
                    <h2 className="text-[15.5px] font-bold text-slate-800 transition-colors tracking-tight leading-snug">{t(`tools.${tool.id}.title`, tool.title)}</h2>
                    <p className="text-[12.5px] text-slate-500 font-medium leading-relaxed mt-0.5 line-clamp-1">{t(`tools.${tool.id}.description`, tool.description)}</p>
                  </div>
                  
                  {/* Right Arrow (Sağ Ok) */}
                  <div className="flex-shrink-0 text-slate-300 transition-colors duration-150">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                  </div>
                </a>
              );
            })}
            {tools.filter(tool => {
              if (!searchQuery) return true;
              const title = t(`tools.${tool.id}.title`, tool.title).toLowerCase();
              const desc = t(`tools.${tool.id}.description`, tool.description).toLowerCase();
              const q = searchQuery.toLowerCase();
              return title.includes(q) || desc.includes(q);
            }).length === 0 && (
              <div className="col-span-1 text-center py-10 text-slate-500">
                <Search className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <p>{t('search.noResults', 'Sonuç bulunamadı.')}</p>
              </div>
            )}
        </div>

        {/* Desktop View: Unified Grid */}
        <div className="hidden md:block">
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-6">
            {tools.map((tool, idx) => {
              const Icon = tool.icon;
              return (
                <a
                  key={tool.id}
                  href={i18n.language === 'en' ? `/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}` : `/${i18n.language}/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}`}
                  onClick={(e) => {
                    e.preventDefault();
                    if (tool.id === 'workspace') {
                      // SPA navigasyon — tam reload yok (flash oluşmaz)
                      onNavigate?.('workspace');
                    } else {
                      onToolSelect(tool.id);
                    }
                  }}
                  className="group bg-white md:rounded-[1.5rem] p-5 sm:p-6 md:p-8 hover:bg-slate-50 transition-all duration-200 cursor-pointer flex flex-col items-center md:items-start text-center md:text-left h-full border border-slate-200/60 shadow-sm hover:shadow-lg hover:-translate-y-1 hover:border-blue-200"
                >
                  <div className={`p-4 md:p-0 rounded-2xl md:bg-transparent ${tool.bg} md:!bg-transparent mb-3 md:mb-5 transition-transform duration-300 group-hover:scale-110 md:group-hover:scale-100`}>
                    <Icon strokeWidth={2} className={`${tool.color} w-10 md:w-11 h-10 md:h-11`} />
                  </div>
                  <h2 className="text-[15px] sm:text-base md:text-xl font-bold text-slate-800 mb-2 md:mb-3 group-hover:text-blue-600 transition-colors tracking-tight leading-tight line-clamp-2 md:line-clamp-none">{t(`tools.${tool.id}.title`, tool.title)}</h2>
                  <p className="hidden md:block text-slate-500 text-[14px] leading-relaxed line-clamp-3">{t(`tools.${tool.id}.description`, tool.description)}</p>
                </a>
              );
            })}
          </div>
        </div>

        {/* AeroAd™ Otonom Fındık Reklam Yuvası (Doğal Rehber Altı Alanı) */}
        <div className="w-full max-w-4xl mx-auto px-4 pt-6">
          <SmartAdSlot slotKey="slot_content_mid" marginSafety={false} />
        </div>
      </section>
    </div>
  );
}
