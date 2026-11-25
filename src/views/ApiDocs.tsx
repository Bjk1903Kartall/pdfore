import { useTranslation } from 'react-i18next';
import { SEO } from '../components/SEO';
import { Mail } from 'lucide-react';

export default function ApiDocs() {
  const { t } = useTranslation();
  return (
    <div className="bg-white min-h-screen pt-20 pb-24 border-t border-slate-200">
      <SEO 
        title={t('apiDocs.title')}
        description={t('apiDocs.description')}
        keywords={t('apiDocs.keywords')}
        canonical={`${window.location.origin}/api`}
      />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900 mb-4">{t('apiDocs.title')}</h1>
        <p className="text-xl text-slate-500 mb-8">{t('apiDocs.description')}</p>

        {/* Dürüst durum bilgisi: API herkese açık değil — private beta */}
        <div className="mb-10 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <span className="inline-block bg-amber-500 text-slate-900 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide mb-3">
            {t('apiDocs.statusBadge')}
          </span>
          <h2 className="text-lg font-bold text-slate-900 mb-2">{t('apiDocs.statusTitle')}</h2>
          <p className="text-slate-700 leading-relaxed mb-4">{t('apiDocs.statusDesc')}</p>
          <a
            href="mailto:api@pdfore.com?subject=API%20access%20request"
            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-700 text-white font-semibold px-5 py-2.5 rounded-xl transition-colors"
          >
            <Mail size={16} />
            {t('apiDocs.statusCta')}
          </a>
        </div>
        
        <div className="bg-slate-900 rounded-2xl p-8 mb-8 text-slate-300">
          <h3 className="text-xl font-bold text-white mb-4">{t('apiDocs.quickStart')}</h3>
          <p className="mb-4">{t('apiDocs.quickStartDesc')}</p>
          <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto border border border-slate-800">
            <code className="text-green-400 text-sm">
{`curl -X POST https://api.pdfore.com/v1/pdf/merge \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -F "file1=@document1.pdf" \\
  -F "file2=@document2.pdf"`}
            </code>
          </pre>
        </div>

        <div className="space-y-12">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-4 tracking-tight">{t('apiDocs.availableEndpoints')}</h2>
            <div className="border border-slate-200 rounded-2xl overflow-hidden text-sm">
              <div className="grid grid-cols-12 bg-slate-50 border-b border-slate-200 font-bold text-slate-700">
                <div className="col-span-3 p-4">{t('apiDocs.endpoint')}</div>
                <div className="col-span-2 p-4">{t('apiDocs.method')}</div>
                <div className="col-span-7 p-4">{t('apiDocs.tableDescription')}</div>
              </div>
              <div className="grid grid-cols-12 border-b border-slate-200">
                <div className="col-span-3 p-4 font-mono text-blue-600">/v1/pdf/merge</div>
                <div className="col-span-2 p-4"><span className="bg-blue-100 text-blue-800 px-2 py-1 rounded font-bold text-xs">POST</span></div>
                <div className="col-span-7 p-4 text-slate-600">{t('apiDocs.mergeEndpointDesc')}</div>
              </div>
              <div className="grid grid-cols-12 border-b border-slate-200 bg-slate-50">
                <div className="col-span-3 p-4 font-mono text-blue-600">/v1/pdf/split</div>
                <div className="col-span-2 p-4"><span className="bg-blue-100 text-blue-800 px-2 py-1 rounded font-bold text-xs">POST</span></div>
                <div className="col-span-7 p-4 text-slate-600">{t('apiDocs.splitEndpointDesc')}</div>
              </div>
              <div className="grid grid-cols-12 border-b border-slate-200">
                <div className="col-span-3 p-4 font-mono text-blue-600">/v1/pdf/compress</div>
                <div className="col-span-2 p-4"><span className="bg-blue-100 text-blue-800 px-2 py-1 rounded font-bold text-xs">POST</span></div>
                <div className="col-span-7 p-4 text-slate-600">{t('apiDocs.compressEndpointDesc')}</div>
              </div>
              <div className="grid grid-cols-12">
                <div className="col-span-3 p-4 font-mono text-blue-600">/v1/pdf/to-word</div>
                <div className="col-span-2 p-4"><span className="bg-blue-100 text-blue-800 px-2 py-1 rounded font-bold text-xs">POST</span></div>
                <div className="col-span-7 p-4 text-slate-600">{t('apiDocs.toWordEndpointDesc')}</div>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-4 tracking-tight">{t('apiDocs.authentication')}</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              {t('apiDocs.authenticationDesc')}
            </p>
          </div>
          
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-4 tracking-tight">{t('apiDocs.rateLimits')}</h2>
            <p className="text-slate-600 leading-relaxed mb-4">
              {t('apiDocs.rateLimitsDesc')}
            </p>
          </div>
        </div>

      </div>
    </div>
  );
}
