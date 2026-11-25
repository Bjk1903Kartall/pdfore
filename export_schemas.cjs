const fs = require('fs');
const cheerio = require('cheerio');

const en = require('./src/locales/en/translation.json');
const tr = require('./src/locales/tr/translation.json');

function generateSchemas(t, locale, slug, toolData, title, description, canonical, ogImage, seoArticle) {
    const schemas = [];
    const homeName = locale === 'tr' ? "Ana Sayfa" : (locale === 'es' ? "Inicio" : "Home");
    const homeUrl = locale === 'en' ? "https://pdfore.com/" : `https://pdfore.com/${locale}/`;

    const breadcrumbItems = [
      { "@type": "ListItem", "position": 1, "name": homeName, "item": homeUrl }
    ];
    if (slug) {
      breadcrumbItems.push({
        "@type": "ListItem",
        "position": 2,
        "name": title.split(' - ')[0],
        "item": canonical
      });
    }
    schemas.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      "itemListElement": breadcrumbItems
    });

    if (!slug || slug === '/' || slug === 'tr' || slug === 'tr/') {
      schemas.push({
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": "PDFore",
        "url": "https://pdfore.com/",
        "potentialAction": {
          "@type": "SearchAction",
          "target": "https://pdfore.com/?search={search_term_string}",
          "query-input": "required name=search_term_string"
        }
      });

      schemas.push({
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": "PDFore",
        "url": "https://pdfore.com",
        "logo": "https://pdfore.com/img/pdfore/logo.png",
        "sameAs": [
          "https://twitter.com/pdfore",
          "https://github.com/pdfore"
        ]
      });
    }

    let howToSteps = [];
    let faqItems = [];

    if (seoArticle) {
        const $ = cheerio.load(seoArticle);
        
        // 1. Intro as the first FAQ (Question = Real H2 Heading, Answer = Intro text paragraph)
        const introHeading = $('h2').first().text().trim();
        const introPara = $('h2').first().nextUntil('h3', 'p').text().trim();
        if (introHeading && introPara) {
            faqItems.push({
                "@type": "Question",
                "name": introHeading,
                "acceptedAnswer": {
                    "@type": "Answer",
                    "text": introPara
                }
            });
        }

        // 2. All <li> elements under the first two <h3> tags should become HowTo steps
        const h3List = $('h3');
        const howToH3 = h3List.eq(0);
        const whyChooseH3 = h3List.eq(1);
        
        let position = 1;
        const processListItems = (h3Element) => {
            if (h3Element && h3Element.length > 0) {
                const ul = h3Element.nextAll('ul').first();
                if (ul.length > 0) {
                    ul.find('li').each((i, li) => {
                        const liClone = $(li).clone();
                        const strong = liClone.find('strong').first();
                        let stepName = '';
                        let stepText = '';

                        if (strong.length > 0) {
                             stepName = strong.text().trim();
                             strong.remove(); // Removes it from the cloned li
                             stepText = liClone.text().trim();
                        } else {
                             stepText = liClone.text().trim();
                        }

                        if (stepText || stepName) {
                            const stepObject = {
                                "@type": "HowToStep",
                                "position": position++
                            };
                            if (stepName) {
                                // Remove leading numbers and trailing colons/dots for ultra-clean schema name
                                stepObject.name = stepName
                                    .replace(/^[\d]+\.\s*/, '') // Removes "1. ", "2. ", etc.
                                    .replace(/[:.]+$/, '')      // Removes trailing ":" or "."
                                    .trim();
                                stepObject.text = stepText;
                            } else {
                                stepObject.text = stepText;
                            }
                            howToSteps.push(stepObject);
                        }
                    });
                }
            }
        };

        processListItems(howToH3);
        processListItems(whyChooseH3);

        // 3. FAQs section parsing (index 2 of H3 tags is the FAQ heading in any language)
        const faqsH3 = h3List.eq(2);

        if (faqsH3.length > 0) {
            let nextEl = faqsH3.next();
            while (nextEl.length > 0 && !nextEl[0].tagName.match(/^h[1-6]$/i)) {
                if (nextEl[0].tagName === 'p') {
                    const pClone = nextEl.clone();
                    const strong = pClone.find('strong').first();
                    if (strong.length > 0) {
                        const qText = strong.text().trim();
                        strong.remove(); // Remove question from clone
                        pClone.find('br').first().remove(); // Remove first <br/> from clone
                        const aText = pClone.text().trim();
                        
                        if (qText && aText) {
                            faqItems.push({
                                "@type": "Question",
                                "name": qText,
                                "acceptedAnswer": {
                                    "@type": "Answer",
                                    "text": aText
                                }
                            });
                        }
                    }
                }
                nextEl = nextEl.next();
            }
        }
    }

    if (toolData) {
      schemas.push({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        "name": toolData.title || title,
        "operatingSystem": "All",
        "applicationCategory": "BusinessApplication",
        "browserRequirements": "Requires HTML5 compatible browser",
        "offers": {
          "@type": "Offer",
          "price": "0.00",
          "priceCurrency": "USD"
        },
        "aggregateRating": {
          "@type": "AggregateRating",
          "ratingValue": "4.9",
          "ratingCount": "1847"
        }
      });

      if (howToSteps.length === 0) {
        const steps = locale === 'tr' 
          ? ["Dosyanızı yükleyin", "Gerekli ayarları yapın", "İşlemi başlatıp PDF'inizi indirin"]
          : ["Upload your file", "Configure settings", "Start process and download your PDF"];
        steps.forEach((step, index) => {
          howToSteps.push({
            "@type": "HowToStep",
            "position": index + 1,
            "text": step
          });
        });
      }

      schemas.push({
        "@context": "https://schema.org",
        "@type": "HowTo",
        "name": locale === 'tr' ? `${toolData.title} Nasıl Yapılır?` : `How to ${toolData.title}?`,
        "description": description,
        "step": howToSteps
      });

      if (faqItems.length === 0) {
        faqItems.push({
          "@type": "Question",
          "name": locale === 'tr' ? "Dosyalarım güvende mi?" : "Are my files secure?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": locale === 'tr' 
              ? "Evet, tüm dosya işlemleri tarayıcınızda yerel olarak gerçekleşir. Belgeleriniz asla sunucularımıza yüklenmez."
              : "Yes, all processing is done locally in your browser. Your documents are never uploaded to any server."
          }
        });
      }

      schemas.push({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": faqItems
      });
    } else {
        if (faqItems.length > 0) {
            schemas.push({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                "mainEntity": faqItems
            });
        }
        
        schemas.push({
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": title,
            "description": description,
            "url": canonical
        });
    }
    
    if (slug === 'docs' || slug === 'docs/') {
      schemas.push({
        "@context": "https://schema.org",
        "@type": "TechArticle",
        "headline": title,
        "description": description,
        "image": ogImage,
        "author": {
          "@type": "Organization",
          "name": "PDFore"
        },
        "publisher": {
          "@type": "Organization",
          "name": "PDFore",
          "logo": {
            "@type": "ImageObject",
            "url": "https://pdfore.com/img/pdfore/logo.png"
          }
        },
        "mainEntityOfPage": canonical,
        "dependencies": "REST API, HTML5, JavaScript",
        "proficiencyLevel": "Beginner to Advanced"
      });

      const faqItemsDocs = locale === 'tr' ? [
        {
          "@type": "Question",
          "name": "PDFore API tamamen ücretsiz mi?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Evet, geliştiriciler için sunduğumuz temel API kullanımı tamamen ücretsizdir ve herhangi bir gizli ücret içermez."
          }
        },
        {
          "@type": "Question",
          "name": "API entegrasyonu ne kadar sürer?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "REST API mimarimiz sayesinde sadece birkaç satır kod ile 5 dakika gibi kısa bir sürede entegrasyonu tamamlayabilirsiniz."
          }
        },
        {
          "@type": "Question",
          "name": "API ile hangi PDF işlemlerini yapabilirim?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "PDF birleştirme, bölme, boyut küçültme (sıkıştırma), şifreleme ve Word/Excel/Görsel formatları arasında dönüştürme işlemlerinin tamamını API'miz üzerinden gerçekleştirebilirsiniz."
          }
        }
      ] : [
        {
          "@type": "Question",
          "name": "Is the PDFore API completely free?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Yes, our basic API usage for developers is completely free with no hidden costs."
          }
        },
        {
          "@type": "Question",
          "name": "How long does API integration take?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "Thanks to our simple REST API design, you can complete the integration in just 5 minutes with a few lines of code."
          }
        },
        {
          "@type": "Question",
          "name": "What PDF operations can I perform via the API?",
          "acceptedAnswer": {
            "@type": "Answer",
            "text": "You can perform PDF merging, splitting, compressing, protecting, and converting between Word, Excel, and image formats directly through our API."
          }
        }
      ];

      schemas.push({
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": faqItemsDocs
      });
    }

    return schemas;
}

function processLocale(t, locale) {
    const allSchemas = {};
    
    // Home
    const homeTitle = t.seo?.home?.title || (locale === 'tr' ? 'PDFore - Ücretsiz, Hızlı ve Güvenli Online PDF Araçları' : 'PDFore - Free Online PDF Tools');
    const homeDesc = t.seo?.home?.description || '';
    const homeCanonical = t.seo?.home?.canonical || `https://pdfore.com${locale === 'en' ? '/' : '/'+locale+'/'}`;
    const homeImage = t.seo?.home?.ogImage || (locale === 'tr' ? 'https://pdfore.com/og-image-main-tr.jpg' : 'https://pdfore.com/img/pdfore/social/en-US/pdfore.png');
    allSchemas['home'] = generateSchemas(t, locale, '', null, homeTitle, homeDesc, homeCanonical, homeImage, '');
    
    // Tools
    if (t.tools) {
        for (const [key, data] of Object.entries(t.tools)) {
            const slug = data.slug;
            const title = data.seo?.title || data.title || '';
            const desc = data.seo?.description || data.description || '';
            const canonical = data.seo?.canonical || `https://pdfore.com${locale === 'en' ? '' : '/'+locale}/${slug}`;
            const img = data.seo?.ogImage || `https://pdfore.com/img/pdfore/social/${locale === 'tr' ? 'tr' : 'en-US'}/${key}.png`;
            const seoArticle = data.seoArticle || '';
            
            allSchemas[slug] = generateSchemas(t, locale, slug, data, title, desc, canonical, img, seoArticle);
        }
    }
    
    // Pages
    if (t.pages) {
        for (const [slug, p] of Object.entries(t.pages)) {
            const title = p.seo?.title || p.title || '';
            const desc = p.seo?.description || p.description || '';
            const canonical = p.seo?.canonical || p.canonical || `https://pdfore.com${locale === 'en' ? '' : '/'+locale}/${slug}`;
            const img = p.seo?.ogImage || p.ogImage || 'https://pdfore.com/img/pdfore/social/en-US/pdfore.png';
            const seoArticle = p.seoArticle || '';
            
            allSchemas[slug] = generateSchemas(t, locale, slug, null, title, desc, canonical, img, seoArticle);
        }
    }
    
    return allSchemas;
}

const enSchemas = processLocale(en, 'en');
en.schemas = enSchemas;
fs.writeFileSync('./src/locales/en/translation.json', JSON.stringify(en, null, 2));

const trSchemas = processLocale(tr, 'tr');
tr.schemas = trSchemas;
fs.writeFileSync('./src/locales/tr/translation.json', JSON.stringify(tr, null, 2));

console.log("Done updating JSONs.");
