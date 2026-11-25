import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { Helmet } from '../lib/helmet';

interface NotFoundProps {
  onNavigate: (route: string) => void;
}

export function NotFound({ onNavigate }: NotFoundProps) {
  const { t } = useTranslation();

  // Scroll to top on mount
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <>
      <Helmet>
        <title>{t('notFound.seo.title', 'Page Not Found - pdfore.com')}</title>
        <meta name="description" content={t('notFound.seo.description', 'The page you are looking for does not exist.')} />
        {/* CRITICAL: A 404 page should NEVER be indexed by search engines */}
        <meta name="robots" content="noindex, follow" />
      </Helmet>
      <div className="min-h-[70vh] bg-[#f8f9fa] flex items-center justify-center px-4 sm:px-6 lg:px-8 py-24 font-sans">
      <div className="max-w-xl w-full text-center">
        {/* Big 404 Graphic */}
        <h1 className="text-[120px] sm:text-[150px] font-extrabold text-[#de3029] leading-none mb-4 select-none drop-shadow-sm">
          {t('notFound.title')}
        </h1>
        
        {/* Title */}
        <h2 className="text-2xl sm:text-3xl font-bold text-[#333333] mb-6">
          {t('notFound.subtitle')}
        </h2>
        
        {/* Description */}
        <p className="text-[16px] text-[#666666] leading-relaxed mb-10 max-w-md mx-auto">
          {t('notFound.desc')}
        </p>
        
        {/* Action Button */}
        <button
          onClick={(e) => {
            e.preventDefault();
            onNavigate('home');
          }}
          className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-[#de3029] text-white rounded-[8px] font-bold text-[16px] hover:bg-[#d62828] transition-colors shadow-md hover:shadow-lg"
        >
          <ArrowLeft className="w-5 h-5" />
          {t('notFound.button')}
        </button>
      </div>
    </div>
    </>
  );
}
