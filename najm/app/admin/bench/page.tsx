'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';

type Sig = { bytes: number; sections: number; inlineSvg: number; images: number; keyframes: number; mediaQueries: number; scrollWork: boolean; sticky: boolean; forms: number; buttons: number; needs: number; bilingual: boolean; darkMode: boolean; dbCollections: number; visibleChars: number; fakeProof: number };
type Row = { id: number; batch: string; brief: string; kind: string; variant: 'craft' | 'plain'; model: string; outcome: string; ms: number; in_tok: number; out_tok: number; html_len: number; critical: string[]; needs: number; signals: Sig; craft: string; created_at: string };
type Brief = { id: string; kind: string; ar: string };

const PRICE: Record<string, [number, number]> = { claude: [2.2, 11], gemini38: [0.825, 4.125] };
const usd = (r: Row) => { const p = PRICE[r.model]; return p ? (r.in_tok * p[0] + r.out_tok * p[1]) / 1e6 : 0; };
const yes = (b: boolean) => (b ? '✓' : '·');

/** Real-model benchmark of the studio craft guide. Each brief is built twice (with and without the guide) and both
 *  pages are measured the same way. Runs cost real AI money, so the server stops at the owner's limit. */
export default function AdminBench() {
  const { t } = useUI();
  const [ok, setOk] = useState<boolean | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [money, setMoney] = useState<{ spent: number; budget: number }>({ spent: 0, budget: 5 });
  const [model, setModel] = useState<'claude' | 'gemini38'>('claude');
  const [busy, setBusy] = useState(''); const [note, setNote] = useState('');
  const [view, setView] = useState<{ title: string; a?: string; b?: string } | null>(null);
  const stop = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/bench');
    if (r.status === 401 || r.status === 403) { setOk(false); return; }
    setOk(true);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setNote(t('جدول النتائج غير جاهز بعد في قاعدة البيانات.', 'The results table is not ready in the database yet.')); return; }
    setRows(j.rows || []); setBriefs(j.briefs || []); setMoney({ spent: j.spent || 0, budget: j.budget || 5 });
  }, [t]);
  useEffect(() => { load(); }, [load]);

  const has = (brief: string, variant: string) => rows.find((r) => r.brief === brief && r.variant === variant && r.model === model && r.outcome === 'ok');

  async function runAll() {
    stop.current = false; setNote('');
    const batch = 'b' + new Date().toISOString().slice(0, 16).replace(/[^0-9]/g, '');
    for (const b of briefs) {
      for (const variant of ['craft', 'plain'] as const) {
        if (stop.current) { setBusy(''); return; }
        if (has(b.id, variant)) continue;
        setBusy(`${b.id} · ${variant}`);
        const r = await fetch('/api/bench', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ batch, brief: b.id, variant, model }) }).catch(() => null);
        if (r && r.status === 402) { setNote(t('وصلت التجربة إلى حد الصرف المسموح، فتوقفت. النتائج المحفوظة في الجدول.', 'The spending limit was reached, so the benchmark stopped. Saved results are in the table.')); setBusy(''); await load(); return; }
        if (!r || !r.ok) {
          // say exactly why, and stop: a silent failure repeated sixteen times teaches nothing
          const j = r ? await r.json().catch(() => ({})) : {};
          const why: Record<string, [string, string]> = {
            AUTH: ['انتهت جلستك. سجّل الدخول من جديد ثم أعد المحاولة.', 'Your session ended. Sign in again and retry.'],
            ADMIN_ONLY: ['هذا الحساب ليس مديراً، أو يلزمه التحقق بخطوتين قبل أعمال الإدارة.', 'This account is not an admin, or it needs two-step verification for admin work.'],
            RATE: ['محاولات كثيرة خلال ساعة. انتظر ساعة ثم أكمل.', 'Too many runs in one hour. Wait an hour and continue.'],
            NOT_READY: ['جدول النتائج غير جاهز في قاعدة البيانات.', 'The results table is not ready in the database.'],
            SAVE: ['اكتمل البناء لكن تعذر حفظ النتيجة.', 'The build finished but the result could not be saved.'],
            BAD_INPUT: ['طلب غير صالح.', 'Invalid request.'],
          };
          const w = why[String(j.error || '')];
          const tail = ` [${b.id} · ${variant} · ${r ? 'HTTP ' + r.status : 'network'}${j.error ? ' · ' + j.error : ''}${j.message ? ' · ' + String(j.message).slice(0, 120) : ''}]`;
          setNote((w ? t(w[0], w[1]) : !r ? t('انقطع الاتصال قبل وصول الرد. أبقِ الصفحة مفتوحة وأعد المحاولة.', 'The connection dropped before a reply. Keep the page open and retry.') : r.status === 504 || r.status === 408 ? t('انتهى وقت الخادم قبل اكتمال البناء.', 'The server timed out before the build finished.') : t('تعذر التشغيل.', 'The run failed.')) + tail);
          setBusy(''); await load(); return;
        }
        await load();
      }
    }
    setBusy('');
  }

  async function open(b: Brief) {
    const a = has(b.id, 'craft'), p = has(b.id, 'plain');
    const get = async (r?: Row) => (r ? ((await (await fetch('/api/bench?id=' + r.id)).json().catch(() => ({}))).html as string) || '' : '');
    setView({ title: b.ar, a: await get(a), b: await get(p) });
  }

  if (ok === null) return <><Header minimal /><main className="wrap"><p className="muted">…</p></main></>;
  if (!ok) return <><Header minimal /><main className="wrap"><p>{t('هذه الصفحة لإدارة نجم فقط.', 'This page is for Najm admins only.')}</p></main></>;

  const cell = (r: Row | undefined, f: (r: Row) => string | number) => (r ? f(r) : '');
  const done = rows.filter((r) => r.model === model && r.outcome === 'ok');
  const avg = (v: string, f: (r: Row) => number) => { const x = done.filter((r) => r.variant === v); return x.length ? Math.round((x.reduce((n, r) => n + f(r), 0) / x.length) * 100) / 100 : 0; };

  return (
    <>
      <Header minimal />
      <main className="wrap" style={{ paddingBottom: 60 }}>
        <h1 style={{ fontSize: 24, margin: '18px 0 8px' }}>{t('تجربة دليل الصنعة بنماذج حقيقية', 'Studio craft benchmark with real models')}</h1>
        <p className="muted" style={{ lineHeight: 1.9, maxWidth: 780 }}>
          {t('كل طلب من الطلبات الثابتة يبنى مرتين بالنموذج نفسه: مرة بدليل الصنعة ومرة بدونه، ثم تقاس الصفحتان بالطريقة نفسها. لا يحفظ شيء في أي مشروع ولا تتحرك نجوم، لكن تكلفة الذكاء الاصطناعي حقيقية. الخادم يتوقف وحده عند حد الصرف. أبق الصفحة مفتوحة حتى ينتهي التشغيل (كل بناء من دقيقة إلى 5 دقائق).',
            'Each fixed brief is built twice with the same model: once with the craft guide and once without, then both pages are measured the same way. Nothing is saved to a project and no stars move, but the AI cost is real. The server stops by itself at the spending limit. Keep this page open until the run ends (1 to 5 minutes per build).')}
        </p>
        <p style={{ margin: '10px 0' }}><b>{t('المصروف حتى الآن (تقدير من عدد الرموز):', 'Spent so far (estimated from tokens):')}</b> <span dir="ltr">${money.spent.toFixed(2)} / ${money.budget.toFixed(2)}</span></p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '12px 0 18px' }}>
          <select value={model} onChange={(e) => setModel(e.target.value as 'claude' | 'gemini38')} disabled={!!busy} style={{ padding: '8px 10px', borderRadius: 10 }}>
            <option value="claude">Claude Sonnet</option>
            <option value="gemini38">Gemini 3.8 Flash</option>
          </select>
          <button className="btn btn-dark" disabled={!!busy || !briefs.length} onClick={runAll}>{busy ? t('جار التشغيل: ', 'Running: ') + busy : t('شغل الطلبات غير المنفذة', 'Run the briefs not done yet')}</button>
          {busy && <button className="btn btn-ghost" onClick={() => { stop.current = true; }}>{t('توقف بعد البناء الحالي', 'Stop after the current build')}</button>}
          <Link href="/admin" className="btn btn-ghost">{t('رجوع للإدارة', 'Back to admin')}</Link>
        </div>
        {note && <p style={{ color: 'var(--bad, #b42318)' }}>{note}</p>}
        {done.length > 0 && (
          <p style={{ lineHeight: 2 }}>
            <b>{t('المتوسط', 'Average')}</b> ({t('بالدليل', 'craft')} / {t('بدونه', 'plain')}): {t('المدة بالثواني', 'seconds')} <span dir="ltr">{avg('craft', (r) => r.ms / 1000)} / {avg('plain', (r) => r.ms / 1000)}</span> · {t('التكلفة', 'cost')} <span dir="ltr">${avg('craft', usd)} / ${avg('plain', usd)}</span> · {t('مشاكل حرجة', 'critical')} <span dir="ltr">{avg('craft', (r) => r.critical.length)} / {avg('plain', (r) => r.critical.length)}</span> · {t('رسوم SVG', 'inline SVG')} <span dir="ltr">{avg('craft', (r) => r.signals.inlineSvg)} / {avg('plain', (r) => r.signals.inlineSvg)}</span> · {t('أرقام بلا مصدر', 'unsourced numbers')} <span dir="ltr">{avg('craft', (r) => r.signals.fakeProof)} / {avg('plain', (r) => r.signals.fakeProof)}</span>
          </p>
        )}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr style={{ textAlign: 'start' }}>
              {[t('الطلب', 'Brief'), t('النسخة', 'Variant'), t('النتيجة', 'Outcome'), t('ثوان', 'Sec'), '$', t('حجم', 'KB'), t('حرجة', 'Critical'), t('أقسام', 'Sections'), 'SVG', t('حركة', 'Motion'), t('تمرير', 'Scroll'), t('ثابت', 'Sticky'), t('نماذج', 'Forms'), t('ينتظر المالك', 'Needs owner'), t('أرقام بلا مصدر', 'Unsourced'), t('مجموعات', 'Collections'), ''].map((h, i) => <th key={i} style={{ padding: '6px 8px', borderBottom: '1px solid var(--line-2)', textAlign: 'start', whiteSpace: 'nowrap' }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {briefs.flatMap((b) => (['craft', 'plain'] as const).map((v) => {
                const r = rows.find((x) => x.brief === b.id && x.variant === v && x.model === model);
                const td = (c: string | number, k: number) => <td key={k} style={{ padding: '6px 8px', borderBottom: '1px solid var(--line-2)', whiteSpace: 'nowrap' }}>{c}</td>;
                return (
                  <tr key={b.id + v}>
                    {td(v === 'craft' ? `${b.id} (${b.kind})` : '', 0)}
                    {td(v === 'craft' ? t('بالدليل', 'craft') : t('بدونه', 'plain'), 1)}
                    {td(cell(r, (x) => x.outcome), 2)}
                    {td(cell(r, (x) => Math.round(x.ms / 1000)), 3)}
                    {td(cell(r, (x) => usd(x).toFixed(2)), 4)}
                    {td(cell(r, (x) => Math.round(x.html_len / 1024)), 5)}
                    {td(cell(r, (x) => x.critical.join(', ') || '0'), 6)}
                    {td(cell(r, (x) => x.signals.sections), 7)}
                    {td(cell(r, (x) => x.signals.inlineSvg), 8)}
                    {td(cell(r, (x) => x.signals.keyframes), 9)}
                    {td(cell(r, (x) => yes(x.signals.scrollWork)), 10)}
                    {td(cell(r, (x) => yes(x.signals.sticky)), 11)}
                    {td(cell(r, (x) => x.signals.forms), 12)}
                    {td(cell(r, (x) => x.needs), 13)}
                    {td(cell(r, (x) => x.signals.fakeProof), 14)}
                    {td(cell(r, (x) => x.signals.dbCollections), 15)}
                    <td style={{ padding: '6px 8px', borderBottom: '1px solid var(--line-2)' }}>{v === 'craft' && (has(b.id, 'craft') || has(b.id, 'plain')) && <button className="btn btn-ghost sm" onClick={() => open(b)}>{t('قارن', 'Compare')}</button>}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
        {view && (
          <section style={{ marginTop: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
              <h2 style={{ fontSize: 17 }}>{view.title}</h2>
              <button className="btn btn-ghost sm" onClick={() => setView(null)}>{t('إغلاق', 'Close')}</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
              {([[t('بدليل الصنعة', 'With the craft guide'), view.a], [t('بدون الدليل', 'Without the guide'), view.b]] as [string, string | undefined][]).map(([label, html]) => (
                <div key={label}>
                  <p style={{ margin: '8px 0', fontWeight: 600 }}>{label}</p>
                  {html ? <iframe title={label} sandbox="allow-scripts" srcDoc={html} style={{ width: '100%', height: 640, border: '1px solid var(--line-2)', borderRadius: 12, background: '#fff' }} />
                    : <p className="muted">{t('لا توجد صفحة لهذه النسخة بعد.', 'No page for this variant yet.')}</p>}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
