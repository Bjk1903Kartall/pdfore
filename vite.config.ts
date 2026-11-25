import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';
import {defineConfig, loadEnv, type Plugin} from 'vite';

// ════════════════════════════════════════════════════════════════════════
//  DEV SEO HEAD — SADECE `npm run dev` (apply: 'serve')
//
//  pre-render.cjs'in <head> üretim mantığının BİREBİR aynısı: aynı dil
//  JSON'larından aynı title/description/canonical/hreflang/og/twitter +
//  JSON-LD (schemas) + noscript SEO makalesi + kritik CSS yazılır.
//
//  `npm run build` bu plugin'i YÜKLEMEZ (apply: 'serve') → build çıktısı
//  bayt bayt DEĞİŞMEZ. server.ts'e dokunulmadı — server.ts zaten her
//  istekte vite.transformIndexHtml() çağırıyor; plugin tam oraya takılır.
// ════════════════════════════════════════════════════════════════════════

const DEV_NOINDEX_SLUGS = new Set([
  '404', 'seo-admin', 'panel', 'stealth-panel', 'upload-session', 'download-session', 'login', 'signup', 'dashboard',
]);

// pre-render.cjs getPageKey ile aynı eşleme (statik dosya adı ≠ JSON anahtarı)
const devPageKey = (slug: string): string =>
  slug === 'yardim' ? 'help'
  : slug === 'upload-session' ? 'qrUpload'
  : slug === 'download-session' ? 'qrDownload'
  : slug;

// pre-render.cjs getPageSlug ile aynı eşleme (TR: help → yardim)
const devPageSlug = (page: string, locale: string): string =>
  locale === 'tr' && page === 'help' ? 'yardim' : page;

function devSeoHeadPlugin(): Plugin {
  const localesDir = path.resolve(__dirname, 'src/locales');
  let cache = {sig: '', locales: [] as string[], data: {} as Record<string, any>};

  // translation.json'ları bir kez oku; dosya değişince (mtime) yenile
  const loadLocales = () => {
    const dirs = fs.readdirSync(localesDir).filter((f) =>
      fs.statSync(path.join(localesDir, f)).isDirectory(),
    );
    const files = dirs
      .map((l) => path.join(localesDir, l, 'translation.json'))
      .filter((f) => fs.existsSync(f));
    const sig = files.map((f) => `${f}:${fs.statSync(f).mtimeMs}`).join('|');
    if (cache.sig !== sig) {
      const data: Record<string, any> = {};
      for (const f of files) {
        const loc = path.basename(path.dirname(f));
        try {
          data[loc] = JSON.parse(fs.readFileSync(f, 'utf8'));
        } catch {
          data[loc] = {};
        }
      }
      cache = {sig, locales: dirs, data};
    }
    return cache;
  };

  const inject = (html: string, rawUrl: string): string => {
    // Primary Meta Tags bloğu yoksa şablon ya yabancı ya da zaten işlenmiş → dokunma
    const MARKER = /<!-- Primary Meta Tags -->[\s\S]*?<!-- End Primary Meta Tags -->/;
    if (!MARKER.test(html)) return html;

    const {locales, data} = loadLocales();

    // ── URL → locale + slug çözümleme (App.tsx rota çözümü ile aynı) ──
    let clean = String(rawUrl).split('?')[0].split('#')[0];
    if (clean.endsWith('/') && clean.length > 1) clean = clean.slice(0, -1);
    let segs = clean.split('/').filter(Boolean);
    let locale = 'en';
    if (segs.length && segs[0] === 'en') segs.shift();
    else if (segs.length && segs[0] !== 'en' && locales.includes(segs[0])) {
      locale = segs[0];
      segs.shift();
    }
    if (segs[segs.length - 1] === 'index.html') segs.pop();
    const reqSlug = segs.join('/');

    const t = data[locale] || {};
    const validHrefs = (arr: any): Array<{hreflang: string; href: string}> =>
      Array.isArray(arr) ? arr.filter((h) => h && h.hreflang && h.href) : [];

    const defaultHrefs = () => [
      {hreflang: 'x-default', href: 'https://pdfore.com/'},
      {hreflang: 'en', href: 'https://pdfore.com/'},
      ...locales.filter((l) => l !== 'en').map((l) => ({hreflang: l, href: `https://pdfore.com/${l}`})),
    ];

    const localeOgDefault = `https://pdfore.com/img/pdfore/social/${['tr', 'es'].includes(locale) ? locale : 'en'}/pdfore.png`;

    let title = '';
    let description = '';
    let keywords = '';
    let ogTitle = '';
    let ogDescription = '';
    let ogImage = 'https://pdfore.com/img/pdfore/social/en-US/pdfore.png';
    let ogType = 'website';
    let robots = 'index, follow';
    let seoArticle = '';
    let twitterCard = 'summary_large_image';
    let twitterTitle = '';
    let twitterDescription = '';
    let twitterImage = '';
    let hreflangs: Array<{hreflang: string; href: string}> = defaultHrefs();
    let canonicalSlug = '';
    let pageKey = '';
    let twitterUrlOverride: string | undefined;
    let twitterUrlIsDefault = true;

    if (reqSlug === '') {
      // ── ANA SAYFA (pre-render "home" dalı ile aynı) ──
      pageKey = 'home';
      const homeSeo = t.seo && t.seo.home ? t.seo.home : {};
      title = homeSeo.title || (locale === 'tr' ? 'PDFore - Ücretsiz, Hızlı ve Güvenli Online PDF Araçları' : 'PDFore - Free Online PDF Tools');
      description = homeSeo.description || 'PDF manipulation toolkit.';
      keywords = homeSeo.keywords || 'pdf tools, free pdf, online pdf editor, pdf merger, pdf converter';
      ogTitle = homeSeo.ogTitle || title;
      ogDescription = homeSeo.ogDescription || description;
      ogImage = homeSeo.ogImage || localeOgDefault;
      ogType = homeSeo.ogType || 'website';
      if (homeSeo.robots) robots = homeSeo.robots;
      twitterCard = homeSeo.twitterCard || 'summary_large_image';
      twitterTitle = homeSeo.twitterTitle || title;
      twitterDescription = homeSeo.twitterDescription || description;
      twitterImage = homeSeo.twitterImage || ogImage;
      twitterUrlOverride = homeSeo.twitterUrl;
      twitterUrlIsDefault = false;
      // hreflang: boş dizi = kullanıcı SİLDİ → hiç üretme. Anahtar yoksa varsayılan kalır.
      if (Array.isArray(homeSeo.hreflangs)) {
        if (homeSeo.hreflangs.length === 0) hreflangs = [];
        else { const v = validHrefs(homeSeo.hreflangs); if (v.length > 0) hreflangs = v; }
      }
      canonicalSlug = '';
    } else {
      // ── ARAÇ mı? (locale slug, EN slug ve araç id hepsini kabul et) ──
      const enTools = data.en && data.en.tools ? data.en.tools : {};
      let toolKey: string | null = null;
      let toolData: any = null;
      for (const key of Object.keys(t.tools || {})) {
        const td = t.tools[key];
        if (!td) continue;
        const candidates = [td.slug, key, enTools[key] ? enTools[key].slug : null];
        if (candidates.includes(reqSlug)) {
          toolKey = key;
          toolData = td;
          break;
        }
      }

      if (toolData && toolKey) {
        // ── ARAÇ SAYFASI (pre-render isTool dalı ile aynı) ──
        // schemas anahtarları toolKey değil SLUG ile kayıtlı
        // (pre-render: pageKey = getPageKey(slug) → schemas[slug])
        canonicalSlug = toolData.slug || toolKey;
        pageKey = canonicalSlug;
        const s = toolData.seo || {};
        title = s.title || toolData.title || '';
        description = s.description || toolData.description || 'PDF manipulation toolkit.';
        keywords = s.keywords || toolData.keywords || 'pdf tools, free pdf, online pdf editor, pdf merger, pdf converter';
        ogTitle = s.ogTitle || title;
        ogDescription = s.ogDescription || description;
        ogImage = s.ogImage || localeOgDefault;
        ogType = s.ogType || 'website';
        if (s.robots) robots = s.robots;
        seoArticle = toolData.seoArticle || '';
        twitterCard = s.twitterCard || 'summary_large_image';
        twitterTitle = s.twitterTitle || title;
        twitterDescription = s.twitterDescription || description;
        twitterImage = s.twitterImage || ogImage;
        twitterUrlOverride = s.twitterUrl;
        twitterUrlIsDefault = false;
        // hreflang: boş dizi = kullanıcı SİLDİ → hiç üretme. Anahtar yoksa varsayılan kalır.
        if (Array.isArray(s.hreflangs) && s.hreflangs.length === 0) {
          hreflangs = [];
        } else {
        const v = validHrefs(s.hreflangs);
        if (v.length > 0) {
          hreflangs = v;
        } else {
          const forLocale = (l: string) => {
            const locData = data[l] || {};
            const tSlug = locData.tools && locData.tools[toolKey!] ? locData.tools[toolKey!].slug : toolKey;
            return `https://pdfore.com${l === 'en' ? '' : `/${l}`}/${tSlug}`;
          };
          const enHref = forLocale('en');
          hreflangs = [
            {hreflang: 'x-default', href: enHref},
            {hreflang: 'en', href: enHref},
            ...locales.filter((l) => l !== 'en').map((l) => ({hreflang: l, href: forLocale(l)})),
          ];
        }
        } // ← hreflang silme else bloğu kapandı
      } else {
        const pKey = devPageKey(reqSlug);
        if (t.pages && t.pages[pKey]) {
          // ── STATİK SAYFA (pre-render pages dalı ile aynı) ──
          pageKey = pKey;
          canonicalSlug = devPageSlug(pKey, locale);
          const p = t.pages[pKey];
          const s = p && typeof p.seo === 'object' ? p.seo : {};
          title = s.title || p.title || '';
          description = s.description || p.description || 'PDF manipulation toolkit.';
          keywords = s.keywords || p.keywords || 'pdf tools, free pdf, online pdf editor, pdf merger, pdf converter';
          ogTitle = s.ogTitle || p.ogTitle || title;
          ogDescription = s.ogDescription || p.ogDescription || description;
          ogImage = s.ogImage || p.ogImage || localeOgDefault;
          ogType = s.ogType || p.ogType || 'website';
          const pageRobots = s.robots || p.robots;
          if (pageRobots) robots = pageRobots;
          twitterCard = s.twitterCard || p.twitterCard || 'summary_large_image';
          twitterTitle = s.twitterTitle || p.twitterTitle || title;
          twitterDescription = s.twitterDescription || p.twitterDescription || description;
          twitterImage = s.twitterImage || p.twitterImage || ogImage;
          twitterUrlOverride = s.twitterUrl || p.twitterUrl;
          twitterUrlIsDefault = false;
          // hreflang: boş dizi = kullanıcı SİLDİ → hiç üretme. Anahtar yoksa varsayılan kalır.
          if (Array.isArray(p.hreflangs) && p.hreflangs.length === 0) {
            hreflangs = [];
          } else {
          const v = validHrefs(p.hreflangs);
          if (v.length > 0) {
            hreflangs = v;
          } else {
            const forLocale = (l: string) => {
              const pSlug = devPageSlug(canonicalSlug, l);
              return `https://pdfore.com${l === 'en' ? '' : `/${l}`}/${pSlug === 'home' ? '' : pSlug}`;
            };
            const enHref = forLocale('en');
            hreflangs = [
              {hreflang: 'x-default', href: enHref},
              {hreflang: 'en', href: enHref},
              ...locales.filter((l) => l !== 'en').map((l) => ({hreflang: l, href: forLocale(l)})),
            ];
          }
          } // ← hreflang silme else bloğu kapandı
        } else {
          // ── BİLİNMEYEN YOL → 404 (pre-render '404' dalı ile aynı) ──
          pageKey = '404';
          canonicalSlug = '404';
          title = locale === 'tr' ? 'PDFore - Ücretsiz Online PDF Araçları' : 'PDFore - Free Online PDF Tools';
          description = title;
          ogTitle = title;
          ogDescription = description;
          twitterTitle = title;
          twitterDescription = description;
          twitterImage = ogImage;
          title = locale === 'tr' ? 'Sayfa Bulunamadı - pdfore.com' : 'Page Not Found - pdfore.com';
          description = locale === 'tr' ? 'Aradığınız sayfa bulunamadı.' : 'The page you are looking for does not exist.';
          ogTitle = title;
          ogDescription = description;
          twitterTitle = title;
          twitterDescription = description;
        }
      }
    }

    // Admin / oturum / 404 asla indekslenmesin
    if (DEV_NOINDEX_SLUGS.has(canonicalSlug)) robots = 'noindex, nofollow';

    // ── Canonical (pre-render ile birebir) ──
    const locPrefix = locale === 'en' ? '' : `/${locale}`;
    let finalCanonical = `https://pdfore.com${locPrefix}${canonicalSlug ? `/${canonicalSlug}` : ''}`;
    if (finalCanonical === 'https://pdfore.com') finalCanonical += '/';
    const finalTwitterUrl = twitterUrlOverride || (twitterUrlIsDefault ? finalCanonical : finalCanonical);

    // ── SEO metin bloğu (pre-render seoText ile birebir) ──
    let seoText = `  <title>${title}</title>
  <meta name="title" content="${title}" />
  <meta name="description" content="${description}" />
  <meta name="keywords" content="${keywords}" />
  <meta name="author" content="pdfore.com" />
  <meta name="robots" content="${robots}" />
  <meta name="theme-color" content="#2563eb" />
  <link rel="canonical" href="${finalCanonical}" />`;

    hreflangs.forEach((hl) => {
      seoText += `\n  <link rel="alternate" hreflang="${hl.hreflang}" href="${hl.href}" />`;
    });

    const OG_LOCALES: Record<string, string> = {
      en: 'en_US', tr: 'tr_TR', es: 'es_ES', de: 'de_DE', fr: 'fr_FR',
      it: 'it_IT', pt: 'pt_PT', nl: 'nl_NL', pl: 'pl_PL', ru: 'ru_RU',
      uk: 'uk_UA', ar: 'ar_AR', fa: 'fa_IR', he: 'he_IL', hi: 'hi_IN',
      bn: 'bn_BD', ur: 'ur_PK', id: 'id_ID', ms: 'ms_MY', th: 'th_TH',
      vi: 'vi_VN', ja: 'ja_JP', ko: 'ko_KR', zh: 'zh_CN', sv: 'sv_SE',
      no: 'nb_NO', da: 'da_DK', fi: 'fi_FI', cs: 'cs_CZ', sk: 'sk_SK',
      ro: 'ro_RO', hu: 'hu_HU', el: 'el_GR', bg: 'bg_BG', hr: 'hr_HR',
      sr: 'sr_RS', sl: 'sl_SI', lt: 'lt_LT', lv: 'lv_LV', et: 'et_EE',
      ca: 'ca_ES', eu: 'eu_ES', gl: 'gl_ES', af: 'af_ZA', sw: 'sw_KE',
      tl: 'tl_PH', az: 'az_AZ', kk: 'kk_KZ', uz: 'uz_UZ', ka: 'ka_GE',
    };
    const ogLocale = OG_LOCALES[locale] || `${locale}_${locale.toUpperCase()}`;

    seoText += `\n  
  <meta property="og:type" content="${ogType}" />
  <meta property="og:url" content="${finalCanonical}" />
  <meta property="og:title" content="${ogTitle}" />
  <meta property="og:description" content="${ogDescription}" />
  <meta property="og:image" content="${ogImage}" />
  <meta property="og:site_name" content="PDFore" />
  <meta property="og:locale" content="${ogLocale}" />
  <meta name="twitter:card" content="${twitterCard}" />
  <meta name="twitter:url" content="${finalTwitterUrl}" />
  <meta name="twitter:title" content="${twitterTitle}" />
  <meta name="twitter:description" content="${twitterDescription}" />
  <meta name="twitter:image" content="${twitterImage}" />`;

    // ── JSON-LD şemaları (pre-render schemasText ile birebir) ──
    const schemas: any[] = t.schemas && t.schemas[pageKey] ? t.schemas[pageKey] : [];
    let schemasText = '';
    schemas.forEach((schema) => {
      schemasText += `\n  <script type="application/ld+json">\n  ${JSON.stringify(schema, null, 2).replace(/\n/g, '\n  ')}\n  <\/script>`;
    });

    // ── noscript SEO makalesi (sadece araçlarda, pre-render ile birebir) ──
    const seoArticleHtml = seoArticle ? `\n  <noscript>${seoArticle}</noscript>` : '';

    // ── Şablona uygula (pre-render replace'leri ile birebir) ──
    let out = html;
    out = out.replace(/lang="en"/, `lang="${locale}"`);

    const criticalCSS = `<style>body{background-color:#f8fafc;font-family:"Inter", ui-sans-serif, system-ui, sans-serif;margin:0;}</style>`;
    if (/<link rel="stylesheet"([^>]+)>/.test(out)) {
      out = out.replace(/<link rel="stylesheet"([^>]+)>/, (_m, attrs: string) =>
        `${criticalCSS}\n    <link rel="stylesheet"${attrs}>`,
      );
    } else {
      // Dev şablonunda stylesheet linki olmayabilir (CSS JS ile yüklenir)
      out = out.replace('</head>', `  ${criticalCSS}\n  </head>`);
    }

    out = out.replace(MARKER, seoText + schemasText);
    out = out.replace('<div id="ssr-seo-article"></div>', seoArticleHtml);
    return out;
  };

  return {
    name: 'dev-seo-head',
    apply: 'serve',
    transformIndexHtml(html: string, ctx: any) {
      try {
        const url = String((ctx && (ctx.path || ctx.originalUrl)) || '/');
        return inject(html, url);
      } catch (e) {
        console.warn('[dev-seo-head] atlandı:', (e as Error).message);
        return html;
      }
    },
  };
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss(), devSeoHeadPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    worker: {
      format: 'es',
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
    build: {
      rollupOptions: {
        output: {
          chunkFileNames: 'assets/[name]-[hash].js',
          entryFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash].[ext]',
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react-dom')) return 'vendor-react';
              if (id.includes('motion') || id.includes('framer')) return 'vendor-motion';
              if (id.includes('pdfjs-dist')) return 'vendor-pdf';
              if (id.includes('socket.io')) return 'vendor-socket';
              if (id.includes('@dnd-kit')) return 'vendor-dnd';
              if (id.includes('@supabase')) return 'vendor-supabase';
              if (id.includes('lucide') || id.includes('helmet')) return 'vendor-ui';
              return 'vendor-misc';
            }
          },
        },
      },
      minify: 'terser',
      terserOptions: {
        mangle: {
          toplevel: true,
        },
        compress: {
          drop_console: true,
          drop_debugger: true,
        },
        format: {
          comments: false,
        },
      },
      cssMinify: true,
    },
  };
});
