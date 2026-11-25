export function isIOS(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1);
}

export function isMobileDevice(): boolean {
  return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
    window.innerWidth <= 768;
}

// ─── triggerDownload: URL tabanlı indirme (değişmedi) ──────────────────────
// QrSession/Workspace sunucu URL'lerinde kullanılıyor; davranışı korunur.
export function triggerDownload(url: string, fileName: string): void {
  if (isIOS()) {
    // iOS Safari ve diğer tarayıcılarda popup engelleyiciyi (window.open) aşmak ve
    // doğrudan indirmeyi / önizlemeyi tetiklemek için en güvenli, yağ gibi akan yöntem.
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) document.body.removeChild(a);
    }, 200);
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) document.body.removeChild(a);
    }, 100);
  }
}

// ─── downloadBlob: BLOB İNDİRME (dünya standardı) ──────────────────────────
//
// DÖNÜŞ DEĞERİ: çağıran taraf geri bildirim verebilsin diye sonuç döner.
//   'saved'     → indirme başarıyla başlatıldı/kaydedildi
//   'cancelled' → kullanıcı açıkça iptal etti (hata DEĞİL)
//   'failed'    → indirme başlatılamadı (çağıran dürüstçe uyarı göstermeli)
//
// KATMANLAR:
//   PC (masaüstü): showSaveFilePicker birincil yol — DEĞİŞMEDİ.
//   Mobil/Tablet : picker HİÇ denenmez → klasik <a download>. Her basışta
//                  eski objectURL serbest + yenisi üretilir → 20 basış = 20
//                  indirme, bellek birikmez, "ölü buton" imkansız.
//   iOS          : blob indirmesinde target="_blank" YOK (önizleme sekmesi
//                  tuzağı), revoke geç (30sn) — yarım indirme riski sıfırlanır.
//   iOS + büyük  : (B2) service worker akışı — blob disk'e stream edilir,
//                  ikinci bellek kopyası oluşmaz. Herhangi bir adımda hata
//                  olursa sessizce B1'e (klasik) döner.
export type DownloadResult = 'saved' | 'cancelled' | 'failed';

// ─── URL yaşam döngüsü (module-level) ──────────────────────────────────────
// HER indirme kendi adresini alır ve kendi ömrünü yaşar. Kritik kural: yeni
// basış, eskinin adresini ASLA anında silmez. Android/iOS'ta indirme
// tarayıcının indirme kuyruğuna düşer; o sırada adresini silmek hattı
// bozar ve sonraki basışlar ölü kalır. Adresler bağımsız gecikmeli serbest
// bırakılır; en fazla MAX_LIVE_URL kadarı tutulur (bellek asla birikmez).
const REVOKE_DELAY_MS = 60_000; // indirmenin diske akıtılması için bol süre
const MAX_LIVE_URL = 20;        // eşzamanlı canlı adres üst sınırı
const ANCHOR_CLEANUP_MS = 60_000; // anchor, indirme kuyruğa alındıktan sonra kaldırılır
const _liveUrls = new Map<string, ReturnType<typeof setTimeout>>();

function _trackUrl(url: string): void {
  const timer = setTimeout(() => {
    _liveUrls.delete(url);
    try { URL.revokeObjectURL(url); } catch { /* yoksay */ }
  }, REVOKE_DELAY_MS);
  _liveUrls.set(url, timer);

  // Bellek sigortası: sınışı aşan en eski adresi serbest bırak.
  while (_liveUrls.size > MAX_LIVE_URL) {
    const oldest = _liveUrls.keys().next().value as string | undefined;
    if (oldest === undefined) break;
    const t = _liveUrls.get(oldest);
    if (t) clearTimeout(t);
    _liveUrls.delete(oldest);
    try { URL.revokeObjectURL(oldest); } catch { /* yoksay */ }
  }
}

// ─── B2: iOS service worker akışı (büyük dosyalar) ─────────────────────────
const SW_URL = '/__swdl/sw.js';
const SW_DL_PATH = '/__swdl/dl';
// Bu boyutun altındaki dosyalarda klasik yol (B1) zaten kusursuz; SW ek
// karmaşaya değmez. Üstünde SW akışı denenir.
const SW_SIZE_THRESHOLD = 256 * 1024 * 1024; // 256MB

async function _getDownloadSW(): Promise<ServiceWorker | null> {
  try {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    if (typeof window !== 'undefined' && window.isSecureContext === false) return null;
    const reg = await navigator.serviceWorker.register(SW_URL, { scope: '/__swdl/' });
    // DİKKAT: sayfa scope'u ('/') farklı olduğu için navigator.serviceWorker.ready
    // burada hiç resolve olmayabilir. Kaydın KENDİ active worker'ını bekleriz.
    if (reg.active) return reg.active;
    const worker = reg.installing || reg.waiting;
    if (!worker) return null;
    await new Promise<void>((resolve) => {
      if (worker.state === 'activated') { resolve(); return; }
      const onState = () => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', onState);
          resolve();
        }
      };
      worker.addEventListener('statechange', onState);
      // Güvenlik: asılı kalmasın.
      setTimeout(resolve, 4000);
    });
    return reg.active || null;
  } catch {
    return null;
  }
}

function _postToSW(worker: ServiceWorker, msg: any, timeoutMs = 8000): Promise<any> {
  return new Promise((resolve) => {
    try {
      const channel = new MessageChannel();
      let done = false;
      const t = setTimeout(() => { if (!done) { done = true; resolve(null); } }, timeoutMs);
      channel.port1.onmessage = (e) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve(e.data);
      };
      worker.postMessage(msg, [channel.port2]);
    } catch {
      resolve(null);
    }
  });
}

async function _downloadViaSW(blob: Blob, fileName: string): Promise<boolean> {
  const worker = await _getDownloadSW();
  if (!worker) return false;

  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const ack = await _postToSW(worker, { type: 'store', id, blob, name: fileName }, 12000);
  if (!ack || ack.ok !== true) return false;

  try {
    const a = document.createElement('a');
    // SW yanıtının Content-Disposition'ı indirmeyi yönetir; `download` özniteliği yok.
    a.href = `${SW_DL_PATH}?id=${encodeURIComponent(id)}`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) document.body.removeChild(a);
      // SW indirme anında kaydı zaten siliyor; bu, tetiklenmemişse temizlik.
      void _postToSW(worker, { type: 'delete', id }, 2000);
    }, 1000);
    return true;
  } catch {
    void _postToSW(worker, { type: 'delete', id }, 2000);
    return false;
  }
}

// ─── Klasik yol (B1): <a download> + takipli blob-URL ──────────────────────
// Her basış KENDİ anchor'unu üretir (FileSaver.js ile aynı, savaşta
// denenmiş yöntem). Anchor 60 sn DOM'da kalır, sonra silinir — Android
// Chrome indirmeyi kuyruğa alırken anchor'u görmek ister, erken silme
// indirmeyi düşürür. Anchor'lar asla yeniden kullanılmaz.
function _downloadClassic(blob: Blob, fileName: string): DownloadResult {
  try {
    const url = URL.createObjectURL(blob);
    _trackUrl(url);

    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.position = 'fixed';
    a.style.left = '0';
    a.style.top = '0';
    a.style.opacity = '0';
    a.style.pointerEvents = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, ANCHOR_CLEANUP_MS);
    return 'saved';
  } catch {
    return 'failed';
  }
}

export async function downloadBlob(blob: Blob, fileName: string): Promise<DownloadResult> {
  const w = window as any;
  const mobile = isMobileDevice();
  const ios = isIOS();

  // ── PC (masaüstü): picker birincil yol — mevcut davranış aynen korunur ──
  if (!mobile && typeof w.showSaveFilePicker === 'function') {
    const t0 = Date.now();
    try {
      const isZip = blob.type === 'application/zip' || blob.type === 'application/x-zip-compressed';
      const picker = await w.showSaveFilePicker({
        suggestedName: fileName,
        types: [{
          description: isZip ? 'ZIP arşivi' : 'PDF dosyası',
          accept: isZip ? { 'application/zip': ['.zip'] } : { 'application/pdf': ['.pdf'] },
        }],
      });
      const writable = await picker.createWritable();
      await blob.stream().pipeTo(writable);
      return 'saved';
    } catch (err: any) {
      // Kullanıcı seçim penceresini gerçekten açıp kapattıysa → iptal (hata değil).
      // Pencere HİÇ AÇILMADAN (<1.5 sn) AbortError/NotAllowedError/SecurityError
      // fırlatılıyorsa bu "engellenmiş picker"tır → sessizce iptal DEĞİL,
      // klasik indirmeye düş ki dosya gerçekten diske insin.
      const hizliRed = typeof t0 === 'number' && Date.now() - t0 < 1500;
      if (!hizliRed && err && (err.name === 'AbortError' || err.code === 2)) return 'cancelled';
      // Diğer hatalarda (ör. picker desteklenmiyor) fallback'e düş (aşağıda)
    }
  }

  // ── iOS + büyük dosya: B2 service worker akışı; hata olursa B1'e düşer ──
  if (ios && blob.size >= SW_SIZE_THRESHOLD) {
    try {
      const ok = await _downloadViaSW(blob, fileName);
      if (ok) return 'saved';
    } catch { /* B1'e düş */ }
  }

  // ── Mobil/Tablet (ve PC fallback): klasik yol ────────────────────────────
  return _downloadClassic(blob, fileName);
}
