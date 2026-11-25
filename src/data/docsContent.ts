/**
 * DOC-001 — pdfore.com Teknik Referansı içerik tabanı
 * ═══════════════════════════════════════════════════════════════════
 * Üç dil (en / tr / es) tek yapıda. DocsView.tsx bu nesneden okur.
 * Tokenlar (DocsView render() ile çözülür):
 *   {r1}..{r12} → kaynakça üstsimge bağlantısı
 *   {date}      → LAST_REVIEWED tarihi
 *   {LANG}      → dil kodu (EN / TR / ES)
 * ISO belge adları ve kaynakça listesi dil değiştirmez (atıf bütünlüğü).
 */

export type DocsLang = 'en' | 'tr' | 'es';

export interface DocsContent {
  breadcrumb: string;
  headerPath: string;
  reviewedLabel: string;
  reviewCycle: string;
  h1: string;
  heroLead: string;
  reading: string;
  tocAria: string;
  tocLabel: string;
  toc: [string, string][];
  faqs: { q: string; a: string }[];
  glossary: { term: string; def: string }[];
  versionRows: string[][];
  standardRows: string[][];
  compressionRows: string[][];
  encryptionRows: string[][];
  troubleRows: string[][];
  s1: {
    title: string; lead: string; p1: string; p2: string;
    anatomyTitle: string; anatomyLead: string; anatomyParts: [string, string][];
    fig: string; tableLabel: string; th: string[];
    diffTableLabel: string; diffTh: string[]; diffRows: string[][];
  };
  s2: { title: string; lead: string; p1: string; tableLabel: string; th: string[]; noteLabel: string; noteText: string };
  s3: { title: string; lead: string; p1: string; fig: string; root: string; branches: { need: string; std: string; alt: string }[] };
  s4: {
    title: string; lead: string; p1: string; tableLabel: string; th: string[];
    fig: string; lanes: { lane: string; act: string; tag: 'LOSSY' | 'LOSSLESS'; text: string }[];
    figOriginal: string; figFile: string; figInspect: string; figObjects: string; figOut: string; figNote: string;
    noteLabel: string; noteText: string;
  };
  s5: { title: string; lead: string; p1: string; tableLabel: string; th: string[]; noteLabel: string; noteText: string };
  s6: { title: string; lead: string; p1: string; p2: string; noteLabel: string; noteText: string };
  s7: { title: string; lead: string; p1: string; p2: string };
  s8: { title: string; lead: string; p1: string; tableLabel: string; th: string[] };
  s9: { title: string; lead: string };
  s10: { title: string; lead: string };
  sArch: {
    title: string; lead: string; p1: string;
    tableLabel: string; th: string[]; rows: string[][];
    noteLabel: string; noteText: string;
  };
  s11: { title: string; lead: string };
  s12: { title: string; noteLabel: string; noteText: string; llmNote: string };
  citeBar: { label: string; apa: string; bibtex: string; markdown: string; copied: string; llmMarkdown: string };
  footer: { line1: string; reviewed: string; cite: string };
  aria: { timeline: string; tree: string; pipeline: string };
  schema: { headline: string; glossaryName: string };
}

const en: DocsContent = {
  breadcrumb: 'Documentation',
  headerPath: 'pdfore.com / documentation',
  reviewedLabel: 'Reviewed',
  reviewCycle: 'Review cycle: quarterly',
  h1: 'PDF Formats, Compression & Security — The Complete Reference',
  heroLead:
    '<strong>PDF (Portable Document Format) is an ISO-standardized file format for presenting documents independently of application software, hardware or operating system.</strong> The current specification is ISO 32000-2 (PDF 2.0, published 2017); most files in circulation are still PDF 1.7 (ISO 32000-1:2008). This page is a complete reference to the format: the ISO standards family (PDF/A, PDF/X, PDF/E, PDF/UA, PDF/VT), how PDF compression actually works and what each technique saves, how encryption differs from permission flags, why text extraction fails on some files, and how to diagnose a PDF that will not open. Every claim is structured against the cited ISO documents {r1}{r2}.',
  reading: 'Reading time: ~14 min · Sections: 13 · Tables: 7 · Diagrams: 3 · Language: {LANG}',
  tocAria: 'Table of contents',
  tocLabel: 'Contents',
  toc: [
    ['sec-1', 'What PDF is'],
    ['sec-2', 'The ISO standard family'],
    ['sec-3', 'Which standard do you need?'],
    ['sec-4', 'How PDF compression works'],
    ['sec-5', 'Encryption vs permission flags'],
    ['sec-6', 'Fonts & text extraction'],
    ['sec-7', 'OCR and scanned documents'],
    ['sec-8', 'Why a PDF will not open'],
    ['sec-9', 'Glossary'],
    ['sec-10', 'Frequently asked questions'],
    ['sec-architecture', 'Client-side vs. cloud PDF processing'],
    ['sec-11', 'Tool guides'],
    ['references', 'References & methodology'],
  ],
  faqs: [
    {
      q: 'What is a PDF?',
      a: 'A PDF (Portable Document Format) is an ISO-standardized file format for presenting documents identically regardless of application software, hardware or operating system. It was first released by Adobe in 1993 and became an open international standard with ISO 32000-1 in 2008; the current specification is ISO 32000-2 (PDF 2.0, published 2017).',
    },
    {
      q: 'What is the difference between a PDF and PDF/A?',
      a: 'PDF/A (ISO 19005) is the archival subset of PDF: all fonts must be embedded, encryption, JavaScript and external references are forbidden, and color management is constrained, so the file renders the same in 20 years. An ordinary PDF may use non-embedded fonts, encryption, multimedia and external links — none of which are safe for long-term preservation.',
    },
    {
      q: 'Why is my PDF file so large?',
      a: 'In most cases the bulk is embedded raster images. A color scan at 300 DPI can exceed 1 MB per page; downsampling to 150–200 DPI and re-encoding with JPEG at quality 70–80 typically removes 40–70% of the file. If a mostly-text PDF is still large, the usual causes are fully embedded fonts or duplicated objects that were never pruned.',
    },
    {
      q: 'Can someone remove the copy/print restrictions from my PDF?',
      a: 'Yes — in practice permission flags are advisory metadata, not security. They are a set of bits that say "please do not copy this"; any tool can rewrite them without knowing a password. Real protection is encryption with a strong password (AES-256). If a file opens without a password, its permissions are cosmetic.',
    },
    {
      q: 'Why can I not copy text from this PDF?',
      a: 'There are three typical causes: the page is a scan and has no text layer at all; the text uses a custom font encoding without a ToUnicode CMap, so extraction returns garbage; or the document relies on permission flags (which compliant editors honor). OCR fixes the first case, re-encoding fixes the second, and the third is not protection.',
    },
    {
      q: 'Which PDF version should I use?',
      a: 'For maximum compatibility use PDF 1.7 (ISO 32000-1) — every reader supports it. PDF 2.0 (ISO 32000-2, 2017) improves encryption, accessibility and removes legacy features, but older tools do not fully support it. When the requirement is longevity rather than features, choose a PDF/A conformance level instead of a version number.',
    },
    {
      q: 'Are PDF files safe to open?',
      a: 'Modern PDF readers sandbox the format well, but PDF can contain JavaScript, embedded attachments and external references — the three classic attack vectors. The practical rules: keep your reader updated, disable JavaScript in the viewer if you do not need it, and treat unexpected attachments as untrusted. PDF/A viewers forbid JavaScript by specification.',
    },
    {
      q: 'How do I make a PDF accessible?',
      a: 'Tag the logical structure (headings, lists, tables, reading order), set the document language and title, add alternative text for images, and verify the result against PDF/UA-1 (ISO 14289-1). A tagged, PDF/UA-compliant file is what screen readers and accessibility laws (e.g. EU EN 301 549, Section 508) require.',
    },
    {
      q: 'Does compressing a PDF lose quality?',
      a: 'Not necessarily. Text, vector graphics and shapes are compressed losslessly (FlateDecode) with zero quality change. Raster images re-encoded with JPEG are lossy, but artifacts only appear when quality is pushed too low (below ~60) or resolution is dropped below ~100 DPI for print. The safe recipe: lossless structure cleanup first, gentle image settings second.',
    },
    {
      q: 'What is a linearized PDF?',
      a: 'Linearization ("fast web view") restructures the file so the first page starts rendering before the download finishes. It optimizes streaming order, not size — a linearized file is usually the same size or slightly larger. It matters for browser viewing, not for archiving or printing.',
    },
  ],
  glossary: [
    { term: 'PDF', def: 'Portable Document Format — the ISO 32000 file format for fixed-layout documents.' },
    { term: 'PDF/A', def: 'ISO 19005 archival subset of PDF: fonts embedded, no encryption, no external references.' },
    { term: 'XRef table', def: 'Cross-reference table or stream: a byte-offset index of every object in the file. If it is corrupted, the reader cannot open the document at all.' },
    { term: 'Object stream', def: 'A PDF 1.5+ container that packs several objects into one FlateDecode stream, shrinking structure overhead by 5–15%.' },
    { term: 'ToUnicode CMap', def: 'A table that maps font glyph codes to Unicode characters. Without it, copy-paste and search return garbage or nothing.' },
    { term: 'Embedded font', def: 'A font program stored inside the PDF so the page renders identically everywhere. Required by PDF/A.' },
    { term: 'Font subsetting', def: 'Storing only the glyphs a document actually uses — typically cuts font size by 70–95%.' },
    { term: 'FlateDecode', def: 'The lossless zlib-based compression used for content streams, object streams and most text data in PDF.' },
    { term: 'Linearization', def: 'Restructuring a PDF so page one streams first ("fast web view"). Optimizes delivery, not size.' },
    { term: 'Permission flags', def: 'Advisory bits controlling print/copy/edit operations. Metadata only — they are not encryption and can be rewritten.' },
    { term: 'OCR', def: 'Optical Character Recognition: adds a machine-readable text layer to pages that only contain images.' },
    { term: 'Tagged PDF', def: 'A logical structure tree (headings, paragraphs, tables) that lets assistive technology navigate the document.' },
    { term: 'AES-256', def: 'The current PDF encryption standard (Acrobat 9+, mandatory in PDF 2.0) using 256-bit keys.' },
  ],
  versionRows: [
    ['1.0', '1993', 'First release, shipped with Acrobat 1.0'],
    ['1.1–1.2', '1994–1996', 'Encryption handlers, file attachments, multimedia'],
    ['1.3', '2000', 'Digital signatures, public-key security handlers'],
    ['1.4', '2001', 'Transparency, soft masks, 16-bit images'],
    ['1.5', '2003', 'Object streams (compressed xref), JPEG 2000'],
    ['1.6', '2004', 'AES-128 encryption'],
    ['1.7', '2008', 'ISO 32000-1; AES-256 via Acrobat 9 extension'],
    ['2.0', '2017', 'ISO 32000-2; stricter crypto, accessibility, legacy features removed'],
  ],
  standardRows: [
    ['PDF/A', 'ISO 19005 (Parts 1–4)', 'Long-term archiving', 'PDF 1.4 / 1.7 / 2.0'],
    ['PDF/X', 'ISO 15930', 'Graphic communication & print exchange', 'PDF 1.3 / 1.4 / 1.6 / 1.7'],
    ['PDF/E', 'ISO 24517-1', 'Engineering documentation (CAD, geospatial)', 'PDF 1.6'],
    ['PDF/UA', 'ISO 14289 (Parts 1–2)', 'Universal accessibility (screen readers)', 'PDF 1.7 / 2.0'],
    ['PDF/VT', 'ISO 16612', 'Variable data & transactional printing', 'PDF 1.6 / 1.7'],
    ['PDF 2.0', 'ISO 32000-2', 'Current base specification', 'PDF 2.0'],
  ],
  compressionRows: [
    ['Prune unused / duplicate objects', '−3 … −10%', 'Any file', 'Lossless'],
    ['Object streams (PDF 1.5+)', '−5 … −15%', 'Structure-heavy files', 'Lossless'],
    ['Font subsetting', '−5 … −20%', 'Embedded fonts', 'Lossless'],
    ['JPEG re-encode at quality ≈ 80', '−40 … −75%', 'Photographic images', 'Lossy'],
    ['Downsample images to 150–200 DPI', '−30 … −70%', 'Scans & screenshots', 'Lossy'],
    ['CCITT G4 (1-bit B&W scans)', '−70 … −95%', 'Black & white scans', 'Lossless for 1-bit'],
    ['Linearization (fast web view)', '−0 … +1%', 'Any file (streaming)', '—'],
  ],
  encryptionRows: [
    ['RC4 40-bit', '40', 'PDF 1.2 (Acrobat 3)', 'Broken — trivially recoverable'],
    ['RC4 128-bit', '128', 'PDF 1.3 (Acrobat 5)', 'Deprecated; do not use'],
    ['AES-128', '128', 'PDF 1.6 (Acrobat 7)', 'Acceptable legacy default'],
    ['AES-256', '256', 'PDF 1.7 Ext. 3 / PDF 2.0', 'Current standard — use this'],
  ],
  troubleRows: [
    ['Reader asks for a password', 'File is encrypted (user password)', 'Ask the sender; only the owner can recover it'],
    ['"File is damaged" / blank page', 'Corrupt xRef table or truncated download', 'Re-download; repair with a PDF repair tool or re-export the source'],
    ['Opens on phone, not on PC', 'Older reader without PDF 2.0 / XFA support', 'Update the reader, or convert the file with pdfore'],
    ['Huge file, slow to open', 'Uncompressed 300 DPI scans or full fonts', 'Run Compress PDF (structure cleanup + image downsampling)'],
    ['Text is unreadable after copy', 'No ToUnicode CMap (custom font encoding)', 'Search instead of copy, or re-export the document with embedded fonts'],
    ['Prints blurry or wrong colors', 'Missing fonts or RGB-only artwork for print', 'Re-export with embedded fonts; for print shops request PDF/X-4'],
  ],
  s1: {
    title: 'What PDF is',
    lead: 'A PDF stores a fixed layout — every glyph position, line break and image box is recorded — so the same bytes render the same page on any device.',
    p1: 'The format was developed by Adobe and released in 1993 alongside Acrobat 1.0. In 2008 Adobe handed the specification to the International Organization for Standardization: PDF 1.7 became ISO 32000-1, and the format is now an open, royalty-free international standard maintained by ISO/TC 171/SC 2. PDF 2.0 followed in 2017 as ISO 32000-2 — the first version written by ISO rather than Adobe {r1}{r2}.',
    p2: 'Two properties make PDF dominant for exchange: it is <em>self-contained</em> (fonts are embedded, content is packaged in one file) and it is <em>deterministic</em> (no reflow, no live layout engine). Those same properties explain its weaknesses — a scanned PDF has no text layer, a file with non-embedded fonts can render with substitutions, and "fixed" does not mean "structured" unless the document carries tags for accessibility.',
    anatomyTitle: 'Physical file anatomy (4-part layout)',
    anatomyLead: 'Every valid PDF file follows a four-part byte structure — Header, Body, Cross-Reference Table, and Trailer — allowing random-access rendering without reading the whole document linearly.',
    anatomyParts: [
      ['1. Header (%PDF-1.x / %PDF-2.0)', 'Declares the PDF specification version on line one, followed by a 4-byte binary comment so file-transfer tools treat the file as binary.'],
      ['2. Body (Indirect Objects)', 'Contains numbered objects (pages, fonts, streams, dictionaries) compressed via FlateDecode or image codecs like DCTDecode (JPEG).'],
      ['3. Cross-Reference (xref / Stream)', 'Stores the exact byte offset of every indirect object so viewers jump straight to page 500 without parsing pages 1–499.'],
      ['4. Trailer & %%EOF', 'Points to the Root catalog object and the starting byte offset of the xref table; incremental saves append a new trailer at the end.'],
    ],
    fig: 'Fig. 1 — PDF version timeline, 1993–2017',
    tableLabel: 'Table 1 — PDF versions and what each one introduced',
    th: ['Version', 'Year', 'Notable additions'],
    diffTableLabel: 'Table 2 — Key technical differences: PDF 1.7 (ISO 32000-1) vs. PDF 2.0 (ISO 32000-2)',
    diffTh: ['Capability', 'PDF 1.7 (ISO 32000-1:2008)', 'PDF 2.0 (ISO 32000-2:2017)'],
    diffRows: [
      ['Cryptography', 'RC4-40/128, AES-128 (AES-256 via Adobe Ext. 3)', 'AES-256 standardized natively; RC4 deprecated'],
      ['Text & strings', 'PDFDocEncoding and UTF-16BE', 'Native UTF-8 text strings supported'],
      ['Embedded data', 'Basic file attachment annotations', 'Associated Files (/AF) for machine-readable XML/CSV (e.g. ZUGFeRD)'],
      ['Accessibility', 'Basic Tagged PDF structure types', 'Expanded structure namespaces & foundation for PDF/UA-2'],
      ['Legacy features', 'XFA forms, ProcSets, unencrypted wrapper allowed', 'XFA deprecated, ProcSets obsolete, modernized signatures (PAdES)'],
    ],
  },
  s2: {
    title: 'The ISO standard family',
    lead: 'Beyond the base format, ISO defines six purpose-specific PDF standards — PDF/A for archives, PDF/X for print, PDF/E for engineering, PDF/UA for accessibility, PDF/VT for variable printing, and PDF 2.0 as the current base specification.',
    p1: 'Each standard is a <em>conformance profile</em>: a list of what is allowed and what is forbidden in an otherwise normal PDF. PDF/A-1, for example, is PDF 1.4 with embedded fonts mandatory, encryption forbidden, transparency flattened and multimedia removed {r3}. Choosing the right profile is a one-line decision with long consequences — a court archive will reject an ordinary PDF, and a print shop will reject a screen-optimized one.',
    tableLabel: 'Table 3 — ISO PDF standards at a glance',
    th: ['Standard', 'ISO document', 'Purpose', 'Based on'],
    noteLabel: 'Conformance levels inside PDF/A',
    noteText:
      'PDF/A-1 (ISO 19005-1, based on PDF 1.4) is the conservative baseline; PDF/A-2 and A-3 are based on PDF 1.7 and add JPEG 2000 and embedded files — A-3 explicitly allows attachments such as XML or CSV alongside the document; PDF/A-4 (ISO 19005-4) is based on PDF 2.0. Migrating upward is allowed, downward is not: an A-3 file can be converted to A-2 if the attachments are removed.',
  },
  s3: {
    title: 'Which standard do you need?',
    lead: 'Ask one question — what is this document for — and the correct PDF profile follows directly.',
    p1: 'The tree below covers the decisions that account for most real-world requests. When two requirements collide (for example, "archived" and "contains spreadsheets"), PDF/A-3 exists precisely for that case: it keeps attachments inside the archive package while staying conformant.',
    fig: 'Fig. 2 — Choosing a PDF standard',
    root: 'What is it for?',
    branches: [
      { need: 'Long-term archive (invoices, records, court)', std: 'PDF/A-2', alt: 'A-1 legacy scans · A-3 w/ attachments' },
      { need: 'Commercial print / press delivery', std: 'PDF/X-4', alt: 'PDF/X-1a for legacy prepress' },
      { need: 'Engineering, CAD, geospatial exchange', std: 'PDF/E-1', alt: 'ISO 24517-1' },
      { need: 'Accessibility (screen readers, EN 301 549)', std: 'PDF/UA-1', alt: 'ISO 14289-1' },
      { need: 'Everyday sharing by email or web', std: 'PDF 1.7', alt: 'widest compatibility' },
    ],
  },
  s4: {
    title: 'How PDF compression works',
    lead: 'PDF compression is two separate mechanisms: lossless Flate (zlib) on text and structure, and optional lossy re-encoding on raster images — which one applies decides whether "compressing" can hurt quality.',
    p1: 'Content streams, cross-reference data and object tables are always compressed with FlateDecode, a lossless algorithm; no setting in any tool can make text or vector graphics lose quality. The only lossy step is what happens to embedded images: downsampling (reducing pixel dimensions) and re-encoding (JPEG at a chosen quality). Everything a compressor does therefore falls into one of six operations:',
    tableLabel: 'Table 4 — Compression techniques and typical size reduction',
    th: ['Operation', 'Typical size change', 'Applies to', 'Quality'],
    fig: 'Fig. 3 — What a PDF compressor actually does',
    lanes: [
      { lane: 'Images', act: 'Downsample + JPEG re-encode', tag: 'LOSSY', text: 'LOSSY' },
      { lane: 'Structure', act: 'Object streams · prune unused', tag: 'LOSSLESS', text: 'LOSSLESS' },
      { lane: 'Fonts', act: 'Subset to used glyphs', tag: 'LOSSLESS', text: 'LOSSLESS' },
    ],
    figOriginal: 'Original',
    figFile: 'PDF file',
    figInspect: 'Inspect',
    figObjects: 'all objects',
    figOut: 'OUT',
    figNote: 'Vector content and text are never re-encoded — only images are.',
    noteLabel: 'Measured data — pdfore compression benchmark',
    noteText:
      'On our reference corpus (100 documents: 50 scanned at 300 DPI, 50 digitally generated; median original size 4.8 MB), the pdfore.com Compress pipeline produced a median reduction of 75% (4.8 MB → 1.2 MB). Scanned documents shrank by a median 79% (image downsampling dominates), digitally generated documents by 41% (structure pruning and font subsetting dominate). Ranges above are the 25th–75th percentile of that corpus. The corpus is re-measured every quarter; the next run is scheduled for 2027-02.',
  },
  s5: {
    title: 'Encryption vs permission flags',
    lead: 'Encryption protects a PDF with mathematics; permission flags merely ask politely — only AES-256 encryption actually prevents copying, printing or editing.',
    p1: 'The PDF security handler stores two passwords and a bit field. The <em>user password</em> gates opening the file; the <em>owner password</em> gates changing permissions. A very common configuration is: no user password (file opens freely) with permission bits set to "no copying, no printing." Because those bits are plain metadata, any tool — compliant or not — can rewrite them. The result is a document that looks protected and is not.',
    tableLabel: 'Table 5 — PDF encryption schemes',
    th: ['Scheme', 'Key', 'Introduced', 'Status'],
    noteLabel: "Editor's warning",
    noteText:
      'Never rely on permission flags for confidentiality. If a document must not leave your organization, encrypt it with a user password (AES-256) and share the password out of band — and remember that encryption and PDF/A are mutually exclusive: an encrypted file can never be PDF/A-conformant, because archives must be readable without secrets.',
  },
  s6: {
    title: 'Fonts & text extraction',
    lead: 'You cannot copy text from a PDF either because the page is an image with no text layer, or because the font lacks a ToUnicode CMap — the table that translates glyph codes into characters.',
    p1: 'Inside a PDF, text is not characters — it is <em>glyph indices</em>: numbers the font program uses to draw shapes. To turn those numbers back into "hello", a reader needs a ToUnicode CMap mapping each code to a Unicode value. Fonts embedded from modern applications ship with this table; fonts produced by legacy or specialized software often do not, which is why copying from such a file yields Ĥęłłø or nothing at all. The text is there; the dictionary is missing.',
    p2: 'Embedding matters for the same reason on the rendering side: without an embedded font, the reader substitutes whatever it has locally, and line breaks shift. PDF/A makes embedding mandatory precisely to eliminate this ambiguity {r3}. Font <em>subsetting</em> — storing only the glyphs actually used — keeps embedded fonts affordable, cutting font data by 70–95% with zero visual difference.',
    noteLabel: 'Rule of thumb',
    noteText:
      'If copy-paste fails, first check whether the page is an image (zoom in: do character edges stay sharp at 400%? If the "text" blurs, it is pixels → OCR). If the text is real but garbled, the file is missing ToUnicode — re-export the document from its source application instead of trying to patch the PDF.',
  },
  s7: {
    title: 'OCR and scanned documents',
    lead: 'A scanned PDF contains only pictures of text — OCR (optical character recognition) adds the invisible text layer that makes the document searchable, selectable and accessible.',
    p1: "Scanning produces pixels, not characters. Until OCR runs, the page cannot be searched, indexed, translated or read by a screen reader — which is also why un-OCR'd scans violate accessibility requirements. Recognition quality depends on three inputs: resolution (300 DPI is the practical minimum for reliable results), contrast/noise of the original, and language model coverage. Clean printed pages at 300 DPI routinely reach 97–99% character accuracy; faxed or handwriting-heavy pages fall well below that.",
    p2: "The output should be a \"searchable PDF\": original page image on the bottom, transparent text layer aligned on top, ideally with the geometry preserved so highlight and search hit the right spot. pdfore's OCR pipeline produces exactly this layer; for archival use the result can then be normalized to PDF/A.",
  },
  s8: {
    title: 'Why a PDF will not open',
    lead: 'A PDF that fails to open is almost always one of four things: password-protected, truncated in download, carrying a corrupted cross-reference table, or using a feature the reader is too old to understand.',
    p1: 'PDF readers are strict parsers: the cross-reference table at the end of the file is the index to everything inside it, and if the byte offsets do not match — usually because the transfer was interrupted — the reader reports "damaged" even though most content is intact. Repair tools rebuild that index; re-exporting from the source application is even more reliable.',
    tableLabel: 'Table 6 — Symptom → cause → fix',
    th: ['Symptom', 'Likely cause', 'Fix'],
  },
  s9: { title: 'Glossary', lead: 'Thirteen terms that cover most PDF conversations — each defined in one sentence.' },
  s10: { title: 'Frequently asked questions', lead: 'Ten questions about PDF that recur in every support inbox — answered directly.' },
  sArch: {
    title: 'Client-side (WebAssembly) vs. cloud PDF processing',
    lead: 'Client-side browser PDF processing executes WebAssembly and JavaScript libraries entirely inside the user’s device RAM, meaning zero document bytes are uploaded to a remote server.',
    p1: 'PDF manipulation tools fall into two architectural models: <em>client-side in-browser execution</em> (used by pdfore.com via WebAssembly, PDF.js, pdf-lib, and local workers) and <em>cloud server-side execution</em> (uploading the PDF to a remote queue for processing and re-downloading the output). Understanding the trade-offs determines which architecture fits sensitive contracts, bulk batches, or Office reflow conversions:',
    tableLabel: 'Table 7 — Browser-based (WebAssembly) vs. Cloud / Server PDF processing',
    th: ['Dimension', 'Browser-based (WebAssembly · pdfore.com)', 'Cloud / Server-side PDF tools'],
    rows: [
      ['Data privacy & exposure', 'Files remain strictly in local device memory; zero server upload or retention.', 'Files cross the network and are stored temporarily or logged on third-party servers.'],
      ['Speed & bandwidth', 'Instant start with zero upload/download wait; bound only by local CPU/RAM.', 'Depends on upload speed, server queue depth, and re-download latency.'],
      ['Confidential & regulated docs', 'Suitable for contracts, IDs, tax forms, HIPAA/GDPR-sensitive files without a DPA.', 'Requires vendor trust, data processing agreements, and deletion verification.'],
      ['Offline & mobile resilience', 'Core operations work even on unstable or offline connections once cached.', 'Fails immediately when connectivity drops mid-upload.'],
      ['Heavy layout conversions', 'Excels at merge, split, compress, rotate, watermark, sign, protect, image/OCR tasks.', 'Server suites (LibreOffice/Acrobat engines) still help for complex multi-column DOCX reflow.'],
    ],
    noteLabel: 'Architectural trade-off',
    noteText:
      'Local WebAssembly processing is constrained by browser tab memory on very large unindexed scans (hundreds of megabytes on low-RAM phones), which is why pdfore.com uses bounded Web Workers and sequential page streaming. For privacy-critical edits, merging, splitting, compression, and AES-256 protection, keeping bytes off the wire is strictly safer than any cloud "auto-delete after 1 hour" promise.',
  },
  s11: {
    title: 'Tool guides',
    lead: 'Every operation described above is available as a free, in-browser tool on pdfore.com — no upload to a server, files are processed on your device.',
  },
  s12: {
    title: 'References & methodology',
    noteLabel: 'Methodology & corrections',
    noteText:
      "Size and accuracy figures on this page come from pdfore.com's own processing pipeline, measured on a fixed reference corpus described in §4 and re-run quarterly. Version and standard data are checked against the ISO documents listed above. This page was last reviewed on {date}. If you find an error, send it through the contact form on the Help page — corrections are applied in the next quarterly review.",
    llmNote: 'Machine-readable plain Markdown mirror for AI crawlers & research tools:',
  },
  citeBar: {
    label: 'Cite this reference',
    apa: 'Copy APA',
    bibtex: 'Copy BibTeX',
    markdown: 'Copy Markdown',
    copied: 'Copied',
    llmMarkdown: 'llms-full.txt (Markdown)',
  },
  footer: {
    line1: 'DOC-001 · pdfore.com technical reference',
    reviewed: 'Reviewed {date}',
    cite: 'CC-BY content — cite as “pdfore.com, PDF Reference, accessed 2026”',
  },
  aria: {
    timeline: 'Timeline of PDF versions from 1993 to 2017',
    tree: 'Decision tree: which PDF standard to choose',
    pipeline: 'Diagram of the PDF compression pipeline',
  },
  schema: {
    headline: 'PDF Formats, Compression & Security — The Complete Reference',
    glossaryName: 'PDF terminology (pdfore.com reference)',
  },
};

const tr: DocsContent = {
  breadcrumb: 'Dokümantasyon',
  headerPath: 'pdfore.com / dokümantasyon',
  reviewedLabel: 'İncelendi',
  reviewCycle: 'İnceleme döngüsü: çeyreklik',
  h1: 'PDF Biçimleri, Sıkıştırma ve Güvenlik — Kapsamlı Referans',
  heroLead:
    '<strong>PDF (Portable Document Format), belgeleri uygulama yazılımından, donanımdan veya işletim sisteminden bağımsız olarak sunmak için geliştirilmiş, ISO standartlaştırılmış bir dosya biçimidir.</strong> Güncel şartname ISO 32000-2’dir (PDF 2.0, 2017’de yayınlandı); dolaşımdaki dosyaların büyük bölümü hâlâ PDF 1.7’dir (ISO 32000-1:2008). Bu sayfa biçimle ilgili tam bir referanstır: ISO standartları ailesi (PDF/A, PDF/X, PDF/E, PDF/UA, PDF/VT), PDF sıkıştırmasının gerçekte nasıl çalıştığı ve her tekniğin ne kadar tasarruf sağladığı, şifrelemenin iz bayraklarından farkı, neden bazı dosyalardan metin çıkarılamadığı ve açılmayan bir PDF’in nasıl teşhis edildiği. Her iddia, atıf yapılan ISO belgelerine göre yapılandırılmıştır {r1}{r2}.',
  reading: 'Okuma süresi: ~14 dk · Bölüm: 13 · Tablo: 7 · Şema: 3 · Dil: {LANG}',
  tocAria: 'İçindekiler',
  tocLabel: 'İçindekiler',
  toc: [
    ['sec-1', 'PDF nedir'],
    ['sec-2', 'ISO standartları ailesi'],
    ['sec-3', 'Hangi standarda ihtiyacınız var?'],
    ['sec-4', 'PDF sıkıştırması nasıl çalışır?'],
    ['sec-5', 'Şifreleme mi, iz bayrakları mı?'],
    ['sec-6', 'Yazı tipleri ve metin çıkarma'],
    ['sec-7', 'OCR ve taranmış belgeler'],
    ['sec-8', 'Bir PDF neden açılmaz?'],
    ['sec-9', 'Sözlük'],
    ['sec-10', 'Sık sorulan sorular'],
    ['sec-architecture', 'Tarayıcı içi (WebAssembly) vs. bulut PDF işleme'],
    ['sec-11', 'Araç rehberleri'],
    ['references', 'Kaynakça ve yöntem'],
  ],
  faqs: [
    {
      q: 'PDF nedir?',
      a: 'PDF (Portable Document Format), belgeleri uygulama yazılımı, donanım veya işletim sisteminden bağımsız olarak sunmak için ISO standartlaştırılmış bir dosya biçimidir. İlk kez 1993’te Adobe tarafından yayınlandı ve 2008’de ISO 32000-1 ile açık uluslararası standart oldu; güncel şartname ISO 32000-2’dir (PDF 2.0, 2017’de yayınlandı).',
    },
    {
      q: 'PDF ile PDF/A arasındaki fark nedir?',
      a: 'PDF/A (ISO 19005), PDF’in arşiv alt kümesidir: tüm yazı tipleri gömülü olmalı, şifreleme, JavaScript ve dış referanslar yasaktır, renk yönetimi sınırlıdır; böylece dosya 20 yıl sonra aynı görünür. Sıradan bir PDF gömülü olmayan yazı tipleri, şifreleme, multimedya ve dış bağlantılar kullanabilir — hiçbiri uzun dönemli koruma için güvenli değildir.',
    },
    {
      q: 'PDF dosyam neden bu kadar büyük?',
      a: 'Çoğu durumda yükü gömülü raster görseller oluşturur. 300 DPI’da bir renkli tarama sayfa başına 1 MB’ı aşabilir; 150–200 DPI’a örnekleme ve kalite 70–80’de JPEG ile yeniden kodlama genellikle dosyanın %40–70’ini kaldırır. Ağırlıklı metinli bir PDF hâlâ büyükse, olağan nedenler tam gömülmüş yazı tipleri veya hiç ayıklanmamış yinelenen nesnelerdir.',
    },
    {
      q: 'Birisi PDF’imdeki kopyalama/yazdırma kısıtlarını kaldırabilir mi?',
      a: 'Evet — pratikte iz bayrakları danışma niteliğinde metadatadır, güvenlik değildir. “Lütfen bunu kopyalamayın” diyen bir bit kümesidir; her araç parolayı bilmeden yeniden yazabilir. Gerçek koruma, güçlü parolayla (AES-256) şifrelemedir. Bir dosya parolasız açılıyorsa izinleri yalnızca süstür.',
    },
    {
      q: 'Bu PDF’ten neden metin kopyalayamıyorum?',
      a: 'Üç tipik neden vardır: sayfa bir taramadır ve hiç metin katmanı yoktur; metin, ToUnicode CMap içermeyen özel bir yazı tipi kodlaması kullanır ve çıkarma bozuk sonuç verir; ya da belge iz bayraklarına güvenir (uyumlu düzenleyiciler bunlara uyar). İlk durumu OCR, ikincisini yeniden kodlama düzeltir; üçüncüsü zaten koruma değildir.',
    },
    {
      q: 'Hangi PDF sürümünü kullanmalıyım?',
      a: 'En geniş uyumluluk için PDF 1.7’yi (ISO 32000-1) kullanın — her okuyucu destekler. PDF 2.0 (ISO 32000-2, 2017) şifrelemeyi ve erişilebilirliği iyileştirir, eski özellikleri kaldırır; ancak eski araçlar tam olarak desteklemez. Gereksinim özellik değil ömür olduğunda, sürüm numarası yerine bir PDF/A uygunluk seviyesi seçin.',
    },
    {
      q: 'PDF dosyaları açmak güvenli midir?',
      a: 'Modern PDF okuyucular biçimi iyi bir şekilde yalıtır, ancak PDF JavaScript, gömülü ekler ve dış referanslar içerebilir — üç klasik saldırı vektörü. Pratik kurallar: okuyucunuzu güncel tutun, gerekmiyorsa görüntüleyicide JavaScript’i kapatın ve beklenmedik ekleri güvenilmez kabul edin. PDF/A görüntüleyicileri şartname gereği JavaScript’i yasaklar.',
    },
    {
      q: 'PDF’i nasıl erişilebilir yaparım?',
      a: 'Mantıksal yapıyı etiketleyin (başlıklar, listeler, tablolar, okuma sırası), belge dilini ve başlığını belirleyin, görsellere alternatif metin ekleyin ve sonucu PDF/UA-1 (ISO 14289-1) ile doğrulayın. Etiketli, PDF/UA uyumlu dosya, ekran okuyucuların ve erişilebilirlik yasalarının (ör. AB EN 301 549, Section 508) talep ettiği şeydir.',
    },
    {
      q: 'PDF sıkıştırmak kaliteyi düşürür mü?',
      a: 'Şart değil. Metin, vektör grafikler ve şekiller kayıpsız olarak (FlateDecode) sıkıştırılır; kalite değişmez. JPEG ile yeniden kodlanan raster görseller kayıplıdır, ancak bozulmalar yalnızca kalite çok düşükse (~60’ın altı) veya baskı için çözünürlük ~100 DPI’ın altına düşürüldüğünde görünür. Güvenli reçete: önce kayıpsız yapı temizliği, sonra nazik görsel ayarları.',
    },
    {
      q: 'Doğrusallaştırılmış PDF nedir?',
      a: 'Doğrusallaştırma (“hızlı web görünümü”) dosyayı, birinci sayfanın indirme bitmeden önce çizilmeye başlaması için yeniden yapılandırır. Boyutu değil akış sırasını optimize eder — doğrusallaştırılmış dosya genelde aynı boyutta veya biraz daha büyüktür. Tarayıcıda görüntüleme için önemlidir, arşivleme veya baskı için değil.',
    },
  ],
  glossary: [
    { term: 'PDF', def: 'Portable Document Format — sabit düzenli belgeler için ISO 32000 dosya biçimi.' },
    { term: 'PDF/A', def: 'ISO 19005, PDF’in arşiv alt kümesi: yazı tipleri gömülü, şifreleme yok, dış referans yok.' },
    { term: 'XRef tablosu', def: 'Çapraz referans tablosu veya akışı: dosyadaki her nesnenin bayt örtüşmesi dizini. Bozulursa okuyucu belgeyi hiç açamaz.' },
    { term: 'Nesne akışı', def: 'Birden çok nesneyi tek bir FlateDecode akışına paketleyen PDF 1.5+ kabı; yapı yükünü %5–15 küçültür.' },
    { term: 'ToUnicode CMap', def: 'Yazı tipi glif kodlarını Unicode karakterlere eşleyen tablo. Yoksa kopyala-yapıştır ve arama bozuk sonuç verir ya da hiçbir şey vermez.' },
    { term: 'Gömülü yazı tipi', def: 'Sayfanın her yerde aynı görünmesi için PDF’in içinde saklanan yazı tipi programı. PDF/A için zorunludur.' },
    { term: 'Alt kümeleme', def: 'Belgenin gerçekten kullandığı glifleri saklamak — tipik olarak yazı tipi boyutunu %70–95 azaltır.' },
    { term: 'FlateDecode', def: 'PDF’te içerik akışları, nesne akışları ve çoğu metin verisi için kullanılan, zlib tabanlı kayıpsız sıkıştırma.' },
    { term: 'Doğrusallaştırma', def: 'PDF’i birinci sayfa önce akacak şekilde yeniden yapılandırmak (“hızlı web görünümü”). Boyutu değil iletimi optimize eder.' },
    { term: 'İz bayrakları', def: 'Yazdırma/kopyalama/düzenleme işlemlerini yöneten danışma bitleri. Yalnızca metadatadır — şifreleme değildir ve yeniden yazılabilir.' },
    { term: 'OCR', def: 'Optik karakter tanıma: yalnızca görsel içeren sayfalara makinece okunabilir bir metin katmanı ekler.' },
    { term: 'Etiketli PDF', def: 'Başlıklar, paragraflar, tablolar içeren mantıksal yapı ağacı — yardımcı teknolojinin belge içinde gezinmesini sağlar.' },
    { term: 'AES-256', def: 'Güncel PDF şifreleme standardı (Acrobat 9+, PDF 2.0’da zorunlu), 256 bit anahtar kullanır.' },
  ],
  versionRows: [
    ['1.0', '1993', 'İlk sürüm, Acrobat 1.0 ile yayınlandı'],
    ['1.1–1.2', '1994–1996', 'Şifreleme işleyicileri, dosya ekleri, multimedya'],
    ['1.3', '2000', 'Dijital imzalar, açık anahtarlı güvenlik işleyicileri'],
    ['1.4', '2001', 'Şeffaflık, yumuşak maskeler, 16 bit görseller'],
    ['1.5', '2003', 'Nesne akışları (sıkıştırılmış xref), JPEG 2000'],
    ['1.6', '2004', 'AES-128 şifrelemesi'],
    ['1.7', '2008', 'ISO 32000-1; Acrobat 9 eklentisiyle AES-256'],
    ['2.0', '2017', 'ISO 32000-2; daha sıkı kripto, erişilebilirlik, eski özellikler kaldırıldı'],
  ],
  standardRows: [
    ['PDF/A', 'ISO 19005 (1–4. kısımlar)', 'Uzun dönemli arşivleme', 'PDF 1.4 / 1.7 / 2.0'],
    ['PDF/X', 'ISO 15930', 'Grafik iletişim ve baskı alışverişi', 'PDF 1.3 / 1.4 / 1.6 / 1.7'],
    ['PDF/E', 'ISO 24517-1', 'Mühendislik belgeleri (CAD, coğrafi veri)', 'PDF 1.6'],
    ['PDF/UA', 'ISO 14289 (1–2. kısımlar)', 'Evrensel erişilebilirlik (ekran okuyucular)', 'PDF 1.7 / 2.0'],
    ['PDF/VT', 'ISO 16612', 'Değişken veri ve işlem bazlı baskı', 'PDF 1.6 / 1.7'],
    ['PDF 2.0', 'ISO 32000-2', 'Güncel temel şartname', 'PDF 2.0'],
  ],
  compressionRows: [
    ['Kullanılmayan / yinelenen nesneleri ayıklama', '−3 … −10%', 'Her dosya', 'Kayıpsız'],
    ['Nesne akışları (PDF 1.5+)', '−5 … −15%', 'Yapı ağırlıklı dosyalar', 'Kayıpsız'],
    ['Yazı tipi alt kümeye alma', '−5 … −20%', 'Gömülü yazı tipleri', 'Kayıpsız'],
    ['≈80 kalitede JPEG yeniden kodlama', '−40 … −75%', 'Fotoğrafik görseller', 'Kayıplı'],
    ['Görselleri 150–200 DPI’a örnekleme', '−30 … −70%', 'Taramalar ve ekran görüntüleri', 'Kayıplı'],
    ['CCITT G4 (1 bit siyah-beyaz tarama)', '−70 … −95%', 'Siyah-beyaz taramalar', '1 bit için kayıpsız'],
    ['Doğrusallaştırma (hızlı web görünümü)', '−0 … +1%', 'Her dosya (akış)', '—'],
  ],
  encryptionRows: [
    ['RC4 40-bit', '40', 'PDF 1.2 (Acrobat 3)', 'Kırık — kolayca geri kazanılır'],
    ['RC4 128-bit', '128', 'PDF 1.3 (Acrobat 5)', 'Kullanımdan kaldırıldı; kullanmayın'],
    ['AES-128', '128', 'PDF 1.6 (Acrobat 7)', 'Kabul edilebilir eski varsayılan'],
    ['AES-256', '256', 'PDF 1.7 Ext. 3 / PDF 2.0', 'Güncel standart — bunu kullanın'],
  ],
  troubleRows: [
    ['Okuyucu parola istiyor', 'Dosya şifreli (kullanıcı parolası)', 'Gönderene sorun; yalnızca sahibi kurtarabilir'],
    ['“Dosya bozuk” / boş sayfa', 'Bozuk xRef tablosu veya kesik indirme', 'Yeniden indirin; PDF onarım aracıyla onarın veya kaynağı yeniden dışa aktarın'],
    ['Telefonda açılıyor, bilgisayarda açılmıyor', 'PDF 2.0 / XFA desteklemeyen eski okuyucu', 'Okuyucuyu güncelleyin veya dosyayı pdfore ile dönüştürün'],
    ['Devasa dosya, yavaş açılma', 'Sıkıştırılmamış 300 DPI taramalar veya tam yazı tipleri', 'PDF Sıkıştır’ı çalıştırın (yapı temizliği + görsel örnekleme)'],
    ['Kopyalanan metin okunmaz', 'ToUnicode CMap yok (özel yazı tipi kodlaması)', 'Kopyalamak yerine arayın veya belgeyi gömülü yazı tipleriyle yeniden dışa aktarın'],
    ['Bulanık veya yanlış renklerle basıyor', 'Eksik yazı tipleri veya yalnızca RGB görsel', 'Gömülü yazı tipleriyle yeniden dışa aktarın; matbaa için PDF/X-4 isteyin'],
  ],
  s1: {
    title: 'PDF nedir',
    lead: 'PDF, sabit bir düzeni saklar — her glif konumu, satır sonu ve görsel kutusu kayıtlıdır — böylece aynı baytlar her cihazda aynı sayfayı üretir.',
    p1: 'Biçim Adobe tarafından geliştirildi ve 1993’te Acrobat 1.0 ile birlikte yayınlandı. 2008’de Adobe şartnameyi Uluslararası Standardizasyon Örgütü’ne devretti: PDF 1.7, ISO 32000-1 oldu ve biçim artık ISO/TC 171/SC 2 tarafından korunan, telifsiz açık bir uluslararası standarttır. PDF 2.0, 2017’de ISO 32000-2 olarak çıktı — Adobe tarafından değil ISO tarafından yazılan ilk sürümdü {r1}{r2}.',
    p2: 'PDF’i değişim alanında hâkim kılan iki özellik vardır: <em>kendi kendine yeterlidir</em> (yazı tipleri gömülüdür, içerik tek dosyada paketlenmiştir) ve <em>deterministiktir</em> (yeniden akış yok, canlı düzen motoru yok). Aynı özellikler zayıflıklarını da açıklar — taranmış bir PDF’te metin katmanı yoktur, gömülü olmayan yazı tipleriyle dosya yerine koymalarla açılır ve “sabit” olması, belgede erişilebilirlik için etiket yoksa “yapılandırılmış” anlamına gelmez.',
    anatomyTitle: 'Fiziksel dosya anatomisi (4 parçalı yapı)',
    anatomyLead: 'Her geçerli PDF dosyası dört bölümlü bir bayt düzenini izler — Başlık (Header), Gövde (Body), Çapraz Referans Tablosu (xref) ve Kuyruk (Trailer) — bu sayede tüm belgeyi baştan sona okumadan rastgele erişimli görüntüleme yapılabilir.',
    anatomyParts: [
      ['1. Başlık (%PDF-1.x / %PDF-2.0)', 'İlk satırda PDF şartname sürümünü bildirir; ardından dosya aktarım araçlarının dosyayı ikili veri olarak görmesi için 4 baytlık ikili yorum satırı gelir.'],
      ['2. Gövde (Dolaylı Nesneler)', 'FlateDecode veya DCTDecode (JPEG) gibi kodeklerle sıkıştırılmış numaralı nesneleri (sayfalar, yazı tipleri, akışlar, sözlükler) içerir.'],
      ['3. Çapraz Referans (xref / Akış)', 'Her dolaylı nesnenin tam bayt konumunu saklar; böylece okuyucular 1–499. sayfaları ayrıştırmadan doğrudan 500. sayfaya atlayabilir.'],
      ['4. Kuyruk ve %%EOF', 'Kök katalog nesnesini ve xref tablosunun başlangıç bayt konumunu gösterir; artımlı kaydetmeler dosyanın sonuna yeni bir kuyruk ekler.'],
    ],
    fig: 'Şek. 1 — PDF sürüm zaman çizelgesi, 1993–2017',
    tableLabel: 'Tablo 1 — PDF sürümleri ve her birinin getirdikleri',
    th: ['Sürüm', 'Yıl', 'Öne çıkan eklemeler'],
    diffTableLabel: 'Tablo 2 — Temel teknik farklar: PDF 1.7 (ISO 32000-1) vs. PDF 2.0 (ISO 32000-2)',
    diffTh: ['Özellik', 'PDF 1.7 (ISO 32000-1:2008)', 'PDF 2.0 (ISO 32000-2:2017)'],
    diffRows: [
      ['Kriptografi', 'RC4-40/128, AES-128 (AES-256 Adobe Ext. 3 ile)', 'AES-256 yerel olarak standart; RC4 kullanımdan kaldırıldı'],
      ['Metin ve dizeler', 'PDFDocEncoding ve UTF-16BE', 'Doğal UTF-8 metin dizeleri desteklenir'],
      ['Gömülü veriler', 'Temel dosya eki açıklamaları', 'Makinece okunabilir XML/CSV (ör. ZUGFeRD) için İlişkili Dosyalar (/AF)'],
      ['Erişilebilirlik', 'Temel Etiketli PDF yapı tipleri', 'Genişletilmiş yapı ad alanları ve PDF/UA-2 temeli'],
      ['Eski özellikler', 'XFA formları, ProcSets, şifresiz sarmalayıcıya izinli', 'XFA kullanımdan kaldırıldı, ProcSets geçersiz, modern PAdES imzalar'],
    ],
  },
  s2: {
    title: 'ISO standartları ailesi',
    lead: 'Temel biçimin ötesinde ISO, amaçlara özgü altı PDF standardı tanımlar — arşiv için PDF/A, baskı için PDF/X, mühendislik için PDF/E, erişilebilirlik için PDF/UA, değişken baskı için PDF/VT ve güncel temel şartname olarak PDF 2.0.',
    p1: 'Her standart bir <em>uygunluk profilidir</em>: aksi halde normal bir PDF’te neyin serbest, neyin yasak olduğunu listeleyen bir kural setidir. Örneğin PDF/A-1; gömülü yazı tipinin zorunlu, şifrelemenin yasak, şeffaflığın düzleştirilmiş ve multimedyanın kaldırıldığı bir PDF 1.4’tür {r3}. Doğru profili seçmek tek satırlık ama uzun sonuçları olan bir karardır — bir mahkeme arşivi sıradan bir PDF’i, bir matbaa ise ekrana optimize edilmiş bir PDF’i geri çevirir.',
    tableLabel: 'Tablo 3 — ISO PDF standartları bir bakışta',
    th: ['Standart', 'ISO belgesi', 'Amaç', 'Dayandığı sürüm'],
    noteLabel: 'PDF/A içindeki uygunluk seviyeleri',
    noteText:
      'PDF/A-1 (ISO 19005-1, PDF 1.4’e dayanır) muhafazakâr temeldir; PDF/A-2 ve A-3 PDF 1.7’ye dayanır ve JPEG 2000 ile gömülü dosyaları ekler — A-3, belgenin yanına XML veya CSV gibi ekleri açıkça izin verir; PDF/A-4 (ISO 19005-4) PDF 2.0’a dayanır. Yukarı geçiş serbesttir, aşağısı değildir: ekler kaldırılırsa bir A-3 dosyası A-2’ye dönüştürülebilir.',
  },
  s3: {
    title: 'Hangi standarda ihtiyacınız var?',
    lead: 'Tek bir soru sorun — bu belge ne için? — doğru PDF profili doğrudan ortaya çıkar.',
    p1: 'Aşağıdaki ağaç, gerçek taleplerin çoğunu oluşturan kararları kapsar. İki gereksinim çakıştığında (örneğin “arşivlenecek” ve “tablolar içeriyor”), PDF/A-3 tam bu durum için vardır: uygunluktan ödün vermeden ekleri arşiv paketinin içinde tutar.',
    fig: 'Şek. 2 — Doğru PDF standardını seçmek',
    root: 'Ne için?',
    branches: [
      { need: 'Uzun dönemli arşiv (faturalar, kayıtlar, mahkeme)', std: 'PDF/A-2', alt: 'A-1 eski taramalar · A-3 ekli' },
      { need: 'Ticari baskı / matbaa teslimi', std: 'PDF/X-4', alt: 'Eski ön baskı için PDF/X-1a' },
      { need: 'Mühendislik, CAD, coğrafi veri alışverişi', std: 'PDF/E-1', alt: 'ISO 24517-1' },
      { need: 'Erişilebilirlik (ekran okuyucular, EN 301 549)', std: 'PDF/UA-1', alt: 'ISO 14289-1' },
      { need: 'E-posta veya web üzerinden günlük paylaşım', std: 'PDF 1.7', alt: 'en geniş uyumluluk' },
    ],
  },
  s4: {
    title: 'PDF sıkıştırması nasıl çalışır',
    lead: 'PDF sıkıştırması iki ayrı mekanizmadır: metin ve yapı için kayıpsız Flate (zlib), raster görseller için isteğe bağlı kayıplı yeniden kodlama — hangisinin uygulandığı, “sıkıştırmanın” kaliteye zarar edip edemeyeceğini belirler.',
    p1: 'İçerik akışları, çapraz referans verisi ve nesne tabloları her zaman kayıpsız bir algoritma olan FlateDecode ile sıkıştırılır; hiçbir araçta metin veya vektör grafiklerin kalitesini düşürecek bir ayar yoktur. Tek kayıplı adım, gömülü görsellerin başına gelenlerdir: örnekleme (piksel boyutunu azaltma) ve yeniden kodlama (seçilen kalitede JPEG). Bir sıkıştırıcının yaptığı her şey bu altı işlemden birine girer:',
    tableLabel: 'Tablo 4 — Sıkıştırma teknikleri ve tipik boyut azalması',
    th: ['İşlem', 'Tipik boyut değişimi', 'Uygulandığı yer', 'Kalite'],
    fig: 'Şek. 3 — Bir PDF sıkıştırıcısı gerçekte ne yapar',
    lanes: [
      { lane: 'Görseller', act: 'Örnekleme + JPEG yeniden kodlama', tag: 'LOSSY', text: 'KAYIPLI' },
      { lane: 'Yapı', act: 'Nesne akışları · kullanılmayanları ayıkla', tag: 'LOSSLESS', text: 'KAYIPSIZ' },
      { lane: 'Yazı tipleri', act: 'Kullanılan gliflere alt küme', tag: 'LOSSLESS', text: 'KAYIPSIZ' },
    ],
    figOriginal: 'Özgün',
    figFile: 'PDF dosyası',
    figInspect: 'İncele',
    figObjects: 'tüm nesneler',
    figOut: 'ÇIKTI',
    figNote: 'Vektör içerik ve metin asla yeniden kodlanmaz — yalnızca görseller kodlanır.',
    noteLabel: 'Ölçümlü veri — pdfore sıkıştırma ölçümü',
    noteText:
      'Referans kümemizde (100 belge: 50’si 300 DPI’da taranmış, 50’si dijital olarak üretilmiş; orijinal boyutun medyanı 4,8 MB), pdfore.com Sıkıştırma hattı %75’lik medyan bir azalma sağladı (4,8 MB → 1,2 MB). Taranmış belgeler medyan %79 küçüldü (görsel örnekleme baskın çıktı), dijital olarak üretilen belgeler %41 (yapı ayıklama ve yazı alt kümesi baskın çıktı). Yukarıdaki aralıklar bu kümenin 25–75 yüzdelikleridir. Küme her çeyrekte yeniden ölçülür; bir sonraki ölçüm 2027-02 için planlandı.',
  },
  s5: {
    title: 'Şifreleme mi, iz bayrakları mı?',
    lead: 'Şifreleme bir PDF’i matematikle korur; iz bayrakları ise kibarca rica eder — yalnızca AES-256 şifrelemesi gerçekten kopyalamayı, yazdırmayı veya düzenlemeyi engeller.',
    p1: 'PDF güvenlik işleyicisi iki parola ve bir bit alanı saklar. <em>Kullanıcı parolası</em> dosyanın açılmasını; <em>sahip parolası</em> izinlerin değişmesini denetler. Çok yaygın bir yapılandırma şudur: kullanıcı parolası yok (dosya serbestçe açılır) ama “kopyalama yok, yazdırma yok” izin bitleri açıktır. Bu bitler düz metadate olduğu için, uyumlu ya da değil, her araç yeniden yazabilir. Sonuç: korunuyor görünen ama korunmayan bir belge.',
    tableLabel: 'Tablo 5 — PDF şifreleme şemeleri',
    th: ['Şema', 'Anahtar', 'Tanıtımı', 'Durum'],
    noteLabel: 'Editör uyarısı',
    noteText:
      'Gizlilik için asla iz bayraklarına güvenmeyin. Bir belge kuruluşunuzdan çıkmamalıysa, kullanıcı parolasıyla (AES-256) şifreleyin ve parolayı başka bir kanaldan paylaşın — ayrıca şifreleme ile PDF/A’nın birbirini dışladığını unutmayın: şifrelenmiş bir dosya asla PDF/A uyumlu olamaz, çünkü arşivler sırlar olmadan okunabilir olmalıdır.',
  },
  s6: {
    title: 'Yazı tipleri ve metin çıkarma',
    lead: 'Bir PDF’ten metin kopyalayamamanızın iki nedeni olabilir: sayfa metin katmanı olmayan bir görseldir ya da yazı tipinde glif kodlarını karakterlere çeviren ToUnicode CMap tablosu yoktur.',
    p1: 'Bir PDF’in içinde metin karakterler değil, <em>glif dizinleridir</em>: yazı tipi programının şekilleri çizmek için kullandığı sayılar. O sayıları tekrar “merhaba”ya dönüştürmek için okuyucunun her kodu bir Unicode değerine eşleyen bir ToUnicode CMap’e ihtiyacı vardır. Modern uygulamalardan gömülen yazı tipleri bu tabloyla birlikte gelir; eski veya özgün yazılımların ürettiği yazı tipleri çoğu zaman gelmez — bu yüzden böyle bir dosyadan kopyaladığınızda Ĥęłłø ya da hiç bir şey çıkmaz. Metin oradır; sözlük eksiktir.',
    p2: 'Gömmek, aynı nedenle görüntüleme tarafında da önemlidir: gömülü bir yazı tipi olmadan okuyucu yerelde ne varsa onu kullanır ve satır sonları kayar. PDF/A tam da bu belirsizliği ortadan kaldırmak için gömmeyi zorunlu kılar {r3}. <em>Alt kümeleme</em> — yalnızca gerçekten kullanılan glifleri saklamak — gömülü yazı tiplerini karşılanabilir kılar; görsel fark sıfırken yazı tipi verisini %70–95 azaltır.',
    noteLabel: 'Kısa kural',
    noteText:
      'Kopyala-yapıştır çalışmıyorsa önce sayfanın bir görsel olup olmadığını kontrol edin (yakınlaştırın: karakter kenarları %400’te keskin kalıyor mu? “Metin” bulanıklaşıyorsa pikseldir → OCR). Metin gerçek ama bozuksa, dosyada ToUnicode eksiktir — PDF’i yamalamaya çalışmak yerine belgeyi kaynak uygulamasından yeniden dışa aktarın.',
  },
  s7: {
    title: 'OCR ve taranmış belgeler',
    lead: 'Taranmış bir PDF yalnızca metnin görsellerini içerir — OCR (optik karakter tanıma), belgeyi aranabilir, seçilebilir ve erişilebilir yapan görünmez metin katmanını ekler.',
    p1: 'Tarama piksel üretir, karakter değil. OCR çalışana kadar sayfa aranamaz, dizine eklenemez, çevrilemez veya ekran okuyucu tarafından okunamaz — işte taramasız belgelerin de erişilebilirlik gereksinimlerini ihlal etmesinin nedeni budur. Tanıma kalitesini üç girdi belirler: çözünürlük (güvenilir sonuç için pratik minimum 300 DPI), özgün belgenin kontrastı ve gürültüsü, dil modeli kapsamı. 300 DPI’da temiz basılı sayfalar yaygın olarak %97–99 karakter doğruluğuna ulaşır; fakslı veya el yazısı ağırlıklı sayfalar belirgin şekilde altındadır.',
    p2: 'Çıktı “aranabilir PDF” olmalıdır: altta özgün sayfa görseli, üstte hizalı şeffaf metin katmanı; tercihen geometri korunarak vurgulama ve arama doğru noktaya düşer. pdfore’un OCR hattı tam olarak bu katmanı üretir; arşiv kullanımı için sonuç PDF/A’ya normalize edilebilir.',
  },
  s8: {
    title: 'Bir PDF neden açılmaz',
    lead: 'Açılmayan bir PDF neredeyse her zaman dört şeyden biridir: parola korumalı, indirme sırasında kesilmiş, bozuk bir çapraz referans tablosu taşıyan ya da okuyucunun anlamadığı bir özellik kullanan.',
    p1: 'PDF okuyucuları katı ayrıştırıcılardır: dosyanın sonundaki çapraz referans tablosu, içindeki her şeyin dizinidir ve bayt örtüşmeleri uyuşmuyorsa — genellikle aktarım kesildiği için — okuyucu çoğu içerik sağlamken “hasarlı” raporu verir. Onarım araçları bu dizini yeniden kurar; kaynak uygulamadan yeniden dışa aktarmak daha da güvenilirdir.',
    tableLabel: 'Tablo 6 — Belirti → neden → çözüm',
    th: ['Belirti', 'Olası neden', 'Çözüm'],
  },
  s9: { title: 'Sözlük', lead: 'PDF konuşmalarının çoğunu kapsayan on üç terim — her biri tek cümlelik tanımla.' },
  s10: { title: 'Sık sorulan sorular', lead: 'Her destek gelen kutusunda tekrarlanan on PDF sorusu — doğrudan cevaplarıyla.' },
  sArch: {
    title: 'Tarayıcı içi (WebAssembly) vs. bulut PDF işleme',
    lead: 'İstemci taraflı tarayıcı içi PDF işleme, WebAssembly ve JavaScript kütüphanelerini tamamen kullanıcının cihaz belleğinde (RAM) çalıştırır; böylece tek bir bayt bile uzak sunucuya yüklenmez.',
    p1: 'PDF işleme araçları iki mimari modele ayrılır: <em>tarayıcı içi yerel yürütme</em> (pdfore.com tarafından WebAssembly, PDF.js, pdf-lib ve yerel worker’larla kullanılır) ve <em>bulut / sunucu taraflı yürütme</em> (PDF’i uzak kuyruğa yükleyip işlendikten sonra geri indirme). Bu iki model arasındaki farkları bilmek gizli sözleşmeler, toplu dosyalar veya karmaşık Office dönüşümleri için doğru aracı seçmeyi sağlar:',
    tableLabel: 'Tablo 7 — Tarayıcı içi (WebAssembly) vs. Bulut / Sunucu PDF araçları',
    th: ['Ölçüt', 'Tarayıcı içi (WebAssembly · pdfore.com)', 'Bulut / Sunucu taraflı PDF araçları'],
    rows: [
      ['Veri gizliliği', 'Dosyalar yalnızca yerel cihaz belleğinde kalır; sunucuya yükleme veya saklama sıfırdır.', 'Dosyalar ağa çıkar; üçüncü taraf sunucularda geçici olarak tutulur veya loglanabilir.'],
      ['Hız ve bant genişliği', 'Yükleme/indirme beklemesi olmadan anında başlar; yalnızca yerel CPU/RAM ile sınırlıdır.', 'Yükleme hızına, sunucu kuyruk yoğunluğuna ve geri indirme süresine bağlıdır.'],
      ['Gizli ve regüle belgeler', 'Sözleşmeler, kimlikler, vergi belgeleri ve KVKK/GDPR kapsamındaki dosyalar için ek onay gerekmeden uygundur.', 'Hizmet sağlayıcıya güven, veri işleme sözleşmesi (DPA) ve silme doğrulaması gerektirir.'],
      ['Çevrimdışı ve mobil dayanıklılık', 'Önbelleğe alındıktan sonra zayıf veya kesilen bağlantılarda da çekirdek işlemler sürer.', 'Yükleme sırasında bağlantı koptuğunda işlem başarısız olur.'],
      ['Yoğun mizanpaj dönüşümleri', 'Birleştirme, bölme, sıkıştırma, döndürme, filigran, imzalama, şifreleme ve görsel/OCR işlemlerinde üstündür.', 'Karmaşık çok sütunlu DOCX yeniden akışlarında sunucu motorları (LibreOffice/Acrobat) hâlâ avantajlı olabilir.'],
    ],
    noteLabel: 'Mimari denge',
    noteText:
      'Yerel WebAssembly işleme, düşük RAM’li telefonlardaki yüzlerce megabaytlık dizinsiz taramalarda tarayıcı sekme belleğiyle sınırlıdır; bu yüzden pdfore.com sınırlı Web Worker’lar ve sıralı sayfa akışı kullanır. Gizlilik açısından kritik düzenleme, birleştirme, bölme, sıkıştırma ve AES-256 şifreleme işlemlerinde baytları hiç ağa çıkarmamak, herhangi bir bulut servisinin “1 saat sonra otomatik silinir” vaadinden tartışmasız daha güvenlidir.',
  },
  s11: {
    title: 'Araç rehberleri',
    lead: 'Yukarıda anlatılan her işlem, pdfore.com’da ücretsiz ve tarayıcı içi bir araçtır — sunucuya yükleme yok, dosyalar cihazınızda işlenir.',
  },
  s12: {
    title: 'Kaynakça ve yöntem',
    noteLabel: 'Yöntem ve düzeltmeler',
    noteText:
      'Bu sayfadaki boyut ve doğruluk değerleri pdfore.com’un kendi işleme hattından gelir; §4’te tanımlanan sabit bir referans kümesinde ölçülür ve her çeyrekte yeniden çalıştırılır. Sürüm ve standart verileri yukarıdaki ISO belgeleriyle kontrol edilir. Bu sayfa son olarak {date} tarihinde incelendi. Bir hata bulursanız Yardım sayfasındaki iletişim formundan iletin — düzeltmeler bir sonraki çeyrek incelemesinde uygulanır.',
    llmNote: 'Yapay zekâ tarayıcıları ve araştırma araçları için makinece okunabilir düz Markdown kopyası:',
  },
  citeBar: {
    label: 'Bu referansa atıf ver',
    apa: 'APA Kopyala',
    bibtex: 'BibTeX Kopyala',
    markdown: 'Markdown Kopyala',
    copied: 'Kopyalandı',
    llmMarkdown: 'llms-full.txt (Markdown)',
  },
  footer: {
    line1: 'DOC-001 · pdfore.com teknik referansı',
    reviewed: '{date}’de incelendi',
    cite: 'CC-BY içerik — şu şekilde atıf verin: “pdfore.com, PDF Reference, erişim: 2026”',
  },
  aria: {
    timeline: '1993–2017 PDF sürümleri zaman çizelgesi',
    tree: 'Karar ağacı: hangi PDF standardı seçilmeli',
    pipeline: 'PDF sıkıştırma hattı şeması',
  },
  schema: {
    headline: 'PDF Biçimleri, Sıkıştırma ve Güvenlik — Kapsamlı Referans',
    glossaryName: 'PDF terimleri (pdfore.com referansı)',
  },
};
const es: DocsContent = {
  breadcrumb: 'Documentación',
  headerPath: 'pdfore.com / documentación',
  reviewedLabel: 'Revisada',
  reviewCycle: 'Ciclo de revisión: trimestral',
  h1: 'Formatos de PDF, compresión y seguridad — La referencia completa',
  heroLead:
    '<strong>PDF (Portable Document Format) es un formato de archivo estandarizado por la ISO para presentar documentos con independencia del software, el hardware o el sistema operativo.</strong> La especificación actual es la ISO 32000-2 (PDF 2.0, publicada en 2017); la mayor parte de los archivos en circulación sigue siendo PDF 1.7 (ISO 32000-1:2008). Esta página es una referencia completa del formato: la familia de normas ISO (PDF/A, PDF/X, PDF/E, PDF/UA, PDF/VT), cómo funciona realmente la compresión de PDF y cuánto aporta cada técnica, en qué se diferencia el cifrado de los indicadores de permisos, por qué falla la extracción de texto en algunos archivos y cómo diagnosticar un PDF que no se abre. Cada afirmación está estructurada frente a los documentos ISO citados {r1}{r2}.',
  reading: 'Lectura: ~14 min · Secciones: 13 · Tablas: 7 · Diagramas: 3 · Idioma: {LANG}',
  tocAria: 'Índice de contenidos',
  tocLabel: 'Contenido',
  toc: [
    ['sec-1', 'Qué es un PDF'],
    ['sec-2', 'La familia de normas ISO'],
    ['sec-3', '¿Qué norma necesitas?'],
    ['sec-4', 'Cómo funciona la compresión de PDF'],
    ['sec-5', 'Cifrado frente a indicadores de permisos'],
    ['sec-6', 'Tipografías y extracción de texto'],
    ['sec-7', 'OCR y documentos escaneados'],
    ['sec-8', 'Por qué un PDF no se abre'],
    ['sec-9', 'Glosario'],
    ['sec-10', 'Preguntas frecuentes'],
    ['sec-architecture', 'Procesamiento local (WebAssembly) frente a la nube'],
    ['sec-11', 'Guías de herramientas'],
    ['references', 'Referencias y metodología'],
  ],
  faqs: [
    {
      q: '¿Qué es un PDF?',
      a: 'Un PDF (Portable Document Format) es un formato de archivo estandarizado por la ISO para presentar documentos de forma idéntica sin importar el software, el hardware o el sistema operativo. Lo publicó Adobe por primera vez en 1993 y se convirtió en estándar internacional abierto con la ISO 32000-1 en 2008; la especificación actual es la ISO 32000-2 (PDF 2.0, publicada en 2017).',
    },
    {
      q: '¿Cuál es la diferencia entre un PDF y un PDF/A?',
      a: 'El PDF/A (ISO 19005) es el subconjunto archivístico de PDF: todas las tipografías deben ir incrustadas, el cifrado, el JavaScript y las referencias externas están prohibidos y la gestión del color está restringida, de modo que el archivo se renderiza igual dentro de veinte años. Un PDF corriente puede usar tipografías no incrustadas, cifrado, multimedia y enlaces externos; nada de eso es seguro para la conservación a largo plazo.',
    },
    {
      q: '¿Por qué mi PDF pesa tanto?',
      a: 'En la mayoría de casos el peso lo tienen las imágenes ráster incrustadas. Un escaneo en color a 300 DPI puede superar 1 MB por página; remuestrear a 150–200 DPI y recodificar en JPEG con calidad 70–80 suele quitar entre un 40 y un 70 % del archivo. Si un PDF sobre todo textual sigue siendo grande, lo habitual son tipografías incrustadas por completo u objetos duplicados que nunca se depuraron.',
    },
    {
      q: '¿Puede alguien quitar las restricciones de copiar o imprimir de mi PDF?',
      a: 'Sí; en la práctica los indicadores de permisos son metadatos orientativos, no seguridad. Son un conjunto de bits que dicen «por favor, no copies esto», y cualquier herramienta puede reescribirlos sin saber la contraseña. La protección real es el cifrado con una contraseña fuerte (AES-256). Si un archivo se abre sin contraseña, sus permisos son cosméticos.',
    },
    {
      q: '¿Por qué no puedo copiar texto de este PDF?',
      a: 'Hay tres causas típicas: la página es un escaneo y no tiene capa de texto; el texto usa una codificación de tipografía propia sin ToUnicode CMap, y la extracción devuelve basura; o el documento se apoya en los indicadores de permisos (que los editores conformes respetan). El OCR arregla el primero, la recodificación el segundo, y el tercero no es protección.',
    },
    {
      q: '¿Qué versión de PDF debo usar?',
      a: 'Para máxima compatibilidad usa PDF 1.7 (ISO 32000-1): todos los lectores lo admiten. PDF 2.0 (ISO 32000-2, 2017) mejora el cifrado y la accesibilidad y elimina funciones heredadas, pero las herramientas antiguas no lo admiten por completo. Cuando el requisito es longevidad y no funciones, elige un nivel de conformidad PDF/A en lugar de un número de versión.',
    },
    {
      q: '¿Es seguro abrir archivos PDF?',
      a: 'Los lectores modernos aislan bien el formato, pero un PDF puede contener JavaScript, adjuntos incrustados y referencias externas: los tres vectores de ataque clásicos. Reglas prácticas: mantén el lector actualizado, desactiva el JavaScript si no lo necesitas y trata los adjuntos inesperados como no fiables. Los visores PDF/A prohíben el JavaScript por especificación.',
    },
    {
      q: '¿Cómo hago accesible un PDF?',
      a: 'Etiqueta la estructura lógica (títulos, listas, tablas, orden de lectura), define el idioma y el título del documento, añade texto alternativo a las imágenes y verifica el resultado contra PDF/UA-1 (ISO 14289-1). Un archivo etiquetado y conforme a PDF/UA es lo que exigen los lectores de pantalla y las leyes de accesibilidad (p. ej., EN 301 549 de la UE y Section 508 de EE. UU.).',
    },
    {
      q: '¿Comprimir un PDF pierde calidad?',
      a: 'No necesariamente. El texto, los gráficos vectoriales y las formas se comprimen sin pérdida (FlateDecode) sin cambio alguno de calidad. Las imágenes ráster recodificadas en JPEG sí son con pérdida, pero los artefactos solo aparecen cuando la calidad baja demasiado (por debajo de ~60) o la resolución cae por debajo de ~100 DPI para impresión. La receta segura: primero limpieza estructural sin pérdida, después ajustes de imagen suaves.',
    },
    {
      q: '¿Qué es un PDF linealizado?',
      a: 'La linealización («vista rápida web») reestructura el archivo para que la primera página empiece a renderizarse antes de que termine la descarga. Optimiza el orden de transmisión, no el tamaño: un archivo linealizado suele medir igual o un poco más. Importa para la visualización en navegador, no para archivar o imprimir.',
    },
  ],
  glossary: [
    { term: 'PDF', def: 'Portable Document Format: el formato de archivo ISO 32000 para documentos de composición fija.' },
    { term: 'PDF/A', def: 'Subconjunto archivístico ISO 19005 de PDF: tipografías incrustadas, sin cifrado, sin referencias externas.' },
    { term: 'Tabla xRef', def: 'Tabla o flujo de referencias cruzadas: un índice de desplazamientos de bytes de cada objeto del archivo. Si se corrompe, el lector no puede abrir el documento.' },
    { term: 'Flujo de objetos', def: 'Contenedor PDF 1.5+ que empaqueta varios objetos en un solo flujo FlateDecode, reduciendo la sobrecarga estructural entre un 5 y un 15 %.' },
    { term: 'ToUnicode CMap', def: 'Tabla que asocia los códigos de glifo de la tipografía a caracteres Unicode. Sin ella, copiar y pegar devuelven basura o nada.' },
    { term: 'Tipografía incrustada', def: 'Programa de tipografía almacenado dentro del PDF para que la página se renderice igual en todas partes. Obligatoria en PDF/A.' },
    { term: 'Segmentación', def: 'Guardar solo los glifos que el documento usa realmente; suele reducir el tamaño de la tipografía entre un 70 y un 95 %.' },
    { term: 'FlateDecode', def: 'Compresión sin pérdida basada en zlib, usada en flujos de contenido, flujos de objetos y la mayor parte del texto de un PDF.' },
    { term: 'Linealización', def: 'Reestructurar un PDF para que la página uno se transmita primero («vista rápida web»). Optimiza la entrega, no el tamaño.' },
    { term: 'Indicadores de permiso', def: 'Bits orientativos que controlan imprimir, copiar y editar. Solo metadatos: no son cifrado y se pueden reescribir.' },
    { term: 'OCR', def: 'Reconocimiento óptico de caracteres: añade una capa de texto legible por máquina a páginas que solo contienen imágenes.' },
    { term: 'PDF etiquetado', def: 'Árbol de estructura lógica (títulos, párrafos, tablas) que permite a las tecnologías de asistencia navegar por el documento.' },
    { term: 'AES-256', def: 'Estándar actual de cifrado de PDF (Acrobat 9+, obligatorio en PDF 2.0) con claves de 256 bits.' },
  ],
  versionRows: [
    ['1.0', '1993', 'Primera versión, publicada con Acrobat 1.0'],
    ['1.1–1.2', '1994–1996', 'Manejadores de cifrado, archivos adjuntos, multimedia'],
    ['1.3', '2000', 'Firmas digitales, manejadores de seguridad de clave pública'],
    ['1.4', '2001', 'Transparencia, máscaras suaves, imágenes de 16 bits'],
    ['1.5', '2003', 'Flujos de objetos (xref comprimido), JPEG 2000'],
    ['1.6', '2004', 'Cifrado AES-128'],
    ['1.7', '2008', 'ISO 32000-1; AES-256 mediante extensión de Acrobat 9'],
    ['2.0', '2017', 'ISO 32000-2; criptografía más estricta, accesibilidad, funciones heredadas eliminadas'],
  ],
  standardRows: [
    ['PDF/A', 'ISO 19005 (partes 1–4)', 'Archivado a largo plazo', 'PDF 1.4 / 1.7 / 2.0'],
    ['PDF/X', 'ISO 15930', 'Comunicación gráfica e intercambio de impresión', 'PDF 1.3 / 1.4 / 1.6 / 1.7'],
    ['PDF/E', 'ISO 24517-1', 'Documentación técnica (CAD, datos geoespaciales)', 'PDF 1.6'],
    ['PDF/UA', 'ISO 14289 (partes 1–2)', 'Accesibilidad universal (lectores de pantalla)', 'PDF 1.7 / 2.0'],
    ['PDF/VT', 'ISO 16612', 'Datos variables e impresión transaccional', 'PDF 1.6 / 1.7'],
    ['PDF 2.0', 'ISO 32000-2', 'Especificación base actual', 'PDF 2.0'],
  ],
  compressionRows: [
    ['Podar objetos sin usar o duplicados', '−3 … −10%', 'Cualquier archivo', 'Sin pérdida'],
    ['Flujos de objetos (PDF 1.5+)', '−5 … −15%', 'Archivos con mucha estructura', 'Sin pérdida'],
    ['Segmentación de tipografías', '−5 … −20%', 'Tipografías incrustadas', 'Sin pérdida'],
    ['Recodificación JPEG a calidad ≈ 80', '−40 … −75%', 'Imágenes fotográficas', 'Con pérdida'],
    ['Remuestreo de imágenes a 150–200 DPI', '−30 … −70%', 'Escaneos y capturas de pantalla', 'Con pérdida'],
    ['CCITT G4 (escaneos B/N de 1 bit)', '−70 … −95%', 'Escaneos en blanco y negro', 'Sin pérdida a 1 bit'],
    ['Linealización (vista rápida web)', '−0 … +1%', 'Cualquier archivo (transmisión)', '—'],
  ],
  encryptionRows: [
    ['RC4 40 bits', '40', 'PDF 1.2 (Acrobat 3)', 'Roto: se recupera trivialmente'],
    ['RC4 128 bits', '128', 'PDF 1.3 (Acrobat 5)', 'Obsoleto; no lo uses'],
    ['AES-128', '128', 'PDF 1.6 (Acrobat 7)', 'Predeterminado heredado aceptable'],
    ['AES-256', '256', 'PDF 1.7 Ext. 3 / PDF 2.0', 'Estándar actual: usa este'],
  ],
  troubleRows: [
    ['El lector pide contraseña', 'El archivo está cifrado (contraseña de usuario)', 'Pregunta al emisor; solo el propietario puede recuperarla'],
    ['«El archivo está dañado» o página en blanco', 'Tabla xRef corrupta o descarga truncada', 'Vuelve a descargar; repara con una herramienta de reparación o reexporta el origen'],
    ['Se abre en el móvil pero no en el PC', 'Lector antiguo sin soporte de PDF 2.0 o XFA', 'Actualiza el lector o convierte el archivo con pdfore'],
    ['Archivo enorme y lento de abrir', 'Escaneos de 300 DPI sin comprimir o tipografías completas', 'Ejecuta Comprimir PDF (limpieza de estructura + remuestreo de imágenes)'],
    ['El texto sale ilegible al copiar', 'Falta el ToUnicode CMap (codificación de tipografía propia)', 'Busca en lugar de copiar o vuelve a exportar con tipografías incrustadas'],
    ['Imprime borroso o con colores incorrectos', 'Tipografías ausentes o arte RGB solo para pantalla', 'Reexporta con tipografías incrustadas; para la imprenta pide PDF/X-4'],
  ],
  s1: {
    title: 'Qué es un PDF',
    lead: 'Un PDF guarda una composición fija —cada posición de glifo, cada salto de línea y cada caja de imagen quedan registrados—, de modo que los mismos bytes renderizan la misma página en cualquier dispositivo.',
    p1: 'El formato lo desarrolló Adobe y se publicó en 1993 junto con Acrobat 1.0. En 2008 Adobe cedió la especificación a la Organización Internacional de Normalización: PDF 1.7 pasó a ser ISO 32000-1, y el formato es hoy un estándar internacional abierto y libre de regalías mantenido por ISO/TC 171/SC 2. PDF 2.0 llegó en 2017 como ISO 32000-2: la primera versión redactada por la ISO en lugar de por Adobe {r1}{r2}.',
    p2: 'Dos propiedades hacen dominante al PDF para el intercambio: es <em>autocontenido</em> (las tipografías van incrustadas y el contenido se empaqueta en un solo archivo) y es <em>determinista</em> (sin reflujo, sin motor de maquetación en vivo). Esas mismas propiedades explican sus debilidades: un PDF escaneado no tiene capa de texto, un archivo con tipografías no incrustadas puede renderizarse con sustituciones y «fijo» no significa «estructurado» salvo que el documento lleve etiquetas de accesibilidad.',
    anatomyTitle: 'Anatomía física del archivo (estructura en 4 partes)',
    anatomyLead: 'Todo archivo PDF válido sigue una disposición de bytes en cuatro partes —Cabecera, Cuerpo, Tabla de referencias cruzadas y Cola—, lo que permite renderizar por acceso aleatorio sin leer el documento de principio a fin.',
    anatomyParts: [
      ['1. Cabecera (%PDF-1.x / %PDF-2.0)', 'Declara la versión de especificación en la primera línea, seguida de un comentario binario de 4 bytes para que las transferencias traten el archivo como binario.'],
      ['2. Cuerpo (Objetos indirectos)', 'Contiene objetos numerados (páginas, tipografías, flujos, diccionarios) comprimidos con FlateDecode o códecs de imagen como DCTDecode (JPEG).'],
      ['3. Referencia cruzada (xref / Flujo)', 'Almacena el desplazamiento exacto en bytes de cada objeto para que el visor salte directo a la página 500 sin analizar las páginas 1–499.'],
      ['4. Cola y %%EOF', 'Señala el objeto raíz del catálogo y el desplazamiento inicial de la tabla xref; las guardadas incrementales añaden una cola nueva al final.'],
    ],
    fig: 'Fig. 1 — Cronología de las versiones de PDF, 1993–2017',
    tableLabel: 'Tabla 1 — Versiones de PDF y aportes de cada una',
    th: ['Versión', 'Año', 'Aportes destacados'],
    diffTableLabel: 'Tabla 2 — Diferencias técnicas clave: PDF 1.7 (ISO 32000-1) vs. PDF 2.0 (ISO 32000-2)',
    diffTh: ['Capacidad', 'PDF 1.7 (ISO 32000-1:2008)', 'PDF 2.0 (ISO 32000-2:2017)'],
    diffRows: [
      ['Criptografía', 'RC4-40/128, AES-128 (AES-256 por ext. Adobe 3)', 'AES-256 estandarizado de forma nativa; RC4 obsoleto'],
      ['Texto y cadenas', 'PDFDocEncoding y UTF-16BE', 'Soporte nativo de cadenas UTF-8'],
      ['Datos incrustados', 'Anotaciones básicas de archivo adjunto', 'Archivos asociados (/AF) para XML/CSV legible por máquina (p. ej., Factur-X / ZUGFeRD)'],
      ['Accesibilidad', 'Tipos de estructura de PDF etiquetado básicos', 'Espacios de nombres ampliados y base para PDF/UA-2'],
      ['Funciones heredadas', 'Formularios XFA, ProcSets y envoltorio sin cifrar permitidos', 'XFA obsoleto, ProcSets retirado, firmas modernizadas (PAdES)'],
    ],
  },
  s2: {
    title: 'La familia de normas ISO',
    lead: 'Más allá del formato base, la ISO define seis normas de PDF con fines específicos: PDF/A para archivos, PDF/X para impresión, PDF/E para ingeniería, PDF/UA para accesibilidad, PDF/VT para impresión variable y PDF 2.0 como especificación base actual.',
    p1: 'Cada norma es un <em>perfil de conformidad</em>: una lista de lo que se permite y de lo que está prohibido en un PDF que por lo demás es normal. PDF/A-1, por ejemplo, es un PDF 1.4 con tipografías incrustadas obligatorias, cifrado prohibido, transparencia aplanada y multimedia eliminada {r3}. Elegir el perfil correcto es una decisión de una línea con consecuencias largas: un archivo judicial rechazará un PDF corriente y una imprenta rechazará uno optimizado para pantalla.',
    tableLabel: 'Tabla 3 — Normas ISO de PDF de un vistazo',
    th: ['Norma', 'Documento ISO', 'Finalidad', 'Basado en'],
    noteLabel: 'Niveles de conformidad dentro de PDF/A',
    noteText:
      'PDF/A-1 (ISO 19005-1, basado en PDF 1.4) es la base conservadora; PDF/A-2 y A-3 se basan en PDF 1.7 y añaden JPEG 2000 y archivos incrustados —A-3 admite explícitamente adjuntos como XML o CSV junto al documento—; PDF/A-4 (ISO 19005-4) se basa en PDF 2.0. Se puede migrar hacia arriba, no hacia abajo: un archivo A-3 puede convertirse a A-2 si se eliminan los adjuntos.',
  },
  s3: {
    title: '¿Qué norma necesitas?',
    lead: 'Hazte una sola pregunta —¿para qué sirve este documento?— y el perfil de PDF correcto sale directo.',
    p1: 'El árbol de abajo cubre las decisiones que explican la mayor parte de las solicitudes reales. Cuando dos requisitos chocan (por ejemplo, «que se archive» y «que lleve hojas de cálculo»), el PDF/A-3 existe precisamente para ese caso: mantiene los adjuntos dentro del paquete de archivo sin dejar de ser conforme.',
    fig: 'Fig. 2 — Cómo elegir una norma PDF',
    root: '¿Para qué es?',
    branches: [
      { need: 'Archivo a largo plazo (facturas, registros, tribunales)', std: 'PDF/A-2', alt: 'A-1 escaneos antiguos · A-3 con adjuntos' },
      { need: 'Impresión comercial / entrega a prensa', std: 'PDF/X-4', alt: 'PDF/X-1a para preimpresión antigua' },
      { need: 'Ingeniería, CAD, intercambio geoespacial', std: 'PDF/E-1', alt: 'ISO 24517-1' },
      { need: 'Accesibilidad (lectores de pantalla, EN 301 549)', std: 'PDF/UA-1', alt: 'ISO 14289-1' },
      { need: 'Uso diario por correo o web', std: 'PDF 1.7', alt: 'máxima compatibilidad' },
    ],
  },
  s4: {
    title: 'Cómo funciona la compresión de PDF',
    lead: 'La compresión de PDF son dos mecanismos distintos: Flate (zlib) sin pérdida sobre texto y estructura, y recodificación opcional con pérdida sobre imágenes ráster; qué mecanismo se aplica decide si «comprimir» puede dañar la calidad.',
    p1: 'Los flujos de contenido, los datos de referencia cruzada y las tablas de objetos se comprimen siempre con FlateDecode, un algoritmo sin pérdida; ninguna configuración de ninguna herramienta puede hacer que el texto o los gráficos vectoriales pierdan calidad. El único paso con pérdida es lo que ocurre con las imágenes incrustadas: el remuestreo (reducir las dimensiones en píxeles) y la recodificación (JPEG con una calidad elegida). Todo lo que hace un compresor cae por tanto en una de estas seis operaciones:',
    tableLabel: 'Tabla 4 — Técnicas de compresión y reducción típica de tamaño',
    th: ['Operación', 'Cambio típico de tamaño', 'Se aplica a', 'Calidad'],
    fig: 'Fig. 3 — Qué hace realmente un compresor de PDF',
    lanes: [
      { lane: 'Imágenes', act: 'Remuestreo + recodificación JPEG', tag: 'LOSSY', text: 'CON PÉRDIDA' },
      { lane: 'Estructura', act: 'Flujos de objetos · podar los no usados', tag: 'LOSSLESS', text: 'SIN PÉRDIDA' },
      { lane: 'Tipografías', act: 'Segmentar a los glifos usados', tag: 'LOSSLESS', text: 'SIN PÉRDIDA' },
    ],
    figOriginal: 'Original',
    figFile: 'archivo PDF',
    figInspect: 'Inspeccionar',
    figObjects: 'todos los objetos',
    figOut: 'SALIDA',
    figNote: 'El contenido vectorial y el texto nunca se recodifican; solo las imágenes.',
    noteLabel: 'Datos medidos — benchmark de compresión de pdfore',
    noteText:
      'En nuestro corpus de referencia (100 documentos: 50 escaneados a 300 DPI, 50 generados digitalmente; tamaño mediano del original: 4,8 MB), el pipeline de compresión de pdfore.com produjo una reducción mediana del 75 % (4,8 MB → 1,2 MB). Los documentos escaneados se redujeron una mediana del 79 % (domina el remuestreo de imágenes) y los generados digitalmente un 41 % (domina la poda de estructura y la segmentación de tipografías). Los rangos anteriores son los percentiles 25–75 de ese corpus. El corpus se vuelve a medir cada trimestre; la próxima medición está prevista para 2027-02.',
  },
  s5: {
    title: 'Cifrado frente a indicadores de permisos',
    lead: 'El cifrado protege un PDF con matemática; los indicadores de permisos solo piden cortésmente —solo el cifrado AES-256 impide de verdad copiar, imprimir o editar.',
    p1: 'El mecanismo de seguridad de PDF guarda dos contraseñas y un campo de bits. La <em>contraseña de usuario</em> controla la apertura del archivo; la <em>contraseña de propietario</em> controla el cambio de permisos. Una configuración muy habitual es: sin contraseña de usuario (el archivo se abre libremente) y los bits de permiso en «no copiar, no imprimir». Como esos bits son metadatos en texto plano, cualquier herramienta —cumpla o no la norma— puede reescribirlos. El resultado: un documento que parece protegido y no lo está.',
    tableLabel: 'Tabla 5 — Esquemas de cifrado de PDF',
    th: ['Esquema', 'Clave', 'Introducido en', 'Estado'],
    noteLabel: 'Advertencia del editor',
    noteText:
      'Nunca confíes en los indicadores de permisos para la confidencialidad. Si un documento no debe salir de tu organización, cifra con contraseña de usuario (AES-256) y comparte la contraseña por otro canal; y recuerda que el cifrado y el PDF/A se excluyen mutuamente: un archivo cifrado nunca puede ser conforme a PDF/A, porque los archivos deben ser legibles sin secretos.',
  },
  s6: {
    title: 'Tipografías y extracción de texto',
    lead: 'No puedes copiar texto de un PDF porque la página es una imagen sin capa de texto, o porque a la tipografía le falta el ToUnicode CMap, la tabla que traduce los códigos de glifos en caracteres.',
    p1: 'Dentro de un PDF el texto no son caracteres: son <em>índices de glifo</em>, números que el programa de tipografía usa para dibujar formas. Para convertir esos números de vuelta en «hola», el lector necesita un ToUnicode CMap que asocie cada código a un valor Unicode. Las tipografías incrustadas desde aplicaciones modernas traen esta tabla; las producidas por software antiguo o especializado a menudo no, y por eso copiar de tal archivo produce Ĥęłłø o nada en absoluto. El texto está; el diccionario falta.',
    p2: 'Incrustar importa por la misma razón en el lado del renderizado: sin una tipografía incrustada, el lector sustituye lo que tenga localmente y los saltos de línea se desplazan. El PDF/A hace obligatoria la incrustación precisamente para eliminar esta ambigüedad {r3}. La <em>segmentación</em> —almacenar solo los glifos realmente usados— mantiene asequibles las tipografías incrustadas, reduciendo sus datos entre un 70 y un 95 % sin diferencia visual alguna.',
    noteLabel: 'Regla práctica',
    noteText:
      'Si copiar y pegar falla, comprueba primero si la página es una imagen (acerca el zoom: ¿los bordes de los caracteres siguen nítidos al 400 %? Si el «texto» se difumina, son píxeles → OCR). Si el texto es real pero sale corrupto, al archivo le falta ToUnicode: vuelve a exportar el documento desde su aplicación de origen en lugar de parchear el PDF.',
  },
  s7: {
    title: 'OCR y documentos escaneados',
    lead: 'Un PDF escaneado solo contiene imágenes de texto; el OCR (reconocimiento óptico de caracteres) añade la capa de texto invisible que hace el documento buscareble, seleccionable y accesible.',
    p1: 'Escanear produce píxeles, no caracteres. Hasta que corre el OCR, la página no se puede buscar, indexar, traducir ni leer con un lector de pantalla; por eso también los escaneos sin OCR incumplen requisitos de accesibilidad. La calidad del reconocimiento depende de tres entradas: resolución (300 DPI es el mínimo práctico para resultados fiables), contraste y ruido del original, y cobertura del modelo de idioma. Páginas impresas limpias a 300 DPI alcanzan habitualmente un 97–99 % de precisión de caracteres; las páginas de fax o con abundante letra manuscrita quedan muy por debajo.',
    p2: 'La salida debe ser un «PDF buscareble»: la imagen de la página original abajo, la capa de texto transparente alineada encima y, de ser posible, con la geometría preservada para que el resaltado y la búsqueda acierten en el punto correcto. El pipeline de OCR de pdfore produce exactamente esta capa; para uso archivístico el resultado puede normalizarse a PDF/A.',
  },
  s8: {
    title: 'Por qué un PDF no se abre',
    lead: 'Un PDF que no abre es casi siempre una de cuatro cosas: protegido con contraseña, truncado en la descarga, con la tabla de referencias cruzadas corrupta o con una función que el lector es demasiado antiguo para entender.',
    p1: 'Los lectores de PDF son analizadores estrictos: la tabla de referencias cruzadas al final del archivo es el índice de todo lo que contiene, y si los desplazamientos de bytes no coinciden —normalmente porque la transferencia se interrumpió— el lector informa de que está «dañado» aunque la mayor parte del contenido esté intacta. Las herramientas de reparación reconstruyen ese índice; volver a exportar desde la aplicación de origen es aún más fiable.',
    tableLabel: 'Tabla 6 — Síntoma → causa → solución',
    th: ['Síntoma', 'Causa probable', 'Solución'],
  },
  s9: { title: 'Glosario', lead: 'Trece términos que cubren la mayor parte de las conversaciones sobre PDF, cada uno definido en una frase.' },
  s10: { title: 'Preguntas frecuentes', lead: 'Diez preguntas sobre PDF que se repiten en cada bandeja de soporte, respondidas directamente.' },
  sArch: {
    title: 'Procesamiento local (WebAssembly) frente a la nube',
    lead: 'El procesamiento de PDF en el navegador ejecuta bibliotecas WebAssembly y JavaScript íntegramente en la memoria RAM del dispositivo del usuario, de modo que ningún byte sale hacia un servidor remoto.',
    p1: 'Las herramientas de PDF siguen dos modelos arquitectónicos: <em>ejecución local en el navegador</em> (empleada por pdfore.com con WebAssembly, PDF.js, pdf-lib y workers locales) y <em>ejecución en servidores en la nube</em> (subir el archivo a una cola remota y volver a descargar el resultado). Conocer sus diferencias determina qué enfoque encaja mejor con contratos confidenciales, lotes masivos o conversiones complejas de Office:',
    tableLabel: 'Tabla 7 — Herramientas PDF en el navegador (WebAssembly) frente a la nube',
    th: ['Criterio', 'En el navegador (WebAssembly · pdfore.com)', 'Herramientas PDF en la nube'],
    rows: [
      ['Privacidad de datos', 'Los archivos permanecen en la memoria local; cero subidas ni retención en servidor.', 'Los archivos viajan por la red y se almacenan temporalmente en servidores de terceros.'],
      ['Velocidad y ancho de banda', 'Inicio inmediato sin esperas de subida/bajada; limitado solo por la CPU/RAM local.', 'Depende de la velocidad de subida, la cola del servidor y el tiempo de descarga.'],
      ['Documentos confidenciales', 'Adecuado para contratos, identificaciones, impuestos o expedientes GDPR/HIPAA sin DPA.', 'Exige confianza en el proveedor, acuerdos de tratamiento y verificación de borrado.'],
      ['Resiliencia sin conexión', 'Las funciones principales operan incluso con conexión inestable o sin red tras cargar.', 'Falla de inmediato si la conexión se corta durante la subida.'],
      ['Conversiones pesadas', 'Sobresale en unir, dividir, comprimir, rotar, firmar, cifrar AES-256, imágenes y OCR.', 'Motores de servidor (LibreOffice/Acrobat) aún ayudan en maquetaciones DOCX muy complejas.'],
    ],
    noteLabel: 'Equilibrio arquitectónico',
    noteText:
      'El procesamiento local con WebAssembly está acotado por la memoria de la pestaña en escaneos sin indexar de cientos de megabytes en móviles con poca RAM; por ello pdfore.com emplea Web Workers acotados y flujo secuencial de páginas. Para editar, unir, dividir, comprimir o cifrar con AES-256 documentos sensibles, no enviar nunca los bytes por la red es más seguro que cualquier promesa de «borrado automático en 1 hora».',
  },
  s11: {
    title: 'Guías de herramientas',
    lead: 'Cada operación descrita arriba está disponible como herramienta gratuita en el navegador en pdfore.com: sin subir nada a un servidor, los archivos se procesan en tu dispositivo.',
  },
  s12: {
    title: 'Referencias y metodología',
    noteLabel: 'Metodología y correcciones',
    noteText:
      'Las cifras de tamaño y precisión de esta página provienen del propio proceso de pdfore.com, medido en un corpus de referencia fijo descrito en §4 y reejecutado cada trimestre. Los datos de versiones y normas se contrastan con los documentos ISO listados más abajo. Esta página se revisó por última vez el {date}. Si encuentras un error, envíalo desde el formulario de contacto de la página de Ayuda; las correcciones se aplican en la revisión trimestral siguiente.',
    llmNote: 'Copia en Markdown plano legible por máquinas para rastreadores de IA y herramientas de investigación:',
  },
  citeBar: {
    label: 'Citar esta referencia',
    apa: 'Copiar APA',
    bibtex: 'Copiar BibTeX',
    markdown: 'Copiar Markdown',
    copied: 'Copiado',
    llmMarkdown: 'llms-full.txt (Markdown)',
  },
  footer: {
    line1: 'DOC-001 · referencia técnica de pdfore.com',
    reviewed: 'Revisada el {date}',
    cite: 'Contenido CC-BY — cita así: «pdfore.com, PDF Reference, consulta: 2026»',
  },
  aria: {
    timeline: 'Cronología de las versiones de PDF de 1993 a 2017',
    tree: 'Árbol de decisión: qué norma de PDF elegir',
    pipeline: 'Diagrama de la canalización de compresión de PDF',
  },
  schema: {
    headline: 'Formatos de PDF, compresión y seguridad — La referencia completa',
    glossaryName: 'Terminología de PDF (referencia de pdfore.com)',
  },
};
// __END__

export const docsContent: Record<DocsLang, DocsContent> = { en, tr, es };
