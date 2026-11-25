import { motion } from 'motion/react';
import { categories, tools } from '../data/tools';
import { useTranslation } from 'react-i18next';
import { SEO } from '../components/SEO';

export default function AllTools({ onToolSelect }: { onToolSelect: (id: string) => void }) {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-slate-50">
      <SEO 
        title={t('allTools.seo.title')}
        description={t('allTools.seo.description')}
        keywords={t('allTools.seo.keywords')}
        canonical={`${window.location.origin}/tools`}
      />
      {/* Header */}
      <section className="bg-gradient-to-r from-slate-900 to-slate-800 py-16 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <motion.h1 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-4xl md:text-5xl font-bold text-white mb-4"
          >
            {t('allTools.title', 'Tüm PDF Araçları')}
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-slate-300 text-lg max-w-2xl mx-auto"
          >
            {t('allTools.subtitle', 'PDF dosyalarınızı işlemek için ihtiyacınız olan tüm araçlar tek bir yerde. %100 Ücretsiz ve kullanımı kolay!')}
          </motion.p>
        </div>
      </section>

      {/* All Tools by Category */}
      <section className="max-w-6xl mx-auto px-4 py-12 space-y-12">
        {categories.map((category, catIdx) => {
          const categoryTools = tools.filter(tool => tool.categoryId === category.id);
          const firstTool = categoryTools[0];
          const Icon = firstTool?.icon;

          return (
            <motion.div
              key={category.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: catIdx * 0.1 }}
              className="space-y-6"
            >
              {/* Category Title */}
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                  {Icon && <Icon size={24} className="text-blue-600" />}
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">{t(`categories.${category.id}.title`, category.title)}</h2>
                  <p className="text-slate-500 text-sm">{t(`categories.${category.id}.description`, category.description)}</p>
                </div>
              </div>

              {/* Tools Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {categoryTools.map((tool, idx) => {
                  const ToolIcon = tool.icon;
                  return (
                    <motion.button
                      initial={{ opacity: 0, scale: 0.95 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      viewport={{ once: true }}
                      transition={{ delay: idx * 0.03 }}
                      key={tool.id}
                      onClick={() => onToolSelect(tool.id)}
                      className="bg-white rounded-2xl p-6 border border-slate-200 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-500/10 transition-all text-left group"
                    >
                      <div className={`w-14 h-14 ${tool.bg} rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                        <ToolIcon size={28} className={tool.color} />
                      </div>
                      <h3 className="font-bold text-slate-800 mb-1 group-hover:text-blue-600 transition-colors">
                        {t(`tools.${tool.id}.title`, tool.title)}
                      </h3>
                      <p className="text-slate-500 text-sm line-clamp-2">
                        {t(`tools.${tool.id}.description`, tool.description)}
                      </p>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          );
        })}
      </section>
    </div>
  );
}