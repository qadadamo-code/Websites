/** Static source evidence for Najm management systems. Nothing here executes customer JS,
 * simulates CRUD, proves permissions, or claims that a screen looks good. */
export type SystemCheckId = 'workspace' | 'navigation' | 'data-api' | 'unlock' | 'responsive' | 'accessible';
export type SystemCheck = { id: SystemCheckId; ok: boolean; ar: string; en: string };
export type SystemQuality = { checks: SystemCheck[]; failed: SystemCheckId[] };

export function inspectSystemQuality(html: string): SystemQuality {
  const source = html.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\//g, '');
  const tests: SystemCheck[] = [];
  const check = (id: SystemCheckId, ok: boolean, ar: string, en: string) => tests.push({ id, ok, ar, en });
  const main = /<main\b|<[a-z][\w:-]*\b[^>]*\brole\s*=\s*['"]main['"]/i.test(source);
  const title = /<h[1-3]\b/i.test(source);
  const nav = /<(?:nav|aside)\b|\brole\s*=\s*['"](?:navigation|tablist)['"]/i.test(source);
  const actionable = /<(?:button|a)\b|\brole\s*=\s*['"]tab['"]/i.test(source);
  const db = /\bnajm\s*\.\s*db\s*(?:\?\.|\.)\s*(?:list|add|update|remove|members)\b/i.test(source)
    || /\b(?:const|let)\s+db\s*=\s*(?:window\s*\.\s*)?najm\s*\.\s*db\b[\s\S]*?\bdb\s*\.\s*(?:list|add|update|remove|members)\b/i.test(source)
    // reached through a helper or another name (getDb().list, const api = najm && najm.db; api.add(...))
    || (/\bnajm\s*(?:\?\.|\.)\s*db\b/.test(source) && /[\w$)\]]\s*(?:\?\.|\.)\s*(?:list|add|update|remove)\s*\(\s*['"`][a-z0-9_]+['"`]/i.test(source));
  const unlock = /['"]najm-ready['"]/i.test(source) && /\bnajmReady\b/i.test(source);
  const mobile = /<meta\b[^>]*\bname\s*=\s*['"]viewport['"]/i.test(source);
  const adapts = /@media\b|\b(?:minmax|clamp)\s*\(|\bflex-wrap\s*:\s*wrap\b|\boverflow-x\s*:\s*auto\b/i.test(source);
  const inputs = /<(?:input|select|textarea)\b/i.test(source);
  const labels = /<label\b|\baria-label(?:ledby)?\s*=/i.test(source);
  check('workspace', main && title, 'العنوان ومساحة العمل الرئيسية', 'Workspace heading and main region');
  check('navigation', nav && actionable, 'عناصر تنقّل وتحكّم قابلة للتعرّف', 'Navigation and actionable controls are present');
  check('data-api', db, 'مرجع لعمليات البيانات عبر واجهة نجم', 'Source references Najm data operations');
  check('unlock', unlock, 'تهيئة عند فتح النظام وبعد جاهزية نجم', 'Source listens for unlock and handles runtime already ready');
  check('responsive', mobile && adapts, 'إعداد عرض الجوال وقواعد تخطيط مرنة', 'Mobile viewport and flexible-layout rules are present');
  if (inputs) check('accessible', labels, 'دليل على تسميات لعناصر الإدخال', 'Visible or accessible input label evidence');
  return { checks: tests, failed: tests.filter((item) => !item.ok).map((item) => item.id) };
}

export function compareSystemQuality(before: string | null | undefined, after: string) {
  const prior = before?.trim() ? inspectSystemQuality(before) : null;
  const current = inspectSystemQuality(after);
  const priorFailures = new Set(prior?.failed ?? []);
  const presentFailures = new Set(current.failed);
  return {
    before: prior,
    after: current,
    introduced: current.failed.filter((id) => !priorFailures.has(id)),
    resolved: prior?.failed.filter((id) => !presentFailures.has(id)) ?? [],
  };
}
