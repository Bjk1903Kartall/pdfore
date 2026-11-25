// ─── İLERLEME SİSTEMİ (izole yüzde motoru) ───────────────────────────────
// Sorun (ölçülen): progress state'i ToolView içindeydi → her 33ms'de bir
// setProgress → 3000 satırlık dev ToolView bileşeni saniyede 30 KEZ yeniden
// render ediliyordu → işleniyor ekranı aşırı donuyor, geçişler takılıyordu.
//
// Sistem: yüzde durumu SADECE bu bileşende yaşar. Üst bileşen:
//   • hedefi ref ile bildirir (getTarget) → render tetiklenmez
//   • bitişi onDone ile duyar → tek render, saniyede 30 değil
// Üst bileşen (ToolView) işlem boyunca HİÇ render edilmez.
//
// Davranış (easing, 30 FPS, %100 → 500ms sonra bitiş) eski kodla BİREBİR aynı.
import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';

export type IslemProgressHandle = { reset: () => void };

type Props = {
  /** processing adımında true → zamanlayıcı çalışır */
  active: boolean;
  /** üst bileşenin hedefini okur (ref okuması, render tetiklemez) */
  getTarget: () => number;
  /** %100'e ulaşıldıktan 500ms sonra bir kez çağrılır */
  onDone: () => void;
  /** alt etiket (ör. "Hızlandırıldı") — üst bileşenden gelir */
  acceleratedLabel: string;
};

const IslemProgress = forwardRef<IslemProgressHandle, Props>(function IslemProgress(
  { active, getTarget, onDone, acceleratedLabel },
  ref
) {
  const [pct, setPct] = useState(0);
  const doneRef = useRef(false);
  const getTargetRef = useRef(getTarget);
  getTargetRef.current = getTarget;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useImperativeHandle(ref, () => ({
    reset: () => {
      doneRef.current = false;
      setPct(0);
    },
  }), []);

  // Aktif değilse sıfırla (eski kodun else dalı ile aynı)
  useEffect(() => {
    if (!active) {
      doneRef.current = false;
      setPct(0);
    }
  }, [active]);

  // 30 FPS zamanlayıcı — SADECE bu bileşeni çizer, üst bileşeni ilgilendirmez
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      setPct((prev) => {
        if (prev >= 100) return prev;
        const target = getTargetRef.current();
        if (prev < target) {
          const diff = target - prev;
          // %10 oranında artırarak pürüzsüz hızlanma (eski kod ile aynı)
          const inc = Math.max(1, Math.min(diff, Math.ceil(diff * 0.1)));
          return prev + inc;
        }
        return prev;
      });
    }, 33);
    return () => clearInterval(id);
  }, [active]);

  // %100 → 500ms sonra bitir (eski useEffect ile aynı davranış)
  useEffect(() => {
    if (active && pct >= 100 && !doneRef.current) {
      doneRef.current = true;
      const tm = setTimeout(() => onDoneRef.current(), 500);
      return () => clearTimeout(tm);
    }
  }, [active, pct]);

  return (
    <div className="relative w-36 h-36 sm:w-40 sm:h-40 mx-auto transform-gpu">
      <svg className="w-full h-full -rotate-90 transform-gpu" viewBox="0 0 160 160">
        {/* Background track circle */}
        <circle
          cx="80"
          cy="80"
          r="72"
          stroke="#f1f5f9"
          strokeWidth="10"
          fill="transparent"
        />
        {/* Progress circle */}
        <circle
          cx="80"
          cy="80"
          r="72"
          stroke="#2563eb"
          strokeWidth="10"
          fill="transparent"
          strokeDasharray={452}
          strokeDashoffset={452 - (452 * pct) / 100}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 60ms linear' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
        <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tighter tabular-nums">{pct}%</span>
        <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest mt-0.5">{acceleratedLabel}</span>
      </div>
    </div>
  );
});

export default IslemProgress;
