import { useTranslation } from 'react-i18next';
import { SEO } from '../components/SEO';
import { renderSectionContent } from '../components/SectionContent';

export default function Terms() {
  const { t } = useTranslation();
  const sections = t('pages.terms.sections', { returnObjects: true }) as Array<{title: string, content: string}>;

  return (
    <div className="bg-white min-h-screen pt-20 pb-24">
      <SEO 
        title={t('pages.terms.title')}
        description={t('pages.terms.description')}
        keywords={t('pages.terms.keywords')}
        canonical={`${window.location.origin}/terms`}
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900 mb-4">{t('pages.terms.title')}</h1>
        <p className="text-slate-500 mb-12">{t('pages.terms.lastUpdated')}</p>
        
        <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:tracking-tight prose-a:text-blue-600 hover:prose-a:text-blue-500">
          <p className="text-lg text-slate-600 leading-relaxed mb-8">
            {t('pages.terms.intro')}
          </p>
          
          {Array.isArray(sections) && sections.map((section, index) => (
            <div key={index} className="mb-8">
              <h2 className="text-xl md:text-2xl font-bold text-slate-900 mb-4">{section.title}</h2>
              {renderSectionContent(section.content)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
