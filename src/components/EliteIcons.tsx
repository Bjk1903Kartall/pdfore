import React from 'react';

const D = "M12 4H30L38 12V42H12V4Z"; // base doc
const F = "M30 4L38 12H30V4Z"; // fold

export const MergeIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><rect x="6" y="6" width="20" height="28" rx="2" fill="white" opacity=".45"/><rect x="14" y="12" width="20" height="28" rx="2" fill="white" opacity=".85"/><path d="M28 12L34 18H28V12Z" fill="white" opacity=".5"/><circle cx="34" cy="36" r="6" fill="white" opacity=".3"/><path d="M34 32v8M30 36h8" stroke="white" strokeWidth="2" strokeLinecap="round"/></svg>
);
export const SplitIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><path d="M25 14v20" stroke="white" opacity=".3" strokeWidth="1" strokeDasharray="2 2"/><rect x="6" y="14" width="14" height="22" rx="1.5" fill="white" opacity=".5"/><rect x="28" y="14" width="14" height="22" rx="1.5" fill="white" opacity=".5"/><path d="M22 23l-3 3 3 3M28 23l3 3-3 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
);
export const RemovePagesIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><circle cx="25" cy="26" r="8" fill="white" opacity=".25"/><path d="M21 26h8" stroke="white" strokeWidth="2.5" strokeLinecap="round"/></svg>
);
export const OrganizeIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><rect x="6" y="6" width="14" height="16" rx="2" fill="white" opacity=".7"/><rect x="24" y="6" width="14" height="16" rx="2" fill="white" opacity=".5"/><rect x="6" y="26" width="14" height="16" rx="2" fill="white" opacity=".5"/><rect x="24" y="26" width="14" height="16" rx="2" fill="white" opacity=".7"/><path d="M20 14h4M22 12v4" stroke="white" strokeWidth="1.5" strokeLinecap="round"/></svg>
);
export const RotateIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><path d="M18 20a8 8 0 1 1 0 8" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none"/><path d="M18 16v5h5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
);
export const AddMarginsIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><rect x="16" y="10" width="18" height="26" rx="1" fill="none" stroke="white" strokeWidth="1.5" strokeDasharray="3 2" opacity=".6"/></svg>
);
export const EditIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><path d="M20 32l-2 6 6-2 12-12-4-4-12 12z" fill="white" opacity=".7"/><path d="M32 20l4 4" stroke="white" strokeWidth="2" strokeLinecap="round"/></svg>
);
export const PageNumbersIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><text x="17" y="25" fill="white" fontSize="7" fontWeight="bold" fontFamily="Arial" opacity=".8">1</text><text x="23" y="25" fill="white" fontSize="7" fontWeight="bold" fontFamily="Arial" opacity=".6">2</text><text x="29" y="25" fill="white" fontSize="7" fontWeight="bold" fontFamily="Arial" opacity=".4">3</text></svg>
);
export const WatermarkIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><text x="14" y="30" fill="white" fontSize="8" fontWeight="900" fontFamily="Arial" opacity=".25" transform="rotate(-25 25 26)">DRAFT</text></svg>
);
export const RepairIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><path d="M22 22l-4 4 6 6 4-4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M28 28l4-4a3 3 0 0 0-4-4l-4 4" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none"/></svg>
);
export const FlattenIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><rect x="10" y="8" width="24" height="8" rx="2" fill="white" opacity=".3"/><rect x="10" y="18" width="24" height="8" rx="2" fill="white" opacity=".5"/><rect x="10" y="28" width="24" height="8" rx="2" fill="white" opacity=".85"/><path d="M24 6v4M24 36v6M20 40l4 4 4-4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
);
const ConvertIcon = ({from, to, fromColor, toColor}: {from:string, to:string, fromColor:string, toColor:string}) => (
<svg viewBox="0 0 48 48" fill="none"><rect x="2" y="10" width="16" height="22" rx="2" fill={fromColor} opacity=".9"/><text x="10" y="24" fill="white" fontSize="7" fontWeight="900" fontFamily="Arial" textAnchor="middle">{from}</text><path d="M20 22h6M24 19l3 3-3 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="28" y="10" width="16" height="22" rx="2" fill={toColor} opacity=".9"/><text x="36" y="24" fill="white" fontSize="7" fontWeight="900" fontFamily="Arial" textAnchor="middle">{to}</text></svg>
);
export const WordToPdfIcon = () => <ConvertIcon from="W" to="PDF" fromColor="#2B579A" toColor="#de3029"/>;
export const ExcelToPdfIcon = () => <ConvertIcon from="X" to="PDF" fromColor="#217346" toColor="#de3029"/>;
export const PptToPdfIcon = () => <ConvertIcon from="P" to="PDF" fromColor="#D24726" toColor="#de3029"/>;
export const JpgToPdfIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><rect x="2" y="10" width="16" height="22" rx="2" fill="white" opacity=".85"/><path d="M5 26l4-5 3 3 4-6 4 8H5z" fill="white" opacity=".4"/><circle cx="8" cy="16" r="2" fill="white" opacity=".5"/><path d="M20 22h6M24 19l3 3-3 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="28" y="10" width="16" height="22" rx="2" fill="white" opacity=".85"/><text x="36" y="24" fill="#de3029" fontSize="7" fontWeight="900" fontFamily="Arial" textAnchor="middle">PDF</text></svg>
);
export const HtmlToPdfIcon = () => <ConvertIcon from="HTML" to="PDF" fromColor="#0EA5E9" toColor="#de3029"/>;
export const ScanToPdfIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><rect x="6" y="8" width="18" height="28" rx="2" fill="white" opacity=".85"/><circle cx="15" cy="18" r="5" fill="none" stroke="white" strokeWidth="1.5" opacity=".5"/><path d="M28 22h6M32 19l3 3-3 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="30" y="10" width="14" height="22" rx="2" fill="white" opacity=".85"/><text x="37" y="24" fill="#de3029" fontSize="6" fontWeight="900" fontFamily="Arial" textAnchor="middle">PDF</text></svg>
);
export const PdfToWordIcon = () => <ConvertIcon from="PDF" to="W" fromColor="#de3029" toColor="#2B579A"/>;
export const PdfToExcelIcon = () => <ConvertIcon from="PDF" to="X" fromColor="#de3029" toColor="#217346"/>;
export const PdfToPptIcon = () => <ConvertIcon from="PDF" to="P" fromColor="#de3029" toColor="#D24726"/>;
export const PdfToJpgIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><rect x="2" y="10" width="16" height="22" rx="2" fill="white" opacity=".85"/><text x="10" y="24" fill="#de3029" fontSize="6" fontWeight="900" fontFamily="Arial" textAnchor="middle">PDF</text><path d="M20 22h6M24 19l3 3-3 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><rect x="28" y="10" width="16" height="22" rx="2" fill="white" opacity=".85"/><path d="M31 26l4-5 3 3 4-6 2 8H31z" fill="white" opacity=".4"/><circle cx="34" cy="16" r="2" fill="white" opacity=".5"/></svg>
);
export const OcrIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><rect x="16" y="16" width="16" height="2" rx="1" fill="white" opacity=".3"/><rect x="16" y="22" width="12" height="2" rx="1" fill="white" opacity=".3"/><rect x="16" y="28" width="14" height="2" rx="1" fill="white" opacity=".3"/><path d="M14 14v20h20" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity=".6" strokeDasharray="2 2"/></svg>
);
export const ExtractImagesIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><rect x="16" y="18" width="12" height="10" rx="1" fill="white" opacity=".5"/><path d="M16 24l3-3 2 2 4-4 3 5H16z" fill="white" opacity=".3"/><path d="M34 22h6M38 19l3 3-3 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
);
export const CompressIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><path d="M18 18l6 6M30 18l-6 6M18 32l6-6M30 32l-6-6" stroke="white" strokeWidth="2" strokeLinecap="round"/></svg>
);
export const ProtectIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><rect x="20" y="22" width="10" height="10" rx="2" fill="white" opacity=".6"/><path d="M22 22v-3a3 3 0 0 1 6 0v3" stroke="white" strokeWidth="1.5" fill="none"/><circle cx="25" cy="27" r="1.5" fill="white" opacity=".9"/></svg>
);
export const UnlockIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><rect x="20" y="24" width="10" height="10" rx="2" fill="white" opacity=".6"/><path d="M22 24v-4a3 3 0 0 1 6 0" stroke="white" strokeWidth="1.5" fill="none"/><circle cx="25" cy="29" r="1.5" fill="white" opacity=".9"/></svg>
);
export const SignIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><path d="M16 30c2-4 4-2 6-6s2 2 6-2" stroke="white" strokeWidth="2" strokeLinecap="round" fill="none"/><rect x="16" y="34" width="16" height="1.5" rx=".75" fill="white" opacity=".5"/></svg>
);
export const CompareIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><rect x="4" y="8" width="16" height="24" rx="2" fill="white" opacity=".7"/><rect x="26" y="8" width="16" height="24" rx="2" fill="white" opacity=".7"/><path d="M24 12v16" stroke="white" strokeWidth="1.5" strokeDasharray="2 2" opacity=".5"/><text x="12" y="23" fill="white" fontSize="7" fontWeight="bold" fontFamily="Arial" textAnchor="middle" opacity=".5">A</text><text x="34" y="23" fill="white" fontSize="7" fontWeight="bold" fontFamily="Arial" textAnchor="middle" opacity=".5">B</text></svg>
);
export const PdfToPdfaIcon = () => (
<svg viewBox="0 0 48 48" fill="none"><path d={D} fill="white" opacity=".85"/><path d={F} fill="white" opacity=".5"/><rect x="18" y="22" width="14" height="10" rx="2" fill="white" opacity=".3"/><text x="25" y="30" fill="white" fontSize="8" fontWeight="900" fontFamily="Arial" textAnchor="middle" opacity=".8">A</text></svg>
);

export const iconMap: Record<string, React.FC> = {
  'merge': MergeIcon, 'split': SplitIcon, 'remove-pages': RemovePagesIcon,
  'organize-pdf': OrganizeIcon, 'rotate': RotateIcon, 'add-margins': AddMarginsIcon,
  'edit-pdf': EditIcon, 'page-numbers': PageNumbersIcon, 'watermark': WatermarkIcon,
  'repair': RepairIcon, 'flatten-pdf': FlattenIcon,
  'word-to-pdf': WordToPdfIcon, 'excel-to-pdf': ExcelToPdfIcon, 'ppt-to-pdf': PptToPdfIcon,
  'jpg-to-pdf': JpgToPdfIcon, 'html-to-pdf': HtmlToPdfIcon, 'scan-to-pdf': ScanToPdfIcon,
  'pdf-to-word': PdfToWordIcon, 'pdf-to-excel': PdfToExcelIcon, 'pdf-to-ppt': PdfToPptIcon,
  'pdf-to-jpg': PdfToJpgIcon, 'ocr-pdf': OcrIcon, 'extract-images': ExtractImagesIcon,
  'compress': CompressIcon, 'protect': ProtectIcon, 'unlock': UnlockIcon,
  'sign': SignIcon, 'compare': CompareIcon, 'pdf-to-pdfa': PdfToPdfaIcon,
};

export const gradientMap: Record<string, string> = {
  'merge': 'from-[#4F6AFF] to-[#2C3ED4]',
  'split': 'from-[#D946EF] to-[#9333EA]',
  'remove-pages': 'from-[#F43F5E] to-[#E11D48]',
  'organize-pdf': 'from-[#10B981] to-[#059669]',
  'rotate': 'from-[#6366F1] to-[#4338CA]',
  'add-margins': 'from-[#0EA5E9] to-[#0284C7]',
  'edit-pdf': 'from-[#8B5CF6] to-[#6D28D9]',
  'page-numbers': 'from-[#06B6D4] to-[#0891B2]',
  'watermark': 'from-[#F59E0B] to-[#D97706]',
  'repair': 'from-[#EF4444] to-[#DC2626]',
  'flatten-pdf': 'from-[#64748B] to-[#475569]',
  'word-to-pdf': 'from-[#2563EB] to-[#1D4ED8]',
  'excel-to-pdf': 'from-[#16A34A] to-[#15803D]',
  'ppt-to-pdf': 'from-[#EA580C] to-[#C2410C]',
  'jpg-to-pdf': 'from-[#EAB308] to-[#CA8A04]',
  'html-to-pdf': 'from-[#0EA5E9] to-[#0369A1]',
  'scan-to-pdf': 'from-[#EC4899] to-[#DB2777]',
  'pdf-to-word': 'from-[#3B82F6] to-[#2563EB]',
  'pdf-to-excel': 'from-[#22C55E] to-[#16A34A]',
  'pdf-to-ppt': 'from-[#F97316] to-[#EA580C]',
  'pdf-to-jpg': 'from-[#FACC15] to-[#EAB308]',
  'ocr-pdf': 'from-[#14B8A6] to-[#0D9488]',
  'extract-images': 'from-[#A855F7] to-[#9333EA]',
  'compress': 'from-[#F43F5E] to-[#E11D48]',
  'protect': 'from-[#334155] to-[#1E293B]',
  'unlock': 'from-[#6366F1] to-[#4F46E5]',
  'sign': 'from-[#7C3AED] to-[#6D28D9]',
  'compare': 'from-[#3B82F6] to-[#1D4ED8]',
  'pdf-to-pdfa': 'from-[#78716C] to-[#57534E]',
};
