// SSR Entry — Build sırasında gerçek React sayfasını HTML'e yazar (PHP gibi hazır kaynak)
// Sunucu çalışma anında HİÇ render yapmaz (sıfır yük); sadece build anında bir kez çalışır.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { HelmetProvider } from './lib/helmet';
import i18n from './i18n';

// App içinde React.lazy olan TÜM view'ları önceden yükle (sadece build zamanı).
// renderToString Suspense'i askıya alamaz: ilk render'da lazy chunk çözülmezse
// React "client render" marker'ı basar (boş root + #419). Modüller burada statik
// yüklenince lazy import'lar anında çözülür; bir tekrar render yeter → her sayfa
// TAM içerikle, tek parça SSR edilir.
import './views/Workspace';
import './views/Privacy';
import './views/Terms';
import './views/ApiDocs';
import './views/DocsView';
import './views/HelpCenter';
import './views/AuthPage';
import './views/Dashboard';
import './views/NotFound';
import './views/QrSession';
import './views/SeoDashboard';
import './panel/views/StealthPanel';

// SSR sırasında render kodlarının beklediği window'ın asgari hali.
// origin bilinçli olarak build ortamından alınır (client ile eşleşmeli → hydration mismatch olmasın).
let ssrOrigin = 'https://pdfore.com';

function ensureWindow() {
  const g = globalThis as any;
  if (!g.window) {
    g.window = {
      location: {
        pathname: '/',
        search: '',
        hash: '',
        origin: ssrOrigin,
        href: ssrOrigin + '/',
        protocol: 'https:',
        host: ssrOrigin.replace(/^https?:\/\//, ''),
        hostname: ssrOrigin.replace(/^https?:\/\//, ''),
        port: '',
      },
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return false; },
      innerWidth: 1440,
      innerHeight: 900,
      matchMedia() { return { matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }; },
      scrollTo() {},
      scrollX: 0,
      scrollY: 0,
      requestAnimationFrame(cb: FrameRequestCallback) { return setTimeout(() => cb(Date.now()), 0) as unknown as number; },
      cancelAnimationFrame(id: number) { clearTimeout(id); },
      navigator: { userAgent: 'node', language: 'en', onLine: true, clipboard: null },
      document: undefined,
    };
    (g.window.window = g.window);
    (g.window.self = g.window);
    (g.window.top = g.window);
  }
  return g.window;
}

/**
 * Verilen URL için App'i senkron render eder.
 * @param url ör: "/tr/pdf-birlestir", "/", "/help"
 * @param origin ör: "https://pdfore.com" (client ile birebir aynı olmalı)
 */
export async function renderPage(url: string, origin?: string): Promise<string> {
  ssrOrigin = (origin || 'https://pdfore.com').replace(/\/$/, '');

  const w = ensureWindow();
  w.location.pathname = url.split('?')[0].split('#')[0];
  w.location.href = ssrOrigin + url;
  w.location.origin = ssrOrigin;

  // URL'den dili çöz ve i18n'i hazırla (çeviri kaynakları eager-loaded)
  const langMatch = url.match(/^\/([a-z]{2})(?:\/|$)/);
  const lang = langMatch ? langMatch[1] : 'en';
  if (i18n.language !== lang) {
    await i18n.changeLanguage(lang);
  }

  const { default: App } = await import('./App');

  const html = renderToString(
    <HelmetProvider>
      <App initialPath={url} />
    </HelmetProvider>
  );

  return html;
}
