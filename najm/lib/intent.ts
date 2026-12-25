/** What kind of work a message asks for. Najm decides this itself for every message; the owner never picks a mode. */
export type Intent = 'build' | 'edit' | 'ask' | 'fix' | 'design' | 'review' | 'optimize' | 'agent' | 'plan';
export const INTENTS: Intent[] = ['build', 'edit', 'ask', 'fix', 'design', 'review', 'optimize', 'agent', 'plan'];

/** The word shown beside the request box: it changes by itself with every message. */
export const INTENT_LABEL: Record<Intent, [string, string]> = {
  build: ['بناء', 'Build'], edit: ['تعديل', 'Edit'], ask: ['سؤال', 'Question'], fix: ['إصلاح', 'Fix'], design: ['تصميم', 'Design'],
  review: ['مراجعة', 'Review'], optimize: ['تحسين', 'Optimize'], agent: ['تنفيذ كامل', 'Full run'], plan: ['تخطيط', 'Plan'],
};

/** Only these words mean the owner really wants the whole site made again. Anything else on a built site is an edit. */
export const REBUILD_RE = /من جديد|من الصفر|من الأول|من الاول|أعد بناء|اعد بناء|أعد البناء|اعد البناء|ابن[يِ]ه? من|إعادة بناء|اعادة بناء|غيّر التصميم كله|غير التصميم كله|تصميم جديد كلي|rebuild|from scratch|start over|redesign everything/i;

const Q_START = /^(هل|ليش|ليه|لماذا|لم |كيف|ازاي|إزاي|شو |ايش|إيش|ما هو|ما هي|ماهو|ماهي|وين|أين|اين|فين|متى|امتى|كم |كام |مين|من هو|what|why|how|where|when|which|who|is |are |can |does |do |could )/i;
const Q_MARK = /[?؟]\s*$/;
const DO_RE = /أضف|اضف|ضيف|زود|زوّد|احذف|شيل|امسح|غيّر|غير |بدّل|بدل |عدّل|عدل|خلي|خلّي|حط |حطّ|اجعل|اعمل|سوي|سوّي|انقل|كبّر|كبر|صغّر|صغر|ركّب|اربط|فعّل|add |remove|delete|change|make |move|replace|put |set |update|create/i;
const FIX_RE = /مش شغال|مش شغّال|لا يعمل|ما بيشتغل|مابيشتغل|ما يشتغل|مش بيشتغل|معطل|معطّل|خربان|بايظ|مكسور|فيه خطأ|في خطأ|فيه غلط|في غلط|خطأ|ايرور|إيرور|بيعلق|يعلق|ما بيفتح|مش بيفتح|ما بيظهر|مش ظاهر|مش بيظهر|لا يظهر|مشكلة|أصلح|اصلح|صلّح|صلح|not working|doesn'?t work|broken|bug|error|fix /i;
const DESIGN_RE = /لون|ألوان|الوان|خط |الخط|خطوط|مساف|هوامش|شكل|ستايل|تصميم|أنيميشن|انيميشن|حركة|خلفية|ظل |حواف|أيقون|ايقون|colou?r|font|spacing|margin|padding|style|layout|animation|background|shadow/i;
const NOT_DESIGN_RE = /قسم|صفحة|زر |نموذج|فورم|سلة|دفع|حجز|تسجيل|دخول|منتج|سعر|أسعار|اسعار|نص |رقم|واتساب|section|page|button|form|cart|checkout|booking|login|product|price/i;
const REVIEW_RE = /^(راجع|افحص|قيّم|قيم|دقق|دقّق|شوف(لي)? (الموقع|الصفحة)|review|audit|check (the|my) (site|page))|ما رأيك|ايش رأيك|شو رأيك|إيه رأيك|ايه رأيك|what do you think/i;
const OPT_RE = /سرعة|سريع|أسرع|اسرع|بطيء|بطئ|ثقيل|سيو|seo|محركات البحث|الظهور في (جوجل|البحث)|جوجل|speed|faster|slow|performance|accessib|lighthouse/i;
const PLAN_RE = /^(خطط|خطّط|اعمل(ي)? خطة|اقترح خطة|حط خطة|plan )|خطة عمل|قبل ما تنفذ|قبل التنفيذ|لا تنفذ|ما تنفذش|بدون تنفيذ|don'?t build yet|before you build/i;
const AGENT_RE = /من أوله لآخره|من اوله لاخره|نفذ كل شيء|نفّذ كل شيء|كمل كل شيء|كمّل كل شيء|خلص كل شيء|كل الخطوات|بدون ما تسألني|بدون ما تسالني|لا تسألني|end to end|without asking|do everything/i;

/**
 * A quick reading of the message with no AI call. `sure` is false when the wording does not decide it,
 * and then the server asks the fast model. A site that is already built is never rebuilt unless the owner says so.
 */
export function localIntent(text: string, hasSite: boolean): { mode: Intent; sure: boolean } {
  const v = (text || '').replace(/\s+/g, ' ').trim();
  if (!hasSite) return PLAN_RE.test(v) ? { mode: 'plan', sure: true } : { mode: 'build', sure: true };
  if (!v) return { mode: 'edit', sure: true };
  if (REBUILD_RE.test(v)) return { mode: 'build', sure: true };
  if (PLAN_RE.test(v)) return { mode: 'plan', sure: true };
  if (AGENT_RE.test(v)) return { mode: 'agent', sure: true };
  const does = DO_RE.test(v);
  if (REVIEW_RE.test(v) && !does) return { mode: 'review', sure: true };
  if ((Q_START.test(v) || Q_MARK.test(v)) && !does && !FIX_RE.test(v)) return { mode: 'ask', sure: v.length < 220 };
  if (FIX_RE.test(v)) return { mode: 'fix', sure: !does };
  if (OPT_RE.test(v) && !NOT_DESIGN_RE.test(v)) return { mode: 'optimize', sure: v.length < 160 };
  if (DESIGN_RE.test(v) && !NOT_DESIGN_RE.test(v)) return { mode: 'design', sure: v.length < 160 };
  return { mode: 'edit', sure: does && v.length < 160 };
}

/** The owner is asking for something that used to be on the site and is gone. */
export const RESTORE_RE = /رجّع|رجع|ارجع|أرجع|استرجع|استعد|استرد|كان موجود|كانت موجود|كانوا موجود|اللي كان|اللي كانت|التي كانت|الذي كان|قبل هيك|قبل كده|قبل كدا|من قبل|ضاع|ضاعت|اختف|انحذف|اتحذف|اتمسح|راح|راحت|القديم|السابق|restore|bring back|used to|was there|went missing|disappeared|previous version/i;

/** Size of what a visitor can read on a page: text and page data (menus are often kept in the page script), without styles or drawings. */
export function readable(html: string): number {
  return (html || '').replace(/<(style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
}

/** An earlier version cut down to its content (no styles, drawings or embedded files; scripts stay because they hold the page data), for Najm to restore things from. */
export function archiveText(html: string, max = 140000): string {
  return (html || '').replace(/<(style|svg)[\s\S]*?<\/\1>/gi, '').replace(/data:[a-z/+.-]+;base64,[A-Za-z0-9+/=]+/g, '').replace(/\sstyle="[^"]*"/g, '').replace(/\n\s*\n+/g, '\n').slice(0, max);
}
