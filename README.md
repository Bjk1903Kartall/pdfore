<div align="center">

<img width="1200" height="475" alt="PDFore banner" src="https://pdfore.com/img/pdfore/social/en-US/pdfore.png" />

# PDFore — All-in-One PDF Tools

**Merge, split, compress and convert PDFs — 100% in your browser.**

No upload · No account · No watermarks · No file size limits

[Website](https://pdfore.com) · [Firefox Extension](https://addons.mozilla.org/firefox/addon/pdfore/) · [X / Twitter](https://x.com/pdfore_com)

![License](https://img.shields.io/badge/license-All_rights_reserved-red)
![Firefox](https://img.shields.io/badge/Firefox-109%2B-orange)
![Tools](https://img.shields.io/badge/tools-18-blue)
![Privacy](https://img.shields.io/badge/processing-on--device-brightgreen)

</div>

---

## 🔒 Why PDFore

Most online PDF tools upload your document to a server. PDFore doesn't.

Every tool runs **entirely on your device** using WebAssembly and browser APIs. Your files are read as `File`/`ArrayBuffer`, processed locally, and written back via `blob:` URLs. **Nothing is sent to a server, nothing is stored, nothing is logged.**

| | Uploaded tools | PDFore |
|---|---|---|
| Files leave your device | ✅ Yes | ❌ **Never** |
| Account required | Often | **No** |
| Watermarks | Common | **None** |
| File size limit | Usually | **None** |
| Works offline | No | **Yes** |

---

## 🧰 18 Tools

### Organize & Edit
[Merge PDF](https://pdfore.com/merge-pdf) ·
[Split PDF](https://pdfore.com/split-pdf) ·
[Remove Pages](https://pdfore.com/remove-pages) ·
[Organize PDF](https://pdfore.com/organize-pdf) ·
[Rotate PDF](https://pdfore.com/rotate-pdf) ·
[Add Margins](https://pdfore.com/add-margins) ·
[Edit PDF](https://pdfore.com/edit-pdf) ·
[Page Numbers](https://pdfore.com/page-numbers) ·
[Add Watermark](https://pdfore.com/add-watermark) ·
[Repair PDF](https://pdfore.com/repair-pdf) ·
[Flatten PDF](https://pdfore.com/flatten-pdf)

### Convert
[Word → PDF](https://pdfore.com/word-to-pdf) ·
[Excel → PDF](https://pdfore.com/excel-to-pdf) ·
[PPT → PDF](https://pdfore.com/ppt-to-pdf) ·
[JPG → PDF](https://pdfore.com/jpg-to-pdf) ·
[HTML → PDF](https://pdfore.com/html-to-pdf) ·
[Scan to PDF](https://pdfore.com/scan-to-pdf) ·
[PDF → Word](https://pdfore.com/pdf-to-word) ·
[PDF → Excel](https://pdfore.com/pdf-to-excel) ·
[PDF → PPT](https://pdfore.com/pdf-to-ppt) ·
[PDF → JPG](https://pdfore.com/pdf-to-jpg) ·
[PDF → PDF/A](https://pdfore.com/pdf-to-pdfa)

### Optimize & Secure
[Compress PDF](https://pdfore.com/compress-pdf) ·
[Protect PDF](https://pdfore.com/protect-pdf) ·
[Unlock PDF](https://pdfore.com/unlock-pdf) ·
[Sign PDF](https://pdfore.com/sign-pdf) ·
[OCR PDF](https://pdfore.com/ocr-pdf) ·
[Extract Images](https://pdfore.com/extract-images) ·
[Compare PDF](https://pdfore.com/compare-pdf) ·
[Create PDF](https://pdfore.com/create-pdf)

Also available in [Türkçe](https://pdfore.com/tr) and [Español](https://pdfore.com/es).

---

## 🦊 Browser Extension

PDFore is also available as a **Firefox extension** — the same 18 tools, one click away, processing files directly in the popup.

- **Listing:** [addons.mozilla.org/firefox/addon/pdfore](https://addons.mozilla.org/firefox/addon/pdfore/)
- **Minimum Firefox:** 109.0
- **Permissions:** a single `storage` permission (theme, language, pinned tools)
- **Network requests:** none — the extension never talks to a server

---

## 🛠️ Local Development

**Prerequisites:** Node.js 18+

```bash
git clone https://github.com/Bjk1903Kartall/pdfore.git
cd pdfore
npm install
npm run dev
```

### Production build

```bash
npm run build
```

The build pipeline (`pre-render.cjs`) also regenerates `sitemap.xml` via `generate-sitemap.cjs` — **never edit the sitemap by hand**, it is overwritten on every build.

> **New language:** create `src/locales/<code>/translation.json` — the language block, `hreflang` entries and `x-default` are wired up automatically.
> **New tool:** add a row to `src/data/tools.ts` and it appears in the right category, in order.

### Project structure

```
src/
  components/    UI components (Footer, navigation, tool panels)
  locales/       en / tr / es translation files
  data/          tools.ts — single source of truth for all tools
  App.tsx        routing + page composition
public/
  manifest.json  extension manifest
server.ts        SSR + API server
generate-sitemap.cjs
pre-render.cjs
```

---

## 🔐 Privacy

PDFore has **no backend for document processing**. There is no upload endpoint because there is no upload.

- Files are processed as `File` / `ArrayBuffer` in memory
- Outputs are delivered via `blob:` URLs
- No file content is persisted, transmitted or logged
- The site's `robots.txt` blocks `/panel`, `/login`, `/signup`, `/dashboard` from all crawlers

Full details: [pdfore.com/privacy](https://pdfore.com/privacy) · [pdfore.com/terms](https://pdfore.com/terms)

---

## 🌐 International

| | |
|---|---|
| 🇬🇧 English | [pdfore.com](https://pdfore.com) |
| 🇹🇷 Türkçe | [pdfore.com/tr](https://pdfore.com/tr) |
| 🇪🇸 Español | [pdfore.com/es](https://pdfore.com/es) |

All pages ship `hreflang` + `x-default` and are listed in a 111-URL `sitemap.xml`.

---

## 📄 License

All rights reserved.

---

<div align="center">

**[pdfore.com](https://pdfore.com)** · [Support](https://pdfore.com/help) · [Documentation](https://pdfore.com/docs) · [X @pdfore_com](https://x.com/pdfore_com)

</div>
