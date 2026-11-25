import { useTranslation } from 'react-i18next';
import { tools, categories } from '../data/tools';
import { SEO } from '../components/SEO';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { docsContent, type DocsLang } from '../data/docsContent';

/**
 * DOC-001 — pdfore.com Technical Reference
 * ═══════════════════════════════════════════════════════════════════
 * Tasarım dili: DÜZ / SAF BELGE (flat information document).
 *  - Gölge, gradient, yuvarlak köşe, kart YOK → tipografi + çizgiler hiyerarşi kurar.
 *  - Gövde serif (Georgia), başlık/etiket monospace → "teknik belge" izlenimi.
 *  - Her bölümün İLK CÜMLESİ tek başına bir cevaptır (AI alıntıları için).
 *  - Şemalar (SVG) satır içi: dosya değil, hep güncel, metin olarak okunabilir.
 *  - schema.org: TechArticle + FAQPage + BreadcrumbList + DefinedTermSet.
 * İçerik dili: EN / TR / ES — tümü src/data/docsContent.ts içinde (A2 fazı tamam).
 *  - inLanguage, headline, FAQ ve glosary şemaları aktif dile bağlanır.
 *  - Tokenlar: {r1}..{r12} = kaynakça, {date} = inceleme tarihi, {LANG} = dil kodu.
 */

const LAST_REVIEWED = '2026-11-08';

// Kaynakça dil değiştirmez: ISO belge adları ve atıf bağlantıları evrenseldir.
const REFERENCE_LIST: [string, string | null][] = [
  ['ISO 32000-1:2008 — Document management — Electronic document file format — Part 1: PDF 1.7', null],
  ['ISO 32000-2:2017 — Document management — Electronic document file format — Part 2: PDF 2.0', null],
  ['ISO 19005 series — Electronic document file format for long-term preservation (PDF/A)', 'https://www.pdfa.org/resource/iso-19005-pdfa/'],
  ['ISO 15930 — Graphic technology — Press communication (PDF/X)', null],
  ['ISO 14289 — Electronic document file format for accessibility (PDF/UA)', null],
  ['ISO 24517-1 — Electronic document file format for engineering (PDF/E)', 'https://www.pdfa.org/resource/iso-24517-pdfe/'],
  ['ISO 16612 — Graphic technology — Variable data exchange (PDF/VT)', null],
  ['PDF Association — PDF standards overview', 'https://www.pdfa.org/pdf-standards/'],
  ['veraPDF — open-source PDF/A reference validator', 'https://verapdf.org/'],
  ['Wikipedia — History of the Portable Document Format', 'https://en.wikipedia.org/wiki/PDF'],
];

const pickLang = (raw: string): DocsLang => {
  const l = (raw || 'en').toLowerCase();
  if (l.startsWith('tr')) return 'tr';
  if (l.startsWith('es')) return 'es';
  return 'en';
};

export default function DocsView({ onNavigate }: { onNavigate: (route: string, toolId?: string) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const docLang = pickLang(lang);
  const c = docsContent[docLang];
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://pdfore.com';
  const langPrefix = lang === 'en' ? '' : `/${lang}`;
  const currentUrl = `${baseUrl}${langPrefix}/docs`;
  const canonicalUrl = `https://pdfore.com${langPrefix}/docs`;
  const socialLang = docLang === 'en' ? 'en-US' : docLang;
  const [copiedFmt, setCopiedFmt] = useState<'apa' | 'bibtex' | 'markdown' | null>(null);

  const titleText = t('docsView.title');
  const descText = t('docsView.description');

  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    mainEntityOfPage: { '@type': 'WebPage', '@id': currentUrl },
    headline: c.schema.headline,
    description: descText,
    inLanguage: lang,
    datePublished: '2026-11-08',
    dateModified: LAST_REVIEWED,
    isAccessibleForFree: true,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    author: { '@type': 'Organization', name: 'pdfore.com', url: baseUrl },
    publisher: {
      '@type': 'Organization',
      name: 'pdfore.com',
      logo: { '@type': 'ImageObject', url: `${baseUrl}/img/pdfore/social/${socialLang}/pdfore.png` },
    },
    about: ['PDF/A', 'ISO 32000', 'PDF 1.7 vs PDF 2.0', 'PDF compression', 'PDF encryption', 'PDF/UA', 'OCR', 'WebAssembly PDF processing'],
    citation: [
      'ISO 32000-1:2008 Document management — Electronic document file format — Part 1: PDF 1.7',
      'ISO 32000-2:2017 Document management — Electronic document file format — Part 2: PDF 2.0',
      'ISO 19005 series (PDF/A) — Electronic document file format for long-term preservation',
    ],
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'pdfore.com', item: `${baseUrl}${langPrefix}` },
      { '@type': 'ListItem', position: 2, name: c.breadcrumb, item: currentUrl },
    ],
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: lang,
    mainEntity: c.faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  const glossarySchema = {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: c.schema.glossaryName,
    hasDefinedTerm: c.glossary.map((g) => ({
      '@type': 'DefinedTerm',
      name: g.term,
      description: g.def,
      inDefinedTermSet: currentUrl,
    })),
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const copyCitation = async (fmt: 'apa' | 'bibtex' | 'markdown') => {
    const snippets: Record<'apa' | 'bibtex' | 'markdown', string> = {
      apa: `pdfore.com. (${LAST_REVIEWED}). ${c.h1} (DOC-001). ${canonicalUrl}`,
      bibtex: `@techreport{pdfore_doc001,\n  author = {{pdfore.com}},\n  title = {${c.h1}},\n  year = {2026},\n  note = {DOC-001, reviewed ${LAST_REVIEWED}},\n  url = {${canonicalUrl}}\n}`,
      markdown: `[${c.h1} — pdfore.com Technical Reference (DOC-001)](${canonicalUrl})`,
    };
    const text = snippets[fmt];
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopiedFmt(fmt);
      window.setTimeout(() => setCopiedFmt((prev) => (prev === fmt ? null : prev)), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  // para()/noteBox() HTML olarak basılır → tokenları burada çözeriz
  const render = (s: string) =>
    s
      .replace(
        /\{r(\d+)\}/g,
        (_m, n) => `<sup class="font-mono text-[12px] text-[#9a4a3a]"><a href="#ref-${n}">[${n}]</a></sup>`
      )
      .replace(/\{date\}/g, LAST_REVIEWED)
      .replace(/\{LANG\}/g, lang.toUpperCase());

  const sectionTitle = (n: string, text: string) => (
    <h2 className="font-mono text-[15px] sm:text-base font-bold tracking-wide text-[#23221d] border-b-2 border-[#23221d] pb-2 mb-6">
      <span className="text-[#9a4a3a]">§{n}</span> — {text}
    </h2>
  );

  const lead = (text: string) => (
    <p className="text-[17px] leading-[1.7] text-[#23221d] font-medium mb-4">{text}</p>
  );

  const para = (text: string) => (
    <p className="text-[15.5px] leading-[1.75] text-[#3a382f] mb-4" dangerouslySetInnerHTML={{ __html: render(text) }} />
  );

  const tableWrap = (label: string, minW: string, rows: ReactNode) => (
    <div className="my-6 border border-[#ddd7c8] bg-[#fffef9]">
      <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#6e6a5e] px-4 py-2 border-b border-[#ddd7c8] bg-[#f1eee4]">
        {label}
      </div>
      <div className="overflow-x-auto">{rows}</div>
    </div>
  );

  const th = 'font-mono text-[12px] uppercase tracking-wider text-[#6e6a5e] text-left px-4 py-2.5 border-b border-[#ddd7c8] whitespace-nowrap';
  const td = 'text-[14px] text-[#3a382f] px-4 py-2.5 border-b border-[#ebe6d8] align-top';

  const noteBox = (label: string, text: string, tone: 'accent' | 'plain' = 'accent') => (
    <div
      className={`my-6 pl-4 pr-4 py-3.5 text-[14.5px] leading-[1.65] border-l-2 ${
        tone === 'accent' ? 'border-[#9a4a3a] bg-[#f3efe6] text-[#3a382f]' : 'border-[#8a8474] bg-[#f1eee4] text-[#4a473d]'
      }`}
    >
      <span className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#9a4a3a] block mb-1">{label}</span>
      <span dangerouslySetInnerHTML={{ __html: render(text) }} />
    </div>
  );

  return (
    <div
      className="flex-grow flex flex-col min-h-screen"
      style={{ background: '#f7f5ef', color: '#23221d', fontFamily: 'Georgia, "Cambria", "Times New Roman", serif' }}
    >
      <SEO
        title={titleText}
        description={descText}
        keywords={t('docsView.keywords')}
        canonical={currentUrl}
        schemas={[breadcrumbSchema, articleSchema, faqSchema, glossarySchema]}
      />

      <article>
      {/* ═══════════ DOKÜMAN BAŞLIĞI ═══════════ */}
      <header className="mx-auto w-full max-w-[920px] px-5 sm:px-8 pt-10 pb-8 border-b-2 border-[#23221d]">
        <div className="font-mono text-[12px] uppercase tracking-[0.2em] text-[#6e6a5e] flex flex-wrap gap-x-6 gap-y-1 mb-7">
          <span>{c.headerPath}</span>
          <span className="text-[#9a4a3a]">DOC-001</span>
          <span>{`${c.reviewedLabel} ${LAST_REVIEWED}`}</span>
          <span>{c.reviewCycle}</span>
        </div>

        <h1 className="font-mono font-bold text-[26px] sm:text-[38px] leading-[1.15] tracking-tight mb-5 text-[#23221d]">
          {c.h1}
        </h1>

        <p
          className="text-[17px] leading-[1.7] text-[#3a382f] max-w-[760px]"
          dangerouslySetInnerHTML={{ __html: render(c.heroLead) }}
        />

        <div className="font-mono text-[12px] text-[#6e6a5e] mt-5">{render(c.reading)}</div>

        <div className="mt-5 pt-4 border-t border-[#ddd7c8] flex flex-wrap items-center gap-2.5 font-mono text-[12px]">
          <span className="uppercase tracking-[0.14em] text-[#6e6a5e] mr-1">{c.citeBar.label}:</span>
          {(['apa', 'bibtex', 'markdown'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => copyCitation(fmt)}
              className="px-2.5 py-1 border border-[#ddd7c8] bg-[#fffef9] text-[#23221d] hover:border-[#9a4a3a] hover:text-[#9a4a3a] transition-colors cursor-pointer"
            >
              {copiedFmt === fmt ? `${c.citeBar.copied} ✓` : c.citeBar[fmt]}
            </button>
          ))}
          <a
            href="/llms-full.txt"
            className="px-2.5 py-1 border border-[#ddd7c8] bg-[#f1eee4] text-[#3a382f] hover:border-[#9a4a3a] hover:text-[#9a4a3a] transition-colors sm:ml-auto"
          >
            {c.citeBar.llmMarkdown} ↗
          </a>
        </div>
      </header>

      {/* ═══════════ İÇİNDEKİLER ═══════════ */}
      <nav aria-label={c.tocAria} className="mx-auto w-full max-w-[920px] px-5 sm:px-8 py-7 border-b border-[#ddd7c8]">
        <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#6e6a5e] mb-3">{c.tocLabel}</div>
        <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-[14.5px]">
          {c.toc.map(([id, label], i) => (
            <li key={id} className="flex gap-3">
              <span className="font-mono text-[12px] text-[#9a4a3a] w-8 shrink-0">{String(i + 1).padStart(2, '0')}</span>
              <a href={`#${id}`} className="text-[#3a382f] hover:text-[#9a4a3a] underline decoration-[#ddd7c8] underline-offset-4 flex items-center min-h-[24px]">
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mx-auto w-full max-w-[920px] px-5 sm:px-8 py-10">

        {/* ═══════════ §1 ═══════════ */}
        <section id="sec-1" className="mb-14 scroll-mt-6">
          {sectionTitle('01', c.s1.title)}
          {lead(c.s1.lead)}
          {para(c.s1.p1)}
          {para(c.s1.p2)}

          {/* ŞEMA: ZAMAN ÇİZELGESİ */}
          <div className="my-7 border border-[#ddd7c8] bg-[#fffef9]">
            <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#6e6a5e] px-4 py-2 border-b border-[#ddd7c8] bg-[#f1eee4]">
              {c.s1.fig}
            </div>
            <div className="overflow-x-auto p-4">
              <svg viewBox="0 0 820 150" className="w-full min-w-[700px]" role="img" aria-label={c.aria.timeline}>
                <line x1="50" y1="75" x2="780" y2="75" stroke="#23221d" strokeWidth="1.5" />
                {[
                  { x: 60, y: '1993', v: '1.0', up: true },
                  { x: 150, y: '1994–96', v: '1.1–1.2', up: false },
                  { x: 245, y: '2000', v: '1.3', up: true },
                  { x: 335, y: '2001', v: '1.4', up: false },
                  { x: 425, y: '2003', v: '1.5', up: true },
                  { x: 515, y: '2004', v: '1.6', up: false },
                  { x: 625, y: '2008', v: '1.7 / ISO 32000-1', up: true },
                  { x: 755, y: '2017', v: '2.0 / ISO 32000-2', up: false },
                ].map((m) => (
                  <g key={m.v}>
                    <circle cx={m.x} cy={75} r="4.5" fill={m.v.includes('ISO') ? '#9a4a3a' : '#23221d'} />
                    <line x1={m.x} y1={m.up ? 62 : 88} x2={m.x} y2={m.up ? 52 : 98} stroke="#8a8474" strokeWidth="1" />
                    <text
                      x={m.x}
                      y={m.up ? 44 : 112}
                      textAnchor="middle"
                      className="font-mono"
                      fontSize="12"
                      fontWeight={m.v.includes('ISO') ? '700' : '400'}
                      fill={m.v.includes('ISO') ? '#9a4a3a' : '#23221d'}
                    >
                      {m.v}
                    </text>
                    <text x={m.x} y={m.up ? 28 : 128} textAnchor="middle" className="font-mono" fontSize="12" fill="#6e6a5e">
                      {m.y}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </div>

          {tableWrap(
            c.s1.tableLabel,
            'min-w-[560px]',
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr>
                  <th className={th}>{c.s1.th[0]}</th>
                  <th className={th}>{c.s1.th[1]}</th>
                  <th className={th}>{c.s1.th[2]}</th>
                </tr>
              </thead>
              <tbody>
                {c.versionRows.map((r) => (
                  <tr key={r[0]}>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[0]}</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[1]}</td>
                    <td className={td}>{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h3 className="font-mono text-[14px] font-bold uppercase tracking-wider text-[#23221d] mt-8 mb-3">
            {c.s1.anatomyTitle}
          </h3>
          {lead(c.s1.anatomyLead)}
          <dl className="border-t border-[#ddd7c8] mb-6">
            {c.s1.anatomyParts.map(([part, desc]) => (
              <div key={part} className="flex flex-col sm:flex-row gap-1 sm:gap-6 py-2.5 border-b border-[#ebe6d8]">
                <dt className="font-mono text-[13px] font-bold text-[#9a4a3a] sm:w-[230px] shrink-0">{part}</dt>
                <dd className="text-[14.5px] leading-[1.65] text-[#3a382f]">{desc}</dd>
              </div>
            ))}
          </dl>

          {tableWrap(
            c.s1.diffTableLabel,
            'min-w-[680px]',
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr>
                  <th className={th}>{c.s1.diffTh[0]}</th>
                  <th className={th}>{c.s1.diffTh[1]}</th>
                  <th className={th}>{c.s1.diffTh[2]}</th>
                </tr>
              </thead>
              <tbody>
                {c.s1.diffRows.map((r) => (
                  <tr key={r[0]}>
                    <td className={`${td} font-mono font-bold whitespace-nowrap`}>{r[0]}</td>
                    <td className={td}>{r[1]}</td>
                    <td className={td}>{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* ═══════════ §2 ═══════════ */}
        <section id="sec-2" className="mb-14 scroll-mt-6">
          {sectionTitle('02', c.s2.title)}
          {lead(c.s2.lead)}
          {para(c.s2.p1)}

          {tableWrap(
            c.s2.tableLabel,
            'min-w-[680px]',
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr>
                  <th className={th}>{c.s2.th[0]}</th>
                  <th className={th}>{c.s2.th[1]}</th>
                  <th className={th}>{c.s2.th[2]}</th>
                  <th className={th}>{c.s2.th[3]}</th>
                </tr>
              </thead>
              <tbody>
                {c.standardRows.map((r) => (
                  <tr key={r[0]}>
                    <td className={`${td} font-mono font-bold whitespace-nowrap`}>{r[0]}</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[1]}</td>
                    <td className={td}>{r[2]}</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {noteBox(c.s2.noteLabel, c.s2.noteText)}
        </section>

        {/* ═══════════ §3 ═══════════ */}
        <section id="sec-3" className="mb-14 scroll-mt-6">
          {sectionTitle('03', c.s3.title)}
          {lead(c.s3.lead)}
          {para(c.s3.p1)}

          {/* ŞEMA: KARAR AĞACI */}
          <div className="my-7 border border-[#ddd7c8] bg-[#fffef9]">
            <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#6e6a5e] px-4 py-2 border-b border-[#ddd7c8] bg-[#f1eee4]">
              {c.s3.fig}
            </div>
            <div className="overflow-x-auto p-4">
              <svg viewBox="0 0 820 430" className="w-full min-w-[700px]" role="img" aria-label={c.aria.tree}>
                <rect x="40" y="14" width="200" height="44" fill="#23221d" />
                <text x="140" y="41" textAnchor="middle" className="font-mono" fontSize="13" fontWeight="700" fill="#f7f5ef">
                  {c.s3.root}
                </text>
                <line x1="140" y1="58" x2="140" y2="386" stroke="#23221d" strokeWidth="1.5" />
                {c.s3.branches.map((b, i) => {
                  const y = [95, 165, 235, 305, 375][i];
                  return (
                    <g key={b.std}>
                      <line x1="140" y1={y} x2="180" y2={y} stroke="#8a8474" strokeWidth="1.5" />
                      <rect x="180" y={y - 24} width="600" height="48" fill="#fffef9" stroke="#ddd7c8" strokeWidth="1.5" />
                      <text x="196" y={y + 5} fontSize="13.5" fill="#3a382f">{b.need}</text>
                      <rect x="612" y={y - 15} width="106" height="30" fill="#f3efe6" stroke="#9a4a3a" strokeWidth="1.5" />
                      <text x="665" y={y + 5} textAnchor="middle" className="font-mono" fontSize="13" fontWeight="700" fill="#9a4a3a">
                        {b.std}
                      </text>
                      <text x="728" y={y + 5} className="font-mono" fontSize="12" fill="#6e6a5e">{b.alt}</text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </section>

        {/* ═══════════ §4 ═══════════ */}
        <section id="sec-4" className="mb-14 scroll-mt-6">
          {sectionTitle('04', c.s4.title)}
          {lead(c.s4.lead)}
          {para(c.s4.p1)}

          {tableWrap(
            c.s4.tableLabel,
            'min-w-[720px]',
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr>
                  <th className={th}>{c.s4.th[0]}</th>
                  <th className={th}>{c.s4.th[1]}</th>
                  <th className={th}>{c.s4.th[2]}</th>
                  <th className={th}>{c.s4.th[3]}</th>
                </tr>
              </thead>
              <tbody>
                {c.compressionRows.map((r) => (
                  <tr key={r[0]}>
                    <td className={td}>{r[0]}</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[1]}</td>
                    <td className={td}>{r[2]}</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* ŞEMA: SIKIŞTIRMA HATTI */}
          <div className="my-7 border border-[#ddd7c8] bg-[#fffef9]">
            <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#6e6a5e] px-4 py-2 border-b border-[#ddd7c8] bg-[#f1eee4]">
              {c.s4.fig}
            </div>
            <div className="overflow-x-auto p-4">
              <svg viewBox="0 0 820 270" className="w-full min-w-[700px]" role="img" aria-label={c.aria.pipeline}>
                <rect x="20" y="105" width="130" height="56" fill="#23221d" />
                <text x="85" y="130" textAnchor="middle" className="font-mono" fontSize="12.5" fontWeight="700" fill="#f7f5ef">{c.s4.figOriginal}</text>
                <text x="85" y="147" textAnchor="middle" className="font-mono" fontSize="12" fill="#c9c4b4">{c.s4.figFile}</text>
                <line x1="150" y1="133" x2="205" y2="133" stroke="#23221d" strokeWidth="1.5" />
                <polygon points="205,133 197,129 197,137" fill="#23221d" />
                <rect x="205" y="105" width="90" height="56" fill="#fffef9" stroke="#23221d" strokeWidth="1.5" />
                <text x="250" y="130" textAnchor="middle" className="font-mono" fontSize="12" fill="#23221d">{c.s4.figInspect}</text>
                <text x="250" y="147" textAnchor="middle" className="font-mono" fontSize="12" fill="#6e6a5e">{c.s4.figObjects}</text>
                {c.s4.lanes.map((l, i) => {
                  const y = [40, 133, 226][i];
                  return (
                    <g key={l.lane}>
                      <path d={`M295,133 C340,133 340,${y} 385,${y}`} fill="none" stroke="#8a8474" strokeWidth="1.5" />
                      <rect x="385" y={y - 26} width="300" height="52" fill="#fffef9" stroke="#ddd7c8" strokeWidth="1.5" />
                      <text x="400" y={y - 5} className="font-mono" fontSize="12.5" fontWeight="700" fill="#23221d">{l.lane}</text>
                      <text x="400" y={y + 14} fontSize="12.5" fill="#3a382f">{l.act}</text>
                      <rect x="700" y={y - 12} width="96" height="24" fill={l.tag === 'LOSSY' ? '#f3efe6' : '#eef1ea'} stroke={l.tag === 'LOSSY' ? '#9a4a3a' : '#4a6b5d'} strokeWidth="1.5" />
                      <text x="748" y={y + 4} textAnchor="middle" className="font-mono" fontSize="12" fill={l.tag === 'LOSSY' ? '#9a4a3a' : '#4a6b5d'}>{l.text}</text>
                      <path d={`M685,${y} C730,${y} 730,133 768,133`} fill="none" stroke="#8a8474" strokeWidth="1.5" />
                    </g>
                  );
                })}
                <rect x="768" y="105" width="42" height="56" fill="#4a6b5d" />
                <text x="789" y="138" textAnchor="middle" className="font-mono" fontSize="12" fontWeight="700" fill="#f7f5ef">{c.s4.figOut}</text>
                <text x="410" y="262" className="font-mono" fontSize="12" fill="#6e6a5e">
                  {c.s4.figNote}
                </text>
              </svg>
            </div>
          </div>

          {noteBox(c.s4.noteLabel, c.s4.noteText)}
        </section>

        {/* ═══════════ §5 ═══════════ */}
        <section id="sec-5" className="mb-14 scroll-mt-6">
          {sectionTitle('05', c.s5.title)}
          {lead(c.s5.lead)}
          {para(c.s5.p1)}

          {tableWrap(
            c.s5.tableLabel,
            'min-w-[640px]',
            <table className="w-full min-w-[640px] border-collapse">
              <thead>
                <tr>
                  <th className={th}>{c.s5.th[0]}</th>
                  <th className={th}>{c.s5.th[1]}</th>
                  <th className={th}>{c.s5.th[2]}</th>
                  <th className={th}>{c.s5.th[3]}</th>
                </tr>
              </thead>
              <tbody>
                {c.encryptionRows.map((r) => (
                  <tr key={r[0]}>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[0]}</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[1]}-bit</td>
                    <td className={`${td} font-mono whitespace-nowrap`}>{r[2]}</td>
                    <td className={td}>{r[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {noteBox(c.s5.noteLabel, c.s5.noteText)}
        </section>

        {/* ═══════════ §6 ═══════════ */}
        <section id="sec-6" className="mb-14 scroll-mt-6">
          {sectionTitle('06', c.s6.title)}
          {lead(c.s6.lead)}
          {para(c.s6.p1)}
          {para(c.s6.p2)}
          {noteBox(c.s6.noteLabel, c.s6.noteText, 'plain')}
        </section>

        {/* ═══════════ §7 ═══════════ */}
        <section id="sec-7" className="mb-14 scroll-mt-6">
          {sectionTitle('07', c.s7.title)}
          {lead(c.s7.lead)}
          {para(c.s7.p1)}
          {para(c.s7.p2)}
        </section>

        {/* ═══════════ §8 ═══════════ */}
        <section id="sec-8" className="mb-14 scroll-mt-6">
          {sectionTitle('08', c.s8.title)}
          {lead(c.s8.lead)}
          {para(c.s8.p1)}

          {tableWrap(
            c.s8.tableLabel,
            'min-w-[720px]',
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr>
                  <th className={th}>{c.s8.th[0]}</th>
                  <th className={th}>{c.s8.th[1]}</th>
                  <th className={th}>{c.s8.th[2]}</th>
                </tr>
              </thead>
              <tbody>
                {c.troubleRows.map((r) => (
                  <tr key={r[0]}>
                    <td className={`${td} font-medium whitespace-nowrap`}>{r[0]}</td>
                    <td className={td}>{r[1]}</td>
                    <td className={td}>{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* ═══════════ §9 — SÖZLÜK ═══════════ */}
        <section id="sec-9" className="mb-14 scroll-mt-6">
          {sectionTitle('09', c.s9.title)}
          {lead(c.s9.lead)}
          <dl className="border-t border-[#ddd7c8]">
            {c.glossary.map((g) => (
              <div key={g.term} className="flex flex-col sm:flex-row gap-1 sm:gap-6 py-3 border-b border-[#ebe6d8]">
                <dt className="font-mono text-[13.5px] font-bold text-[#9a4a3a] sm:w-[190px] shrink-0">{g.term}</dt>
                <dd className="text-[14.5px] leading-[1.65] text-[#3a382f]">{g.def}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* ═══════════ §10 — SSS ═══════════ */}
        <section id="sec-10" className="mb-14 scroll-mt-6">
          {sectionTitle('10', c.s10.title)}
          {lead(c.s10.lead)}
          <div className="space-y-0 border-t border-[#ddd7c8]">
            {c.faqs.map((f, i) => (
              <div key={f.q} id={`faq-${i + 1}`} className="py-4 border-b border-[#ebe6d8] scroll-mt-6">
                <h3 className="font-mono text-[14.5px] font-bold text-[#23221d] mb-2 flex gap-3">
                  <span className="text-[#9a4a3a]">Q{i + 1}</span>
                  <span>{f.q}</span>
                </h3>
                <p className="text-[15px] leading-[1.7] text-[#3a382f] pl-0 sm:pl-11">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ═══════════ §11 — İSTEMCİ TARAFLI (WASM) VS BULUT ═══════════ */}
        <section id="sec-architecture" className="mb-14 scroll-mt-6">
          {sectionTitle('11', c.sArch.title)}
          {lead(c.sArch.lead)}
          {para(c.sArch.p1)}

          {tableWrap(
            c.sArch.tableLabel,
            'min-w-[700px]',
            <table className="w-full min-w-[700px] border-collapse">
              <thead>
                <tr>
                  <th className={th}>{c.sArch.th[0]}</th>
                  <th className={th}>{c.sArch.th[1]}</th>
                  <th className={th}>{c.sArch.th[2]}</th>
                </tr>
              </thead>
              <tbody>
                {c.sArch.rows.map((r) => (
                  <tr key={r[0]}>
                    <td className={`${td} font-mono font-bold whitespace-nowrap`}>{r[0]}</td>
                    <td className={td}>{r[1]}</td>
                    <td className={td}>{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {noteBox(c.sArch.noteLabel, c.sArch.noteText, 'plain')}
        </section>

        {/* ═══════════ §12 — ARAÇ REHBERLERİ ═══════════ */}
        <section id="sec-11" className="mb-14 scroll-mt-6">
          {sectionTitle('12', c.s11.title)}
          {lead(c.s11.lead)}
          <div className="space-y-6 mt-6">
            {categories.map((cat) => (
              <div key={cat.id} className="border border-[#ddd7c8] bg-[#fffef9]">
                <div className="font-mono text-[12px] uppercase tracking-[0.18em] text-[#6e6a5e] px-4 py-2 border-b border-[#ddd7c8] bg-[#f1eee4]">
                  {cat.title}
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2">
                  {tools
                    .filter((tool) => tool.categoryId === cat.id)
                    .map((tool) => {
                      // t() eksik anahtarda kendisini (anahtar metnini) string döndürür → defaultValue ile gerçek fallback
                      const toolTitle = t(`tools.${tool.id}.title`, { defaultValue: tool.title });
                      const toolSlug = t(`tools.${tool.id}.slug`, { defaultValue: tool.id });
                      return (
                        <li key={tool.id} className="border-b border-[#ebe6d8] sm:odd:border-r sm:odd:border-[#ebe6d8]">
                          <a
                            href={`${langPrefix}/${toolSlug}`}
                            onClick={(e) => {
                              e.preventDefault();
                              onNavigate('tool', tool.id);
                            }}
                            className="block px-4 py-2.5 text-[14.5px] text-[#3a382f] hover:bg-[#f3efe6] hover:text-[#9a4a3a] transition-colors"
                          >
                            {toolTitle} <span className="font-mono text-[12px] text-[#8a8474]">→</span>
                          </a>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* ═══════════ §13 — KAYNAKÇA ═══════════ */}
        <section id="references" className="mb-10 scroll-mt-6">
          {sectionTitle('13', c.s12.title)}
          <ol className="space-y-2.5 text-[14.5px] leading-[1.65] text-[#3a382f]">
            {REFERENCE_LIST.map(([text, url], i) => (
              <li key={i} id={`ref-${i + 1}`} className="flex gap-3 scroll-mt-6">
                <span className="font-mono text-[12px] text-[#9a4a3a] w-7 shrink-0">[{i + 1}]</span>
                <span>
                  {url ? (
                    <a href={url} target="_blank" rel="noopener noreferrer" className="underline decoration-[#ddd7c8] underline-offset-4 hover:text-[#9a4a3a]">
                      {text}
                    </a>
                  ) : (
                    text
                  )}
                </span>
              </li>
            ))}
          </ol>

          {noteBox(c.s12.noteLabel, c.s12.noteText)}

          <p className="font-mono text-[12.5px] text-[#6e6a5e] mt-4">
            {c.s12.llmNote}{' '}
            <a href="/llms-full.txt" className="text-[#9a4a3a] underline decoration-[#ddd7c8] underline-offset-4">
              https://pdfore.com/llms-full.txt
            </a>
          </p>
        </section>

        {/* ═══════════ DOKÜMAN ALTI ═══════════ */}
        <footer className="border-t-2 border-[#23221d] pt-5 font-mono text-[12px] uppercase tracking-[0.15em] text-[#6e6a5e] flex flex-wrap gap-x-6 gap-y-2">
          <span>{c.footer.line1}</span>
          <span>{render(c.footer.reviewed)}</span>
          <span>{c.footer.cite}</span>
        </footer>
      </div>
      </article>
    </div>
  );
}
