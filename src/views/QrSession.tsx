import React, { useEffect, useState, useRef } from 'react';
import { motion } from 'motion/react';
import { 
  Smartphone, 
  Cloud, 
  CheckCircle2, 
  ShieldCheck, 
  UploadCloud, 
  Download, 
  Loader2,
  FileText,
  Image,
  FileSpreadsheet,
  FileWarning,
  Clock,
  RefreshCcw,
  Trash2,
  X
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SEO } from '../components/SEO';
// ── YENİ MODEL: socket.io KALDIRILDI ──────────────────────────────────
// Yükleme: presigned PUT → dosya doğrudan depoya → /complete → SSE.
// İndirme: status → /download (presigned 302 → dosya doğrudan depodan).
import { downloadBlob, triggerDownload } from '../lib/downloadHelper';

interface FileStatus {
  name: string;
  size: number;
  progress: number;
  status: 'waiting' | 'sending' | 'success' | 'failed';
}

export const QrSession = ({ type }: { type: 'upload' | 'download' }) => {
  const { t } = useTranslation();
  const path = window.location.pathname;
  const id = path.split('/').pop() || 'demo123';
  const [status, setStatus] = useState<'connecting' | 'connected' | 'processing' | 'done'>('connecting');
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isReadyToDownload, setIsReadyToDownload] = useState(false);
  const [selectedFilesInfo, setSelectedFilesInfo] = useState<FileStatus[]>([]);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [countdown, setCountdown] = useState(5);

  const formatByteSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getFileIcon = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'pdf':
        return <FileText className="text-rose-500 w-5 h-5 flex-shrink-0" />;
      case 'png':
      case 'jpg':
      case 'jpeg':
      case 'webp':
      case 'gif':
        return <Image className="text-amber-500 w-5 h-5 flex-shrink-0" />;
      case 'doc':
      case 'docx':
        return <FileText className="text-blue-500 w-5 h-5 flex-shrink-0" />;
      case 'xls':
      case 'xlsx':
      case 'csv':
        return <FileSpreadsheet className="text-emerald-500 w-5 h-5 flex-shrink-0" />;
      default:
        return <Cloud className="text-slate-400 w-5 h-5 flex-shrink-0" />;
    }
  };

  const resetUploadState = () => {
    setStatus('connected');
    setProgress(0);
    setSelectedFilesInfo([]);
    setQueuedFiles([]);
    setCountdown(5);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // ── YENİ MODEL: Socket.IO / WebRTC sinyalleşme KALDIRILDI ────────────
  // PC tarafı artık SSE ile "dosya hazır" haberini alır; telefon dosyayı
  // presigned PUT ile doğrudan depoya yollar. Sunucuya dosya baytı uğramaz.

  // ── YENİ İNDİRME AKIŞI (telefon tarafı) ──────────────────────────────
  // Telefon SSE ile "dosya hazır" haberini bekler; hazır olunca status→download.
  // download ucu R2 modunda 302 ile dosyayı doğrudan depodan verir (sunucu bayt taşımaz).
  const handleDownloadFallback = async () => {
    try {
      setStatus('processing');
      const res = await fetch(`${window.location.origin}/api/qr/${id}/status`);
      if (!res.ok) throw new Error("Status check failed");

      const data = await res.json();
      const files = data.files || [];

      if (files.length === 0) {
        alert(t('qrSession.noFilesFound', 'İndirilecek dosya bulunamadı.'));
        setStatus('connected');
        return;
      }

      for (let i = 0; i < files.length; i++) {
        triggerDownload(`${window.location.origin}/api/qr/${id}/download/${i}`, files[i].originalname || `dosya_${i}`);
        await new Promise(resolve => setTimeout(resolve, 300));
      }

      setStatus('done');
    } catch (err: any) {
      console.error("Download failed:", err);
      alert("Dosya indirilemedi: " + err.message);
      setStatus('connected');
    }
  };

  useEffect(() => {
    // Bağlantı kontrolü + indirme modunda SSE ile "dosya hazır" bekleme
    let eventSource: EventSource | null = null;
    let cancelled = false;

    const checkConnection = async () => {
      try {
        await fetch(`${window.location.origin}/api/qr/${id}/status`);
        if (cancelled) return;
        setStatus('connected');

        if (type === 'download') {
          // SSE: PC dosyayı hazırladığı an haber gelir → indirme başlar
          eventSource = new EventSource(`${window.location.origin}/api/qr/${id}/events`);
          eventSource.onmessage = (ev) => {
            try {
              const msg = JSON.parse(ev.data);
              if (msg.type === 'ready') {
                eventSource?.close(); // tek seferlik bildirim — bağlantı kapanır
                setIsReadyToDownload(true);
                void handleDownloadFallback();
              }
            } catch (e) { /* yoksay */ }
          };
          eventSource.onerror = () => {
            // SSE koptuysa tek seferlik status yedek sorgusu (polling YOK)
            eventSource?.close();
            if (!cancelled) void (async () => {
              try {
                const r = await fetch(`${window.location.origin}/api/qr/${id}/status`);
                const d = await r.json();
                if (d.status === 'uploaded' && d.files?.length > 0) {
                  setIsReadyToDownload(true);
                  void handleDownloadFallback();
                }
              } catch (e) { /* yoksay */ }
            })();
          };
        }
      } catch (err) {
        if (!cancelled) setStatus('connected');
      }
    };
    checkConnection();

    return () => {
      cancelled = true;
      eventSource?.close();
    };
  }, [id, type]);

  useEffect(() => {
    if (status !== 'done') return;
    // İndirme başladıktan 5 sn sonra oturumu sil (anchor/redirect tamamlansın)
    const deleteTimer = setTimeout(() => {
      fetch(`${window.location.origin}/api/qr/${id}`, { method: 'DELETE' }).catch(() => {});
    }, 5000);
    const interval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          // SPA anasayfaya dönüş — tam reload yok
          window.history.pushState({}, '', '/');
          window.dispatchEvent(new PopStateEvent('popstate'));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { clearInterval(interval); clearTimeout(deleteTimer); };
  }, [status, id]);

  // ── YENİ YÜKLEME AKIŞI: presigned PUT → doğrudan depo → /complete ───
  // Dosya ASLA sunucuya uğramaz. Sunucu yalnızca izin verir (URL imzalar).
  const performPresignedUpload = async (selectedFiles: File[]) => {
    const filesArray = Array.from(selectedFiles);
    setSelectedFilesInfo(filesArray.map(f => ({
      name: f.name,
      size: f.size,
      progress: 0,
      status: 'waiting'
    })));

    try {
      for (let idx = 0; idx < filesArray.length; idx++) {
        const file = filesArray[idx];
        setSelectedFilesInfo(prev => prev.map((f, i) => i === idx ? { ...f, status: 'sending', progress: 5 } : f));

        // 1) Sunucudan yükleme izni al (presigned URL — mikro saniyelik HMAC)
        const presignRes = await fetch(`/api/qr/${id}/presign`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: file.name,
            type: file.type || 'application/pdf',
            size: file.size
          })
        });
        if (!presignRes.ok) {
          const err = await presignRes.json().catch(() => ({}));
          throw new Error(err.error || 'İzin alınamadı');
        }
        const { uploadUrl, key } = await presignRes.json();

        // 2) Dosyayı DOĞRUDAN depoya yolla (sunucuya bayt uğramaz — R2'de)
        const putRes = await fetch(uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': file.type || 'application/octet-stream' },
          body: file
        });
        if (!putRes.ok) throw new Error(`Yükleme başarısız (${putRes.status})`);

        setSelectedFilesInfo(prev => prev.map((f, i) => i === idx ? { ...f, progress: 80 } : f));

        // 3) "Bitti" bildirimi → sunucu doğrular ve PC'ye SSE ile haber verir
        const completeRes = await fetch(`/api/qr/${id}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key, name: file.name, type: file.type || 'application/pdf' })
        });
        if (!completeRes.ok) {
          const err = await completeRes.json().catch(() => ({}));
          throw new Error(err.error || 'Tamamlanamadı');
        }

        setSelectedFilesInfo(prev => prev.map((f, i) => i === idx ? { ...f, status: 'success', progress: 100 } : f));
        setProgress(Math.round(((idx + 1) / filesArray.length) * 100));
      }

      setProgress(100);
      setStatus('done');
    } catch (err: any) {
      console.error("QR Upload Error:", err);
      setSelectedFilesInfo(prev => prev.map(f => ({ ...f, status: 'failed' as const, progress: 0 })));
      alert(`${t('qrSession.uploadFailed', 'Yükleme başarısız oldu')}: ${err.message}`);
      setStatus('connected');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    
    const incomingFiles = Array.from(e.target.files) as File[];
    
    setQueuedFiles(prev => {
      const combined = [...prev, ...incomingFiles];
      if (combined.length > 20) {
        alert(t('qrSession.maxFileLimit', 'En fazla 20 dosya seçebilirsiniz.'));
        return combined.slice(0, 20);
      }
      return combined;
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeFileFromQueue = (indexToDelete: number) => {
    setQueuedFiles(prev => prev.filter((_, idx) => idx !== indexToDelete));
  };

  const triggerUpload = async () => {
    if (queuedFiles.length === 0) return;
    
    setStatus('processing');
    setProgress(0);

    // YENİ MODEL: presigned PUT → doğrudan depo → complete (sunucuya bayt uğramaz)
    await performPresignedUpload(queuedFiles);
  };

  const handleDownload = async () => {
    // İndirme akışı otomatik olarak WebRTC veya Fallback üzerinden başlatılır.
    // Kullanıcı bu butona basarsa, manuel olarak fallback mekanizmasını tetikliyoruz.
    await handleDownloadFallback();
  };

  return (
    <div className="min-h-[100dvh] bg-slate-50 sm:bg-slate-50/30 flex flex-col items-center justify-start sm:justify-center pt-8 pb-16 px-4 sm:p-6 md:p-8 font-sans relative overflow-hidden">
      {/* Background blobs — 1 GB RAM telefonlarda GPU fill-rate kilitlememek için sadece sm+ ekranlarda */}
      <div className="hidden sm:block absolute top-[-25%] left-[-25%] w-[150%] h-[50%] bg-gradient-to-br from-blue-600/10 to-indigo-600/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="hidden sm:block absolute bottom-[-25%] right-[-25%] w-[150%] h-[50%] bg-gradient-to-tr from-indigo-600/10 to-blue-600/5 blur-[120px] rounded-full pointer-events-none" />

      <SEO 
        title={t(type === 'upload' ? 'pages.qrUpload.title' : 'pages.qrDownload.title')}
        description={t(type === 'upload' ? 'pages.qrUpload.description' : 'pages.qrDownload.description')}
        keywords={t(type === 'upload' ? 'pages.qrUpload.keywords' : 'pages.qrDownload.keywords')}
        canonical={window.location.href}
      />
      
      <motion.div 
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className="w-full max-w-md bg-white sm:backdrop-blur-3xl sm:bg-white/90 border border-slate-100 rounded-[2.5rem] sm:rounded-[3.5rem] p-5 sm:p-8 md:p-10 shadow-lg sm:shadow-[0_30px_120px_-16px_rgba(37,99,235,0.12)] text-center relative overflow-hidden"
      >
        <div className="relative z-10">
          <div className="flex justify-center mb-5 sm:mb-6">
            <div className="w-16 h-16 sm:w-18 sm:h-18 bg-gradient-to-b from-blue-600 to-indigo-600 rounded-[1.8rem] sm:rounded-[2.2rem] flex items-center justify-center text-white shadow-2xl shadow-blue-500/30 ring-4 ring-blue-50">
              {type === 'upload' ? <Smartphone size={28} className="sm:w-[32px] sm:h-[32px]" strokeWidth={1.5} /> : <Download size={28} className="sm:w-[32px] sm:h-[32px]" strokeWidth={1.5} />}
            </div>
          </div>
          
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mb-1 tracking-tight">pdfore.com</h2>
          <p className="text-[11px] sm:text-sm font-black text-blue-600 uppercase tracking-[0.2em] mb-6 sm:mb-8 opacity-75">
            {type === 'upload' ? t('qrSession.uploadTitle', 'Mobil Yükleme') : t('qrSession.downloadTitle', 'Güvenli İndirme')}
          </p>

          <div className="min-h-[3rem] mb-6 sm:mb-8 flex items-center justify-center">
            {status === 'connecting' && (
              <div className="flex flex-col items-center gap-3">
                <Loader2 size={24} className="animate-spin text-blue-500" />
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest text-slate-400">
                  {t('qrSession.connecting', 'Bağlantı Kuruluyor...')}
                </span>
              </div>
            )}
            {status === 'connected' && !isReadyToDownload && type === 'download' && (
              <div className="flex flex-col items-center gap-3">
                <Loader2 size={24} className="animate-spin text-blue-500" />
                <p className="text-blue-500 font-extrabold uppercase tracking-widest text-[10px] sm:text-xs">
                  {t('qrSession.waiting', 'Dosya Hazırlanıyor...')}
                </p>
              </div>
            )}
            {status === 'connected' && (type === 'upload' || isReadyToDownload) && (
              <div className="px-4 py-2 bg-emerald-50 text-emerald-600 rounded-full border border-emerald-100/80 flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest">
                  {t('qrSession.connectedBadge', '● Canlı Bağlantı Hazır')}
                </span>
              </div>
            )}
            {status === 'processing' && (
              <div className="px-4 py-2 bg-indigo-50 text-indigo-600 rounded-full border border-indigo-100/80 flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                </span>
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest animate-pulse">
                  {type === 'upload' ? t('qrSession.transferring', 'Aktarılıyor...') : t('qrSession.downloading', 'İndiriliyor...')}
                </span>
              </div>
            )}
            {status === 'done' && (
              <div className="px-4 py-2 bg-blue-50 text-blue-700 rounded-full border border-blue-100 flex items-center gap-2">
                <CheckCircle2 size={16} /> 
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest">Tamamlandı!</span>
              </div>
            )}
          </div>

          {/* Active Uploading Files List */}
          {selectedFilesInfo.length > 0 && status === 'processing' && (
            <div className="w-full mb-6 text-left max-h-[220px] overflow-y-auto bg-slate-50/50 rounded-2xl p-4 border border-slate-100 scrollbar-thin">
              <p className="text-[10px] font-black tracking-wider text-slate-400 uppercase mb-3">DOSYA SIRASI</p>
              <div className="flex flex-col gap-2.5">
                {selectedFilesInfo.map((file, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {getFileIcon(file.name)}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-xs font-bold text-slate-700 truncate">{file.name}</p>
                        <p className="text-xs sm:text-[10px] text-slate-400 font-medium">{formatByteSize(file.size)}</p>
                      </div>
                    </div>
                    <div className="flex flex-shrink-0 items-center justify-end w-[70px]">
                      {file.status === 'success' && (
                        <div className="flex items-center gap-1 text-emerald-600 font-bold text-xs sm:text-[10px] uppercase tracking-wider">
                          <CheckCircle2 size={14} /> OK
                        </div>
                      )}
                      {file.status === 'sending' && (
                        <div className="flex items-center gap-1.5 text-blue-600 font-black text-sm sm:text-xs">
                          <Loader2 size={12} className="animate-spin text-blue-500 animate-duration-1000" />
                          {file.progress}%
                        </div>
                      )}
                      {file.status === 'waiting' && (
                        <div className="flex items-center gap-1 text-slate-400 font-medium text-xs sm:text-[10px] uppercase tracking-wider">
                          <Clock size={12} /> Sırada
                        </div>
                      )}
                      {file.status === 'failed' && (
                        <div className="flex items-center gap-1 text-rose-500 font-bold text-xs sm:text-[10px] uppercase tracking-wider">
                          <FileWarning size={14} /> Hata
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Progress bar */}
          {status === 'processing' && (
            <div className="w-full mb-6">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-2 px-1">
                <span>{type === 'upload' ? 'Sunucuya Aktarılıyor' : 'İndiriliyor'}</span>
                <span className="text-blue-600 font-extrabold">{progress}%</span>
              </div>
              <div className="w-full bg-slate-50 h-3 rounded-full overflow-hidden p-0.5 border border-slate-100">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.3 }}
                  className="h-full bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full"
                ></motion.div>
              </div>
            </div>
          )}

          {status === 'connected' && type === 'upload' && (
            <div className="w-full">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                multiple 
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.webp" 
              />
              
              {queuedFiles.length === 0 ? (
                <motion.button 
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full bg-gradient-to-b from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold py-8 sm:py-9 px-6 sm:px-8 rounded-[1.8rem] sm:rounded-[2rem] shadow-xl shadow-blue-500/20 mb-6 flex flex-col items-center justify-center gap-4 transition-all relative overflow-hidden group border border-blue-600/10"
                >
                  <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <div className="w-16 h-16 bg-white/10 rounded-[1.4rem] flex items-center justify-center text-white ring-4 ring-white/5 transition-transform group-hover:scale-110">
                    <UploadCloud size={34} strokeWidth={2}/>
                  </div>
                  <span className="text-xl tracking-tight font-black">{t('qrSession.selectMobileFile', 'Dosya Seç')}</span>
                  <span className="text-xs text-blue-100 font-normal leading-none max-w-[240px]">PDF, Görüntü veya Belge seçin (En fazla 20 dosya)</span>
                </motion.button>
              ) : (
                <div className="w-full mb-6 text-left">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <p className="text-xs sm:text-[10px] font-black tracking-wider text-slate-400 uppercase">
                      {t('qrSession.selectedFiles', 'Seçilen Dosyalar')} ({queuedFiles.length}/20)
                    </p>
                  </div>
                  
                  <div className="max-h-[260px] overflow-y-auto bg-slate-50/50 rounded-2xl p-3 sm:p-4 border border-slate-100 scrollbar-thin flex flex-col gap-2.5 mb-6">
                    {queuedFiles.map((file, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-100 shadow-sm">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {getFileIcon(file.name)}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm sm:text-xs font-bold text-slate-700 truncate">{file.name}</p>
                            <p className="text-xs sm:text-[10px] text-slate-400 font-medium">{formatByteSize(file.size)}</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => removeFileFromQueue(idx)}
                          className="text-slate-400 hover:text-rose-500 w-10 h-10 flex items-center justify-center bg-slate-50 hover:bg-rose-50 rounded-xl transition-colors flex-shrink-0"
                          title="Sil"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button 
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full sm:flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold py-4 px-6 rounded-2xl transition-colors border border-slate-200 text-sm active:scale-95 flex items-center justify-center h-12"
                    >
                      {t('qrSession.addMore', 'Daha Fazla Ekle')}
                    </button>
                    <button 
                      onClick={triggerUpload}
                      className="w-full sm:flex-[2] bg-gradient-to-b from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold py-4 px-6 rounded-2xl transition-all shadow-md active:scale-95 text-sm flex items-center justify-center gap-2 h-12"
                    >
                      <UploadCloud size={18} />
                      {t('qrSession.sendButton', 'Dosyaları Gönder')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {status === 'connected' && type === 'download' && (
            <motion.button 
              whileHover={isReadyToDownload ? { y: -4 } : {}}
              whileTap={isReadyToDownload ? { scale: 0.98 } : {}}
              onClick={handleDownload}
              disabled={!isReadyToDownload}
              className={`w-full font-black py-7 sm:py-8 px-6 sm:px-8 rounded-[1.8rem] sm:rounded-[2rem] shadow-xl mb-6 flex flex-col items-center justify-center gap-3 transition-all text-xl relative group border
                ${isReadyToDownload 
                  ? 'bg-gradient-to-b from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-blue-500/20 border-blue-600/10' 
                  : 'bg-slate-100 text-slate-300 cursor-not-allowed shadow-none border-transparent'}`}
            >
              <div className={`w-14 h-14 rounded-[1.4rem] flex items-center justify-center ring-4 
                ${isReadyToDownload ? 'bg-white/10 text-white ring-white/5 transition-transform group-hover:scale-110' : 'bg-slate-200 text-slate-300 ring-slate-100'}`}>
                <Download size={30} strokeWidth={2}/>
              </div>
              <span className="text-lg tracking-tight font-black">
                {isReadyToDownload ? t('qrSession.secureDownload', 'İndir') : t('qrSession.waiting', 'Hazırlanıyor...')}
              </span>
            </motion.button>
          )}

          {status === 'done' && (
            <div className="flex flex-col items-center">
              <motion.div 
                initial={{ scale: 0, rotate: -180 }} 
                animate={{ scale: 1, rotate: 0 }} 
                transition={{ type: "spring", stiffness: 200, damping: 15 }}
                className="flex justify-center mb-6 text-emerald-500"
              >
                <div className="p-5 sm:p-6 bg-emerald-50 rounded-full ring-8 ring-emerald-50">
                  <CheckCircle2 size={56} className="sm:w-[64px] sm:h-[64px]" strokeWidth={2.5} />
                </div>
              </motion.div>
              
              <h3 className="text-lg sm:text-xl font-black text-slate-800 mb-2 text-center leading-snug">
                {type === 'upload' 
                  ? t('qrSession.filesSentSummary', { count: selectedFilesInfo.length, defaultValue: `${selectedFilesInfo.length} dosya başarıyla aktarıldı!` })
                  : t('qrSession.successDownload', 'Dosyalar başarıyla indirildi!')}
              </h3>
              
              <div className="bg-blue-50 text-blue-600 text-xs font-semibold py-2 px-4 rounded-full mb-6">
                {t('qrSession.redirecting', { seconds: countdown, defaultValue: `Yönlendiriliyorsunuz: ${countdown} saniye...` })}
              </div>
              
              <p className="text-xs text-slate-400 font-medium mb-8 leading-relaxed max-w-[280px]">
                {type === 'upload' 
                  ? t('qrSession.closeWindowTip', 'Bu pencereyi kapatıp bilgisayarınızdan devam edebilirsiniz.')
                  : t('qrSession.closeWindowTip', 'İşlem tamamlandı, bu pencereyi güvenle kapatabilirsiniz.')}
              </p>

              <div className="flex flex-col gap-2.5 w-full">
                <motion.button
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => { window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); }}
                  className="w-full bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2.5 transition-all border border-slate-200/60 shadow-sm"
                >
                  {t('qrSession.goHome', 'Anasayfaya Git')}
                </motion.button>

                {type === 'upload' && (
                  <motion.button
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={resetUploadState}
                    className="w-full bg-slate-50 hover:bg-slate-100 text-slate-600 font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-2.5 transition-all border border-slate-200/60 shadow-sm opacity-50 hover:opacity-100"
                  >
                    <RefreshCcw size={16} />
                    {t('qrSession.sendMoreFiles', 'Daha Fazla Dosya Gönder')}
                  </motion.button>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4 mt-8 pt-6 border-t border-slate-100">
            <div className="flex items-center justify-center gap-2.5 text-[10px] sm:text-xs font-black uppercase tracking-[0.15em] text-slate-400 bg-slate-50/60 border border-slate-100 py-3 rounded-2xl shadow-sm">
              <ShieldCheck size={14} className="text-emerald-500" /> 
              <span>{t('qrSession.encryptedConn', 'Uçtan Uca Şifreli • Otomatik Silme')}</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
