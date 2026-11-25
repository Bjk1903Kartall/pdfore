// ═══════════════════════════════════════════════════════════════
// iOS SİSTEMİ — MERKEZ (tespit + başlatma + sayaçlar)
// YENİ DOSYA. Mevcut sisteme yalnızca ÇAĞIRIR; hiçbir veri yapısını
// değiştirmez. Android/PC'de bu modül hiçbir DOM işi yapmaz.
//
// Görevleri:
//   1) isIosDevice()      → SmartDeviceManager.ts:191-194 ile AYNI kanıtlanmış test
//   2) initIosSystem()    → ana thread pdf.js workerSrc'ini iOS bootstrap'ine
//                           çevirir (WorkerMessageHandler export'lu)
//   3) noteIosRender()    → K1/K2/timeout sayaçları (görsel rozet KALDIRILDI)
// ═══════════════════════════════════════════════════════════════

import { getPdfjs, getPdfjsSync } from '../lib/pdfjs';
import { getSmartDeviceManager } from '../lib/SmartDeviceManager';

// ── CİHAZ TESPİTİ (özellik tahmini değil — cihaz kimliği; SmartDeviceManager
//    ile birebir aynı test. Amaç: Android/PC'ye asla dokunmamak.) ──
export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as any;
  const ua: string = nav.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+: iPad kendini MacIntel olarak gösterir → dokunma kanıtı
  if (nav.platform === 'MacIntel' && nav.maxTouchPoints > 0) return true;
  return false;
}

// ── SAYAÇLAR ──────────────────────────────────────────────────
interface IosStats {
  k1: number;        // worker'dan bitmap geldi (hızlı yol)
  fallback: number;  // worker vermedi → ana thread yolu (K2) devrede
  timeout: number;   // worker hiç cevap vermedi → yedek yola düştü
  lastMs: number;
  engine: string;    // 'iOS' | '-'
  enginePool: number;
  thumbPool: number;
  tier: string;
  lastErr: string;   // son hata — rozette görünür (sessiz ölüm yok)
  k2: number;        // ana thread render DENEMESİ
  k2ok: number;      // ana thread render BAŞARILI
}
const stats: IosStats = {
  k1: 0, fallback: 0, timeout: 0, lastMs: 0,
  engine: '-', enginePool: 0, thumbPool: 0, tier: '-', lastErr: '',
  k2: 0, k2ok: 0,
};

// K2 (ana thread) deneme/başarı sayacı — yalnızca bellekte tutulur.
export function noteIosK2(kind: 'start' | 'ok'): void {
  if (!isIosDevice()) return;
  stats.k2 += 1;
  if (kind === 'ok') stats.k2ok += 1;
}

// Son hata yalnızca bellekte tutulur (rozet kaldırıldı).
export function noteIosError(msg: string): void {
  if (!isIosDevice()) return;
  stats.lastErr = String(msg || '').replace(/\s+/g, ' ').slice(0, 58);
}

export function noteIosRender(kind: 'k1' | 'fallback' | 'timeout', ms = 0): void {
  if (!isIosDevice()) return;
  stats[kind] += 1;
  if (ms > 0) stats.lastMs = Math.round(ms);
}

export function noteIosEngine(pool: number): void {
  if (!isIosDevice()) return;
  stats.engine = 'iOS';
  stats.enginePool = pool;
  stats.tier = getSmartDeviceManager().getSettings().tier || stats.tier;
}

export function noteIosThumbPool(pool: number): void {
  if (!isIosDevice()) return;
  stats.thumbPool = pool;
  stats.tier = getSmartDeviceManager().getSettings().tier || stats.tier;
}

// ── iOS BELLEK BASINCI (Safari'ye özgü) ────────────────────────────────
// Safari'de `performance.memory` YOKTUR → getMemoryPressure() her zaman 'ok'
// döner → worker'a 'memory-pressure' mesajı HİÇ gitmez → doc cache asla
// küçülmez → 10+ PDF yüklendiğinde bellek taşar (cihaz kapatır).
// Bu yüzden iOS'ta YÜK BAZLI sentetik basınç kullanılır: pdf.js dosyanın
// tamamını belleğe aldığı için toplam dosya baytı, bellek yükünün en iyi
// göstergesidir. Eşikler SmartDeviceManager S3 bütçesi (200MB) ile hizalı.
// Android/PC'de bu fonksiyon hiç çağrılmaz (orada gerçek ölçüm vardır).
export function iosPressureFromLoad(totalBytes: number): 'ok' | 'warn' | 'critical' {
  if (!isIosDevice()) return 'ok';
  const mb = totalBytes / (1024 * 1024);
  if (mb > 400) return 'critical';
  if (mb > 200) return 'warn';
  return 'ok';
}

// ── BAŞLATMA (idempotent — her sayfada birden fazla çağrılabilir) ──
let _inited = false;

export function initIosSystem(): void {
  if (_inited) return;
  _inited = true;
  if (!isIosDevice()) return;

  // K2 SABİTİ: ana thread pdf.js → iOS bootstrap.
  // Eski /pdf-worker-cap.js WorkerMessageHandler EXPORT ETMİYOR → pdf.js
  // gerçek worker açamazsa "sahte worker" yolunda tüm getDocument'ları
  // reddediyordu (sayfa sayısı 0 → hiçbir resim isteği). Bu override,
  // pdfjs.ts DOSYASINA DOKUNMADAN, runtime'da bu eksiği kapatır.
  const apply = (lib: any) => {
    if (!lib || !lib.GlobalWorkerOptions) return;
    try {
      lib.GlobalWorkerOptions.workerSrc = new URL(
        '/ios-worker-cap.js',
        (globalThis as any).location?.href || 'http://localhost/'
      ).href;
    } catch {
      lib.GlobalWorkerOptions.workerSrc = '/ios-worker-cap.js';
    }
  };
  try {
    const sync = getPdfjsSync();
    if (sync) apply(sync);
  } catch {}
  getPdfjs().then(apply).catch(() => {});

  stats.tier = getSmartDeviceManager().getSettings().tier || '-';
  // ROZET KALDIRILDI (kullanıcı talebi). Sayaçlar bellekte tutulur,
  // DOM'a hiçbir şey basılmaz — Android/PC'de zaten hiç kurulmuyordu.
}

// ── GEÇMİŞ: görsel rozet buradaydı; kaldırıldı. ──
