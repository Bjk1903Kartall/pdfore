# SEO ve Meta Etiket Yönetim Paneli - Geliştirme Planı

Bu belge, **PDFore** üzerinde her sayfanın (Araçlar ve Statik Sayfalar) `Meta Etiketleri (Sosyal Medya, Twitter, Open Graph dahil)`, `Google Zengin Şemaları (JSON-LD Schemas)` ve `SEO Makalelerinin` herhangi bir harici veri tabanına ihtiyaç duyulmaksızın, doğrudan web arayüzünden seçilen dile göre yönetilebilmesi için hazırlanan kapsamlı uygulama planıdır.

---

## 🚀 1. YAPILAN ANALİZ VE BULGULAR

1. **Pre-Render (Ön-Derleme) Süreci ve 87 Sayfa Meselesi:**
   - Projenin `pre-render.cjs` dosyası incelendi.
   - Sistemde 3 dil faal durumdadır (`tr`, `en`, `es`).
   - Her dilde tanımlı tam **29 adet dinamik PDF aracı** bulunmaktadır.
   - Ön-derleme motorunda: **29 araç × 3 dil = 87 sayfa** dinamik araç sayfası oluşturulur. Konsolda (CMD) yazan `87` sayısı, diller arası toplam dinamik araç sayfası sayısını birebir temsil etmektedir.
   - Bu araçların dışında kalan evrak sayfaları (Ana sayfa + 9 adet statik sayfa × 3 dil = 30 genel sayfa) ayrıca derlenmektedir. `87` sayısı her birinin hatasız çalıştığını ve tam 29 aracın 3 dilde de başarıyla render edildiğini doğrular.

2. **Mevcut SEO Yapısı ve Zorluklar:**
   - Mevcut durumda SEO başlıkları, açıklamaları, anahtar kelimeleri, og:image yolları, Twitter kartları, Google Şemaları (FAQ, etc.) ve SEO makaleleri doğrudan `/src/locales/[dil]/translation.json` içindedir.
   - JSON dosyalarını elle düzenlemek son derece yorucudur; parantez kaçırma, şema syntax hatası yapma veya yanlışlıkla başka dillere ait satırları bozma riski yüksektir.

---

## 🎯 2. KULLANICI TALEPLERİ (NE ANLADIK?)

* **Veri Tabanına İhtiyaç Yok:** Herhangi bir database (PostgreSQL/MongoDB vb.) kullanılmayacak. Değişiklikler doğrudan dillerin `translation.json` dosyalarına mühürlenecek.
* **Kolay Dil ve Sayfa Seçimi:** Yönetim ekranında bir açılır menüden önce dil (TR, EN, ES vb.), ardından o dildeki sayfalar (Ana Sayfa, PDF Birleştirme, PDF Sıkıştırma vb.) seçilecek.
* **Tam Kontrollü Meta Etiket Editörü:** Seçilen sayfanın:
  - `Title`, `Description`, `Keywords` alanları,
  - Twitter Card türü ve `twitter:image`, `twitter:title`, `twitter:description` meta verileri,
  - Open Graph (`og:title`, `og:description`, `og:image`, `og:type`) etiketleri,
  tamamen manuel girdilere açık olacak.
* **Akordeon Formatında SEO Makale Düzenleyici:** Sayfanın altında yer alan zengin içerikli makale/SSS yazıları bölümler halinde bir akordeon veya sekme sisteminde kolayca düzenlenebilecek.
* **Zengin Şema (Schema) Yönetimi:** İlgili sayfaya bağlı tüm `ld+json` şemaları temiz bir editör arayüzünde görülecek, hatasız güncellenebilecek.
* **"Onayla ve Kaydet" Mekanizması:** Kaydet butonuna tıklandığında, sunucuya istek gidecek, sunucu ilgili `translation.json` dosyasını bulup güncelleyecek ve bir sonraki build işleminde ön-derleme doğrudan yeni SEO değerleriyle tamamlanacak.
* **Kesinlikle Hiçbir Şeyi Bozmamak:** PDF birleştirme, sanal workspace, QR sistemi ve 300 DPI standartları gibi kritik bölümlere zarar verilmeyecek.

---

## 🛠️ 3. SİSTEMİN NASIL YAPILACAĞI (TEKNİK ADIMLAR)

Teknik mimari, **Express (API)** ve **React (Admin Panel)** katmanlarını kullanarak dosyaları güvenli bir şekilde güncelleyecek şekilde tasarlanmıştır.

### Adım 1: Sunucu Tarafı Güvenli API Geliştirme (`server.ts`)
`server.ts` dosyasına yeni bir kontrol mekanizması ekleyerek JSON dosyalarını okuyan ve yazan güvenli API uç noktaları oluşturulacak:
1. `GET /api/seo/locales`: Klasörden aktif dilleri (`tr`, `en`, `es`, `it`, `fr` vb.) listeler.
2. `GET /api/seo/data/:lang/:page`: Belirtilen dil dosyasını açar ve o sayfaya ait Meta, Schema ve SEO Makalelerini çekip temiz bir şemada döner.
3. `POST /api/seo/save`: Gelen güncellemeleri alır, asıl JSON dosyasının yedeğini (`.bak` veya `.tmp`) alır, verileri yazar, JSON formatının bütünlüğünü korur.
4. Sunucu taraflı bu işlemler, istemciye (tarayıcıya) hiçbir API Anahtarı sızıntısı vermeyecek şekilde tasarlanır.

### Adım 2: Yönetim Arayüzü Oluşturma (`views/SeoDashboard.tsx` veya `views/Workspace.tsx` içi)
Kolay erişilebilir, ancak yetkisiz kişilerin doğrudan görmeyeceği bir SEO Kontrol Paneli inşa edilecek:
* Bir üst seçim barı: **[Dil Seçin]** (Örn: `tr`) ➔ **[Sayfa/Araç Seçin]** (Örn: `PDF Sıkıştırma - pdf-compress`).
* **Meta Kartları Grubu (Grid Layout):**
  - **Arama Motorları Görünümü (SEO):** Title, Description, Keywords.
  - **Open Graph Görünümü (Facebook/LinkedIn):** `og:title`, `og:description`, `og:image`.
  - **Twitter Görünümü:** `twitter:title`, `twitter:description`, `twitter:image`, `twitter:card`.
* **Google Schema (Zengin Şema) Düzenleyici:** JSON-LD şemalarını doğrulamak için renklendirilmiş metin alanı (textarea) veya yapısal giriş kutuları.
* **Akordeon SEO Yazı Editörü:** Sayfadaki `seoArticle` HTML veya Markdown içeriğini bölerek, her alt başlık adımını bir akordeondan düzenleme imkanı.
* **Yedekli Kaydetme Butonu:** İndis bozulmalarına karşı korumalı kayıt altyapısı.

### Adım 3: Entegrasyon ve Koruma Testi
* Entegrasyon tamamlandığında, `npm run build` komutu çalıştırılarak ön-derleyicide `87 sayfa ve statik sayfaların` güncellenen SEO değerleriyle hatasız render edildiği (300 DPI kalitesiyle) doğrulanacaktır.
* Hiçbir `PDF Birleştirme`, `QR Çoklu Yükleme` ya da `DPI/Metadatalama` fonksiyonuna dokunulmayarak güvenlik mühürleri tam korunacaktır.

---

## 📝 4. ONAY SÜRECİ VE KURALLAR

`AGENTS.md` kurallarımız gereğince, **Kullanıcı bu planı onaylamadan kod yazılması ve kod üzerinde değişiklik uygulanması KESİNLİKLE YASAKTIR.**

Lütfen aşağıdaki seçeneklerden birini belirterek onayınızı veriniz:
1. **"Onaylıyorum, kod geliştirmelerine başla"** ➔ Bu durumda hemen sunucu API'lerini ve arayüzü yazmaya başlayacağız.
2. **"Şu detayı da plana ekle / burayı değiştir"** ➔ Plana istediğiniz eklentileri dahil edip güncelleyeceğiz.
