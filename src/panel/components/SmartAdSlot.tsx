// ═══════════════════════════════════════════════════════════════════════════
// SmartAdSlot - Google AdSense Uyumlu Otonom Fındık Reklam Yuvası
// ═══════════════════════════════════════════════════════════════════════════
// - Zero CLS: Önceden rezerve edilen boyutlar sayesinde sayfa asla zıplamaz.
// - Anti-Misclick Kalkanı: Butonlara minimum 45px mesafe bırakır.
// - Viewability Observer: Reklamın ekranda kalma süresini ve tıkını ölçer.
// - Epsilon-Greedy: Sadece o dil ve sayfa için yapay zekanın onayladığı yuvayı açar.
// ═══════════════════════════════════════════════════════════════════════════

import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAeroAdEngine, AdSlotConfig } from '../lib/AeroAdEngine';

interface SmartAdSlotProps {
  slotKey: string;
  className?: string;
  marginSafety?: boolean; // Butonların yakınıysa ekstra 45px güvenlik boşluğu
}

export const SmartAdSlot: React.FC<SmartAdSlotProps> = ({
  slotKey,
  className = '',
  marginSafety = true,
}) => {
  const { i18n } = useTranslation();
  const currentLang = i18n.language || 'en';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';

  const engine = getAeroAdEngine();
  const [engineState, setEngineState] = useState(engine.getState());
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const visibleStartTimeRef = useRef<number | null>(null);

  useEffect(() => {
    const unsub = engine.subscribe(() => {
      setEngineState({ ...engine.getState() });
    });
    return unsub;
  }, [engine]);

  const slot: AdSlotConfig | undefined = engineState.slots[slotKey];
  const shouldRender = slot && slot.enabled && engine.shouldDisplaySlot(currentLang, pathname, slotKey);

  // ─── Görünürlük Takibi (IntersectionObserver) ───────────────────────────
  useEffect(() => {
    if (!shouldRender || !containerRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          setIsVisible(true);
          visibleStartTimeRef.current = Date.now();
        } else {
          if (visibleStartTimeRef.current) {
            const durationSec = (Date.now() - visibleStartTimeRef.current) / 1000;
            if (durationSec >= 1.0) {
              engine.recordImpression(currentLang, pathname, slotKey, true, durationSec);
            }
            visibleStartTimeRef.current = null;
          }
        }
      },
      { threshold: [0.5] }
    );

    observer.observe(containerRef.current);

    return () => {
      if (visibleStartTimeRef.current) {
        const durationSec = (Date.now() - visibleStartTimeRef.current) / 1000;
        if (durationSec >= 1.0) {
          engine.recordImpression(currentLang, pathname, slotKey, true, durationSec);
        }
      }
      observer.disconnect();
    };
  }, [shouldRender, currentLang, pathname, slotKey, engine]);

  const isTestMode = engineState.testMode;
  const publisherId = (engineState.publisherId || '').trim();
  const adsenseSlotId = (slot?.adsenseSlotId || '').trim();

  // ─── Gerçek Google AdSense Script Enjeksiyonu ────────────────────────────
  // NOT: Hook'lar early-return'den ÖNCE — React hook sırası her render'da sabit olmalı
  useEffect(() => {
    if (!shouldRender || isTestMode || !publisherId || !adsenseSlotId) return;

    const SCRIPT_ID = 'google-adsense-script';
    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisherId}`;
      script.async = true;
      script.crossOrigin = 'anonymous';
      document.head.appendChild(script);
    }

    // Google AdSense Push Çağrısı (Güvenli try-catch)
    try {
      if (typeof window !== 'undefined') {
        const win = window as any;
        win.adsbygoogle = win.adsbygoogle || [];
        win.adsbygoogle.push({});
      }
    } catch {
      // AdSense henüz hazır değilse sessizce geç
    }
  }, [shouldRender, isTestMode, publisherId, adsenseSlotId]);

  if (!shouldRender || !slot) {
    return null;
  }

  // Test modu açık değilse ve kullanıcı ID girmemişse kesinlikle hiçbir şey basma
  if (!isTestMode && (!publisherId || !adsenseSlotId)) {
    return null;
  }

  const handleClick = () => {
    engine.recordClick(currentLang, pathname, slotKey);
  };

  const isBanner = slot.format === 'banner_horizontal';

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      style={{
        marginTop: marginSafety ? `${engineState.minSafetyDistancePx}px` : undefined,
        marginBottom: marginSafety ? `${engineState.minSafetyDistancePx}px` : undefined,
      }}
      className={`relative mx-auto flex flex-col items-center justify-center w-full transition-all duration-300 ${className}`}
    >
      {/* İnce Politika Etiketi (Google AdSense Zorunlu Kuralı) */}
      <div className="w-full max-w-full flex items-center justify-between px-2 py-0.5 text-[10px] uppercase tracking-wider text-slate-400 font-medium select-none">
        <span>Reklam / Advertisement</span>
        {engineState.aiActive && (
          <span className="flex items-center gap-1 text-emerald-500 font-semibold lowercase">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
            aero-ai active
          </span>
        )}
      </div>

      {/* Rezerv Edilen Kutu Alanı (Zero Layout Shift - Cihaza Göre Kusursuz Responsive) */}
      <div
        className={`relative flex items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40 w-full overflow-hidden ${
          isBanner
            ? 'max-w-3xl min-h-[60px] sm:min-h-[90px]'
            : 'max-w-[336px] min-h-[250px] sm:min-h-[280px]'
        }`}
      >
        {!isTestMode && publisherId && adsenseSlotId ? (
          // Gerçek Google AdSense İskeleti (Mobil ve PC Tam Uyumlu)
          <ins
            className="adsbygoogle"
            style={{ display: 'block', width: '100%', height: '100%' }}
            data-ad-client={publisherId}
            data-ad-slot={adsenseSlotId}
            data-ad-format={isBanner ? 'auto' : 'rectangle'}
            data-full-width-responsive="true"
          />
        ) : (
          // Simüle Reklam / Test Modu Kutusu (Sadece Panelden Test Modu Açılınca Görünür)
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center select-none">
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                {isBanner ? 'Duyarlı Banner (728x90 / 320x50)' : 'Duyarlı Kutu (336x280 / 300x250)'}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">
                {adsenseSlotId ? `ID: ${adsenseSlotId}` : 'ID Bekleniyor'}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 line-clamp-1">
              {slot.name}
            </p>
            <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-400 font-mono">
              <span>Dil: <strong className="text-slate-700 dark:text-slate-200">{currentLang.toUpperCase()}</strong></span>
              <span>•</span>
              <span>Görünürlük: <strong className="text-emerald-600 dark:text-emerald-400">{isVisible ? 'Görünüyor' : 'Beklemede'}</strong></span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
