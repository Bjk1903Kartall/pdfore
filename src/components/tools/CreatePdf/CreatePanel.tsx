// ─── PDF OLUŞTUR — NİHAİ TASARIM (pdfore-ui stüdyo ekranı) ──────────────────
// Kaynak: C:\Users\grkmz\Desktop\pdfore-ui\index.html (HTML+CSS, orijinal tasarım).
// Tüm selector'lar .cp-ed kökü altında scope'lanmıştır — siteye sızma yok.
// Şablon kartı önizlemeleri templateCards.ts içindedir (betikle birebir çıkarıldı).
// Durum: React state (:target yerine) — layer modal'ları, durum seçili nesne hâli.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TEMPLATE_CARDS_HTML } from './templateCards';
import { CARD_TEXT_MAP } from './cardTextMap';
import { ChevronDown } from 'lucide-react';

const CSS = `
/* ── editör tabanı ── */
.cp-ed{width:1440px;height:900px;position:relative;background:#F6F5F2;color:#17181B;font-family:'Inter',system-ui,sans-serif;font-size:13px;overflow:hidden;animation:cp-ekranIn .26s ease both;caret-color:#0B6E5F}
.cp-ed *,.cp-ed *::before,.cp-ed *::after{box-sizing:border-box}
.cp-ed .fl{z-index:5;position:absolute;background:#fff;border:1px solid #ECEAE5;box-shadow:0 8px 32px rgba(23,24,27,.06)}
.cp-ed .ib{width:40px;height:40px;border:0;background:transparent;border-radius:11px;display:flex;align-items:center;justify-content:center;color:#4A4C52;cursor:pointer;font:inherit}
.cp-ed .ib.on{background:#17181B;color:#fff}
.cp-ed .ib:hover{background:#F1F0EC}.cp-ed .ib.on:hover{background:#17181B}
.cp-ed .btn{height:38px;padding:0 18px;border-radius:19px;font:500 13px 'Inter';border:0;background:transparent;color:#17181B;cursor:pointer;display:flex;align-items:center;gap:8px}
.cp-ed .btn.pri{background:#17181B;color:#fff}
.cp-ed .btn:hover{background:#F1F0EC}.cp-ed .btn.pri:hover{background:#2A2C31}
.cp-ed .mut{color:#85878E}
.cp-ed .sep{width:1px;height:18px;background:#E6E4DF;margin:0 6px}
.cp-ed .lbl{font-size:11px;color:#85878E;margin-bottom:8px}
.cp-ed .fld{height:36px;border-radius:10px;background:#F6F5F2;padding:0 12px;display:flex;align-items:center;justify-content:space-between}
.cp-ed .dr{display:flex;align-items:center;justify-content:space-between;height:44px;border-top:1px solid #F0EEE9;color:#17181B}
.cp-ed .dr:hover{background:#F6F5F2}
.cp-ed .ln{height:5px;border-radius:3px;background:#E3E1DB}

/* ── komut paleti ── */
.cp-ed .c{width:844px;background:#fff;border:1px solid #ECEAE5;border-radius:22px;box-shadow:0 24px 64px rgba(23,24,27,.12);overflow:hidden}
.cp-ed .s{padding:18px 24px;border-bottom:1px solid #F0EEE9;font-size:15px;color:#85878E;display:flex;justify-content:space-between}
.cp-ed .t{display:flex;gap:6px;padding:12px 24px;border-bottom:1px solid #F0EEE9}
.cp-ed .t span{padding:6px 12px;border-radius:14px;color:#5A5C63;cursor:pointer}
.cp-ed .t .on{background:#17181B;color:#fff}
.cp-ed .pgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding:20px 24px 24px}
.cp-ed .h{font-size:11px;color:#85878E;margin-bottom:8px}
.cp-ed .i{height:27px;display:flex;align-items:center}
.cp-ed a.i{border-radius:6px;padding:0 6px;margin:0 -6px;width:calc(100% + 12px)}
.cp-ed .i:hover,.cp-ed .dr:hover{background:#F6F5F2}
.cp-ed .k{margin-left:auto;color:#A0A2A8;font-size:11px}

/* ── şablon kartları ── */
.cp-ed h1{font-size:40px;letter-spacing:-.04em;margin:0 0 8px;font-weight:600}
.cp-ed .ch{padding:8px 16px;border-radius:18px;background:#fff;border:1px solid #ECEAE5;font-weight:500;cursor:pointer;font:inherit;color:inherit}
.cp-ed .ch.on{background:#17181B;color:#fff;border-color:#17181B}
.cp-ed .sr{margin-left:auto;width:260px;height:38px;border-radius:19px;background:#fff;border:1px solid #ECEAE5;padding:0 16px;display:flex;align-items:center;color:#85878E}
.cp-ed .g{display:flex;flex-direction:column;gap:4px}
.cp-ed .g b{font-weight:600;margin-top:8px}
.cp-ed .g .d{color:#85878E}
.cp-ed .tp{height:300px;border-radius:16px;background:#EDEBE6;border:1px solid #ECEAE5;position:relative;overflow:hidden;display:flex;justify-content:center;transition:border-color .15s,box-shadow .2s,transform .2s;cursor:pointer}
.cp-ed .g:hover .tp{border-color:#0B6E5F;box-shadow:0 12px 32px rgba(23,24,27,.12);transform:translateY(-2px)}
.cp-ed .pgx{width:500px;height:707px;background:#fff;padding:40px 44px;display:flex;flex-direction:column;overflow:hidden;transform:scale(.36);transform-origin:top center;margin-top:22px;box-shadow:0 2px 16px rgba(23,24,27,.12);flex:none}
.cp-ed .tp.bos{background:transparent;border:1.5px dashed #C9C6BE;align-items:center}
.cp-ed .tp.bos span{font-size:44px;font-weight:300;color:#85878E}
/* kategori filtresi (Boş sayfa kartı data-c taşımaz → her zaman görünür) */
.cp-ed .sec-scroll.f-is .g[data-c]:not([data-c="İş"]){display:none}
.cp-ed .sec-scroll.f-kis .g[data-c]:not([data-c="Kişisel"]){display:none}
.cp-ed .sec-scroll.f-fin .g[data-c]:not([data-c="Finans"]){display:none}
.cp-ed .sec-scroll.f-egi .g[data-c]:not([data-c="Eğitim"]){display:none}

/* ── pdf hazır kartı ── */
.cp-ed .m{color:#85878E}
.cp-ed .b{height:32px;padding:0 10px;border-radius:9px;display:flex;align-items:center;background:transparent;border:0;font:inherit;color:inherit;cursor:pointer}
.cp-ed .sp{width:1px;height:18px;background:#E6E4DF;margin:0 4px}
.cp-ed .r{display:flex;justify-content:space-between;height:38px;align-items:center;border-top:1px solid #F0EEE9}

/* ── katmanlar (modal: tek ekran üstünde açılır) ── */
.cp-ed .kat{position:absolute;inset:0;z-index:100;display:flex;align-items:center;justify-content:center}
.cp-ed .kat .perde{position:absolute;inset:0;z-index:0;background:rgba(23,24,27,.45);border:0;cursor:pointer;animation:cp-perdeIn .2s ease both;padding:0}
@keyframes cp-perdeIn{from{opacity:0}}
@keyframes cp-katIn{from{opacity:0;transform:translateY(12px)}}
@keyframes cp-ekranIn{from{opacity:0;transform:translateY(6px)}}
@keyframes cp-nabiz{0%,100%{box-shadow:0 0 0 0 rgba(11,110,95,.35)}70%{box-shadow:0 0 0 9px rgba(11,110,95,0)}}
.cp-ed .kat .sec,.cp-ed .kat-palet .c{position:relative;z-index:1;animation:cp-katIn .24s cubic-bezier(.2,.8,.25,1) both}
.cp-ed .kat-pdf .fl{animation:cp-katIn .24s cubic-bezier(.2,.8,.25,1) both}
.cp-ed .sec{width:1240px;height:806px;background:#F6F5F2;border:1px solid #ECEAE5;border-radius:24px;box-shadow:0 32px 80px rgba(23,24,27,.25);padding:26px 30px 16px;display:flex;flex-direction:column;overflow:hidden}
.cp-ed .sec-hd{display:flex;justify-content:space-between;align-items:flex-start;flex:none}
.cp-ed .sec-hd h1{font-size:34px;letter-spacing:-.04em;margin:0 0 6px;font-weight:600}
.cp-ed .sec-hd p{margin:0;color:#85878E;font-size:15px}
.cp-ed .sec-kapat{width:34px;height:34px;border-radius:50%;background:#fff;border:1px solid #ECEAE5;display:flex;align-items:center;justify-content:center;color:#85878E;flex:none;font-size:14px;cursor:pointer;font:inherit}
.cp-ed .sec-kapat:hover{background:#17181B;color:#fff;border-color:#17181B}
.cp-ed .sec-ch{display:flex;gap:8px;align-items:center;margin:18px 0 14px;flex:none}
.cp-ed .sec-scroll{flex:1;min-height:0;overflow:hidden auto;margin:0 -6px;padding:6px}
.cp-ed .sec-scroll main{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:26px 20px}

/* ── durumlar (modal değil: seçili nesnenin editör hâli) ── */
.cp-ed .kat-durum{position:absolute;inset:0;z-index:60;pointer-events:none}
.cp-ed .kat-durum > *{pointer-events:auto}
.cp-ed .kat-durum .bos-tik{position:absolute;left:440px;top:150px;width:560px;height:650px;cursor:default;background:transparent;border:0;padding:0}
.cp-ed .kat-durum .fl{position:absolute;z-index:1;animation:cp-katIn .18s ease both}
.cp-ed .kat-durum .b{cursor:pointer}
.cp-ed .b.pri{background:#0B6E5F;color:#fff}
.cp-ed .b.pri:hover{background:#095A4E}
.cp-ed .kat-durum .r{display:flex;align-items:center;justify-content:space-between;height:34px}
.cp-ed .sl{width:150px;height:4px;border-radius:2px;background:#E6E4DF;position:relative;flex:none}
.cp-ed .sl i{position:absolute;left:0;top:0;height:4px;border-radius:2px;background:#17181B}
.cp-ed .gu{position:absolute;z-index:1;pointer-events:none;outline:1.5px solid #0B6E5F;outline-offset:3px}
.cp-ed .gu-tut{position:absolute;width:8px;height:8px;background:#fff;border:1.5px solid #0B6E5F;border-radius:2px;z-index:1;pointer-events:none}
.cp-ed .sekil-el{position:absolute;z-index:1;border-radius:12px;background:#0B6E5F;outline:1.5px solid #0B6E5F;outline-offset:3px;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:18px;cursor:pointer;text-align:center;font:inherit}
.cp-ed .tablo{position:absolute;z-index:1;border-collapse:collapse;font-size:12.5px;outline:1.5px solid #0B6E5F;outline-offset:3px;pointer-events:none}
.cp-ed .tablo td{border:1px solid #D5D2CA;height:34px;padding:0 10px}
.cp-ed .bos-sayfa{display:block;cursor:pointer;transition:box-shadow .2s;text-align:left;font:inherit;color:inherit;border:0;padding:56px 52px}
.cp-ed .bos-sayfa:hover{box-shadow:0 1px 2px rgba(23,24,27,.06),0 28px 72px rgba(23,24,27,.16)}

/* ── responsive sığdırma: 1440×900 sahne, pencereye göre otomatik ölçek ── */
.cp-fit{position:relative;width:100%;height:calc(100vh - 64px);overflow:hidden;background:#F6F5F2;display:flex;align-items:center;justify-content:center}
.cp-stage{width:1440px;height:900px;flex:none;transform-origin:center center;will-change:transform}

/* ── masaüstü + tablet: tuval kademeli küçülür — JS ölçeği tarafından yönetilir ── */

/* ── etkileşim (etkilesim.css) ── */
.cp-ed a{color:inherit;text-decoration:none;cursor:pointer;transition:background-color .15s,border-color .15s,box-shadow .15s,transform .15s}
.cp-ed a:focus-visible,.cp-ed button:focus-visible{outline:2px solid #0B6E5F;outline-offset:2px}
.cp-ed .btn:active,.cp-ed .b:active,.cp-ed .ib:active,.cp-ed .ch:active,.cp-ed .i:active{transform:translateY(1px)}
.cp-ed .g:active .tp{transform:scale(.985)}
.cp-ed ::selection{background:#0B6E5F;color:#fff}
.cp-ed .canli{animation:cp-nabiz 2s ease-out infinite}
@media (prefers-reduced-motion:reduce){.cp-ed *{transition:none!important;animation-duration:.01s!important}}

/* ── SEO menüsü (akordiyon): sayfanın ALTINDA görünür — ilk ekran (editör) değişmez ── */
.cp-seo{background:#F8FAFB;border-top:1px solid #ECEAE5;padding:56px 24px 72px;font-family:'Inter',system-ui,sans-serif;color:#17181B}
.cp-seo-wrap{max-width:880px;margin:0 auto}
.cp-seo-bas{text-align:center;margin-bottom:36px}
.cp-seo-bas h2{font-size:26px;font-weight:700;letter-spacing:-.02em;margin:0 0 10px;color:#1E293B}
.cp-seo-cizgi{width:80px;height:4px;background:#0B6E5F;border-radius:99px;margin:0 auto}
.cp-seo-kart{background:#fff;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;margin-bottom:16px;box-shadow:0 1px 3px rgba(15,23,42,.05);transition:border-color .2s}
.cp-seo-kart:last-child{margin-bottom:0}
.cp-seo-kart:hover{border-color:#93C5FD}
.cp-seo-hd{display:flex;width:100%;justify-content:space-between;align-items:center;gap:16px;padding:24px 28px;background:none;border:0;cursor:pointer;text-align:left;font:inherit;transition:background .2s}
.cp-seo-hd:hover{background:#F8FAFC}
.cp-seo-hd span{font-size:18px;font-weight:700;color:#1E293B;line-height:1.35}
.cp-seo-chev{flex-shrink:0;color:#94A3B8;transition:transform .3s ease,color .3s ease}
.cp-seo-kart.acik .cp-seo-chev{transform:rotate(180deg);color:#0B6E5F}
.cp-seo-govde{display:grid;grid-template-rows:0fr;transition:grid-template-rows .3s ease-in-out;visibility:hidden}
.cp-seo-kart.acik .cp-seo-govde{grid-template-rows:1fr;visibility:visible}
.cp-seo-govde>div{overflow:hidden}
.cp-seo-ic{padding:22px 28px 26px;border-top:1px solid #F1F5F9}
.cp-seo p{line-height:1.8;color:#475569;margin:0 0 12px;font-size:16px}
.cp-seo p:last-child,.cp-seo ul:last-child{margin-bottom:0}
.cp-seo ul{margin:0 0 12px;padding-left:22px;color:#3A3C42;line-height:1.75;font-size:15px}
.cp-seo li{margin-bottom:8px}
.cp-seo a{color:#0B6E5F;text-decoration:underline;text-underline-offset:2px}
.cp-seo strong{font-weight:600;color:#17181B}
`;

type Layer = 'sablon' | 'palet' | 'pdf' | null;
type Durum = 'resim' | 'sekil' | 'bos' | null;

const KATEGORILER = [
  { key: 'tum', labelKey: 'createPdf.studio.tpl.catAll', sinif: '' },
  { key: 'is', labelKey: 'createPdf.studio.tpl.catBusiness', sinif: 'f-is' },
  { key: 'kis', labelKey: 'createPdf.studio.tpl.catPersonal', sinif: 'f-kis' },
  { key: 'fin', labelKey: 'createPdf.studio.tpl.catFinance', sinif: 'f-fin' },
  { key: 'egi', labelKey: 'createPdf.studio.tpl.catEducation', sinif: 'f-egi' },
] as const;

const PALET_SEKME = [
  { key: 'all', labelKey: 'createPdf.studio.palette.tabAll' },
  { key: 'add', labelKey: 'createPdf.studio.palette.tabAdd' },
  { key: 'image', labelKey: 'createPdf.studio.palette.tabImage' },
  { key: 'page', labelKey: 'createPdf.studio.palette.tabPage' },
  { key: 'form', labelKey: 'createPdf.studio.palette.tabForm' },
  { key: 'export', labelKey: 'createPdf.studio.palette.tabExport' },
] as const;

// HTML metin düğümü yardımcıları (şablon kartı çevirisi için).
const htmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const htmlDec = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

const IcMetin = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 6V4h14v2M12 4v16M9 20h6" /></svg>
);
const IcResim = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m21 16-5-5-9 9" /></svg>
);
const IcSekil = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="9" height="9" rx="1.5" /><circle cx="16" cy="8" r="5" /></svg>
);
const IcTablo = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16" /></svg>
);
const IcCizim = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 20 1-4L17 4l3 3L8 19z" /></svg>
);
const IcSablon = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="18" height="8" rx="1.5" /></svg>
);
const IcArti = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
const IcHiza = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M3 6h18M3 12h12M3 18h16" /></svg>
);

export default function CreatePanel() {
  const { t, i18n } = useTranslation();
  // Açılış: şablon modalı açık (orijinal :target'sız hâlindeki ilk ekran).
  const [layer, setLayer] = useState<Layer>('sablon');
  const [durum, setDurum] = useState<Durum>(null);
  const [filtre, setFiltre] = useState<string>('tum');
  const [paletSekme, setPaletSekme] = useState('all');
  const [seoAcik, setSeoAcik] = useState<number | null>(0);

  // Responsive ölçek: 1440×900 sahneyi kapladığı alana sığdır (taşma yok, boşluk yok).
  const fitRef = useRef<HTMLDivElement>(null);
  const [olcek, setOlcek] = useState(1);
  useEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    const olc = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setOlcek(Math.min(w / 1440, h / 900));
    };
    olc();
    const ro = new ResizeObserver(olc);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Esc → kapat. (⌘K kısayolu tasarım fazında klavye çakışmasın diye kapalı.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setLayer(null); setDurum(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const kapat = () => { setLayer(null); setDurum(null); };
  const durumSec = (d: Durum) => { setLayer(null); setDurum(d); };
  const katmanAc = (l: Exclude<Layer, null>) => { setDurum(null); setLayer(l); };

  // Şablon kartı tıklama: delegation (kartlar dangerouslySetInnerHTML ile geliyor).
  const kartTikla = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    e.preventDefault();
    const href = a.getAttribute('href') || '';
    if (href === '#bos') durumSec('bos');
    else kapat();
  };

  const filtreSinif = KATEGORILER.find((k) => k.key === filtre)?.sinif ?? '';

  // Şablon kartı HTML'ini dile çevir: metin düğümü bazında birebir değiştirme.
  // (data-c="İş" gibi CSS filtre değerleri TÜRKÇE kalır — değiştirilmez.)
  const kartHtml = useMemo(() => {
    const map = new Map<string, string>(CARD_TEXT_MAP);
    return TEMPLATE_CARDS_HTML.replace(/>([^<>]+)</g, (m, txt: string) => {
      const kaynak = htmlDec(txt).trim();
      const anahtar = map.get(kaynak);
      if (!anahtar) return m;
      const bol = txt.match(/^(\s*)([\s\S]*?)(\s*)$/);
      return `>${bol?.[1] ?? ''}${htmlEsc(t(anahtar))}${bol?.[3] ?? ''}<`;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, i18n.language]);

  const metinOn = durum === null || durum === 'bos';
  const resimOn = durum === 'resim';
  const sekilOn = durum === 'sekil';

  // SEO menüsü: dil dosyalarındaki hazır tools.create-pdf.seoArticle.
  // ToolView ile aynı parseSeoSections ile h2/h3 başlıklarından akordiyon bölümleri üretilir.
  const seoBolumler = useMemo(() => {
    const html = (t('tools.create-pdf.seoArticle' as any, { defaultValue: '' }) as string) || '';
    if (!html.trim()) return [];
    return parseSeoSections(html);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, i18n.language]);

  return (
    <>
    <div className="cp-fit" ref={fitRef}>
      <style>{CSS}</style>
      <div className="cp-stage" style={{ transform: `scale(${olcek})` }}>
      <div className="cp-ed">

      {/* ── üst bar ── */}
      <a href="/" style={{ position: 'absolute', left: 28, top: 20, display: 'flex', alignItems: 'center', gap: 10, fontWeight: 600, fontSize: 16, letterSpacing: '-.02em' }}>
        <span style={{ width: 26, height: 26, borderRadius: 8, background: '#17181B', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>P</span>pdfore
      </a>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 26, pointerEvents: 'none', textAlign: 'center', fontWeight: 500 }}>
        {t('createPdf.studio.header.docName')}<span className="mut" style={{ marginLeft: 10, fontWeight: 400 }}>{t('createPdf.studio.header.docMeta')}</span>
      </div>
      <div style={{ position: 'absolute', right: 28, top: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" className="btn" onClick={() => katmanAc('pdf')}>{t('createPdf.studio.header.preview')}</button>
        <button type="button" className="btn pri" onClick={() => katmanAc('pdf')}>{t('createPdf.studio.header.download')}</button>
      </div>

      {/* ── sol ray ── */}
      <div className="fl" style={{ left: 28, top: '50%', marginTop: -170, width: 60, padding: 10, borderRadius: 20, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button type="button" className={`ib${metinOn ? ' on' : ''}`} aria-label={t('createPdf.studio.rail.metin')} onClick={() => durumSec(null)}>{IcMetin}</button>
        <button type="button" className={`ib${resimOn ? ' on' : ''}`} aria-label={t('createPdf.studio.rail.resim')} onClick={() => durumSec('resim')}>{IcResim}</button>
        <button type="button" className={`ib${sekilOn ? ' on' : ''}`} aria-label={t('createPdf.studio.rail.sekil')} onClick={() => durumSec('sekil')}>{IcSekil}</button>
        <button type="button" className="ib" aria-label={t('createPdf.studio.rail.tablo')} onClick={() => durumSec('sekil')}>{IcTablo}</button>
        <button type="button" className="ib" aria-label={t('createPdf.studio.rail.cizim')}>{IcCizim}</button>
        <button type="button" className="ib" aria-label={t('createPdf.studio.rail.sablonlar')} onClick={() => katmanAc('sablon')}>{IcSablon}</button>
        <div style={{ height: 1, background: '#EFEDE8', margin: '4px 6px' }} />
        <button type="button" className="ib" aria-label={t('createPdf.studio.rail.dahaFazla')} onClick={() => katmanAc('palet')}>{IcArti}</button>
      </div>

      {/* ── metin araç çubukları (durum seçilince gizlenir — orijinal :has kuralı) ── */}
      {durum === null && (
        <>
          <div className="fl" style={{ left: '50%', top: 62, marginLeft: -250, width: 500, height: 52, borderRadius: 16, display: 'flex', alignItems: 'center', padding: '0 8px', gap: 6, whiteSpace: 'nowrap' }}>
            <div className="fld" style={{ width: 132 }}>Inter<span className="mut">⌄</span></div>
            <div className="fld" style={{ width: 92, padding: '0 8px' }}><span>−</span><b style={{ fontWeight: 500 }}>34</b><span>+</span></div>
            <span className="sep" />
            <button type="button" className="ib" style={{ width: 34, height: 34, fontWeight: 700 }}>B</button>
            <button type="button" className="ib" style={{ width: 34, height: 34, fontStyle: 'italic' }}>I</button>
            <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#17181B', outline: '2px solid #fff', boxShadow: '0 0 0 1px #DCDAD4', margin: '0 4px' }} />
            <span className="sep" />
            <button type="button" className="ib" style={{ width: 34, height: 34 }} aria-label={t('createPdf.studio.text.align')}>{IcHiza}</button>
            <button type="button" className="ib on" style={{ width: 34, height: 34, marginLeft: 'auto' }} aria-label={t('createPdf.studio.rail.dahaFazla')}>⋯</button>
          </div>
          <div className="fl" style={{ left: '50%', top: 122, marginLeft: -10, width: 260, borderRadius: 16, padding: '12px 14px' }}>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <span className="fld" style={{ flex: 1, justifyContent: 'center', textDecoration: 'underline' }}>U</span>
              <span className="fld" style={{ flex: 1, justifyContent: 'center', textDecoration: 'line-through' }}>S</span>
              <span className="fld" style={{ flex: 1, justifyContent: 'center' }}>Aa</span>
              <span className="fld" style={{ flex: 1, justifyContent: 'center' }}>☰</span>
            </div>
            <div className="dr" style={{ height: 38 }}><span>{t('createPdf.studio.text.lineSpacing')}</span><b style={{ fontWeight: 500 }}>1.1</b></div>
            <div className="dr" style={{ height: 38 }}><span>{t('createPdf.studio.text.letterSpacing')}</span><b style={{ fontWeight: 500 }}>−3</b></div>
            <div className="dr" style={{ height: 38 }}><span>{t('createPdf.studio.text.effect')}</span><span className="mut">{t('createPdf.studio.text.effectValue')}</span></div>
            <div className="dr" style={{ height: 38 }}><span>{t('createPdf.studio.text.link')}</span><span className="mut">›</span></div>
            <div className="dr" style={{ height: 38 }}><span>{t('createPdf.studio.text.positionLock')}</span><span className="mut">›</span></div>
          </div>
        </>
      )}

      {/* ── tuval ── */}
      {durum !== 'bos' && (
        <div style={{ position: 'absolute', left: '50%', top: 164, marginLeft: -250, width: 500, height: 707, transform: 'scale(.88)', transformOrigin: 'top center', background: '#fff', boxShadow: '0 1px 2px rgba(23,24,27,.06),0 24px 64px rgba(23,24,27,.10)', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: 52, top: 56, width: 400, fontSize: 34, fontWeight: 600, letterSpacing: '-.035em', lineHeight: 1.1 }}>{t('createPdf.studio.canvas.title')}</div>
          <div style={{ position: 'absolute', left: 52, top: 112, fontSize: 11, color: '#85878E', lineHeight: 1.6 }}>{t('createPdf.studio.canvas.subtitle')}</div>
          <div style={{ position: 'absolute', left: 52, top: 176, width: 396, height: 180, background: '#EDEBE6 url(/img/create-pdf/foto-peyzaj.svg) center/cover' }} />
          <div style={{ position: 'absolute', left: 52, top: 388, width: 396, display: 'flex', flexDirection: 'column', gap: 11 }}>
            <div className="ln" /><div className="ln" style={{ width: '92%' }} /><div className="ln" /><div className="ln" style={{ width: '64%' }} />
          </div>
          {durum === null && (
            <>
              <div className="secim" style={{ position: 'absolute', left: 46, top: 50, width: 408, height: 52, border: '1.5px solid #0B6E5F' }} />
              <span className="secim" style={{ position: 'absolute', left: 42, top: 46, width: 8, height: 8, background: '#fff', border: '1.5px solid #0B6E5F', borderRadius: 2 }} />
              <span className="secim" style={{ position: 'absolute', left: 450, top: 46, width: 8, height: 8, background: '#fff', border: '1.5px solid #0B6E5F', borderRadius: 2 }} />
              <span className="secim" style={{ position: 'absolute', left: 42, top: 98, width: 8, height: 8, background: '#fff', border: '1.5px solid #0B6E5F', borderRadius: 2 }} />
              <span className="secim" style={{ position: 'absolute', left: 450, top: 98, width: 8, height: 8, background: '#fff', border: '1.5px solid #0B6E5F', borderRadius: 2 }} />
            </>
          )}
        </div>
      )}

      {/* ── sağ belge paneli ── */}
      <div className="fl" style={{ right: 28, top: '50%', marginTop: -250, width: 272, borderRadius: 20, padding: '18px 18px 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}><b style={{ fontWeight: 600 }}>{t('createPdf.studio.doc.title')}</b></div>
        <div className="dr" style={{ border: 0 }}><span>{t('createPdf.studio.doc.paper')}</span><span className="mut">{t('createPdf.studio.doc.paperValue')}</span></div>
        <div className="dr"><span>{t('createPdf.studio.doc.margins')}</span><span className="mut">{t('createPdf.studio.doc.marginsValue')}</span></div>
        <div className="dr"><span>{t('createPdf.studio.doc.background')}</span><span style={{ width: 20, height: 20, borderRadius: '50%', border: '1px solid #DCDAD4' }} /></div>
        <div className="dr"><span>{t('createPdf.studio.doc.pageNumber')}</span><span className="mut">{t('createPdf.studio.doc.pageNumberValue')}</span></div>
        <div className="dr"><span>{t('createPdf.studio.doc.headerFooter')}</span><span className="mut">›</span></div>
        <div className="dr"><span>{t('createPdf.studio.doc.watermark')}</span><span className="mut">›</span></div>
        <div className="dr"><span>{t('createPdf.studio.doc.bookmarks')}</span><span className="mut">›</span></div>
        <div style={{ borderTop: '1px solid #F0EEE9', marginTop: 6, paddingTop: 16, paddingBottom: 12 }}>
          <div className="lbl">{t('createPdf.studio.doc.quality')}</div>
          <div style={{ display: 'flex', background: '#F6F5F2', borderRadius: 11, padding: 3, gap: 3, marginBottom: 10 }}>
            <span style={{ flex: 1, textAlign: 'center', padding: '8px 0', color: '#85878E' }}>{t('createPdf.studio.doc.qualitySmall')}<br /><small>{t('createPdf.studio.doc.qualitySmallDpi')}</small></span>
            <span style={{ flex: 1, textAlign: 'center', padding: '8px 0', color: '#85878E' }}>{t('createPdf.studio.doc.qualityBalanced')}<br /><small>{t('createPdf.studio.doc.qualityBalancedDpi')}</small></span>
            <span style={{ flex: 1, textAlign: 'center', padding: '8px 0', borderRadius: 9, background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.1)', fontWeight: 600 }}>{t('createPdf.studio.doc.qualityPrint')}<br /><small>{t('createPdf.studio.doc.qualityPrintDpi')}</small></span>
          </div>
          <div className="mut" style={{ fontSize: 12 }}>{t('createPdf.studio.doc.summary')}</div>
        </div>
      </div>

      {/* ── alt bar ── */}
      <div className="fl" style={{ left: '50%', bottom: 24, marginLeft: -230, width: 460, height: 48, borderRadius: 24, display: 'flex', alignItems: 'center', padding: '0 8px', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <button type="button" className="ib" style={{ width: 32, height: 32 }} aria-label={t('createPdf.studio.bottom.prevPage')}>‹</button>
          <span style={{ fontWeight: 500 }}>{t('createPdf.studio.bottom.page', { no: 1, total: 2 })}</span>
          <button type="button" className="ib" style={{ width: 32, height: 32 }} aria-label={t('createPdf.studio.bottom.nextPage')}>›</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <button type="button" className="ib" style={{ width: 32, height: 32 }} aria-label={t('createPdf.studio.bottom.zoomOut')}>−</button>
          <span style={{ width: 44, textAlign: 'center' }}>100%</span>
          <button type="button" className="ib" style={{ width: 32, height: 32 }} aria-label={t('createPdf.studio.bottom.zoomIn')}>+</button>
        </div>
        <button type="button" className="mut" onClick={() => katmanAc('palet')} style={{ height: 32, padding: '0 14px', borderRadius: 16, background: '#F6F5F2', display: 'flex', alignItems: 'center', gap: 8, border: 0, font: 'inherit', cursor: 'pointer' }}>
          <span>{t('createPdf.studio.bottom.search')}</span><b style={{ fontWeight: 500, color: '#17181B' }}>⌘K</b>
        </button>
      </div>

      {/* ── KATMAN: şablon seçimi ── */}
      {layer === 'sablon' && (
        <div className="kat">
          <button type="button" className="perde" aria-label={t('createPdf.studio.close')} onClick={kapat} />
          <div className="sec">
            <div className="sec-hd">
              <div><h1>{t('createPdf.studio.tpl.title')}</h1><p>{t('createPdf.studio.tpl.subtitle')}</p></div>
              <button type="button" className="sec-kapat" aria-label={t('createPdf.studio.close')} onClick={kapat}>✕</button>
            </div>
            <div className="sec-ch">
              {KATEGORILER.map((k) => (
                <button key={k.key} type="button" className={`ch${filtre === k.key ? ' on' : ''}`} onClick={() => setFiltre(k.key)}>{t(k.labelKey)}</button>
              ))}
              <div className="sr">{t('createPdf.studio.tpl.search')}</div>
            </div>
            <div className={`sec-scroll${filtreSinif ? ` ${filtreSinif}` : ''}`} onClick={kartTikla} dangerouslySetInnerHTML={{ __html: kartHtml }} />
          </div>
        </div>
      )}

      {/* ── KATMAN: komut paleti (⌘K) ── */}
      {layer === 'palet' && (
        <div className="kat kat-palet">
          <button type="button" className="perde" aria-label={t('createPdf.studio.close')} onClick={kapat} />
          <div className="c">
            <div className="s"><span>{t('createPdf.studio.palette.search')}</span><a onClick={kapat}>esc</a></div>
            <div className="t">
              {PALET_SEKME.map((s) => (
                <span key={s.key} className={paletSekme === s.key ? 'on' : ''} onClick={() => setPaletSekme(s.key)}>{t(s.labelKey)}</span>
              ))}
            </div>
            <div className="pgrid">
              <div>
                <div className="h">{t('createPdf.studio.palette.grpAdd')}</div>
                <a className="i" onClick={kapat}>{t('createPdf.studio.palette.pText')}</a>
                <a className="i" onClick={kapat}>{t('createPdf.studio.palette.pList')}</a>
                <a className="i" onClick={() => durumSec('sekil')}>{t('createPdf.studio.palette.pTable')}</a>
                <a className="i" onClick={() => durumSec('sekil')}>{t('createPdf.studio.palette.pShape')}</a>
                <a className="i" onClick={() => durumSec('sekil')}>{t('createPdf.studio.palette.pChart')}<span className="k">{t('createPdf.studio.palette.pChartHint')}</span></a>
                <div className="i">{t('createPdf.studio.palette.pQr')}</div>
                <div className="i">{t('createPdf.studio.palette.pIcon')}</div>
                <div className="i">{t('createPdf.studio.palette.pDraw')}</div>
                <div className="i">{t('createPdf.studio.palette.pSign')}<span className="k">{t('createPdf.studio.palette.pSignHint')}</span></div>
                <div className="i">{t('createPdf.studio.palette.pStamp')}</div>
                <div className="i">{t('createPdf.studio.palette.pEquation')}</div>
                <div className="i">{t('createPdf.studio.palette.pCover')}</div>
              </div>
              <div>
                <div className="h">{t('createPdf.studio.palette.grpImage')}</div>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pCrop')}</a>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pAdjust')}</a>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pFilters')}</a>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pRemoveBg')}<span className="k">{t('createPdf.studio.palette.pRemoveBgHint')}</span></a>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pHeal')}</a>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pMaskFrame')}</a>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pShadowReflect')}</a>
                <a className="i" onClick={() => durumSec('resim')}>{t('createPdf.studio.palette.pSharpen')}</a>
                <div className="i">{t('createPdf.studio.palette.pSource')}</div>
                <div className="i">{t('createPdf.studio.palette.pCompress')}</div>
                <div className="h" style={{ marginTop: 14 }}>{t('createPdf.studio.palette.grpForm')}</div>
                <div className="i">{t('createPdf.studio.palette.pField')}</div>
                <div className="i">{t('createPdf.studio.palette.pChoice')}</div>
                <div className="i">{t('createPdf.studio.palette.pSignatureField')}</div>
              </div>
              <div>
                <div className="h">{t('createPdf.studio.palette.grpPage')}</div>
                <a className="i" onClick={kapat}>{t('createPdf.studio.palette.pSize')}<span className="k">{t('createPdf.studio.palette.pSizeHint')}</span></a>
                <a className="i" onClick={kapat}>{t('createPdf.studio.palette.pOrientation')}</a>
                <div className="i">{t('createPdf.studio.palette.pGrid')}</div>
                <div className="i">{t('createPdf.studio.palette.pPageBg')}</div>
                <a className="i" onClick={kapat}>{t('createPdf.studio.palette.pPageNumbering')}</a>
                <div className="i">{t('createPdf.studio.palette.pWatermarkBates')}</div>
                <div className="i">{t('createPdf.studio.palette.pBookmarks')}</div>
                <div className="h" style={{ marginTop: 14 }}>{t('createPdf.studio.palette.grpExport')}</div>
                <a className="i" onClick={() => katmanAc('pdf')}>{t('createPdf.studio.palette.pQualitySize')}</a>
                <div className="i">{t('createPdf.studio.palette.pPassword')}</div>
                <div className="i">{t('createPdf.studio.palette.pMetadata')}</div>
                <div className="i">{t('createPdf.studio.palette.pAccess')}</div>
                <a className="i" onClick={() => katmanAc('pdf')}>{t('createPdf.studio.palette.pRange')}</a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── KATMAN: pdf hazır ── */}
      {layer === 'pdf' && (
        <div className="kat kat-pdf">
          <button type="button" className="perde" aria-label={t('createPdf.studio.close')} onClick={kapat} />
          <div className="fl" style={{ left: '50%', top: '50%', margin: '-190px 0 0 -300px', width: 600, height: 380, borderRadius: 24, padding: 32, display: 'flex', gap: 32, boxShadow: '0 32px 80px rgba(23,24,27,.25)' }}>
            <div style={{ width: 150, height: 212, background: '#fff', border: '1px solid #E6E4DF', boxShadow: '0 8px 24px rgba(23,24,27,.10)', padding: 16, flex: 'none' }}>
              <div style={{ height: 8, width: '70%', background: '#17181B', borderRadius: 2 }} />
              <div style={{ height: 50, background: 'url(/img/create-pdf/foto-kapak.svg) center/cover', marginTop: 16 }} />
              <div style={{ height: 4, background: '#E3E1DB', marginTop: 14 }} />
              <div style={{ height: 4, width: '80%', background: '#E3E1DB', marginTop: 6 }} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-.02em' }}>{t('createPdf.studio.pdfReady.title')}</div>
              <div className="m" style={{ margin: '6px 0 16px' }}>{t('createPdf.studio.pdfReady.subtitle')}</div>
              <div className="r"><span className="m">{t('createPdf.studio.pdfReady.rowPages')}</span><span>{t('createPdf.studio.pdfReady.valPages')}</span></div>
              <div className="r"><span className="m">{t('createPdf.studio.pdfReady.rowQuality')}</span><span>{t('createPdf.studio.pdfReady.valQuality')}</span></div>
              <div className="r"><span className="m">{t('createPdf.studio.pdfReady.rowSize')}</span><span>{t('createPdf.studio.pdfReady.valSize')}</span></div>
              <div className="r"><span className="m">{t('createPdf.studio.pdfReady.rowFonts')}</span><span>{t('createPdf.studio.pdfReady.valFonts')}</span></div>
              <div className="r"><span className="m">{t('createPdf.studio.pdfReady.rowText')}</span><span>{t('createPdf.studio.pdfReady.valText')}</span></div>
              <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
                <button type="button" className="btn pri canli" style={{ flex: 1, justifyContent: 'center' }} onClick={kapat}>{t('createPdf.studio.header.download')}</button>
                <button type="button" className="btn" style={{ border: '1px solid #E6E4DF' }} onClick={kapat}>{t('createPdf.studio.pdfReady.edit')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── DURUM: resim seçimi ── */}
      {durum === 'resim' && (
        <div className="kat-durum">
          <button type="button" className="bos-tik" aria-label={t('createPdf.studio.deselect')} onClick={kapat} />
          <div className="gu" style={{ left: 545.76, top: 318.88, width: 348.48, height: 158.4 }} />
          <span className="gu-tut" style={{ left: 538.76, top: 311.88 }} />
          <span className="gu-tut" style={{ left: 893.24, top: 311.88 }} />
          <span className="gu-tut" style={{ left: 538.76, top: 476.28 }} />
          <span className="gu-tut" style={{ left: 893.24, top: 476.28 }} />
          <div className="fl" style={{ left: '50%', top: 70, marginLeft: -330, width: 660, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', padding: '0 8px', gap: 2, whiteSpace: 'nowrap' }}>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.crop')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.removeBg')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.filter')}</button>
            <button type="button" className="b pri" onClick={kapat}>{t('createPdf.studio.img.settings')}</button>
            <span className="sp" />
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.mask')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.frame')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.shadow')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.opacity')}</button>
            <span className="sp" />
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.img.replace')}</button>
            <button type="button" className="b" onClick={kapat}>⋯</button>
          </div>
          <div className="fl" style={{ left: '50%', top: 124, marginLeft: -140, width: 280, borderRadius: 16, padding: '10px 16px' }}>
            <div className="r"><span>{t('createPdf.studio.img.brightness')}</span><span className="sl"><i style={{ width: '55%' }} /></span></div>
            <div className="r"><span>{t('createPdf.studio.img.contrast')}</span><span className="sl"><i style={{ width: '48%' }} /></span></div>
            <div className="r"><span>{t('createPdf.studio.img.saturation')}</span><span className="sl"><i style={{ width: '60%' }} /></span></div>
            <div className="r"><span>{t('createPdf.studio.img.temperature')}</span><span className="sl"><i style={{ width: '50%' }} /></span></div>
            <div className="r"><span>{t('createPdf.studio.img.sharpness')}</span><span className="sl"><i style={{ width: '30%' }} /></span></div>
            <div className="r"><span>{t('createPdf.studio.img.vignette')}</span><span className="sl"><i style={{ width: '10%' }} /></span></div>
            <button type="button" className="r m" onClick={kapat} style={{ marginTop: 4, background: 'transparent', border: 0, borderTop: '1px solid #F0EEE9', font: 'inherit', cursor: 'pointer', width: '100%' }}>
              <span>{t('createPdf.studio.img.reset')}</span><span>{t('createPdf.studio.img.applyAll')}</span>
            </button>
          </div>
        </div>
      )}

      {/* ── DURUM: şekil + tablo ── */}
      {durum === 'sekil' && (
        <div className="kat-durum">
          <button type="button" className="bos-tik" aria-label={t('createPdf.studio.deselect')} onClick={kapat} />
          <div className="fl" style={{ left: '50%', top: 66, marginLeft: -390, width: 780, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', padding: '0 8px', gap: 2, whiteSpace: 'nowrap' }}>
            <button type="button" className="b" onClick={kapat}><i style={{ width: 16, height: 16, borderRadius: 4, background: '#0B6E5F', marginRight: 8, display: 'inline-block' }} />{t('createPdf.studio.shape.fill')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.border')}</button>
            <span className="sp" />
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.line')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.caps')}</button>
            <span className="sp" />
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.corner')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.shadow')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.opacity')}</button>
            <button type="button" className="b" onClick={kapat}>⋯</button>
          </div>
          <div className="fl" style={{ left: '50%', top: 124, marginLeft: -345, width: 690, height: 46, borderRadius: 14, display: 'flex', alignItems: 'center', padding: '0 8px', gap: 2, whiteSpace: 'nowrap' }}>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.addRow')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.addCol')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.merge')}</button>
            <span className="sp" />
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.cellColor')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.borders')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.headerRow')}</button>
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.zebra')}</button>
            <span className="sp" />
            <button type="button" className="b" onClick={kapat}>{t('createPdf.studio.shape.delete')}</button>
          </div>
          <button type="button" className="sekil-el" onClick={kapat} style={{ left: 530, top: 490, width: 350, height: 96 }}>{t('createPdf.studio.shape.innerText')}</button>
          <table className="tablo" style={{ left: 530, top: 606, width: 350 }}>
            <tbody>
              <tr style={{ background: '#17181B', color: '#fff' }}><td>{t('createPdf.studio.table.item')}</td><td>{t('createPdf.studio.table.qty')}</td><td>{t('createPdf.studio.table.amount')}</td></tr>
              <tr><td>{t('createPdf.studio.table.rowDesign')}</td><td>1</td><td>{t('createPdf.studio.table.valDesign')}</td></tr>
              <tr style={{ background: '#F6F5F2' }}><td>{t('createPdf.studio.table.rowPrint')}</td><td>2</td><td>{t('createPdf.studio.table.valPrint')}</td></tr>
              <tr><td>{t('createPdf.studio.table.rowTotal')}</td><td /><td><b>{t('createPdf.studio.table.valTotal')}</b></td></tr>
            </tbody>
          </table>
        </div>
      )}

      {/* ── DURUM: boş sayfa rehberi ── */}
      {durum === 'bos' && (
        <div className="kat-durum">
          <button type="button" className="bos-sayfa" onClick={kapat} style={{ position: 'absolute', left: '50%', top: 164, marginLeft: -250, width: 500, height: 707, transform: 'scale(.88)', transformOrigin: 'top center', background: '#fff', boxShadow: '0 1px 2px rgba(23,24,27,.06),0 24px 64px rgba(23,24,27,.10)', overflow: 'hidden', display: 'block' }}>
            <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-.035em', lineHeight: 1.1 }}>{t('createPdf.studio.blank.title')}</div>
            <div className="m" style={{ fontSize: 14, margin: '12px 0 34px', lineHeight: 1.5 }}>{t('createPdf.studio.blank.subtitle')}</div>
            <div style={{ display: 'flex', gap: 14, marginBottom: 20 }}>
              <span style={{ width: 26, height: 26, borderRadius: '50%', background: '#F1F0EC', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 12, flex: 'none' }}>1</span>
              <div><div style={{ fontWeight: 600, fontSize: 14 }}>{t('createPdf.studio.blank.step1Title')}</div><div className="m" style={{ fontSize: 12.5, lineHeight: 1.5, marginTop: 3 }}>{t('createPdf.studio.blank.step1Desc')}</div></div>
            </div>
            <div style={{ display: 'flex', gap: 14, marginBottom: 20 }}>
              <span style={{ width: 26, height: 26, borderRadius: '50%', background: '#F1F0EC', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 12, flex: 'none' }}>2</span>
              <div><div style={{ fontWeight: 600, fontSize: 14 }}>{t('createPdf.studio.blank.step2Title')}</div><div className="m" style={{ fontSize: 12.5, lineHeight: 1.5, marginTop: 3 }}>{t('createPdf.studio.blank.step2Desc')}</div></div>
            </div>
            <div style={{ display: 'flex', gap: 14, marginBottom: 20 }}>
              <span style={{ width: 26, height: 26, borderRadius: '50%', background: '#F1F0EC', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 12, flex: 'none' }}>3</span>
              <div><div style={{ fontWeight: 600, fontSize: 14 }}>{t('createPdf.studio.blank.step3Title')}</div><div className="m" style={{ fontSize: 12.5, lineHeight: 1.5, marginTop: 3 }}>{t('createPdf.studio.blank.step3Desc')}</div></div>
            </div>
            <div style={{ display: 'flex', gap: 14, marginBottom: 20 }}>
              <span style={{ width: 26, height: 26, borderRadius: '50%', background: '#F1F0EC', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 12, flex: 'none' }}>4</span>
              <div><div style={{ fontWeight: 600, fontSize: 14 }}>{t('createPdf.studio.blank.step4Title')}</div><div className="m" style={{ fontSize: 12.5, lineHeight: 1.5, marginTop: 3 }}>{t('createPdf.studio.blank.step4Desc')}</div></div>
            </div>
            <div style={{ marginTop: 28, height: 110, border: '1.5px dashed #D5D2CA', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }} className="m">{t('createPdf.studio.blank.drop')}</div>
          </button>
        </div>
      )}
      </div>
      </div>
    </div>

    {/* ── SEO menüsü (akordiyon): editörün ALTINDA, görünür (gizli metin CEZASI YOK) ── */}
    {seoBolumler.length > 0 && (
      <div className="cp-seo">
        <div className="cp-seo-wrap">
          <div className="cp-seo-bas">
            <h2>{t('tools.create-pdf.title')}</h2>
            <div className="cp-seo-cizgi" />
          </div>
          {seoBolumler.map((b, i) => {
            const acik = seoAcik === i;
            return (
              <div key={`cp-seo-${i}`} className={`cp-seo-kart${acik ? ' acik' : ''}`}>
                <button
                  type="button"
                  className="cp-seo-hd"
                  aria-expanded={acik}
                  onClick={() => setSeoAcik(acik ? null : i)}
                >
                  <span>{b.baslik}</span>
                  <ChevronDown size={22} className="cp-seo-chev" />
                </button>
                {/* İçerik HER ZAMAN DOM'da (SEO): kapalıyken sadece görsel gizleme (ToolView ile aynı) */}
                <div className="cp-seo-govde" aria-hidden={!acik}>
                  <div>
                    <div className="cp-seo-ic" dangerouslySetInnerHTML={{ __html: b.icerik }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    )}
    </>
  );
}

// seoArticle HTML'ini h2/h3 başlıklarından akordiyon bölümlerine ayırır (ToolView ile aynı ayrıştırıcı).
//
// Kök denge garantisi (v2): ham seoArticle dengeli olduğu için tüm <div>
// açılış/kapanış çiftleri GLOBAL olarak eşleştirilir. Bir sarmalayıcı div
// bölüm sınırını AŞIYORSA (açılışı bir bölümde, kapanışı başka bölümde)
// hem açılış hem kapanış SİLİNİR. Sonuç: her bölüm tek başına dengeli ve
// TEMİZ HTML üretir → SSR'de fazladan </div> oluşamaz (#root erken
// kapanamaz → çift footer / hydration hatası engellenir) ve eski sarmalayıcı
// sınıflar kartların içine sızmaz. İçerik metni ve başlıklar korunur.
function parseSeoSections(rawHtml: string): { baslik: string; icerik: string }[] {
  const sections: { baslik: string; icerik: string }[] = [];
  const parts = rawHtml.split(/(<h[23][^>]*>.*?<\/h[23]>)/gi);
  const divTag = /<div\b[^>]*>|<\/div>/g;

  // 1) Tüm div çiftlerini global olarak eşleştir; bölüm sınırını aşanları sil
  const sil = new Set<number>();
  const yigin: number[] = [];
  const parcaSinirlar: { start: number; end: number }[] = [];
  let offset = 0;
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
        sil.add(m.index);
      } else if (hangiBolum(ac) !== hangiBolum(m.index)) {
        sil.add(ac);
        sil.add(m.index);
      }
    } else {
      yigin.push(m.index);
    }
  }
  for (const ac of yigin) sil.add(ac);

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
  let currentTitle = '';
  let currentContent = '';
  let off = 0;
  for (const part of parts) {
    const start = off;
    off += part.length;
    const headingMatch = part.match(/<h[23][^>]*>(.*?)<\/h[23]>/i);
    if (headingMatch) {
      const idx = part.indexOf(headingMatch[0]);
      const onu = part.slice(0, idx);
      const sonrasi = part.slice(idx + headingMatch[0].length);
      if (onu) currentContent += ayikla(onu, start);
      if (currentTitle) {
        sections.push({ baslik: currentTitle, icerik: currentContent.trim() });
        currentContent = '';
      }
      currentTitle = headingMatch[1];
      if (sonrasi) currentContent += ayikla(sonrasi, start + idx + headingMatch[0].length);
    } else {
      currentContent += ayikla(part, start);
    }
  }
  if (currentTitle) {
    sections.push({ baslik: currentTitle, icerik: currentContent.trim() });
  }
  return sections;
}
