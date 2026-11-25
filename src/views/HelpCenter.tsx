import React, { useState, useRef } from 'react';
import { ChevronDown, ChevronUp, MessageCircle, Mail, FileQuestion, ArrowLeft, AlertCircle, Send, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SEO } from '../components/SEO';

export default function HelpCenter() {
  const { t, i18n } = useTranslation();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  // NOT: İlk render HER ZAMAN statik pre-render ile aynı ('main') olmalı.
  // Hash'e göre view seçimi aşağıdaki mount effect'inde yapılır; initial value'da
  // window.location.hash okunursa /help#contact tam sayfa yüklemesinde
  // hydration mismatch (React #418) oluşur.
  const [activeView, setActiveView] = useState<'main' | 'troubleshooting' | 'contact'>('main');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Hash'i koruyarak yalnızca gerçekten değiştiğinde view güncellenir.
  // SPA navigasyonları hash'i temizlediğinde contact formu kapanmaz (flash önlenir).
  React.useEffect(() => {
    const applyHash = () => {
      setActiveView(window.location.hash === '#contact' ? 'contact' : 'main');
    };
    // Mount anında mevcut hash'i uygula (ör. /help#contact ile gelindiyse)
    applyHash();
    window.addEventListener('hashchange', applyHash);
    // popstate'te de hash'e bakılır ama hash yoksa view sıfırlanmaz — sadece hash varsa uygulanır
    const onPop = () => { if (window.location.hash) applyHash(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('hashchange', applyHash);
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  const formRef = useRef<HTMLFormElement>(null);

  const faqs = t('helpCenter.faqItems', { returnObjects: true }) as Array<{ question: string; answer: string }>;
  const troubleshooting = t('helpCenter.troubleshootingItems', { returnObjects: true }) as Array<{ title: string; desc: string }>;

  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Backend yok (/api/* kapalı): form sahte "gönderildi" göstermek yerine
    // kullanıcının kendi mail uygulamasını doldurup açar — gerçekten çalışır.
    const form = formRef.current;
    if (!form) return;
    setIsSubmitting(true);
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    const subject = String(data.get('subject') || '').trim();
    const message = String(data.get('message') || '').trim();
    const body = `${message}\n\n---\nFrom: ${name} <${email}>`;
    const mailto = `mailto:support@pdfore.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    // Tarayıcı mail uygulamasını açar; kullanıcı kendi tarafından gönderir.
    window.location.href = mailto;
    window.setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
    }, 400);
  };

  if (activeView === 'contact') {
    return (
      <div className="min-h-screen pt-20 pb-24" style={{ background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)' }}>
        <SEO 
          title={`${t('helpCenter.contact', 'İletişim')} - pdfore.com`}
          description={t('helpCenter.contactDesc', 'Geri bildirimleriniz bizim için değerli.')}
          keywords="contact, iletisim, pdfore"
        />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <button 
            onClick={() => { setActiveView('main'); setIsSubmitted(false); }}
            className="group flex items-center text-slate-600 hover:text-blue-600 transition-colors mb-8 text-sm font-medium"
          >
            <ArrowLeft size={18} className="mr-2 transform group-hover:-translate-x-1 transition-transform" />
            {t('helpCenter.backToHelp', 'Back to Help Center')}
          </button>

          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-orange-100 rounded-full mb-6 relative">
              <Mail size={40} className="text-orange-600 relative z-10" />
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 mb-4">{t('helpCenter.contactForm.title', 'Bize Mesaj Gönderin')}</h1>
            <p className="text-lg text-slate-600">{t('helpCenter.contactForm.desc', 'Aşağıdaki formu doldurun, en kısa sürede size geri dönüş yapacağız.')}</p>
          </div>

          <div className="max-w-2xl mx-auto bg-white p-8 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 relative overflow-hidden">
            {isSubmitted ? (
              <div className="text-center py-12 animate-in fade-in zoom-in duration-500">
                <div className="w-24 h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6">
                  <CheckCircle2 size={48} />
                </div>
                <h3 className="text-3xl font-bold text-slate-900 mb-4">{t('helpCenter.contactForm.success', 'Your email app is ready')}</h3>
                <p className="text-lg text-slate-600 mb-8 max-w-md mx-auto">{t('helpCenter.contactForm.successDesc', 'We opened your email app with the message pre-filled — just press Send. If nothing opened, email us directly at support@pdfore.com.')}</p>
                <button 
                  onClick={() => setIsSubmitted(false)}
                  className="h-12 px-8 rounded-xl bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors"
                >
                  {t('helpCenter.contactForm.sendNew', 'Send New Message')}
                </button>
              </div>
            ) : (
              <form ref={formRef} onSubmit={handleContactSubmit} className="space-y-6">
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label htmlFor="name" className="text-sm font-semibold text-slate-700">{t('helpCenter.contactForm.name', 'Ad Soyad')}</label>
                    <input 
                      type="text" 
                      id="name" 
                      required
                      autoComplete="name"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" 
                      placeholder={t('helpCenter.contactForm.namePlaceholder', 'John Doe')}
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor="email" className="text-sm font-semibold text-slate-700">{t('helpCenter.contactForm.email', 'E-posta Adresi')}</label>
                    <input 
                      type="email" 
                      id="email" 
                      required
                      autoComplete="email"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" 
                      placeholder={t('helpCenter.contactForm.emailPlaceholder', 'john@example.com')}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="subject" className="text-sm font-semibold text-slate-700">{t('helpCenter.contactForm.subject', 'Konu')}</label>
                  <input 
                    type="text" 
                    id="subject" 
                    required
                    autoComplete="off"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none" 
                    placeholder={t('helpCenter.contactForm.subjectPlaceholder', 'Feedback, Issue, etc...')}
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor="message" className="text-sm font-semibold text-slate-700">{t('helpCenter.contactForm.message', 'Mesajınız')}</label>
                  <textarea 
                    id="message" 
                    rows={5} 
                    required
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none resize-none" 
                    placeholder={t('helpCenter.contactForm.messagePlaceholder', 'Please write your message here...')}
                  ></textarea>
                </div>
                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="w-full h-14 rounded-xl bg-orange-600 text-white font-semibold text-lg flex items-center justify-center gap-2 hover:bg-orange-700 transition-colors shadow-lg shadow-orange-500/25 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      {t('helpCenter.contactForm.sending', 'Gönderiliyor...')}
                    </>
                  ) : (
                    <>
                      <Send size={20} />
                      {t('helpCenter.contactForm.send', 'Mesajı Gönder')}
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeView === 'troubleshooting') {
    return (
      <div className="min-h-screen pt-20 pb-24" style={{ background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)' }}>
        <SEO 
          title={`${t('helpCenter.troubleshooting', 'Sorun Giderme')} - pdfore.com`}
          description={t('helpCenter.troubleshootingDesc', 'Dönüştürme ve dosya boyutu sorunlarını giderme.')}
          keywords="troubleshooting, error, issue, pdfore"
        />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <button 
            onClick={() => setActiveView('main')}
            className="group flex items-center text-slate-600 hover:text-blue-600 transition-colors mb-8 text-sm font-medium"
          >
            <ArrowLeft size={18} className="mr-2 transform group-hover:-translate-x-1 transition-transform" />
            {t('helpCenter.backToHelp', 'Back to Help Center')}
          </button>

          <div className="text-center max-w-3xl mx-auto mb-12">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-purple-100 rounded-full mb-6 relative">
              <div className="absolute inset-0 bg-purple-200 rounded-full animate-ping opacity-20"></div>
              <AlertCircle size={40} className="text-purple-600 relative z-10" />
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-slate-900 mb-4">{t('helpCenter.troubleshooting', 'Sorun Giderme')}</h1>
            <p className="text-lg text-slate-600">{t('helpCenter.commonIssues', 'Common issues and how to resolve them')}</p>
          </div>

          <div className="space-y-6">
            {troubleshooting.map((item, index) => (
              <div key={index} className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <h3 className="text-xl font-bold text-slate-900 mb-3">{item.title}</h3>
                <p className="text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center bg-gradient-to-br from-white to-slate-50">
            <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <Mail size={32} />
            </div>
            <h3 className="text-2xl font-bold text-slate-900 mb-3">{t('helpCenter.stillNeedHelp', 'Still Need Help?')}</h3>
            <p className="text-slate-600 mb-8 max-w-2xl mx-auto">{t('helpCenter.contactTeam', 'Our technical team is happy to help you. Send us the details to get support.')}</p>
            <button onClick={() => setActiveView('contact')} className="inline-flex items-center justify-center h-12 px-8 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/25">
              {t('helpCenter.contactUs', 'Contact Us')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-20 pb-24" style={{ background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)' }}>
      <SEO 
        title={t('pages.help.title')}
        description={t('pages.help.description')}
        keywords={t('pages.help.keywords')}
        canonical={i18n.language === 'tr' ? `${window.location.origin}/tr/yardim` : `${window.location.origin}/help`}
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-blue-100 rounded-full mb-6">
            <FileQuestion size={40} className="text-blue-600" />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-slate-900 mb-4">{t('helpCenter.title', 'Yardım Merkezi')}</h1>
          <p className="text-lg text-slate-600">{t('helpCenter.subtitle', 'PDF araçlarımız hakkında sıkça sorulan sorular')}</p>
        </div>

        {/* SSS - İlovePDF tarzı */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-8 py-6 relative overflow-hidden">
            {/* Abstract Background */}
            <div className="absolute inset-0 opacity-20">
              <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/30 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-indigo-500/30 rounded-full blur-3xl transform -translate-x-1/2 translate-y-1/2"></div>
            </div>
            <div className="relative">
              <h2 className="text-2xl font-bold text-white">{t('helpCenter.faqTitle', 'Sıkça Sorulan Sorular')}</h2>
              <p className="text-slate-300 mt-1">{t('helpCenter.faqSubtitle', 'PDF işlemleriniz hakkında bilmeniz gereken her şey')}</p>
            </div>
          </div>
          
          <div className="divide-y divide-slate-100">
            {faqs.map((faq, index) => (
              <div key={index}>
                <button
                  onClick={() => toggleFaq(index)}
                  className="w-full flex justify-between items-center px-8 py-5 text-left hover:bg-slate-50 transition-colors bg-slate-50/50"
                >
                  <span className="font-semibold text-slate-800 text-lg">{faq.question}</span>
                  {openFaq === index ? (
                    <ChevronUp size={24} className="text-blue-600 flex-shrink-0" />
                  ) : (
                    <ChevronDown size={24} className="text-slate-400 flex-shrink-0" />
                  )}
                </button>
                {openFaq === index && (
                  <div className="px-8 pb-6">
                    <p className="text-slate-600 leading-relaxed text-base">{faq.answer}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Categories */}
        <div className="grid md:grid-cols-2 gap-6 mt-12">
          <button 
            onClick={() => setActiveView('troubleshooting')}
            className="w-full text-left bg-white p-8 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-purple-300 transition-all cursor-pointer group block"
          >
            <div className="w-14 h-14 bg-purple-100 text-purple-600 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-purple-600 group-hover:text-white transition-colors shadow-sm">
              <MessageCircle size={28} />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-3">{t('helpCenter.troubleshooting', 'Sorun Giderme')}</h3>
            <p className="text-base text-slate-500 leading-relaxed">{t('helpCenter.troubleshootingDesc', 'Dönüştürme, birleştirme veya dosya boyutu gibi konularda yaşadığınız sorunları hızlıca çözmek için destek talebi oluşturun.')}</p>
          </button>

          <button onClick={() => setActiveView('contact')} className="w-full text-left bg-white p-8 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md hover:border-orange-300 transition-all cursor-pointer group block">
            <div className="w-14 h-14 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center mb-6 group-hover:bg-orange-600 group-hover:text-white transition-colors shadow-sm">
              <Mail size={28} />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-3">{t('helpCenter.contact', 'İletişim')}</h3>
            <p className="text-base text-slate-500 leading-relaxed">{t('helpCenter.contactDesc', 'Geri bildirimleriniz bizim için değerli. Her türlü soru, görüş ve önerileriniz için bize e-posta gönderebilirsiniz.')}</p>
          </button>
        </div>
      </div>
    </div>
  );
}