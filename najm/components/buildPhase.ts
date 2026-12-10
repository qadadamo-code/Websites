'use client';
import { useEffect, useRef, useState } from 'react';

// One reading of the build stream shared by the live stage and the chat: what is happening right now.
export type Phase = 'plan' | 'write' | 'wrap' | 'images' | 'review' | 'save' | 'done';
export type BuildState = { phase: Phase; patch: boolean; imgTotal: number; imgDone: number; codeLen: number };

export function readBuild(stream: string): BuildState {
  const htmlStart = stream.search(/<!DOCTYPE html>/i);
  const patch = htmlStart < 0 && /<najm-patch>/i.test(stream);
  const started = htmlStart >= 0 || patch;
  const closed = /<\/html>|<\/najm-patch>/i.test(stream);
  const imgTotal = Number(stream.match(/<najm-imgs>(\d+)<\/najm-imgs>/)?.[1] || 0);
  const imgDone = Math.min(imgTotal, (stream.match(/<najm-i\/>/g) || []).length);
  const qa = [...stream.matchAll(/<najm-qa>([^<]*)<\/najm-qa>/g)].map((m) => m[1]).pop();
  const phase: Phase = /<najm-cost>|<najm-error>/.test(stream) ? 'done'
    : qa && qa !== 'start' ? 'save'
    : qa === 'start' ? 'review'
    : imgTotal ? 'images'
    : closed ? 'wrap'
    : started ? 'write' : 'plan';
  return { phase, patch, imgTotal, imgDone, codeLen: htmlStart >= 0 ? stream.length - htmlStart : 0 };
}

/** Seconds since the stream last grew, and seconds spent in the current phase. */
export function useBuildClock(stream: string, phase: Phase) {
  const lastGrow = useRef(Date.now());
  const phaseAt = useRef(Date.now());
  const len = useRef(0);
  const ph = useRef<Phase>(phase);
  const [, tick] = useState(0);
  if (stream.length !== len.current) { len.current = stream.length; lastGrow.current = Date.now(); }
  if (phase !== ph.current) { ph.current = phase; phaseAt.current = Date.now(); }
  useEffect(() => { const iv = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(iv); }, []);
  return { idle: Math.round((Date.now() - lastGrow.current) / 1000), inPhase: Math.round((Date.now() - phaseAt.current) / 1000) };
}

/** Honest progress: writing fills up to 68%, then images, review and saving each own a visible share. */
export function buildPct(b: BuildState, kind: string | undefined, inPhase: number, sec: number): number {
  switch (b.phase) {
    case 'plan': return Math.min(6, sec);
    case 'write': return b.patch ? Math.min(60, 10 + inPhase * 2) : Math.round(6 + Math.min(1, b.codeLen / (kind === 'system' ? 70000 : 55000)) * 62);
    case 'wrap': return 70;
    case 'images': return Math.round(72 + (b.imgTotal ? b.imgDone / b.imgTotal : 0) * 16);
    case 'review': return Math.min(96, 90 + Math.floor(inPhase / 10));
    case 'save': return 98;
    default: return 100;
  }
}

type T = (ar: string, en: string) => string;
/** The sentence shown to the owner: what Najm is doing now and what to expect. */
export function buildNow(b: BuildState, t: T, idle: number, section?: string): { title: string; sub: string } {
  if (b.phase === 'write') {
    if (idle >= 7) return {
      title: t('نجم يجهّز الجزء التالي', 'Najm is preparing the next part'),
      sub: t(`توقفت الكتابة مؤقتاً منذ ${idle} ثانية والعمل مستمر. لا حاجة إلى أي إجراء منك.`, `Writing paused ${idle}s ago and work continues. Nothing is needed from you.`),
    };
    return b.patch
      ? { title: t('يكتب نجم التعديل المطلوب فقط', 'Najm is writing only the requested change'), sub: t('بقية الصفحة تبقى كما هي دون إعادة بناء.', 'The rest of the page stays as it is.') }
      : { title: section ? t(`يكتب نجم الآن: ${section}`, `Now writing: ${section}`) : t('يكتب نجم نظام التصميم والألوان', 'Writing the design system and colours'), sub: t('يظهر كل قسم في المعاينة فور اكتمال كتابته.', 'Each section appears in the preview as soon as it is written.') };
  }
  if (b.phase === 'wrap') return { title: t('اكتملت كتابة الكود', 'The code is complete'), sub: t('توقفت الكتابة لأن الكود انتهى. يكتب نجم ملخص ما أنجزه، ثم تبدأ الصور ومراجعة الجودة.', 'Writing stopped because the code is finished. Najm is writing the summary, then images and the quality review start.') };
  if (b.phase === 'images') return {
    title: t(`إنشاء صور موقعك: ${b.imgDone} من ${b.imgTotal}`, `Creating your images: ${b.imgDone} of ${b.imgTotal}`),
    sub: t('الكود اكتمل، ولذلك توقفت الكتابة. تُرسم الآن صورة خاصة لكل عنصر، وتستغرق هذه الخطوة عادةً من دقيقة إلى دقيقتين.', 'The code is done, so writing stopped. A custom image is drawn for each item; this usually takes one to two minutes.'),
  };
  if (b.phase === 'review') return { title: t('مراجعة الجودة قبل التسليم', 'Quality review before delivery'), sub: t('يفحص نجم الكود والصور والنصوص والأرقام ويصلح ما يجده. تستغرق هذه الخطوة نحو دقيقة.', 'Najm checks code, images, text and numbers and fixes what it finds. About a minute.') };
  if (b.phase === 'save') return { title: t('حفظ النسخة وتجهيز المعاينة', 'Saving the version and preparing the preview'), sub: t('ثوانٍ قليلة ويظهر موقعك كاملاً.', 'A few seconds and your site appears.') };
  return { title: t('نجم يحلل طلبك ويضع الخطة', 'Najm is reading your request and planning'), sub: t('تبدأ الكتابة خلال ثوانٍ.', 'Writing starts in a few seconds.') };
}

/** "Step 3 of 5" for the build in progress, with the name of that step. */
export function buildStep(b: BuildState, t: T): { n: number; total: number; label: string } {
  const n = ({ plan: 1, write: 2, wrap: 2, images: 3, review: 4, save: 5, done: 5 } as const)[b.phase];
  const label = [t('فهم الطلب', 'Reading the request'), b.patch ? t('كتابة التعديل', 'Writing the change') : t('كتابة الكود', 'Writing the code'), t('الصور', 'Images'), t('مراجعة الجودة', 'Quality review'), t('الحفظ', 'Saving')][n - 1];
  return { n, total: 5, label };
}
