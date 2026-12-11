'use client';
import { useCallback, useEffect, useState } from 'react';
import { Zap, Plus, Trash2, Play, Save, Sparkles, Copy, X, History } from 'lucide-react';
import { useUI } from '@/components/providers';
import './hub.css';

// Automation: "when this happens, if these conditions hold, do these steps". Ready-made templates, a builder,
// "describe it and Najm writes it", a safe test run (nothing leaves Najm), on/off, and the log of every run.

type TT = 'order' | 'booking' | 'review' | 'contact' | 'payment' | 'record' | 'schedule' | 'webhook';
type Cond = { field: string; op: string; value?: string };
type Act = { type: 'notify' | 'email' | 'whatsapp' | 'telegram' | 'slack' | 'webhook' | 'record'; title?: string; body?: string; to?: 'owner' | 'customer'; subject?: string; url?: string; collection?: string; fields?: Record<string, string> };
type Flow = { id?: number; name: string; enabled?: boolean; trigger: { type: TT; collection?: string; ops?: ('add' | 'update')[]; weekday?: number | null }; conditions: Cond[]; actions: Act[]; hook_token?: string };
type Run = { id: number; flow_id: number; status: string; test: boolean; steps: { i: number; type: string; ok: boolean; skipped?: boolean; note?: string }[]; ms: number | null; at: string };

const TRIG: [TT, string, string][] = [['order', 'طلب جديد', 'New order'], ['booking', 'حجز جديد', 'New booking'], ['payment', 'دفعة مؤكدة', 'Confirmed payment'], ['contact', 'رسالة تواصل', 'Contact message'], ['review', 'تقييم جديد', 'New review'], ['record', 'سجل في جدول', 'Row in a table'], ['schedule', 'كل ليلة / أسبوع', 'Nightly / weekly'], ['webhook', 'استدعاء من نظام آخر', 'Call from another system']];
const OPS: [string, string, string][] = [['eq', 'يساوي', 'equals'], ['neq', 'لا يساوي', 'is not'], ['gt', 'أكبر من', 'greater than'], ['lt', 'أصغر من', 'less than'], ['contains', 'يحتوي', 'contains'], ['exists', 'موجود', 'is filled'], ['empty', 'فارغ', 'is empty']];
const ACTS: [Act['type'], string, string][] = [['notify', 'تنبيه داخل نجم', 'Najm notification'], ['email', 'بريد', 'Email'], ['whatsapp', 'واتساب لك', 'WhatsApp to you'], ['telegram', 'رسالة Telegram', 'Telegram message'], ['slack', 'رسالة Slack', 'Slack message'], ['webhook', 'إرسال لنظام آخر', 'Send to another system'], ['record', 'إضافة سجل لجدول', 'Add a table row']];
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const STATUS: Record<string, [string, string]> = { ok: ['تم', 'Done'], test: ['تجربة ناجحة', 'Test passed'], partial: ['تم جزئياً', 'Partly done'], failed: ['فشل', 'Failed'], skipped: ['لم تتحقق الشروط', 'Conditions not met'], running: ['يعمل', 'Running'] };

const TEMPLATES: { ar: string; en: string; flow: Flow }[] = [
  { ar: 'شكر العميل بالبريد بعد كل طلب', en: 'Thank the customer by email after each order', flow: { name: 'شكر بعد الطلب', trigger: { type: 'order' }, conditions: [{ field: 'email', op: 'exists' }], actions: [{ type: 'email', to: 'customer', subject: 'شكراً لطلبك من {{site}}', body: 'أهلاً {{name}}،\nاستلمنا طلبك: {{items}}\nالإجمالي: {{total}} جنيه.\nسنتواصل معك قريباً.' }] } },
  { ar: 'تنبيه واتساب للطلبات الكبيرة', en: 'WhatsApp alert for big orders', flow: { name: 'طلب كبير', trigger: { type: 'order' }, conditions: [{ field: 'total', op: 'gt', value: '1000' }], actions: [{ type: 'whatsapp', body: 'طلب كبير على {{site}}: {{total}} جنيه من {{name}} ({{phone}})' }, { type: 'notify', title: 'طلب كبير', body: '{{name}}: {{total}} جنيه' }] } },
  { ar: 'تأكيد الحجز للعميل', en: 'Confirm bookings to the customer', flow: { name: 'تأكيد الحجز', trigger: { type: 'booking' }, conditions: [{ field: 'email', op: 'exists' }], actions: [{ type: 'email', to: 'customer', subject: 'تأكيد حجزك في {{site}}', body: 'أهلاً {{name}}،\nحجزك: {{service}} يوم {{date}} الساعة {{time}}.\nننتظرك.' }] } },
  { ar: 'حفظ رسائل التواصل في جدول', en: 'Save contact messages to a table', flow: { name: 'رسائل إلى جدول', trigger: { type: 'contact' }, conditions: [], actions: [{ type: 'record', collection: 'leads', fields: { name: '{{name}}', phone: '{{phone}}', email: '{{email}}', message: '{{message}}', status: 'جديد' } }] } },
  { ar: 'تنبيه عند تقييم ضعيف', en: 'Alert on a low review', flow: { name: 'تقييم ضعيف', trigger: { type: 'review' }, conditions: [{ field: 'rating', op: 'lt', value: '3' }], actions: [{ type: 'notify', title: 'تقييم ضعيف', body: '{{name}} أعطى {{rating}} من 5: {{message}}' }, { type: 'whatsapp', body: 'تقييم ضعيف على {{site}}: {{rating}} من 5 من {{name}}' }] } },
  { ar: 'تذكير أسبوعي يوم الأحد', en: 'Weekly reminder on Sunday', flow: { name: 'تذكير الأسبوع', trigger: { type: 'schedule', weekday: 0 }, conditions: [], actions: [{ type: 'notify', title: 'بداية الأسبوع', body: 'راجع طلبات وحجوزات {{site}} لهذا الأسبوع.' }] } },
];

const blank = (): Flow => ({ name: '', trigger: { type: 'order' }, conditions: [], actions: [{ type: 'notify', title: '', body: '' }] });

export function FlowsBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [flows, setFlows] = useState<Flow[] | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [colls, setColls] = useState<{ name: string }[]>([]);
  const [hookBase, setHookBase] = useState('');
  const [ed, setEd] = useState<Flow | null>(null);
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [test, setTest] = useState<{ status: string; steps: Run['steps'] } | null>(null);
  const [delId, setDelId] = useState<number | null>(null);
  const say = (m: string, e = '') => { setMsg(m); setErr(e); };

  const load = useCallback(async () => {
    const r = await fetch('/api/flows?project=' + projectId, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setFlows([]); if (j.error === 'NOT_READY') say('', t('الأتمتة غير مفعّلة بعد على هذا الخادم.', 'Automation is not switched on yet.')); return; }
    setFlows(j.flows); setRuns(j.runs); setColls(j.collections); setHookBase(j.hookBase);
  }, [projectId, t]);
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
    if (!ok) return say('', j.error === 'TOO_MANY' ? t('وصلت للحد: 30 أتمتة لكل مشروع.', 'Limit reached: 30 per project.') : t('راجع الخطوات: كل خطوة تحتاج بياناتها، والرابط يبدأ بـ https://', 'Check the steps: each needs its details, links must start with https://'));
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

  const setT = (patch: Partial<Flow['trigger']>) => ed && setEd({ ...ed, trigger: { ...ed.trigger, ...patch } });
  const setA = (i: number, patch: Partial<Act>) => ed && setEd({ ...ed, actions: ed.actions.map((a, k) => (k === i ? { ...a, ...patch } : a)) });
  const setC = (i: number, patch: Partial<Cond>) => ed && setEd({ ...ed, conditions: ed.conditions.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const trigLabel = (f: Flow) => { const x = TRIG.find((z) => z[0] === f.trigger.type); const base = x ? t(x[1], x[2]) : f.trigger.type; return f.trigger.type === 'record' ? `${base}: ${f.trigger.collection}` : f.trigger.type === 'schedule' && f.trigger.weekday != null ? `${t('كل', 'Every')} ${DAYS[f.trigger.weekday]}` : base; };

  return (
    <div className="card db fl">
      <div className="db-top">
        <h3><Zap size={18} /> {t('الأتمتة', 'Automation')}</h3>
        {!ed && <button className="btn btn-ghost sm" onClick={() => { setEd(blank()); setTest(null); }}><Plus size={14} />{t('أتمتة جديدة', 'New automation')}</button>}
      </div>
      <p className="muted">{t('عند حدث في موقعك (طلب، حجز، دفعة، سجل جديد، موعد ليلي) يتحقق نجم من شروطك ثم ينفّذ خطواتك بالترتيب ويسجّل كل تشغيل.', 'When something happens on your site, Najm checks your conditions, runs your steps in order and logs every run.')}</p>
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}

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
                    <span className="muted">{trigLabel(f)} · {f.actions.length} {t('خطوات', 'steps')}{last ? ` · ${t(...(STATUS[last.status] || [last.status, last.status]))}` : ''}</span>
                  </div>
                  {f.trigger.type === 'webhook' && f.hook_token && <div className="fl-hook"><code>{hookBase + f.hook_token}</code><button className="btn btn-ghost sm" onClick={() => { navigator.clipboard?.writeText(hookBase + f.hook_token); say(t('نُسخ الرابط.', 'Copied.')); }}><Copy size={13} /></button></div>}
                  <div className="db-tools">
                    <button className="btn btn-ghost sm" onClick={() => { setEd(JSON.parse(JSON.stringify(f))); setTest(null); }}>{t('تعديل', 'Edit')}</button>
                    <button className="btn btn-ghost sm" onClick={() => f.id && runTest(f.id)} disabled={busy}><Play size={13} />{t('تجربة', 'Test')}</button>
                    <button className="btn btn-ghost sm db-del" onClick={() => f.id && del(f.id)}><Trash2 size={13} />{delId === f.id ? t('اضغط مجدداً للحذف', 'Press again') : t('حذف', 'Delete')}</button>
                  </div>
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
          <div className="fl-sec"><b>{t('متى', 'When')}</b>
            <select value={ed.trigger.type} onChange={(e) => setEd({ ...ed, trigger: { type: e.target.value as TT }, actions: ed.actions.map((a) => (a.type === 'email' && (e.target.value === 'schedule' || e.target.value === 'webhook') ? { ...a, to: 'owner' } : a)) })}>
              {TRIG.map(([k, a, b]) => <option key={k} value={k}>{t(a, b)}</option>)}
            </select>
            {ed.trigger.type === 'record' && <>
              <select value={ed.trigger.collection || ''} onChange={(e) => setT({ collection: e.target.value, ops: ed.trigger.ops || ['add'] })}><option value="">{t('اختر الجدول', 'Pick a table')}</option>{colls.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select>
              <select value={(ed.trigger.ops || ['add']).join(',')} onChange={(e) => setT({ ops: e.target.value.split(',') as ('add' | 'update')[] })}><option value="add">{t('سجل جديد', 'New row')}</option><option value="update">{t('تعديل سجل', 'Changed row')}</option><option value="add,update">{t('جديد أو معدّل', 'New or changed')}</option></select>
            </>}
            {ed.trigger.type === 'schedule' && <select value={ed.trigger.weekday == null ? '' : String(ed.trigger.weekday)} onChange={(e) => setT({ weekday: e.target.value === '' ? null : Number(e.target.value) })}><option value="">{t('كل ليلة (10 مساءً)', 'Every night (10 PM)')}</option>{DAYS.map((d, i) => <option key={i} value={i}>{t('كل ' + d, 'Every ' + d)}</option>)}</select>}
            {ed.trigger.type === 'webhook' && <span className="muted">{t('بعد الحفظ يظهر رابط خاص ترسل إليه أي نظام بيانات JSON.', 'After saving you get a private address any system can POST JSON to.')}</span>}
          </div>
          <div className="fl-sec"><b>{t('إذا (اختياري)', 'If (optional)')}</b>
            {ed.conditions.map((c, i) => (
              <div key={i} className="fl-row">
                <input className="input" value={c.field} placeholder={t('الحقل مثل total', 'Field, e.g. total')} onChange={(e) => setC(i, { field: e.target.value })} />
                <select value={c.op} onChange={(e) => setC(i, { op: e.target.value })}>{OPS.map(([k, a, b]) => <option key={k} value={k}>{t(a, b)}</option>)}</select>
                {c.op !== 'exists' && c.op !== 'empty' && <input className="input" value={c.value || ''} onChange={(e) => setC(i, { value: e.target.value })} />}
                <button className="btn btn-ghost sm" onClick={() => setEd({ ...ed, conditions: ed.conditions.filter((_, k) => k !== i) })}><X size={13} /></button>
              </div>
            ))}
            {ed.conditions.length < 6 && <button className="btn btn-ghost sm" onClick={() => setEd({ ...ed, conditions: [...ed.conditions, { field: '', op: 'eq', value: '' }] })}><Plus size={13} />{t('شرط', 'Condition')}</button>}
          </div>
          <div className="fl-sec"><b>{t('افعل', 'Do')}</b>
            {ed.actions.map((a, i) => (
              <div key={i} className="fl-act">
                <div className="fl-row">
                  <span className="fl-n">{i + 1}</span>
                  <select value={a.type} onChange={(e) => setA(i, { type: e.target.value as Act['type'] })}>{ACTS.map(([k, x, y]) => <option key={k} value={k}>{t(x, y)}</option>)}</select>
                  {a.type === 'email' && <select value={a.to || 'owner'} onChange={(e) => setA(i, { to: e.target.value as 'owner' | 'customer' })}><option value="owner">{t('إلى بريدك', 'To you')}</option>{ed.trigger.type !== 'schedule' && ed.trigger.type !== 'webhook' && <option value="customer">{t('إلى بريد العميل', 'To the customer')}</option>}</select>}
                  <button className="btn btn-ghost sm" onClick={() => setEd({ ...ed, actions: ed.actions.filter((_, k) => k !== i) })} disabled={ed.actions.length < 2}><X size={13} /></button>
                </div>
                {a.type === 'notify' && <><input className="input" value={a.title || ''} placeholder={t('العنوان', 'Title')} onChange={(e) => setA(i, { title: e.target.value })} /><textarea className="input" rows={2} value={a.body || ''} onChange={(e) => setA(i, { body: e.target.value })} /></>}
                {a.type === 'email' && <><input className="input" value={a.subject || ''} placeholder={t('الموضوع', 'Subject')} onChange={(e) => setA(i, { subject: e.target.value })} /><textarea className="input" rows={4} value={a.body || ''} onChange={(e) => setA(i, { body: e.target.value })} /></>}
                {a.type === 'whatsapp' && <textarea className="input" rows={3} value={a.body || ''} onChange={(e) => setA(i, { body: e.target.value })} />}
                {(a.type === 'telegram' || a.type === 'slack') && <><textarea className="input" rows={3} value={a.body || ''} onChange={(e) => setA(i, { body: e.target.value })} /><small className="muted">{t('يُرسل إلى الحساب الذي تربطه في تبويب «الربط».', 'Sent to the account you connect in the Integrations tab.')}</small></>}
                {a.type === 'webhook' && <input className="input" dir="ltr" value={a.url || ''} placeholder="https://" onChange={(e) => setA(i, { url: e.target.value })} />}
                {a.type === 'record' && <>
                  <select value={a.collection || ''} onChange={(e) => setA(i, { collection: e.target.value })}><option value="">{t('اختر الجدول', 'Pick a table')}</option>{colls.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}{a.collection && !colls.some((c) => c.name === a.collection) && <option value={a.collection}>{a.collection}</option>}</select>
                  <textarea className="input" dir="ltr" rows={3} value={Object.entries(a.fields || {}).map(([k, v]) => `${k}: ${v}`).join('\n')} placeholder={'name: {{name}}\nphone: {{phone}}'}
                    onChange={(e) => setA(i, { fields: Object.fromEntries(e.target.value.split('\n').map((l) => { const m = l.indexOf(':'); return m > 0 ? [l.slice(0, m).trim(), l.slice(m + 1).trim()] : null; }).filter((x): x is [string, string] => !!x && !!x[0])) })} />
                </>}
              </div>
            ))}
            {ed.actions.length < 8 && <button className="btn btn-ghost sm" onClick={() => setEd({ ...ed, actions: [...ed.actions, { type: 'notify', title: '', body: '' }] })}><Plus size={13} />{t('خطوة', 'Step')}</button>}
            <p className="muted sm">{t('تقدر تكتب {{name}} و{{phone}} و{{email}} و{{items}} و{{total}} و{{date}} و{{site}} أو أي حقل من الحدث.', 'Use {{name}}, {{phone}}, {{email}}, {{items}}, {{total}}, {{date}}, {{site}} or any event field.')}</p>
          </div>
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
      <div className="db-top"><b>{t('نتيجة التجربة', 'Test result')}: {t(...(STATUS[test.status] || [test.status, test.status]))}</b><button className="btn btn-ghost sm" onClick={onClose}><X size={13} /></button></div>
      <p className="muted sm">{t('التجربة لا ترسل شيئاً خارج نجم: كل خطوة تقول ما كانت ستفعله.', 'A test sends nothing outside Najm: each step says what it would do.')}</p>
      <ol>{test.steps.map((s) => <li key={s.i} className={s.ok ? '' : 'bad'}>{s.ok ? '✓' : '✗'} {s.type}{s.note ? ' · ' + s.note : ''}</li>)}</ol>
    </div>
  );
}
