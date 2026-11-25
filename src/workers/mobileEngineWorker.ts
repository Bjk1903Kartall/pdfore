// ═══════════════════════════════════════════════════════════════════════════
// MOBILE/TABLET ÖZEL ENGINE WORKER (ince kabuk)
// İşlem mantığı PC ile AYNI tek çekirdedir: src/workers/engineCore.ts
// Bu worker'ın ekstra görevi: tier ayarı + agresif bellek temizliği.
// ═══════════════════════════════════════════════════════════════════════════

import { runEngineMessage } from './engineCore';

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

self.onmessage = async (e: MessageEvent) => {
  const data = e.data || {};

  // Tier / bellek mesajları (işlem mesajı değil)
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
