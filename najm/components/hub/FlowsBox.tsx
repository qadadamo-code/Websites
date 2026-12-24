'use client';
import { useCallback, useEffect, useState } from 'react';
import { Zap, Plus, Trash2, Play, Save, Sparkles, Copy, X, History, UserCheck, Check } from 'lucide-react';
import { FlowCanvas, TRIG, DAYS, type Flow, type Leaf } from './FlowCanvas';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import './hub.css';

// Automation: "when this happens, if these conditions hold, do these steps". Ready-made templates, a builder,
// "describe it and Najm writes it", a safe test run (nothing leaves Najm), on/off, and the log of every run.

type Approval = { id: number; flow: string; title: string; created_at: string; expires_at: string; data: Record<string, unknown> };
type Run = { id: number; flow_id: number; status: string; test: boolean; steps: { i: number; type: string; ok: boolean; skipped?: boolean; note?: string }[]; ms: number | null; at: string };

const STATUS: Record<string, [string, string]> = { ok: ['تم', 'Done'], test: ['تجربة ناجحة', 'Test passed'], partial: ['تم جزئياً', 'Partly done'], failed: ['فشل', 'Failed'], skipped: ['لم تتحقق الشروط', 'Conditions not met'], running: ['يعمل', 'Running'], waiting: ['ينتظر ثم يكمل', 'Waiting, then continues'] };

const TEMPLATES: { ar: string; en: string; flow: Flow }[] = [
  { ar: 'شكر العميل بالبريد بعد كل طلب', en: 'Thank the customer by email after each order', flow: { name: 'شكر بعد الطلب', trigger: { type: 'order' }, conditions: [{ field: 'email', op: 'exists' }], actions: [{ type: 'email', to: 'customer', subject: 'شكراً لطلبك من {{site}}', body: 'أهلاً {{name}}،\nاستلمنا طلبك: {{items}}\nالإجمالي: {{total}} جنيه.\nسنتواصل معك قريباً.' }] } },
  { ar: 'تنبيه واتساب للطلبات الكبيرة', en: 'WhatsApp alert for big orders', flow: { name: 'طلب كبير', trigger: { type: 'order' }, conditions: [{ field: 'total', op: 'gt', value: '1000' }], actions: [{ type: 'whatsapp', body: 'طلب كبير على {{site}}: {{total}} جنيه من {{name}} ({{phone}})' }, { type: 'notify', title: 'طلب كبير', body: '{{name}}: {{total}} جنيه' }] } },
  { ar: 'تأكيد الحجز للعميل', en: 'Confirm bookings to the customer', flow: { name: 'تأكيد الحجز', trigger: { type: 'booking' }, conditions: [{ field: 'email', op: 'exists' }], actions: [{ type: 'email', to: 'customer', subject: 'تأكيد حجزك في {{site}}', body: 'أهلاً {{name}}،\nحجزك: {{service}} يوم {{date}} الساعة {{time}}.\nننتظرك.' }] } },
  { ar: 'حفظ رسائل التواصل في جدول', en: 'Save contact messages to a table', flow: { name: 'رسائل إلى جدول', trigger: { type: 'contact' }, conditions: [], actions: [{ type: 'record', collection: 'leads', fields: { name: '{{name}}', phone: '{{phone}}', email: '{{email}}', message: '{{message}}', status: 'جديد' } }] } },
  { ar: 'تنبيه عند تقييم ضعيف', en: 'Alert on a low review', flow: { name: 'تقييم ضعيف', trigger: { type: 'review' }, conditions: [{ field: 'rating', op: 'lt', value: '3' }], actions: [{ type: 'notify', title: 'تقييم ضعيف', body: '{{name}} أعطى {{rating}} من 5: {{message}}' }, { type: 'whatsapp', body: 'تقييم ضعيف على {{site}}: {{rating}} من 5 من {{name}}' }] } },
  { ar: 'تذكير أسبوعي يوم الأحد', en: 'Weekly reminder on Sunday', flow: { name: 'تذكير الأسبوع', trigger: { type: 'schedule', weekday: 0 }, conditions: [], actions: [{ type: 'notify', title: 'بداية الأسبوع', body: 'راجع طلبات وحجوزات {{site}} لهذا الأسبوع.' }] } },
];

const blank = (): Flow => ({ name: '', trigger: { type: 'order' }, conditions: [], actions: [{ type: 'notify', title: '', body: '' } as Leaf] });

type FlowVer = { id: number; version: number | null; name: string; steps: number; saved_at: string; by: string | null };

export function FlowsBox({ projectId }: { projectId: string }) {
  const { t, day } = useUI();
  const [flows, setFlows] = useState<Flow[] | null>(null);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [colls, setColls] = useState<{ name: string }[]>([]);
  const [hookBase, setHookBase] = useState('');
  const [ed, setEd] = useState<Flow | null>(null);
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [test, setTest] = useState<{ status: string; steps: Run['steps'] } | null>(null);
  const [delId, setDelId] = useState<number | null>(null);
  const [hist, setHist] = useState<{ flow: number; list: FlowVer[] } | null>(null);
  async function history(id: number) {
    if (hist?.flow === id) { setHist(null); return; }
    const { data, error } = await sb().rpc('najm_flow_history', { p_flow: id });
    if (error) { say('', t('سجل الإصدارات غير متاح بعد.', 'Version history is not available yet.')); return; }
    setHist({ flow: id, list: (data as FlowVer[]) || [] });
  }
  async function restore(flow: number, v: number) {
    if (!window.confirm(t('استعادة هذا الإصدار؟ يُحفظ الإصدار الحالي في السجل أيضاً، فتستطيع الرجوع إليه.', 'Restore this version? The current one is kept in the history too, so you can go back.'))) return;
    setBusy(true);
    const { error } = await sb().rpc('najm_flow_restore', { p_flow: flow, p_version: v });
    setBusy(false);
    if (error) { say('', t('تعذّرت الاستعادة.', 'Could not restore.')); return; }
    say(t('استُعيد الإصدار.', 'Version restored.')); setHist(null); load();
  }
  const say = (m: string, e = '') => { setMsg(m); setErr(e); };

  const load = useCallback(async () => {
    const r = await fetch('/api/flows?project=' + projectId, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setFlows([]); if (j.error === 'NOT_READY') say('', t('الأتمتة غير مفعّلة بعد على هذا الخادم.', 'Automation is not switched on yet.')); return; }
    setFlows(j.flows); setRuns(j.runs); setColls(j.collections); setHookBase(j.hookBase);
    const { data: ap } = await sb().rpc('najm_flow_approvals', { p_project: projectId });
    setApprovals(Array.isArray(ap) ? (ap as Approval[]) : []);
  }, [projectId, t]);
  async function answer(a: Approval, ok: boolean) {
    setBusy(true);
    const { data, error } = await sb().rpc('najm_flow_approve', { p_id: a.id, p_ok: ok });
    setBusy(false);
    if (error || data !== true) { say('', t('تعذّر الرد. ربما انتهت مدتها.', 'Could not answer; it may have expired.')); load(); return; }
    say(ok ? t('وافقت. تكمل الأتمتة خطواتها خلال 5 دقائق.', 'Approved. The automation carries on within 5 minutes.') : t('رفضت، فتوقفت هذه الأتمتة عند هذه الخطوة.', 'Rejected. This run stops here.'));
    load();
  }
  useEffect(() => { load(); }, [load]);

  async function call(body: Record<string, unknown>) {
    const r = await fetch('/api/flows', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId, ...body }) });
    return { ok: r.ok, j: await r.json().catch(() => ({})) };
  }
  async function save() {
    if (!ed) return;
    setBusy(true);
    const { ok, j } = await call({ action: 'save', id: ed.id, flow: ed });
    setBusy(false);
    if (!ok) return say('', j.error === 'TOO_MANY' ? t('وصلت للحد: 30 أتمتة لكل مشروع.', 'Limit reached: 30 per project.') : t('راجع الخطوات: كل خطوة تحتاج بياناتها، والرابط يبدأ بـ https://، وكل تفرّع يحتاج شرطاً وخطوة واحدة على الأقل.', 'Check the steps: each needs its details, links must start with https://, and each fork needs a condition and at least one step.'));
    setEd(null); say(t('حُفظت الأتمتة وهي تعمل الآن.', 'Saved and running.')); load();
  }
  async function aiDraft() {
    if (!desc.trim()) return;
    setBusy(true); say('');
    const { ok, j } = await call({ action: 'ai', description: desc });
    setBusy(false);
    if (!ok) return say('', j.error === 'NO_CREDITS' ? t('رصيد النجوم لا يكفي.', 'Not enough stars.') : j.reason || t('لم أستطع كتابتها، جرّب وصفاً أوضح.', 'Could not write it; try a clearer description.'));
    setEd(j.flow); setDesc(''); say(t('هذه مسودة. راجعها ثم احفظ.', 'A draft: review it, then save.'));
  }
  async function runTest(id: number) {
    setBusy(true); setTest(null);
    const { j } = await call({ action: 'test', id });
    setBusy(false); setTest({ status: j.status, steps: j.steps || [] }); load();
  }
  async function toggle(f: Flow) { await call({ action: 'toggle', id: f.id, enabled: !f.enabled }); load(); }
  async function del(id: number) {
    if (delId !== id) { setDelId(id); return; }
    setDelId(null); await call({ action: 'delete', id }); load();
  }

  const trigLabel = (f: Flow) => { const x = TRIG.find((z) => z[0] === f.trigger.type); const base = x ? t(x[1], x[2]) : f.trigger.type; return f.trigger.type === 'record' ? `${base}: ${f.trigger.collection}` : f.trigger.type === 'schedule' && f.trigger.weekday != null ? `${t('كل', 'Every')} ${DAYS[f.trigger.weekday]}` : base; };

  return (
    <div className="card db fl">
      <div className="db-top">
        <h3><Zap size={18} /> {t('الأتمتة', 'Automation')}</h3>
        {!ed && <button className="btn btn-ghost sm" onClick={() => { setEd(blank()); setTest(null); }}><Plus size={14} />{t('أتمتة جديدة', 'New automation')}</button>}
      </div>
      <p className="muted">{t('عند حدث في موقعك (طلب، حجز، دفعة، سجل جديد، موعد ليلي) يتحقق نجم من شروطك ثم ينفّذ خطواتك بالترتيب ويسجّل كل تشغيل.', 'When something happens on your site, Najm checks your conditions, runs your steps in order and logs every run.')}</p>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}

      {!ed && approvals.length > 0 && (
        <div className="fl-appr">
          <b><UserCheck size={15} /> {t('بانتظار موافقتك', 'Waiting for your approval')} ({approvals.length})</b>
          {approvals.map((a) => (
            <div key={a.id} className="fl-appr-row">
              <div><strong dir="auto">{a.title}</strong><small className="muted" dir="auto">{a.flow} · {day(a.created_at, true)}{Object.entries(a.data || {}).filter(([k]) => k !== 'ai').map(([k, v]) => ` · ${k}: ${String(v)}`).join('')}</small>
                {typeof a.data?.ai === 'string' && a.data.ai !== '' ? <p className="fl-appr-ai" dir="auto">{String(a.data.ai)}</p> : null}</div>
              <span><button className="btn btn-primary sm" disabled={busy} onClick={() => answer(a, true)}><Check size={14} />{t('وافق', 'Approve')}</button>
                <button className="btn btn-ghost sm" disabled={busy} onClick={() => answer(a, false)}><X size={14} />{t('ارفض', 'Reject')}</button></span>
            </div>
          ))}
          <small className="muted">{t('ما لا ترد عليه خلال 7 أيام يتوقف تلقائياً.', 'Anything left unanswered for 7 days stops by itself.')}</small>
        </div>
      )}

      {!ed && (
        <>
          <div className="fl-ai">
            <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('صف ما تريد: مثلاً «لما يجي طلب أكبر من 500 ابعتلي واتساب وضيفه لجدول المتابعة»', 'Describe it, e.g. "when an order is over 500, WhatsApp me and add it to the follow-up table"')} onKeyDown={(e) => e.key === 'Enter' && aiDraft()} />
            <button className="btn btn-primary sm" onClick={aiDraft} disabled={busy || !desc.trim()}><Sparkles size={14} />{t('اكتبها لي', 'Write it')}</button>
          </div>
          {flows && flows.length === 0 && (
            <div className="fl-tpl">
              <b>{t('ابدأ من قالب', 'Start from a template')}</b>
              {TEMPLATES.map((x) => <button key={x.en} onClick={() => setEd(JSON.parse(JSON.stringify(x.flow)))}>{t(x.ar, x.en)}</button>)}
            </div>
          )}
          <div className="fl-list">
            {flows === null ? <p className="muted">…</p> : flows.map((f) => {
              const last = runs.find((r) => r.flow_id === f.id);
              return (
                <div key={f.id} className={'fl-item' + (f.enabled ? '' : ' off')}>
                  <div className="fl-head">
                    <label className="fl-sw"><input type="checkbox" checked={!!f.enabled} onChange={() => toggle(f)} /> <b>{f.name}</b></label>
                    <span className="muted">{trigLabel(f)} · {f.actions.reduce((n, a) => n + (a.type === 'branch' ? a.then.length + a.else.length : 1), 0)} {t('خطوات', 'steps')}{f.actions.some((a) => a.type === 'branch') ? t(' · فيها تفرّع', ' · with a fork') : ''}{last ? ` · ${t(...(STATUS[last.status] || [last.status, last.status]))}` : ''}</span>
                  </div>
                  {f.trigger.type === 'webhook' && f.hook_token && <div className="fl-hook"><code>{hookBase + f.hook_token}</code><button className="btn btn-ghost sm" onClick={() => { navigator.clipboard?.writeText(hookBase + f.hook_token); say(t('نُسخ الرابط.', 'Copied.')); }}><Copy size={13} /></button></div>}
                  <div className="db-tools">
                    <button className="btn btn-ghost sm" onClick={() => { setEd(JSON.parse(JSON.stringify(f))); setTest(null); }}>{t('تعديل', 'Edit')}</button>
                    <button className="btn btn-ghost sm" onClick={() => f.id && runTest(f.id)} disabled={busy}><Play size={13} />{t('تجربة', 'Test')}</button>
                    <button className="btn btn-ghost sm" onClick={() => f.id && history(f.id)}>{t('الإصدارات', 'Versions')}</button>
                    <button className="btn btn-ghost sm db-del" onClick={() => f.id && del(f.id)}><Trash2 size={13} />{delId === f.id ? t('اضغط مجدداً للحذف', 'Press again') : t('حذف', 'Delete')}</button>
                  </div>
                  {hist && hist.flow === f.id && (hist.list.length ? <ul className="dm-list" style={{ marginTop: 8 }}>{hist.list.map((v) => <li key={v.id}><span dir="auto"><b>{v.name}</b> · {v.steps} {t('خطوات', 'steps')}</span><span className="dm-st">{day(v.saved_at, true)}{v.by ? ' · ' + v.by : ''}</span><button className="btn btn-ghost sm" disabled={busy} onClick={() => f.id && restore(f.id, v.id)}>{t('استعادة', 'Restore')}</button></li>)}</ul>
                    : <p className="muted" style={{ marginTop: 8 }}>{t('لا إصدارات سابقة بعد. يُحفظ كل تعديل من الآن.', 'No earlier versions yet. Every change is kept from now on.')}</p>)}
                </div>
              );
            })}
          </div>
          {test && <TestOut test={test} t={t} onClose={() => setTest(null)} />}
          {runs.length > 0 && (
            <details className="fl-runs"><summary><History size={14} /> {t('سجل التشغيل', 'Run log')} ({runs.length})</summary>
              <div className="db-log"><table><tbody>{runs.map((r) => (
                <tr key={r.id}><td>{new Date(r.at).toLocaleString()}</td><td>{flows?.find((f) => f.id === r.flow_id)?.name || r.flow_id}</td><td>{r.test ? t('تجربة · ', 'Test · ') : ''}{t(...(STATUS[r.status] || [r.status, r.status]))}</td>
                  <td title={(r.steps || []).map((s) => `${s.type}: ${s.ok ? 'ok' : 'x'} ${s.note || ''}`).join('\n')}>{(r.steps || []).map((s) => (s.ok ? '✓' : '✗')).join(' ')}</td></tr>
              ))}</tbody></table></div>
            </details>
          )}
        </>
      )}

      {ed && (
        <div className="fl-ed">
          <label>{t('الاسم', 'Name')}<input className="input" value={ed.name} onChange={(e) => setEd({ ...ed, name: e.target.value })} /></label>
          <FlowCanvas ed={ed} setEd={setEd} colls={colls} t={t} />
          <div className="db-tools">
            <button className="btn btn-primary sm" onClick={save} disabled={busy}><Save size={14} />{t('حفظ', 'Save')}</button>
            <button className="btn btn-ghost sm" onClick={() => setEd(null)}>{t('إلغاء', 'Cancel')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function TestOut({ test, t, onClose }: { test: { status: string; steps: Run['steps'] }; t: (a: string, b: string) => string; onClose: () => void }) {
  return (
    <div className="fl-test">
      <div className="db-top"><b>{t('نتيجة التجربة', 'Test result')}: {t(...(STATUS[test.status] || [test.status, test.status]))}</b><button className="btn btn-ghost sm" onClick={onClose} aria-label={t('إغلاق', 'Close')} title={t('إغلاق', 'Close')}><X size={13} /></button></div>
      <p className="muted sm">{t('التجربة لا ترسل شيئاً خارج نجم: كل خطوة تقول ما كانت ستفعله.', 'A test sends nothing outside Najm: each step says what it would do.')}</p>
      <ol>{test.steps.map((s) => <li key={s.i} className={s.ok ? '' : 'bad'}>{s.ok ? '✓' : '✗'} {s.type}{s.note ? ' · ' + s.note : ''}</li>)}</ol>
    </div>
  );
}
