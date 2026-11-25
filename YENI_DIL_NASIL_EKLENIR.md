# Yeni Bir Dil Nasıl Eklenir? (Örn: İspanyolca / es)

Mevcut sistemde kusursuz bir İngilizce (Default/Root `/`) ve Türkçe (Sanal Klasör `/tr`) mimarisine sahibiz. İleride 29 farklı motor ve dil daha eklenecekse, hiçbir kod yapısını bozmadan çok kolay bir şekilde yeni bir dil ekleyebilirsiniz.

Aşağıda adım adım "İspanyolca" (es) örneği üzerinden bu sürecin nasıl işlediği anlatılmaktadır.

## 1. Çeviri Dosyasını Oluşturun
`src/locales/es/translation.json` adında yeni bir klasör ve dosya oluşturun. İçerisini `en/translation.json` veya `tr/translation.json` kopyalayarak doldurun ve sadece metinleri İspanyolcaya çevirin. (JSON anahtarlarına veya değişken adlarına dokunmayın, sadece karşılık gelen değerleri çevirin).

## 2. i18n Ayarlarına Dili Kaydedin
`src/i18n.ts` dosyanızı açın ve aşağıdaki import ve resource eklemelerini yapın:

```typescript
import enTranslations from './locales/en/translation.json';
import trTranslations from './locales/tr/translation.json';
import esTranslations from './locales/es/translation.json'; // YENİ DİL EKLENİR

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: enTranslations },
      tr: { translation: trTranslations },
      es: { translation: esTranslations } // YENİ KAYIT
    },
    ...
```

## 3. Server (Sunucu) Yönlendirmesini (Geo/Redirection) Ayarlayın
İspanya'dan (`ES`) gelen kullanıcıları Google SEO ve Sanal Klasör uyumlu olan `/es` sanal dizinine otomatik yönlendirmek için `server.ts` içinde bulunan yönlendirme middleware kurallarını genişletin:

```typescript
    const country = req.headers['cf-ipcountry'] || req.headers['x-appengine-country'] || 'unknown';
    
    // API, static gibi yollar hariç bırakılmış durumda...

    // Türkçe için:
    if (country === 'TR' && url === '/') return res.redirect('/tr');
    
    // İspanyolca için:
    if (country === 'ES' && url === '/') return res.redirect('/es');
```

## 4. Frontend Router ve SEO Ayarlarına Algılatın
`src/App.tsx` dosyasında dil prefix ini (`/tr`, `/es` vb.) dinamik yakalamak için var olan kodu genişletin.

**a) URL Kontrolü (HandleUrlState fonkiyonu içinde):**
```typescript
      const path = window.location.pathname;
      const isTr = path.startsWith('/tr');
      const isEs = path.startsWith('/es'); // YENİ EKLENDİ

      // Prefix Belirleme
      let prefix = '';
      if (isTr) prefix = '/tr';
      if (isEs) prefix = '/es'; // YENİ EKLENDİ

      // Dile Göre Tetikleme
      if (isTr && i18n.language !== 'tr') {
        i18n.changeLanguage('tr');
      } else if (isEs && i18n.language !== 'es') {  // YENİ EKLENDİ
        i18n.changeLanguage('es');
      } else if (!isTr && !isEs && i18n.language !== 'en') {
        i18n.changeLanguage('en');
      }

      // Route state
      let cleanPath = path.replace(prefix, ''); // Dinamik olarak siliyor
```

**b) SEO Hreflang Tagları (`useEffect` içinde seo ayarları kısmında):**
Google'ın aklının karışmaması için hreflang link taglarına İspanyolca sanal dizinini tanıtın:

```typescript
    setLinkTag('alternate', 'en', `${baseUrl}${cleanPath}`);
    setLinkTag('alternate', 'tr', `${baseUrl}/tr${cleanPath}`);
    setLinkTag('alternate', 'es', `${baseUrl}/es${cleanPath}`); // İSPANYOLCA EKLENDİ
    setLinkTag('alternate', 'x-default', `${baseUrl}${cleanPath}`);
```

Bu kadar! Bu 4 basit adımla dilediğiniz kadar Sanal Dil Klasörü (Virtual Directory i18n Architecture) yaratabilirsiniz. 29 çeviri motoru için de Google en ufak bir hata ile karşılaşmayacaktır. Her dil kendi klasöründe özgün indekslenir ve site yapısı ASLA bozulmaz.

## 5. SEO Makale (seoArticle) ve Meta Etiketleri (Keywords, Description) Ayarları

Her dil için (örneğin `src/locales/tr/translation.json`, `en/translation.json`, `es/translation.json`) ayrı bir çeviri dosyası bulunmaktadır. İlgili aracın sayfasında çıkacak olan özel başlıklar, açıklamalar, anahtar kelimeler ve sayfanın en altında çıkacak olan zengin SEO uyumlu metinleri direkt bu JSON dosyasının içine eklersiniz. Hiçbir kodlama bilmenize gerek kalmaz.

Aşağıda `merge-pdf` (PDF Birleştirme) aracı için kusursuz bir JSON referans yapısı bulunmaktadır. Yeni bir dil eklerken veya mevcut dile seo yazısı (makale) girerken bu yapıyı referans alabilirsiniz:

### Örnek `src/locales/es/translation.json` İçeriği:

```json
{
  "tools": {
    "merge": {
      "title": "Unir PDF",
      "slug": "unir-pdf",
      "description": "Une varios archivos PDF en un solo documento de forma rápida y sencilla.",
      "keywords": "unir pdf, combinar pdf, juntar pdf gratis, unir archivos pdf online",
      "seoArticle": "<h2>¿Cómo unir archivos PDF online?</h2><p>Unir archivos PDF es muy fácil con nuestra herramienta. A diferencia de otras plataformas, nuestro combinador de PDF es completamente gratuito y muy rápido.</p><h3>Ventajas de nuestro combinador</h3><ul><li>100% Gratis y Seguro</li><li>Sin pérdida de calidad</li><li>Fácil de usar en cualquier dispositivo</li></ul><p>Todo el procesamiento se realiza en nuestras nubes, ¡así que no consumirá la CPU de tu dispositivo!</p>"
    }
  }
}
```

**Nasıl Çalışır?**
*   **`slug`**: Arama motoru dostu temiz URL yapısıdır (örn: `unir-pdf`). Bu sayede İspanyol kullanıcı siteye girdiğinde adres çubuğunda `/es/unir-pdf` yazar, site İngilizce olduğunda ise otomatik olarak `/merge-pdf` adresine yönlendiren linkler üretilir. Tüm sistemdeki linkler SEO için tamamen bu slug referansıyla oluşturulur.
*   **`title`**: Sitenin sekmesinde (`<title>`) görünür. SEO'nun bel kemiğidir.
*   **`description`**: Google arama sonuçlarında linkinizin altında gözüken kısa, ilgi çekici açıklamadır (`<meta name="description">`).
*   **`keywords`**: Sayfanın kaynak koduna `<meta name="keywords">` olarak otomatik eklenir. Google ve diğer arama motorları içeriğinizin ne hakkında olduğunu buradan anlar. Birden fazla kelimeyi virgülle ayırarak yazın.
*   **`seoArticle`**: Sayfanın en **altında**, sadece arama motorlarının sayfayı okuması ve Google aramalarında ilovepdf gibi devleri geçmeniz için zengin içerik girdiğiniz yerdir. İçerisine `<h2>`, `<h3>`, `<p>` (paragraf) ve `<ul><li>` (madde işaretli listeler) gibi temel HTML etiketleri yazabilirsiniz. Sistem bu yazıyı okuyacak ve otomatik olarak çok şık, Google SEO standartlarına tamamen uygun bir makale tasarımıyla sitenin altına yerleştirecektir.