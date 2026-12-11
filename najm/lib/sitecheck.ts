import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { scanHtml } from './scan';

// Server side of the site test. The browser part (lib/probe.ts) runs the page in real browser frames;
// this part re-checks on the server what a browser could hide or fake: scripts that do not parse,
// a cut page, and critical safety findings. Its result decides whether the page may be published.

export type CheckItem = { id: string; level: 'critical' | 'warn' | 'info'; ar: string; en: string; count?: number; sample?: string; where?: string };
export type BrowserRun = { width: number; ms?: number; items?: CheckItem[]; clicks?: number; ok?: boolean };
export type CheckReport = { hash: string; critical: number; warnings: number; items: CheckItem[]; runs: { width: number; ms: number; clicks: number }[]; browser: boolean; at: string };

export const htmlHash = (html: string) => createHash('sha256').update(html, 'utf8').digest('hex');

function inlineScripts(html: string) {
  const out: string[] = [];
  const re = /<script(?![^>]*\bsrc=)(?![^>]*type=["'](?:application\/ld\+json|application\/json|text\/template|text\/html|importmap|module|text\/plain)["'])[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) if (m[1].trim()) out.push(m[1]);
  return out;
}

/** Checks the server can make on the page code alone. */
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
  for (const f of scanHtml(html)) {
    if (f.level === 'high') items.push({ id: 'safety-' + f.id, level: 'critical', count: f.count, sample: f.sample, ar: f.ar, en: f.en });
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
    return { width: Math.max(200, Math.min(4000, Number(o.width) || 0)), ms: Math.max(0, Math.min(120000, Number(o.ms) || 0)), clicks: Math.max(0, Math.min(500, Number(o.clicks) || 0)), items };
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
    runs: runs.map((r) => ({ width: r.width, ms: r.ms || 0, clicks: r.clicks || 0 })),
    browser: runs.length > 0, at: new Date().toISOString(),
  };
}
