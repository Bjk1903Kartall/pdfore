import React from 'react';
import { Helmet } from '../lib/helmet';
import { useTranslation } from 'react-i18next';

interface Hreflang {
  hreflang: string;
  href: string;
}

interface SEOProps {
  title: string;
  description: string;
  keywords?: string;
  canonical?: string;
  schemas?: Record<string, any>[];
  author?: string;
  robots?: string;
  language?: string;
  hreflangs?: Hreflang[];
  ogType?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
}

export function SEO({ 
  title, 
  description, 
  keywords, 
  canonical, 
  schemas,
  author,
  robots,
  language,
  hreflangs,
  ogType,
  ogTitle,
  ogDescription,
  ogImage
}: SEOProps) {
  const { t } = useTranslation();
  
  const getCanonical = (raw: string | undefined): string | undefined => {
    if (!raw) return undefined;
    let out = raw;
    try {
      const url = new URL(raw);
      if (url.hostname === 'localhost') {
        out = raw.replace(url.origin, 'https://pdfore.com');
      }
    } catch {
      if (raw.startsWith('/')) {
        out = `https://pdfore.com${raw}`;
      }
    }
    // Kök URL slash'sız kalmasın: sitemap.xml ve hreflang slash'lı (https://pdfore.com/)
    // gösteriyor. İkisi farklı URL görünce Google "kopya içerik" hatası veriyor.
    if (out === 'https://pdfore.com') out += '/';
    return out;
  };

  const resolvedCanonical = getCanonical(canonical);
  
  return (
    <Helmet>
      <title>{title}</title>
      <meta name="title" content={title} />
      <meta name="description" content={description} />
      {keywords && <meta name="keywords" content={keywords} />}
      {author && <meta name="author" content={author} />}
      {robots && <meta name="robots" content={robots} />}
      {language && <meta name="language" content={language} />}
      
      {resolvedCanonical && <link rel="canonical" href={resolvedCanonical} />}
      
      {hreflangs && hreflangs.map((link, idx) => (
        <link key={idx} rel="alternate" hrefLang={link.hreflang} href={link.href} />
      ))}
      
      {/* Open Graph / Facebook */}
      <meta property="og:type" content={ogType || "website"} />
      <meta property="og:site_name" content="PDFore" />
      <meta property="og:title" content={ogTitle || title} />
      <meta property="og:description" content={ogDescription || description} />
      {resolvedCanonical && <meta property="og:url" content={resolvedCanonical} />}
      <meta property="og:image" content={ogImage || "https://pdfore.com/img/pdfore/social/en-US/pdfore.png"} />
      
      {/* Twitter Cards (Large Image / Mobile Rich Preview) */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:site" content="@pdfore" />
      <meta name="twitter:title" content={ogTitle || title} />
      <meta name="twitter:description" content={ogDescription || description} />
      <meta name="twitter:image" content={ogImage || "https://pdfore.com/img/pdfore/social/en-US/pdfore.png"} />

      {/* Mobile Browser Experience & PWA Meta */}
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <meta name="apple-mobile-web-app-title" content="PDFore" />

      {/* Schema.org Structured Data (JSON-LD) */}
      {schemas && schemas.map((schema, index) => (
        <script key={index} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </Helmet>
  );
}
