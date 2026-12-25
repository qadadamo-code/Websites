'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, Check, Info, Smartphone, Tablet, Monitor, Wrench } from 'lucide-react';
import { PROBE_TAG } from '@/lib/probe';
import type { CheckItem, CheckReport } from '@/lib/sitecheck';

// Real-browser site test. The page runs in hidden sandboxed frames at phone, tablet and desktop widths,
// one after another, with the probe script on top; each frame posts what it saw. The server adds its own
// checks and stores the run, which the publish gate reads.

export const TEST_WIDTHS = [390, 820, 1280] as const;
export type TestResult = CheckReport & { serverCritical: number; ack: boolean; saved: boolean; target?: 'live' | 'draft'; error?: string };
export function verifiedDraftCheck(r: TestResult | null, hash: string): boolean {
  return !!r && !r.error && r.saved && r.target === 'draft' && r.hash === hash && r.browser
    && r.critical === 0 && r.serverCritical === 0
    && TEST_WIDTHS.every(width => r.runs.some(run => run.width === width))
    && !r.items.some(item => item.id === 'timeout' || item.id === 'probe');
}
const DRAFT_TEST_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">`;

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function useSiteTest(projectId: string, prep: (html: string) => string) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);
  const [frame, setFrame] = useState<{ doc: string; width: number; key: number } | null>(null);
  const probeFrame = useRef<HTMLIFrameElement>(null);
  const waiter = useRef<((v: unknown) => void) | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      const d = e.data as { najmProbe?: number } | null;
      if (d && d.najmProbe === 1 && e.source === probeFrame.current?.contentWindow && waiter.current) { const w = waiter.current; waiter.current = null; w(d); }
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);

  const run = useCallback(async (html: string, opts: { target?: 'live' | 'draft'; ack?: boolean } = {}): Promise<TestResult | null> => {
    if (busy.current || !html) return null;
    busy.current = true; setRunning(true);
    try {
      const doc = prep(html).replace(/<head[^>]*>/i, (m) => m + (opts.target === 'draft' ? DRAFT_TEST_CSP : '') + PROBE_TAG);
      const runs: unknown[] = [];
      for (const width of TEST_WIDTHS) {
        const got = await new Promise<unknown>((resolve) => {
          waiter.current = resolve;
          setFrame({ doc, width, key: Date.now() });
          setTimeout(() => { if (waiter.current === resolve) { waiter.current = null; resolve({ width, ms: 25000, clicks: 0, items: [{ id: 'timeout', level: 'warn', ar: 'لم يكتمل اختبار هذا المقاس خلال 25 ثانية، فلم تُجرَّب أزراره', en: 'The test at this width did not finish within 25 seconds, so its buttons were not tried' }] }); } }, 25000);
        });
        runs.push(got);
      }
      setFrame(null);
      const hash = await sha256(html);
      const r = await fetch('/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, target: opts.target || 'live', hash, runs, ack: opts.ack }) });
      const j = await r.json().catch(() => ({}));
      const res = (r.ok ? { ...j, target: opts.target || 'live' } : { error: j?.error || 'FAILED', items: [], critical: 0, warnings: 0, runs: [], hash, browser: true, at: new Date().toISOString(), serverCritical: 0, ack: false, saved: false }) as TestResult;
      setResult(res);
      return res;
    } catch {
      const res: TestResult = { error: 'FAILED', items: [], critical: 0, warnings: 0, runs: [], hash: '', browser: false, at: new Date().toISOString(), serverCritical: 0, ack: false, saved: false, target: opts.target || 'live' };
      setResult(res);
      return res;
    } finally { busy.current = false; setRunning(false); setFrame(null); }
  }, [projectId, prep]);

  const frames: ReactNode = frame ? (
    <div aria-hidden="true" style={{ position: 'fixed', left: -20000, top: 0, width: frame.width, height: 900, overflow: 'hidden', opacity: 0, pointerEvents: 'none' }}>
      <iframe key={frame.key} ref={probeFrame} srcDoc={frame.doc} sandbox="allow-scripts allow-forms" style={{ width: frame.width, height: 900, border: 0 }} title="site test" tabIndex={-1} />
    </div>
  ) : null;

  return { run, running, result, setResult, frames };
}

/** The request Najm gets when the owner asks it to fix what the test found. */
export function healPrompt(items: CheckItem[], ar = true): string {
  const list = items.filter((i) => i.level !== 'info').slice(0, 10).map((i) => `- ${ar ? i.ar : i.en}${i.sample ? ` (${i.sample})` : ''}${i.where ? ` [${i.where}px]` : ''}`).join('\n');
  return ar
    ? `اختبار الموقع في متصفح حقيقي وجد هذه المشاكل. أصلح سببها الجذري فقط دون تغيير التصميم أو النصوص أو أي شيء آخر:\n${list}`
    : `A real-browser test of the site found these problems. Fix their root cause only, without changing the design, the copy or anything else:\n${list}`;
}

const ICON = { critical: CircleAlert, warn: CircleAlert, info: Info } as const;
const widthIcon = (w: number) => (w < 600 ? Smartphone : w < 1000 ? Tablet : Monitor);

export function TestReport({ result, running, t, lang, onHeal, onRetest, canHeal, healNote }: {
  result: TestResult | null; running: boolean; t: (a: string, b: string) => string; lang: string;
  onHeal?: (items: CheckItem[]) => void; onRetest?: () => void; canHeal?: boolean; healNote?: string;
}) {
  if (running) return <div className="st-run"><span className="st-spin" />{t('أفحص عرض الموقع على الجوال والتابلت والكمبيوتر، وأجرّب مجموعة من الأزرار والنماذج ببيانات تجريبية…', 'Checking the layout on phone, tablet and desktop, and sampling buttons and forms with test data…')}</div>;
  if (!result) return null;
  if (result.error) return <div className="err">{t('تعذّر حفظ نتيجة الاختبار. حاول مرة أخرى.', 'Could not save the test result. Try again.')}</div>;
  const crit = result.items.filter((i) => i.level === 'critical');
  const warn = result.items.filter((i) => i.level === 'warn');
  const info = result.items.filter((i) => i.level === 'info');
  const incomplete = !result.browser || !TEST_WIDTHS.every((width) => result.runs.some((r) => r.width === width)) || result.items.some((i) => ['timeout', 'probe'].includes(i.id));
  const fixable = [...crit, ...warn].filter((i) => !['timeout', 'probe'].includes(i.id));
  return (
    <div className="st-rep">
      <div className={'st-sum ' + (crit.length ? 'bad' : incomplete || warn.length ? 'mid' : 'ok')}>
        {crit.length || incomplete || warn.length ? <CircleAlert size={18} /> : <Check size={18} />}
        <b>{crit.length ? t(`${crit.length} مشكلة تمنع النشر`, `${crit.length} problem(s) block publishing`) : incomplete ? t('لم يكتمل فحص المتصفح', 'Browser checks were incomplete') : warn.length ? t(`ظهر ${warn.length} تنبيه في الفحص`, `${warn.length} warning(s) in the checks`) : t('لم ترصد الفحوصات الآلية مشاكل تمنع النشر', 'Automated checks found no issues that block publishing')}</b>
      </div>
      <div className="st-runs">{result.runs.map((r) => { const I = widthIcon(r.width); return <span key={r.width}><I size={14} /><span dir="ltr">{r.width}px</span> · <span dir="ltr">{(r.ms / 1000).toFixed(1)}s</span> · {t(`${r.clicks} ضغطة`, `${r.clicks} clicks`)}{r.forms ? <> · {t(`${r.forms} نموذج جُرّب`, `${r.forms} form(s) tried`)}</> : null}</span>; })}</div>
      {[...crit, ...warn, ...info].length > 0 && <ul className="st-list">{[...crit, ...warn, ...info].map((i) => { const I = ICON[i.level]; return (
        <li key={i.id} className={i.level}><I size={15} /><div><b>{t(i.ar, i.en)}{i.count && i.count > 1 ? <>{" "}<span dir="ltr">×{i.count}</span></> : null}</b>
          {i.sample && <code dir="ltr">{i.sample}</code>}
          {i.where && <small className="muted" dir="ltr">{i.where.split(',').map((w) => w + 'px').join(' · ')}</small>}</div></li>); })}</ul>}
      <small className="muted">{t(`اختُبر ${new Date(result.at).toLocaleTimeString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}. المشاكل الحمراء تمنع النشر، والباقي ملاحظات للتحسين.`, `Tested at ${new Date(result.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. Red problems block publishing; the rest are suggestions.`)}</small>
      {healNote && <p className="muted" role="status">{healNote}</p>}
      <div className="st-act">
        {onHeal && fixable.length > 0 && <button type="button" className="btn btn-mint sm" disabled={!canHeal} onClick={() => onHeal(fixable)}><Wrench size={15} />{t('أصلحها تلقائياً', 'Fix them automatically')}</button>}
        {onRetest && <button type="button" className="btn btn-ghost sm" onClick={onRetest}>{t('أعد الاختبار', 'Test again')}</button>}
      </div>
    </div>
  );
}
