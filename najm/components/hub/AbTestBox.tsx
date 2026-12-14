'use client';
import { useCallback, useEffect, useState } from 'react';
import { Split } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { abVerdict, type AbSide } from '@/lib/abTest';

type Mem = Record<string, unknown>;
const ACTS = ['order', 'booking', 'contact', 'whatsapp'];

/** Headline A/B test for the published home page. The owner writes a second headline; half the visitors see it.
 *  Each side's visits and actions (orders, bookings, messages, WhatsApp clicks) are counted from the site's own
 *  tracking, and the owner adopts the winner with one press. */
export function AbTestBox({ projectId, published, onMem }: { projectId: string; published: boolean; onMem?: (patch: Mem) => void }) {
  const { t, day } = useUI();
  const [mem, setMem] = useState<Mem | null>(null); const [orig, setOrig] = useState('');
  const [b, setB] = useState(''); const [res, setRes] = useState<{ a: AbSide; b: AbSide } | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const { data } = await sb().from('najm_projects').select('html,memory').eq('id', projectId).maybeSingle();
    const m = ((data?.memory as Mem) || {});
    setMem(m); setB(typeof m.ab_b === 'string' ? m.ab_b : '');
    try { const doc = new DOMParser().parseFromString(String(data?.html || ''), 'text/html'); setOrig((doc.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim()); } catch { setOrig(''); }
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  const on = mem?.ab_on === '1' && typeof mem?.ab_since === 'string';
  const since = typeof mem?.ab_since === 'string' ? mem.ab_since : '';

  useEffect(() => {
    if (!on || !since) { setRes(null); return; }
    const s = sb();
    const count = (side: 'a' | 'b', acts: boolean) => {
      let q = s.from('najm_events').select('id', { count: 'exact', head: true }).eq('project_id', projectId).gte('created_at', since);
      q = acts ? q.in('type', ACTS).eq('data->>_ab', side) : q.eq('type', 'visit').eq('data->>ab', side);
      return q.then(({ count: n }) => n || 0);
    };
    Promise.all([count('a', false), count('a', true), count('b', false), count('b', true)])
      .then(([va, ca, vb, cb]) => setRes({ a: { visits: va, acts: ca }, b: { visits: vb, acts: cb } }));
  }, [on, since, projectId]);

  async function save(patch: Mem, ok: string) {
    setBusy(true); setErr(''); setMsg('');
    const { data } = await sb().from('najm_projects').select('memory').eq('id', projectId).maybeSingle(); // latest, so nothing saved elsewhere is lost
    const memory = { ...((data?.memory as Mem) || {}), ...patch };
    const { error } = await sb().from('najm_projects').update({ memory }).eq('id', projectId);
    setBusy(false);
    if (error) { setErr(t('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save. Try again.')); return; }
    setMem(memory); onMem?.(patch); setMsg(ok);
  }
  const start = () => {
    const v = b.replace(/\s+/g, ' ').trim().slice(0, 160);
    if (v.length < 3 || v === orig) { setErr(t('اكتب عنواناً مختلفاً عن العنوان الحالي، من 3 أحرف على الأقل.', 'Write a headline different from the current one, at least 3 letters.')); return; }
    save({ ab_on: '1', ab_b: v, ab_a: orig, ab_since: new Date().toISOString(), ab_fix: '' }, t('بدأ الاختبار. نصف زوار الصفحة الرئيسية يرون العنوان الجديد خلال دقيقة.', 'The test has started. Half of your home page visitors see the new headline within a minute.'));
  };
  const stop = () => save({ ab_on: '' }, t('أُوقف الاختبار، والصفحة تعرض عنوانها الأصلي للجميع.', 'Test stopped. Everyone sees the original headline.'));
  const adoptB = () => save({ ab_on: '', ab_fix: String(mem?.ab_b || '') }, t('اعتُمد العنوان الجديد، ويراه كل الزوار الآن.', 'The new headline is adopted; all visitors see it now.'));
  const clearFix = () => save({ ab_fix: '' }, t('عادت الصفحة لعنوانها الأصلي.', 'The page is back to its original headline.'));

  const v = res ? abVerdict(res.a, res.b) : null;
  const rate = (x: AbSide) => (x.visits ? ((x.acts / x.visits) * 100).toFixed(1) : '0') + '%';
  const fix = typeof mem?.ab_fix === 'string' ? mem.ab_fix : '';

  return (
    <div className="card db ab">
      <h3><Split size={18} /> {t('اختبار عنوانين', 'Headline A/B test')}</h3>
      <p className="muted">{t('جرّب عنواناً ثانياً لصفحتك الرئيسية. يرى نصف الزوار العنوان الحالي والنصف الآخر الجديد، ويحسب نجم لكل عنوان الطلبات والحجوزات والرسائل وضغطات واتساب، فتعتمد الأفضل بضغطة.', 'Try a second headline on your home page. Half of the visitors see the current one and half the new one; Najm counts orders, bookings, messages and WhatsApp clicks for each, and you adopt the better one with one press.')}</p>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}
      {!published && <p className="muted">{t('انشر الموقع أولاً ليبدأ الاختبار على زوار حقيقيين.', 'Publish the site first so the test runs on real visitors.')}</p>}
      {mem === null ? null : !orig ? (
        <p className="muted">{t('لا يوجد عنوان رئيسي (h1) في الصفحة الرئيسية. اطلب من نجم في المحادثة إضافة عنوان رئيسي ثم عُد إلى هنا.', 'The home page has no main headline (h1). Ask Najm in the chat to add one, then come back here.')}</p>
      ) : on ? (
        <>
          <div className="ab-grid">
            {(['a', 'b'] as const).map((k) => (
              <div key={k} className={'ab-side' + (v?.winner === k ? ' win' : '')}>
                <small className="muted">{k === 'a' ? t('العنوان الحالي (أ)', 'Current headline (A)') : t('العنوان الجديد (ب)', 'New headline (B)')}</small>
                <b dir="auto">{k === 'a' ? String(mem.ab_a || orig) : String(mem.ab_b || '')}</b>
                {res && <span>{t(`${res[k].visits} زيارة · ${res[k].acts} إجراء · تحويل ${rate(res[k])}`, `${res[k].visits} visits · ${res[k].acts} actions · ${rate(res[k])} conversion`)}</span>}
              </div>
            ))}
          </div>
          {v && <p className="ab-v">{v.winner ? t(`العنوان ${v.winner === 'a' ? 'الحالي' : 'الجديد'} يجلب إجراءات أكثر بفارق واضح (ثقة ${v.confidence}%).`, `The ${v.winner === 'a' ? 'current' : 'new'} headline brings clearly more actions (${v.confidence}% confidence).`) : v.reason === 'few' ? t(`النتيجة غير كافية بعد: يحتاج كل عنوان 100 زيارة على الأقل، و10 إجراءات بينهما.`, 'Not enough data yet: each headline needs at least 100 visits, and 10 actions between them.') : t('لا فرق واضح بين العنوانين حتى الآن. اترك الاختبار يعمل مدة أطول.', 'No clear difference yet. Let the test run longer.')}</p>}
          <small className="muted">{t('بدأ', 'Started')} {day(since, true)}</small>
          <div className="ab-act">
            <button className="btn btn-mint sm" disabled={busy} onClick={adoptB}>{t('اعتمد العنوان الجديد', 'Adopt the new headline')}</button>
            <button className="btn btn-ghost sm" disabled={busy} onClick={stop}>{t('أبقِ الحالي وأوقف الاختبار', 'Keep the current one and stop')}</button>
          </div>
        </>
      ) : (
        <>
          {fix && <p className="muted">{t('العنوان المعتمد حالياً من اختبار سابق:', 'Headline adopted from an earlier test:')} <b dir="auto">{fix}</b> <button className="ab-link" disabled={busy} onClick={clearFix}>{t('ارجع للأصلي', 'Back to the original')}</button></p>}
          <label className="field">{t('العنوان الحالي', 'Current headline')}<input className="input" dir="auto" value={orig} readOnly /></label>
          <label className="field">{t('العنوان الجديد للتجربة', 'New headline to try')}<input className="input" dir="auto" maxLength={160} value={b} onChange={(e) => setB(e.target.value)} placeholder={t('مثل: اطلب وجبتك الآن وتصلك خلال 30 دقيقة', 'e.g. Order now, delivered in 30 minutes')} /></label>
          <div><button className="btn btn-primary sm" disabled={busy || !published || b.trim().length < 3} onClick={start}>{t('ابدأ الاختبار', 'Start the test')}</button></div>
        </>
      )}
    </div>
  );
}
