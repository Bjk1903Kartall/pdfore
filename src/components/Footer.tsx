import React from 'react';
import { Globe, ChevronDown, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tools } from '../data/tools';
import i18nConfig from '../i18n';

export default function Footer({ onNavigate, onChangeLanguage }: { onNavigate: (route: string, toolId?: string, hash?: string) => void; onChangeLanguage: (lang: string) => void }) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language === 'en';
  const langPrefix = isEn ? '' : `/${i18n.language}`;

  const [isLangOpen, setIsLangOpen] = React.useState(false);
  const langRef = React.useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(event.target as Node)) {
        setIsLangOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getLocalizedPath = (lang: string) => {
    const path = window.location.pathname;
    const langMatch = path.match(/^\/([a-z]{2})(?:\/|$)/);
    const activeLang = langMatch ? langMatch[1] : 'en';
    const supportedLangs = ['en', 'tr', 'es'];
    const currentLang = supportedLangs.includes(activeLang) ? activeLang : 'en';

    let cleanPath = currentLang !== 'en' ? path.replace(new RegExp(`^\\/${currentLang}`), '') : path;
    if (cleanPath === '') cleanPath = '/';

    // Remove any trailing slash to prevent match failures
    if (cleanPath.endsWith('/') && cleanPath.length > 1) {
      cleanPath = cleanPath.slice(0, -1);
    }

    // If it's a tool page, find the slug for the other language
    // This is the core language-switch route logic
    let route = cleanPath.substring(1);
    
    // Check if we are in a tool page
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

    // For other routes (privacy, terms, etc.)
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

  const languageNames: Record<string, string> = {
    en: 'English',
    tr: 'Türkçe',
    es: 'Español'
  };

  return (
    <footer className="bg-slate-900 text-slate-300 py-12 md:py-16 px-4 sm:px-6 lg:px-8 mt-auto">
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12 lg:gap-8">
        
        {/* Brand & Language Section */}
        <div className="col-span-2 md:col-span-1 lg:col-span-1 space-y-5 flex flex-col items-center md:items-start text-center md:text-left" ref={langRef}>
          <p className="text-sm text-slate-400 leading-relaxed px-4 md:px-0 max-w-[280px] md:max-w-none mx-auto">
            {t('footer.description')}
          </p>

          <div className="relative inline-block mt-4 w-full md:w-auto px-4 md:px-0">
            <button 
              onClick={() => setIsLangOpen(!isLangOpen)}
              className={`flex items-center justify-center md:justify-start gap-2 px-4 py-3 md:px-3 md:py-2 md:-ml-3 text-sm font-bold md:font-medium transition-all rounded-xl md:rounded-lg focus:outline-none w-full md:w-auto border border-slate-700/50 md:border-transparent ${isLangOpen ? 'text-white bg-slate-800 shadow-inner border-slate-700' : 'text-slate-300 hover:text-white hover:bg-slate-800 bg-slate-800/50 md:bg-transparent'}`}
            >
              <Globe size={18} className="md:w-4 md:h-4" />
              <span>{languageNames[i18n.language] || 'English'}</span>
              <ChevronDown size={16} className={`md:w-3.5 md:h-3.5 transition-transform duration-200 ${isLangOpen ? 'rotate-180' : ''}`} />
            </button>
            
            {isLangOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 md:left-0 md:-translate-x-0 bottom-full mb-3 md:mb-2 w-[calc(100%-2rem)] md:w-44 bg-slate-800 rounded-xl shadow-2xl z-50 border border-slate-700/50 py-2.5 overflow-hidden ring-1 ring-black/20 animate-in fade-in slide-in-from-bottom-2 duration-200">
                <div className="px-3 pb-1 mb-1 border-b border-slate-705/50 text-center md:text-left">
                   <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('nav.language', { defaultValue: 'Language' })}</span>
                </div>
                <a 
                  href={getLocalizedPath('en')}
                  onClick={(e) => { e.preventDefault(); onChangeLanguage('en'); setIsLangOpen(false); }}
                  className="flex items-center justify-between px-4 py-3 md:py-2.5 hover:bg-slate-700/80 text-sm text-slate-200 transition-colors group"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 text-center">🇺🇸</span>
                    <span className="font-medium md:font-normal">English</span>
                  </div>
                  {i18n.language === 'en' && <Check size={16} className="text-blue-500" />}
                </a>
                <a 
                  href={getLocalizedPath('tr')}
                  onClick={(e) => { e.preventDefault(); onChangeLanguage('tr'); setIsLangOpen(false); }}
                  className="flex items-center justify-between px-4 py-3 md:py-2.5 hover:bg-slate-700/80 text-sm text-slate-200 transition-colors group"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 text-center">🇹🇷</span>
                    <span className="font-medium md:font-normal">Türkçe</span>
                  </div>
                  {i18n.language === 'tr' && <Check size={16} className="text-blue-500" />}
                </a>
                <a 
                  href={getLocalizedPath('es')}
                  onClick={(e) => { e.preventDefault(); onChangeLanguage('es'); setIsLangOpen(false); }}
                  className="flex items-center justify-between px-4 py-3 md:py-2.5 hover:bg-slate-700/80 text-sm text-slate-200 transition-colors group"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 text-center">🇪🇸</span>
                    <span className="font-medium md:font-normal">Español</span>
                  </div>
                  {i18n.language === 'es' && <Check size={16} className="text-blue-500" />}
                </a>
              </div>
            )}
          </div>
        </div>
        
        {/* Popular Tools */}
        <div className="col-span-1 text-center md:text-left">
          <h2 className="text-white font-bold mb-4 md:mb-5 text-xs md:text-sm uppercase tracking-wider">{t('footer.popular')}</h2>
          <ul className="space-y-4 md:space-y-4 lg:space-y-3 text-[13px] md:text-sm text-slate-400">
            <li><a href={isEn ? `/${t('tools.merge.slug', { defaultValue: 'merge' })}` : `${langPrefix}/${t('tools.merge.slug', { defaultValue: 'merge' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'merge'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('tools.merge.title', 'Merge PDF')}</a></li>
            <li><a href={isEn ? `/${t('tools.split.slug', { defaultValue: 'split' })}` : `${langPrefix}/${t('tools.split.slug', { defaultValue: 'split' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'split'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('tools.split.title', 'Split PDF')}</a></li>
            <li><a href={isEn ? `/${t('tools.compress.slug', { defaultValue: 'compress' })}` : `${langPrefix}/${t('tools.compress.slug', { defaultValue: 'compress' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'compress'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('tools.compress.title', 'Compress PDF')}</a></li>
            <li><a href={isEn ? `/${t('tools.pdf-to-word.slug', { defaultValue: 'pdf-to-word' })}` : `${langPrefix}/${t('tools.pdf-to-word.slug', { defaultValue: 'pdf-to-word' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'pdf-to-word'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('tools.pdf-to-word.title', 'PDF to Word')}</a></li>
          </ul>
        </div>

        {/* Other Tools */}
        <div className="col-span-1 text-center md:text-left">
          <h2 className="text-white font-bold mb-4 md:mb-5 text-xs md:text-sm uppercase tracking-wider">{t('footer.other')}</h2>
          <ul className="space-y-4 md:space-y-4 lg:space-y-3 text-[13px] md:text-sm text-slate-400">
            <li><a href={isEn ? `/${t('tools.word-to-pdf.slug', { defaultValue: 'word-to-pdf' })}` : `${langPrefix}/${t('tools.word-to-pdf.slug', { defaultValue: 'word-to-pdf' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'word-to-pdf'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('tools.word-to-pdf.title', 'Word to PDF')}</a></li>
            <li><a href={isEn ? `/${t('tools.jpg-to-pdf.slug', { defaultValue: 'jpg-to-pdf' })}` : `${langPrefix}/${t('tools.jpg-to-pdf.slug', { defaultValue: 'jpg-to-pdf' })}`} onClick={(e) => { e.preventDefault(); onNavigate('tool', 'jpg-to-pdf'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('tools.jpg-to-pdf.title', 'JPG to PDF')}</a></li>
            <li><a href={isEn ? '/docs' : `${langPrefix}/docs`} onClick={(e) => { e.preventDefault(); onNavigate('docs'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('nav.documentation', 'Documentation')}</a></li>
            <li><a href={i18n.language === 'tr' ? '/tr/yardim#contact' : (isEn ? '/help#contact' : `${langPrefix}/help#contact`)} onClick={(e) => { e.preventDefault(); onNavigate('help', undefined, '#contact'); }} className="hover:text-blue-400 transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{i18n.language === 'tr' ? 'İletişim Formu' : 'Contact Form'}</a></li>
          </ul>
        </div>

        {/* Company Links (Horizontal on mobile) */}
        <div className="col-span-2 md:col-span-1 lg:col-span-1 flex flex-col items-center md:items-start text-center md:text-left pt-6 md:pt-0 border-t border-slate-800 md:border-t-0">
          <h2 className="text-white font-bold mb-4 md:mb-5 text-xs md:text-sm uppercase tracking-wider">{t('footer.company')}</h2>
          <ul className="flex flex-wrap justify-center md:justify-start gap-x-6 gap-y-3 md:block md:space-y-3 lg:space-y-3 text-[13px] md:text-sm text-slate-400">
            <li className="md:block"><a href={i18n.language === 'tr' ? '/tr/yardim' : (isEn ? '/help' : `${langPrefix}/help`)} onClick={(e) => { e.preventDefault(); onNavigate('help'); }} className="hover:text-white transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('footer.help')}</a></li>
            <li className="md:block"><a href={isEn ? '/privacy' : `${langPrefix}/privacy`} onClick={(e) => { e.preventDefault(); onNavigate('privacy'); }} className="hover:text-white transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('footer.privacy')}</a></li>
            <li className="md:block"><a href={isEn ? '/api' : `${langPrefix}/api`} onClick={(e) => { e.preventDefault(); onNavigate('api'); }} className="hover:text-white transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('nav.api')}</a></li>
            <li className="md:block"><a href={isEn ? '/terms' : `${langPrefix}/terms`} onClick={(e) => { e.preventDefault(); onNavigate('terms'); }} className="hover:text-white transition-colors cursor-pointer py-2 md:py-2 lg:py-0 block md:inline-block">{t('footer.terms')}</a></li>
          </ul>
        </div>
      </div>
      
      <div className="max-w-7xl mx-auto mt-12 md:mt-16 pt-8 border-t border-slate-800 flex flex-col md:flex-row justify-between items-center text-xs md:text-sm text-slate-400 gap-4 md:gap-0">
        <p className="order-2 md:order-1 text-center md:text-left">&copy; {new Date().getFullYear()} pdfore.com. {t('footer.rights')}</p>
        <div className="order-1 md:order-2 flex space-x-6 bg-slate-800/50 md:bg-transparent px-4 py-2 md:p-0 rounded-full md:rounded-none">
          <p className="flex items-center gap-2 text-[12px] md:text-xs font-semibold tracking-wider uppercase">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-pulse"></span> {t('footer.systems', { defaultValue: 'SYSTEMS OPERATIONAL' })}
          </p>
        </div>
      </div>
    </footer>
  );
}