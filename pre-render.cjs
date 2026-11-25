const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// ═══════════════════════════════════════════════════════════════════════
// ÖMÜR BOYU GARANTİ — pdf.js SÜRÜM SENKRONU
// pdf.mjs (ana) ile pdf.worker.min.mjs (worker) AYNI sürümde olmak ZORUNDA.
// Aksi hâlde protokol uyuşmazlığı → TÜM PDF'ler sessizce çöker (beyaz kart).
// Bugün dosyalar elle kopyalanmıştı; `npm install` yeni sürüm çekince bayatlar.
// Bu adım her build'de node_modules'teki dosyayı public/ VE dist/ üzerine
// kopyalar → sürüm uyumsuzluğu imkânsız hâle gelir.
// (package.json'a dokunulmadı; mevcut build zincirinin parçası.)
// ═══════════════════════════════════════════════════════════════════════
try {
  const srcWorker = path.join(__dirname, 'node_modules', 'pdfjs-dist', 'build', 'pdf.worker.min.mjs');
  if (fs.existsSync(srcWorker)) {
    const want = fs.readFileSync(srcWorker);
    for (const dest of [
      path.join(__dirname, 'public', 'pdf.worker.min.mjs'),
      path.join(__dirname, 'dist', 'pdf.worker.min.mjs'),
    ]) {
      let same = false;
      try { same = fs.readFileSync(dest).equals(want); } catch {}
      if (!same) {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, want);
        console.log(`[Sync] pdf.worker.min.mjs → ${path.relative(__dirname, dest)} (sürüm eşitlendi)`);
      }
    }
    // Bootstrap dosyaları da public kökünde ve build'e dahil değil — kopya garantisi.
    for (const f of ['ios-worker-cap.js']) {
      const s = path.join(__dirname, 'public', f);
      const d = path.join(__dirname, 'dist', f);
      if (fs.existsSync(s)) {
        let same = false;
        try { same = fs.readFileSync(d).equals(fs.readFileSync(s)); } catch {}
        if (!same) { fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(s, d); }
      }
    }
  }
} catch (e) {
  console.warn('[Sync] pdf.js worker senkronu atlandı:', e.message);
}

const distPath = path.join(__dirname, 'dist');
const localesDir = path.join(__dirname, 'src/locales');

// Dinamik diller: src/locales klasörü altındaki klasör isimleri okunur
let locales = ['en', 'tr']; // Fallback
if (fs.existsSync(localesDir)) {
  locales = fs.readdirSync(localesDir).filter(item => {
    return fs.statSync(path.join(localesDir, item)).isDirectory();
  });
}

// Çeviri verilerini yükle
const localesData = {};
locales.forEach(loc => {
  const transPath = path.join(localesDir, loc, 'translation.json');
  if (fs.existsSync(transPath)) {
    localesData[loc] = JSON.parse(fs.readFileSync(transPath, 'utf8'));
  } else {
    console.warn(`[Pre-Render] Çeviri dosyası bulunamadı, atlanıyor: ${transPath}`);
    localesData[loc] = {};
  }
});

// Statik sayfalar listesi
const staticPages = [
  'privacy', 'terms', 'api', 'help', 'docs', 'login', 'signup', 'workspace', 'dashboard',
  // Panelin hazır head meta'sı + SSR root içeriği OLMAYAN sayfalar (yoksa home HTML'i servis edilir → hydration hatası)
  'seo-admin', 'panel', 'stealth-panel', 'upload-session', 'download-session'
];

// Statik dosya adı ≠ çeviri JSON anahtarı olabilir (TR: yardim→help, oturum: qrUpload/qrDownload)
const getPageKey = (slug) => {
  if (slug === 'yardim') return 'help';
  if (slug === 'upload-session') return 'qrUpload';
  if (slug === 'download-session') return 'qrDownload';
  return slug;
};

// SEO'ya kapalı sayfalar (admin/oturum/404) Google'a çıkmasın
const noindexSlugs = new Set(['404', 'seo-admin', 'panel', 'stealth-panel', 'upload-session', 'download-session', 'login', 'signup', 'dashboard']);

// Dil spesifik statik sayfa slug eşleştirmeleri
const getPageSlug = (page, locale) => {
  if (locale === 'tr' && page === 'help') {
    return 'yardim';
  }
  return page;
};

// Klasör üretme ve dosya kaydetme yardımcısı
function saveHtmlFile(targetRelativePath, htmlContent) {
  const fullPath = path.join(distPath, targetRelativePath);
  const dirName = path.dirname(fullPath);
  if (!fs.existsSync(dirName)) {
    fs.mkdirSync(dirName, { recursive: true });
  }
  fs.writeFileSync(fullPath, htmlContent, 'utf8');
}

async function runPreRender() {
  console.log('🚀 [Pre-Render] Statik Sayfa Ön-Derleme Otomasyonu Başlatıldı...');

  const templatePath = path.join(distPath, 'index.html');
  if (!fs.existsSync(templatePath)) {
    console.error('❌ [Pre-Render] Hata: dist/index.html şablonu bulunamadı! Lütfen önce "npm run build" yapın.');
    process.exit(1);
  }

  const template = fs.readFileSync(templatePath, 'utf8');

  // ─── Gerçek React SSR render (PHP gibi HTML'de hazır içerik) ───────────
  // dist/ssr-bundle içinde üretilen SSR girişini yükle; yüklenemezse eski davranışa düş.
  let renderPage = null;
  // Client ile birebir aynı origin kullanılmalı (hydration mismatch olmasın)
  const SSR_ORIGIN = process.env.PUBLIC_ORIGIN || 'https://pdfore.com';
  try {
    const ssrAssetsDir = path.join(distPath, 'ssr-bundle', 'assets');
    const entryFile = fs.readdirSync(ssrAssetsDir).find(f => /^ssr-entry-.*\.js$/.test(f));
    if (entryFile) {
      const mod = await import(pathToFileURL(path.join(ssrAssetsDir, entryFile)).href);
      if (typeof mod.renderPage === 'function') renderPage = (url) => mod.renderPage(url, SSR_ORIGIN);
    }
  } catch (e) {
    console.warn('⚠️  [Pre-Render] SSR render modülü yüklenemedi, sadece meta ön-derleme yapılacak:', e.message);
  }

  // Sayfa içeriğini template'teki boş #root div'inin içine yazar
  async function injectRoot(html, url) {
    if (!renderPage) return html;
    try {
      let content = await renderPage(url);
      // React.lazy sınırı ilk render'da askıya kaldıysa React bir "client render"
      // marker'ı basar (renderToString Suspense desteklemez). Lazy chunk zaten
      // yüklü olduğundan kısa bekleyiş + tekrar render TAM içerik üretir.
      const isSuspended = (s) => Boolean(s && (
        s.includes('data-msg=') ||
        s.includes('<!--$?-->') ||
        s.includes('border-t-transparent rounded-full animate-spin')
      ));
      for (let attempt = 0; attempt < 12 && isSuspended(content); attempt++) {
        await new Promise(r => setTimeout(r, 30));
        content = await renderPage(url);
      }
      if (content && content.trim()) {
        if (isSuspended(content)) {
          console.warn(`⚠️  [Pre-Render] ${url}: Suspense sınırı SSR'de çözülemedi, istemci render'a düşülecek.`);
        }
        return html.replace('<div id="root"></div>', `<div id="root">${content}</div>`);
      }
    } catch (e) {
      console.warn(`⚠️  [Pre-Render] SSR render başarısız (${url}):`, e.message);
    }
    return html;
  }

  // Her dil için şema ve meta üretme mantığı
  function generateHtml(locale, slug, isTool = false, toolKey = '', toolData = null) {
    const t = localesData[locale] || {};
    const pageKey = getPageKey(slug);
    // Panel'den gelen bozuk/eksik hreflang kayıtları (ör. boş hreflang="") asla
    // <head>'e girmesin — istemci App effect'i de AYNI filtreyi uygular.
    const validHrefs = (arr) => Array.isArray(arr) ? arr.filter(h => h && h.hreflang && h.href) : [];
    let title = '';
    let description = '';
    let keywords = '';
    const canonicalPath = isTool ? `/${slug}` : (slug === 'home' ? '' : `/${slug}`);
    const locPrefix = locale === 'en' ? '' : `/${locale}`;
    let finalCanonical = `https://pdfore.com${locPrefix}${canonicalPath}`;
    // Kök URL slash'sız kalmasın: sitemap.xml ve hreflang slash'lı (https://pdfore.com/)
    // gösteriyor. İkisi farklı URL görünce Google "kopya içerik" hatası veriyor.
    // (Sadece EN kökü: /tr ve /es slash'sız kalır — sitemap ile aynı.)
    if (finalCanonical === 'https://pdfore.com') finalCanonical += '/';
    
    let hreflangs = [
      { hreflang: 'x-default', href: 'https://pdfore.com/' },
      { hreflang: 'en', href: 'https://pdfore.com/' },
      ...locales.filter(l => l !== 'en').map(l => ({ hreflang: l, href: `https://pdfore.com/${l}` }))
    ];
    let ogTitle = '';
    let ogDescription = '';
    let ogImage = 'https://pdfore.com/img/pdfore/social/en-US/pdfore.png';
    let ogType = 'website';
    let robots = 'index, follow';
    let seoArticle = '';

    let twitterCard = 'summary_large_image';
    let twitterUrl = finalCanonical;
    let twitterTitle = '';
    let twitterDescription = '';
    let twitterImage = '';

    if (slug === 'home') {
      const homeSeo = t.seo && t.seo.home ? t.seo.home : {};
      title = homeSeo.title || (locale === 'tr' ? 'PDFore - Ücretsiz, Hızlı ve Güvenli Online PDF Araçları' : 'PDFore - Free Online PDF Tools');
      description = homeSeo.description || 'PDF manipulation toolkit.';
      keywords = homeSeo.keywords || 'pdf tools, free pdf, online pdf editor, pdf merger, pdf converter';
      ogTitle = homeSeo.ogTitle || title;
      ogDescription = homeSeo.ogDescription || description;
      ogImage = homeSeo.ogImage || `https://pdfore.com/img/pdfore/social/${['tr', 'es'].includes(locale) ? locale : 'en'}/pdfore.png`;
      ogType = homeSeo.ogType || 'website';
      if (homeSeo.robots) robots = homeSeo.robots;

      twitterCard = homeSeo.twitterCard || 'summary_large_image';
      twitterUrl = homeSeo.twitterUrl || finalCanonical;
      twitterTitle = homeSeo.twitterTitle || title;
      twitterDescription = homeSeo.twitterDescription || description;
      twitterImage = homeSeo.twitterImage || ogImage;

      // hreflang: boş dizi = kullanıcı SİLDİ → hiç üretme. Anahtar yoksa varsayılan kalır.
      if (Array.isArray(homeSeo.hreflangs)) {
        if (homeSeo.hreflangs.length === 0) hreflangs = [];
        else { const vHomeHrefs = validHrefs(homeSeo.hreflangs); if (vHomeHrefs.length > 0) hreflangs = vHomeHrefs; }
      }
    } else if (isTool && toolData) {
      const s = toolData.seo || {};
      title = s.title || toolData.title || '';
      description = s.description || toolData.description || 'PDF manipulation toolkit.';
      keywords = s.keywords || toolData.keywords || 'pdf tools, free pdf, online pdf editor, pdf merger, pdf converter';
      ogTitle = s.ogTitle || title;
      ogDescription = s.ogDescription || description;
      ogImage = s.ogImage || `https://pdfore.com/img/pdfore/social/${['tr', 'es'].includes(locale) ? locale : 'en'}/pdfore.png`;
      ogType = s.ogType || 'website';
      if (s.robots) robots = s.robots;
      seoArticle = toolData.seoArticle || '';

      twitterCard = s.twitterCard || 'summary_large_image';
      twitterUrl = s.twitterUrl || finalCanonical;
      twitterTitle = s.twitterTitle || title;
      twitterDescription = s.twitterDescription || description;
      twitterImage = s.twitterImage || ogImage;

    // hreflang: boş dizi = kullanıcı SİLDİ → hiç üretme. Anahtar yoksa varsayılan kalır.
    if (Array.isArray(s.hreflangs) && s.hreflangs.length === 0) {
      hreflangs = [];
    } else {
    const vToolHrefs = validHrefs(s.hreflangs);
    hreflangs = vToolHrefs.length > 0 ? vToolHrefs : (() => {
      const forLocale = (l) => {
        const locData = localesData[l] || {};
        const tSlug = locData.tools && locData.tools[toolKey] ? locData.tools[toolKey].slug : toolKey;
        return `https://pdfore.com${l === 'en' ? '' : `/${l}`}/${tSlug}`;
      };
      const enHref = forLocale('en');
      // x-default + en + diğer diller — istemci App effect'i birebir aynı seti üretir
      return [
        { hreflang: 'x-default', href: enHref },
        { hreflang: 'en', href: enHref },
        ...locales.filter(l => l !== 'en').map(l => ({ hreflang: l, href: forLocale(l) }))
      ];
    })();
    } // ← araç hreflang else bloğu kapandı

    } else if (t.pages && t.pages[pageKey]) {
      const p = t.pages[pageKey];
      // İstemci App effect'i `pages.X.seo.*` okur; statik de BİREBİR aynı önceliği
      // izlesin (seo > üst seviye) → build ile istemci asla farklı değer üretmesin.
      const s = (p.seo && typeof p.seo === 'object') ? p.seo : {};
      title = s.title || p.title || '';
      description = s.description || p.description || 'PDF manipulation toolkit.';
      keywords = s.keywords || p.keywords || 'pdf tools, free pdf, online pdf editor, pdf merger, pdf converter';
      ogTitle = s.ogTitle || p.ogTitle || title;
      ogDescription = s.ogDescription || p.ogDescription || description;
      ogImage = s.ogImage || p.ogImage || `https://pdfore.com/img/pdfore/social/${['tr', 'es'].includes(locale) ? locale : 'en'}/pdfore.png`;
      ogType = s.ogType || p.ogType || 'website';
      const pageRobots = s.robots || p.robots;
      if (pageRobots) robots = pageRobots;

      twitterCard = s.twitterCard || p.twitterCard || 'summary_large_image';
      twitterUrl = s.twitterUrl || p.twitterUrl || finalCanonical;
      twitterTitle = s.twitterTitle || p.twitterTitle || title;
      twitterDescription = s.twitterDescription || p.twitterDescription || description;
      twitterImage = s.twitterImage || p.twitterImage || ogImage;

      // hreflang: boş dizi = kullanıcı SİLDİ → hiç üretme. Anahtar yoksa varsayılan kalır.
      if (Array.isArray(p.hreflangs) && p.hreflangs.length === 0) {
        hreflangs = [];
      } else {
      const vPageHrefs = validHrefs(p.hreflangs);
      hreflangs = vPageHrefs.length > 0 ? vPageHrefs : (() => {
        const forLocale = (l) => {
          const pSlug = getPageSlug(slug, l);
          return `https://pdfore.com${l === 'en' ? '' : `/${l}`}/${pSlug === 'home' ? '' : pSlug}`;
        };
        const enHref = forLocale('en');
        // x-default + en + diğer diller — istemci App effect'i birebir aynı seti üretir
        return [
          { hreflang: 'x-default', href: enHref },
          { hreflang: 'en', href: enHref },
          ...locales.filter(l => l !== 'en').map(l => ({ hreflang: l, href: forLocale(l) }))
        ];
      })();
      } // ← hreflang silme else bloğu kapandı
    } else {
      title = locale === 'tr' ? 'PDFore - Ücretsiz Online PDF Araçları' : 'PDFore - Free Online PDF Tools';
      description = title;
      ogTitle = title;
      ogDescription = description;
      twitterCard = 'summary_large_image';
      twitterUrl = finalCanonical;
      twitterTitle = title;
      twitterDescription = description;
      twitterImage = ogImage;
    }

    // 404 sayfası: genel başlık yerine gerçek, diline uygun başlık
    if (slug === '404') {
      title = locale === 'tr' ? 'Sayfa Bulunamadı - pdfore.com' : 'Page Not Found - pdfore.com';
      description = locale === 'tr' ? 'Aradığınız sayfa bulunamadı.' : 'The page you are looking for does not exist.';
      ogTitle = title;
      ogDescription = description;
      twitterTitle = title;
      twitterDescription = description;
    }

    // Admin / oturum / 404 sayfaları asla indekslenmesin
    if (noindexSlugs.has(slug)) robots = 'noindex, nofollow';

    let seoText = `  <title>${title}</title>
  <meta name="title" content="${title}" />
  <meta name="description" content="${description}" />
  <meta name="keywords" content="${keywords}" />
  <meta name="author" content="pdfore.com" />
  <meta name="robots" content="${robots}" />
  <meta name="theme-color" content="#2563eb" />
  <link rel="canonical" href="${finalCanonical}" />`;

    hreflangs.forEach(hl => {
      seoText += `\n  <link rel="alternate" hreflang="${hl.hreflang}" href="${hl.href}" />`;
    });

    const OG_LOCALES = {
      en: 'en_US', tr: 'tr_TR', es: 'es_ES', de: 'de_DE', fr: 'fr_FR',
      it: 'it_IT', pt: 'pt_PT', nl: 'nl_NL', pl: 'pl_PL', ru: 'ru_RU',
      uk: 'uk_UA', ar: 'ar_AR', fa: 'fa_IR', he: 'he_IL', hi: 'hi_IN',
      bn: 'bn_BD', ur: 'ur_PK', id: 'id_ID', ms: 'ms_MY', th: 'th_TH',
      vi: 'vi_VN', ja: 'ja_JP', ko: 'ko_KR', zh: 'zh_CN', sv: 'sv_SE',
      no: 'nb_NO', da: 'da_DK', fi: 'fi_FI', cs: 'cs_CZ', sk: 'sk_SK',
      ro: 'ro_RO', hu: 'hu_HU', el: 'el_GR', bg: 'bg_BG', hr: 'hr_HR',
      sr: 'sr_RS', sl: 'sl_SI', lt: 'lt_LT', lv: 'lv_LV', et: 'et_EE',
      ca: 'ca_ES', eu: 'eu_ES', gl: 'gl_ES', af: 'af_ZA', sw: 'sw_KE',
      tl: 'tl_PH', az: 'az_AZ', kk: 'kk_KZ', uz: 'uz_UZ', ka: 'ka_GE'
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
  <meta name="twitter:url" content="${twitterUrl}" />
  <meta name="twitter:title" content="${twitterTitle}" />
  <meta name="twitter:description" content="${twitterDescription}" />
  <meta name="twitter:image" content="${twitterImage}" />`;

    // Google Zengin Şemaları Enjekte Etme
    let schemas = [];
    if (t.schemas) {
      schemas = t.schemas[pageKey] || [];
    }

    let schemasText = '';
    schemas.forEach(schema => {
      schemasText += `\n  <script type="application/ld+json">\n  ${JSON.stringify(schema, null, 2).replace(/\n/g, '\n  ')}\n  <\/script>`;
    });

    // Noscript SEO makalesi (Daha hızlı indekslenme için)
    const seoArticleHtml = seoArticle ? `\n  <noscript>${seoArticle}</noscript>` : '';

    let outputHtml = template;
    // HTML Dil Niteliklerini değiştir
    outputHtml = outputHtml.replace(/lang="en"/, `lang="${locale}"`);

    // Async load CSS and inline Critical CSS
    const criticalCSS = `<style>body{background-color:#f8fafc;font-family:"Inter", ui-sans-serif, system-ui, sans-serif;margin:0;}</style>`;
    outputHtml = outputHtml.replace(/<link rel="stylesheet"([^>]+)>/, (match, attrs) => {
      return `${criticalCSS}\n    <link rel="stylesheet"${attrs}>`;
    });

    const fullSeoText = seoText + '\n' + schemasText;
    outputHtml = outputHtml.replace(/<!-- Primary Meta Tags -->[\s\S]*?<!-- End Primary Meta Tags -->/, fullSeoText);

    outputHtml = outputHtml.replace('<div id="ssr-seo-article"></div>', seoArticleHtml);

    return outputHtml;
  }

  // --- 1 & 2. ANA SAYFA VE STATİK SAYFALARI RENDER ET ---
  // Lazy görevler: sırayla çalıştırılır (paralel olsaydı aynı i18n nesnesinde dil yarışı → #418)
  const pendingTasks = [];
  locales.forEach(locale => {
    // Ana sayfa
    const homePath = locale === 'en' ? 'index.html' : `${locale}/index.html`;
    const homeUrl = locale === 'en' ? '/' : `/${locale}/`;
    pendingTasks.push(async () => {
      const html = await injectRoot(generateHtml(locale, 'home'), homeUrl);
      saveHtmlFile(homePath, html);
      console.log(`✅ ${locale.toUpperCase()} Ana Sayfa Ön-Derlendi (${homePath})`);
    });

    // Statik Sayfalar
    staticPages.forEach(page => {
      const pageSlug = getPageSlug(page, locale);
      const savePath = locale === 'en' 
        ? `${pageSlug}/index.html` 
        : `${locale}/${pageSlug}/index.html`;
      // Oturum sayfaları gerçek URL'de /upload-session/<id> şeklinde gelir;
      // SSR onu doğru routeda görsün diye sahte bir id ile render edilir.
      const needsDummyId = page === 'upload-session' || page === 'download-session';
      const renderUrl = locale === 'en' ? `/${pageSlug}` : `/${locale}/${pageSlug}`;
      const pageUrl = needsDummyId ? `${renderUrl}/ssr-build` : renderUrl;
      pendingTasks.push(async () => {
        const html = await injectRoot(generateHtml(locale, pageSlug), pageUrl);
        saveHtmlFile(savePath, html);
      });
    });
  });
  // Sıralı render: her renderPage aynı i18n nesnesini paylaştığı için
  // paralel çalışırsa dil yarışı olur → hydration mismatch (#418)
  for (const task of pendingTasks) await task();
  console.log(`✅ Tüm Statik Sayfalar Ön-Derlendi`);

  // --- 3. 404 SAYFALARI (bilinmeyen URL'ler için doğru dilde, hazır ve SSR'lı) ---
  for (const locale of locales) {
    const notFoundUrl = locale === 'en' ? '/404-not-found' : `/${locale}/404-not-found`;
    const savePath = locale === 'en' ? '404.html' : `${locale}/404.html`;
    const html = await injectRoot(generateHtml(locale, '404'), notFoundUrl);
    saveHtmlFile(savePath, html);
  }
  console.log(`✅ 404 Sayfaları Ön-Derlendi (404.html + dil klasörleri)`);

  // --- 4. DİNAMİK ARAÇ SAYFALARINI RENDER ET ---
  let toolCount = 0;
  const toolTasks = [];
  // İstemci rota çözümü {aktif dil slug, EN slug, id} kabul eder. Bu URL'ler için
  // dosya üretilmez → sunucu tool-aliases.json ile gerçek slug dosyasına yönlendirir
  // (200 + doğru canonical; 404 veya SSR/istemci uyuşmazlığı olmaz).
  const toolAliasMap = {};
  locales.forEach(locale => {
    const t = localesData[locale] || {};
    if (t.tools) {
      Object.keys(t.tools).forEach(toolKey => {
        const toolData = t.tools[toolKey];
        if (toolData && toolData.slug) {
          const relativeSavePath = locale === 'en' 
            ? `${toolData.slug}/index.html` 
            : `${locale}/${toolData.slug}/index.html`;
          const toolUrl = locale === 'en' ? `/${toolData.slug}` : `/${locale}/${toolData.slug}`;
          const enSlug = (localesData.en.tools[toolKey] || {}).slug || toolKey;
          for (const seg of new Set([enSlug, toolKey])) {
            if (seg && seg !== toolData.slug) {
              toolAliasMap[`${locale}:${seg}`] = relativeSavePath;
            }
          }
          toolTasks.push(async () => {
            const html = await injectRoot(generateHtml(locale, toolData.slug, true, toolKey, toolData), toolUrl);
            saveHtmlFile(relativeSavePath, html);
            toolCount++;
          });
        }
      });
    }
  });
  for (const task of toolTasks) await task();
  fs.writeFileSync(path.join(distPath, 'tool-aliases.json'), JSON.stringify(toolAliasMap));
  console.log(`✅ ${toolCount} Adet Dinamik PDF Aracı Sayfası Ön-Derlendi + ${Object.keys(toolAliasMap).length} alias kaydı (tool-aliases.json)`);

  // --- 5. SITEMAP OTOMATİK ÜRETİMİ (Faz0) ---
  // Diller src/locales'ten, sayfa sırası src/data/tools.ts'ten okunur.
  // public/sitemap.xml (kaynak) + dist/sitemap.xml (build çıktısı) birlikte yazılır:
  // vite public→dist kopyasını build başında yaptığı için dist'ye ayrıca yazmak şart.
  try {
    require('./generate-sitemap.cjs').generateSitemap();
  } catch (e) {
    console.warn('⚠️  [Sitemap] Otomatik sitemap üretilemedi:', e.message);
  }

  console.log('🎉 [Pre-Render] Başarıyla tamamlandı! Tüm "hazır statik paketler" saniyeler içinde oluşturuldu.');
}

runPreRender().catch(err => {
  console.error('❌ [Pre-Render] Beklenmeyen hata:', err);
  process.exit(1);
});
