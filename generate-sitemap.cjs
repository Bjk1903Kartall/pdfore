#!/usr/bin/env node
/**
 * generate-sitemap.cjs — pdfore.com hreflang sitemap OTOMATİK ÜRETİCİSİ
 * ═══════════════════════════════════════════════════════════════════
 * BU DOSYA ELLE DÜZENLENMEZ — çıktı (public/sitemap.xml) her build'de ezilir.
 *
 * Çalıştırma:
 *   - Build zinciri: pre-render.cjs sonunda otomatik çağırır (npm run build)
 *   - Elle:          node generate-sitemap.cjs
 *
 * KAYNAKLAR (tek gerçek kaynak):
 *   1) src/locales/<kod>/translation.json → DİLLER + slug'lar (tools.<id>.slug)
 *   2) src/data/tools.ts                  → SAYFA SIRASI + 5 kategori
 *   3) aşağıdaki STATIC_PAGES             → kurumsal sayfalar
 *
 * YENİ DİL  : src/locales/<kod>/translation.json klasörünü aç → dil bloğu,
 *              hreflang ve x-default OTOMATİK olarak doğru yere girer.
 * YENİ SAYFA: src/data/tools.ts'e bir satır ekle → ilgili kategori
 *              bloğunda (sırasıyla) görünür; sona eklenmez.
 *
 * DÜZEN (blog blog — okunabilir):
 *   BLOK 1: EN (küresel / x-default) → BLOK 2: TR → BLOK 3: ES, ...
 *   Her bloğun altında o dilin sayfaları bölüm bölüm:
 *     x.1 Ana Sayfa & Workspace → x.2..x.6 kategoriler → x.7 Statik sayfalar
 *   hreflang: her URL tüm dilleri + x-default'i (EN) bildirir.
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const ORIGIN = 'https://pdfore.com';
const LOCALES_DIR = path.join(ROOT, 'src', 'locales');
const TOOLS_TS = path.join(ROOT, 'src', 'data', 'tools.ts');

// Dil bloğu sırası — DÜZEN: EN en üstte (küresel), sonra TR, sonra ES.
// Yeni diller arkaya alfabetik girer.
const LANG_ORDER = ['en', 'tr', 'es'];
// Kurumsal/statik sayfalar (canlı sitemap sırası)
const STATIC_PAGES = ['help', 'docs', 'privacy', 'terms', 'api'];

// Sayfa türüne göre changefreq/priority — canlı sitemap ile birebir
const HOME_META = { changefreq: 'daily', priority: '1.0' };
const WORKSPACE_META = { changefreq: 'weekly', priority: '0.9' };
const DEFAULT_TOOL_META = { changefreq: 'weekly', priority: '0.9' };
const TOOL_META = {
  // Create — 0'dan PDF (en üste çıkan kart)
  'create-pdf': { changefreq: 'weekly', priority: '1.0' },
  // Organize — en çok kullanılanlar
  merge: { changefreq: 'daily', priority: '1.0' },
  split: { changefreq: 'daily', priority: '1.0' },
  'add-margins': { changefreq: 'weekly', priority: '0.8' },
  // Edit
  repair: { changefreq: 'weekly', priority: '0.8' },
  'flatten-pdf': { changefreq: 'weekly', priority: '0.8' },
  // Convert from
  'ocr-pdf': { changefreq: 'weekly', priority: '0.8' },
  'extract-images': { changefreq: 'weekly', priority: '0.8' },
  // Optimize & Security
  compress: { changefreq: 'daily', priority: '1.0' },
  protect: { changefreq: 'weekly', priority: '0.8' },
  unlock: { changefreq: 'weekly', priority: '0.8' },
  sign: { changefreq: 'weekly', priority: '0.8' },
  compare: { changefreq: 'weekly', priority: '0.8' },
  'pdf-to-pdfa': { changefreq: 'weekly', priority: '0.8' },
};
const STATIC_META = {
  help: { changefreq: 'monthly', priority: '0.7' },
  docs: { changefreq: 'monthly', priority: '0.7' },
  api: { changefreq: 'monthly', priority: '0.7' },
  privacy: { changefreq: 'monthly', priority: '0.5' },
  terms: { changefreq: 'monthly', priority: '0.5' },
  workspace: WORKSPACE_META,
};

const FLAGS = { tr: '🇹🇷', en: '🇬🇧', es: '🇪🇸', de: '🇩🇪', fr: '🇫🇷', it: '🇮🇹' };
const HOME_SECTION_LABEL = 'HOME & WORKSPACE';
const STATIC_SECTION_LABEL = 'STATIC & CORPORATE PAGES';

function readLocales() {
  if (!fs.existsSync(LOCALES_DIR)) return [];
  const dirs = fs.readdirSync(LOCALES_DIR).filter((d) => {
    try {
      return fs.statSync(path.join(LOCALES_DIR, d)).isDirectory() &&
        fs.existsSync(path.join(LOCALES_DIR, d, 'translation.json'));
    } catch { return false; }
  });
  const ordered = LANG_ORDER.filter((l) => dirs.includes(l));
  const rest = dirs.filter((l) => !LANG_ORDER.includes(l)).sort();
  return [...ordered, ...rest];
}

function readToolsTs() {
  const src = fs.readFileSync(TOOLS_TS, 'utf8');
  const catBlock = (src.match(/export const categories = \[([\s\S]*?)\];/) || [])[1] || '';
  const categories = [...catBlock.matchAll(/id:\s*"([^"]+)",\s*title:\s*"([^"]+)"/g)]
    .map((m) => ({ id: m[1], title: m[2] }));
  const toolsBlock = (src.match(/export const tools = \[([\s\S]*?)\];/) || [])[1] || '';
  const tools = [...toolsBlock.matchAll(/id:\s*"([^"]+)",\s*categoryId:\s*"([^"]+)"/g)]
    .map((m) => ({ id: m[1], categoryId: m[2] }));
  if (!categories.length || !tools.length) {
    throw new Error('tools.ts içinden kategori/araç listesi okunamadı (regex eşleşmedi)');
  }
  return { categories, tools };
}

function generateSitemap() {
  const locales = readLocales();
  if (!locales.length) throw new Error('src/locales altında dil klasörü bulunamadı');

  const localesData = {};
  for (const loc of locales) {
    const p = path.join(LOCALES_DIR, loc, 'translation.json');
    localesData[loc] = JSON.parse(fs.readFileSync(p, 'utf8'));
  }

  const { categories, tools } = readToolsTs();

  // tools.ts ↔ translation.json uyumsuzluklarını raporla (sessizce kaybolmasın)
  const toolIds = new Set(tools.map((t) => t.id));
  for (const loc of locales) {
    const jt = localesData[loc].tools || {};
    for (const key of Object.keys(jt)) {
      if (key !== 'workspace' && !toolIds.has(key)) {
        console.warn(`[Sitemap] ⚠ ${loc}: tools.${key} translation.json'da var ama tools.ts'te YOK → sitemap'e girmeyecek`);
      }
    }
    for (const t of tools) {
      if (t.id === 'workspace') continue;
      if (!jt[t.id] || !jt[t.id].slug) {
        console.warn(`[Sitemap] ⚠ ${loc}: tools.${t.id}.slug eksik → ${loc} URL'si üretilmeyecek`);
      }
    }
  }

  // ─── Slug yardımcıları ────────────────────────────────────────────────
  const toolSlug = (loc, id) => {
    const t = (localesData[loc].tools || {})[id];
    return t && t.slug ? t.slug : null;
  };
  // Statik sayfa slug eşleştirmesi (pre-render.cjs getPageSlug ile aynı)
  const staticSlug = (loc, page) => (loc === 'tr' && page === 'help' ? 'yardim' : page);

  // Sayfa → URL (dil için). Yoksa null.
  const urlFor = (loc, page) => {
    const prefix = loc === 'en' ? '' : `/${loc}`;
    if (page.type === 'home') return `${ORIGIN}${loc === 'en' ? '/' : `/${loc}`}`;
    if (page.type === 'tool') {
      const slug = toolSlug(loc, page.id);
      if (!slug) return null;
      return `${ORIGIN}${prefix}/${slug}`;
    }
    return `${ORIGIN}${prefix}/${staticSlug(loc, page.id)}`;
  };

  // hreflang seti (sayfaya göre bir kez üretilir, tüm dil bloklarında aynı)
  const hreflangsFor = (page) => {
    const enUrl = urlFor('en', page);
    if (!enUrl) return [];
    const list = [
      { hreflang: 'x-default', href: enUrl },
      { hreflang: 'en', href: enUrl },
    ];
    for (const loc of locales) {
      if (loc === 'en') continue;
      const u = urlFor(loc, page);
      if (u) list.push({ hreflang: loc, href: u });
    }
    return list;
  };

  const pageMeta = (page) => {
    if (page.type === 'home') return HOME_META;
    if (page.type === 'static') return STATIC_META[page.id] || { changefreq: 'monthly', priority: '0.7' };
    return TOOL_META[page.id] || DEFAULT_TOOL_META;
  };

  // ─── Bölüm (kategori) düzeni ──────────────────────────────────────────
  // 1: Ana Sayfa & Workspace → 2..6: kategoriler (tools.ts sırası) → 7: Statik
  const restTools = tools.filter((t) => t.id !== 'workspace');
  const sections = [
    { label: HOME_SECTION_LABEL, pages: [{ type: 'home', id: 'home' }, { type: 'static', id: 'workspace' }] },
  ];
  for (const cat of categories) {
    const pages = restTools
      .filter((t) => t.categoryId === cat.id)
      .map((t) => ({ type: 'tool', id: t.id }));
    if (pages.length) sections.push({ label: cat.title.toUpperCase(), pages });
  }
  sections.push({
    label: STATIC_SECTION_LABEL,
    pages: STATIC_PAGES.map((p) => ({ type: 'static', id: p })),
  });

  // ─── XML üret ─────────────────────────────────────────────────────────
  const today = new Date().toISOString().slice(0, 10);
  const header = `<?xml version="1.0" encoding="UTF-8"?>
<!--
  ⚠️ BU DOSYA OTOMATİK ÜRETİLİR — ELLE DÜŞENMEYİN (her build'de ezilir).
  Üreten: generate-sitemap.cjs  |  Çağrı: pre-render.cjs (npm run build)
  Elle yeniden üretmek için: node generate-sitemap.cjs

  YENİ DİL  : src/locales/<kod>/translation.json klasörünü aç → dil bloğu,
              hreflang ve x-default otomatik olarak doğru sıraya girer.
  YENİ SAYFA: src/data/tools.ts'e satır ekle → ilgili kategori bloğunda
              sırasıyla görünür (sona eklenmez).
  SLUG'LAR  : src/locales/<dil>/translation.json → tools.<id>.slug
  HREFLANG  : Her URL tüm dilleri + x-default'i (EN kökü) otomatik bildirir.

  DÜZEN (blog blog): BLOK 1 EN → BLOK 2 TR → BLOK 3 ES, her bloğun
  altında o dilin sayfaları bölüm bölüm:
    x.1 Ana Sayfa & Workspace, x.2..x.6 kategoriler, x.7 Statik sayfalar
-->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
`;

  let out = header;
  let urlCount = 0;

  locales.forEach((loc, li) => {
    const flag = FLAGS[loc] || '🌐';
    const locTag = loc.toUpperCase();
    const blockTotal = sections.reduce(
      (n, sec) => n + sec.pages.filter((p) => urlFor(loc, p)).length, 0);
    out += `\n  <!-- ================================================================ -->\n`;
    out += `  <!-- ${flag} BLOK ${li + 1}/${locales.length}: ${locTag}${loc === 'en' ? ' (KÜRESEL VARSAYILAN / X-DEFAULT)' : ''} — ${blockTotal} URL -->\n`;
    out += `  <!-- ================================================================ -->\n`;

    sections.forEach((sec, si) => {
      const secCount = sec.pages.filter((p) => urlFor(loc, p)).length;
      if (!secCount) return; // boş bölüm: atla (forEach içinde continue değil)
      out += `\n  <!-- ${li + 1}.${si + 1} ${sec.label} — ${secCount} URL (${locTag}) -->\n`;
      for (const page of sec.pages) {
        const locUrl = urlFor(loc, page);
        if (!locUrl) continue;
        const meta = pageMeta(page);
        out += `  <url>\n`;
        out += `    <loc>${locUrl}</loc>\n`;
        for (const h of hreflangsFor(page)) {
          out += `    <xhtml:link rel="alternate" hreflang="${h.hreflang}" href="${h.href}" />\n`;
        }
        out += `    <lastmod>${today}</lastmod>\n`;
        out += `    <changefreq>${meta.changefreq}</changefreq>\n`;
        out += `    <priority>${meta.priority}</priority>\n`;
        out += `  </url>\n`;
        urlCount++;
      }
    });
  });

  out += `\n<!-- ================================================================ -->\n`;
  out += `<!-- TOPLAM: ${urlCount} URL | ${locales.length} dil bloğu (${locales.join(', ').toUpperCase()}) | her URL'de tam hreflang seti -->\n`;
  out += `<!-- ================================================================ -->\n`;
  out += `</urlset>\n`;

  // ─── Yaz (public her zaman; dist varsa build çıktısı da) ─────────────
  const publicPath = path.join(ROOT, 'public', 'sitemap.xml');
  fs.writeFileSync(publicPath, out, 'utf8');
  const distSitemap = path.join(ROOT, 'dist', 'sitemap.xml');
  const distWritten = fs.existsSync(path.join(ROOT, 'dist'));
  if (distWritten) fs.writeFileSync(distSitemap, out, 'utf8');

  console.log(`✅ [Sitemap] public/sitemap.xml üretildi (${urlCount} URL, ${locales.length} dil: ${locales.join(', ')})${distWritten ? ' + dist/sitemap.xml' : ''}`);
  return publicPath;
}

module.exports = { generateSitemap };

if (require.main === module) {
  try {
    generateSitemap();
  } catch (e) {
    console.error('❌ [Sitemap] Üretim başarısız:', e.message);
    process.exit(1);
  }
}
