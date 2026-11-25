import { Menu, X, Layers, User, ChevronDown, Files, Scissors, FileText, Image, FileLock2, Minimize2, Edit3, FileCode2, FileUp, FileDown, FileSignature, FileWarning, RotateCw, Maximize2, ListOrdered, FileBadge2, Wrench, Layers2, FileImage, Globe2, Camera, ScanText, FileDiff, ImageDown, Archive, FileKey, Grid3X3, FileType2, Images, Check, FilePlus } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/useAuthStore';
import { categories, tools } from '../data/tools';
import i18nConfig, { availableLanguages as autoLanguageCodes } from '../i18n';
import { Logo } from './Logo';

export default function Navbar({ onNavigate, onChangeLanguage }: { onNavigate: (route: string, toolId?: string, hash?: string) => void; onChangeLanguage: (lang: string) => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [mobileMenuTab, setMobileMenuTab] = useState<'main' | 'language'>('main');
  // 🌍 Dil listesi OTOMATİK — src/locales/ altındaki klasör adlarından gelir (i18n.ts glob).
  // Yeni dil eklemek = sadece src/locales/<kod>/translation.json klasörünü aç;
  // menü + header linkleri kendiliğinden görünür. Elle liste tutulmaz.
  // Endonym kuralı: her dil kendi adıyla görünür (en→English, tr→Türkçe, es→Español).
  const availableLanguages = autoLanguageCodes.map((code) => {
    if (code === 'en') return { code, name: 'English' };
    if (code === 'tr') return { code, name: 'Türkçe' };
    if (code === 'es') return { code, name: 'Español' };
    // Yeni diller için: yerleşik Intl.DisplayNames dilin KENDİ adını verir (endonym).
    try {
      return { code, name: new Intl.DisplayNames([code], { type: 'language' }).of(code) || code };
    } catch {
      return { code, name: code };
    }
  });
  const columnsCount = Math.ceil(availableLanguages.length / 10);
  const languagesPanelWidth = langOpen ? columnsCount * 192 : 0;
  const totalMenuWidth = langOpen ? 224 + (columnsCount * 192) : 224;
  const dropdownRef = useRef<HTMLDivElement>(null);
  const convertDropdownRef = useRef<HTMLDivElement>(null);
  const { t, i18n } = useTranslation();
  const { user, isAuthenticated, logout } = useAuthStore();

  const getLocalizedPath = (lang: string) => {
    const path = window.location.pathname;
    const langMatch = path.match(/^\/([a-z]{2})(?:\/|$)/);
    const activeLang = langMatch ? langMatch[1] : 'en';
    const supportedLangs = ['en', 'tr', 'es'];
    const currentLang = supportedLangs.includes(activeLang) ? activeLang : 'en';

    let cleanPath = currentLang !== 'en' ? path.replace(new RegExp(`^\\/${currentLang}`), '') : path;
    if (cleanPath === '') cleanPath = '/';

    if (cleanPath.endsWith('/') && cleanPath.length > 1) {
      cleanPath = cleanPath.slice(0, -1);
    }

    let route = cleanPath.substring(1);
    
    const currentTool = tools.find(tool => {
      return supportedLangs.some(l => {
        const slug = i18nConfig.t(`tools.${tool.id}.slug`, { lng: l, defaultValue: tool.id });
        return route === slug;
      }) || route === tool.id;
    });

    if (currentTool) {
      const localizedSlug = i18nConfig.t(`tools.${currentTool.id}.slug`, { lng: lang, defaultValue: currentTool.id });
      return lang === 'en' ? `/${localizedSlug}` : `/${lang}/${localizedSlug}`;
    }

    const specialRoutes = ['home', 'dashboard', 'privacy', 'terms', 'api', 'help', 'yardim', 'docs', 'login', 'signup', 'workspace'];
    if (specialRoutes.includes(route) || route === '') {
      if (route === 'home' || route === '') {
        return lang === 'en' ? '/' : `/${lang}`;
      }
      const resolvedRoute = route === 'yardim' ? 'help' : route;
      if (resolvedRoute === 'help') {
        return lang === 'tr' ? '/tr/yardim' : (lang === 'en' ? '/help' : `/${lang}/help`);
      }
      return lang === 'en' ? `/${resolvedRoute}` : `/${lang}/${resolvedRoute}`;
    }

    return lang === 'en' ? '/' : `/${lang}`;
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
      if (convertDropdownRef.current && !convertDropdownRef.current.contains(e.target as Node)) {
        setConvertOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Lock body scroll when mobile menus are open
  useEffect(() => {
    if (menuOpen || mobileToolsOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    if (!menuOpen) {
      setMobileMenuTab('main');
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen, mobileToolsOpen]);

  const getCategoryIcon = (categoryId: string) => {
    switch(categoryId) {
      case 'create': return FilePlus;
      case 'organize': return Files;
      case 'edit': return Edit3;
      case 'convert-to': return FileUp;
      case 'convert-from': return FileDown;
      case 'optimize-security': return FileLock2;
      default: return Files;
    }
  };

  const navItemClass = "text-[14px] text-slate-800 hover:text-[#de3029] font-semibold uppercase tracking-widest transition-all duration-200 cursor-pointer px-3 py-2";
  const mobileNavItemClass = "block px-3 py-3 rounded-xl text-base font-medium text-slate-700 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer";

  return (
    <nav className="bg-white/95 md:bg-white/80 md:backdrop-blur-md border-b border-slate-200 fixed top-0 left-0 right-0 z-50">
      {/* 1024–1279px: satır toplam genişliği viewport'u ~46px aşıyordu →
          sağdaki 9-nokta butonu kesiliyordu. Bu aralıkta yatay dolgu
          sıkılır; xl (1280px)+ ekranlarda aynen eski hâline döner. */}
      <div className="max-w-full mx-auto px-4 sm:px-6 lg:px-6 xl:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center h-full">
            <a href={i18n.language === 'en' ? '/' : `/${i18n.language}`} className="flex-shrink-0 flex items-center cursor-pointer group mr-8 lg:mr-4 xl:mr-8" onClick={(e) => { e.preventDefault(); setMenuOpen(false); setMobileToolsOpen(false); onNavigate('home'); }}>
              <Logo className="h-11 md:h-12 w-[140px] md:w-[180px] flex-shrink-0" />

		 </a>

            <div className="hidden md:flex items-center space-x-6 lg:space-x-4 xl:space-x-6 h-full">
              {/* Merge PDF */}
              <a href={i18n.language === 'en' ? `/${t('tools.merge.slug', { defaultValue: 'merge' })}` : `/${i18n.language}/${t('tools.merge.slug', { defaultValue: 'merge' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'merge'); }} className={`${navItemClass} hidden lg:block`}>
                {t('tools.merge.title', 'Merge PDF')}
              </a>

              {/* Split PDF */}
              <a href={i18n.language === 'en' ? `/${t('tools.split.slug', { defaultValue: 'split' })}` : `/${i18n.language}/${t('tools.split.slug', { defaultValue: 'split' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'split'); }} className={`${navItemClass} hidden lg:block`}>
                {t('tools.split.title', 'Split PDF')}
              </a>

              {/* Compress PDF */}
              <a href={i18n.language === 'en' ? `/${t('tools.compress.slug', { defaultValue: 'compress' })}` : `/${i18n.language}/${t('tools.compress.slug', { defaultValue: 'compress' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'compress'); }} className={`${navItemClass} hidden lg:block`}>
                {t('tools.compress.title', 'Compress PDF')}
              </a>

              {/* Convert PDF Menu */}
              <div 
                className="relative hidden lg:flex items-center h-full" 
                ref={convertDropdownRef}
                onMouseEnter={() => { setConvertOpen(true); setToolsOpen(false); }}
                onMouseLeave={() => setConvertOpen(false)}
              >
                <button 
                  onClick={() => setConvertOpen(!convertOpen)}
                  className={`${navItemClass} flex items-center gap-1`}
                  aria-label="PDF dönüştürme menüsü"
                >
                  {t('nav.convertPdf', 'Convert PDF')}
                  <ChevronDown size={14} className={`transition-transform ${convertOpen ? 'rotate-180' : ''}`} />
                </button>
                
                {convertOpen && (
                  <div 
                    className="absolute top-full pt-3 w-[440px] z-[60]"
                    style={{ left: '50%', transform: 'translateX(-50%)' }}
                  >
                    <div className="absolute top-[5px] left-1/2 -translate-x-1/2 w-4 h-4 bg-white border-t border-l border-slate-200 transform rotate-45 z-10 rounded-tl-sm"></div>
                    <div className="relative bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
                      <div className="grid grid-cols-2 divide-x divide-slate-100">
                      <div className="p-4">
                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100 uppercase text-[12px] font-black text-slate-400 tracking-widest">
                          <span>{t('categories.convert-to.title', 'Convert to PDF')}</span>
                        </div>
                        <div className="space-y-1">
                          {tools.filter(t => ['jpg-to-pdf', 'word-to-pdf', 'ppt-to-pdf', 'excel-to-pdf', 'html-to-pdf'].includes(t.id)).map((tool) => {
                            const ToolIcon = tool.icon;
                            return (
                              <a
                                key={tool.id}
                                href={i18n.language === 'en' ? `/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}` : `/${i18n.language}/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  setConvertOpen(false);
                                  onNavigate('tool', tool.id);
                                }}
                                className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 hover:text-blue-600 transition-colors text-sm font-medium"
                              >
                                <ToolIcon size={16} className={tool.color} />
                                <span>{t(`tools.${tool.id}.title`, tool.title)}</span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                      <div className="p-4">
                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100 uppercase text-[12px] font-black text-slate-400 tracking-widest">
                          <span>{t('categories.convert-from.title', 'Convert from PDF')}</span>
                        </div>
                        <div className="space-y-1">
                          {tools.filter(t => ['pdf-to-jpg', 'pdf-to-pdfa', 'pdf-to-word', 'pdf-to-ppt', 'pdf-to-excel'].includes(t.id)).map((tool) => {
                            const ToolIcon = tool.icon;
                            return (
                              <a
                                key={tool.id}
                                href={i18n.language === 'en' ? `/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}` : `/${i18n.language}/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}`}
                                onClick={(e) => {
                                  e.preventDefault();
                                  setConvertOpen(false);
                                  onNavigate('tool', tool.id);
                                }}
                                className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-50 text-slate-700 hover:text-blue-600 transition-colors text-sm font-medium"
                              >
                                <ToolIcon size={16} className={tool.color} />
                                <span>{t(`tools.${tool.id}.title`, tool.title)}</span>
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                )}
              </div>

              <div 
                className="relative flex items-center h-full" 
                ref={dropdownRef}
                onMouseEnter={() => { setToolsOpen(true); setConvertOpen(false); }}
                onMouseLeave={() => setToolsOpen(false)}
              >
                <button 
                  onClick={() => setToolsOpen(!toolsOpen)}
                  className={`${navItemClass} flex items-center gap-1`}
                >
                  {t('nav.tools')}
                  <ChevronDown size={14} className={`transition-transform ${toolsOpen ? 'rotate-180' : ''}`} />
                </button>
                
                {toolsOpen && (
                  <>
                    <div className="absolute top-[68px] left-1/2 -translate-x-1/2 w-4 h-4 bg-white border-t border-l border-slate-200 transform rotate-45 z-[59] rounded-tl-sm"></div>
                    <div 
                      className="fixed top-16 pt-3 w-[1100px] max-w-[95vw] z-[60]"
                      style={{ left: '50%', transform: 'translateX(-50%)' }}
                    >
                      <div className="relative bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden">
                      {/* Header Banner */}
                      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4">
                        <h3 className="text-white font-bold text-lg">{t('allTools.title', 'All PDF Tools')}</h3>
                        <p className="text-blue-100 text-sm">{t('allTools.subtitle', 'All the tools you need to work with PDF files')}</p>
                      </div>
                      
                      <div className="grid grid-cols-5 divide-x divide-slate-100">
                      {categories.filter((cat) => cat.id !== 'create').map((cat) => {
                        const CatIcon = getCategoryIcon(cat.id);
                        const catTools = tools.filter(tool => tool.categoryId === cat.id);
                        return (
                          <div key={cat.id} className="p-4">
                            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
                              <CatIcon size={16} className="text-blue-600" />
                              <span className="font-semibold text-slate-800 text-sm">{t(`categories.${cat.id}.title`, cat.title)}</span>
                            </div>
                            <div className="space-y-1">
                              {catTools.map((tool) => {
                                const ToolIcon = tool.icon;
                                return (
                                  <a
                                    key={tool.id}
                                    href={i18n.language === 'en' ? `/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}` : `/${i18n.language}/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}`}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      setToolsOpen(false);
                                      onNavigate('tool', tool.id);
                                    }}
                                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-slate-600 hover:text-blue-600 transition-colors text-sm"
                                  >
                                    <ToolIcon size={14} className={tool.color} />
                                    <span>{t(`tools.${tool.id}.title`, tool.title)}</span>
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Create PDF — başlıksız alt giriş (kategori başlığı olmadan, çizgisiz) */}
                    <div className="px-4 pb-3">
                      <div className="space-y-1">
                        {tools.filter((tool) => tool.categoryId === 'create').map((tool) => {
                          const ToolIcon = tool.icon;
                          return (
                            <a
                              key={tool.id}
                              href={i18n.language === 'en' ? `/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}` : `/${i18n.language}/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}`}
                              onClick={(e) => {
                                e.preventDefault();
                                setToolsOpen(false);
                                onNavigate('tool', tool.id);
                              }}
                              className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 text-slate-600 hover:text-blue-600 transition-colors text-sm"
                            >
                              <ToolIcon size={14} className={tool.color} />
                              <span>{t(`tools.${tool.id}.title`, tool.title)}</span>
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
                </>
                )}
              </div>
            </div>
          </div>

          <div className="hidden md:flex items-center space-x-4 ml-auto">
            {isAuthenticated && user ? (
               <div className="flex items-center gap-4">
                  <button onClick={() => onNavigate('dashboard')} className="flex items-center gap-2 text-sm font-medium text-slate-700 bg-slate-100 px-3 py-1.5 rounded-full hover:bg-slate-200 transition-colors">
                     <User size={16} className="text-slate-500" />
                     <span>{user.name}</span>
                  </button>
                  <button onClick={logout} className="text-sm text-red-600 font-medium hover:text-red-700">{t('nav.logout')}</button>
               </div>
            ) : (
              <>
                <button onClick={() => onNavigate('login')} className="text-[14px] text-slate-800 hover:text-[#de3029] font-semibold uppercase tracking-widest transition-colors py-2 px-2 -my-2">{t('nav.login', 'Log in')}</button>
                <button onClick={() => onNavigate('signup')} className="bg-[#de3029] hover:bg-[#cc2b26] text-white px-6 py-[10px] rounded-lg text-[14px] font-semibold uppercase tracking-widest transition-all ml-4 shadow-lg shadow-red-500/20">
                  {t('nav.signup', 'Sign up')}
                </button>
              </>
            )}
          </div>

          {/* 9-Dots Main Menu (Desktop) */}
          <div className="hidden md:flex relative items-center ml-4 lg:ml-2 xl:ml-4 group">
            <button className="p-2 text-slate-600 hover:text-[#de3029] transition-colors rounded-lg hover:bg-slate-50 cursor-pointer flex items-center justify-center" aria-label="Menü">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <circle cx="5" cy="5" r="2" />
                <circle cx="12" cy="5" r="2" />
                <circle cx="19" cy="5" r="2" />
                <circle cx="5" cy="12" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="19" cy="12" r="2" />
                <circle cx="5" cy="19" r="2" />
                <circle cx="12" cy="19" r="2" />
                <circle cx="19" cy="19" r="2" />
              </svg>
            </button>
            
            <div 
              className="absolute top-full right-0 pt-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-300 ease-out z-[60]"
              style={{ width: `${totalMenuWidth}px` }}
            >
              <div className="relative bg-white rounded-xl shadow-2xl border border-slate-200">
                {/* Arrow */}
                <div className="absolute -top-2 right-4 w-4 h-4 bg-white border-t border-l border-slate-200 transform rotate-45 z-0"></div>
                
                {/* Scroll/Content Container with overflow-hidden to allow horizontal drawer expansion */}
                <div className="relative z-10 rounded-xl overflow-hidden flex flex-row-reverse w-full h-[380px]">
                  
                  {/* Main Menu (Right Side, w-56) */}
                  <div className="py-2 flex flex-col w-56 flex-shrink-0 bg-white h-full justify-between">
                    <div className="flex flex-col">
                      <a href={i18n.language === 'en' ? '/' : `/${i18n.language}`} onClick={(e) => { e.preventDefault(); onNavigate('home'); }} className="px-5 py-2.5 text-[14px] text-slate-700 hover:text-[#de3029] hover:bg-slate-50 font-semibold transition-colors">{t('dotsMenu.about', 'About us')}</a>
                      
                      <div className="px-5 py-2 text-[12px] font-black text-slate-400 uppercase tracking-widest mt-1 border-t border-slate-100 pt-3">{t('dotsMenu.help', 'Help')}</div>
                      <a href={i18n.language === 'tr' ? '/tr/yardim' : (i18n.language === 'en' ? '/help' : `/${i18n.language}/help`)} onClick={(e) => { e.preventDefault(); onNavigate('help'); }} className="px-5 py-2 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors">{t('dotsMenu.faq', 'FAQ')}</a>
                      <a href={i18n.language === 'en' ? '/docs' : `/${i18n.language}/docs`} onClick={(e) => { e.preventDefault(); onNavigate('docs'); }} className="px-5 py-2 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors">{t('nav.documentation', 'Documentation')}</a>
                      <a href={i18n.language === 'en' ? '/terms' : `/${i18n.language}/terms`} onClick={(e) => { e.preventDefault(); onNavigate('terms'); }} className="px-5 py-2 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors">{t('dotsMenu.legal', 'Terms & Privacy')}</a>
                      <a href={i18n.language === 'tr' ? '/tr/yardim#contact' : (i18n.language === 'en' ? '/help#contact' : `/${i18n.language}/help#contact`)} onClick={(e) => { e.preventDefault(); onNavigate('help', undefined, '#contact'); }} className="px-5 py-2 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors">{t('dotsMenu.contact', 'Contact')}</a>
                    </div>
                    
                    <div className="flex flex-col">
                      <div className="border-t border-slate-100 my-2"></div>
                      
                      <div 
                        className="relative"
                        onMouseEnter={() => setLangOpen(true)}
                        onMouseLeave={() => setLangOpen(false)}
                      >
                        <div className="px-5 py-2.5 text-[14px] text-slate-700 hover:text-[#de3029] hover:bg-slate-50 font-semibold transition-colors flex justify-between items-center cursor-pointer">
                          <span>{t('dotsMenu.language', 'Language')}</span>
                          <span className="text-slate-400 text-xs">▶</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Languages Panel (Left Side, dynamic width) */}
                  <div 
                    className="overflow-hidden transition-all duration-300 ease-out bg-white border-r border-slate-100 flex flex-col flex-wrap content-start py-2 flex-shrink-0 h-full gap-y-0.5"
                    style={{ width: `${languagesPanelWidth}px` }}
                    onMouseEnter={() => setLangOpen(true)}
                    onMouseLeave={() => setLangOpen(false)}
                  >
                    {availableLanguages.map((lang) => (
                      <a 
                        key={lang.code}
                        href={lang.code === 'en' ? '/' : `/${lang.code}`}
                        onClick={(e) => { e.preventDefault(); onChangeLanguage(lang.code); setLangOpen(false); setMenuOpen(false); }}
                        className={`w-[180px] mx-1.5 flex items-center justify-between px-4 py-2.5 text-[14px] font-semibold transition-colors hover:bg-slate-50 rounded-lg ${i18n.language === lang.code ? 'text-[#de3029]' : 'text-slate-700 hover:text-[#de3029]'}`}
                      >
                        {lang.name}
                        {i18n.language === lang.code && <Check size={16} strokeWidth={3} className="text-[#de3029]" />}
                      </a>
                    ))}
                  </div>

                </div>
              </div>
            </div>
          </div>

          {/* Mobile Menu Buttons */}
          <div className="md:hidden flex items-center gap-1">
            <button 
              onClick={() => { setMobileToolsOpen(!mobileToolsOpen); setMenuOpen(false); }}
              className={`p-2.5 transition-colors focus:outline-none ${mobileToolsOpen ? 'text-blue-600' : 'text-slate-700 hover:text-slate-900'}`}
              aria-label="Araçlar"
            >
              {mobileToolsOpen ? <X size={24} /> : <Grid3X3 size={24} />}
            </button>
            <button 
              onClick={() => { setMenuOpen(!menuOpen); setMobileToolsOpen(false); }}
              className={`p-2.5 transition-colors focus:outline-none ${menuOpen ? 'text-blue-600' : 'text-slate-700 hover:text-slate-900'}`}
              aria-label="Menü"
            >
              {menuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Tools Menu (Full Screen Minimal) */}
      {mobileToolsOpen && (
        <div className="md:hidden bg-slate-50/95 backdrop-blur-md absolute left-0 top-16 z-[100] overflow-y-auto w-full h-[calc(100vh-4rem)] animate-in fade-in duration-200">
          <div className="px-5 py-6 space-y-7 pb-24">
            {categories.map((cat) => {
              const catTools = tools.filter(tool => tool.categoryId === cat.id);
              return (
                <div key={cat.id} className="space-y-3">
                  <h4 className="text-[12px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 pb-1.5 mb-1 flex items-center gap-1">
                    <span>{t(`categories.${cat.id}.title`, cat.title)}</span>
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {catTools.map((tool) => {
                      const ToolIcon = tool.icon;
                      return (
                        <a
                          key={tool.id}
                          href={i18n.language === 'en' ? `/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}` : `/${i18n.language}/${t(`tools.${tool.id}.slug`, { defaultValue: tool.id })}`}
                          onClick={(e) => {
                            e.preventDefault();
                            setMobileToolsOpen(false);
                            onNavigate('tool', tool.id);
                          }}
                          className="flex items-center gap-2.5 p-2.5 px-3 rounded-lg border border-slate-200/40 bg-white hover:bg-slate-50 active:bg-slate-100 hover:border-slate-300 active:scale-95 transition-all duration-150 shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
                        >
                          <div className={`p-0.5 flex-shrink-0 ${tool.color}`}>
                            <ToolIcon size={18} strokeWidth={2.5} />
                          </div>
                          <span className="font-semibold text-[13px] text-slate-800 tracking-tight leading-tight line-clamp-1">{t(`tools.${tool.id}.title`, tool.title)}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="md:hidden bg-slate-50/95 backdrop-blur-md absolute left-0 top-16 z-[100] overflow-y-auto w-full h-[calc(100vh-4rem)] shadow-2xl origin-top animate-in fade-in duration-200">
          <div className="px-5 py-6 pb-24 max-w-sm mx-auto">
            <div className="bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
              
              {mobileMenuTab === 'main' ? (
                <>
                  {/* Main Menu Links (Tıpkı PC 9-Nokta gibi) */}
                  <div className="py-2 flex flex-col">
                    <a 
                      href={i18n.language === 'en' ? '/' : `/${i18n.language}`} 
                      onClick={(e) => { e.preventDefault(); onNavigate('home'); setMenuOpen(false); }} 
                      className="px-5 py-2.5 text-[14px] text-slate-700 hover:text-[#de3029] hover:bg-slate-50 font-semibold transition-colors"
                    >
                      {t('dotsMenu.about', 'About us')}
                    </a>
                    
                    <div className="px-5 py-2 text-[12px] font-black text-slate-400 uppercase tracking-widest mt-1 border-t border-slate-100 pt-3">
                      {t('dotsMenu.help', 'Help')}
                    </div>
                    
                    <a 
                      href={i18n.language === 'tr' ? '/tr/yardim' : (i18n.language === 'en' ? '/help' : `/${i18n.language}/help`)} 
                      onClick={(e) => { e.preventDefault(); onNavigate('help'); setMenuOpen(false); }} 
                      className="px-5 py-2.5 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors"
                    >
                      {t('dotsMenu.faq', 'FAQ')}
                    </a>
                    
                    <a 
                      href={i18n.language === 'en' ? '/docs' : `/${i18n.language}/docs`} 
                      onClick={(e) => { e.preventDefault(); onNavigate('docs'); setMenuOpen(false); }} 
                      className="px-5 py-2.5 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors"
                    >
                      {t('nav.documentation', 'Documentation')}
                    </a>
                    
                    <a 
                      href={i18n.language === 'en' ? '/terms' : `/${i18n.language}/terms`} 
                      onClick={(e) => { e.preventDefault(); onNavigate('terms'); setMenuOpen(false); }} 
                      className="px-5 py-2.5 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors"
                    >
                      {t('dotsMenu.legal', 'Terms & Privacy')}
                    </a>
                    
                    <a 
                      href={i18n.language === 'tr' ? '/tr/yardim#contact' : (i18n.language === 'en' ? '/help#contact' : `/${i18n.language}/help#contact`)} 
                      onClick={(e) => { e.preventDefault(); onNavigate('help'); setMenuOpen(false); setTimeout(() => { window.location.hash = 'contact'; }, 50); }} 
                      className="px-5 py-2.5 text-[14px] text-slate-600 hover:text-[#de3029] hover:bg-slate-50 font-medium transition-colors"
                    >
                      {t('dotsMenu.contact', 'Contact')}
                    </a>
                  </div>

                  {/* Language Selection Row Item (Tıpkı PC 9-Nokta dil butonu gibi) */}
                  <div className="py-2 flex flex-col">
                    <button
                      onClick={() => setMobileMenuTab('language')}
                      className="px-5 py-2.5 text-[14px] text-slate-700 hover:text-[#de3029] hover:bg-slate-50 font-semibold transition-colors flex justify-between items-center cursor-pointer"
                    >
                      <span>{t('dotsMenu.language', 'Language')}</span>
                      <span className="text-slate-400 text-xs">▶</span>
                    </button>
                  </div>

                  {/* User Sign-In/Profile Section */}
                  {isAuthenticated && user ? (
                    <div className="bg-slate-50 p-4 border-t border-slate-100 flex flex-col gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-700 font-bold text-xs">
                          {user.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 text-xs truncate leading-none">
                            {t('nav.hello', { name: user.name })}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">
                            {user.email}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 mt-1">
                        <button 
                          onClick={() => { onNavigate('dashboard'); setMenuOpen(false); }} 
                          className="flex items-center justify-center gap-1 py-1.5 px-3 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 active:scale-95 transition-all text-xs font-semibold text-slate-700"
                        >
                          <User size={12} />
                          <span>{t('dotsMenu.about', 'Dashboard')}</span>
                        </button>
                        <button 
                          onClick={() => { logout(); setMenuOpen(false); }} 
                          className="flex items-center justify-center py-1.5 px-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg active:scale-95 transition-all text-xs font-semibold"
                        >
                          <span>{t('nav.mobileLogout', 'Log out')}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 p-4 bg-slate-50 border-t border-slate-100">
                      <button 
                        onClick={() => { onNavigate('login'); setMenuOpen(false); }} 
                        className="py-2.5 px-4 text-center rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 active:scale-95 transition-all"
                      >
                        {t('nav.login', 'Log In')}
                      </button>
                      <button 
                        onClick={() => { onNavigate('signup'); setMenuOpen(false); }} 
                        className="py-2.5 px-4 text-center rounded-lg bg-[#de3029] hover:bg-[#cc2b26] active:scale-95 transition-all text-xs font-bold text-white shadow-md shadow-red-500/10"
                      >
                        {t('nav.signup', 'Sign Up')}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                /* Sub-menu Language Selection Page (Tıpkı PC 9-Nokta dil paneli gibi) */
                <div className="py-2 flex flex-col">
                  <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-100 mb-2">
                    <button 
                      onClick={() => setMobileMenuTab('main')}
                      className="p-1 px-2.5 rounded-lg text-slate-500 hover:text-[#de3029] hover:bg-slate-50 transition-colors flex items-center gap-1 text-xs font-semibold cursor-pointer"
                    >
                      <span>← {t('back', 'Geri')}</span>
                    </button>
                    <span className="font-bold text-slate-800 text-sm ml-auto mr-2">
                      {t('dotsMenu.language', 'Language')}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1 px-2">
                    {availableLanguages.map((lang) => {
                      const isActive = i18n.language === lang.code;
                      return (
                        <a
                          key={lang.code}
                          href={lang.code === 'en' ? '/' : `/${lang.code}`}
                          onClick={(e) => { e.preventDefault(); onChangeLanguage(lang.code); setLangOpen(false); setMenuOpen(false); }}
                          className={`w-full flex items-center justify-between px-4 py-3 text-[14px] font-semibold transition-colors hover:bg-slate-50 rounded-lg text-left ${isActive ? 'text-[#de3029] bg-red-50/50' : 'text-slate-700 hover:text-[#de3029]'}`}
                        >
                          <span>{lang.name}</span>
                          {isActive && <Check size={16} strokeWidth={3} className="text-[#de3029]" />}
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>
      )}
    </nav>
  );
}