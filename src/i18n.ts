import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// ============================================================
//  LAZY DİL YÜKLEME  (50 / 100 dil güvenli)
// ------------------------------------------------------------
//  * eager YOK: hiçbir dil pakete GÖMÜLMEZ.
//  * loaders  : sadece "nasıl indirilir" bilgisi tutulur (birkaç bayt).
//  * ensureLocale(): SADECE istenen dil indirilir (İngilizce yedekle).
//  Sonuç: dil sayısı 3 de 100 olsa, tarayıcıya inen paket aynı kalır.
// ============================================================

const loaders = import.meta.glob('./locales/*/translation.json');
const LOCALE_RE = /\/locales\/([a-z]{2})\/translation\.json$/;

/** Kayıtlı dil kodları — dosya adlarından OTOMATIK üretilir (elle liste yok). */
export const availableLanguages: string[] = Object.keys(loaders)
  .map((p) => (p.match(LOCALE_RE) || [])[1])
  .filter(Boolean);

function normalize(lang?: string): string {
  return (lang || '').split('-')[0].toLowerCase();
}

async function loadOne(lang: string): Promise<boolean> {
  if (!lang) return false;
  const loader = loaders[`./locales/${lang}/translation.json`];
  if (!loader) return false;
  if (i18n.hasResourceBundle(lang, 'translation')) return true;
  try {
    const mod: any = await loader();
    i18n.addResourceBundle(lang, 'translation', mod?.default || mod, true, true);
    return true;
  } catch (e) {
    console.warn('[i18n] dil paketi indirilemedi:', lang, e);
    return false;
  }
}

// URL'den başlangıç dili (init'ten ÖNCE belirlenmeli)
const isTr = typeof window !== 'undefined' && window.location.pathname.startsWith('/tr');
let initialLang = isTr ? 'tr' : 'en';
if (typeof window !== 'undefined') {
  const matchLang = window.location.pathname.match(/^\/([a-z]{2})(?:\/|$)/);
  if (matchLang && availableLanguages.includes(matchLang[1])) {
    initialLang = matchLang[1];
  }
}

export const i18nReady: Promise<any> = i18n
  .use(initReactI18next)
  .init({
    resources: {},
    lng: initialLang,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    partialBundledLanguages: true,
  });

/**
 * İstenen dilin paketini indirir. Daha önce indirildiyse tekrar indirmez.
 * İngilizce harici bir dil istendiyse İngilizce (yedek) de arka planda indirilir.
 */
export async function ensureLocale(lang?: string): Promise<boolean> {
  await i18nReady;
  const code = normalize(lang) || 'en';
  const ok = await loadOne(code);
  if (code !== 'en') await loadOne('en');
  return ok;
}

// Hemen indirmeye başla (main.tsx de bekler — çift indirme olmaz, önbellek)
void ensureLocale(initialLang);

// Dil değişimi: ÖNCE o dilin paketi iner, SONRA dil değişir.
const _changeLanguage = i18n.changeLanguage.bind(i18n);
(i18n as any).changeLanguage = (lng?: string, ...args: any[]) =>
  ensureLocale(lng).then(() => _changeLanguage(lng, ...args));

export default i18n;
