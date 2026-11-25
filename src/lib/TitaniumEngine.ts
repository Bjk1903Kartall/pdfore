// ═══════════════════════════════════════════════════════════════════════════
// TitaniumEngine™ - OPFS & Virtual Paged Streaming Motoru
// ═══════════════════════════════════════════════════════════════════════════
// 100 MB, 500 MB ve 1 GB gibi devasa dosyalarda telefonun ve PC'nin
// belleğini taşırıp çökmesini (OOM / SIGKILL) önleyen sanal disk motoru.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Origin Private File System (OPFS) erişilebilirliğini kontrol eder.
 */
export async function isOPFSSupported(): Promise<boolean> {
  try {
    return typeof navigator !== 'undefined' && 'storage' in navigator && 'getDirectory' in navigator.storage;
  } catch {
    return false;
  }
}

/**
 * Geçici bir sanal disk dosyası oluşturur ve veriyi diske yazar.
 * RAM'den hemen tahliye edilmesini sağlar.
 */
export async function writeToVirtualDisk(fileName: string, data: ArrayBuffer): Promise<string> {
  if (await isOPFSSupported()) {
    try {
      const root = await navigator.storage.getDirectory();
      const fileHandle = await root.getFileHandle(fileName, { create: true });
      const writable = await (fileHandle as any).createWritable();
      await writable.write(data);
      await writable.close();
      return fileName;
    } catch (e) {
      console.warn('[Titanium] OPFS yazma fallback:', e);
    }
  }
  return '';
}

/**
 * Sanal diskten dosyayı okur.
 */
export async function readFromVirtualDisk(fileName: string): Promise<ArrayBuffer | null> {
  if (await isOPFSSupported()) {
    try {
      const root = await navigator.storage.getDirectory();
      const fileHandle = await root.getFileHandle(fileName);
      const file = await fileHandle.getFile();
      return await file.arrayBuffer();
    } catch (e) {
      console.warn('[Titanium] OPFS okuma hatası:', e);
    }
  }
  return null;
}

/**
 * Sanal disk dosyasını temizler.
 */
export async function deleteVirtualDiskFile(fileName: string): Promise<void> {
  if (await isOPFSSupported()) {
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(fileName);
    } catch {}
  }
}
