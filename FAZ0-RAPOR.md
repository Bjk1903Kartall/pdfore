# 🧪 FAZ0 KANIT RAPORU — Spike A (TipTap + Print Pipeline) & Spike B (x2t.wasm)

> Tarih: 2026-11-11 | Prototip: `C:\Users\grkmz\Desktop\FAZ0-pdf-prototip\` | pdfore motoruna DOKUNULMADI.
> Test sunucusu: `http://localhost:4175/` (çalışıyor, `npm run preview`)
> Tüm loglar: `C:\Users\grkmz\AppData\Local\Temp\opencode\faz0-*`

---

## 🟢 SPIKE A — SONUÇ: BAŞARILI. MVP PDF motoru = print pipeline.

### Kurulum & Build (kanıt)
| Kontrol | Sonuç |
|---|---|
| Ortam | node v24.15.0, npm 11.12.1, vite 8.3.7, **TipTap 3.33.1** |
| `npm install` | EXIT:0, npm error:0 |
| `npm run build` | **EXIT:0, error:0**,56 modül,99ms |
| Bundle | `index-BZILt-Fk.js`454 KB (gzip144 KB) + CSS4.6 KB |
| Bağımlılıklar | sadece TipTap çekirdeği + vite (MIT) — **hiçbir ek ağır motor yok** |

### Canlı tarayıcı testi (localhost:4175)
| Test | Sonuç |
|---|---|
| Konsol | **0 hata,0 uyarı** |
| İlk yükleme | `ready:true`, **4 sayfa**, ölçü kabı4 host, sayfa numaraları `1 / 4 … 4 / 4` |
| **Canlı yeniden bölme** |8 paragraf eklendi → **4 →5 sayfa**, sayaç "5 sayfa", numaralar `1 / 5 … 5 / 5` sıralı |
| Araç çubuğu | H2 tıklama → `data-active="true"` (biçim durumu senkron) |
| **Metin seçilebilirlik** | Range+Selection ile önizlemeden "Hazırlayan:" seçildi ✓ (`user-select: auto`) |
| **İçerik kaybı ölçümü** | editör DOM metni **6770** = önizleme metni **6770** → **kayıp:0** (`getText()` farkı328 = blok ayracı `\n\n`, metin değil) |
| Ölçüm tutarlılığı | editör üst blok33 = ölçü kabı33 = önizleme33 (eksik blok:0) |

### Gerçek PDF çıktısı (Chrome headless `--print-to-pdf`)
| Kontrol | Sonuç |
|---|---|
| Üretim | EXIT:0, **`spike-a.pdf`115.995 bayt**, `%PDF-1.4` |
| **Sayfa sayısı** | pdf.js: **4 sayfa** = tarayıcı önizlemesiyle **birebir** |
| **Sayfa ölçüsü** | **595.0 ×841.9 pt = A4** (standart595.3×841.9; Chrome mm yuvarlaması0.3pt) |
| **Metin (vektör kanıtı)** | pdf.js çıkardı: sayfa başına2815 /2218 /996 /1043 = **toplam7072 karakter** → metin **seçilebilir, aranabilir** |
| İşaretler | "Proje Teklif Belgesi"✓, "Uygulama Planı Tablosu"✓, "Sonuç"✓, "metin seçilebilir"✓ |
| **Font gömme** | pdf-lib: **subset fontlar PDF içinde** — `AAAAAA+SegoeUI-Bold`, `BAAAAA+…`, `CAAAAA+SegoeUI`, `EAAAAA+SegoeUI-Italic` |
| **Grafik (görsel) PDF'te** | sayfa3 renk izi: **`#22c55e` `#8b5cf6` `#3b82f6` `#f8fafc`** → SVG grafik vektörel çizildi (raster değil) |
| Ekran görüntüleri | `spike-a-ekran.png`1680×950 (188 KB), `spike-a-tam.png`1680×4400 (568 KB) —4 sayfa + renkli grafik görünüyor |

### 🔴 Bulunan2 bug → kök nedeni kanıtlanıp düzeltildi (test raporunun değeri burada)

**Bug1 — TipTap görselleri yutuyordu.**
- Kanıt: `editor.getHTML()` içinde `<img` **0**, `data:image` **0**; canlı ekleme de reddedildi (`imgCount:0`).
- Kök neden: `@tiptap/extension-image` v3 varsayılanı **`allowBase64:false`** → parse kuralı `img[src]:not([src^="data:"])` (paket kaynağı `dist/index.js:38` ile kanıtlandı).
- Düzeltme: `Image.configure({ allowBase64: true })` → görsel hem düzenleyici hem önizlemede (640×260) ✓.

**Bug2 — Görsel yüklenmeden sayfa bölünüyordu → içerik kırpılıyordu.**
- Kanıt: ilk PDF'de metin **7018 →6630 karakter** (**388 karakter kayıp**); `overflow:hidden` + erken ölçüm (görsel yüksekliği0) nedeniyle.
- Düzeltme: `paginate()` içinde **görsel yükleme kilidi** — ölçü kabındaki tüm `img.complete` olana kadar bölme sonuçlanmaz; token'lı (eski dinleyiciler geçersiz), önizleme görselleri için ikinci sigorta turu.
- Doğrulama: PDF metni **7072 karakter** (kayıp0), tarayıcıda `domVsPreview=0`, sayfalar sınırın altında (taşma −16/−160/−51/−639 px).

### Spike A teknik notları (MVP'ye taşınacak)
- Sayfa ölçüsü: A4210×297mm, kenar20mm, içerik170×257mm (px karşılığı642.5×971.3).
- Blok tabanlı bölme: üst düzey düğümler (p/h1/h2/ul/table/blockquote/img) tek parça taşınır; tablo satır ortasından bölünmez (bilinçli MVP sadeleştirmesi → Faz4).
- Düzenleyici kâğıdı da tam A4 genişliğinde → ekranda gördüğün kırılım çıktıda birebir aynı.
- Print CSS: `@page{size:A4;margin:0}` + `.page{break-after:page}` → tarayıcının yerleşim motoru = PDF motoru (metin vektörel, font subset'li, dosya116 KB).

---

## 🟡 SPIKE B — x2t.wasm (ONLYOFFICE): SERT SAYILARLA DEĞERLENDİRME

Kaynak: `wasmtools/office-web` (GitHub API dosya ölçümü,3603 dosya) + README'si; `cryptpad/onlyoffice-x2t-wasm` (191★, üretimde CryptPad).

| Varlık | Ölçüm |
|---|---|
| **Tam tarayıcı-içi ofis yığını (vendor)** | **667,6 MB** (3575 dosya; repo toplamı668,2 MB) |
| **x2t.wasm (dönüştürücü tek başına)** | **34,53 MB** (+ `.orig`34,52 MB) |
| Word editör JS'i (`word/sdk-all.js`) | **27,53 MB** (cell30,95 + slide27,01 MB ek olarak) |
| Fontlar (dönüştürme + görüntüleme) |16,36+16,01+14,10+10,05 MB … + `fonts.wasm`3,45 MB |
| PDF motoru | `drawingfile.wasm` **9,77 MB** + `drawingfile_ie.js`17,56 MB |
| İlk yükleme stratejisi (office-web) |36 MB wasm ilerleme çubuğuyla indirilir → **Cache API**'de saklanır, sonraki açılışlar anında |
| **Lisans** | **AGPL-3.0** — README açıkça: entegrasyon katmanı da "AGPL kodunun türevi" → kaynak paylaşım yükümlülüğü + ONLYOFFICE logosu korunacak (Section7) |
| Olgunluk | office-web: Playwright e2e testleri + `ghcr.io` hazır görüntü; cryptpad:36 fork, üretim kullanımı |

### Spike B kararı
1. **"Birebir Word editörü" vaadi = ~668 MB ilk yükleme** → mobilde ilk açılış felç olur; pahalı ve AGPL'li.
2. **Dönüştürme (DOCX→PDF) =34,5 MB wasm + fontlar** → makul, tek seferlik Cache API yükü; **yalnız DOCX içe aktarma için (Faz4)** değerlendirilir.
3. **MVP için gerekli DEĞİL** — Spike A, print-pipeline'ın vektör + seçilebilir metin + doğru A4 verdiğini kanıtladı.

---

## ✅ FAZ0 KARAR NOKTASI

| Karar | Sonuç |
|---|---|
| **MVP PDF motoru** | **(a) Print pipeline — KANITLANDI** (Spike A) |
| x2t.wasm | v2/Faz4 opsiyonu (DOCX içe aktarma); tam editör ayrı ürün kararı |
| Editör çekirdeği | TipTap3 (MIT,454 KB bundle) ✓ |
| Excel çekirdeği | Univer — **lisans doğrulaması Faz2 öncesi** (hâlâ açık) |
| Kalan Faz0 (opsiyonel) | Rakiplerin bizzat denemesi (PDFit/ihatepdf/oxygenpdf — "uzun belge yazılıyor mu?" turu) |

### Dosyalar
- Prototip: `C:\Users\grkmz\Desktop\FAZ0-pdf-prototip\` (src/main.js = motor, src/style.css = A4+print)
- Kanıt PDF: `FAZ0-pdf-prototip\spike-a.pdf` (115.995 bayt,4 sayfa,7072 karakter)
- Görüntüler: `spike-a-ekran.png`, `spike-a-tam.png`
- Loglar: `AppData\Local\Temp\opencode\faz0-install/build/preview/pdf-verify/pdf-debug3.txt`
