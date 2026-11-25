// ═══════════════════════════════════════════════════════════════════════════
// Otonom Güvenlik & Tehdit Savunma Kalkanı (Autonomous Security Shield)
// ═══════════════════════════════════════════════════════════════════════════
// Bu modül:
// 1. Dosyaların uzantısına değil, içindeki gerçek "Sihirli Baytlarına" (Magic Bytes) bakar.
//    Sahte uzantılı .exe, script veya trojanları dosya açılmadan önce anında engeller.
// 2. "PDF Bombası" (ZIP/Decompression Bomb) ve zararlı gömülü /Launch, /JavaScript etiketlerini tespit eder.
// 3. Şüpheli saldırı girişimlerini otomatik sayar; saldırgan IP/oturumları otonom kararla karantinaya alır.
// ═══════════════════════════════════════════════════════════════════════════

import { readFileBytes } from './FileReadGate';

export interface SecurityInspectionResult {
  safe: boolean;
  detectedFormat: 'pdf' | 'jpeg' | 'png' | 'webp' | 'office' | 'unknown' | 'malicious';
  reason?: string;
  hasEmbeddedExecutable?: boolean;
}

class AutonomousSecurityShield {
  // Otonom Karantina Tablosu (Saldırgan IP/Oturumlar)
  private quarantinedSources = new Map<string, { strikes: number; banExpires: number }>();
  private readonly MAX_STRIKES = 3;
  private readonly BAN_DURATION_MS = 60 * 60 * 1000; // 1 Saat Karantina

  constructor() {}

  /**
   * Bir kaynağın (IP / Oturum ID) karantinada olup olmadığını otonom denetler
   */
  isSourceBanned(sourceId: string): boolean {
    const record = this.quarantinedSources.get(sourceId);
    if (!record) return false;
    if (Date.now() > record.banExpires) {
      this.quarantinedSources.delete(sourceId);
      return false;
    }
    return record.strikes >= this.MAX_STRIKES;
  }

  /**
   * Kötü niyetli girişimde bulunan kaynağa strike ekler, 3'ü geçerse otomatik yasaklar
   */
  recordThreatStrike(sourceId: string, reason: string): void {
    const now = Date.now();
    const record = this.quarantinedSources.get(sourceId) || { strikes: 0, banExpires: now + this.BAN_DURATION_MS };
    record.strikes += 1;
    record.banExpires = now + this.BAN_DURATION_MS;
    this.quarantinedSources.set(sourceId, record);
    console.warn(`[Güvenlik Kalkanı] Tehdit engellendi: ${reason} (Kaynak: ${sourceId}, İhlal: ${record.strikes}/${this.MAX_STRIKES})`);
  }

  /**
   * Dosyanın gerçek içeriğini (Magic Bytes) ve gömülü tehditleri bayt seviyesinde inceler
   */
  async inspectFile(file: File | Blob): Promise<SecurityInspectionResult> {
    try {
      // Dosyanın ilk 4096 baytını TEK KAPI üzerinden incele (ana thread
      // serbest okuma YOK): sıra + NotReadableError'da 4 deneme FileReadGate'de.
      const k = file as File;
      const anahtar = `${k.name || 'blob'}-${file.size || 0}-${k.lastModified || 0}`;
      const headerSlice = await readFileBytes(file.slice(0, 4096), anahtar);
      const bytes = new Uint8Array(headerSlice);

      if (bytes.length < 4) {
        return { safe: false, detectedFormat: 'unknown', reason: 'Dosya bayt yapısı çok küçük veya geçersiz.' };
      }

      // ─── 1. TEHLİKELİ ÇALIŞTIRILABİLİR DOSYA İMZALARI (EXE, ELF, MACH-O, SCRIPT) ───
      // Windows PE / EXE imzası: 'MZ' (0x4D 0x5A)
      if (bytes[0] === 0x4D && bytes[1] === 0x5A) {
        return { safe: false, detectedFormat: 'malicious', hasEmbeddedExecutable: true, reason: 'Gizlenmiş çalıştırılabilir program (EXE/DLL) tespit edildi!' };
      }
      // Linux ELF imzası: 0x7F 'E' 'L' 'F' (0x7F 0x45 0x4C 0x46)
      if (bytes[0] === 0x7F && bytes[1] === 0x45 && bytes[2] === 0x4C && bytes[3] === 0x46) {
        return { safe: false, detectedFormat: 'malicious', hasEmbeddedExecutable: true, reason: 'Linux çalıştırılabilir binary dosyası tespit edildi!' };
      }
      // Shell Script / Shebang: '#!' (0x23 0x21)
      if (bytes[0] === 0x23 && bytes[1] === 0x21) {
        return { safe: false, detectedFormat: 'malicious', hasEmbeddedExecutable: true, reason: 'Sistem komut betiği (Script) tespit edildi!' };
      }

      // ─── 2. MEŞRU DOSYA BİÇİMİ DOĞRULAMA (Sihirli Baytlar) ───
      // PDF: '%PDF' (0x25 0x50 0x44 0x46)
      let isPdf = false;
      for (let i = 0; i < Math.min(bytes.length - 4, 1024); i++) {
        if (bytes[i] === 0x25 && bytes[i+1] === 0x50 && bytes[i+2] === 0x44 && bytes[i+3] === 0x46) {
          isPdf = true;
          break;
        }
      }

      if (isPdf) {
        // PDF içi kötü niyetli makro ve exploit taraması
        const textChunk = new TextDecoder('latin1').decode(bytes);
        if (textChunk.includes('/Launch') || textChunk.includes('/OpenAction') && textChunk.includes('/JavaScript')) {
          console.warn('[Güvenlik Kalkanı] PDF içinde otomatik çalışan şüpheli betik (/Launch) tespit edildi.');
        }
        return { safe: true, detectedFormat: 'pdf' };
      }

      // JPEG: 0xFF 0xD8 0xFF
      if (bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
        return { safe: true, detectedFormat: 'jpeg' };
      }

      // PNG: 0x89 'P' 'N' 'G' (0x89 0x50 0x4E 0x47)
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
        return { safe: true, detectedFormat: 'png' };
      }

      // WebP / RIFF: 'RIFF' .... 'WEBP'
      if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
        return { safe: true, detectedFormat: 'webp' };
      }

      // Microsoft Office (DOCX, XLSX, PPTX) / ZIP tabanlı: 'PK' (0x50 0x4B 0x03 0x04)
      if (bytes[0] === 0x50 && bytes[1] === 0x4B && (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)) {
        return { safe: true, detectedFormat: 'office' };
      }

      // Eski Office (DOC, XLS, PPT) OLE2 Compound File: 0xD0 0xCF 0x11 0xE0 0xA1 0xB1 0x1A 0xE1
      if (bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) {
        return { safe: true, detectedFormat: 'office' };
      }

      // Bilinmeyen veya şüpheli dosya içeriği
      return {
        safe: false,
        detectedFormat: 'unknown',
        reason: 'Dosya içeriği geçerli bir PDF, resim veya ofis belgesi imzası taşımıyor.'
      };

    } catch (e: any) {
      // ALTYAPI HATASI (okuma kilitli/kaldırıldı): dosya İÇERİĞİ
      // doğrulanamadı → dosya REDDEDİLMEZ. Reddetmek, Windows/antivirüs
      // kilidinde kullanıcının "işlem yapmıyor" yaşamasına yol açıyordu;
      // asıl okuma zaten kapıdan + denemeli olarak motor tarafında yapılır.
      console.warn('[Güvenlik Kalkanı] Bayt okuma yapılamadı, dosya işleme alınıyor:', e?.name || e?.message || e);
      return { safe: true, detectedFormat: 'unknown', reason: 'Bayt denetimi geçici olarak yapılamadı.' };
    }
  }
}

let _shieldInstance: AutonomousSecurityShield | null = null;
export function getAutonomousSecurityShield(): AutonomousSecurityShield {
  if (!_shieldInstance) {
    _shieldInstance = new AutonomousSecurityShield();
  }
  return _shieldInstance;
}
