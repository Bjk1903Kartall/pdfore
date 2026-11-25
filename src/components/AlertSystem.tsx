import { useEffect, useRef, type Key } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAlertStore, type AlertItem, type AlertVariant } from '../lib/errorSystem';

/**
 * ─── PDFORE ALERT SYSTEM ──────────────────────────────────────────────────
 * Merkezî hata/bildirim görseli. errorSystem.ts store'unu dinler.
 *
 * Yerleşim (responsive):
 *   ≤648px  (telefon) : ekranın ALTINDAN yukarı kayar, tam genişlik (thumb erişimi)
 *   ≥649px  (tablet)  : sağ üstte dikey yığın, ~380px
 *   ≥1025px (PC)      : sağ üstte dikey yığın, ~420px, en fazla 3 (store yönetir)
 *
 * Her bildirim: renkli ikon dairesi + başlık + mesaj + ilerleme çubuğu + ✕.
 * Fare bildirimin üstüne gelince süre duraklar (okuma süresi kazanır).
 */

const VARIANT_STYLE: Record<
  AlertVariant,
  { ring: string; iconBg: string; bar: string; Icon: typeof AlertCircle; titleKey: string }
> = {
  error: {
    ring: 'border-[#FECACA]',
    iconBg: 'bg-[#dc2626] shadow-[#dc2626]/30',
    bar: 'bg-[#dc2626]',
    Icon: AlertCircle,
    titleKey: 'alerts.titleError',
  },
  warning: {
    ring: 'border-[#FDE68A]',
    iconBg: 'bg-[#d97706] shadow-[#d97706]/30',
    bar: 'bg-[#d97706]',
    Icon: AlertTriangle,
    titleKey: 'alerts.titleWarning',
  },
  info: {
    ring: 'border-[#BFDBFE]',
    iconBg: 'bg-[#2563eb] shadow-[#2563eb]/30',
    bar: 'bg-[#2563eb]',
    Icon: Info,
    titleKey: 'alerts.titleInfo',
  },
  success: {
    ring: 'border-[#BBF7D0]',
    iconBg: 'bg-[#16a34a] shadow-[#16a34a]/30',
    bar: 'bg-[#16a34a]',
    Icon: CheckCircle2,
    titleKey: 'alerts.titleSuccess',
  },
};

const BG: Record<AlertVariant, string> = {
  error: 'bg-[#FFF5F5]',
  warning: 'bg-[#FFFBEB]',
  info: 'bg-[#F5F9FF]',
  success: 'bg-[#F0FDF4]',
};

function AlertCard({ item, onDismiss }: { item: AlertItem; onDismiss: () => void; key?: Key }) {
  const { t } = useTranslation();
  const style = VARIANT_STYLE[item.variant];
  const Icon = style.Icon;
  const titleKey = item.titleKey || style.titleKey;

  // Fare üstündeyken otomatik kapanmayı duraklat (kalan süreyi koru)
  const remainingRef = useRef(item.duration);
  const startedAtRef = useRef(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedRef = useRef(false);

  useEffect(() => {
    if (item.duration <= 0) return; // kalıcı bildirim
    const start = () => {
      startedAtRef.current = Date.now();
      timerRef.current = setTimeout(onDismiss, Math.max(0, remainingRef.current));
    };
    start();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // item.id değişince (yeni bildirim) süre baştan başlar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, item.duration]);

  const pause = () => {
    if (item.duration <= 0 || pausedRef.current) return;
    pausedRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
    remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
  };
  const resume = () => {
    if (item.duration <= 0 || !pausedRef.current) return;
    pausedRef.current = false;
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(onDismiss, Math.max(0, remainingRef.current));
  };

  const message = item.raw
    ? item.raw
    : t(item.key, {
        ...item.params,
        defaultValue: (item.params?.message as string) || item.key,
      });
  const title = t(titleKey, { defaultValue: t('alerts.titleError') });

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.96, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 450, damping: 30 }}
      onMouseEnter={pause}
      onMouseLeave={resume}
      role="alert"
      className={`pointer-events-auto relative overflow-hidden rounded-2xl border ${style.ring} ${BG[item.variant]} shadow-[0_12px_32px_-4px_rgba(15,23,42,0.16),0_4px_12px_rgba(0,0,0,0.06)] backdrop-blur-md`}
    >
      <div className="flex items-start gap-3 p-3.5 sm:p-4">
        <div
          className={`w-9 h-9 min-w-[36px] rounded-full ${style.iconBg} flex items-center justify-center text-white shadow-sm mt-0.5 flex-shrink-0`}
        >
          <Icon className="w-5 h-5 stroke-[2.4]" />
        </div>
        <div className="flex-1 min-w-0 pr-1">
          <h4 className="text-[12px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            {title}
          </h4>
          <p className="text-sm font-semibold text-[#1e293b] leading-snug mt-0.5 break-words">{message}</p>
        </div>
        <button
          onClick={onDismiss}
          className="text-slate-400 hover:text-slate-700 hover:bg-black/5 p-1.5 rounded-xl transition-all flex-shrink-0 -mr-1 -mt-1 active:scale-90"
          aria-label="Kapat"
        >
          <X className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      {/* İlerleme çubuğu: sürenin dolmasını gösterir */}
      {item.duration > 0 && (
        <motion.div
          key={`${item.id}-bar`}
          className={`h-[3px] w-full origin-left ${style.bar}`}
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: item.duration / 1000, ease: 'linear' }}
          // Fare üstündeyken çubuk da donar (süre ile senkron)
          style={{ animationPlayState: 'running' }}
        />
      )}
    </motion.div>
  );
}

export function AlertSystem() {
  const alerts = useAlertStore((s) => s.alerts);
  const dismiss = useAlertStore((s) => s.dismiss);

  return (
    <div
      className="fixed z-[99999] pointer-events-none flex flex-col gap-2.5
                 inset-x-0 bottom-0 p-3
                 sm:inset-x-auto sm:right-4 sm:top-4 sm:bottom-auto sm:w-[380px] sm:p-0
                 lg:w-[420px]"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {alerts.map((a) => (
          <AlertCard key={a.id} item={a} onDismiss={() => dismiss(a.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

export default AlertSystem;
