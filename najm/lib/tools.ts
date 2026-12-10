export type ToolId = 'invoice' | 'qr' | 'compress' | 'colors';
export const TOOLS: { id: ToolId; ar: string; en: string; dAr: string; dEn: string }[] = [
  { id: 'invoice', ar: 'منشئ الفواتير', en: 'Invoice maker', dAr: 'اكتب بنود الفاتورة واطبعها أو احفظها PDF بشعارك، بالعربية أو الإنجليزية.', dEn: 'Fill in the items, then print or save a PDF invoice with your logo, in Arabic or English.' },
  { id: 'qr', ar: 'مولّد رمز QR', en: 'QR code generator', dAr: 'رمز QR لرابط أو محادثة واتساب أو نص، بلا انتهاء، بصيغة PNG أو SVG.', dEn: 'A QR code for a link, a WhatsApp chat or text. Never expires. PNG or SVG.' },
  { id: 'compress', ar: 'ضغط الصور', en: 'Image compressor', dAr: 'صغّر حجم صور موقعك أو متجرك حتى 30 صورة معاً، بلا رفعها إلى أي خادم.', dEn: 'Shrink up to 30 images at once for your site or store, without uploading them anywhere.' },
  { id: 'colors', ar: 'ألوان الشعار', en: 'Logo colours', dAr: 'ارفع شعارك واحصل على ألوان علامتك وأكوادها جاهزة للنسخ.', dEn: 'Upload your logo and get your brand colours with their codes, ready to copy.' },
];
