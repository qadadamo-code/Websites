const AR_RE = /[؀-ۿ]/;
/** Marks where Najm's own reading of a site or of social accounts starts inside a first request. The owner never wrote that part, so it is never shown. */
export const BRIEF_MARK = /\n(?:REBUILD BRIEF|STYLE REFERENCE BRIEF|BRIEF FROM THE OWNER'S SOCIAL PROFILES)[\s\S]*?(?=\n\n(?:ملاحظات صاحب النشاط|عن نشاطي):|$)/;
/** The owner's own words of a request: without the brief Najm attached to it. */
export function ownerWords(text: string): string { return String(text || '').replace(BRIEF_MARK, '').trim(); }
/** The plan shown when the fast model is late: the owner's own points, in their words, so something true appears at once. */
export function localPlan(text: string, isEdit: boolean): { say: string; steps: string[] } {
  text = ownerWords(text);
  const ar = AR_RE.test(text);
  const parts = text.split(/\n+|(?<=[.!؟?])\s+|\s*[•▪●]\s*|\s+\/\s+/).map((x) => x.replace(/^[\s\-–*\d.)]+/, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()).filter((x) => x.length >= 8);
  const steps = parts.length >= 2 ? parts.slice(0, 6).map((x) => (x.length > 110 ? x.slice(0, 107) + '…' : x)) : ar
    ? [isEdit ? 'قراءة طلبك وتحديد كل نقطة فيه' : 'قراءة وصف مشروعك وتحديد أقسامه', isEdit ? 'كتابة التعديل داخل الصفحة' : 'كتابة التصميم والأقسام', 'تجهيز الصور اللازمة', 'مراجعة الجودة ثم الحفظ']
    : [isEdit ? 'Reading your request point by point' : 'Reading your brief and choosing the sections', isEdit ? 'Writing the change into the page' : 'Writing the design and sections', 'Preparing the images', 'Quality review, then saving'];
  return { say: ar ? 'استلمتُ طلبك وبدأتُ العمل عليه الآن.' : 'Got your request. Work has started.', steps };
}
