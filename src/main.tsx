import './lib/polyfills';
import {hydrateRoot, createRoot} from 'react-dom/client';
import { HelmetProvider } from './lib/helmet';
import App from './App.tsx';
import './index.css';
import { i18nReady, ensureLocale } from './i18n';

const rootEl = document.getElementById('root')!;

// LAZY DİL: ilk render'dan ÖNCE o anki dilin paketi indirilir.
// Böylece SSR HTML'i ile birebir aynı içerik üretilir (hydration uyuşmazlığı olmaz).
const boot = async () => {
  await i18nReady;
  const match = window.location.pathname.match(/^\/([a-z]{2})(?:\/|$)/);
  await ensureLocale(match ? match[1] : 'en');

  const content = (
    <HelmetProvider>
      <App />
    </HelmetProvider>
  );

  // HTML'de hazır içerik varsa (SSR/pre-render) → bağlan (hydrate). Boşsa → normal render.
  if (rootEl.hasChildNodes()) {
    hydrateRoot(rootEl, content);
  } else {
    createRoot(rootEl).render(content);
  }
};

void boot();
