// ═══════════════════════════════════════════════════════════════
// iOS SİSTEMİ — İŞLEM MOTORU KABUĞU
// YENİ DOSYA. mobileEngineWorker.ts'nin BİREBİR AYNISI (aynı tier
// tablosu, aynı gc/aggressiveCleanup, aynı engineCore). Tek fark:
// pdf.js workerSrc'ini önce iOS bootstrap'ine (/ios-worker-cap.js,
// WorkerMessageHandler EXPORT'LU) çeker → iOS'ta pdf.js "sahte worker"
// yoluna düşse bile tüm getDocument'lar açılır → İŞLEM BUTONU çalışır.
// ═══════════════════════════════════════════════════════════════

import { getPdfjs } from '../lib/pdfjs';
import { runEngineMessage } from './engineCore';

// pdf.js'i ÖNCE başlat ve iOS bootstrap'ine çevir. engineCore'un ilk
// getDocument'ı mesaj işleyiciden çağrılır → `await ready` onu bekler →
// sıralama garanti altındadır (pdfjs.ts kendi init'inde workerSrc'i
// eski adrese kurar; bu override ONDAN SONRA gelir ve kalıcıdır).
const ready: Promise<void> = (async () => {
  try {
    const lib = await getPdfjs();
    if (lib && lib.GlobalWorkerOptions) {
      try {
        lib.GlobalWorkerOptions.workerSrc = new URL(
          '/ios-worker-cap.js',
          (self as any).location?.href || 'http://localhost/'
        ).href;
      } catch {
        lib.GlobalWorkerOptions.workerSrc = '/ios-worker-cap.js';
      }
    }
  } catch (e) {
    console.error('[IosEngineWorker] pdfjs init hatası:', e);
  }
})();

// ── TIER TABLOSU (mobileEngineWorker.ts:16-24 ile BİREBİR aynı) ──
interface EngineTierConfig {
  chunkSize: number;
  maxDocInMemory: number;
  aggressiveCleanup: boolean;
  saveMemory: boolean;
}

const TIER_CONFIGS: Record<string, EngineTierConfig> = {
  S0: { chunkSize: 300, maxDocInMemory: 10, aggressiveCleanup: false, saveMemory: false },
  S1: { chunkSize: 250, maxDocInMemory: 8, aggressiveCleanup: false, saveMemory: false },
  S2: { chunkSize: 200, maxDocInMemory: 6, aggressiveCleanup: false, saveMemory: false },
  S3: { chunkSize: 150, maxDocInMemory: 4, aggressiveCleanup: true, saveMemory: false },
  S4: { chunkSize: 100, maxDocInMemory: 3, aggressiveCleanup: true, saveMemory: true },
  'S4+': { chunkSize: 50, maxDocInMemory: 2, aggressiveCleanup: true, saveMemory: true },
  S5: { chunkSize: 25, maxDocInMemory: 1, aggressiveCleanup: true, saveMemory: true },
};

let currentTier: string = 'S4';

function getConfig(): EngineTierConfig {
  return TIER_CONFIGS[currentTier] || TIER_CONFIGS.S4;
}

function forceGC() {
  if (typeof globalThis !== 'undefined' && (globalThis as any).gc) {
    try { (globalThis as any).gc(); } catch {}
  }
}

(self as any).onmessage = async (e: MessageEvent) => {
  await ready;
  const data = e.data || {};

  // Tier / bellek mesajları (işlem mesajı değil) — mobileEngineWorker ile aynı
  if (data.type === 'set-tier' && data.tier && TIER_CONFIGS[data.tier]) {
    currentTier = data.tier;
    return;
  }
  if (data.type === 'memory-pressure') {
    forceGC();
    return;
  }
  if (!data.action) return;

  const config = getConfig();
  await runEngineMessage(
    data,
    {
      gc: () => forceGC(),
      gcEvery: config.aggressiveCleanup ? 5 : 0,
    },
    (msg) => (self as any).postMessage(msg)
  );
};
