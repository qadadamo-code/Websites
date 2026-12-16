// Only report what can be observed in the saved artifact. No inferred design or workflow success.
function divide(html: string) {
  const styles: string[] = [], scripts: string[] = [];
  const protectedText: string[] = [];
  const body = String(html || '')
    .replace(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi, (_, tag: string, attrs: string, source: string) => {
      const kind = tag.toLowerCase();
      const group = kind === 'style' ? styles : scripts;
      group.push(attrs.trim() + '\n' + source.trim());
      return '';
    })
    .replace(/<(pre|textarea|code)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, match => {
      protectedText.push(match);
      return '<protected-najm-' + protectedText.length + '>';
    })
    .replace(/<!--(?!\s*\[if)[\s\S]*?-->/gi, '')
    .replace(/>\s+</g, '><').trim();
  return { body: body + protectedText.join('\n'), styles: styles.join('\n'), scripts: scripts.join('\n') };
}
export function systemEditEvidence(before: string, after: string) {
  const a = divide(before), b = divide(after);
  const markup = a.body !== b.body, style = a.styles !== b.styles, logic = a.scripts !== b.scripts;
  return { markup, style, logic, changed: markup || style || logic };
}
export function systemPlanSteps(isEdit: boolean) {
  return isEdit ? [
    'أحدّد المطلوب وأراجع الشاشة وبياناتها وإعداداتها في النسخة الحالية',
    'أعدّل الجزء المطلوب فقط مع الحفاظ على البيانات والصلاحيات',
    'أراجع التغيير وأقارن النسخة السابقة بالنسخة المحفوظة وأذكر ما لم يُختبر',
  ] : [
    'أحدّد أدوار المستخدمين ومسار العمل والبيانات والإعدادات المطلوبة',
    'أبني واجهة متناسقة للجوال والكمبيوتر وأربط وظائف النظام وتحقّق الإدخال',
    'أراجع النتيجة وأوضح ما اختُبر وما يحتاج اختباراً من داخل النظام',
  ];
}

