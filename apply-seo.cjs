const fs = require('fs');
const path = require('path');

const seoTitles = {
  "merge": {
    "en": "Merge PDF Online - Combine PDF Files Fast and Easily",
    "tr": "PDF Birleştirme - PDF Dosyalarını Hızlı ve Kolayca Birleştirin"
  },
  "split": {
    "en": "Split PDF Online - Extract Pages and Divide Files Securely",
    "tr": "PDF Bölme - PDF Dosyalarından Sayfa Çıkarın ve Parçalara Ayırın"
  },
  "remove-pages": {
    "en": "Remove Pages from PDF - Delete Unwanted PDF Pages Online",
    "tr": "PDF Sayfa Silme - İstenmeyen PDF Sayfalarını Ücretsiz Silin"
  },
  "organize-pdf": {
    "en": "Organize PDF Online - Rearrange, Add or Remove PDF Pages",
    "tr": "PDF Düzenleme - PDF Sayfalarının Yerini Değiştirin ve Sıralayın"
  },
  "rotate": {
    "en": "Rotate PDF Online - Permanently Fix PDF Page Orientation",
    "tr": "PDF Döndürme - PDF Sayfalarının Yönünü Kalıcı Olarak Düzeltin"
  },
  "add-margins": {
    "en": "Add Margins to PDF - Insert Professional Padding to Pages",
    "tr": "PDF Kenar Boşluğu Ekleme - Sayfalara Profesyonel Boşluk Ekleyin"
  },
  "edit-pdf": {
    "en": "Edit PDF Online - Free Tool to Add Text, Images and Annotate",
    "tr": "PDF Düzenleyici - Metin, Görsel ve Açıklama Eklemek İçin Ücretsiz Araç"
  },
  "page-numbers": {
    "en": "Add Page Numbers to PDF - Insert Pagination Fast and Free",
    "tr": "PDF Sayfa Numarası Ekleme - PDF'lere Hızlıca Numara Ekleyin"
  },
  "watermark": {
    "en": "Add Watermark to PDF - Stamp Document with Image or Text",
    "tr": "PDF Filigran Ekleme - Belgelerinize Logo veya Metin Damgası Vurun"
  },
  "repair": {
    "en": "Repair PDF Online - Recover Data from Corrupted PDF Files",
    "tr": "PDF Onarma - Bozuk veya Hasarlı PDF Dosyalarını Kurtarın"
  },
  "flatten-pdf": {
    "en": "Flatten PDF Online - Merge Layers and Make PDF Non-Editable",
    "tr": "PDF Düzleştirme - Katmanları Birleştirin ve Değiştirilemez Yapın"
  },
  "word-to-pdf": {
    "en": "Word to PDF Converter - Convert DOCX to PDF Flawlessly",
    "tr": "Word'den PDF'e Çevirme - DOCX Dosyalarınızı Kayıpsız PDF Yapın"
  },
  "excel-to-pdf": {
    "en": "Excel to PDF Converter - Convert Spreadsheets to PDF Format",
    "tr": "Excel'den PDF'e Çevirme - Tablolarınızı PDF Formatına Dönüştürün"
  },
  "ppt-to-pdf": {
    "en": "PPT to PDF Converter - Convert PowerPoint Slides to PDF",
    "tr": "PowerPoint'ten PDF'e Çevirme - Sunumlarınızı PDF Olarak Kaydedin"
  },
  "jpg-to-pdf": {
    "en": "JPG to PDF Converter - Merge Images to PDF Fast and Easy",
    "tr": "JPG'den PDF'e Çevirme - Fotoğraf ve Görselleri PDF'e Dönüştürün"
  },
  "html-to-pdf": {
    "en": "HTML to PDF Converter - Save Webpages to PDF High Quality",
    "tr": "HTML'den PDF'e Çevirme - Web Sayfalarını PDF Olarak Kaydedin"
  },
  "scan-to-pdf": {
    "en": "Scan to PDF Online - Capture Documents with Mobile or Webcam",
    "tr": "Tarayıcıdan PDF'e - Telefon veya Kameranızla Belgeleri Tarayın"
  },
  "pdf-to-word": {
    "en": "PDF to Word Converter - Transform PDFs into Editable DOCX",
    "tr": "PDF'ten Word'e Çevirme - PDF'leri Düzenlenebilir Word Yapın"
  },
  "pdf-to-excel": {
    "en": "PDF to Excel Converter - Extract PDF Tables to XLSX Spreadsheets",
    "tr": "PDF'ten Excel'e Çevirme - Tabloları XLSX Formatında Çıkarın"
  },
  "pdf-to-ppt": {
    "en": "PDF to PPT Converter - Extract PDF to Editable PowerPoint",
    "tr": "PDF'ten PowerPoint'e Çevirme - PDF'leri Sunuma Dönüştürün"
  },
  "pdf-to-jpg": {
    "en": "PDF to JPG Converter - Extract PDF Pages into High Quality Images",
    "tr": "PDF'ten JPG'ye Çevirme - PDF Sayfalarını Resim Olarak Kaydedin"
  },
  "ocr-pdf": {
    "en": "OCR PDF Online - Make Scanned PDFs Searchable and Selectable",
    "tr": "OCR PDF - Taranmış PDF'leri Aranabilir ve Seçilebilir Yapın"
  },
  "extract-images": {
    "en": "Extract Images from PDF - Download All Photos in High Res",
    "tr": "PDF'ten Görsel Çıkarma - PDF İçindeki Tüm Resimleri İndirin"
  },
  "compress": {
    "en": "Compress PDF Online - Reduce File Size Without Losing Quality",
    "tr": "PDF Küçültme - Kaliteyi Bozmadan PDF Dosya Boyutunu Sıkıştırın"
  },
  "protect": {
    "en": "Protect PDF Online - Encrypt and Lock Document with Password",
    "tr": "PDF Şifreleme - Belgelerinizi Parola ile Koruyun ve Kilitleyin"
  },
  "unlock": {
    "en": "Unlock PDF Online - Remove Passwords and PDF Restrictions",
    "tr": "PDF Şifre Kaldırma - PDF Parolalarını ve Kısıtlamaları Çözün"
  },
  "sign": {
    "en": "Sign PDF Online - Add Electronic Signatures to Documents",
    "tr": "PDF İmzalama - Belgelere Ücretsiz Elektronik İmza Ekleyin"
  },
  "compare": {
    "en": "Compare PDF Online - Detect Differences Between Documents",
    "tr": "PDF Karşılaştırma - İki PDF Belgesi Arasındaki Farkları Bulun"
  },
  "pdf-to-pdfa": {
    "en": "PDF to PDF/A - Convert Documents for Long-Term Archiving",
    "tr": "PDF'ten PDF/A'ya Çevirme - Uzun Süreli Arşivleme İçin Dönüştürün"
  }
};

const enPath = path.join(__dirname, 'src/locales/en/translation.json');
const trPath = path.join(__dirname, 'src/locales/tr/translation.json');

const enData = JSON.parse(fs.readFileSync(enPath, 'utf8'));
const trData = JSON.parse(fs.readFileSync(trPath, 'utf8'));

// Update EN
for (const tool of Object.keys(enData.tools)) {
  if (!enData.tools[tool].seo) {
    enData.tools[tool].seo = {};
  }
  if (seoTitles[tool] && seoTitles[tool].en) {
    enData.tools[tool].seo.title = seoTitles[tool].en;
  }
}

// Update TR
for (const tool of Object.keys(trData.tools)) {
  if (!trData.tools[tool].seo) {
    trData.tools[tool].seo = {};
  }
  if (seoTitles[tool] && seoTitles[tool].tr) {
    trData.tools[tool].seo.title = seoTitles[tool].tr;
  }
}

// Write back preserving JSON structure but unformatted to match original
fs.writeFileSync(enPath, JSON.stringify(enData));
fs.writeFileSync(trPath, JSON.stringify(trData));

console.log("Successfully updated SEO titles without breaking anything!");
