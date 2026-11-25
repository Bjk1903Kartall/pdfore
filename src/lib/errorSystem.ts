import { create } from 'zustand';

/**
 * ─── PDFORE MERKEZİ HATA/BİLDİRİM SİSTEMİ ─────────────────────────────────
 *
 * Tek giriş kapısı: showError('alerts.kod', params, seçenekler).
 * - Her yerden çağrılabilir (ToolView, worker mesajı, fetch catch'i…).
 * - Süreyi, sırayı ve kuyruğu motor kendisi yönetir; çağrı yerlerinde
 *   elle setTimeout tekrarına gerek kalmaz (eski çağrılar uyum için korunur).
 * - En fazla 3 bildirim üst üste; yenisi eklenince en eskisi söner.
 * - Aynı kod + aynı parametre 2 sn içinde tekrar gelirse yinelenmez
 *   (ör. 10 bozuk dosyada 10 kutu değil, 1 kutu).
 *
 * Katmanlar (tasarım):
 *   error   → kırmızı   (hata)
 *   warning → amber     (uyarı / limit)
 *   info    → mavi      (bilgi)
 *   success → yeşil     (başarı)
 */

export type AlertVariant = 'error' | 'warning' | 'info' | 'success';

export interface AlertItem {
  /** Benzersiz kimlik */
  id: string;
  /** i18n anahtarı (alerts.*) — motor çeviriyi bileşende çözer */
  key: string;
  /** i18n parametreleri */
  params?: Record<string, unknown>;
  /** Ham metin (çeviri hazır geldiğinde). Varsa key yerine bu gösterilir. */
  raw?: string;
  /** Varsayılan: error */
  variant: AlertVariant;
  /** Varsayılan: varyant bazlı başlık anahtarı (alerts.titleError vb.) */
  titleKey?: string;
  /** Otomatik kapanma süresi (ms). 0 = kalıcı (kapatılana kadar durur) */
  duration: number;
  /** Varsayılan: 7000 (error), 6000 (diğerleri) */
  createdAt: number;
}

export interface ShowErrorOptions {
  variant?: AlertVariant;
  titleKey?: string;
  /** ms; 0 = kalıcı. Varsayılan varyanta göre. */
  duration?: number;
}

interface AlertStore {
  alerts: AlertItem[];
  /** Bildirim ekle (kuyruğun sonuna). Yenisi gelince 3'ü aşarsa en eskisi söner. */
  push: (item: Omit<AlertItem, 'id' | 'createdAt'>) => void;
  /** Bildirimi kapat */
  dismiss: (id: string) => void;
  /** Hepsini kapat */
  clear: () => void;
}

const MAX_VISIBLE = 3;
const DEDUPE_WINDOW_MS = 2000;

const DEFAULT_DURATION: Record<AlertVariant, number> = {
  error: 7000,
  warning: 8000,
  info: 5000,
  success: 4000,
};

let seq = 0;
const nextId = () => `al_${Date.now().toString(36)}_${(seq++).toString(36)}`;

export const useAlertStore = create<AlertStore>((set) => ({
  alerts: [],

  push: (item) =>
    set((state) => {
      const now = Date.now();

      // Yinelenen bildirim penceresi (aynı key/raw + aynı parametre JSON'u)
      const sig = `${item.key}|${item.raw || ''}|${JSON.stringify(item.params || {})}`;
      const last = state.alerts[state.alerts.length - 1];
      if (last && `${last.key}|${last.raw || ''}|${JSON.stringify(last.params || {})}` === sig && now - last.createdAt < DEDUPE_WINDOW_MS) {
        return state; // aynı bildirim zaten ekranda — duplike etme
      }

      const alert: AlertItem = {
        ...item,
        id: nextId(),
        duration: item.duration ?? DEFAULT_DURATION[item.variant],
        createdAt: now,
      };

      const next = [...state.alerts, alert];
      // En fazla MAX_VISIBLE: yenisi eklenince en eskisi otomatik söner
      while (next.length > MAX_VISIBLE) next.shift();
      return { alerts: next };
    }),

  dismiss: (id) => set((state) => ({ alerts: state.alerts.filter((a) => a.id !== id) })),

  clear: () => set({ alerts: [] }),
}));

/**
 * Ana çağrı noktası.
 *
 *   showError('alerts.emptyFile', { fileName: f.name });
 *   showError('alerts.limitExceeded', { max: 20 }, { variant: 'warning' });
 *   showError('alerts.networkError', {}, { duration: 0 }); // kalıcı
 */
export function showError(
  key: string,
  params?: Record<string, unknown>,
  options?: ShowErrorOptions,
): void {
  const variant = options?.variant ?? 'error';
  useAlertStore.getState().push({
    key,
    params,
    variant,
    titleKey: options?.titleKey,
    duration: options?.duration ?? DEFAULT_DURATION[variant],
  });
}

/**
 * Çeviri hazır gelmiş HAM METİN için (eski setErrorMessage köprüsü).
 * Mevcut 12 çağrı yerini değiştirmeden yeni sisteme taşır.
 */
export function showRawAlert(
  raw: string,
  options?: ShowErrorOptions,
): void {
  const variant = options?.variant ?? 'error';
  useAlertStore.getState().push({
    key: '',
    raw,
    variant,
    titleKey: options?.titleKey,
    duration: options?.duration ?? DEFAULT_DURATION[variant],
  });
}

/** Kuyruğu temizle (ör. sayfa değişince) */
export function clearAlerts(): void {
  useAlertStore.getState().clear();
}
