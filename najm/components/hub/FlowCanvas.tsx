'use client';
import { useState, type DragEvent, type ReactNode } from 'react';
import { Bell, Receipt, BarChart3, Mail, MessageCircle, Send, Hash, Globe, Table2, GitBranch, Filter, Zap, Plus, X, ChevronUp, ChevronDown, GripVertical, Clock, Repeat, Sparkles, UserCheck, Smartphone, Users, KeyRound } from 'lucide-react';

// The visual automation editor: the trigger, the filter and the steps as nodes on a canvas. Drag a step from the
// palette onto any slot (or click it to add it at the end), drag nodes to reorder them, drop steps into the yes / no
// paths of a fork, and edit the selected node on the side. Works without a mouse: every node can be moved with buttons.

export type TT = 'order' | 'booking' | 'review' | 'contact' | 'payment' | 'record' | 'schedule' | 'webhook' | 'signup';
export type Cond = { field: string; op: string; value?: string };
export type LeafType = 'notify' | 'email' | 'whatsapp' | 'telegram' | 'slack' | 'sms' | 'hubspot' | 'odoo' | 'webhook' | 'record' | 'invoice' | 'report' | 'wait' | 'repeat' | 'ai' | 'approve' | 'api';
export type Leaf = { type: LeafType; title?: string; body?: string; to?: 'owner' | 'customer'; subject?: string; url?: string; collection?: string; fields?: Record<string, string>; minutes?: number; field?: string; max?: number; step?: Leaf; prompt?: string; save?: string; secret?: string; method?: string; path?: string; period?: 'day' | 'week'; via?: 'notify' | 'email' };
export type Branch = { type: 'branch'; conditions: Cond[]; then: Leaf[]; else: Leaf[] };
export type Act = Leaf | Branch;
export type Flow = { id?: number; name: string; enabled?: boolean; trigger: { type: TT; collection?: string; ops?: ('add' | 'update')[]; weekday?: number | null }; conditions: Cond[]; actions: Act[]; hook_token?: string };
type T = (a: string, b: string) => string;

export const TRIG: [TT, string, string][] = [['order', 'طلب جديد', 'New order'], ['booking', 'حجز جديد', 'New booking'], ['payment', 'دفعة مؤكدة', 'Confirmed payment'], ['contact', 'رسالة تواصل', 'Contact message'], ['review', 'تقييم جديد', 'New review'], ['signup', 'عميل جديد سجّل في موقعك', 'New customer account'], ['record', 'سجل في جدول', 'Row in a table'], ['schedule', 'كل ليلة / أسبوع', 'Nightly / weekly'], ['webhook', 'استدعاء من نظام آخر', 'Call from another system']];
export const OPS: [string, string, string][] = [['eq', 'يساوي', 'equals'], ['neq', 'لا يساوي', 'is not'], ['gt', 'أكبر من', 'greater than'], ['lt', 'أصغر من', 'less than'], ['contains', 'يحتوي', 'contains'], ['exists', 'موجود', 'is filled'], ['empty', 'فارغ', 'is empty']];
export const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ACTS: [LeafType | 'branch', string, string, typeof Bell][] = [
  ['notify', 'تنبيه داخل نجم', 'Najm notification', Bell], ['email', 'بريد', 'Email', Mail], ['whatsapp', 'واتساب لك', 'WhatsApp to you', MessageCircle],
  ['telegram', 'رسالة Telegram', 'Telegram message', Send], ['slack', 'رسالة Slack', 'Slack message', Hash], ['sms', 'رسالة نصية SMS', 'Text message (SMS)', Smartphone], ['hubspot', 'عميل في HubSpot', 'Contact in HubSpot', Users], ['odoo', 'عميل محتمل في Odoo', 'Lead in Odoo', Users], ['webhook', 'إرسال لنظام آخر', 'Send to another system', Globe],
  ['record', 'إضافة سجل لجدول', 'Add a table row', Table2], ['invoice', 'إرسال الفاتورة', 'Send the invoice', Receipt], ['report', 'ملخص اليوم أو الأسبوع', 'Day or week summary', BarChart3], ['wait', 'انتظر ثم أكمل', 'Wait, then continue', Clock], ['repeat', 'كرّر لكل عنصر', 'Repeat for each item', Repeat],
  ['ai', 'اكتب بالذكاء الاصطناعي', 'Write with AI', Sparkles], ['approve', 'انتظر موافقتك', 'Wait for your approval', UserCheck], ['api', 'خدمة بمفتاحك المحفوظ', 'A service with your saved key', KeyRound],
  ['branch', 'تفرّع: إذا / وإلا', 'Fork: if / else', GitBranch],
];
const MAX_TOP = 8, MAX_LEAVES = 12, MAX_BRANCHES = 3, MAX_WAITS = 2, MAX_AI = 2, MAX_APPROVALS = 2, MAX_API = 3;
const TOP_ONLY = ['branch', 'wait', 'approve'];
const ONCE: LeafType[] = ['notify', 'email', 'whatsapp', 'telegram', 'slack', 'sms', 'hubspot', 'odoo', 'webhook', 'record'];

// A place in the steps: the top list, or the yes / no path of the fork at top index b.
type Loc = { b?: number; arm?: 'then' | 'else' };
type Sel = 'trigger' | 'filter' | { loc: Loc; i: number };
const same = (a: Loc, b: Loc) => a.b === b.b && a.arm === b.arm;
const listOf = (acts: Act[], loc: Loc): Act[] => (loc.b == null ? acts : ((acts[loc.b] as Branch)?.[loc.arm!] || []));
function withList(acts: Act[], loc: Loc, fn: (l: Act[]) => Act[]): Act[] {
  if (loc.b == null) return fn(acts);
  return acts.map((a, k) => (k === loc.b && a.type === 'branch' ? { ...a, [loc.arm!]: fn(a[loc.arm!]) as Leaf[] } : a));
}
const count = (acts: Act[]) => acts.reduce((n, a) => n + (a.type === 'branch' ? a.then.length + a.else.length : a.type === 'wait' || a.type === 'approve' ? 0 : 1), 0);
const countOf = (acts: Act[], ty: LeafType) => acts.reduce((n, a) => n + (a.type === 'branch' ? [...a.then, ...a.else].filter((x) => x.type === ty).length : a.type === ty ? 1 : 0), 0);
const countAi = (acts: Act[]) => acts.reduce((n, a) => n + (a.type === 'branch' ? [...a.then, ...a.else].filter((x) => x.type === 'ai').length : a.type === 'ai' ? 1 : 0), 0);
const fresh = (type: LeafType | 'branch'): Act => (type === 'branch' ? { type: 'branch', conditions: [{ field: 'total', op: 'gt', value: '500' }], then: [], else: [] }
  : type === 'wait' ? { type, minutes: 60 } : type === 'ai' ? { type, prompt: '', save: 'ai' } : type === 'api' ? { type, secret: '', method: 'GET', path: '', body: '', save: 'api' } : type === 'approve' ? { type, title: '' } : type === 'repeat' ? { type, field: 'items', max: 10, step: { type: 'notify', title: '{{item.name}}', body: '' } }
  : type === 'invoice' ? { type, to: 'customer', body: '' } : type === 'report' ? { type, period: 'day', via: 'notify' }
  : type === 'hubspot' || type === 'odoo' ? { type } : type === 'sms' ? { type, to: 'owner', body: '' } : type === 'notify' ? { type, title: '', body: '' } : type === 'email' ? { type, to: 'owner', subject: '', body: '' } : type === 'webhook' ? { type, url: '' } : type === 'record' ? { type, collection: '', fields: {} } : { type, body: '' });

export function FlowCanvas({ ed, setEd, colls, t }: { ed: Flow; setEd: (f: Flow) => void; colls: { name: string }[]; t: T }) {
  const [sel, setSel] = useState<Sel>('trigger');
  const [drag, setDrag] = useState<string | null>(null); // "new:<type>" or "move:<b>:<arm>:<i>"
  const [over, setOver] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const acts = ed.actions;
  const branches = acts.filter((a) => a.type === 'branch').length;

  function canPut(type: string, loc: Loc, moving = false) {
    if (type === 'branch' && loc.b != null) return t('لا يمكن وضع تفرّع داخل تفرّع.', 'A fork cannot go inside a fork.');
    if (type === 'invoice' && ed.trigger.type !== 'order' && ed.trigger.type !== 'payment') return t('الفاتورة تُرسل مع «طلب جديد» أو «دفعة مؤكدة» فقط.', 'The invoice goes with a new order or a confirmed payment only.');
    if (type === 'wait' && loc.b != null) return t('الانتظار يكون في المسار الرئيسي فقط.', 'A wait goes in the main path only.');
    if (type === 'wait' && !moving && acts.filter((a) => a.type === 'wait').length >= MAX_WAITS) return t('الحد خطوتا انتظار.', 'At most 2 waits.');
    if (type === 'approve' && loc.b != null) return t('انتظار الموافقة يكون في المسار الرئيسي فقط.', 'An approval goes in the main path only.');
    if (type === 'approve' && !moving && acts.filter((a) => a.type === 'approve').length >= MAX_APPROVALS) return t('الحد خطوتا موافقة.', 'At most 2 approvals.');
    if (type === 'ai' && !moving && countAi(acts) >= MAX_AI) return t('الحد خطوتا ذكاء اصطناعي.', 'At most 2 AI steps.');
    if (type === 'api' && !moving && countOf(acts, 'api') >= MAX_API) return t('الحد 3 خطوات خدمات بمفاتيح.', 'At most 3 service steps.');
    if (type === 'branch' && !moving && branches >= MAX_BRANCHES) return t('الحد 3 تفرّعات.', 'At most 3 forks.');
    if (!moving && type !== 'branch' && type !== 'wait' && type !== 'approve' && count(acts) >= MAX_LEAVES) return t('الحد 12 خطوة إرسال.', 'At most 12 sending steps.');
    if (listOf(acts, loc).length >= MAX_TOP && !moving) return t('الحد 8 خطوات في كل مسار.', 'At most 8 steps in a path.');
    if (moving && loc.b == null && acts.length >= MAX_TOP) return t('الحد 8 خطوات في كل مسار.', 'At most 8 steps in a path.');
    return '';
  }
  function insert(type: LeafType | 'branch', loc: Loc, at: number) {
    const why = canPut(type, loc); if (why) { setNote(why); return; }
    setNote('');
    setEd({ ...ed, actions: withList(acts, loc, (l) => [...l.slice(0, at), fresh(type), ...l.slice(at)]) });
    setSel({ loc, i: at });
  }
  function move(from: Loc, fi: number, to: Loc, ti: number) {
    const item = listOf(acts, from)[fi]; if (!item) return;
    if (!same(from, to)) { const why = canPut(item.type, to, true); if (why) { setNote(why); return; } }
    // moving a fork shifts the index of the forks after it, so forks only move within the top list
    if (item.type === 'branch' && to.b != null) return;
    let next = withList(acts, from, (l) => l.filter((_, k) => k !== fi));
    let at = ti;
    if (same(from, to) && fi < ti) at--;
    // removing a top-level step before a fork shifts that fork's index
    const tl: Loc = { ...to }; if (from.b == null && to.b != null && fi < to.b) tl.b = to.b - 1;
    next = withList(next, tl, (l) => [...l.slice(0, at), item, ...l.slice(at)]);
    setNote(''); setEd({ ...ed, actions: next }); setSel({ loc: tl, i: at });
  }
  function remove(loc: Loc, i: number) {
    setEd({ ...ed, actions: withList(acts, loc, (l) => l.filter((_, k) => k !== i)) });
    setSel('trigger');
  }
  const put = (loc: Loc, i: number, patch: Partial<Leaf> | Partial<Branch>) => setEd({ ...ed, actions: withList(acts, loc, (l) => l.map((a, k) => (k === i ? ({ ...a, ...patch } as Act) : a))) });

  function onDrop(e: DragEvent, loc: Loc, at: number) {
    e.preventDefault(); setOver(null);
    const d = drag || e.dataTransfer.getData('text/plain'); setDrag(null);
    if (!d) return;
    if (d.startsWith('new:')) insert(d.slice(4) as LeafType | 'branch', loc, at);
    else if (d.startsWith('move:')) { const [, b, arm, i] = d.split(':'); move({ b: b === '' ? undefined : Number(b), arm: (arm || undefined) as Loc['arm'] }, Number(i), loc, at); }
  }
  const slotKey = (loc: Loc, at: number) => `${loc.b ?? ''}:${loc.arm ?? ''}:${at}`;
  const slot = (loc: Loc, at: number, end = false) => (
    <div key={'s' + slotKey(loc, at)} className={'fc-slot' + (over === slotKey(loc, at) ? ' over' : '') + (end ? ' end' : '') + (drag ? ' live' : '')}
      onDragOver={(e) => { e.preventDefault(); setOver(slotKey(loc, at)); }} onDragLeave={() => setOver(null)} onDrop={(e) => onDrop(e, loc, at)}
      aria-hidden={!end}>
      {end && <span>{drag ? t('أفلت هنا', 'Drop here') : t('اسحب خطوة إلى هنا', 'Drag a step here')}</span>}
    </div>
  );
  const isSel = (loc: Loc, i: number) => typeof sel === 'object' && same(sel.loc, loc) && sel.i === i;
  const label = (type: string) => { const x = ACTS.find((z) => z[0] === type); return x ? t(x[1], x[2]) : type; };
  const icon = (type: string) => { const x = ACTS.find((z) => z[0] === type); const I = x ? x[3] : Zap; return <I size={15} />; };
  const dur = (m: number) => (m % 1440 === 0 ? t(`${m / 1440} يوم`, `${m / 1440} day(s)`) : m % 60 === 0 ? t(`${m / 60} ساعة`, `${m / 60} hour(s)`) : t(`${m} دقيقة`, `${m} min`));
  const summary0 = (a: Leaf): string => (a.type === 'wait' ? dur(a.minutes || 60) : a.type === 'ai' ? `{{${a.save || 'ai'}}} · ${(a.prompt || '').slice(0, 40)}` : a.type === 'approve' ? a.title || t('موافقة', 'Approval') : a.type === 'api' ? `${a.secret || '…'} · ${a.method || 'GET'} ${a.path || '/'} → {{${a.save || 'api'}}}` : a.type === 'repeat' ? `${a.field || 'items'} · ${a.step ? label(a.step.type) : ''}` : summary(a));
  const summary = (a: Leaf) => a.type === 'invoice' ? (a.to === 'owner' ? t('إليك', 'to you') : t('إلى العميل', 'to the customer')) : a.type === 'report' ? `${a.period === 'week' ? t('الأسبوع', 'week') : t('اليوم', 'day')} · ${a.via === 'email' ? t('بريد', 'email') : t('تنبيه', 'notice')}` : a.type === 'email' ? `${a.to === 'customer' ? t('إلى العميل', 'to the customer') : t('إليك', 'to you')} · ${a.subject || ''}` : a.type === 'notify' ? a.title || '' : a.type === 'webhook' ? (a.url || '').replace(/^https:\/\//, '') : a.type === 'record' ? a.collection || '' : (a.body || '').slice(0, 50);
  const condText = (cs: Cond[]) => cs.length ? cs.map((c) => `${c.field} ${t(...((OPS.find((o) => o[0] === c.op) || [c.op, c.op, c.op]).slice(1) as [string, string]))}${c.op === 'exists' || c.op === 'empty' ? '' : ' ' + (c.value || '')}`).join(t(' و ', ' and ')) : t('بلا شروط', 'No conditions');

  function node(a: Act, loc: Loc, i: number): ReactNode {
    const dragProps = { draggable: true, onDragStart: (e: DragEvent) => { const d = `move:${loc.b ?? ''}:${loc.arm ?? ''}:${i}`; setDrag(d); e.dataTransfer.setData('text/plain', d); e.dataTransfer.effectAllowed = 'move'; }, onDragEnd: () => { setDrag(null); setOver(null); } };
    if (a.type === 'branch') return (
      <div className={'fc-node fc-br' + (isSel(loc, i) ? ' on' : '')}>
        <button className="fc-hd" onClick={() => setSel({ loc, i })} {...dragProps}><GripVertical size={13} className="fc-grip" />{icon('branch')}<b>{t('إذا', 'If')}</b><span dir="auto">{condText(a.conditions)}</span></button>
        <div className="fc-arms">
          {(['then', 'else'] as const).map((arm) => { const l: Loc = { b: i, arm }; return (
            <div key={arm} className={'fc-arm ' + arm}>
              <em>{arm === 'then' ? t('نعم', 'Yes') : t('وإلا', 'Otherwise')}</em>
              {a[arm].map((x, k) => <div key={k}>{slot(l, k)}{node(x, l, k)}</div>)}
              {slot(l, a[arm].length, true)}
            </div>); })}
        </div>
      </div>
    );
    return (
      <button className={'fc-node' + (isSel(loc, i) ? ' on' : '')} onClick={() => setSel({ loc, i })} {...dragProps}>
        <GripVertical size={13} className="fc-grip" />{icon(a.type)}<b>{label(a.type)}</b><span dir="auto">{summary0(a)}</span>
      </button>
    );
  }

  const trig = TRIG.find((x) => x[0] === ed.trigger.type);
  const cur = typeof sel === 'object' ? listOf(acts, sel.loc)[sel.i] : null;

  return (
    <div className="fc">
      <aside className="fc-pal" aria-label={t('الخطوات المتاحة', 'Available steps')}>
        <b>{t('الخطوات', 'Steps')}</b>
        {ACTS.map(([k, ar, en, I]) => (
          <button key={k} draggable onDragStart={(e) => { setDrag('new:' + k); e.dataTransfer.setData('text/plain', 'new:' + k); e.dataTransfer.effectAllowed = 'copy'; }} onDragEnd={() => { setDrag(null); setOver(null); }}
            onClick={() => { const top = TOP_ONLY.includes(k); const loc: Loc = typeof sel === 'object' && sel.loc.b != null && !top ? sel.loc : typeof sel === 'object' && acts[sel.i]?.type === 'branch' && sel.loc.b == null && !top ? { b: sel.i, arm: 'then' } : {}; insert(k, loc, listOf(acts, loc).length); }}
            title={t('اسحبه إلى اللوحة أو اضغط لإضافته', 'Drag it onto the canvas or click to add')}><I size={15} />{t(ar, en)}</button>
        ))}
        <small className="muted">{t('اسحب أي خطوة إلى مكانها، أو اضغطها لتُضاف في النهاية.', 'Drag a step into place, or click it to add it at the end.')}</small>
      </aside>

      <div className="fc-board">
        <button className={'fc-node fc-trig' + (sel === 'trigger' ? ' on' : '')} onClick={() => setSel('trigger')}><Zap size={15} /><b>{t('متى', 'When')}</b><span>{trig ? t(trig[1], trig[2]) : ed.trigger.type}{ed.trigger.type === 'record' && ed.trigger.collection ? ': ' + ed.trigger.collection : ed.trigger.type === 'schedule' && ed.trigger.weekday != null ? ' · ' + DAYS[ed.trigger.weekday] : ''}</span></button>
        <div className="fc-line" />
        <button className={'fc-node fc-filter' + (sel === 'filter' ? ' on' : '') + (ed.conditions.length ? '' : ' ghost')} onClick={() => setSel('filter')}><Filter size={15} /><b>{t('إذا', 'Only if')}</b><span dir="auto">{ed.conditions.length ? condText(ed.conditions) : t('اضغط لإضافة شرط (اختياري)', 'Click to add a condition (optional)')}</span></button>
        {acts.map((a, i) => <div key={i} className="fc-step">{slot({}, i)}{node(a, {}, i)}</div>)}
        {slot({}, acts.length, true)}
        {note && <div className="err">{note}</div>}
      </div>

      <aside className="fc-insp" aria-live="polite">
        {sel === 'trigger' && <>
          <b>{t('متى تعمل', 'When it runs')}</b>
          <select value={ed.trigger.type} onChange={(e) => setEd({ ...ed, trigger: { type: e.target.value as TT }, actions: dropInvoice(acts.map((a) => fixMail(a, e.target.value as TT)), e.target.value as TT) })}>{TRIG.map(([k, a, b]) => <option key={k} value={k}>{t(a, b)}</option>)}</select>
          {ed.trigger.type === 'record' && <>
            <select value={ed.trigger.collection || ''} onChange={(e) => setEd({ ...ed, trigger: { ...ed.trigger, collection: e.target.value, ops: ed.trigger.ops || ['add'] } })}><option value="">{t('اختر الجدول', 'Pick a table')}</option>{colls.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}</select>
            <select value={(ed.trigger.ops || ['add']).join(',')} onChange={(e) => setEd({ ...ed, trigger: { ...ed.trigger, ops: e.target.value.split(',') as ('add' | 'update')[] } })}><option value="add">{t('سجل جديد', 'New row')}</option><option value="update">{t('تعديل سجل', 'Changed row')}</option><option value="add,update">{t('جديد أو معدّل', 'New or changed')}</option></select>
          </>}
          {ed.trigger.type === 'schedule' && <select value={ed.trigger.weekday == null ? '' : String(ed.trigger.weekday)} onChange={(e) => setEd({ ...ed, trigger: { ...ed.trigger, weekday: e.target.value === '' ? null : Number(e.target.value) } })}><option value="">{t('كل ليلة (10 مساءً)', 'Every night (10 PM)')}</option>{DAYS.map((d, i) => <option key={i} value={i}>{t('كل ' + d, 'Every ' + d)}</option>)}</select>}
          {ed.trigger.type === 'webhook' && <small className="muted">{t('بعد الحفظ يظهر رابط خاص ترسل إليه أي نظام بيانات JSON.', 'After saving you get a private address any system can POST JSON to.')}</small>}
        </>}
        {sel === 'filter' && <>
          <b>{t('تعمل فقط إذا', 'Runs only if')}</b>
          <Conds list={ed.conditions} set={(c) => setEd({ ...ed, conditions: c })} t={t} />
        </>}
        {cur && typeof sel === 'object' && <>
          <div className="fc-insp-hd"><b>{label(cur.type)}</b>
            <span>
              <button className="btn btn-ghost sm" aria-label={t('لأعلى', 'Move up')} disabled={sel.i === 0} onClick={() => move(sel.loc, sel.i, sel.loc, sel.i - 1)}><ChevronUp size={13} /></button>
              <button className="btn btn-ghost sm" aria-label={t('لأسفل', 'Move down')} disabled={sel.i >= listOf(acts, sel.loc).length - 1} onClick={() => move(sel.loc, sel.i, sel.loc, sel.i + 2)}><ChevronDown size={13} /></button>
              <button className="btn btn-ghost sm db-del" aria-label={t('حذف الخطوة', 'Remove step')} onClick={() => remove(sel.loc, sel.i)}><X size={13} /></button>
            </span></div>
          {cur.type === 'branch'
            ? <><small className="muted">{t('إذا تحققت هذه الشروط يُنفَّذ مسار «نعم»، وإلا مسار «وإلا».', 'If these hold, the Yes path runs; otherwise the Otherwise path.')}</small>
              <Conds list={cur.conditions} set={(c) => put(sel.loc, sel.i, { conditions: c })} t={t} min={1} /></>
            : <LeafEd a={cur} set={(p) => put(sel.loc, sel.i, p)} trig={ed.trigger.type} colls={colls} t={t} />}
        </>}
        <p className="muted sm">{t('في النصوص تقدر تكتب {{name}} و{{phone}} و{{email}} و{{items}} و{{total}} و{{date}} و{{site}} أو أي حقل من الحدث.', 'In texts use {{name}}, {{phone}}, {{email}}, {{items}}, {{total}}, {{date}}, {{site}} or any event field.')}</p>
      </aside>
    </div>
  );
}

function fixMail(a: Act, tt: TT): Act {
  const noCustomer = tt === 'schedule' || tt === 'webhook';
  const f = (l: Leaf): Leaf => (l.type === 'email' && noCustomer ? { ...l, to: 'owner' } : l.type === 'repeat' && l.step ? { ...l, step: f(l.step) } : l);
  return a.type === 'branch' ? { ...a, then: a.then.map(f), else: a.else.map(f) } : f(a);
}
/** An invoice step only makes sense when the event is an order or a payment; the server drops it otherwise. */
const keepsInvoice = (tt: TT) => tt === 'order' || tt === 'payment';
function dropInvoice(acts: Act[], tt: TT): Act[] {
  if (keepsInvoice(tt)) return acts;
  return acts.filter((a) => a.type !== 'invoice').map((a) => (a.type === 'branch' ? { ...a, then: a.then.filter((l) => l.type !== 'invoice'), else: a.else.filter((l) => l.type !== 'invoice') } : a));
}

function Conds({ list, set, t, min = 0 }: { list: Cond[]; set: (c: Cond[]) => void; t: T; min?: number }) {
  const upd = (i: number, p: Partial<Cond>) => set(list.map((c, k) => (k === i ? { ...c, ...p } : c)));
  return (
    <div className="fc-conds">
      {list.map((c, i) => (
        <div key={i} className="fl-row">
          <input className="input" dir="ltr" value={c.field} placeholder={t('الحقل مثل total', 'Field, e.g. total')} onChange={(e) => upd(i, { field: e.target.value })} aria-label={t('الحقل', 'Field')} />
          <select value={c.op} onChange={(e) => upd(i, { op: e.target.value })}>{OPS.map(([k, a, b]) => <option key={k} value={k}>{t(a, b)}</option>)}</select>
          {c.op !== 'exists' && c.op !== 'empty' && <input className="input" dir="auto" value={c.value || ''} onChange={(e) => upd(i, { value: e.target.value })} aria-label={t('القيمة', 'Value')} />}
          <button className="btn btn-ghost sm" onClick={() => set(list.filter((_, k) => k !== i))} disabled={list.length <= min} aria-label={t('حذف الشرط', 'Remove condition')}><X size={13} /></button>
        </div>
      ))}
      {list.length < 6 && <button className="btn btn-ghost sm" onClick={() => set([...list, { field: '', op: 'eq', value: '' }])}><Plus size={13} />{t('شرط', 'Condition')}</button>}
      {list.length > 1 && <small className="muted">{t('يجب أن تتحقق كل الشروط.', 'All conditions must hold.')}</small>}
    </div>
  );
}

function LeafEd({ a, set, trig, colls, t }: { a: Leaf; set: (p: Partial<Leaf>) => void; trig: TT; colls: { name: string }[]; t: T }) {
  return (
    <div className="fc-leaf">
      {ONCE.includes(a.type) && <select value={a.type} onChange={(e) => set({ type: e.target.value as LeafType })} aria-label={t('نوع الخطوة', 'Step type')}>{ACTS.filter((x) => ONCE.includes(x[0] as LeafType)).map(([k, x, y]) => <option key={k} value={k}>{t(x, y)}</option>)}</select>}
      {a.type === 'wait' && <WaitEd minutes={a.minutes || 60} set={(m) => set({ minutes: m })} t={t} />}
      {a.type === 'ai' && <>
        <small className="muted">{t('اكتب ما تريد من الذكاء الاصطناعي، مثل: «اكتب رسالة شكر قصيرة لـ {{name}} على طلبه {{items}}». النتيجة تُستخدم في الخطوات التالية بكتابة {{ai}}. تكلفة كل تشغيل 20 نجمة من رصيدك.', 'Tell AI what to write, e.g. "Write a short thank-you to {{name}} for ordering {{items}}". Later steps use the result as {{ai}}. Each run costs 20 stars from your balance.')}</small>
        <textarea className="input" rows={4} dir="auto" value={a.prompt || ''} onChange={(e) => set({ prompt: e.target.value })} aria-label={t('التعليمات', 'Instruction')} />
        <label className="muted sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{t('اسم النتيجة', 'Result name')}<input className="input" dir="ltr" style={{ width: 120 }} value={a.save || 'ai'} onChange={(e) => set({ save: e.target.value.toLowerCase().replace(/[^a-z_]/g, '').slice(0, 20) || 'ai' })} /></label>
      </>}
      {a.type === 'api' && <>
        <small className="muted">{t('تستدعي خدمة خارجية بأحد مفاتيحك المحفوظة في «الربط ← مفاتيح الخدمات»، ويضيف نجم المفتاح على الخادم. الرد يُستخدم في الخطوات التالية بكتابة {{api}} أو {{api.حقل}}. القيم من الحدث تدخل المسار مُرمَّزة.', 'Calls an outside service with one of your saved keys (Integrations, Service keys); Najm adds the key on its server. Later steps use the reply as {{api}} or {{api.field}}. Event values go into the path encoded.')}</small>
        <div className="fl-row">
          <input className="input" dir="ltr" value={a.secret || ''} placeholder="WEATHER_KEY" onChange={(e) => set({ secret: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 40) })} aria-label={t('اسم المفتاح', 'Key name')} />
          <select value={a.method || 'GET'} onChange={(e) => set({ method: e.target.value })} aria-label={t('الطريقة', 'Method')}>{['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m} value={m}>{m}</option>)}</select>
        </div>
        <input className="input" dir="ltr" value={a.path || ''} placeholder="/orders/{{order_id}}" onChange={(e) => set({ path: e.target.value.slice(0, 300) })} aria-label={t('المسار', 'Path')} />
        {a.method && a.method !== 'GET' && a.method !== 'DELETE' && <textarea className="input" rows={3} dir="ltr" value={a.body || ''} placeholder={'{"name": "{{name}}", "phone": "{{phone}}"}'} onChange={(e) => set({ body: e.target.value.slice(0, 3000) })} aria-label={t('محتوى الطلب', 'Request body')} />}
        <label className="muted sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{t('اسم النتيجة', 'Result name')}<input className="input" dir="ltr" style={{ width: 120 }} value={a.save || 'api'} onChange={(e) => set({ save: e.target.value.toLowerCase().replace(/[^a-z_]/g, '').slice(0, 20) || 'api' })} /></label>
      </>}
      {a.type === 'approve' && <>
        <small className="muted">{t('تتوقف الأتمتة هنا ويصلك تنبيه. تكمل الخطوات التالية فقط حين توافق من تبويب الأتمتة، وتتوقف إن رفضت أو مرّت 7 أيام دون رد.', 'The automation stops here and you get a notice. The next steps run only once you approve in the Automation tab; it ends if you reject or 7 days pass.')}</small>
        <input className="input" dir="auto" value={a.title || ''} placeholder={t('مثل: هل أرسل عرض الخصم إلى {{name}}؟', 'e.g. Send the discount offer to {{name}}?')} onChange={(e) => set({ title: e.target.value })} aria-label={t('السؤال', 'Question')} />
      </>}
      {a.type === 'repeat' && <>
        <small className="muted">{t('تُنفَّذ الخطوة مرة لكل عنصر في القائمة، مثل منتجات الطلب. داخلها تكتب {{item.name}} و{{item.qty}} و{{index}}.', 'The step runs once for each item in the list, such as the order\'s products. Inside it use {{item.name}}, {{item.qty}} and {{index}}.')}</small>
        <div className="fl-row">
          <input className="input" dir="ltr" value={a.field || ''} placeholder="items" onChange={(e) => set({ field: e.target.value.replace(/[^A-Za-z0-9_.]/g, '') })} aria-label={t('حقل القائمة', 'List field')} />
          <label className="muted sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>{t('حتى', 'Up to')}<input className="input" type="number" min={1} max={20} style={{ width: 70 }} value={a.max || 10} onChange={(e) => set({ max: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} />{t('مرة', 'times')}</label>
        </div>
        <LeafEd a={a.step || { type: 'notify', title: '', body: '' }} set={(p) => set({ step: { ...(a.step || { type: 'notify' }), ...p } as Leaf })} trig={trig} colls={colls} t={t} />
      </>}
      {a.type === 'email' && <select value={a.to || 'owner'} onChange={(e) => set({ to: e.target.value as 'owner' | 'customer' })}><option value="owner">{t('إلى بريدك', 'To you')}</option>{trig !== 'schedule' && trig !== 'webhook' && <option value="customer">{t('إلى بريد العميل', 'To the customer')}</option>}</select>}
      {a.type === 'notify' && <><input className="input" value={a.title || ''} placeholder={t('العنوان', 'Title')} onChange={(e) => set({ title: e.target.value })} /><textarea className="input" rows={3} value={a.body || ''} onChange={(e) => set({ body: e.target.value })} /></>}
      {a.type === 'email' && <><input className="input" value={a.subject || ''} placeholder={t('الموضوع', 'Subject')} onChange={(e) => set({ subject: e.target.value })} /><textarea className="input" rows={5} value={a.body || ''} onChange={(e) => set({ body: e.target.value })} /></>}
      {a.type === 'whatsapp' && <textarea className="input" rows={4} value={a.body || ''} onChange={(e) => set({ body: e.target.value })} />}
      {(a.type === 'telegram' || a.type === 'slack') && <><textarea className="input" rows={4} value={a.body || ''} onChange={(e) => set({ body: e.target.value })} /><small className="muted">{t('يُرسل إلى الحساب الذي تربطه في تبويب «الربط».', 'Sent to the account you connect in the Integrations tab.')}</small></>}
      {a.type === 'sms' && <><select value={a.to || 'owner'} onChange={(e) => set({ to: e.target.value as 'owner' | 'customer' })}><option value="owner">{t('إلى رقمك', 'To you')}</option>{trig !== 'schedule' && trig !== 'webhook' && <option value="customer">{t('إلى رقم العميل', 'To the customer')}</option>}</select><textarea className="input" rows={3} maxLength={600} value={a.body || ''} onChange={(e) => set({ body: e.target.value })} /><small className="muted">{t('يُرسل من حسابك في Twilio الذي تربطه في تبويب «الربط». الرقم يجب أن يكون بالصيغة الدولية.', 'Sent from your Twilio account connected in Integrations. The number must be in international format.')}</small></>}
      {a.type === 'odoo' && <small className="muted">{t('يضيف العميل عميلاً محتملاً في Odoo CRM، أو جهة اتصال إن لم يكن تطبيق CRM مثبّتاً. اربط Odoo من تبويب «الربط».', 'Adds the customer as a lead in Odoo CRM, or a contact when CRM is not installed. Connect Odoo in Integrations.')}</small>}
      {a.type === 'hubspot' && <small className="muted">{t('يضيف العميل (الاسم والبريد والهاتف) إلى جهات الاتصال في HubSpot، أو يحدّثه إن كان موجوداً. اربط HubSpot من تبويب «الربط».', 'Adds the customer (name, email, phone) to your HubSpot contacts, or updates them. Connect HubSpot in Integrations.')}</small>}
      {a.type === 'invoice' && <>
        <select value={a.to || 'customer'} onChange={(e) => set({ to: e.target.value as 'owner' | 'customer' })}><option value="customer">{t('إلى بريد العميل', 'To the customer')}</option><option value="owner">{t('إلى بريدك', 'To you')}</option></select>
        <textarea className="input" rows={3} dir="auto" value={a.body || ''} placeholder={t('شكراً لطلبك من {{site}}. هذه فاتورتك:', 'Thanks for your order from {{site}}. Here is your invoice:')} onChange={(e) => set({ body: e.target.value })} aria-label={t('نص قبل الرابط', 'Text before the link')} />
        <small className="muted">{t('يُرسل رابط الفاتورة القابلة للطباعة بعد تأكيد الدفع أو للطلب بالدفع عند الاستلام. الخطوات التالية تستخدم الرابط بكتابة {{invoice_url}}.', 'Sends the printable invoice link once the payment is confirmed, or for cash-on-delivery orders. Later steps use the link as {{invoice_url}}.')}</small>
      </>}
      {a.type === 'report' && <>
        <div className="fl-row">
          <select value={a.period || 'day'} onChange={(e) => set({ period: e.target.value as 'day' | 'week' })} aria-label={t('المدة', 'Period')}><option value="day">{t('آخر 24 ساعة', 'Last 24 hours')}</option><option value="week">{t('آخر 7 أيام', 'Last 7 days')}</option></select>
          <select value={a.via || 'notify'} onChange={(e) => set({ via: e.target.value as 'notify' | 'email' })} aria-label={t('طريقة الإرسال', 'Send as')}><option value="notify">{t('تنبيه داخل نجم', 'Najm notification')}</option><option value="email">{t('إلى بريدك', 'To your email')}</option></select>
        </div>
        <small className="muted">{t('عدد الطلبات وقيمتها والحجوزات والزيارات والتقييمات. يناسب «كل ليلة / أسبوع». الخطوات التالية تستخدم النص بكتابة {{report}}، مثل إرساله إلى Slack.', 'Orders and their value, bookings, visits and reviews. Fits the nightly / weekly trigger. Later steps use the text as {{report}}, for example to send it to Slack.')}</small>
      </>}
      {a.type === 'webhook' && <input className="input" dir="ltr" value={a.url || ''} placeholder="https://" onChange={(e) => set({ url: e.target.value })} />}
      {a.type === 'record' && <>
        <select value={a.collection || ''} onChange={(e) => set({ collection: e.target.value })}><option value="">{t('اختر الجدول', 'Pick a table')}</option>{colls.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}{a.collection && !colls.some((c) => c.name === a.collection) && <option value={a.collection}>{a.collection}</option>}</select>
        <textarea className="input" dir="ltr" rows={4} value={Object.entries(a.fields || {}).map(([k, v]) => `${k}: ${v}`).join('\n')} placeholder={'name: {{name}}\nphone: {{phone}}'}
          onChange={(e) => set({ fields: Object.fromEntries(e.target.value.split('\n').map((l) => { const m = l.indexOf(':'); return m > 0 ? [l.slice(0, m).trim(), l.slice(m + 1).trim()] : null; }).filter((x): x is [string, string] => !!x && !!x[0])) })} />
      </>}
    </div>
  );
}

function WaitEd({ minutes, set, t }: { minutes: number; set: (m: number) => void; t: T }) {
  const unit = minutes % 1440 === 0 ? 1440 : minutes % 60 === 0 ? 60 : 1;
  return (
    <div className="fl-row">
      <input className="input" type="number" min={1} style={{ width: 90 }} value={minutes / unit} onChange={(e) => set(Math.max(1, Math.min(10080, Math.round((Number(e.target.value) || 1) * unit))))} aria-label={t('المدة', 'Duration')} />
      <select value={unit} onChange={(e) => set(Math.max(1, Math.min(10080, Math.round((minutes / unit) * Number(e.target.value)))))} aria-label={t('الوحدة', 'Unit')}>
        <option value={1}>{t('دقيقة', 'minutes')}</option><option value={60}>{t('ساعة', 'hours')}</option><option value={1440}>{t('يوم', 'days')}</option>
      </select>
      <small className="muted">{t('ثم تكمل الخطوات التالية. الحد 7 أيام، ويتأخر التنفيذ حتى 5 دقائق.', 'Then the next steps run. Up to 7 days; it may run up to 5 minutes late.')}</small>
    </div>
  );
}
