// ─── PDF BÖL — PREMIUM ARAYÜZ ──────────────────────────────────────────────
// iLovePDF'den yalnızca ÖZELLİK ve metin akışı alındı; görsel tasarım alınmadı.
// Yeni tasarım: pdfore premium — #F6F5F2 / #17181B / #85878E / #0B6E5F.
// Kırmızı CTA (#de3029) değişmez. Hesaplar splitLogic.ts'tedir; burası arayüz.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  buildPlan,
  setSplitPlan,
  SMART_TEMPLATES,
  MAX_RANGES,
  type RangeMode,
  type SplitTab,
} from './splitLogic';

const CSS = `
.sp-root{--sp-p:#fff;--sp-bg:#F6F5F2;--sp-line:#E7E4DE;--sp-ink:#17181B;--sp-mute:#85878E;--sp-a:#0B6E5F;--sp-a-soft:rgba(11,110,95,.08);box-sizing:border-box}
.sp-root *,.sp-root *::before,.sp-root *::after{box-sizing:border-box}
.sp-root button,.sp-root input,.sp-root select,.sp-root textarea{font:inherit;color:inherit}
.sp-root svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;flex:none}
.sp-panel{width:100%;display:flex;flex-direction:column;gap:16px}
.sp-seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:4px;border-radius:14px;background:var(--sp-bg);border:1px solid var(--sp-line)}
.sp-seg button{all:unset;cursor:pointer;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:7px;border-radius:10px;font-size:13px;font-weight:600;color:var(--sp-mute);transition:background .18s,color .18s,box-shadow .18s}
.sp-seg button:hover:not([disabled]){color:var(--sp-ink)}
.sp-seg button[disabled]{opacity:.4;cursor:default}
.sp-tabs button{flex-direction:column;height:56px;gap:5px;font-size:12px}
.sp-tabs button[aria-selected=true]{background:var(--sp-p);color:var(--sp-ink);box-shadow:0 6px 16px -8px rgba(23,24,27,.35);border:1.5px solid var(--sp-line)}
.sp-tabs button[aria-selected=true] svg{color:var(--sp-ink)}
.sp-mode button{height:38px}
.sp-mode button[aria-pressed=true]{background:var(--sp-p);color:var(--sp-a);box-shadow:0 0 0 1.5px var(--sp-a)}
.sp-mode button[aria-pressed=true] svg{color:var(--sp-a)}
.sp-blk{display:flex;flex-direction:column;gap:14px}
.sp-lab{margin:0;font-size:10px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:var(--sp-mute)}
.sp-card{background:var(--sp-p);border:1px solid var(--sp-line);border-radius:16px;padding:16px;box-shadow:0 1px 2px rgba(23,24,27,.04),0 12px 28px -22px rgba(23,24,27,.35)}
.sp-ch{display:flex;align-items:center;gap:8px;margin-bottom:14px}
.sp-ch b{font-size:14px;font-weight:700;color:var(--sp-ink)}
.sp-chip{margin-left:auto;font-size:12px;font-weight:700;color:var(--sp-a);background:var(--sp-a-soft);padding:4px 10px;border-radius:999px}
.sp-x{all:unset;cursor:pointer;box-sizing:border-box;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:var(--sp-mute);transition:.15s}
.sp-x:hover{background:var(--sp-bg);color:var(--sp-ink)}
.sp-x svg{width:14px;height:14px}
.sp-io{display:grid;grid-template-columns:1fr 20px 1fr;gap:10px;align-items:end}
.sp-io>svg{width:16px;height:16px;color:var(--sp-mute);margin-bottom:17px}
.sp-f{display:flex;flex-direction:column;gap:6px;min-width:0}
.sp-flab{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--sp-mute)}
.sp-frow{display:flex;align-items:center;gap:6px;background:var(--sp-p);border:1px solid var(--sp-line);border-radius:12px;height:50px;padding:0 7px 0 14px;transition:border-color .15s,box-shadow .15s}
.sp-frow:focus-within{border-color:var(--sp-a);box-shadow:0 0 0 3px var(--sp-a-soft)}
.sp-frow input{all:unset;box-sizing:border-box;flex:1;min-width:0;font-size:16px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--sp-ink);line-height:1.3}
.sp-frow input::placeholder{color:#B9B6AF}
.sp-st{display:grid;gap:3px}
.sp-st button{all:unset;cursor:pointer;box-sizing:border-box;width:24px;height:19px;display:grid;place-items:center;color:var(--sp-mute);border-radius:6px;background:var(--sp-bg);transition:.12s}
.sp-st button:hover{color:var(--sp-ink);background:var(--sp-line)}
.sp-st svg{width:11px;height:11px;stroke-width:2.2}
.sp-add{all:unset;cursor:pointer;box-sizing:border-box;width:100%;height:46px;border-radius:12px;border:1.5px dashed #C9C6BF;background:var(--sp-p);display:flex;align-items:center;justify-content:center;gap:8px;font-size:14px;font-weight:700;color:var(--sp-a);transition:.15s}
.sp-add:hover{border-color:var(--sp-a);background:var(--sp-a-soft)}
.sp-add svg{width:16px;height:16px;stroke-width:2}
.sp-note{display:flex;gap:10px;align-items:flex-start;background:var(--sp-a-soft);border-radius:12px;padding:12px 14px;font-size:13px;line-height:1.55;color:var(--sp-ink);font-weight:500}
.sp-note svg{width:16px;height:16px;color:var(--sp-a);margin-top:2px}
.sp-chk{display:flex;align-items:flex-start;gap:10px;padding-top:14px;border-top:1px solid var(--sp-line);font-size:13.5px;font-weight:500;cursor:pointer;color:var(--sp-ink);line-height:1.4}
.sp-chk input{position:absolute;opacity:0;width:0;height:0}
.sp-bx{width:18px;height:18px;border-radius:6px;border:1.5px solid #C7C7CC;display:grid;place-items:center;flex:none;transition:.15s;background:var(--sp-p);margin-top:1px}
.sp-bx svg{width:11px;height:11px;stroke:#fff;stroke-width:3;stroke-dasharray:20;stroke-dashoffset:20;transition:.2s}
.sp-chk input:checked+.sp-bx{background:var(--sp-a);border-color:var(--sp-a)}
.sp-chk input:checked+.sp-bx svg{stroke-dashoffset:0}
.sp-chk small{display:block;color:var(--sp-mute);font-size:12px;font-weight:400;margin-top:2px}
.sp-opt{display:flex;align-items:center;gap:12px;padding:14px;border-radius:14px;background:var(--sp-p);border:1px solid var(--sp-line);cursor:pointer;transition:.15s;box-shadow:0 1px 2px rgba(23,24,27,.04)}
.sp-opt>svg{color:var(--sp-mute)}
.sp-opt b{display:block;font-size:14px;font-weight:600;color:var(--sp-ink)}
.sp-opt small{display:block;font-size:12.5px;font-weight:400;color:var(--sp-mute);margin-top:2px}
.sp-opt[aria-checked=true]{border-color:var(--sp-ink);box-shadow:0 0 0 1px var(--sp-ink)}
.sp-opt[aria-checked=true]>svg{color:var(--sp-a)}
.sp-rd{margin-left:auto;width:18px;height:18px;border-radius:50%;border:1.5px solid #C7C7CC;display:grid;place-items:center;flex:none;transition:.15s}
.sp-opt[aria-checked=true] .sp-rd{border-color:var(--sp-a)}
.sp-opt[aria-checked=true] .sp-rd::after{content:"";width:8px;height:8px;border-radius:50%;background:var(--sp-a)}
.sp-chips{display:flex;flex-wrap:wrap;gap:6px;min-height:28px;align-items:center;margin-top:12px}
.sp-pc{padding:5px 10px;border-radius:8px;background:var(--sp-p);border:1px solid var(--sp-line);font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--sp-ink)}
.sp-mt{font-size:13px;color:var(--sp-mute)}
.sp-num{font-size:30px;font-weight:700;letter-spacing:-.03em;color:var(--sp-ink);line-height:1.1}
.sp-num small{font-size:14px;font-weight:500;color:var(--sp-mute);margin-left:7px;letter-spacing:0}
.sp-sub{margin:6px 0 0;font-size:13px;color:var(--sp-mute);line-height:1.5}
.sp-bar{display:flex;gap:3px;height:6px;margin-top:14px}
.sp-bar i{border-radius:3px;background:#D9D7D1;min-width:3px}
.sp-bar i:last-child{background:var(--sp-a)}
.sp-meta{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.sp-meta>div{background:var(--sp-p);border:1px solid var(--sp-line);border-radius:14px;padding:12px 14px;box-shadow:0 1px 2px rgba(23,24,27,.04)}
.sp-meta span{display:block;font-size:10px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--sp-mute);margin-bottom:5px}
.sp-meta b{font-size:17px;font-weight:700;color:var(--sp-ink);font-variant-numeric:tabular-nums}
.sp-szr{display:grid;grid-template-columns:1fr 116px;gap:10px;align-items:end}
.sp-szr .sp-seg{height:50px;padding:3px}
.sp-szr .sp-seg button{height:42px;border-radius:9px}
.sp-fgroup{display:flex;flex-direction:column;gap:6px}
.sp-sel{position:relative}
.sp-sel select{appearance:none;-webkit-appearance:none;width:100%;height:50px;border:1px solid var(--sp-line);border-radius:12px;background:var(--sp-p);padding:0 42px 0 14px;font-size:14px;font-weight:600;color:var(--sp-ink);cursor:pointer;transition:.15s}
.sp-sel select:focus{outline:none;border-color:var(--sp-a);box-shadow:0 0 0 3px var(--sp-a-soft)}
.sp-sel::after{content:"";position:absolute;right:16px;top:50%;width:8px;height:8px;border-right:2px solid var(--sp-mute);border-bottom:2px solid var(--sp-mute);transform:translateY(-70%) rotate(45deg);pointer-events:none}
.sp-ta{width:100%;min-height:88px;border:1px solid var(--sp-line);border-radius:12px;background:var(--sp-p);padding:12px 14px;font-size:14px;line-height:1.55;color:var(--sp-ink);resize:vertical;transition:.15s}
.sp-ta:focus{outline:none;border-color:var(--sp-a);box-shadow:0 0 0 3px var(--sp-a-soft)}
.sp-ta::placeholder{color:#B9B6AF}
.sp-desc{margin:0;font-size:13px;line-height:1.6;color:var(--sp-mute)}
.sp-sum{display:flex;align-items:center;gap:10px;background:var(--sp-ink);color:#fff;border-radius:14px;padding:13px 16px;font-size:13px;font-weight:500}
.sp-sum svg{width:16px;height:16px;color:#3FBFAE}
.sp-seg button:focus-visible,.sp-add:focus-visible,.sp-x:focus-visible,.sp-opt:focus-visible,.sp-st button:focus-visible,.sp-chk input:focus-visible+.sp-bx,.sp-sel select:focus-visible,.sp-ta:focus-visible,.sp-frow input:focus-visible{outline:2px solid var(--sp-a);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.sp-root *{transition:none!important}}
`;

interface SplitPanelProps {
  total: number;
  totalBytes: number;
}

const UP = <svg viewBox="0 0 24 24"><path d="m6 15 6-6 6 6" /></svg>;
const DN = <svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>;
const TICK = <svg viewBox="0 0 24 24"><path d="m5 12 5 5 9-10" /></svg>;
const INFO = <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 11.5v5" /><path d="M12 8h.01" /></svg>;
const ARROW = <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
const LAYERS = <svg viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5 9-5" /><path d="m3 13 9 5 9-5" /></svg>;

const CATEGORIES = ['cat-general', 'cat-finance', 'cat-invoices', 'cat-scanned', 'cat-contracts', 'cat-reports'];

const clampN = (v: number, T: number) => Math.min(T, Math.max(1, v || 1));
const toNum = (s: string | number, fb: number) => {
  const v = parseInt(String(s).replace(/[^\d]/g, ''), 10);
  return Number.isFinite(v) ? v : fb;
};

/** Ardışık sayfaları "3-7" biçiminde gruplar (chip önizlemesi) */
function groupPages(pages: number[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < pages.length) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    out.push(j > i ? `${pages[i]}\u2013${pages[j]}` : String(pages[i]));
    i = j + 1;
  }
  return out;
}

export const SplitPanel: React.FC<SplitPanelProps> = ({ total, totalBytes }) => {
  const { t } = useTranslation();
  const T = Math.max(0, Math.floor(total));
  const TOT = totalBytes / (1024 * 1024);

  // ── Durum ──
  const [tab, setTab] = useState(0);
  const [mode, setMode] = useState<RangeMode>('custom');
  const [R, setR] = useState<string[][]>([['1', '']]);
  const [every, setEvery] = useState('50');
  const [cat, setCat] = useState(CATEGORIES[0]);
  const [smartId, setSmartId] = useState(SMART_TEMPLATES[0].id);
  const [prompt, setPrompt] = useState('');
  const [pm, setPm] = useState(1); // 0 = tümü, 1 = seçili
  const [sel, setSel] = useState('1, 5, 10-20');
  const [mg, setMg] = useState(false);
  const [sz, setSz] = useState('10');
  const [un, setUn] = useState(0); // 0 = MB, 1 = KB
  const [mc, setMc] = useState(false);

  // total ilk kez geldiğinde boş "to" alanını sayfa sonuyla doldur
  useEffect(() => {
    if (T > 0) {
      setR((rs) => rs.map(([f, x]) => [f, x === '' ? String(T) : x]));
    }
  }, [T]);

  const Tsafe = T > 0 ? T : 1;

  // ── Plan (her değişiklikte splitLogic hesaplar → worker'a gider) ──
  const plan = useMemo(() => {
    if (T <= 0) return { groups: [] as number[][], fileCount: 0, selectionPages: [] as number[] };
    return buildPlan({
      tab: (['range', 'pages', 'size'] as SplitTab[])[tab],
      mode,
      ranges: R.map(([f, x]) => ({ from: toNum(f, 1), to: x === '' ? T : toNum(x, T) })),
      every: toNum(every, 1),
      smartTemplateId: smartId,
      extractMode: pm as 0 | 1,
      selection: sel,
      merge: mg,
      sizeLimit: toNum(sz, 1),
      sizeUnit: un === 1 ? 'KB' : 'MB',
      compress: mc,
      total: T,
      totalBytes,
    });
  }, [tab, mode, R, every, smartId, pm, sel, mg, sz, un, mc, T, totalBytes]);

  useEffect(() => {
    setSplitPlan(plan.groups);
  }, [plan.groups]);

  // ── Stepper: basılı tutunca hızlanan ──
  const hold = useRef<{ tm: number | null; iv: number | null; n: number }>({ tm: null, iv: null, n: 0 });
  const stopHold = () => {
    const h = hold.current;
    if (h.tm) { clearTimeout(h.tm); h.tm = null; }
    if (h.iv) { clearInterval(h.iv); h.iv = null; }
    h.n = 0;
  };
  useEffect(() => stopHold, []);

  const stepRange = (i: number, k: 0 | 1, d: number) => {
    setR((rs) => rs.map((row, idx) => {
      if (idx !== i) return row;
      const cur = k === 0 ? toNum(row[0], 1) : (row[1] === '' ? Tsafe : toNum(row[1], Tsafe));
      const v = clampN(cur + d, Tsafe);
      const next = [...row];
      next[k] = String(v);
      const f = clampN(toNum(next[0], 1), Tsafe);
      let x = next[1] === '' ? Tsafe : clampN(toNum(next[1], Tsafe), Tsafe);
      if (f > x) [next[0], next[1]] = [String(x), String(f)];
      else { next[0] = String(f); next[1] = String(x); }
      return next;
    }));
  };
  const stepEvery = (d: number) => setEvery(String(clampN(toNum(every, 1) + d, 9999)));
  const stepSz = (d: number) => setSz(String(Math.max(1, toNum(sz, 1) + d)));

  const startHold = (fn: (d: number) => void, d: number) => {
    stopHold();
    fn(d);
    const h = hold.current;
    h.tm = window.setTimeout(() => {
      h.iv = window.setInterval(() => {
        h.n++;
        const a = h.n > 40 ? 25 : h.n > 20 ? 10 : h.n > 8 ? 3 : 1;
        fn(a * d);
      }, 55);
    }, 380);
  };
  useEffect(() => {
    const up = () => stopHold();
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('pointerleave', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('pointerleave', up);
    };
  }, []);

  const normRange = (i: number) => {
    setR((rs) => rs.map((row, idx) => {
      if (idx !== i) return row;
      const f0 = row[0] === '' ? 1 : clampN(toNum(row[0], 1), Tsafe);
      const x0 = row[1] === '' ? Tsafe : clampN(toNum(row[1], Tsafe), Tsafe);
      return f0 > x0 ? [String(x0), String(f0)] : [String(f0), String(x0)];
    }));
  };

  // ── Alan (etiket üstte + stepper) ──
  const fld = (label: string, value: string, onInput: (v: string) => void, onCommit: () => void, onStep: (d: number) => void, key: string) => (
    <div className="sp-f">
      <label className="sp-flab" htmlFor={`sp-${key}`}>{label}</label>
      <div className="sp-frow">
        <input
          id={`sp-${key}`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={label}
          value={value}
          onChange={(e) => onInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
          onBlur={onCommit}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        />
        <div className="sp-st">
          <button type="button" aria-label={`${label} +`} onPointerDown={(e) => { e.preventDefault(); startHold(onStep, 1); }}>{UP}</button>
          <button type="button" aria-label={`${label} −`} onPointerDown={(e) => { e.preventDefault(); startHold(onStep, -1); }}>{DN}</button>
        </div>
      </div>
    </div>
  );

  // ── Range sekmesi ──
  const rangeView = () => (
    <div className="sp-blk">
      <p className="sp-lab">{t('splitPanel.rangeLabel')}</p>
      <div className="sp-seg sp-mode">
        <button type="button" aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>
          <svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>{t('splitPanel.modeCustom')}
        </button>
        <button type="button" aria-pressed={mode === 'fixed'} onClick={() => setMode('fixed')}>
          <svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg>{t('splitPanel.modeFixed')}
        </button>
        <button type="button" aria-pressed={mode === 'smart'} onClick={() => setMode('smart')}>
          <svg viewBox="0 0 24 24"><path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z" /></svg>{t('splitPanel.modeSmart')}
        </button>
      </div>

      {mode === 'custom' && (
        <>
          {R.map((row, i) => {
            const f = row[0] === '' ? 1 : toNum(row[0], 1);
            const x = row[1] === '' ? Tsafe : toNum(row[1], Tsafe);
            const size = Math.max(0, Math.abs(x - f) + 1);
            return (
              <div className="sp-card" key={i}>
                <div className="sp-ch">
                  <b>{t('splitPanel.rangeTitle', { n: i + 1 })}</b>
                  <span className="sp-chip">{t('splitPanel.pageCount', { n: size })}</span>
                  {R.length > 1 && (
                    <button
                      type="button"
                      className="sp-x"
                      aria-label={t('splitPanel.removeRange', { n: i + 1 })}
                      onClick={() => setR((rs) => (rs.length > 1 ? rs.filter((_, k) => k !== i) : rs))}
                    >
                      <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
                    </button>
                  )}
                </div>
                <div className="sp-io">
                  {fld(t('splitPanel.from'), row[0], (v) => setR((rs) => rs.map((r, k) => (k === i ? [v, r[1]] : r))), () => normRange(i), (d) => stepRange(i, 0, d), `from-${i}`)}
                  {ARROW}
                  {fld(t('splitPanel.to'), row[1], (v) => setR((rs) => rs.map((r, k) => (k === i ? [r[0], v] : r))), () => normRange(i), (d) => stepRange(i, 1, d), `to-${i}`)}
                </div>
              </div>
            );
          })}
          {R.length < MAX_RANGES && (
            <button
              type="button"
              className="sp-add"
              onClick={() => setR((rs) => {
                if (rs.length >= MAX_RANGES) return rs;
                const lastTo = rs.length ? (rs[rs.length - 1][1] === '' ? Tsafe : toNum(rs[rs.length - 1][1], Tsafe)) : 0;
                const from = Math.min(lastTo + 1, Tsafe);
                return [...rs, [String(from), String(Tsafe)]];
              })}
            >
              <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
              {t('splitPanel.addRange')}
            </button>
          )}
        </>
      )}

      {mode === 'fixed' && (
        <div className="sp-card">
          <div className="sp-ch">
            <b>{t('splitPanel.fixedTitle')}</b>
            <span className="sp-chip">{t('splitPanel.fileCount', { n: plan.fileCount })}</span>
          </div>
          {fld(t('splitPanel.perFile'), every, setEvery, () => setEvery(String(clampN(toNum(every, 1), 9999))), stepEvery, 'every')}
          <div className="sp-note" style={{ marginTop: 14 }}>
            {INFO}
            <span>{t('splitPanel.fixedNote', { n: toNum(every, 1), m: plan.fileCount })}</span>
          </div>
        </div>
      )}

      {mode === 'smart' && (
        <div className="sp-card">
          <div className="sp-ch">
            <b>{t('splitPanel.smartTitle')}</b>
            <span className="sp-chip">{t('splitPanel.fileCount', { n: plan.fileCount })}</span>
          </div>
          <p className="sp-desc">{t('splitPanel.smartDesc')}</p>
          <div className="sp-fgroup" style={{ marginTop: 14 }}>
            <label className="sp-flab" htmlFor="sp-cat">{t('splitPanel.smartCategory')}</label>
            <div className="sp-sel">
              <select id="sp-cat" value={cat} onChange={(e) => setCat(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{t(`splitPanel.${c}`)}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="sp-fgroup" style={{ marginTop: 12 }}>
            <label className="sp-flab" htmlFor="sp-preset">{t('splitPanel.smartPreset')}</label>
            <div className="sp-sel">
              <select id="sp-preset" value={smartId} onChange={(e) => setSmartId(e.target.value)}>
                {SMART_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>{t(`splitPanel.${tpl.id}`)}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="sp-fgroup" style={{ marginTop: 12 }}>
            <label className="sp-flab" htmlFor="sp-prompt">{t('splitPanel.smartPrompt')}</label>
            <textarea
              id="sp-prompt"
              className="sp-ta"
              placeholder={t('splitPanel.smartPromptPlaceholder')}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value.slice(0, 300))}
            />
          </div>
        </div>
      )}

      <label className="sp-chk">
        <input type="checkbox" checked={mg} onChange={(e) => setMg(e.target.checked)} />
        <span className="sp-bx">{TICK}</span>
        <span>{t('splitPanel.mergeRanges')}</span>
      </label>
    </div>
  );

  // ── Pages sekmesi ──
  const pagesView = () => (
    <div className="sp-blk">
      <p className="sp-lab">{t('splitPanel.extractLabel')}</p>

      <div
        className="sp-opt"
        role="radio"
        tabIndex={0}
        aria-checked={pm === 0}
        onClick={() => setPm(0)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPm(0); } }}
      >
        <svg viewBox="0 0 24 24"><rect x="8" y="3" width="12" height="15" rx="2" /><path d="M4 7v12a2 2 0 0 0 2 2h9" /></svg>
        <div>
          <b>{t('splitPanel.extractAll')}</b>
          <small>{t('splitPanel.extractAllDesc')}</small>
        </div>
        <span className="sp-rd" />
      </div>

      <div
        className="sp-opt"
        role="radio"
        tabIndex={0}
        aria-checked={pm === 1}
        onClick={() => setPm(1)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPm(1); } }}
      >
        <svg viewBox="0 0 24 24">
          <rect x="4" y="4" width="7" height="7" rx="1.5" />
          <rect x="13" y="4" width="7" height="7" rx="1.5" />
          <rect x="4" y="13" width="7" height="7" rx="1.5" />
          <path d="m14 17 2.5 2.5L21 14" />
        </svg>
        <div>
          <b>{t('splitPanel.selectPages')}</b>
          <small>{t('splitPanel.selectPagesDesc')}</small>
        </div>
        <span className="sp-rd" />
      </div>

      {pm === 0 ? (
        <div className="sp-card">
          <div className="sp-num">
            {T > 0 ? T : 0}
            <small>{t('splitPanel.filesUnit')}</small>
          </div>
          <p className="sp-sub">{t('splitPanel.onePdfPerPage')}</p>
        </div>
      ) : (
        <div className="sp-card">
          <div className="sp-ch">
            <b>{t('splitPanel.pagesToExtract')}</b>
            <span className="sp-chip">{t('splitPanel.pageCount', { n: plan.selectionPages.length })}</span>
          </div>
          <div className="sp-f">
            <label className="sp-flab" htmlFor="sp-sel">{t('splitPanel.selectionLabel')}</label>
            <div className="sp-frow">
              <input
                id="sp-sel"
                type="text"
                autoComplete="off"
                aria-label={t('splitPanel.selectionLabel')}
                placeholder={t('splitPanel.selectionPlaceholder')}
                value={sel}
                onChange={(e) => setSel(e.target.value.replace(/[^\d,\-\s]/g, '').slice(0, 120))}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              />
            </div>
          </div>
          <div className="sp-chips">
            {plan.selectionPages.length > 0 ? (
              groupPages(plan.selectionPages).map((c) => <span className="sp-pc" key={c}>{c}</span>)
            ) : (
              <span className="sp-mt">{t('splitPanel.noPages')}</span>
            )}
          </div>
        </div>
      )}

      {pm === 1 && (
        <label className="sp-chk">
          <input type="checkbox" checked={mg} onChange={(e) => setMg(e.target.checked)} />
          <span className="sp-bx">{TICK}</span>
          <span>{t('splitPanel.mergeExtracted')}</span>
        </label>
      )}

      {pm === 1 && !mg && plan.fileCount > 0 && (
        <div className="sp-note">
          {INFO}
          <span>{t('splitPanel.pagesNote', { n: plan.fileCount })}</span>
        </div>
      )}
    </div>
  );

  // ── Size sekmesi ──
  const sizeView = () => {
    const n = plan.fileCount;
    const k = Math.min(Math.max(n, 1), 24);
    // iLovePDF gibi gerçek boyutu anlamlı birimde göster (KB / MB / GB)
    const fmtBytes = (b: number) => {
      if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
      if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
      return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    };
    const mb = un === 1 ? toNum(sz, 1) / 1024 : toNum(sz, 1);
    const segs = Array.from({ length: n > 0 ? k : 0 }, (_, i) => {
      const w = n <= 24 && i === k - 1 ? (TOT - mb * (n - 1)) / Math.max(mb, 0.001) : 1;
      return Math.max(0.1, Math.min(1, w));
    });
    return (
      <div className="sp-blk">
        <p className="sp-lab">{t('splitPanel.sizeLabel')}</p>

        <div className="sp-meta">
          <div>
            <span>{t('splitPanel.sizeOriginalLabel')}</span>
            <b>{fmtBytes(totalBytes)}</b>
          </div>
          <div>
            <span>{t('splitPanel.sizePagesLabel')}</span>
            <b>{T}</b>
          </div>
        </div>

        <div className="sp-szr">
          {fld(t('splitPanel.sizeLimit'), sz, setSz, () => setSz(String(Math.max(1, toNum(sz, 1) || 1))), stepSz, 'sz')}
          <div className="sp-seg sp-mode">
            <button type="button" aria-pressed={un === 0} onClick={() => setUn(0)}>MB</button>
            <button type="button" aria-pressed={un === 1} onClick={() => setUn(1)}>KB</button>
          </div>
        </div>

        <div className="sp-note">
          {INFO}
          <span>{t('splitPanel.sizeNote', { n: Math.max(1, toNum(sz, 1)), unit: un === 1 ? 'KB' : 'MB' })}</span>
        </div>

        <div className="sp-card">
          <div className="sp-num">
            {n > 999 ? '999+' : n}
            <small>{t('splitPanel.filesUnit')}</small>
          </div>
          <p className="sp-sub">
            {t('splitPanel.totalSize', {
              size: fmtBytes(totalBytes),
              limit: Math.max(1, toNum(sz, 1)),
              unit: un === 1 ? 'KB' : 'MB',
            })}
          </p>
          {segs.length > 0 && (
            <div className="sp-bar" aria-hidden="true">
              {segs.map((w, i) => <i key={i} style={{ flex: w }} />)}
            </div>
          )}
        </div>

        <label className="sp-chk">
          <input type="checkbox" checked={mc} onChange={(e) => setMc(e.target.checked)} />
          <span className="sp-bx">{TICK}</span>
          <span>
            {t('splitPanel.allowCompression')}
            <small>{t('splitPanel.compressDesc')}</small>
          </span>
        </label>
      </div>
    );
  };

  const tabs: { id: SplitTab; label: string; icon: React.ReactNode }[] = [
    { id: 'range', label: t('splitPanel.tabRange'), icon: <svg viewBox="0 0 24 24"><rect x="3" y="7" width="6" height="10" rx="1.5" /><rect x="15" y="7" width="6" height="10" rx="1.5" /><path d="M11 12h2" /></svg> },
    { id: 'pages', label: t('splitPanel.tabPages'), icon: <svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg> },
    { id: 'size', label: t('splitPanel.tabSize'), icon: <svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="2.5" /><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6" /><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" /></svg> },
  ];
  const tabIndex = tabs.findIndex((x) => x.id === (['range', 'pages', 'size'] as SplitTab[])[tab]);

  return (
    <div className="sp-root" data-testid="split-panel">
      <style>{CSS}</style>
      <div className="sp-panel">
        <div
          className="sp-seg sp-tabs"
          role="tablist"
          aria-label={t('splitPanel.ariaTabs')}
        >
          {tabs.map((tb, i) => (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={tabIndex === i}
              onClick={() => setTab(i)}
            >
              {tb.icon}
              {tb.label}
            </button>
          ))}
        </div>

        <div>
          {tab === 0 && rangeView()}
          {tab === 1 && pagesView()}
          {tab === 2 && sizeView()}
        </div>

        <div className="sp-sum" aria-live="polite">
          {LAYERS}
          <span>
            {plan.fileCount > 0
              ? t('splitPanel.summary', { pages: T, files: plan.fileCount })
              : t('splitPanel.summaryEmpty')}
          </span>
        </div>
      </div>
    </div>
  );
};

export default SplitPanel;

// ToolView tek satır import ile hem paneli hem planı alsın diye yeniden dışa aktarım
export { peekSplitPlan, clearSplitPlan } from './splitLogic';
