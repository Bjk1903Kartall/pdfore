import React from 'react';
import { useTranslation } from 'react-i18next';

// ─────────────────────────────────────────────────────────────────────────────
// PrivacyCard — Select File + 4 dairenin ALTINDAKİ BÜYÜK DİKDÖRTGEN (mockup birebir)
//  • mode="client" → client-side araçlar (mint/yeşil kasa, CLIENT-SIDE rozeti)
//  • mode="server" → sunucu gerektiren araçlar (mavi kasa, SERVER-PROCESSED rozeti)
// Sadece tasarım/metin: backend'e, render kuyruğuna, worker'a DOKUNMAZ.
// ─────────────────────────────────────────────────────────────────────────────

type Mode = 'client' | 'server';

// variant="card"    → ESKİ BÜYÜK KUTU (kasa + başlık + rozet + açıklama + laptop) — geri dönmek için bunu kullan
// variant="compact" → YENİ İNCE HÂL: sadece 3 sütun (ikon + başlık + 1 satır), kasa/gradyan/rozet YOK
type Variant = 'card' | 'compact';

interface PrivacyCardProps {
  mode?: Mode;
  variant?: Variant;
}

// ── Client-side sütunları (PrivacyCard.jsx ile birebir) ──
const clientFeatures = [
  {
    key: 'browser',
    iconBg: 'bg-teal-100',
    iconColor: 'text-teal-600',
    icon: (
      <path
        d="M4 6a2 2 0 012-2h12a2 2 0 012 2v9H4V6zm-2 11h20v1a2 2 0 01-2 2H4a2 2 0 01-2-2v-1z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    ),
  },
  {
    key: 'nostore',
    iconBg: 'bg-sky-100',
    iconColor: 'text-sky-600',
    icon: (
      <>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  },
  {
    key: 'privacy',
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-600',
    icon: (
      <>
        <rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 11V8a4 4 0 118 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </>
    ),
  },
];

// ── Sunucu tarafı sütunları (şifreli aktarım / anında silme / doğrudan sonuç) ──
const serverFeatures = [
  {
    key: 'tls',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
    icon: (
      <>
        <rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 11V8a4 4 0 118 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </>
    ),
  },
  {
    key: 'wipe',
    iconBg: 'bg-sky-100',
    iconColor: 'text-sky-600',
    icon: (
      <>
        <path d="M4 7h16M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2m-9 0l1 13h10l1-13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  {
    key: 'direct',
    iconBg: 'bg-indigo-100',
    iconColor: 'text-indigo-600',
    icon: (
      <>
        <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
];

// Başlıktaki kalkan (yeşil gradient + beyaz tik) — PrivacyCard.jsx ile birebir
function ShieldIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 56" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pc-shield-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#0d9488" />
        </linearGradient>
      </defs>
      <path d="M24 2L4 10v16c0 14 9 24 20 28 11-4 20-14 20-28V10L24 2z" fill="url(#pc-shield-grad)" />
      <path d="M24 2L4 10v16c0 14 9 24 20 28V2z" fill="#fff" opacity=".12" />
      <path
        d="M15 28l7 7 12-14"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Sağdaki laptop illüstrasyonu (tarayıcı penceresi + kalkanlı kilit + klavye) — inline SVG
function LaptopIllustration() {
  return (
    <div className="relative -my-4 hidden h-56 w-60 shrink-0 md:block lg:w-64">
      <svg viewBox="0 0 780 720" className="h-full w-full" aria-hidden="true">
        <defs>
          <radialGradient id="pc-lp-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#bff3e0" stopOpacity=".85"/><stop offset="60%" stopColor="#d4f5ea" stopOpacity=".45"/><stop offset="100%" stopColor="#e9fbf5" stopOpacity="0"/></radialGradient>
          <linearGradient id="pc-lp-back" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#a7f0d6" stopOpacity=".5"/><stop offset="100%" stopColor="#bfe3fb" stopOpacity=".38"/></linearGradient>
          <linearGradient id="pc-lp-side" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#c9e6fb" stopOpacity=".6"/><stop offset="100%" stopColor="#e3f1fd" stopOpacity=".25"/></linearGradient>
          <linearGradient id="pc-lp-screen" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#f7f8fe"/><stop offset="100%" stopColor="#e8ecfb"/></linearGradient>
          <linearGradient id="pc-lp-base" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#fbfbff"/><stop offset="100%" stopColor="#dfe5f9"/></linearGradient>
          <radialGradient id="pc-lp-circle" cx="50%" cy="45%" r="55%"><stop offset="0%" stopColor="#e6fbf3"/><stop offset="100%" stopColor="#c8f2e1"/></radialGradient>
          <linearGradient id="pc-lp-shield" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#2fd39a"/><stop offset="100%" stopColor="#0b9f6e"/></linearGradient>
          <filter id="pc-lp-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
        </defs>
        <ellipse cx="400" cy="380" rx="370" ry="320" fill="url(#pc-lp-glow)"/>
        <polygon points="262,80 690,178 690,482 625,505 235,130" fill="url(#pc-lp-back)" stroke="#ffffff" strokeOpacity=".6" strokeWidth="3" strokeLinejoin="round"/>
        <polygon points="690,215 738,222 738,440 690,455" fill="url(#pc-lp-side)" stroke="#fff" strokeOpacity=".5" strokeWidth="2" strokeLinejoin="round"/>
        <polygon points="235,150 640,240 618,545 220,460" fill="#7fb6e8" opacity=".25" filter="url(#pc-lp-blur)"/>
        <polygon points="235,130 635,215 615,525 220,440" fill="url(#pc-lp-screen)" stroke="#ffffff" strokeWidth="4" strokeLinejoin="round"/>
        <polygon points="235,130 635,215 632,263 232,178" fill="#ffffff" stroke="#eef0fb" strokeWidth="2" strokeLinejoin="round"/>
        <g fill="#cfd3f3">
          <circle cx="260" cy="160" r="8"/><circle cx="288" cy="166" r="8"/><ellipse cx="317" cy="174" rx="10" ry="8"/>
          <circle cx="580" cy="238" r="6"/><circle cx="603" cy="243" r="6" fill="#7f8ae0"/>
        </g>
        <ellipse cx="415" cy="337" rx="98" ry="102" fill="url(#pc-lp-circle)" stroke="#ffffff" strokeOpacity=".9" strokeWidth="5"/>
        <path d="M360 288 Q388 286 413 270 Q440 286 468 292 L468 350 Q466 396 415 416 Q362 396 360 350 Z" fill="url(#pc-lp-shield)"/>
        <path d="M360 288 Q388 286 413 270 L413 416 Q362 396 360 350 Z" fill="#fff" opacity=".14"/>
        <path d="M398 343 V332 a11 11 0 0 1 22 0 V343" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round"/>
        <rect x="388" y="343" width="42" height="34" rx="5" fill="#fff"/>
        <circle cx="409" cy="357" r="4" fill="#12a876"/><rect x="407" y="358" width="4" height="10" rx="2" fill="#12a876"/>
        <polygon points="80,522 450,622 605,547 605,540 450,615 80,515" fill="#c9d1f1" opacity=".7"/>
        <polygon points="220,440 612,525 450,615 80,515" fill="url(#pc-lp-base)" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round"/>
        <g transform="matrix(1 0.2212 -0.75 0.533 215 452)" fill="#b5c1f3">
          <rect x="0" y="2" width="21" height="9" rx="2"/>
          <rect x="25" y="2" width="21" height="9" rx="2"/>
          <rect x="50" y="2" width="21" height="9" rx="2"/>
          <rect x="75" y="2" width="21" height="9" rx="2"/>
          <rect x="100" y="2" width="21" height="9" rx="2"/>
          <rect x="125" y="2" width="21" height="9" rx="2"/>
          <rect x="150" y="2" width="21" height="9" rx="2"/>
          <rect x="175" y="2" width="21" height="9" rx="2"/>
          <rect x="200" y="2" width="21" height="9" rx="2"/>
          <rect x="225" y="2" width="21" height="9" rx="2"/>
          <rect x="250" y="2" width="21" height="9" rx="2"/>
          <rect x="275" y="2" width="21" height="9" rx="2"/>
          <rect x="300" y="2" width="21" height="9" rx="2"/>
          <rect x="0" y="16" width="21" height="9" rx="2"/>
          <rect x="25" y="16" width="21" height="9" rx="2"/>
          <rect x="50" y="16" width="21" height="9" rx="2"/>
          <rect x="75" y="16" width="21" height="9" rx="2"/>
          <rect x="100" y="16" width="21" height="9" rx="2"/>
          <rect x="125" y="16" width="21" height="9" rx="2"/>
          <rect x="150" y="16" width="21" height="9" rx="2"/>
          <rect x="175" y="16" width="21" height="9" rx="2"/>
          <rect x="200" y="16" width="21" height="9" rx="2"/>
          <rect x="225" y="16" width="21" height="9" rx="2"/>
          <rect x="250" y="16" width="21" height="9" rx="2"/>
          <rect x="275" y="16" width="21" height="9" rx="2"/>
          <rect x="300" y="16" width="21" height="9" rx="2"/>
          <rect x="10" y="30" width="21" height="9" rx="2"/>
          <rect x="35" y="30" width="21" height="9" rx="2"/>
          <rect x="60" y="30" width="21" height="9" rx="2"/>
          <rect x="85" y="30" width="21" height="9" rx="2"/>
          <rect x="110" y="30" width="21" height="9" rx="2"/>
          <rect x="135" y="30" width="21" height="9" rx="2"/>
          <rect x="160" y="30" width="21" height="9" rx="2"/>
          <rect x="185" y="30" width="21" height="9" rx="2"/>
          <rect x="210" y="30" width="21" height="9" rx="2"/>
          <rect x="235" y="30" width="21" height="9" rx="2"/>
          <rect x="260" y="30" width="21" height="9" rx="2"/>
          <rect x="285" y="30" width="21" height="9" rx="2"/>
          <rect x="0" y="44" width="30" height="9" rx="2"/>
          <rect x="34" y="44" width="30" height="9" rx="2"/>
          <rect x="68" y="44" width="30" height="9" rx="2"/>
          <rect x="102" y="44" width="130" height="9" rx="2"/>
          <rect x="236" y="44" width="30" height="9" rx="2"/>
          <rect x="270" y="44" width="30" height="9" rx="2"/>
          <rect x="304" y="44" width="26" height="9" rx="2"/>
        </g>
        <polygon points="222,518 355,546 345,563 214,533" fill="#f6f7ff" stroke="#d3daf6" strokeWidth="2" strokeLinejoin="round"/>
        <polygon points="532,606 705,572 712,588 548,630" fill="#cfeee3" opacity=".6" stroke="#fff" strokeOpacity=".7" strokeWidth="2"/>
      </svg>
    </div>
  );
}

export default function PrivacyCard({ mode = 'client', variant = 'compact' }: PrivacyCardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const isTr = lang === 'tr';
  const isServer = mode === 'server';

  const features = isServer ? serverFeatures : clientFeatures;

  // Metinler: anahtar yoksa defaultValue kullanılır (mevcut ToolView kalıbı)
  const txt = (key: string, tr: string, en: string) => t(key, { defaultValue: isTr ? tr : en });

  const title = txt('toolView.privacyTitle', 'Gizliliğiniz, Önceliğimiz', 'Your Privacy, Our Priority');
  const badge = isServer ? 'SERVER-PROCESSED' : 'CLIENT-SIDE';
  const desc = isServer
    ? txt(
        'toolView.privacyDescServer',
        'Dosyaların şifreli bağlantı üzerinden yüklenir, işlenir ve sonrasında sunucularımızdan hemen silinir.',
        'Your files are uploaded over an encrypted connection, processed, and deleted from our servers immediately after.'
      )
    : txt(
        'toolView.privacyDescClient',
        'Bu araçta dosyaların doğrudan tarayıcında işlenir. Sunucularımıza yükleme gerekmez.',
        'For this tool, your files are processed directly in your browser. No upload to our servers is required.'
      );

  const featureTexts: Record<string, { title: string; text: string }> = isServer
    ? {
        tls: {
          title: txt('toolView.pvTlsTitle', 'Şifreli Aktarım', 'Encrypted Transfer'),
          text: txt('toolView.pvTlsText', 'Dosyaların TLS ile şifreli gönderilir.', 'Your files are sent over a TLS-encrypted connection.'),
        },
        wipe: {
          title: txt('toolView.pvWipeTitle', 'Anında Silme', 'Immediate Deletion'),
          text: txt('toolView.pvWipeText', 'Geçici dosyalar işlem bitince hemen silinir.', 'Temporary files are deleted right after processing.'),
        },
        direct: {
          title: txt('toolView.pvDirectTitle', 'Doğrudan Sonuç', 'Direct Result'),
          text: txt('toolView.pvDirectText', 'Sonuç doğrudan tarayıcına geri gönderilir.', 'The result is sent straight back to your browser.'),
        },
      }
    : {
        browser: {
          title: txt('toolView.pvBrowserTitle', 'Tarayıcında İşlenir', 'Processed in Your Browser'),
          text: txt('toolView.pvBrowserText', 'Dosyaların cihazında kalır. Sunucuya yükleme gerekmez.', 'Your files stay on your device. No server upload needed.'),
        },
        nostore: {
          title: txt('toolView.pvNoStoreTitle', 'Veri Saklanmaz', 'No Data Stored'),
          text: txt('toolView.pvNoStoreText', 'İşlem sonrasında dosyaların kaydedilmez veya tutulmaz.', 'Your files are not saved or kept after the process.'),
        },
        privacy: {
          title: txt('toolView.pvPrivacyTitle', 'Tam Gizlilik', 'Complete Privacy'),
          text: txt('toolView.pvPrivacyText', 'Belgelerin her zaman sadece sana aittir.', 'Your documents remain yours, always.'),
        },
      };

  // ═══ VARIANT: COMPACT — kasa yok, başlık yok, rozet yok, laptop yok.
  // Sadece 3 kibar sütun (ikon + başlık + 1 satır). Arka planla uyumlu.
  // Geri dönüş: ToolView'de variant="card" yapmak yeterli (eski büyük kutu aynen duruyor).
  if (variant === 'compact') {
    return (
      <section className="w-full">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 sm:divide-x sm:divide-slate-200/60">
          {features.map((f, i) => (
            <div key={f.key} className={`flex items-start gap-3 ${i > 0 ? 'sm:pl-6' : ''}`}>
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${f.iconBg} ${f.iconColor}`}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5">
                  {f.icon}
                </svg>
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-700">{featureTexts[f.key].title}</h2>
                <p className="mt-0.5 text-[13px] leading-snug text-slate-600">{featureTexts[f.key].text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // ═══ VARIANT: CARD (eski büyük kutu) — aynen duruyor, geri alınabilir ═══
  // Kasa rengi: client → mint/yeşil, server → mavi (gözle ayrım)
  const shell = isServer
    ? 'border-blue-100 bg-gradient-to-r from-white via-white to-blue-100/50'
    : 'border-emerald-100 bg-gradient-to-r from-white via-white to-emerald-100/50';
  const badgeBg = isServer ? 'bg-blue-500' : 'bg-emerald-500';

  return (
    <section className="w-full">
      <div className={`overflow-hidden rounded-3xl border ${shell} p-6 shadow-sm sm:p-8`}>
        <div className="flex items-center gap-6">
          <div className="min-w-0 flex-1">
            {/* Başlık + rozet */}
            <div className="flex items-center gap-3">
              <ShieldIcon className="h-11 w-10 shrink-0" />
              <h3 className="text-xl font-bold text-slate-800">{title}</h3>
              <span className={`rounded ${badgeBg} px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white`}>
                {badge}
              </span>
            </div>

            <p className="mt-3 text-sm text-slate-500">{desc}</p>

            {/* 3 sütun */}
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-3 sm:divide-x sm:divide-slate-200/70">
              {features.map((f, i) => (
                <div key={f.key} className={i > 0 ? 'sm:pl-6' : ''}>
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${f.iconBg} ${f.iconColor}`}
                  >
                    <svg viewBox="0 0 24 24" className="h-6 w-6">
                      {f.icon}
                    </svg>
                  </div>
                  <h4 className="mt-3 text-sm font-bold text-slate-800">{featureTexts[f.key].title}</h4>
                  <p className="mt-1 text-sm leading-snug text-slate-500">{featureTexts[f.key].text}</p>
                </div>
              ))}
            </div>
          </div>

          <LaptopIllustration />
        </div>
      </div>
    </section>
  );
}
