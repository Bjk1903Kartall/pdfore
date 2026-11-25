// ─── DOSYA OKUMA KAPISI (tek okuma kapısı + geri çekilmeli tekrar) ─────────
//
// Kök sorun: Windows + Chrome'da AYNI dosya referansından üst üste binen
// okumalar (thumbnail sayfa sayısı + pdf.js range okuması + işleme başlangıcı)
// "NotReadableError: The requested file could not be read, typically due to
// permission problems that have occurred after a reference to a file was
// acquired." fırlatır. Bu hata kullanıcının gördüğü "Process failed" hatasıydı.
//
// Çözüm:
//  1. Aynı dosya için okumalar SUNUCU benzeri şekilde sıraya dizilir (mutex) —
//     asla iki okuma aynı anda çalışmaz.
//  2. Geçici (Windows/antivirüs kilidi) hatalarda 4 deneme + geri çekilme ile
//     tekrar denenir.
//
// Modül worker içinde de kullanılabilir: DOM/window referansı YOKTUR.

const kuyruklar = new Map<string, Promise<unknown>>();

function dosyaAnahtari(blob: Blob): string {
  const f = blob as File;
  return `${f.name || 'blob'}-${f.size || 0}-${f.lastModified || 0}`;
}

function geciciHataMi(e: any): boolean {
  const s = `${e?.name || ''} ${e?.message || ''}`;
  return /NotReadableError|could not be read|DEADLINE_EXCEEDED|disk/i.test(s);
}

// Anahtar verilirse (ör. dosyanın bir dilimi okunurken kaynak dosyanın anahtarı)
// aynı dosyanın TÜM okumaları aynı kuyruğa girer.
export function readFileBytes(blob: Blob, anahtar?: string): Promise<ArrayBuffer> {
  const anahtar2 = anahtar || dosyaAnahtari(blob);

  const onceki = kuyruklar.get(anahtar2) || Promise.resolve();
  const benimSiram = onceki
    .catch(() => {}) // önceki okuma hatası beni ilgilendirmez
    .then(async () => {
      let sonHata: any = null;
      for (let deneme = 0; deneme < 4; deneme++) {
        try {
          return await blob.arrayBuffer();
        } catch (e: any) {
          sonHata = e;
          if (!geciciHataMi(e) || deneme === 3) throw e;
          await new Promise(r => setTimeout(r, 70 * (deneme + 1)));
        }
      }
      throw sonHata;
    });

  const benimBekleyisim = benimSiram.catch(() => {});
  kuyruklar.set(anahtar2, benimBekleyisim);
  benimBekleyisim.then(() => {
    if (kuyruklar.get(anahtar2) === benimBekleyisim) kuyruklar.delete(anahtar2);
  });

  return benimSiram;
}
