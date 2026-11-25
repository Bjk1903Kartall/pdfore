import React from 'react';
import { useTranslation } from 'react-i18next';
import { tools } from '../data/tools';
import { iconMap, gradientMap } from '../components/EliteIcons';

export default function Aslan() {
  const { t, i18n } = useTranslation();

  return (
    <div className="min-h-screen bg-[#f8f9fa] py-16 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-[1400px] mx-auto">
        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-black text-slate-900 mb-4 tracking-tighter">Elite Workspace</h1>
          <p className="text-lg text-slate-500 font-medium max-w-2xl mx-auto">Premium gölgeler, özel degrade renkler ve kusursuz özel ikonlar.</p>
        </div>

        {/* Elite Grid Tasarımı */}
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-6">
          {tools.map((tool) => {
            const EliteIconSvg = iconMap[tool.id];
            const gradient = gradientMap[tool.id] || 'from-blue-500 to-blue-600';

            return (
              <a
                key={tool.id}
                href={i18n.language === 'en' ? `/${t('tools.' + tool.id + '.slug', { defaultValue: tool.id })}` : `/${i18n.language}/${t('tools.' + tool.id + '.slug', { defaultValue: tool.id })}`}
                onClick={(e) => e.preventDefault()}
                className="group flex flex-col items-start text-left bg-white rounded-[1.25rem] p-5 md:p-6 transition-all duration-300 shadow-[0_2px_10px_rgba(0,0,0,0.02)] border border-slate-100 hover:shadow-xl hover:shadow-blue-500/5 hover:-translate-y-1 hover:border-blue-200/60 relative overflow-hidden h-full"
              >
                {/* Özel Renkli Kutu + SVG İkon */}
                <div className={`w-[56px] h-[56px] rounded-2xl bg-gradient-to-br ${gradient} p-2.5 mb-5 shadow-lg shadow-current/20 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3`}>
                  {EliteIconSvg ? <EliteIconSvg /> : <div className="w-full h-full bg-white/20 rounded-lg"></div>}
                </div>
                
                {/* Başlık - Senin yazıların */}
                <h3 className="text-[16px] md:text-[18px] font-bold text-slate-800 mb-2 group-hover:text-blue-600 transition-colors tracking-tight leading-tight">
                  {t('tools.' + tool.id + '.title', tool.title)}
                </h3>
                
                {/* Açıklama - Senin açıklamaların */}
                <p className="hidden sm:block text-[13.5px] md:text-[14px] text-slate-500 font-medium leading-relaxed line-clamp-3">
                  {t('tools.' + tool.id + '.description', tool.description)}
                </p>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
