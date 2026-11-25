import { useState, useEffect } from 'react';
import { 
  ArrowLeft, Save, Languages, FileText, Globe, Settings, Code, 
  ChevronDown, ChevronUp, Plus, Trash2, AlertTriangle, CheckCircle, Eye, Sparkles 
} from 'lucide-react';

interface SeoProps {
  onNavigate: (route: string) => void;
}

interface SeoData {
  title: string;
  description: string;
  keywords: string;
  canonical: string;
  robots: string;
  ogType: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  twitterCard: string;
  twitterUrl: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  hreflangs: { hreflang: string; href: string }[];
}

interface SectionItem {
  id: string;
  title: string;
  content: string;
}

export default function SeoDashboard({ onNavigate }: SeoProps) {
  const [locales, setLocales] = useState<string[]>(['tr', 'en', 'es']);
  const [selectedLocale, setSelectedLocale] = useState<string>('tr');
  const [pages, setPages] = useState<any[]>([]);
  const [selectedPage, setSelectedPage] = useState<any>(null);
  
  const [seo, setSeo] = useState<SeoData>({
    title: '', description: '', keywords: '', canonical: '', robots: 'index, follow',
    ogType: 'website', ogTitle: '', ogDescription: '', ogImage: '',
    twitterCard: 'summary_large_image', twitterUrl: '', twitterTitle: '', twitterDescription: '', twitterImage: '',
    hreflangs: []
  });
  
  const [seoArticleRaw, setSeoArticleRaw] = useState<string>('');
  const [seoSections, setSeoSections] = useState<SectionItem[]>([]);
  const [schemas, setSchemas] = useState<any[]>([]);
  const [schemasRaw, setSchemasRaw] = useState<string>('[]');
  
  const [loading, setLoading] = useState<boolean>(false);
  const [saveLoading, setSaveLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'meta' | 'social' | 'article' | 'schemas' | 'raw'>('meta');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);

  // Kaynak Kod (HTML) sekmesi
  const [rawHtml, setRawHtml] = useState<string>('');
  const [rawLoading, setRawLoading] = useState<boolean>(false);
  // Kaydetme sonrası hem form verisini hem kaynak kodu yeniden yüklemek için
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // Load active locales
  useEffect(() => {
    fetch('/api/seo/locales')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.locales) {
          setLocales(data.locales);
        }
      })
      .catch(err => console.error("Dil yüklenirken hata:", err));
  }, []);

  // Load pages for selected locale
  useEffect(() => {
    setLoading(true);
    fetch(`/api/seo/pages/${selectedLocale}`)
      .then(res => res.json())
      .then(data => {
        if (data.success && data.pages) {
          setPages(data.pages);
          if (data.pages.length > 0) {
            setSelectedPage(data.pages[0]);
          }
        }
        setLoading(false);
      })
      .catch(err => {
        console.error("Sayfalar yüklenirken hata:", err);
        setLoading(false);
      });
  }, [selectedLocale]);

  // Load specific page SEO data
  useEffect(() => {
    if (!selectedPage) return;
    setLoading(true);
    fetch(`/api/seo/data/${selectedLocale}/${selectedPage.type}/${selectedPage.id}`)
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setSeo(data.seo);
          setSeoArticleRaw(data.seoArticle || '');
          parseHtmlToSections(data.seoArticle || '');
          setSchemas(data.schemas || []);
          setSchemasRaw(JSON.stringify(data.schemas || [], null, 2));
        }
        setLoading(false);
      })
      .catch(err => {
        console.error("SEO verisi yüklenirken hata:", err);
        setLoading(false);
      });
  }, [selectedPage, selectedLocale, refreshTick]);

  // Kaynak Kod (HTML) sekmesi: sayfanın ham <head> HTML'ini yükle
  useEffect(() => {
    if (!selectedPage || activeTab !== 'raw') return;
    let iptal = false; // sayfa/dil değişirse eski yanıt yazılmasın
    setRawLoading(true);
    fetch(`/api/seo/raw/${selectedLocale}/${selectedPage.type}/${selectedPage.id}`)
      .then(res => res.json())
      .then(data => {
        if (iptal) return;
        if (data.success) {
          setRawHtml(data.html || '');
        } else {
          setMessage({ type: 'error', text: data.error || "Kaynak kod yüklenemedi." });
        }
        setRawLoading(false);
      })
      .catch(err => {
        if (!iptal) {
          console.error("Kaynak kod yüklenirken hata:", err);
          setRawLoading(false);
        }
      });
    return () => { iptal = true; };
  }, [activeTab, selectedPage, selectedLocale, refreshTick]);

  // Parse HTML seoArticle to structured accordion list
  const parseHtmlToSections = (html: string) => {
    if (!html) {
      // Eğer boşsa, kullanıcıya doğrudan hazır 4 adımlı SEO şablonu verelim!
      setSeoSections([
        { id: 'sec-1', title: '1. Sıkça Sorulan Soru veya Başlık', content: 'Buraya açıklamayı yazınız. Enter tuşuna basarak yeni paragraflar oluşturabilirsiniz.\n\nMadde listeleri için her satırın başına • koyabilirsiniz:\n• İlk madde\n• İkinci madde' },
        { id: 'sec-2', title: '2. Sıkça Sorulan Soru veya Başlık', content: 'İkinci bölüm açıklaması buraya yazılacak.' },
        { id: 'sec-3', title: '3. Sıkça Sorulan Soru veya Başlık', content: 'Üçüncü bölüm açıklaması buraya yazılacak.' },
        { id: 'sec-4', title: '4. Sıkça Sorulan Soru veya Başlık', content: 'Dördüncü bölüm açıklaması buraya yazılacak.' }
      ]);
      return;
    }

    try {
      // Sitedeki her türlü <h2 ...> veya <h3 ...> etiketine göre makaleyi bölelim
      const parts = html.split(/(<h[23][^>]*>.*?<\/h[23]>)/gi);
      const sections: SectionItem[] = [];
      let currentTitle = '';
      let currentContent = '';
      let index = 1;

      for (const part of parts) {
        const headingMatch = part.match(/<h[23][^>]*>(.*?)<\/h[23]>/i);
        if (headingMatch) {
          if (currentTitle) {
            // Bir önceki başlığı kaydet
            sections.push({
              id: `sec-${index++}`,
              title: currentTitle.replace(/<[^>]*>/g, '').trim(),
              content: cleanHtmlForTextarea(currentContent)
            });
          }
          currentTitle = headingMatch[1];
          currentContent = '';
        } else {
          currentContent += part;
        }
      }
      if (currentTitle) {
        sections.push({
          id: `sec-${index++}`,
          title: currentTitle.replace(/<[^>]*>/g, '').trim(),
          content: cleanHtmlForTextarea(currentContent)
        });
      }

      if (sections.length > 0) {
        setSeoSections(sections);
      } else {
        setSeoSections([
          {
            id: 'sec-1',
            title: 'Genel SEO Makalesi',
            content: cleanHtmlForTextarea(html)
          }
        ]);
      }
    } catch (e) {
      setSeoSections([
        {
          id: 'sec-1',
          title: 'Genel SEO Makalesi',
          content: html
        }
      ]);
    }
  };

  // HTML kodlarını düzgün metin alanına temizleme
  const cleanHtmlForTextarea = (rawHtml: string) => {
    let text = rawHtml.trim();
    // Wrap elemanları temizle (mb-4, accordion-item vb.)
    text = text.replace(/<div[^>]*>/gi, '').replace(/<\/div>/gi, '');
    
    // <p> etiketlerini yeni satırlara dönüştür
    text = text.replace(/<p[^>]*>/gi, '');
    text = text.replace(/<\/p>/gi, '\n\n');
    
    // <br/> etiketlerini yeni satıra dönüştür
    text = text.replace(/<br\s*\/?>/gi, '\n');
    
    // Listeleri madde imlerine dönüştür
    text = text.replace(/<ul[^>]*>/gi, '').replace(/<\/ul>/gi, '\n');
    text = text.replace(/<li[^>]*>/gi, '• ').replace(/<\/li>/gi, '\n');
    
    // Çoklu yeni satırları ikiliye indir
    text = text.replace(/\n{3,}/g, '\n\n');
    
    return text.trim();
  };

  // Convert structured accordion back to HTML for storage (Automatically wraps paragraphs and lists)
  const compileSectionsToHtml = () => {
    if (seoSections.length === 0) return '';
    
    if (seoSections.length === 1 && seoSections[0].title === 'Genel SEO Makalesi' && (seoSections[0].content.includes('<p>') || seoSections[0].content.includes('<h3>'))) {
      return seoSections[0].content;
    }

    let compiled = '<div class="accordion-seo mt-12 border-t border-slate-150 pt-8">';
    seoSections.forEach(sec => {
      // Split user writing by double newlines to form paragraphs
      const paragraphs = sec.content.split(/\n\s*\n+/);
      let contentHtml = '';

      paragraphs.forEach(pBlock => {
        const trimmed = pBlock.trim();
        if (!trimmed) return;

        // Check if paragraph is list items (starts with bullet points or dashes)
        if (trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*')) {
          const lines = trimmed.split('\n');
          let listItems = '';
          lines.forEach(line => {
            const cleanLine = line.replace(/^[•\-\*\s]+/, '').trim();
            if (cleanLine) {
              listItems += `<li>${cleanLine}</li>`;
            }
          });
          if (listItems) {
            contentHtml += `<ul class="list-disc pl-5 my-2">${listItems}</ul>`;
          }
        } else {
          // Normal paragraph, substitute single newlines inside it for <br/> tags
          const lineWithBreaks = trimmed.split('\n')
            .map(line => line.trim())
            .filter(Boolean)
            .join('<br />');
          
          if (lineWithBreaks) {
            contentHtml += `<p>${lineWithBreaks}</p>`;
          }
        }
      });

      compiled += `\n  <div class="accordion-item mb-4">\n    <h3>${sec.title}</h3>\n    ${contentHtml}\n  </div>`;
    });
    compiled += '\n</div>';
    return compiled;
  };

  const handleSeoChange = (key: keyof SeoData, value: any) => {
    setSeo(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Manage Hreflangs
  const addHreflang = () => {
    setSeo(prev => ({
      ...prev,
      hreflangs: [...(prev.hreflangs || []), { hreflang: '', href: '' }]
    }));
  };

  const removeHreflang = (index: number) => {
    setSeo(prev => ({
      ...prev,
      hreflangs: prev.hreflangs.filter((_, i) => i !== index)
    }));
  };

  const updateHreflang = (index: number, key: 'hreflang' | 'href', value: string) => {
    setSeo(prev => {
      const updated = [...prev.hreflangs];
      updated[index] = { ...updated[index], [key]: value };
      return { ...prev, hreflangs: updated };
    });
  };

  // Manage SEO Sections
  const addSeoSection = () => {
    const newId = `sec-${Date.now()}`;
    setSeoSections(prev => [
      ...prev,
      { id: newId, title: 'Yeni SSS Soru Başlığı', content: 'Cevap metni buraya yazılacak.' }
    ]);
    setActiveSectionId(newId);
  };

  const removeSeoSection = (id: string) => {
    setSeoSections(prev => prev.filter(sec => sec.id !== id));
    if (activeSectionId === id) {
      setActiveSectionId(null);
    }
  };

  const updateSeoSection = (id: string, key: 'title' | 'content', value: string) => {
    setSeoSections(prev => prev.map(sec => {
      if (sec.id === id) {
        return { ...sec, [key]: value };
      }
      return sec;
    }));
  };

  const handleSave = async () => {
    setSaveLoading(true);
    setMessage(null);

    // Validate Schema JSON
    let parsedSchemas: any[] = [];
    try {
      if (schemasRaw.trim()) {
        parsedSchemas = JSON.parse(schemasRaw);
        if (!Array.isArray(parsedSchemas)) {
          throw new Error("Şemalar liste (Array []) formatında olmalıdır.");
        }
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: `Google Şeması JSON hatası: ${err.message}` });
      setSaveLoading(false);
      return;
    }

    // Prepare compiled HTML article
    const compiledHtml = compileSectionsToHtml();

    const payload = {
      locale: selectedLocale,
      type: selectedPage.type,
      key: selectedPage.id,
      seo,
      seoArticle: compiledHtml,
      schemas: parsedSchemas
    };

    try {
      const res = await fetch('/api/seo/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ type: 'success', text: data.message });
        setRefreshTick(t => t + 1); // form + kaynak kod sekmesi tazelensin
        setTimeout(() => setMessage(null), 5000);
      } else {
        setMessage({ type: 'error', text: data.error || "Beklenmedik hata." });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: `Sunucuya kaydedilirken hata: ${err.message}` });
    } finally {
      setSaveLoading(false);
    }
  };

  // Kaynak Kod sekmesi: ham HTML'i OLDUĞU GİBİ kaydet
  const handleRawSave = async () => {
    if (!selectedPage) return;
    setSaveLoading(true);
    setMessage(null);

    try {
      const res = await fetch('/api/seo/save-raw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale: selectedLocale,
          type: selectedPage.type,
          key: selectedPage.id,
          html: rawHtml
        })
      });
      const data = await res.json();
      if (data.success) {
        setMessage({ type: 'success', text: data.message });
        setRefreshTick(t => t + 1); // form + kaynak kod yeniden yüklensin
        setTimeout(() => setMessage(null), 5000);
      } else {
        setMessage({ type: 'error', text: data.error || "Beklenmedik hata." });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: `Sunucuya kaydedilirken hata: ${err.message}` });
    } finally {
      setSaveLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 md:px-8">
      <div className="max-w-6xl mx-auto bg-white shadow-xl rounded-2xl border border-slate-100 overflow-hidden">
        
        {/* Header */}
        <div className="bg-slate-900 text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => onNavigate('home')}
              className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors"
              title="Geri Dön"
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="text-yellow-400" size={18} />
                <h1 className="text-xl font-bold tracking-tight">SEO &amp; Meta Etiket Yönetim Paneli</h1>
              </div>
              <p className="text-xs text-slate-400 mt-1">Dilediğiniz dildeki sayfa meta etiketlerini, JSON şemalarını ve SSS makalelerini veritabanı olmadan yönetin.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Locale Selector */}
            <div className="flex items-center gap-1.5 bg-slate-800 rounded-lg px-2.5 py-1.5 border border-slate-700">
              <Languages size={15} className="text-slate-400" />
              <select 
                value={selectedLocale}
                onChange={(e) => setSelectedLocale(e.target.value)}
                className="bg-transparent text-white text-xs font-semibold outline-none border-none cursor-pointer pr-4"
              >
                {locales.map(loc => (
                  <option key={loc} value={loc} className="bg-slate-800 text-white">
                    {loc.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            {/* Page Selector */}
            <div className="flex items-center gap-1.5 bg-slate-800 rounded-lg px-2.5 py-1.5 border border-slate-700 max-w-[200px]">
              <FileText size={15} className="text-slate-400" />
              <select 
                value={selectedPage?.id || ''}
                onChange={(e) => {
                  const pg = pages.find(p => p.id === e.target.value);
                  if (pg) setSelectedPage(pg);
                }}
                className="bg-transparent text-white text-xs outline-none border-none cursor-pointer truncate pr-4"
              >
                {pages.map(pg => (
                  <option key={pg.id} value={pg.id} className="bg-slate-800 text-white">
                    {pg.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Save Button — Kaynak Kod sekmesinde ham HTML'i kaydeder */}
            <button
              onClick={() => (activeTab === 'raw' ? handleRawSave() : handleSave())}
              disabled={saveLoading || loading}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-2 shadow-lg shadow-blue-900/10"
            >
              <Save size={14} />
              {saveLoading ? 'Kaydediliyor...' : 'Onayla ve Kaydet'}
            </button>
          </div>
        </div>

        {/* Global Notifications */}
        {message && (
          <div className={`p-4 flex items-start gap-3 border-b ${
            message.type === 'success' 
              ? 'bg-emerald-50 text-emerald-800 border-emerald-100' 
              : 'bg-red-50 text-red-800 border-red-100'
          }`}>
            {message.type === 'success' ? <CheckCircle size={18} className="text-emerald-600 mt-0.5 shrink-0" /> : <AlertTriangle size={18} className="text-red-600 mt-0.5 shrink-0" />}
            <span className="text-sm font-medium">{message.text}</span>
          </div>
        )}

        {loading ? (
          /* Loader */
          <div className="p-20 flex flex-col items-center justify-center gap-4">
            <div className="w-8 h-8 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin"></div>
            <p className="text-slate-500 text-xs font-semibold">Sayfa verileri senkronize ediliyor, lütfen bekleyin...</p>
          </div>
        ) : (
          /* Workspace Layout */
          <div className="grid grid-cols-1 lg:grid-cols-4 min-h-[600px]">
            
            {/* Side Navigation for Tabs */}
            <div className="bg-slate-50 border-r border-slate-100 p-4 flex flex-col gap-1 lg:col-span-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2 block">DÜZENLEME SEKMELERİ</span>
              
              <button
                onClick={() => setActiveTab('meta')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left text-xs font-bold transition-all ${
                  activeTab === 'meta' 
                    ? 'bg-blue-50 text-blue-700 shadow-sm' 
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Globe size={16} />
                Temel Meta Tagleri
              </button>

              <button
                onClick={() => setActiveTab('social')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left text-xs font-bold transition-all ${
                  activeTab === 'social' 
                    ? 'bg-blue-50 text-blue-700 shadow-sm' 
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Eye size={16} />
                Sosyal Medya &amp; Twitter
              </button>

              <button
                onClick={() => setActiveTab('article')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left text-xs font-bold transition-all ${
                  activeTab === 'article' 
                    ? 'bg-blue-50 text-blue-700 shadow-sm' 
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText size={16} />
                SEO Makalesi / SSS
              </button>

              <button
                onClick={() => setActiveTab('schemas')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left text-xs font-bold transition-all ${
                  activeTab === 'schemas' 
                    ? 'bg-blue-50 text-blue-700 shadow-sm' 
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Code size={16} />
                Google Zengin Şemalar
              </button>

              <button
                onClick={() => setActiveTab('raw')}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left text-xs font-bold transition-all ${
                  activeTab === 'raw'
                    ? 'bg-blue-50 text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText size={16} />
                Kaynak Kod (HTML)
              </button>

              <div className="mt-auto border-t border-slate-200/60 pt-4 px-3 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  <span>Aktif Dil: <b>{selectedLocale.toUpperCase()}</b></span>
                </div>
                <div className="text-[10px] text-slate-400 bg-slate-100 rounded p-2 border border-slate-200/50 leading-relaxed">
                  Güvenlik nedeniyle her kayıtta eski JSON dosyanız <b>.bak</b> uzantısı ile sunucuda yedeklenir.
                </div>
              </div>
            </div>

            {/* Editable Content Workspace */}
            <div className="p-6 md:p-8 lg:col-span-3">
              
              {/* Tab 1: Meta Tags */}
              {activeTab === 'meta' && (
                <div className="flex flex-col gap-6 animate-in fade-in duration-200">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Arama Motoru Meta Verileri</h2>
                    <p className="text-xs text-slate-500 mt-1">Google ve diğer yaygın arama motorlarında dizine alınırken kullanılacak birincil SEO nitelikleri.</p>
                  </div>

                  <hr className="border-slate-100" />

                  {/* Title */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>Tarayıcı Başlığı (Page Title)</span>
                      <span className="text-[10px] font-normal text-slate-400">{seo.title?.length || 0} / 60 karakter</span>
                    </label>
                    <input 
                      type="text" 
                      value={seo.title || ''}
                      onChange={(e) => handleSeoChange('title', e.target.value)}
                      placeholder="Sayfa başlığını yazınız..."
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                    />
                  </div>

                  {/* Description */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>Metal Açıklama (Description)</span>
                      <span className="text-[10px] font-normal text-slate-400">{seo.description?.length || 0} / 160 karakter</span>
                    </label>
                    <textarea 
                      rows={3} 
                      value={seo.description || ''}
                      onChange={(e) => handleSeoChange('description', e.target.value)}
                      placeholder="Sayfa hakkında kısa bir açıklama giriniz..."
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all resize-none"
                    />
                  </div>

                  {/* Keywords */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>Anahtar Kelimeler (Keywords)</span>
                      <span className="text-[10px] font-normal text-slate-400">Virgülle ayırarak giriniz</span>
                    </label>
                    <input 
                      type="text" 
                      value={seo.keywords || ''}
                      onChange={(e) => handleSeoChange('keywords', e.target.value)}
                      placeholder="pdf, pdf birlestir, pdf compress..."
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                    />
                  </div>

                  {/* Robots & Canonical */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-slate-700">Arama Motoru Robot İzinleri (Robots)</label>
                      <select 
                        value={seo.robots || 'index, follow'}
                        onChange={(e) => handleSeoChange('robots', e.target.value)}
                        className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all cursor-pointer"
                      >
                        <option value="index, follow">index, follow (Tavsiye Edilen)</option>
                        <option value="noindex, nofollow">noindex, nofollow (Dışarı Kapat)</option>
                        <option value="index, nofollow">index, nofollow</option>
                        <option value="noindex, follow">noindex, follow</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-slate-700">Özgün URL (Canonical)</label>
                      <input 
                        type="text" 
                        value={seo.canonical || ''}
                        onChange={(e) => handleSeoChange('canonical', e.target.value)}
                        placeholder="https://pdfore.com/..."
                        className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Hreflangs List */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between gap-4 mb-3">
                      <h3 className="text-xs font-bold text-slate-700">Hreflang (Dil Alternatif Linkleri)</h3>
                      <button
                        onClick={addHreflang}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-[11px] font-bold transition-all flex items-center gap-1.5"
                      >
                        <Plus size={13} />
                        Alternatif Dil Linki Ekle
                      </button>
                    </div>

                    {(!seo.hreflangs || seo.hreflangs.length === 0) ? (
                      <p className="text-slate-400 text-xs italic bg-slate-50 p-4 rounded-lg border border-dashed border-slate-200 text-center">Alternatif hreflang bulunmuyor. Eklenmediğinde sistem otomatik olarak varsayılan dizinleri referans alır.</p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {seo.hreflangs.map((hl, index) => (
                          <div key={index} className="flex items-center gap-2 animate-in slide-in-from-top-1">
                            <input 
                              type="text" 
                              value={hl.hreflang} 
                              onChange={(e) => updateHreflang(index, 'hreflang', e.target.value)}
                              placeholder="tr / en-us / es / x-default" 
                              className="w-1/4 min-w-[80px] text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white outline-none"
                            />
                            <input 
                              type="text" 
                              value={hl.href} 
                              onChange={(e) => updateHreflang(index, 'href', e.target.value)}
                              placeholder="https://pdfore.com/tr/..." 
                              className="w-3/4 text-xs px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white outline-none"
                            />
                            <button
                              onClick={() => removeHreflang(index)}
                              className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                              title="Sil"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 2: Social Media & Twitter Meta */}
              {activeTab === 'social' && (
                <div className="flex flex-col gap-6 animate-in fade-in duration-200">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Sosyal Medya &amp; Open Graph (OG) Görünümü</h2>
                    <p className="text-xs text-slate-500 mt-1">Facebook, Twitter, LinkedIn ve Slack üzerinde link paylaşırken çıkacak görsel ve başlık yönetimi.</p>
                  </div>

                  <hr className="border-slate-100" />

                  {/* OG Title */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700">Open Graph Başlığı (og:title)</label>
                    <input 
                      type="text" 
                      value={seo.ogTitle || ''}
                      onChange={(e) => handleSeoChange('ogTitle', e.target.value)}
                      placeholder="Sosyal medyada paylaşılacak başlık..."
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                    />
                  </div>

                  {/* OG Description */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700">Open Graph Açıklaması (og:description)</label>
                    <textarea 
                      rows={3} 
                      value={seo.ogDescription || ''}
                      onChange={(e) => handleSeoChange('ogDescription', e.target.value)}
                      placeholder="Sosyal medyada paylaşılacak açıklama metni..."
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all resize-none"
                    />
                  </div>

                  {/* OG Image */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700">Open Graph Görsel Linki (og:image)</label>
                    <input 
                      type="text" 
                      value={seo.ogImage || ''}
                      onChange={(e) => handleSeoChange('ogImage', e.target.value)}
                      placeholder="https://pdfore.com/img/share.png"
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                    />
                  </div>

                  <div className="my-2 border-t border-slate-100"></div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Twitter Kart Yapılandırması</h3>
                    <p className="text-xs text-slate-500 mt-0.5">X (Twitter) için özel olarak optimize edilmiş meta etiket setleri.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Twitter Card Type */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-slate-700">Twitter Kart Türü (twitter:card)</label>
                      <select 
                        value={seo.twitterCard || 'summary_large_image'}
                        onChange={(e) => handleSeoChange('twitterCard', e.target.value)}
                        className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all cursor-pointer"
                      >
                        <option value="summary_large_image">Büyük Görsel Kartı (summary_large_image)</option>
                        <option value="summary">Küçük Görsel Kartı (summary)</option>
                      </select>
                    </div>

                    {/* Twitter Title */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-slate-700">Twitter Başlığı (twitter:title)</label>
                      <input 
                        type="text" 
                        value={seo.twitterTitle || ''}
                        onChange={(e) => handleSeoChange('twitterTitle', e.target.value)}
                        placeholder="Twitter başlığı..."
                        className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Twitter Description */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700">Twitter Açıklaması (twitter:description)</label>
                    <textarea 
                      rows={2} 
                      value={seo.twitterDescription || ''}
                      onChange={(e) => handleSeoChange('twitterDescription', e.target.value)}
                      placeholder="Twitter paylaşım açıklaması..."
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all resize-none"
                    />
                  </div>

                  {/* Twitter Image */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700">Twitter Görseli (twitter:image)</label>
                    <input 
                      type="text" 
                      value={seo.twitterImage || ''}
                      onChange={(e) => handleSeoChange('twitterImage', e.target.value)}
                      placeholder="Twitter kartında gösterilecek görsel linki..."
                      className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-500 outline-none transition-all"
                    />
                  </div>

                </div>
              )}

              {/* Tab 3: SEO Article Accordion Editor */}
              {activeTab === 'article' && (
                <div className="flex flex-col gap-6 animate-in fade-in duration-200">
                  
                  {/* Bilgilendirme Afişi */}
                  <div className="bg-blue-50 border border-blue-200 text-blue-900 p-4 rounded-xl flex items-start gap-3">
                    <Sparkles className="text-blue-600 shrink-0 mt-0.5" size={18} />
                    <div>
                      <h4 className="text-xs font-bold flex items-center gap-1.5 text-blue-900">
                        <span>💡 HTML Etiketleri Otomatik Oluşturulur!</span>
                        <span className="bg-blue-600 text-[9px] text-white px-1.5 py-0.5 rounded font-black uppercase">Yeni Kolaylık</span>
                      </h4>
                      <p className="text-[11px] text-blue-700 mt-1 leading-relaxed">
                        Google amcanın sevdiği <b>&lt;p&gt;</b> ve <b>&lt;h3&gt;</b> gibi etiketleri elle yazmakla uğraşmayın. Sadece soruyu ve cevabı normal bir metin gibi yazın. Enter ile satır atladığınızda sistem paragrafları otomatik oluşturur. Madde işaretleri eklemek isterseniz her satırın başına <b>•</b> veya <b>-</b> koymanız yeterlidir.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <div>
                      <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Sayfa SSS &amp; Makale Adımları ({seoSections.length} Adım)</h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">Sitedeki akordeon listesinde görünecek her bir başlık bloğu.</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (window.confirm("Mevcut adımları silip varsayılan 4 adımlı SEO soru şablonunu yüklemek istiyor musunuz?")) {
                            setSeoSections([
                              { id: 'sec-1', title: '1. Soru: PDF Dosyalarımı Nasıl Birleştirebilirim?', content: 'PDF birleştirme işlemini gerçekleştirmek son derece kolaydır:\n• Dosyalarınızı yukarıdaki alana sürükleyip bırakın.\n• Sayfaların sırasını dilediğiniz gibi sürükleyerek düzenleyin.\n• "PDF Birleştir" butonuna basarak yüksek kaliteli tek bir PDF elde edin.' },
                              { id: 'sec-2', title: '2. Soru: PDFore online aracı tamamen ücretsiz midir?', content: 'Evet! Platformumuzdaki tüm PDF birleştirme, sıkıştırma ve dönüştürme araçları %100 ücretsizdir. Herhangi bir üyelik veya gizli ücretlendirme olmadan sınırsızca kullanabilirsiniz.' },
                              { id: 'sec-3', title: '3. Soru: Yüklediğim dosyalar sunucuda ne kadar süre saklanır?', content: 'Güvenliğiniz bizim için en üst önceliktir. Yüklediğiniz tüm PDF belgeleri ve üretilen çıktılar, işlem tamamlandıktan en geç 1 saat sonra sunucularımızdan tamamen silinir. Hiçbir veriniz kalıcı olarak yedeklenmez.' },
                              { id: 'sec-4', title: '4. Soru: Birleştirilen PDF belgesinin kalitesi düşer mi?', content: 'Hayır, PDFore özel 300 DPI sıkıştırma ve işleme kütüphanelerini kullanır. Belgelerinizin çözünürlüğü ve kalitesi tamamen korunur, metinler ve görseller pürüzsüz kalır.' }
                            ]);
                            setActiveSectionId('sec-1');
                          }
                        }}
                        className="px-3 py-2 bg-slate-200 hover:bg-slate-350 text-slate-800 font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5"
                        title="Dört temiz adım şablonu yükler"
                      >
                        <Settings size={13} />
                        Varsayılan 4 Adım Yükle
                      </button>

                      <button
                        onClick={addSeoSection}
                        className="px-3 py-2 bg-blue-600 text-white hover:bg-blue-700 font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Plus size={13} />
                        Yeni Adım / Soru Ekle
                      </button>
                    </div>
                  </div>

                  {/* Two Column Workspace: Left Editor, Right Live Preview */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    
                    {/* Left: Soru & Cevap Düzenleyici */}
                    <div className="lg:col-span-7 flex flex-col gap-3">
                      {seoSections.length === 0 ? (
                        <div className="p-16 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center gap-3 text-center">
                          <FileText size={32} className="text-slate-300" />
                          <div>
                            <p className="text-slate-600 text-sm font-semibold">Bu sayfa için henüz SEO makalesi tanımlanmamıştır.</p>
                            <p className="text-slate-400 text-xs mt-1">Yukarıdaki butonlardan birini kullanarak yeni bir akordeon Soru/Cevap serisi başlatabilirsiniz.</p>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3">
                          {seoSections.map((sec, index) => {
                            const isExpanded = activeSectionId === sec.id;
                            return (
                              <div 
                                key={sec.id} 
                                className={`border rounded-xl overflow-hidden transition-all duration-200 bg-white shadow-sm ${
                                  isExpanded ? 'border-blue-500 ring-2 ring-blue-50' : 'border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                {/* Title Bar */}
                                <div 
                                  onClick={() => setActiveSectionId(isExpanded ? null : sec.id)}
                                  className="px-4 py-3 flex items-center justify-between gap-4 cursor-pointer select-none bg-slate-50/40 rounded-t-xl hover:bg-slate-50 transition-colors"
                                >
                                  <div className="flex items-center gap-3">
                                    <span className="w-5 h-5 flex items-center justify-center bg-blue-50 rounded-full text-[10px] font-bold text-blue-600">{index + 1}</span>
                                    <span className="text-xs font-bold text-slate-700 truncate max-w-[280px] md:max-w-[380px]">
                                      {sec.title || <span className="text-amber-500 font-normal italic">Başlıksız Soru Adımı</span>}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                    <button
                                      onClick={() => removeSeoSection(sec.id)}
                                      className="p-1.5 text-slate-400 hover:text-red-500 rounded-md hover:bg-red-50 transition-colors"
                                      title="Sil"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                    <button
                                      onClick={() => setActiveSectionId(isExpanded ? null : sec.id)}
                                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
                                    >
                                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                    </button>
                                  </div>
                                </div>

                                {/* Content Body */}
                                {isExpanded && (
                                  <div className="p-4 flex flex-col gap-4 border-t border-slate-100 animate-in slide-in-from-top-1.5 duration-200">
                                    <div className="flex flex-col gap-1.5">
                                      <label className="text-[10px] font-black text-slate-500 uppercase flex items-center justify-between">
                                        <span>SORU / BAŞLIK (H3)</span>
                                        <span className="text-slate-400 font-normal text-[9px]">Sitede kalın kalın gösterilir</span>
                                      </label>
                                      <input 
                                        type="text" 
                                        value={sec.title}
                                        onChange={(e) => updateSeoSection(sec.id, 'title', e.target.value)}
                                        placeholder="Sıkça sorulan soru başlığını veya bölüm başlığını yazınız..."
                                        className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/10 transition-all font-semibold"
                                      />
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                      <label className="text-[10px] font-black text-slate-500 uppercase flex items-center justify-between">
                                        <span>CEVAP / MAKALE İÇERİĞİ (P)</span>
                                        <span className="text-slate-400 font-normal text-[9px]">Sadece düz yazı yazın, sistem otomatik düzenler</span>
                                      </label>
                                      <textarea 
                                        rows={5} 
                                        value={sec.content}
                                        onChange={(e) => updateSeoSection(sec.id, 'content', e.target.value)}
                                        placeholder="Cevap metninizi buraya normal şekilde yazın. Birden fazla paragraf eklemek için Enter tuşuna basıp bir satır boşluk bırakabilirsiniz.\n\n• Listenin birinci maddesi\n• Listenin ikinci maddesi"
                                        className="w-full text-xs px-3 py-2.5 rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 bg-slate-50/10 resize-y leading-relaxed font-sans"
                                      />
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Right: Gerçek Zamanlı Canlı Site Önizlemesi */}
                    <div className="lg:col-span-5 flex flex-col gap-4">
                      <div className="sticky top-6 flex flex-col gap-4">
                        <div className="bg-slate-900 rounded-xl p-4 text-white">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse"></span>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Canlı Site Önizlemesi (Akordeon)</span>
                          </div>
                          <p className="text-[11px] text-slate-400">Bu kısımdaki akordeonlar, ziyaretçilerinizin sitenizin altında göreceği tasarımı birebir simüle eder.</p>
                        </div>

                        {seoSections.length === 0 ? (
                          <div className="border border-dashed border-slate-200 bg-white rounded-xl p-8 text-center text-slate-400 text-xs italic">
                            Önizleme oluşturulabilmesi için bir Soru-Cevap adımı ekleyiniz.
                          </div>
                        ) : (
                          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 flex flex-col gap-3">
                            <div className="text-center mb-4 border-b border-slate-100 pb-3">
                              <h3 className="text-sm font-bold text-slate-800">Sıkça Sorulan Sorular</h3>
                              <div className="w-10 h-0.5 bg-blue-600 mx-auto mt-1 rounded-full"></div>
                            </div>

                            <div className="flex flex-col gap-2.5">
                              {seoSections.map((sec, idx) => {
                                const isFaqOpen = activeSectionId === sec.id;
                                return (
                                  <div key={`prev-${sec.id}`} className="border border-slate-150 rounded-lg overflow-hidden bg-white">
                                    <button 
                                      onClick={() => setActiveSectionId(isFaqOpen ? null : sec.id)}
                                      className="w-full text-left p-3.5 flex justify-between items-center bg-slate-50/30 hover:bg-slate-50 transition-colors"
                                    >
                                      <span className="text-xs font-extrabold text-slate-800 leading-snug">{sec.title || "Başlıksız Soru"}</span>
                                      <ChevronDown size={14} className={`text-slate-400 transition-transform duration-300 ${isFaqOpen ? 'rotate-180 text-blue-600' : ''}`} />
                                    </button>

                                    {isFaqOpen && (
                                      <div className="p-3.5 pt-1.5 border-t border-slate-100 text-[11px] text-slate-600 leading-relaxed bg-white prose max-w-none">
                                        {/* HTML etiket dönüşümünü anlık gösterelim */}
                                        {sec.content.split(/\n\s*\n+/).map((block, pIdx) => {
                                          const trimmed = block.trim();
                                          if (!trimmed) return null;
                                          if (trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*')) {
                                            const items = trimmed.split('\n');
                                            return (
                                              <ul key={pIdx} className="list-disc pl-5 my-1.5 space-y-0.5">
                                                {items.map((it, itIdx) => (
                                                  <li key={itIdx}>{it.replace(/^[•\-\*\s]+/, '').trim()}</li>
                                                ))}
                                              </ul>
                                            );
                                          }
                                          return (
                                            <p key={pIdx} className="mb-2">
                                              {trimmed.split('\n').map((line, lIdx) => (
                                                <span key={lIdx}>
                                                  {line}
                                                  {lIdx < trimmed.split('\n').length - 1 && <br />}
                                                </span>
                                              ))}
                                            </p>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Google Kod Çıktı Önizlemesi */}
                            <div className="mt-4 border-t border-slate-150 pt-3">
                              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Google'a Gönderilecek Ham HTML Kodu</span>
                              <div className="bg-slate-50 border border-slate-200 rounded p-3 font-mono text-[10px] text-slate-700 overflow-x-auto max-h-[160px] leading-relaxed select-all shadow-inner">
                                {compileSectionsToHtml()}
                              </div>
                            </div>

                          </div>
                        )}
                      </div>
                    </div>

                  </div>

                </div>
              )}

              {/* Tab 4: Google JSON-LD Schemas */}
              {activeTab === 'schemas' && (
                <div className="flex flex-col gap-6 animate-in fade-in duration-200">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Google Zengin Sonuç Şemaları (JSON-LD Schemas)</h2>
                    <p className="text-xs text-slate-500 mt-1">Google ve diğer modern arama motorlarının arama sonuçlarında yıldızlı, SSS'li veya özel gösterimli çıkması için Şema kod kümesini yönetin.</p>
                  </div>

                  <hr className="border-slate-100" />

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                      <span>JSON-LD Şema Kodu</span>
                      <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded flex items-center gap-1">
                        <Code size={10} />
                        Liste Formatında JSON [ ... ]
                      </span>
                    </label>

                    <textarea 
                      rows={14} 
                      value={schemasRaw}
                      onChange={(e) => setSchemasRaw(e.target.value)}
                      placeholder="[ { ... }, { ... } ] şeklinde Google şema JSON'larını buraya giriniz..."
                      className="w-full text-xs font-mono p-4 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 outline-none leading-relaxed transition-all shadow-inner"
                    />
                  </div>

                  <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl flex items-start gap-3">
                    <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold">Lütfen JSON Bütünlüğüne Dikkat Edin!</h4>
                      <p className="text-[11px] text-amber-700/90 mt-1 leading-relaxed">
                        Buraya gireceğiniz şemaların geçerli bir JSON listesi olması zorunludur. JSON syntax bütünlüğü onaylanmadan kayıt sistemine izin verilmez. Şemanızın geçerli olup olmadığını test etmek için <a href="https://validator.schema.org/" target="_blank" rel="noopener noreferrer" className="underline font-bold text-amber-900">Schema Validator</a> aracını kullanabilirsiniz.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 5: Kaynak Kod — sayfanın ham <head> HTML'i */}
              {activeTab === 'raw' && (
                <div className="flex flex-col gap-6 animate-in fade-in duration-200">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Sayfa Kaynağı — &lt;head&gt; HTML</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Bu sayfanın tüm meta tag'leri, hreflang'leri, JSON-LD şemaları ve SEO makalesi.
                      İstediğin tag'i <b>ekleyebilir</b> veya <b>silebilirsin</b>. "Onayla ve Kaydet" dediğinde
                      seçili dil dosyasına <b>olduğu gibi</b> yazılır.
                    </p>
                  </div>

                  <hr className="border-slate-100" />

                  {rawLoading ? (
                    <div className="p-10 flex flex-col items-center justify-center gap-3 bg-slate-50 rounded-xl border border-slate-100">
                      <div className="w-6 h-6 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin"></div>
                      <p className="text-slate-500 text-xs font-semibold">Kaynak kod yükleniyor...</p>
                    </div>
                  ) : (
                    <textarea
                      value={rawHtml}
                      onChange={(e) => setRawHtml(e.target.value)}
                      rows={24}
                      spellCheck={false}
                      placeholder="Sayfa kaynağı burada görünecek..."
                      className="w-full text-xs font-mono p-4 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 leading-relaxed shadow-inner resize-y"
                    />
                  )}

                  <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl flex items-start gap-3">
                    <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold">Olduğu Gibi Kayıt</h4>
                      <p className="text-[11px] text-amber-700/90 mt-1 leading-relaxed">
                        Kaydettiğinde bu HTML'deki her şey dil dosyasına aynen yazılır: silmediğin tag kalır,
                        sildiğin tag <b>gerçekten silinir</b>, eklediğin tag eklenir. Geçersiz JSON-LD şeması
                        yazarsan kayıt durdurulur ve dosyaya <b>dokunulmaz</b>. Her kayıtta eski dosya
                        <b> .bak</b> ile yedeklenir. Sabit alanlar (author, theme-color, og:site_name,
                        og:locale, og:url) dil dosyasında olmadıkları için bu kaynakta görünmez.
                      </p>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        )}

      </div>
    </div>
  );
}
