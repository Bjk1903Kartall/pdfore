// pdfore - Arka Plan İşçisi (PC)
// Tüm işlem mantığı TEK ÇEKİRDEKTE: src/workers/engineCore.ts
// (mobil worker ile birebir aynı kod — sürüklenme yok)

import { runEngineMessage } from './engineCore';

self.onmessage = async (e: MessageEvent) => {
  const { action } = e.data || {};
  if (!action) return;
  await runEngineMessage(
    e.data,
    {},
    (msg) => (self as any).postMessage(msg)
  );
};
