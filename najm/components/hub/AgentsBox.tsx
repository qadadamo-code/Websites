'use client';
import { useCallback, useEffect, useState } from 'react';
import { Bot, Plus, Play, Trash2, Check, X, Pause, Users } from 'lucide-react';
import { useUI } from '@/components/providers';
import { AGENT_ROLES, ROLE_INFO, latestReports, type AgentRole, type Cadence } from '@/lib/agentsCore';
import './hub.css';

// AI agents: each has a role, instructions, a schedule and a monthly star budget. A run reads the project's recent
// data and writes a summary; anything that reaches a customer or changes data waits here for a person to approve.

type Agent = { id: number; name: string; role: AgentRole; instructions: string; cadence: Cadence; weekday: number; budget_month: number; enabled: boolean; last_run_at: string | null; spent: number };
type Run = { id: number; agent_id: number; at: string; trigger: string; status: 'ok' | 'skipped' | 'error'; stars: number; summary: string };
type Task = { id: number; agent_id: number; kind: 'note' | 'email' | 'record'; title: string; payload: Record<string, unknown>; status: string; result: string | null; created_at: string };
type Draft = { id?: number; name: string; role: AgentRole; instructions: string; cadence: Cadence; weekday: number; budget: number; enabled: boolean };
const DAYS: [string, string][] = [['الأحد', 'Sunday'], ['الاثنين', 'Monday'], ['الثلاثاء', 'Tuesday'], ['الأربعاء', 'Wednesday'], ['الخميس', 'Thursday'], ['الجمعة', 'Friday'], ['السبت', 'Saturday']];
const TS: Record<string, [string, string]> = { pending: ['بانتظار موافقتك', 'Waiting for you'], done: ['نُفّذت', 'Done'], failed: ['تعذّر التنفيذ', 'Failed'], rejected: ['رُفضت', 'Rejected'], approved: ['جارٍ التنفيذ', 'Running'] };
const KIND: Record<Task['kind'], [string, string]> = { note: ['اقتراح', 'Suggestion'], email: ['بريد لعميل', 'Email to a customer'], record: ['إضافة سجل', 'Add a row'] };

export function AgentsBox({ projectId }: { projectId: string }) {
  const { t } = useUI();
  const [d, setD] = useState<{ agents: Agent[]; runs: Run[]; tasks: Task[]; cost: number; meetCost?: number } | null>(null);
  const [agenda, setAgenda] = useState('');
  const [meet, setMeet] = useState<{ text: string; at: string } | null>(null);
  useEffect(() => { try { const v = localStorage.getItem('najm-meet-' + projectId); if (v) setMeet(JSON.parse(v)); } catch { /* nothing saved */ } }, [projectId]);
  const [off, setOff] = useState(false);
  const [ed, setEd] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string>('');
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/agents?project=' + projectId, { cache: 'no-store' });
    if (r.status === 503) { setOff(true); return; }
    if (r.ok) setD(await r.json());
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  async function post(body: Record<string, unknown>) {
    const r = await fetch('/api/agents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: projectId, ...body }) });
    return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) as Record<string, unknown> };
  }
  const errText = (e: unknown, status: number) => {
    const c = String(e || '');
    return c === 'PLAN_REQUIRED' ? t('الوكلاء متاحون في الباقات المدفوعة.', 'Agents are available on paid plans.')
      : c === 'LIMIT' ? t('يمكن أن يضم المشروع خمسة وكلاء كحد أقصى.', 'A project can have at most five agents.')
      : c === 'NAME' ? t('اكتب اسماً للوكيل.', 'Give the agent a name.')
      : c === 'NO_CREDITS' || status === 402 ? t('رصيد النجوم لا يكفي لتشغيل الوكيل.', 'Not enough stars to run the agent.')
      : c === 'RATE' ? t('شغّلت هذا الوكيل كثيراً في الساعة الأخيرة. حاول لاحقاً.', 'This agent ran many times in the last hour. Try later.')
      : t('تعذّر التنفيذ. حاول مرة أخرى.', 'Could not do that. Try again.');
  };
  async function save() {
    if (!ed) return; setBusy('save'); setErr(''); setMsg('');
    const r = await post({ action: 'save', ...ed });
    setBusy('');
    if (!r.ok) { setErr(errText(r.j.error, r.status)); return; }
    setEd(null); setMsg(t('حُفظ الوكيل.', 'Agent saved.')); load();
  }
  async function run(a: Agent) {
    setBusy('run' + a.id); setErr(''); setMsg('');
    const r = await post({ action: 'run', id: a.id });
    setBusy('');
    if (!r.ok && r.j.status !== 'skipped') { setErr(errText(r.j.error ?? r.j.reason, r.status)); load(); return; }
    setMsg(r.j.status === 'skipped' ? String(r.j.summary || '') : t(`انتهى التشغيل${Number(r.j.tasks) ? `، و${r.j.tasks} مهمة بانتظار موافقتك` : ''}.`, `Run finished${Number(r.j.tasks) ? `, ${r.j.tasks} task(s) waiting for you` : ''}.`));
    setOpen(a.id); load();
  }
  async function holdMeeting() {
    setBusy('meet'); setErr(''); setMsg('');
    const r = await post({ action: 'meet', agenda });
    setBusy('');
    if (!r.ok) {
      setErr(r.j.error === 'NO_REPORTS' ? t('لا توجد تقارير بعد. شغّل دوراً واحداً على الأقل ثم اعقد الاجتماع.', 'No reports yet. Run at least one role, then hold the meeting.')
        : r.j.error === 'AI_FAILED' ? t('تعذّر عقد الاجتماع هذه المرة، وأُعيدت النجوم إلى رصيدك.', 'The meeting could not be held this time. The stars were returned.')
        : r.status === 402 ? t('رصيد النجوم لا يكفي لعقد الاجتماع.', 'Not enough stars to hold the meeting.')
        : r.j.error === 'RATE' ? t('عقدت اجتماعات كثيرة في الساعة الأخيرة. حاول لاحقاً.', 'Many meetings in the last hour. Try later.') : errText(r.j.error, r.status));
      return;
    }
    const m = { text: String(r.j.text || ''), at: new Date().toISOString() };
    setMeet(m); try { localStorage.setItem('najm-meet-' + projectId, JSON.stringify(m)); } catch { /* storage full or off */ }
  }
  async function addBasics() {
    setBusy('basics'); setErr(''); setMsg('');
    for (const role of ['insights', 'finance', 'orders'] as AgentRole[]) {
      const r = await post({ action: 'save', name: t(ROLE_INFO[role].ar, ROLE_INFO[role].en), role, instructions: '', cadence: 'weekly', weekday: 0, budget: 1000, enabled: true });
      if (!r.ok) { setErr(errText(r.j.error, r.status)); break; }
    }
    setBusy(''); load();
  }
  async function toggle(a: Agent) { await post({ action: 'toggle', id: a.id, enabled: !a.enabled }); load(); }
  async function remove(a: Agent) {
    if (!window.confirm(t(`حذف الوكيل «${a.name}» وسجله؟`, `Delete the agent "${a.name}" and its history?`))) return;
    await post({ action: 'remove', id: a.id }); load();
  }
  async function decide(tk: Task, approve: boolean) {
    setBusy('t' + tk.id); setErr(''); setMsg('');
    const r = await post({ action: 'decide', task: tk.id, approve });
    setBusy('');
    if (!r.ok) setErr(errText(r.j.error, r.status));
    else if (approve) (r.j.status === 'done' ? setMsg(t('نُفّذت المهمة.', 'Task done.')) : setErr(t('تعذّر التنفيذ: ', 'Could not carry it out: ') + String(r.j.result || '')));
    load();
  }
  const blank = (): Draft => ({ name: t(ROLE_INFO.insights.ar, ROLE_INFO.insights.en), role: 'insights', instructions: '', cadence: 'weekly', weekday: 0, budget: 1000, enabled: true });
  const pending = (d?.tasks || []).filter((x) => x.status === 'pending');
  const reports = d ? latestReports(d.agents, d.runs) : [];
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="card db ag">
      <div className="db-top">
        <h3><Bot size={18} /> {t('الوكلاء', 'Agents')}</h3>
        {!ed && !off && <button className="btn btn-ghost sm" onClick={() => setEd(blank())}><Plus size={14} />{t('وكيل جديد', 'New agent')}</button>}
      </div>
      <p className="muted">{t('وكيل ذكي يعمل على بيانات موقعك وفق جدول: يقرأ الطلبات والحجوزات والتقييمات والرسائل، ويكتب لك ملخصاً واقتراحات. لا يرسل لأي عميل ولا يغيّر بياناتك قبل موافقتك.', 'An AI agent that works on your site data on a schedule: it reads orders, bookings, reviews and messages, and writes you a summary and suggestions. It never contacts a customer or changes your data before you approve.')}{d ? ' ' + t(`كل تشغيل يكلّف ${d.cost} نجمة.`, `Each run costs ${d.cost} stars.`) : ''}</p>
      {off && <p className="muted">{t('الوكلاء لم يُفعَّلوا بعد.', 'Agents are not switched on yet.')}</p>}
      {msg && <div className="ok">{msg}</div>}{err && <div className="err">{err}</div>}

      {d && d.agents.length > 0 && !ed && (
        <section className="ag-meet" aria-labelledby="ag-meet-h">
          <h4 id="ag-meet-h"><Users size={16} /> {t('اجتماع نجم', 'Najm meeting')}</h4>
          <p className="muted">{t('نجم واحد يعمل لك بعدة أدوار. في الاجتماع يقرأ آخر تقرير لكل دور ويجيبك إجابة واحدة مع قرارات مقترحة. لا ينفّذ شيئاً قبل موافقتك.', 'One Najm works for you in several roles. In a meeting it reads each role\'s latest report and gives you one answer with proposed decisions. Nothing is carried out before you approve.')}</p>
          {reports.length === 0
            ? <p className="muted">{t('لا توجد تقارير بعد. شغّل دوراً من القائمة أدناه ثم عد إلى هنا.', 'No reports yet. Run a role from the list below, then come back.')}</p>
            : <>
              <ul className="ag-meet-roles">{reports.map((r) => <li key={r.name + r.at}><details><summary><b>{r.name}</b><small className="muted">{t(ROLE_INFO[r.role].ar, ROLE_INFO[r.role].en)} · {when(r.at)}</small></summary><p dir="auto">{r.summary}</p></details></li>)}</ul>
              <label>{t('موضوع الاجتماع (اختياري)', 'Meeting agenda (optional)')}<textarea className="input" dir="auto" rows={2} maxLength={1000} value={agenda} onChange={(e) => setAgenda(e.target.value)} placeholder={t('مثلاً: أين أركّز هذا الأسبوع؟ وهل المصروفات معقولة مقارنة بالمبيعات؟', 'For example: where should I focus this week? Are expenses reasonable against sales?')} /></label>
              <button className="btn btn-primary sm" disabled={busy === 'meet'} onClick={holdMeeting}>{busy === 'meet' ? t('الاجتماع منعقد…', 'Meeting in progress…') : t(`اعقد الاجتماع (${d.meetCost ?? 35} نجمة)`, `Hold the meeting (${d.meetCost ?? 35} stars)`)}</button>
            </>}
          {meet && <div className="ag-meet-out" role="status"><small className="muted">{t('محضر آخر اجتماع', 'Last meeting notes')} · {when(meet.at)}</small><p dir="auto">{meet.text}</p></div>}
        </section>
      )}

      {ed && (
        <div className="ag-ed">
          <div className="ag-roles">{AGENT_ROLES.map((r) => <button key={r} type="button" className={'kind' + (ed.role === r ? ' on' : '')} onClick={() => setEd({ ...ed, role: r, name: ed.id ? ed.name : t(ROLE_INFO[r].ar, ROLE_INFO[r].en) })}>{t(ROLE_INFO[r].ar, ROLE_INFO[r].en)}</button>)}</div>
          <small className="muted">{t(ROLE_INFO[ed.role].dar, ROLE_INFO[ed.role].den)}</small>
          <label>{t('الاسم', 'Name')}<input className="input" maxLength={60} value={ed.name} onChange={(e) => setEd({ ...ed, name: e.target.value })} /></label>
          <label>{t('تعليمات إضافية (اختياري)', 'Extra instructions (optional)')}<textarea className="input" rows={3} maxLength={2000} value={ed.instructions} onChange={(e) => setEd({ ...ed, instructions: e.target.value })} placeholder={t('مثلاً: ركّز على طلبات التوصيل، واكتب بلهجة ودودة.', 'e.g. Focus on delivery orders and write in a friendly tone.')} /></label>
          <div className="ag-row">
            <label>{t('متى يعمل', 'When it runs')}<select className="input" value={ed.cadence} onChange={(e) => setEd({ ...ed, cadence: e.target.value as Cadence })}><option value="daily">{t('كل ليلة', 'Every night')}</option><option value="weekly">{t('مرة في الأسبوع', 'Once a week')}</option><option value="manual">{t('يدوياً فقط', 'By hand only')}</option></select></label>
            {ed.cadence === 'weekly' && <label>{t('اليوم', 'Day')}<select className="input" value={ed.weekday} onChange={(e) => setEd({ ...ed, weekday: Number(e.target.value) })}>{DAYS.map(([a, b], i) => <option key={i} value={i}>{t(a, b)}</option>)}</select></label>}
            <label>{t('الميزانية الشهرية (نجوم)', 'Monthly budget (stars)')}<input className="input" inputMode="numeric" value={ed.budget} onChange={(e) => setEd({ ...ed, budget: Math.min(20000, Number(e.target.value.replace(/\D/g, '')) || 0) })} /></label>
          </div>
          <small className="muted">{t('يعمل الوكيل المجدول نحو العاشرة مساءً بتوقيت القاهرة، ويتوقف تلقائياً حين تنفد ميزانيته الشهرية أو رصيدك.', 'A scheduled agent runs around 10 PM Cairo time and stops by itself when its monthly budget or your balance runs out.')}</small>
          <div style={{ display: 'flex', gap: 8 }}><button className="btn btn-primary sm" disabled={busy === 'save'} onClick={save}>{t('حفظ', 'Save')}</button><button className="btn btn-ghost sm" onClick={() => setEd(null)}>{t('إلغاء', 'Cancel')}</button></div>
        </div>
      )}

      {pending.length > 0 && (
        <div className="ag-pend">
          <b>{t(`${pending.length} بانتظار موافقتك`, `${pending.length} waiting for you`)}</b>
          {pending.map((tk) => <TaskCard key={tk.id} tk={tk} t={t} agent={d?.agents.find((a) => a.id === tk.agent_id)?.name || ''} busy={busy === 't' + tk.id} decide={decide} />)}
        </div>
      )}

      {d && d.agents.length === 0 && !ed && <div className="ag-empty"><p className="muted">{t('لا توجد أدوار بعد. أضف الأدوار الأساسية الثلاثة (محلل الأداء، المالية، متابع الطلبات) بضغطة، أو أنشئ دوراً بنفسك. الإضافة لا تخصم نجوماً، والخصم عند التشغيل فقط.', 'No roles yet. Add the three basic roles (performance analyst, finance, orders follow-up) in one tap, or create one yourself. Adding costs no stars; only running does.')}</p><button className="btn btn-mint sm" disabled={busy === 'basics'} onClick={addBasics}>{t('أضف الأدوار الأساسية', 'Add the basic roles')}</button></div>}
      <div className="ag-list">
        {d?.agents.map((a) => {
          const runs = d.runs.filter((r) => r.agent_id === a.id), last = runs[0];
          const done = d.tasks.filter((x) => x.agent_id === a.id && x.status !== 'pending');
          return (
            <div key={a.id} className={'ag-item' + (a.enabled ? '' : ' off')}>
              <div className="ag-head">
                <div><b>{a.name}</b><small className="muted">{t(ROLE_INFO[a.role].ar, ROLE_INFO[a.role].en)} · {a.cadence === 'daily' ? t('كل ليلة', 'Nightly') : a.cadence === 'weekly' ? t(`كل ${DAYS[a.weekday][0]}`, `Every ${DAYS[a.weekday][1]}`) : t('يدوي', 'By hand')}{a.enabled ? '' : ' · ' + t('متوقف', 'Paused')}</small></div>
                <div className="ag-bud"><span>{a.spent.toLocaleString('en-US')} / {a.budget_month.toLocaleString('en-US')}</span><i><em style={{ width: (a.budget_month ? Math.min(100, (a.spent / a.budget_month) * 100) : 100) + '%' }} /></i></div>
                <div className="ag-act">
                  <button className="btn btn-ghost sm" disabled={!!busy || !a.enabled} onClick={() => run(a)}><Play size={14} />{busy === 'run' + a.id ? t('يعمل…', 'Running…') : t('شغّل الآن', 'Run now')}</button>
                  <button className="btn btn-ghost sm" onClick={() => toggle(a)}>{a.enabled ? <><Pause size={14} />{t('إيقاف', 'Pause')}</> : <><Play size={14} />{t('استئناف', 'Resume')}</>}</button>
                  <button className="btn btn-ghost sm" onClick={() => setEd({ id: a.id, name: a.name, role: a.role, instructions: a.instructions, cadence: a.cadence, weekday: a.weekday, budget: a.budget_month, enabled: a.enabled })}>{t('تعديل', 'Edit')}</button>
                  <button className="btn btn-ghost sm" aria-label={t('حذف', 'Delete')} onClick={() => remove(a)}><Trash2 size={14} /></button>
                </div>
              </div>
              {last && <p className="ag-last" dir="auto">{last.summary}</p>}
              {(runs.length > 0 || done.length > 0) && <button className="ab-link" onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? t('إخفاء السجل', 'Hide activity') : t('سجل النشاط', 'Activity log')}</button>}
              {open === a.id && (
                <ul className="ag-log">
                  {runs.map((r) => <li key={'r' + r.id}><span className={'ag-st ' + r.status}>{r.status === 'ok' ? t('تم', 'Done') : r.status === 'skipped' ? t('لم يعمل', 'Skipped') : t('خطأ', 'Error')}</span> <small className="muted">{new Date(r.at).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short' })} · {r.trigger === 'manual' ? t('يدوي', 'by hand') : t('مجدول', 'scheduled')} · {r.stars} {t('نجمة', 'stars')}</small><p dir="auto">{r.summary}</p></li>)}
                  {done.map((x) => <li key={'t' + x.id}><span className="ag-st">{t(...(TS[x.status] || [x.status, x.status]))}</span> <b>{x.title}</b>{x.result ? <small className="muted"> · {x.result}</small> : null}</li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaskCard({ tk, t, agent, busy, decide }: { tk: Task; t: (a: string, b: string) => string; agent: string; busy: boolean; decide: (tk: Task, ok: boolean) => void }) {
  const p = tk.payload as { body?: string; to?: string; subject?: string; collection?: string; data?: Record<string, string> };
  return (
    <div className="ag-task">
      <div className="ag-th"><b>{tk.title}</b><small className="muted">{agent} · {t(...KIND[tk.kind])}</small></div>
      {tk.kind === 'email' && <p className="muted" dir="ltr" style={{ textAlign: 'start' }}>{t('إلى', 'To')}: {p.to} · {p.subject}</p>}
      {tk.kind === 'record' && <p className="muted">{t('الجدول', 'Table')}: {p.collection}</p>}
      <pre dir="auto">{tk.kind === 'record' ? Object.entries(p.data || {}).map(([k, v]) => `${k}: ${v}`).join('\n') : p.body}</pre>
      <div className="ag-tb">
        <button className="btn btn-primary sm" disabled={busy} onClick={() => decide(tk, true)}><Check size={14} />{tk.kind === 'email' ? t('وافق وأرسل', 'Approve and send') : tk.kind === 'record' ? t('وافق وأضف', 'Approve and add') : t('اطّلعت، أغلقه', 'Seen, close it')}</button>
        <button className="btn btn-ghost sm" disabled={busy} onClick={() => decide(tk, false)}><X size={14} />{t('ارفض', 'Reject')}</button>
      </div>
    </div>
  );
}
