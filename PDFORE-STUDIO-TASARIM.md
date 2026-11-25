# PDFORE STUDIO — Dünya Standardı Tasarım Spesifikasyonu
### Sürüm: 2.0 (sıfırdan) · Durum: ONAY BEKLİYOR · Kod: YOK (önce tasarım)

> **Tasarım tezi:** Kullanıcı "Create PDF" butonuna bastığı anda ekranı bir **stüdyoya** dönüşmeli —
> Photoshop'un disiplini + Canva'nın sıcaklığı + Linear'in sakinliği + Figma'nın hassasiyeti.
> "Basit" yasak: her yüzeyde niyet, hiyerarşi ve zanaat hissedilecek. Ama abartı yok —
> her süsün bir işi olacak.

---

## 0. TEMEL İLKELER (tasarımı yöneten 5 madde)

1. **Koyu sahne, açık belge.** Arayüz koyu (stüdyo kromu), belge her zaman beyaz ve parlak.
   Göz önce içeriğe gider; araçlar kenarda kalır ama hiç kaybolmaz.
2. **Tek odak alanı, 3 sinyal kademesi.** (a) Belge → %60 alan, (b) Aktif araç → tek kırmızı vurgu,
   (c) Yardımcı paneller → sessiz gri. Asla iki öğe aynı şiddette parlamaz.
3. **Her panel bağlamsal.** Sağ panel seçili araca göre değişir; araç değişince panel **kayarak**
   (180ms, 8px yay) değil, **içerik yenilenerek** değişir — konum sabit, zihin yerinden oynamaz.
4. **Geri alınabilir her şey + görünür kayıt.** Undo/redo her zaman üst çubukta;
   otomatik kaydetme **üst çubukta yaşayan bir canlı gösterge** (nefes alan yeşil nokta + son kayıt saati).
5. **Detaylar konuşur.** 1px kenarlıklar, 2px odak halkaları, 120–240ms geçişler,
   gölge yerine **katmanlı derinlik** (3 kademeli: yok / lift / float).

---

## 1. EKRAN MİMARİSİ (masaüstü ≥1280px)

```
┌─────────────────────────────────────────────────────────────────────────┐
│ A. ÜST ÇUBUK (56px, koyu, sticky)                                       │
│  [P marka] │ Dosya adı ✎ │ ● Saved 14:32 │ 3 sayfa │ ↩ ↪ │ ⬇ Create PDF│
├──────┬──────────────────────────────┬───────────────────────────────────┤
│ B.   │ C. ÇALIŞMA ALANI             │ D. BAĞLAMSAL PANEL (300px,       │
│ SOL  │    (esnek, nötr zemin        │    açık gri, kayar içeriğe sahip) │
│ RAY  │    #11141c → belge ortada)   │                                   │
│ 72px │                              │  Başlık + kısa açıklama           │
│      │  ┌───────────────────────┐   │  ─────────────────────────        │
│ 📄   │  │ BEYAZ BELGE (A4)      │   │  [araç içeriği — aşağıda 6 panel]│
│ ✏️   │  │ gölgeli, köşeleri     │   │                                   │
│ 🖼️   │  │ hafif yuvarlatılmış   │   │                                   │
│ ◼️   │  └───────────────────────┘   │                                   │
│ 🔲   │  [sayfa 1/3] mini sayfa      │                                   │
│ 🎨   │  gezgini (altta yüzen bar)   │                                   │
├──────┴──────────────────────────────┴───────────────────────────────────┤
│ E. ALT ÇUBUK (40px):  zoom slider %· Sığdır·100% │ Kelime/Sayfa │ Ölçü  │
└─────────────────────────────────────────────────────────────────────────┘
```

### A. ÜST ÇUBUK (56px)
- **Sol:** 28px kırmızı "P" marka + `PDFORE Studio` (13px, 600, harf aralığı 0.08em).
- **Dosya adı:** ortalanmış, inline düzenlenebilir (tıklayınca alt çizgi + imleç);
  Enter kaydeder, Esc iptal eder. Sağında **canlı kaydetme nefesi**:
  8px nokta yeşil (#22c55e) → 2.4s nefes animasyonu; kayıt sırasında turuncu (#f59e0b) "Saving…",
  bitince yeşil "Saved · 14:32" (3 sn sonra saate düşer).
- **Sağ:** geri/yinele (ikon, 32px, aktif değilse %40 opak) · sayfa rozeti (`3 sayfa`) ·
  **Create PDF** (kırmızı dolgulu, 36px h, 6px radius, gölge `0 4px 14px rgba(222,48,41,.35)`,
  hover'da yukarı 1px kalkar + gölge derinleşir) — sayfada **tek** kırmızı dolgu öğe.

### B. SOL RAY (72px, koyu `#0b0e14`)
- 6 araç: **Sayfalar · Metin · Görsel · Şekiller · Şablonlar · Ayarlar** (lucide ikonları, 20px).
- Her öğe: 48px kare, radius 10px; aktifte sol kenarda **3px kırmızı bar** + zemin `#1a1f2b`
  + ikon kırmızıya döner. Hover'da zemin `#151922` (120ms).
- İsim etiketleri **sadece aktif öğede** değil, hover'da tooltip olarak (sağdan 8px, 11px, koyu bulut).
- Altta: **Odak modu** düğmesi (tüm panelleri gizler, belgeyi tam ekran yapar — Ctrl+.).

### C. ÇALIŞMA ALANI
- Zemin: `#11141c` → merkeze doğru `#161a24` (yumuşak radyal vinyet — göz belgeye odaklanır).
- **Belge:** A4 (595×842pt), beyaz `#ffffff`, radius 4px, 2 kademeli gölge
  (`0 1px 2px rgba(0,0,0,.4), 0 12px 40px rgba(0,0,0,.35)`), kenarında 1px `#e5e7eb`.
- Sayfa araları 24px; sayfa numarası altında ince gri etiket (`1 / 3`).
- **Ölçüm cetveli** (isteğe bağlı, V kısayolu): üstte ve solda 16px cetvel, px/inç birim anahtarı;
  belge sürüklenirken cetvelde kırmızı kılavuz çizgisi.
- **Kılavuzlar & hizalama:** öğe sürüklenirken merkez/kenar hizalama çizgileri (kırmızı, 1px,
  mıknatıs hissi: 6px yakınsa yapışır + 1px titreme).
- **Mini sayfa gezgini** (altta yüzen, opak `#0b0e14` %92 + blur): A4 küçük resimleri yatay şerit,
  aktif sayfa kırmızı halkalı; sürükle-bırakla sıralama.

### D. BAĞLAMSAL PANEL (300px, açık `#f7f8fa`)
- Başlık (15px/600) + tek satır açıklama (12px, `#6b7280`).
- İçerik kaydırılabilir; başlık **yapışkan**.
- Açık panel, koyu ray ve koyu tuval arasında **orta kademe** — geçişi 1px `#e4e7ec` ayırıcı yapar.

### E. ALT ÇUBUK (40px, koyu)
- **Sol:** zoom: `−` · slider (160px) · `+` · `Sığdır` · `%53` (tabular-nums).
- **Ort:** `40 kelime · 1 sayfa` (12px, `#9aa3b2`).
- **Sağ:** birim okuyucu (belgenin o anki ölçüsü) + kısayol ipucu (`Ctrl+P yazdır`).

---

## 2. TASARIM SİSTEMİ (Token'lar)

### Renk
| Rol | Token | Değer |
|---|---|---|
| Sahne (arka plan) | `--stage` | `#11141c` |
| Krom (çubuk/ray) | `--chrome` | `#0b0e14` |
| Krom yükseltilmiş | `--chrome-2` | `#1a1f2b` |
| Marka (kırmızı) | `--brand` | `#de3029` |
| Marka hover | `--brand-h` | `#c92a24` |
| Belge | `--paper` | `#ffffff` |
| Panel zemini | `--panel` | `#f7f8fa` |
| Metin (koyu) | `--ink` | `#101828` |
| Metin (soluk) | `--ink-soft` | `#6b7280` |
| Kenarlık | `--line` | `#e4e7ec` |
| Başarı | `--ok` | `#22c55e` |
| Uyarı | `--warn` | `#f59e0b` |
| Odak halkası | `--focus` | `#3b82f6` (2px, 2px offset) |

### Tipografi
- **Arayüz:** Inter / system-ui. Ölçek: 11 / 12 / 13 / 15 / 18 / 24px.
- **Belge içi:** kullanıcı seçimi (varsayılan: Source Serif / Times ailesi başlık + Inter gövde
  şablonlara göre değişir).
- Sayılar her zaman `tabular-nums` (zoom %, sayfa no, sayaçlar).
- Harf aralığı: başlıklarda `-0.01em`, rozet/etiketlerde `+0.06em`.

### Boşluk & Radius
- 4px taban ızgara (4/8/12/16/24/32).
- Radius: küçük 6px · orta 10px · büyük 14px · belge 4px.
- Gölge 3 kademe: `lift` (küçük öğeler), `float` (panel/menü), `paper` (belge).

### Hareket
| Geçiş | Süre | Easing |
|---|---|---|
| Hover/durum | 120ms | ease-out |
| Panel içi değişimi | 180ms | `cubic-bezier(.2,.8,.2,1)` |
| Açılır menü | 160ms | ease-out + 4px yukarı kayma |
| Modal | 220ms | `cubic-bezier(.16,1,.3,1)` (yay) |
| Kaydetme nefesi | 2.4s | ease-in-out (sürekli) |
| Bildirim/toast | 260ms | yay, sağ alttan |

`prefers-reduced-motion`: tüm süreler 0.1ms'e düşer, nefes kapanır.

---

## 3. ÖZELLİK KATMANI (her özellik tasarım içinde tanımlı)

### 3.1 Şablon galerisi (açılışta — "cennet" anı)
- Sağ panel değil, **hoş geldin katmanı**: ilk açılışta tuval alanında 3×2 kart ızgarası
  (her kart A4 mini önizleme + isim + "Örnek" etiketi); belge alanı bulanık arka planda durur.
- Kart hover'ı: 1px kırmızı kenar + önizleme hafif yükselir (2px) + "Kullan →" rozeti.
- **Boş belge** seçeneği her zaman ilk kart (beyaz, + ikonu).
- 6 şablon: Mektup, Fatura, Özgeçmiş, Yapılacaklar, Broşür, Sertifika — her biri **gerçek**
  düzenli içerikle (sahte ama inandırıcı veri: "Acme Corp", "Invoice #2026-014").
- Sağ panelde kategori çipleri: **İş · Kişisel · Eğitim**.

### 3.2 Sayfa yönetimi
- Sol ray "Sayfalar" → panelde **dikey A4 küçük resimleri**: numaralar, süre sayfası yok.
- Sürükle-bırak sıralama; sağ tıkla: Çoğalt / Sil / Boş sayfa ekle.
- Sayfa ekleme animasyonu: yeni küçük resim 220ms yayla şeride düşer.
- Silme geri alınabilir (üst çubukta 5 sn "Geri al" toast'u).

### 3.3 Metin editörü (Google Docs derinliği)
- **Yazı tipi çubuğu** (belge başında yapışkan, 40px): font seçici (son kullanılanlar üstte),
  boyut (artan/değen çift yönlü), Kalın/İtalik/Altı çizili/Üstü çizili, renk (12 renk + palet),
  hizalama, liste, alıntı, **tablo**, bağlantı, **yatay çizgi**.
- Klavye kısayolları tam (Ctrl+B/I/U/Z/Y, Ctrl+K bağlantı, Ctrl+T tablo).
- **Yazma modu:** yazarken araç çubuğu yukarı kayar, boşluk 24px'e düşer (odak modu hissi).
- Stil menüsü: Paragraf / Başlık 1-3 / Alıntı / Kod — sadece görünür olanlar.
- Sürükle-bırak ile metin bloğu taşıma (Faz 2 derinliği).

### 3.4 Görsel editörü (Photoshop-mini)
- Yükleme alanı + Ctrl+V yapıştırma + sürükle-bırak.
- Seçim sonrası **bağlamsal panel** dönüşür: kırp (oran kilitleri), döndür, opaklık,
  kenarlık, **arka planı kaldırma** (basit threshold + köşe yumuşatma), filtreler
  (sıcaklık/kontrast/parlaklık/siyah-beyaz), köşe yuvarlama.
- Tuval üzerinde: köşe tutamakları (beyaz, 10px, 1px mavi kenar), döndürme kolu üstte.

### 3.5 Şekiller & çizim
- 8 temel şekil + serbest kalem (fırça, 2–24px, basınç hissi için hız tabanlı kalınlık).
- Her şekil: dolgu/kenarlık/şeffaflık/ köşe yarıçapı panelde.
- Renk paleti: marka paleti + son kullanılanlar + HEX girişi.

### 3.6 Üretkenlik araçları (fark yaratanlar)
- **QR kod üretici:** metin/URL → anlık SVG QR (panelde canlı önizleme).
- **İmza:** çizim alanı (fare/dokunmatik) + kaydet → belgeye yapıştırılır.
- **Form alanları:** metin kutusu / onay kutusu / imza kutusu etiketli, yazdırmada dolu alanlar.
- **PDF içe aktarma:** mevcut PDF'i sayfalara bölerek belgeye kat (okuma + sayfa seçimi).

### 3.7 Çıktı (kalite = güven)
- **Create PDF** tıklanınca: 3 adımlı zarif ilerleme (Derleniyor → Sayfalar → Tamamlandı),
  ardından paylaşım sayfası: Önizle · İndir · Kopyala bağlantısı.
- Vektör metin + font gömme (okunabilir, seçilebilir metin — "kalite" sözü).

---

## 4. BOŞ DURUMLAR & İPUÇLARI
- İlk açılış: şablon hoş geldin katmanı (yukarıda).
- Panellerin boş durumları: ikon + tek cümle + kısayol önerisi.
- Klavye kısayol sayfası: `?` tuşu → koyu bulut overlay, kategorili liste.
- İlk kez gelen kullanıcıya: 3 baloncuklu tur (üst çubuk → sol ray → Create PDF), atlanabilir.

## 5. ERİŞİLEBİLİRLİK & PERFORMANS
- Tüm etkileşimli öğelerde görünür odak halkası, aria-label, 44px dokunma hedefi (mobil).
- Kontrast: koyu krom üzerinde metin ≥ 7:1, panel metni ≥ 4.5:1.
- Bütçe: ilk boyama < 1.2s, panel geçişi 60fps, belge yazma input gecikmesi < 16ms.

## 6. MOBİL / TABLET (768px altı)
- Üst çubuk + **alt sekme çubuğu** (Yaz · Önizle · Araçlar) + tam ekran tuval.
- Sağ panel alttan çekmece (yukarı kayar, %88 yükseklik, sürükle ile kapatma).
- Zoom: çift dokunma ile %100, iki parmakla kaydırma.

---

## ONAY SORUSU
Bu tasarım onaylanırsa **eski Faz 1 kodu tamamen kaldırılır** ve bu spesifikasyona göre
sıfırdan yazılır (faz faz, her fazda test + kanıt + ekran görüntüsü).
