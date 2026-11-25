import { useState, useEffect, Suspense, lazy, useRef, startTransition } from 'react';
import { useTranslation } from 'react-i18next';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './views/Home';
import ToolView from './views/ToolView';
import CreatePanel from './components/tools/CreatePdf/CreatePanel';
import Privacy from './views/Privacy';
import Terms from './views/Terms';
import ApiDocs from './views/ApiDocs';
import DocsView from './views/DocsView';
import HelpCenter from './views/HelpCenter';
import { NotFound } from './views/NotFound';
import { getSmartDeviceManager } from './lib/SmartDeviceManager';
import { getSmartPCManager } from './lib/SmartPCManager';
import { tools } from './data/tools';
import { useAuthStore } from './store/useAuthStore';
import { useUploadStore } from './store/useUploadStore';
import i18nConfig, { availableLanguages } from './i18n';

const Workspace = lazy(() => import('./views/Workspace'));
const AuthPage = lazy(() => import('./views/AuthPage'));
const Dashboard = lazy(() => import('./views/Dashboard'));
const QrSession = lazy(() => import('./views/QrSession').then(m => ({ default: m.QrSession })));
const SeoDashboard = lazy(() => import('./views/SeoDashboard'));
const StealthPanel = lazy(() => import('./panel/views/StealthPanel').then(m => ({ default: m.StealthPanel })));

// Synchronous route parser to prevent layout flash on mount
// SSR sırasında URL doğrudan parametre olarak verilir (window olmadan da çalışır)
const parseInitialRoute = (urlPath?: string) => {
  const path = urlPath ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  if (!path) return { route: 'home', toolId: null, prefix: '' };
  const langMatch = path.match(/^\/([a-z]{2})(?:\/|$)/);
  
  const matchedCandidate = langMatch ? langMatch[1] : 'en';
  // Fallback map if i18nConfig resources isn't fully loaded, normally it is.
  // Kayıtlı diller (i18n.ts'te dosya adlarından otomatik üretilir — paket indirilmeden de bilinir)
  const supportedLangs = availableLanguages;
  const isSupported = supportedLangs.includes(matchedCandidate);
  
  if (langMatch && !isSupported) {
    return { route: 'not-found', toolId: null, prefix: '' };
  }

  const activeLang = isSupported ? matchedCandidate : 'en';
  const langPrefix = activeLang === 'en' ? '' : `/${activeLang}`;
  
  let cleanPath = activeLang !== 'en' ? path.replace(new RegExp(`^\\/${activeLang}`), '') : path;
  
  // Remove any trailing slash to prevent match failures
  if (cleanPath.endsWith('/') && cleanPath.length > 1) {
    cleanPath = cleanPath.slice(0, -1);
  }
  
  if (cleanPath === '' || cleanPath === '/') return { route: 'home', toolId: null, prefix: langPrefix };

  if (cleanPath.startsWith('/upload-session/')) return { route: 'upload-session', toolId: null, prefix: langPrefix };
  if (cleanPath.startsWith('/download-session/')) return { route: 'download-session', toolId: null, prefix: langPrefix };
  if (cleanPath === '/workspace') return { route: 'workspace', toolId: null, prefix: langPrefix };
  
  const routeName = cleanPath.substring(1);
  if (['home', 'dashboard', 'privacy', 'terms', 'api', 'help', 'yardim', 'docs', 'login', 'signup', 'workspace', 'seo-admin', 'panel', 'stealth-panel'].includes(routeName)) {
    const resolvedRoute = routeName === 'yardim' ? 'help' : (routeName === 'stealth-panel' ? 'panel' : routeName);
    return { route: resolvedRoute, toolId: null, prefix: langPrefix };
  }

  if (routeName.startsWith('tool')) {
    const search = typeof window !== 'undefined' ? window.location.search : '';
    const params = new URLSearchParams(search);
    return { route: 'tool', toolId: params.get('id'), prefix: langPrefix };
  }

  // Check localized tool slugs
  const matchedTool = tools.find(t => {
    // We check both default translation keys and fallback English keys using the loaded i18n
    // Force active language explicit lookup to prevent i18n delay mismatches during SSR/Hydration
    const expectedSlug = i18nConfig.t(`tools.${t.id}.slug`, { lng: activeLang, defaultValue: t.id });
    const fallbackSlug = i18nConfig.t(`tools.${t.id}.slug`, { lng: 'en', defaultValue: t.id });
    return routeName === expectedSlug || routeName === fallbackSlug || routeName === t.id;
  });

  if (matchedTool) {
    return { route: 'tool', toolId: matchedTool.id, prefix: langPrefix };
  }

  return { route: 'not-found', toolId: null, prefix: langPrefix };
};

// İlk render'da (dil paketi indikten sonra) çözümlenir — modül yüklenirken DEĞİL.
// Aksi halde lazy yüklemede /tr/... araç yolları slug bulunamaz → 404 sanılırdı.
let initialLoadCache: ReturnType<typeof parseInitialRoute> | null = null;
const getInitialLoad = () => (initialLoadCache ??= parseInitialRoute());

// --- ZARİF DİL ÖNERİ POPUP'I (Dinamik - Yeni Diller Eklenebilir) ---
const LanguageSuggestion = () => {
  const { i18n } = useTranslation();
  const [suggestion, setSuggestion] = useState<any>(null);

  // Yeni dil eklemek istediğinizde SADECE bu listeye yeni bir satır eklemeniz yeterlidir!
  const supportedLanguages = [
    { 
      code: 'tr', 
      flag: '🌍', 
      title: 'Türkçe Devam Et?', 
      desc: 'Tarayıcınızın Türkçe olduğunu fark ettik. Siteyi Türkçe kullanmak ister misiniz?', 
      yesBtn: 'Evet, Türkçe Yap', 
      noBtn: 'Hayır, Kalsın' 
    },
    // ÖRNEK: İspanyolca eklemek isterseniz aşağıdaki satırın başındaki // işaretlerini kaldırın
    // { code: 'es', flag: '🇪🇸', title: '¿Continuar en español?', desc: 'Hemos notado que su navegador está en español. ¿Desea cambiar?', yesBtn: 'Sí, cambiar', noBtn: 'No, gracias' },
    // ÖRNEK: Almanca eklemek isterseniz:
    // { code: 'de', flag: '🇩🇪', title: 'Auf Deutsch fortfahren?', desc: 'Ihr Browser ist auf Deutsch eingestellt. Möchten Sie wechseln?', yesBtn: 'Ja, auf Deutsch', noBtn: 'Nein, danke' }
  ];

  useEffect(() => {
    const dismissed = localStorage.getItem('lang-suggestion-dismissed');
    if (dismissed) return;

    const browserLang = window.navigator.language || (window.navigator as any).userLanguage;
    if (!browserLang) return;

    // Tarayıcının ana dil kodunu al (Örn: "tr-TR" -> "tr", "es-ES" -> "es")
    const shortLang = browserLang.toLowerCase().split('-')[0];

    // Desteklediğimiz diller listesinde bu dil var mı?
    const matchedLang = supportedLanguages.find(lang => lang.code === shortLang);

    // Eğer o dili bulduysak VE sitenin şu anki dili o dil DEĞİLSE popup'ı göster
    if (matchedLang && i18n.language !== matchedLang.code) {
      const timer = setTimeout(() => setSuggestion(matchedLang), 1500);
      return () => clearTimeout(timer);
    }
  }, [i18n.language]);

  if (!suggestion) return null;

  const handleYes = () => {
    setSuggestion(null);
    localStorage.setItem('lang-suggestion-dismissed', 'true');
    const currentPath = window.location.pathname;
    
    // Yönlendirme mantığı: Eğer İngilizce (kök) dizindeyse /tr ekle, değilse prefixi değiştir
    // SPA ile dil değiştir — tam reload yok (flash oluşmaz)
    const cleanPath = currentPath.replace(/^\/[a-z]{2}\b/, '') || '';
    i18n.changeLanguage(suggestion.code);
    const newPath = `/${suggestion.code}${cleanPath}`;
    window.history.pushState({}, '', newPath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleNo = () => {
    setSuggestion(null);
    localStorage.setItem('lang-suggestion-dismissed', 'true');
  };

  return (
    <div className="fixed bottom-6 left-6 z-[100] bg-white shadow-[0_4px_24px_rgba(0,0,0,0.08)] rounded-xl p-5 w-[310px] border border-slate-100 flex flex-col gap-4 animate-in slide-in-from-bottom-8 fade-in duration-500">
      <button 
        onClick={handleNo}
        className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-full bg-slate-50 hover:bg-slate-100 text-slate-500 transition-colors"
        aria-label="Bildirimi kapat"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>

      <div>
        <h3 className="text-[#4b5563] font-semibold text-[15px] leading-snug pr-6">{suggestion.title}</h3>
      </div>

      <div className="flex items-center gap-3">
        <button 
          onClick={handleYes}
          className="px-4 py-1.5 border border-[#d1d5db] rounded-lg text-[13px] font-medium text-[#4b5563] hover:bg-slate-50 transition-colors"
        >
          {suggestion.yesBtn}
        </button>
        <button 
          onClick={handleNo}
          className="px-4 py-1.5 border border-[#d1d5db] rounded-lg text-[13px] font-medium text-[#4b5563] hover:bg-slate-50 transition-colors"
        >
          {suggestion.noBtn}
        </button>
      </div>
    </div>
  );
};

function App({ initialPath }: { initialPath?: string } = {}) {
  // SSR: initialPath'ten, client: window.location'ten başlangıç rotası (hydration eşleşmesi için aynı mantık)
  const initial = initialPath ? parseInitialRoute(initialPath) : getInitialLoad();
  const [currentRoute, setCurrentRoute] = useState<string>(initial.route);
  const [activeToolId, setActiveToolId] = useState<string | null>(initial.toolId);
  const checkAuth = useAuthStore(state => state.checkAuth);
  const { i18n, t } = useTranslation();
  const [langPrefix, setLangPrefix] = useState(initial.prefix);

  useEffect(() => {
    const handleUrlState = () => {
      const parsed = parseInitialRoute();
      startTransition(() => {
        setLangPrefix(parsed.prefix);
        setCurrentRoute(parsed.route);
        setActiveToolId(parsed.toolId);
      });
      
      // Force language based on URL prefix explicitly
      const parsedLang = parsed.prefix ? parsed.prefix.slice(1) : 'en';
      if (i18n.language !== parsedLang) {
        i18n.changeLanguage(parsedLang);
      }
      
      const resetAll = useUploadStore.getState().resetAll;
      if (parsed.route === 'home') {
        resetAll(); 
      }
      checkAuth();
    };

    handleUrlState();
    window.addEventListener('popstate', handleUrlState);
    return () => window.removeEventListener('popstate', handleUrlState);
  }, [checkAuth, i18n]);

  const isInitialMount = useRef(true);
  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [currentRoute, activeToolId]);

  useEffect(() => {
    // Sadece araç sayfasındayken ve cihaz türüne uygun monitoring başlat (mobilde gereksiz PC izlemesi yok)
    if (currentRoute !== 'tool') return;
    const sdm = getSmartDeviceManager();
    const isMobOrTab = sdm.isMobile() || sdm.isTablet();
    const timer = setTimeout(() => {
      if (isMobOrTab) {
        sdm.startMonitoring(5000);
      } else {
        getSmartPCManager().startMonitoring(5000);
      }
    }, 3000);
    return () => {
      clearTimeout(timer);
      sdm.stopMonitoring();
      getSmartPCManager().stopMonitoring();
    };
  }, [currentRoute]);

  // Idle prefetch: sayfa açıldıktan sonra kalan ağır/ikincil sayfa chunk'ları arka planda indirilir.
  // Böylece navigasyon anında Suspense spinner'ı HİÇ görünmez — taş gibi sabit geçiş.
  useEffect(() => {
    const idle = (window as any).requestIdleCallback || ((cb: any) => setTimeout(cb, 800));
    const cancel = (window as any).cancelIdleCallback || clearTimeout;
    const handle = idle(() => {
      import('./views/Workspace');
      import('./views/AuthPage');
      import('./views/Dashboard');
      import('./views/QrSession');
      import('./views/SeoDashboard');
      import('./panel/views/StealthPanel');
    });
    return () => cancel(handle);
  }, []);


  const activeTool = tools.find(t => t.id === activeToolId);

  // Dynamic SEO handler
  useEffect(() => {
    // Determine language
    document.documentElement.lang = i18n.language;

    const setMetaTag = (name: string, content: string, isProperty = false) => {
      const q = isProperty ? `meta[property="${name}"]` : `meta[name="${name}"]`;
      let tag = document.querySelector(q);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(isProperty ? 'property' : 'name', name);
        document.head.appendChild(tag);
      }
      tag.setAttribute('content', content);
    };

    // Helper to fetch translated SEO values with fallback support.
    // Statik (build) tarafıyla BİREBİR aynı zinciri izler: seo alanı → üst alan →
    // boş ("") değerler atlanır → ortak varsayılan. Böylece F5'te hiç "dans" olmaz.
    const getSeoVal = (keyName: string, fallbackVal: string = ""): string => {
      const candidates: string[] = [];
      if (currentRoute === 'home') {
        candidates.push(`seo.home.${keyName}`);
      } else if (currentRoute === 'tool' && activeTool) {
        candidates.push(`tools.${activeTool.id}.seo.${keyName}`);
        candidates.push(`tools.${activeTool.id}.${keyName}`);
      } else {
        candidates.push(`pages.${currentRoute}.seo.${keyName}`);
        candidates.push(`pages.${currentRoute}.${keyName}`);
      }

      for (const keyPath of candidates) {
        if (i18n.exists(keyPath)) {
          const v = t(keyPath);
          if (v !== '' && v !== undefined && v !== null) return String(v);
        }
      }
      return fallbackVal;
    };

    // JSON'da SEO verisi OLMAYAN sayfalar (404, seo-admin, panel, oturumlar):
    // build'de pre-render'ın yazdığı statik <head> meta'sına dokunma → F5'te "dans" olmasın.
    if (!getSeoVal("title")) {
      return;
    }

    // Calculate dynamic values or fallbacks
    const capRoute = currentRoute ? currentRoute.charAt(0).toUpperCase() + currentRoute.slice(1) : "";
    // Ana sayfa: statik build'deki dil bağımlı başlık (tek kaynak, "dans" olmasın)
    const defaultTitle = currentRoute === 'home'
      ? (i18n.language === 'tr' ? 'PDFore - Ücretsiz, Hızlı ve Güvenli Online PDF Araçları' : 'PDFore - Free Online PDF Tools')
      : (capRoute ? `${capRoute} - pdfore.com` : "pdfore.com");
    const defaultDesc = "PDF manipulation toolkit.";
    // Not: statik build tarafı da bu AYNI varsayılanı kullanır (tek kaynak)
    const defaultKeywords = "pdf tools, free pdf, online pdf editor, pdf merger, pdf converter";

    // 1. Title
    const title = getSeoVal("title", defaultTitle);

    // 2. Description
    const desc = getSeoVal("description", defaultDesc);

    // 3. Keywords
    const keywords = getSeoVal("keywords", defaultKeywords);

    // 4. Robots
    const robots = getSeoVal("robots", "index, follow");

    // 5. OG & Twitter Meta Tags dynamically resolved
    const ogType = getSeoVal("ogType", "website");
    const ogTitle = getSeoVal("ogTitle", title);
    const ogDescription = getSeoVal("ogDescription", desc);

    const defaultOgImage = ["tr", "es"].includes(i18n.language)
      ? `https://pdfore.com/img/pdfore/social/${i18n.language}/pdfore.png` 
      : "https://pdfore.com/img/pdfore/social/en/pdfore.png";
    const ogImage = getSeoVal("ogImage", defaultOgImage);

    const twitterCard = getSeoVal("twitterCard", "summary_large_image");
    const twitterTitle = getSeoVal("twitterTitle", title);
    const twitterDescription = getSeoVal("twitterDescription", desc);
    const twitterImage = getSeoVal("twitterImage", ogImage);

    // Update document title and elements
    document.title = title;

    setMetaTag('title', title, false);
    setMetaTag('description', desc, false);
    setMetaTag('keywords', keywords, false);
    setMetaTag('robots', robots, false);
    setMetaTag('author', 'pdfore.com', false);
    setMetaTag('theme-color', '#2563eb', false);

    setMetaTag('og:type', ogType, true);
    setMetaTag('og:title', ogTitle, true);
    setMetaTag('og:description', ogDescription, true);
    setMetaTag('og:image', ogImage, true);

    setMetaTag('twitter:card', twitterCard, true);
    setMetaTag('twitter:title', twitterTitle, true);
    setMetaTag('twitter:description', twitterDescription, true);
    setMetaTag('twitter:image', twitterImage, true);

    // Advanced SEO Hreflang & Canonical Architecture (Prevents Misindexing)
    const currentPath = window.location.pathname.replace(/^\/[a-z]{2}\b/, '') || '/';
    const baseUrl = "https://pdfore.com"; // Canlı domain (www yok, pdfore.com doğrudan 200 dönüyor)

    const setLinkTag = (rel: string, hreflang: string, href: string) => {
      let link = document.querySelector(`link[rel="${rel}"][hreflang="${hreflang}"]`);
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', rel);
        if (hreflang) link.setAttribute('hreflang', hreflang);
        document.head.appendChild(link);
      }
      link.setAttribute('href', href);
    };

    // Construct correct paths for each language
    let cleanPath = currentPath === '/' ? '' : currentPath;
    let enUrlPath = cleanPath;
    let trUrlPath = cleanPath;

    if (currentRoute === 'tool' && activeTool) {
      enUrlPath = '/' + i18n.t(`tools.${activeTool.id}.slug`, { lng: 'en', defaultValue: activeTool.id });
      trUrlPath = '/' + i18n.t(`tools.${activeTool.id}.slug`, { lng: 'tr', defaultValue: activeTool.id });
    } else if (['privacy', 'terms', 'api', 'help', 'docs', 'login', 'signup', 'workspace', 'dashboard', 'seo-admin', 'panel', 'stealth-panel'].includes(currentRoute)) {
      enUrlPath = `/${currentRoute}`;
      trUrlPath = `/${currentRoute === 'help' ? 'yardim' : currentRoute}`;
    }

    // Set Hreflang Tags — JSON'da tanımlıysa BİREBİR aynısını yaz (build'deki statik
    // head ile aynı değer → F5'te değişim olmasın), yoksa aynı mantıkla üret.
    const seoPrefix = currentRoute === 'home'
      ? 'seo.home'
      : (currentRoute === 'tool' && activeTool ? `tools.${activeTool.id}.seo` : `pages.${currentRoute}`);
    const jsonHrefsRaw = i18n.exists(`${seoPrefix}.hreflangs`)
      ? (t(`${seoPrefix}.hreflangs`, { returnObjects: true }) as unknown as Array<{ hreflang: string; href: string }>)
      : null;
    // Bozuk kayıtları ele (ör. boş hreflang="") — statik build ile AYNI filtre
    const jsonHrefs = Array.isArray(jsonHrefsRaw)
      ? jsonHrefsRaw.filter(hl => hl && hl.hreflang && hl.href)
      : null;
    const activeHrefs: string[] = [];
    // hreflang kuralı: boş dizi = kullanıcı SİLDİ → hiç ekleme (alttaki temizleme
    // mevcut tag'ları kaldırır). Anahtar yoksa varsayılan üretilir.
    const silinmis = Array.isArray(jsonHrefsRaw) && jsonHrefsRaw.length === 0;
    if (silinmis) {
      // hiçbir hreflang eklenmez — activeHrefs boş kalır, eski tag'lar temizlenir
    } else if (jsonHrefs && jsonHrefs.length > 0) {
      jsonHrefs.forEach(hl => {
        if (hl && hl.hreflang && hl.href) {
          setLinkTag('alternate', hl.hreflang, hl.href);
          activeHrefs.push(hl.hreflang);
        }
      });
    } else {
      setLinkTag('alternate', 'en', `${baseUrl}${enUrlPath || '/'}`);
      activeHrefs.push('en');
      // Dynamically insert alternate links for all supported languages
      // (availableLanguages: dosya adlarından gelir — paket indirilmese de bilinir)
      availableLanguages.forEach(lang => {
        if (lang === 'en') return;
        const langSlug = currentRoute === 'tool' && activeTool 
          ? i18nConfig.t(`tools.${activeTool.id}.slug`, { lng: lang, defaultValue: activeTool.id }) 
          : (currentRoute === 'help' && lang === 'tr' ? 'yardim' : getSeoVal("slug", currentRoute !== 'home' ? currentRoute : ''));
        const langUrlPath = langSlug !== 'home' && langSlug !== '' ? `/${langSlug}` : '/';
        setLinkTag('alternate', lang, `${baseUrl}/${lang}${langUrlPath}`);
        activeHrefs.push(lang);
      });
      setLinkTag('alternate', 'x-default', `${baseUrl}${enUrlPath || '/'}`);
      activeHrefs.push('x-default');
    }
    // Önceki rotadan kalan hreflang alternate etiketlerini temizle (llms-full.txt gibi type="text/markdown" alternate'lerine dokunma)
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(el => {
      const hl = el.getAttribute('hreflang');
      if (!hl || activeHrefs.indexOf(hl) === -1) el.remove();
    });

    // Canonical tag for current language (Tells Google which one is the "Original")
    let canonical = document.querySelector(`link[rel="canonical"]`);
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    // O anki dilin URL yolunu üret (es gibi dillerde slug EN'den farklıdır:
    // /es/comprimir-pdf — enUrlPath kullanılsaydı /es/compress-pdf olurdu)
    let currentUrlPath = enUrlPath;
    if (i18n.language === 'tr') {
      currentUrlPath = trUrlPath;
    } else if (i18n.language !== 'en' && currentRoute === 'tool' && activeTool) {
      currentUrlPath = '/' + i18n.t(`tools.${activeTool.id}.slug`, { lng: i18n.language, defaultValue: activeTool.id });
    }
    let currentFullUrl = i18n.language === 'en'
      ? `${baseUrl}${currentUrlPath}`
      : `${baseUrl}/${i18n.language}${currentUrlPath}`;
    // Kök URL slash'sız kalmasın: sitemap.xml ve hreflang slash'lı (https://pdfore.com/)
    // gösteriyor. İkisi farklı URL görünce Google "kopya içerik" hatası veriyor.
    if (currentFullUrl === baseUrl) currentFullUrl += '/';
    canonical.setAttribute('href', currentFullUrl);

    setMetaTag('og:url', currentFullUrl, true);
    setMetaTag('twitter:url', currentFullUrl, true);

  }, [currentRoute, activeToolId, activeTool, i18n.language, t]);

  const navigateTo = (route: string, toolId?: string, hash?: string) => {
    startTransition(() => {
      setCurrentRoute(route);
      if (toolId) {
        setActiveToolId(toolId);
      } else if (route !== 'tool') {
        setActiveToolId(null);
      }
    });
    if (route === 'home') {
      resetAll();
    }

    // Update URL without reloading page
    const prefix = i18n.language === 'en' ? '' : `/${i18n.language}`;
    let path = route === 'home' ? '/' : `/${route}`;
    if (route === 'help' && i18n.language === 'tr') {
      path = '/yardim';
    } else if (route === 'tool' && toolId) {
      path = '/' + i18n.t(`tools.${toolId}.slug`, { defaultValue: toolId });
    }

    // Handle home screen prefix gracefully
    if (path === '/' && prefix !== '') path = '';

    window.history.pushState({}, '', `${prefix}${path}${hash || ''}`);
    window.dispatchEvent(new Event('pushstate'));
    // pushState hashchange tetiklemez — HelpCenter gibi hash'e bağlı görünümler için manuel tetikle
    if (hash) {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  };

  // SPA dil değiştirme: tam sayfa reload YOK — flash oluşmaz, anında geçiş olur
  const changeLanguageSpa = (langCode: string) => {
    if (i18n.language !== langCode) {
      i18n.changeLanguage(langCode);
    }
    // Mevcut rota/slug'ı yeni dilin slug'ına çevirip URL'i pushState ile güncelle
    const path = window.location.pathname;
    const langMatch = path.match(/^\/([a-z]{2})(?:\/|$)/);
    const activeLang = langMatch ? langMatch[1] : 'en';
    let cleanPath = activeLang !== 'en' ? path.replace(new RegExp(`^\\/${activeLang}`), '') : path;
    if (cleanPath.endsWith('/') && cleanPath.length > 1) cleanPath = cleanPath.slice(0, -1);

    const prefix = langCode === 'en' ? '' : `/${langCode}`;
    // Araç sayfasındaysak slug'ı çevir, değilse aynen koru
    const routeName = cleanPath.substring(1);
    // Araç eşleşmesi TÜM dillerin slug'ları + id ile yapılır. Sadece EN slug/id
    // kontrolü lokalize slug'larda (ör. /tr/pdf-birlestir) eşleşmeyi kaçırır;
    // slug çevrilmeden yeni dil önekine biner ve 404 açılırdı.
    const supportedLangs = availableLanguages;
    const matchedTool = tools.find(tool =>
      routeName === tool.id || supportedLangs.some(l =>
        routeName === i18nConfig.t(`tools.${tool.id}.slug`, { lng: l, defaultValue: tool.id })
      )
    );
    let newPath = cleanPath;
    if (matchedTool) {
      const newSlug = i18nConfig.t(`tools.${matchedTool.id}.slug`, { lng: langCode, defaultValue: matchedTool.id });
      newPath = `/${newSlug}`;
    }
    // Ana sayfa: cleanPath '' olabilir (/tr → '' ). pushState('') URL'i DEĞİŞTİRMEZ;
    // URL /tr'de kalır ve handleUrlState dili URL'den okuyup tr'ye GERİ ÇEVRERDİ.
    // Bu yüzden '' da '/' sayılır ve prefix kuralı ile normalize edilir.
    if (newPath === '' || newPath === '/') newPath = prefix !== '' ? '' : '/';
    // Yardım sayfasının tr slug'ı特殊
    if (routeName === 'help' && langCode === 'tr') newPath = '/yardim';
    else if (routeName === 'yardim' && langCode !== 'tr') newPath = '/help';

    window.history.pushState({}, '', `${prefix}${newPath}`);
    window.dispatchEvent(new Event('pushstate'));
    // Rota durumunu yeniden hesapla (handleUrlState pushstate'i dinlemiyor, elle çağır)
    const parsed = parseInitialRoute();
    startTransition(() => {
      setLangPrefix(parsed.prefix);
      setCurrentRoute(parsed.route);
      setActiveToolId(parsed.toolId);
    });
  };

  const navigateToTool = (id: string) => {
    navigateTo('tool', id);
  };

  const { isWorkspaceActive, resetAll } = useUploadStore();
  const isFullScreenRoute = currentRoute === 'upload-session' || currentRoute === 'download-session' || currentRoute === 'workspace' || currentRoute === 'panel';
  // Create-PDF sayfası TEK SAYFA odaklı: footer gizli (odak noktası yalnız PDF hazırlama)
  const isCreatePdf = currentRoute === 'tool' && activeTool?.id === 'create-pdf';
  const hideFooter = isFullScreenRoute || isWorkspaceActive || isCreatePdf;
  const hideNavbar = isFullScreenRoute;

  return (
    <div className="flex flex-col flex-1 w-full bg-slate-50 font-sans selection:bg-blue-100 selection:text-blue-900">
      {!hideNavbar && <Navbar onNavigate={navigateTo} onChangeLanguage={changeLanguageSpa} />}

      <main className={`flex-1 flex flex-col w-full ${currentRoute === 'panel' ? 'pt-0' : 'pt-16'}`}>
        <Suspense fallback={<div className="flex-1 flex items-center justify-center min-h-[50vh]"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>}>
        {currentRoute === 'home' && <Home onToolSelect={navigateToTool} onNavigate={navigateTo} />}
        {currentRoute === 'tool' && activeTool && (
          activeTool.id === 'create-pdf'
            ? <CreatePanel />
            : <ToolView key={activeTool.id} tool={activeTool} />
        )}
        {currentRoute === 'workspace' && <Workspace onNavigate={navigateTo} />}
        {currentRoute === 'panel' && <StealthPanel />}
        {currentRoute === 'dashboard' && <Dashboard onNavigate={navigateTo} />}
        {currentRoute === 'seo-admin' && <SeoDashboard onNavigate={navigateTo} />}
        {currentRoute === 'privacy' && <Privacy />}
        {currentRoute === 'terms' && <Terms />}
        {currentRoute === 'api' && <ApiDocs />}
        {currentRoute === 'help' && <HelpCenter />}
        {currentRoute === 'docs' && <DocsView onNavigate={navigateTo} />}
        {currentRoute === 'login' && <AuthPage onNavigate={navigateTo} initialMode="login" />}
        {currentRoute === 'signup' && <AuthPage onNavigate={navigateTo} initialMode="signup" />}
        {currentRoute === 'upload-session' && <QrSession type="upload" />}
        {currentRoute === 'download-session' && <QrSession type="download" />}
        {currentRoute === 'not-found' && <NotFound onNavigate={navigateTo} />}
        </Suspense>
      </main>

      {currentRoute !== 'login' && currentRoute !== 'signup' && !hideFooter && (
        <Footer onNavigate={navigateTo} onChangeLanguage={changeLanguageSpa} />
      )}
      
      <LanguageSuggestion />
    </div>
  );
}

export default App;
