export interface SmartDeviceProfile {
  ram: number;
  cores: number;
  chunkSize: number;
  maxFileSize: number;
  maxFileCount: number;
}

export function detectDevice(): SmartDeviceProfile {
  const ram = (navigator as any).deviceMemory || 2;
  const cores = navigator.hardwareConcurrency || 2;

  let chunkSize = 50;
  if (ram >= 8 && cores >= 8) chunkSize = 300;
  else if (ram >= 4 && cores >= 4) chunkSize = 150;
  else if (ram >= 2) chunkSize = 75;
  else if (ram >= 1) chunkSize = 25;
  else chunkSize = 15;

  return {
    ram,
    cores,
    chunkSize,
    maxFileSize: 300 * 1024 * 1024,
    maxFileCount: 5000,
  };
}

export function adjustChunkSize(profile: SmartDeviceProfile, memoryUsageRatio: number): number {
  let size = profile.chunkSize;
  if (memoryUsageRatio > 0.7) size = Math.max(10, Math.floor(size * 0.5));
  else if (memoryUsageRatio < 0.4) size = Math.min(300, Math.floor(size * 1.5));
  return size;
}

export function getMemoryUsageRatio(): number {
  try {
    const mem = (performance as any).memory;
    if (mem) return mem.usedJSHeapSize / mem.jsHeapSizeLimit;
  } catch {}
  return 0.5;
}
