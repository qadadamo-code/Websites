import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { scanHtml } from './scan';

// Server side of the site test. The browser part (lib/probe.ts) runs the page in real browser frames;
// this part re-checks on the server what a browser could hide or fake: scripts that do not parse,
// a cut page, and critical safety findings. Its result decides whether the page may be published.

export type CheckItem = { id: string; level: 'critical' | 'warn' | 'info'; ar: string; en: string; count?: number; sample?: string; where?: string };
export type BrowserRun = { width: number; ms?: number; items?: CheckItem[]; clicks?: number; forms?: number; ok?: boolean };
export type CheckReport = { hash: string; critical: number; warnings: number; items: CheckItem[]; runs: { width: number; ms: number; clicks: number; forms?: number }[]; browser: boolean; at: string };

export const htmlHash = (html: string) => createHash('sha256').update(html, 'utf8').digest('hex');

function inlineScripts(html: string) {
  const out: string[] = [];
  const re = /<script(?![^>]*\bsrc=)(?![^>]*type=["'](?:application\/ld\+json|application\/json|text\/template|text\/html|importmap|module|text\/plain)["'])[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) if (m[1].trim()) out.push(m[1]);
  return out;
}

/** Checks the server can make on the page code alone. */
/** Words a control uses when it only announces itself instead of working ("available in the full version", "coming soon"). */
export const STUB_WORDS = /النسخة الكاملة|النسخه الكامله|ستكون متاح|سيكون متاح|هتكون متاح|غير متاح(ة)? حالي|قريب[اً]{1,2}\s*[!.]?\s*$|\bcoming soon\b|\bfull version\b|\bnot available yet\b|\bunder construction\b|\bnot implemented\b/i;
/** Message boxes in the page code that stand in for a feature: a menu or button that answers "available later" does not work. */
export function stubAlerts(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/\balert\s*\(\s*(["'`])((?:\\.|(?!\1)[^\\\n]){3,240})\1/g)) { if (STUB_WORDS.test(m[2])) out.push(m[2].slice(0, 100)); }
  return [...new Set(out)];
}

/** Business records kept in the visitor's own browser (orders, stock, coupon uses): they never reach the owner
 *  and every visitor has a different copy, so a store built this way only looks like it works. */
export function localRecords(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/\blocalStorage\s*\.\s*setItem\s*\(\s*(["'`])([^"'`\n]{1,80})\1/g)) if (/order|stock|inventor|coupon|sales|invoice|طلب|مخزون/i.test(m[2]) && !/cart|basket|wish|سلة/i.test(m[2])) out.push(m[2]);
  return [...new Set(out)];
}

export function serverChecks(html: string): CheckItem[] {
  const items: CheckItem[] = [];
  if (!html || html.length < 200 || !/<body[\s>]/i.test(html)) {
    items.push({ id: 'empty', level: 'critical', ar: 'الصفحة فارغة أو ناقصة', en: 'The page is empty or incomplete' });
    return items;
  }
  if (!/<\/html>\s*$/i.test(html.trim()) && !/<\/body>/i.test(html)) items.push({ id: 'cut', level: 'critical', ar: 'كود الصفحة مقطوع قبل نهايته', en: 'The page code stops before its end' });
  let bad = 0; let sample = '';
  for (const code of inlineScripts(html)) {
    try { new vm.Script(code); } catch (e) { bad++; if (!sample) sample = String((e as Error).message || e).slice(0, 140); }
  }
  if (bad) items.push({ id: 'syntax', level: 'critical', count: bad, sample, ar: 'سكربت في الصفحة فيه خطأ برمجي يمنع تشغيله', en: 'A script on the page has a syntax error and cannot run' });
  const stubs = stubAlerts(html);
  if (stubs.length) items.push({ id: 'stub', level: 'warn', count: stubs.length, sample: stubs.slice(0, 2).join(' | '), ar: 'زر أو قائمة تعرض رسالة «ستتوفر لاحقاً» بدل أن تعمل', en: 'A button or menu shows a "coming later" message instead of working' });
  const local = localRecords(html);
  if (local.length) items.push({ id: 'localstore', level: 'warn', count: local.length, sample: local.slice(0, 3).join(' | '), ar: 'الطلبات أو المخزون أو الكوبونات محفوظة في متصفح الزائر فقط، فلا تصل إلى لوحتك', en: 'Orders, stock or coupons are kept only in the visitor\'s browser and never reach your panel' });
  for (const f of scanHtml(html)) {
    if (f.level === 'high') items.push({ id: 'safety-' + f.id, level: 'critical', count: f.count, sample: f.sample, ar: f.ar, en: f.en });
    else if (f.id === 'rawhtml') items.push({ id: 'safety-rawhtml', level: 'warn', count: f.count, ar: f.ar, en: f.en });
  }
  return items;
}

const LEVELS = new Set(['critical', 'warn', 'info']);
/** Keep only well formed items from the browser, with bounded text. */
export function cleanBrowser(runs: unknown): BrowserRun[] {
  if (!Array.isArray(runs)) return [];
  return runs.slice(0, 4).map((r) => {
    const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
    const items = (Array.isArray(o.items) ? o.items : []).slice(0, 40).map((x) => {
      const i = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      return {
        id: String(i.id || '').replace(/[^\w-]/g, '').slice(0, 40),
        level: (LEVELS.has(String(i.level)) ? i.level : 'info') as CheckItem['level'],
        ar: String(i.ar || '').slice(0, 200), en: String(i.en || '').slice(0, 200),
        count: Math.max(0, Math.min(9999, Number(i.count) || 0)) || undefined,
        sample: i.sample ? String(i.sample).slice(0, 200) : undefined,
      } as CheckItem;
    }).filter((i) => i.id && (i.ar || i.en));
    return { width: Math.max(200, Math.min(4000, Number(o.width) || 0)), ms: Math.max(0, Math.min(120000, Number(o.ms) || 0)), clicks: Math.max(0, Math.min(500, Number(o.clicks) || 0)), forms: Math.max(0, Math.min(50, Number(o.forms) || 0)), items };
  }).filter((r) => r.width);
}

/** One report from the server checks and the browser runs; the same problem seen at several widths counts once. */
export function mergeReport(html: string, runs: BrowserRun[]): CheckReport {
  const map = new Map<string, CheckItem>();
  for (const it of serverChecks(html)) map.set(it.id, it);
  for (const r of runs) for (const it of r.items || []) {
    const key = it.id;
    const prev = map.get(key);
    const where = String(r.width);
    if (!prev) map.set(key, { ...it, where });
    else {
      if (prev.where && !prev.where.split(',').includes(where)) prev.where += ',' + where;
      if ((it.count || 0) > (prev.count || 0)) prev.count = it.count;
      if (it.level === 'critical') prev.level = 'critical';
    }
  }
  const items = [...map.values()].sort((a, b) => ['critical', 'warn', 'info'].indexOf(a.level) - ['critical', 'warn', 'info'].indexOf(b.level));
  return {
    hash: htmlHash(html), items,
    critical: items.filter((i) => i.level === 'critical').length,
    warnings: items.filter((i) => i.level === 'warn').length,
    runs: runs.map((r) => ({ width: r.width, ms: r.ms || 0, clicks: r.clicks || 0, forms: r.forms || 0 })),
    browser: runs.length > 0, at: new Date().toISOString(),
  };
}

export type Problem = { id: string; ar: string; en: string };
/** Problems a visitor would feel, found from the code alone (no AI): dead scripts, links to nowhere, images with no source. */
export function visitorProblems(html: string): Problem[] {
  const out: Problem[] = [];
  for (const c of serverChecks(html)) {
    if (c.id === 'syntax') out.push({ id: 'syntax', ar: 'الأزرار والقوائم لا تستجيب: في الصفحة سكربت معطّل', en: 'Buttons and menus do not respond: a script on the page is broken' });
    else if (c.id === 'cut' || c.id === 'empty') out.push({ id: c.id, ar: c.ar, en: c.en });
  }
  if (stubAlerts(html).length) out.push({ id: 'stub', ar: 'زر أو قائمة تعرض رسالة «ستتوفر لاحقاً» بدل أن تعمل', en: 'A button or menu shows a "coming later" message instead of working' });
  if (localRecords(html).length) out.push({ id: 'localstore', ar: 'الطلبات أو المخزون أو الكوبونات محفوظة في متصفح الزائر فقط، فلا تصل إلى لوحتك', en: 'Orders, stock or coupons are kept only in the visitor\'s browser and never reach your panel' });
  const ids = new Set([...html.matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1]));
  const dead = [...new Set([...html.matchAll(/<a\b[^>]*\shref=["']#([^"']+)["']/gi)].map((m) => m[1]))].filter((x) => !ids.has(x));
  if (dead.length) out.push({ id: 'anchors', ar: `${dead.length} رابط داخلي لا يوصل إلى أي قسم`, en: `${dead.length} in-page link(s) lead nowhere` });
  const noSrc = [...html.matchAll(/<img\b(?![^>]*\ssrc=["'][^"']+["'])[^>]*>/gi)].length;
  if (noSrc) out.push({ id: 'img', ar: `${noSrc} صورة بلا مصدر فلا تظهر`, en: `${noSrc} image(s) have no source and do not show` });
  return out;
}

/** Simple counts used to say what changed between two versions. */
export function pageFacts(html: string) {
  const text = html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    sections: (html.match(/<section\b/gi) || []).length,
    images: (html.match(/<img\b/gi) || []).length,
    buttons: (html.match(/<button\b/gi) || []).length,
    forms: (html.match(/<form\b/gi) || []).length,
    words: text ? text.split(' ').length : 0,
  };
}
