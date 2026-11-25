import {
  FileCode2, FileDown, FileEdit, FileImage, FileKey, FileLock2, FilePlus, FileSearch, FileSignature, FileText, FileUp, Files, FileType2, FileWarning, Image, FileBadge2, Minimize2, SplitSquareHorizontal, RefreshCw, Scissors, Grid3X3, Edit3, RotateCw, ListOrdered, Globe, Wrench, ScanText, FileDiff, Images, Archive, ImageDown, Camera, Maximize, Layers, LayoutDashboard
} from 'lucide-react';

export const categories = [
  {
    id: "create",
    title: "Create PDF",
    description: "Create a brand new PDF document from scratch."
  },
  {
    id: "organize",
    title: "Organize PDF",
    description: "Merge, split, reorder or delete pages from your PDF files."
  },
  {
    id: "edit",
    title: "Edit PDF",
    description: "Edit your PDFs, add text, rotate or repair them."
  },
  {
    id: "convert-to",
    title: "Convert to PDF",
    description: "Easily convert files in different formats to PDF."
  },
  {
    id: "convert-from",
    title: "Convert from PDF",
    description: "Convert your PDF files to Word, Excel, PowerPoint and other formats."
  },
  {
    id: "optimize-security",
    title: "Optimize & Security",
    description: "Reduce file size, encrypt, sign or remove passwords."
  }
];

export const tools = [
  // CREATE (en üste: ana sayfa mobil liste + desktop grid ilk kartı)
  { id: "create-pdf", categoryId: "create", title: "Create PDF", description: "Write and format your document, then export it as a PDF.", icon: FilePlus, color: "text-blue-600", bg: "bg-blue-50" },

  // ORGANIZE
  { id: "merge", categoryId: "organize", title: "Merge PDF", description: "Combine multiple PDFs into a single file in seconds.", icon: Files, color: "text-blue-600", bg: "bg-blue-50" },
  { id: "split", categoryId: "organize", title: "Split PDF", description: "Extract specific pages from a PDF or split it into multiple parts.", icon: Scissors, color: "text-fuchsia-600", bg: "bg-fuchsia-50" },
  { id: "remove-pages", categoryId: "organize", title: "Remove Pages", description: "Easily remove unwanted pages from a PDF.", icon: FileWarning, color: "text-rose-600", bg: "bg-rose-50" },
  { id: "organize-pdf", categoryId: "organize", title: "Organize PDF", description: "Rearrange order of pages, add or remove pages.", icon: Grid3X3, color: "text-emerald-600", bg: "bg-emerald-50" },
  { id: "rotate", categoryId: "organize", title: "Rotate PDF", description: "Rotate your PDFs in bulk or page by page.", icon: RotateCw, color: "text-indigo-500", bg: "bg-indigo-50" },
  { id: "add-margins", categoryId: "organize", title: "Add Margins", description: "Add safe margins around your PDF pages.", icon: Maximize, color: "text-blue-500", bg: "bg-blue-50" },
  
  // EDIT
  { id: "edit-pdf", categoryId: "edit", title: "Edit PDF", description: "Add text, shapes, images and edit your PDF.", icon: Edit3, color: "text-violet-600", bg: "bg-violet-50" },
  { id: "page-numbers", categoryId: "edit", title: "Page Numbers", description: "Add and format page numbers on your PDF.", icon: ListOrdered, color: "text-cyan-600", bg: "bg-cyan-50" },
  { id: "watermark", categoryId: "edit", title: "Add Watermark", description: "Stamp a text or image watermark on your document.", icon: FileBadge2, color: "text-orange-500", bg: "bg-orange-50" },
  { id: "repair", categoryId: "edit", title: "Repair PDF", description: "Recover broken or corrupted PDF files.", icon: Wrench, color: "text-red-500", bg: "bg-red-50" },
  { id: "flatten-pdf", categoryId: "edit", title: "Flatten PDF", description: "Flatten forms and annotations into a single uneditable layer.", icon: Layers, color: "text-slate-600", bg: "bg-slate-100" },

  // CONVERT TO PDF
  { id: "word-to-pdf", categoryId: "convert-to", title: "Word to PDF", description: "Convert your DOC and DOCX files to PDF.", icon: FileText, color: "text-blue-600", bg: "bg-blue-50" },
  { id: "excel-to-pdf", categoryId: "convert-to", title: "Excel to PDF", description: "Convert your XLS and XLSX tables to PDF format.", icon: FileType2, color: "text-emerald-600", bg: "bg-emerald-50" },
  { id: "ppt-to-pdf", categoryId: "convert-to", title: "PPT to PDF", description: "Convert PowerPoint presentations to PDF files.", icon: FileType2, color: "text-orange-500", bg: "bg-orange-50" },
  { id: "jpg-to-pdf", categoryId: "convert-to", title: "JPG to PDF", description: "Combine JPG, PNG and TIFF images into a single PDF.", icon: Image, color: "text-yellow-500", bg: "bg-yellow-50" },
  { id: "html-to-pdf", categoryId: "convert-to", title: "HTML to PDF", description: "Convert URLs or HTML to high-quality PDF files.", icon: Globe, color: "text-sky-500", bg: "bg-sky-50" },
  { id: "scan-to-pdf", categoryId: "convert-to", title: "Scan to PDF", description: "Scan using your camera or mobile device.", icon: Camera, color: "text-rose-500", bg: "bg-rose-50" },

  // CONVERT FROM PDF
  { id: "pdf-to-word", categoryId: "convert-from", title: "PDF to Word", description: "Convert your PDFs to editable Word documents.", icon: FileText, color: "text-blue-600", bg: "bg-blue-50" },
  { id: "pdf-to-excel", categoryId: "convert-from", title: "PDF to Excel", description: "Extract tables from a PDF to Excel (XLSX) format.", icon: FileCode2, color: "text-emerald-600", bg: "bg-emerald-50" },
  { id: "pdf-to-ppt", categoryId: "convert-from", title: "PDF to PPT", description: "Convert your PDF presentations into PowerPoint slides.", icon: FileImage, color: "text-orange-500", bg: "bg-orange-50" },
  { id: "pdf-to-jpg", categoryId: "convert-from", title: "PDF to JPG", description: "Convert each page of the PDF to a high-quality JPG image.", icon: Images, color: "text-yellow-500", bg: "bg-yellow-50" },
  { id: "ocr-pdf", categoryId: "convert-from", title: "OCR PDF", description: "Convert scanned PDFs to searchable, selectable text.", icon: ScanText, color: "text-teal-600", bg: "bg-teal-50" },
  { id: "extract-images", categoryId: "convert-from", title: "Extract Images", description: "Extract all images separately from the PDF.", icon: ImageDown, color: "text-purple-500", bg: "bg-purple-50" },
  
  // OPTIMIZE & SECURITY
  { id: "compress", categoryId: "optimize-security", title: "Compress PDF", description: "Reduce file size without losing quality.", icon: Minimize2, color: "text-rose-500", bg: "bg-rose-50" },
  { id: "protect", categoryId: "optimize-security", title: "Protect PDF", description: "Secure your documents by adding a password.", icon: FileLock2, color: "text-slate-700", bg: "bg-slate-100" },
  { id: "unlock", categoryId: "optimize-security", title: "Unlock PDF", description: "Remove the password of an encrypted PDF (if you know it).", icon: FileKey, color: "text-indigo-500", bg: "bg-indigo-50" },
  { id: "sign", categoryId: "optimize-security", title: "Sign PDF", description: "Draw, sign, and freeze your documents electronically.", icon: FileSignature, color: "text-purple-600", bg: "bg-purple-50" },
  { id: "compare", categoryId: "optimize-security", title: "Compare PDF", description: "Examine the differences between two different PDFs side-by-side.", icon: FileDiff, color: "text-blue-600", bg: "bg-blue-50" },
  { id: "pdf-to-pdfa", categoryId: "optimize-security", title: "PDF to PDF/A", description: "Make your documents PDF/A for long-term archiving.", icon: Archive, color: "text-stone-500", bg: "bg-stone-50" },

  // PRO WORKSPACE
  { id: "workspace", categoryId: "organize", title: "Advanced Workspace", description: "All your PDF tools in one powerful workspace. Process with our professional interface.", icon: LayoutDashboard, color: "text-blue-600", bg: "bg-blue-50" }
];
