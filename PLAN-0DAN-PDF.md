# 📄 "0'DAN PDF OLUŞTURUCU" — DÜNYA ARAŞTIRMASI + ADIM ADIM PLAN

> **📌 FAZ0 DURUM (2026-11-11): TAMAMLANDI → [FAZ0-RAPOR.md](FAZ0-RAPOR.md)**
> Spike A ✅ (TipTap + print pipeline kanıtlandı: A4 çok sayfa, vektör PDF, metin seçilebilir, font gömülü) · Spike B ✅ (x2t.wasm:34,5 MB dönüştürücü /668 MB tam editör, AGPL → MVP'de gerekli değil) · **MVP motoru kararı: print pipeline**

> Tarih: 2026-11-11 | Kaynak: canlı web araştırması (aşağıda URL'ler) | Kanıt temelli, varsayım işaretsiz.
> Fikir sahibi: kullanıcı. Vizyon: **"Word ekranı açılır ama birebir Word'ün en gelişmiş özellikleri, sunucu donanımı yok, Word+Excel tam hazırlanır ama çıktı sadece PDF olur."**

---

## 1. DÜNYA ARAŞTIRMASI (RAKİP HARİTASI)

### Kategori A — "0'dan PDF oluşturucu" (bizim doğrudan alanımız)
| Ürün | Ücretsiz? | Sunucu? | Tarz | Not (kanıt) |
|---|---|---|---|---|
| **PDFit** (pdfit.tn/create) | ✅ limitsiz, hesap yok, watermark yok | ❌ tam tarayıcı-içi | Canvas/sürükle-bırak: metin, görsel, SVG, tablo,12 grafik tipi | **En güçlü rakip.** Ama "belge yazımı" değil "sayfa tasarımı" — Word akışı yok |
| **ihatepdf.cv/create-pdf** | ✅ ücretsiz, watermark yok, upload yok | ❌ tarayıcı-içi | **Zengin metin editörü → PDF** (en yakınız) | Basit: başlık/biçim/görsel; Excel yok, şablon az |
| **oxygenpdf** | ✅ | ❌ tarayıcı-içi | Boş sayfa +8 şablon (fatura, planlayıcı...) + HTML→PDF | Şablonlu, kısa belgeler |
| **EdiPDF** | ✅ sınırsız | ❌ tarayıcı-içi | Boş canvas + düzenleme + birleştirme | Canvas tarzı |
| **RaptorPDF** | ⚠️ ücretsiz başlangıç, Pro = sınırsız indirme | ❌ tarayıcı-içi | Boş sayfa → metin/görsel/şekil | Canvas tarzı |
| **PDF2Go / PDF Guru / usepdf / i2PDF / LightPDF** | ⚠️ kısmi | ✅ sunucu (upload) | "Boş sayfayla başla" editörü | Kendileri diyor: "uzun metni word processor'da yaz" → **tam da boşluk bu** |
| **Soda PDF** | ⚠️ "From Blank" ücretsiz, gerisi paralı | ✅ | Word'e benzeyen arayüz | Klasik freemium |
| **Canva** | ⚠️ free tier sınırlı | ✅ | Tasarım odaklı (1M+ şablon) | Belge değil tasarım |
| **pdfFiller / PDFAid** | ❌ ($10/4hafta vb.) | ✅ | Şablon + form | Para odaklı |

### Kategori B — "Düzenleyici + limit" (kullanıcının kızdığı tablo)
| Ürün | Ücretsiz limit | Fiyat |
|---|---|---|
| **Sejda** | **3 görev/saat**,50MB,200 sayfa | Pro aylık |
| **PDF Candy** | saatlik/sayfa limiti,50MB | $6/ay, yıllık $4/ay, lifetime $99 |
| **Smallpdf** | günlük görev sınırı | ~$10/ay |
| **iLovePDF** | sınırlı işleme | Premium $5/ay yıllık ($60/yıl), aylık $9 |
| **Foxit** |14 gün deneme | $10.99/ay |
| **DocFly** | **3 indirme/ay** | abonelik |

### Kategori C — "Word/Excel tarayıcıda" (teknoloji + rakip)
| Ürün | Sunucu? | PDF? | Lisans/Not |
|---|---|---|---|
| Google Docs / Word for web | ✅ upload + hesap | ✅ | Büyük ama gizlilik + hesap zorunlu |
| **ONLYOFFICE** (resmi) | ✅ Document Server | ✅ tam PDF/PDF-A | AGPL, sunucu kurulumu gerekir |
| **ONLYOFFICE-WASM projeleri** (wasmtools/office-web, sok-o/officesuite, fernfei/OnlyofficePersonal, edit.chaxus.com) | ❌ **tamamen tarayıcı, sunucu yok** | ✅ DOCX/XLSX/PPTX↔PDF | **Kanıtlı yol:** x2t.wasm ~36MB, ilk açılışta indiriliyor + Cache API. **AGPL-3.0** (Section7: logo şartı) |
| **CryptPad** (Fransa) | sunucu var ama **E2E şifreli**, tarayıcıda OnlyOffice editörü | ✅ XLSX/DOCX→PDF | Açık kaynak, hesapsız kullanılabilir |
| **VibeOffice** | ❌ tam tarayıcı | ✅ DOCX→PDF | **Apache-2.0** — en rahat lisans |
| **Univer** (Luckysheet'in halefi) | ❌ tarayıcıda çalışır | ✅ PDF editörü + dışa aktarma | Luckysheet MIT'ti; Univer çekirdek açık kaynak, pro özellikler (xlsx dönüşüm backend'i) paralı — **lisans doğrulanacak** |
| Stirling PDF (TechRepublic2026 listesi) | self-hosted / yerel | ✅ | Yerel düzenleme limitsiz ama kurulum/CLI tarafı |

### 🔍 BOŞLUK ANALİZİ (iddiamızın doğrulanması/sekmesi)
Kullanıcının "dünyada0'dan PDF sitesi yok" iddiası **kısmen doğru**: canvas tarzı birkaç küçük oyuncu var (PDFit, EdiPDF, oxygenpdf...) ama **hiçbiri şu kombinasyonu yapmıyor:**

> **Akışkan metin (Word gibi uzun belge yazımı) + Excel tablosu/formül + tek çıktı PDF + sınırsız ücretsiz + hesap yok + sunucu yok (dosya cihazdan çıkmıyor)**

- Büyük oyuncular (Google/Word): hesap + upload + sunucu → gizlilik karşıtı.
- PDF editörleri: limitli/paralı (Sejda3/saat, PDF Candy $6/ay...).
- "0'dan" küçük oyuncular: **canvas/sürükle-bırak** → uzun rapor/contract/ödev yazımı berbat; kendileri bile "uzun metni word processor'da yazın" diyor (PDF2Go).
- Sunucusuz tam ofis (ONLYOFFICE-WASM, VibeOffice) **yeni yeni çıktı** ve hiçbiri "PDF-öncelikli pdfore ürünü" olarak paketlenmedi.

**Sonuç: boşluk gerçek ama "ilk" değiliz — kazanan, "Word-seviyesi akış + limitsiz + gizli" paketini yapan olacak.**

---

## 2. TEKNOLOJİ ARAŞTIRMASI (kanıtlı seçenekler)

### PDF çıkışı — EN KRİTİK KARAR (kalite burada belirleniyor)
| Yol | Kalite | Doğrudan indirme? | Maliyet | Not |
|---|---|---|---|---|
| **(a) Print pipeline** (`window.print` + `@page` CSS) | ✅ vektör, metin seçilebilir, font gömülü | ⚠️ "PDF olarak kaydet" diyaloğu | ~0 | En hızlı MVP; kullanıcı "İndir" beklentisine alıştırılmalı |
| **(b) html2canvas + jsPDF/html2pdf.js** | ❌ **raster** (metin seçilemez, bulanık, büyük dosya) | ✅ | düşük | Uzun vadede itibar riski — **önerilmez** |
| **(c) pdfmake / pdf-lib + kendi layout** | ✅ vektör tam kontrol | ✅ | **çok yüksek** — pagination/akış motorunu sıfırdan yazmak (aylarca iş) | Word akışını kendin yazmak demek |
| **(d) ONLYOFFICE x2t.wasm** | ✅✅ gerçek Word sadakati (DOCX↔PDF aynı motor) | ✅ | orta: ~36MB wasm (ilk indirme, sonra cache) | **Kanıtlı:** cryptpad/onlyoffice-x2t-wasm (CryptPad üretimi), wasmtools/office-web, sok-o/officesuite. **AGPL** şartları |
| (e) VibeOffice tarzı kendi motor | ✅ | ✅ | yüksek | Apache-2.0 ama proje genç |

### Editör çekirdekleri
- **Word kısmı:** TipTap / ProseMirror (MIT, React ile pdfore'a doğal uyum), Lexical (MIT). Tam Word sadakati istenirse ONLYOFFICE sdkjs (AGPL, ağır).
- **Excel kısmı:** **Univer** (tarayıcıda10M hücre,500+ fonksiyon, açık kaynak çekirdek; Luckysheet bakımsız → Univer), Alternatif: Handsontable (grid hızlı ama formül motoru paralı).
- **Gizlilik/altyapı:** her şey client-side → sunucu maliyeti ~0, "dosyan hiç sunucuya gitmiyor" pazarlama silahı. pdfore'un mevcut pdf.js + worker + canvas/LRU deneyimi doğrudan kullanılır.

### Lisans riskleri (Faz0'da kesinleşecek)
- ONLYOFFICE bileşenleri: **AGPL-3.0** (ek madde7: orijinal logo korunacak) → kaynak paylaşımı yükümlülüğü.
- TipTap/ProseMirror/Lexical/Luckysheet: MIT ✅
- Univer: çekirdek açık kaynak / pro paketler ücretli → **doğrulanacak**
- VibeOffice: Apache-2.0 ✅

---

## 3. ADIM ADIM PLAN

### FAZ0 — DOĞRULAMA (3-5 gün, kod yazmadan)
1. **Rakip turu (bizzat dene):** PDFit, ihatepdf, oxygenpdf, EdiPDF, RaptorPDF → "Word gibi uzun belge yazılıyor mu?" sorusuna cevap (beklenti: hayır).
2. **2 teknoloji spike'ı:**
   - Spike A: TipTap editör + print-pipeline → A4 çok sayfalı önizleme + PDF çıktısı (metin seçilebilir mi, sayfa kırılımı doğru mu?).
   - Spike B: ONLYOFFICE-WASM embed denemesi (boyut/hız/mobil) → "birebir Word" vaadini karşılıyor mu?
3. **Lisans kararı:** AGPL kabul edilebilir mi? (kabul edilirse kaynak paylaşımı + logo şartı) — yoksa VibeOffice/Apache ya da TipTap+print yolu.
4. **Karar noktası:** MVP PDF motoru = (a) print-pipeline (hızlı) mi, (d) x2t.wasm (kaliteli) mi → ikisi de hibrit olabilir: MVP (a), v2 (d).

### FAZ1 — MVP: "Create PDF" (2-3 hafta)
- pdfore.com'a yeni araç: **Boş A4 → Word-seviyesi zengin metin → PDF indir.**
- Özellikler: A4/Letter + kenar boşluğu, başlık/paragraf/liste/tablо/görsel, stil şeridi, **çok sayfalı canlı önizleme**, watermark yok, hesap yok, **sınırsız**, tamamen tarayıcıda.
- Çıkış: Faz0 kararına göre doğrudan indirme (x2t) veya print-pipeline.
- pdfore entegrasyonu: araç listesi + navbar, sitemap.xml, **TR/EN/ES meta stratejisi** (EN'deki45'lik strateji aynen uygulanır), JSON-LD,404 alias altyapısı.

### FAZ2 — Excel modülü (2 hafta)
- Tarayıcıda tablo/formül editörü (Univer) → **çalışan Excel sayfası yaz → tek tıkla PDF tablo.**
- Farklılaştırma cümlesi: "Excel'i indirmeden yaz, PDF olarak indir."

### FAZ3 — Şablon kütüphanesi (2-3 hafta) — SEO trafiği motoru
- Fatura, CV, sözleşme, dilekçe, resmi yazı, ödev/rapor, toplantı notu... (oxygenpdf'in8 şablonu var → biz50+ hedefi).
- Her şablon = ayrı indexlenebilir sayfa + anahtar kelime ("ücretsiz fatura oluştur PDF" vb.).

### FAZ4 — İleri özellikler (2-4 hafta)
- İçindekiler + otomatik sayfa numarası, imza alanı, doldurulabilir form alanları (AcroForm), PDF/A, DOCX'e aç (içe aktarma: x2t varsa bedava).

### FAZ5 — Monetizasyon (MVP'den sonra, düşük öncelik)
- **Ücretsiz+sınırsız çekirdek DAHİ kalmalı** (ana satış bu).
- Gelir: isteğe bağlı bulut yedek (hesap), AI özellik (özet/düzenleme), imza/kurumsal paket. Reklam son çare.

### RİSKLER
1. **Kalite beklentisi:** "birebir Word" zor — x2t.wasm yoksa bu vaat yapılmayacak (pazarlama dili buna göre).
2. **36MB wasm ilk yükleme** → progress bar + Cache API (kanıtlanmış).
3. **Mobil düzenleme UX** → en zor kısım, erken test.
4. **AGPL** → hukuki/teknik yükümlülük, Faz0'da karar.
5. **SEO:** "create pdf" gibi kelimelerde rakipler güçlü → şablon sayfaları + mevcut pdfore otoritesi ile girilecek.

### SIRADAKİ AKSİYON
Kullanıcı onayı → **Faz0 spike'ları** (Spike A: TipTap+print, Spike B: OnlyOffice-WASM) → motor kararı → Faz1 MVP.
