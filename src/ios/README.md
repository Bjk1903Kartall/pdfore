# iOS RENDER SİSTEMİ — ÇALIŞAN SİSTEMİN iOS KİBİ

> **İlke:** Bu sistem, PC/telefon/tablet için çalışan mevcut sistemin **birebir
> aynısıdır** — aynı tier tablosu (S0–S5), aynı worker havuzu mantığı (SDM
> `workerCount`), aynı sticky docKey yönlendirme, aynı adaptif timeout
> (`12s + 150ms/MB`, tav. 60s), aynı `set-tier`/`memory-pressure` akışı, aynı
> `engineCore` işlem motoru. Tek fark: iOS'un kırık 3 halkası bu kipte tamir
> edilmiştir. Android/PC **aynı dosyaları, aynı davranışı** kullanır.

## Dosyalar

| Dosya | Görev |
|---|---|
| `src/ios/IosSystem.ts` | Merkez: `isIosDevice()` (SDM:191-194 ile aynı test), `initIosSystem()` (ana thread pdf.js → iOS bootstrap override), canlı rozet, K1/K2/timeout sayaçları |
| `src/ios/capabilities.ts` | API kapasite tespiti (OffscreenCanvas, createImageBitmap, resizeOptions probu) — rozette `OC:var/yok` olarak gösterilir |
| `src/workers/iosThumbWorker.ts` | Thumb worker'ı: ToolView protokolüne **birebir** uyumlu (`render`, `init-doc`, `get-num-pages`, `get-page-size`, `set-tier`, `memory-pressure`, `cleanup`), korumasız `OffscreenCanvas` YERİNE kapasite raporu + K1→K2 devri, 45s iş timeout, seri kuyruk, LRU doc-cache |
| `src/workers/iosEngineWorker.ts` | İşlem motoru kabuğu: `mobileEngineWorker`'ın birebir aynısı (aynı tier tablosu + gc) + pdf.js `workerSrc` → `/ios-worker-cap.js` (işlem butonu iOS'ta açılır) |
| `public/ios-worker-cap.js` | pdf.js bootstrap: polyfill + 2048px kap + **`WorkerMessageHandler` export** (sahte-worker yolu ömür boyu çalışır) |

## Aktivasyon Noktaları (yapılan tek dokunuşlar)

| Dosya | Değişiklik | Etki |
|---|---|---|
| `ToolView.tsx` | thumb havuzu: iOS'ta `iosThumbWorker` (create + onerror restart) | K1 — iOS resimleri worker'da |
| `ToolView.tsx` | motor havuzu: iOS'ta `iosEngineWorker` (create + restart) | İşlem butonu iOS'ta |
| `ToolView.tsx` | `initIosSystem()` efekti + render sayacı | pdf.js override + rozet |
| `MobileOptimizedGrid.tsx` | `initIosSystem()` efekti | Workspace sayfasında da override + rozet |
| `TabletOptimizedGrid.tsx` | `initIosSystem()` efekti | aynı |
| `Workspace.tsx` | motor: iOS'ta `iosEngineWorker` | Workspace işlem butonu |

**Değişmeyenler:** `mobileThumbWorker.ts`, `mobileEngineWorker.ts`,
`engineCore.ts`, `pdfjs.ts`, `pdf-worker-cap.js`, `SmartDeviceManager.ts`,
tier tabloları, grid render mantığı, kuyruklar, önbellekler — **hiçbiri
dokunulmadı.** iOS'ta eski worker'lar kullanılmaz; Android/PC'de iOS
dosyaları hiç yüklenmez (`isIosDevice()` false → tüm iOS yolları no-op).

## Garanti Zinciri (iOS)

```
K1  iosThumbWorker  → OffscreenCanvas+transfer VARSA (iOS 16.4+) zero-copy
K2  grid'in mevcut ana thread yolu (getSharedDoc → createImageBitmap)
    + pdf.js sahte-worker düzeltmesi (initIosSystem override)
K3  worker hiç cevap vermezse timeout → grid yedek yolu zaten devrede
    + rozette canlı hata sayacı (sessiz ölüm yok, gözle görülür)
```

- **Canlı tier:** ToolView:259-266 zaten SDM tier değişimini tüm thumb
  worker'lara `set-tier` ile yayınlar → iOS worker'ı da aynı akışta küçülür.
- **İşlem butonu:** `iosEngineWorker` aynı `engineCore`'ü çalıştırır; sadece
  pdf.js bootstrap'i iOS kipi → `numPages:0` ölümü yok.

## Test Rozeti (ekranda görünen işaret)

iOS cihazda sayfa açılır açılmaz **sol altta** yeşil rozet görünür:

```
🍎 iOS SİSTEMİ TANINDI
tier S4 · motor iOS×2 · thumb havuzu 3 · K1 12 · K2/düşüş 0 · timeout 0 · son 340ms · OC:var
```

- `K1` = worker'dan gelen resimler, `K2/düşüş` = ana thread yolu, `timeout` = cevapsız
- `OC:var/yok` = cihazın OffscreenCanvas durumu
- Rozete dokununca satır gizlenir/gösterilir
- **Android/PC'de rozet ASLA görünmez** (`isIosDevice()` false → mount yok)

## Test Matrisi (kabul kriteri)

| Cihaz | Beklenen |
|---|---|
| iPhone, iOS 15.x | rozet + `K1`/`K2` ile %100 resim |
| iPhone, iOS 16.0–16.3 | `OC:yok` → K2 ile %100 resim |
| iPhone, iOS 16.4–16.7 | `OC:var` → K1 ile %100 resim |
| iPhone, iOS 17 / 18+ | K1 ile %100 resim |
| iPad (tüm modeller) | aynı — kapasiteye göre K1/K2 |
| Mac (Safari/Chrome) | aynı sistem |
| Android telefon/tablet | **değişiklik yok** — rozet YOK, eski worker aynen |
| PC | **değişiklik yok** — rozet YOK |

Her testte: yüklenen **her PDF'in her sayfası** görünür, ilk resim ≤1.5sn,
kaydırmada donma/kasma yok, işlem butonu çalışır, konsolda sessiz hata yok.

## Build

```bash
npm install && npm run build
```
