'use client';
import { payAmount } from '@/lib/paddle';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { Ico } from '@/components/AccountBar';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { PLANS } from '@/lib/plans';
import { MODELS } from '@/lib/models';

type Pay = { id: string; user_id: string; plan: string; amount_egp: number; method: string; reference: string | null; receipt_path: string | null; status: string; created_at: string; reviewed_at?: string | null };
type Prof = { id: string; full_name: string | null; phone: string | null; company?: string | null; avatar_url?: string | null; credits: number; plan: string; plan_expires_at: string | null; is_admin: boolean; suspended?: boolean; created_at: string; last_seen_at?: string | null };
type Help = { id: string; user_id: string; project_id: string | null; phone: string | null; message: string | null; status: string; created_at: string };
type Proj = { id: string; name: string; slug: string | null; published: boolean; owner: string; kind: string; updated_at: string; created_at?: string };
type Log = { user_id: string; delta: number; reason: string; created_at: string };
type Sup = { id: number; user_id: string; sender: 'user' | 'admin'; body: string; created_at: string; seen_by_admin: boolean };
type Tab = 'overview' | 'users' | 'payments' | 'support' | 'help' | 'projects' | 'broadcast';

const DAY = 86400000;
const days30 = () => Array.from({ length: 30 }).map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); return new Date(d.getTime() - (29 - i) * DAY); });
const eff = (p: Prof) => (p.plan !== 'free' && p.plan_expires_at && new Date(p.plan_expires_at) > new Date() ? p.plan : 'free');

function Spark({ data, color = 'var(--mint)', h = 90 }: { data: number[]; color?: string; h?: number }) {
  const w = 300; const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, h - (v / max) * (h - 8) - 4]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  return (<svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="ad-spark"><path d={d + ` L${w} ${h} L0 ${h} Z`} fill={color} opacity=".12" /><path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" /></svg>);
}
function Donut({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = Math.max(1, parts.reduce((a, p) => a + p.value, 0)); let acc = 0; const r = 42; const c = 2 * Math.PI * r;
  return (
    <div className="ad-donut"><svg viewBox="0 0 100 100" width="130" height="130"><circle cx="50" cy="50" r={r} fill="none" stroke="var(--line-2)" strokeWidth="12" />
      {parts.map((p) => { const len = (p.value / total) * c; const el = <circle key={p.label} cx="50" cy="50" r={r} fill="none" stroke={p.color} strokeWidth="12" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} transform="rotate(-90 50 50)" />; acc += len; return el; })}</svg>
      <ul>{parts.map((p) => <li key={p.label}><i style={{ background: p.color }} />{p.label}<b>{p.value}</b></li>)}</ul></div>
  );
}

export default function Admin() {
  const { t } = useUI(); const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [pays, setPays] = useState<Pay[]>([]); const [users, setUsers] = useState<Prof[]>([]); const [emails, setEmails] = useState<Record<string, string>>({});
  const [help, setHelp] = useState<Help[]>([]); const [projs, setProjs] = useState<Proj[]>([]); const [logs, setLogs] = useState<Log[]>([]);
  const [sup, setSup] = useState<Sup[] | null>(null);
  const [ok, setOk] = useState<boolean | null>(null); const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState(''); const [planF, setPlanF] = useState('all'); const [sel, setSel] = useState<string | null>(null);
  const [thread, setThread] = useState<string | null>(null); const [reply, setReply] = useState('');
  const [bc, setBc] = useState({ title: '', body: '', link: '', plan: '' }); const [toast, setToast] = useState('');

  async function load() {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/admin'); return; }
    const { data: prof } = await s.from('najm_profiles').select('is_admin').eq('id', u.user.id).single();
    if (!prof?.is_admin) { setOk(false); return; } setOk(true);
    const since = new Date(Date.now() - 31 * DAY).toISOString();
    const [a, b, c, d, e, f, g] = await Promise.all([
      s.from('najm_payments').select('*').order('created_at', { ascending: false }).limit(500),
      s.from('najm_profiles').select('*').order('created_at', { ascending: false }).limit(2000),
      s.from('najm_help_requests').select('*').order('created_at', { ascending: false }).limit(300),
      s.from('najm_projects').select('id,name,slug,published,owner,kind,updated_at,created_at').order('updated_at', { ascending: false }).limit(2000),
      s.from('najm_credit_log').select('user_id,delta,reason,created_at').gte('created_at', since).limit(5000),
      s.rpc('najm_admin_users_v5'),
      s.from('najm_support').select('id,user_id,sender,body,created_at,seen_by_admin').order('id').limit(3000),
    ]);
    setPays(a.data || []); setUsers((b.data as Prof[]) || []); setHelp(c.data || []); setProjs((d.data as Proj[]) || []); setLogs((e.data as Log[]) || []);
    setEmails(Object.fromEntries(((f.data as { id: string; email: string }[]) || []).map((x) => [x.id, x.email])));
    setSup(g.error ? null : (g.data as Sup[])); setLoaded(true);
  }
  useEffect(() => { load(); const iv = setInterval(load, 20000); return () => clearInterval(iv); }, []); // eslint-disable-line
  function flash(m: string) { setToast(m); setTimeout(() => setToast(''), 3000); }

  // alerts for new items
  const seen = useRef<Set<string> | null>(null);
  const supUnread = (sup || []).filter((m) => m.sender === 'user' && !m.seen_by_admin);
  useEffect(() => {
    const ids = [...pays.filter((p) => p.status === 'pending').map((p) => 'p' + p.id), ...help.filter((h) => h.status === 'new').map((h) => 'h' + h.id), ...supUnread.map((m) => 's' + m.id)];
    if (seen.current === null) { if (loaded) seen.current = new Set(ids); return; }
    const added = ids.filter((x) => !seen.current!.has(x));
    if (added.length) {
      added.forEach((x) => seen.current!.add(x));
      try { const c = new AudioContext(); const o = c.createOscillator(); const g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.setValueAtTime(.15, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .6); o.start(); o.stop(c.currentTime + .6); } catch { /* no audio */ }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Najm', { body: t('في دفعة أو رسالة أو طلب جديد', 'New payment, message or request') });
    }
  }, [pays, help, sup, loaded]); // eslint-disable-line
  const pendingPays = pays.filter((p) => p.status === 'pending').length;
  const newHelp = help.filter((h) => h.status === 'new').length;
  const supThreads = new Set(supUnread.map((m) => m.user_id)).size;
  const pendingCount = pendingPays + newHelp + supThreads;
  useEffect(() => { document.title = (pendingCount ? `(${pendingCount}) ` : '') + 'Najm Admin'; }, [pendingCount]);
  const [notif, setNotif] = useState('default');
  useEffect(() => { if (typeof Notification !== 'undefined') setNotif(Notification.permission); }, []);

  const D = useMemo(days30, []);
  const stats = useMemo(() => {
    const now = Date.now();
    const inDay = (iso: string | null | undefined, d: Date) => !!iso && new Date(iso) >= d && new Date(iso) < new Date(d.getTime() + DAY);
    const approved = pays.filter((p) => p.status === 'approved');
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    const builds = logs.filter((l) => l.delta < 0 && /^(build|edit)/.test(l.reason));
    const byPlan: Record<string, number> = {}; users.forEach((u) => { const k = eff(u); byPlan[k] = (byPlan[k] || 0) + 1; });
    const models: Record<string, number> = {}; builds.forEach((l) => { const m = l.reason.split(' ')[2] || '?'; const name = Object.values(MODELS).find((x) => x.id === m)?.en || m; models[name] = (models[name] || 0) + 1; });
    return {
      users: users.length,
      new7: users.filter((u) => now - +new Date(u.created_at) < 7 * DAY).length,
      new30: users.filter((u) => now - +new Date(u.created_at) < 30 * DAY).length,
      active7: users.filter((u) => u.last_seen_at && now - +new Date(u.last_seen_at) < 7 * DAY).length || new Set(logs.filter((l) => now - +new Date(l.created_at) < 7 * DAY).map((l) => l.user_id)).size,
      paying: users.filter((u) => eff(u) !== 'free').length,
      expiring7: users.filter((u) => eff(u) !== 'free' && +new Date(u.plan_expires_at!) - now < 7 * DAY).length,
      revenueMonth: approved.filter((p) => p.method !== 'paddle').filter((p) => new Date(p.reviewed_at || p.created_at) >= monthStart).reduce((a, p) => a + p.amount_egp, 0),
      revenueAll: approved.filter((p) => p.method !== 'paddle').reduce((a, p) => a + p.amount_egp, 0),
      projects: projs.length, published: projs.filter((p) => p.published).length,
      builds7: builds.filter((l) => now - +new Date(l.created_at) < 7 * DAY).length,
      credits30: -logs.filter((l) => l.delta < 0).reduce((a, l) => a + l.delta, 0),
      conv: users.length ? Math.round((users.filter((u) => eff(u) !== 'free').length / users.length) * 100) : 0,
      signups: D.map((d) => users.filter((u) => inDay(u.created_at, d)).length),
      revenue: D.map((d) => approved.filter((p) => p.method !== 'paddle' && inDay(p.reviewed_at || p.created_at, d)).reduce((a, p) => a + p.amount_egp, 0)),
      buildsD: D.map((d) => builds.filter((l) => inDay(l.created_at, d)).length),
      byPlan, models,
      kinds: projs.reduce((a, p) => { a[p.kind || 'website'] = (a[p.kind || 'website'] || 0) + 1; return a; }, {} as Record<string, number>),
    };
  }, [users, pays, projs, logs, D]);

  const userOf = (id: string) => users.find((u) => u.id === id);
  const nameOf = (id: string) => userOf(id)?.full_name || emails[id] || id.slice(0, 8);
  const filtered = users.filter((u) => (planF === 'all' || eff(u) === planF || (planF === 'suspended' && u.suspended)) && (!q || [u.full_name, u.phone, emails[u.id], u.company].some((x) => x && x.toLowerCase().includes(q.toLowerCase()))));

  async function review(p: Pay, approve: boolean) {
    const credits = p.plan === 'wa' ? 0 : PLANS.find((x) => x.id === p.plan)?.credits || 0;
    const { error } = await sb().rpc('najm_review_payment', { p_id: p.id, p_approve: approve, p_credits: credits });
    if (!error) fetch('/api/billing/notify', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify({ kind: 'reviewed', ids: [p.id] }) }).catch(() => {}); // email + WhatsApp to the customer
    flash(error ? error.message : approve ? t('تم التفعيل', 'Approved') : t('رُفضت الدفعة', 'Rejected')); load();
  }
  async function receipt(path: string) { const { data } = await sb().storage.from('najm-receipts').createSignedUrl(path, 300); if (data?.signedUrl) window.open(data.signedUrl, '_blank'); }
  async function grant(u: Prof, n: number) { if (!n) return; const { error } = await sb().rpc('najm_admin_grant', { p_user: u.id, p_credits: n }); flash(error ? error.message : t(`أُضيفت ${n} نجمة`, `Added ${n} stars`)); load(); }
  async function setPlan(u: Prof, plan: string, daysN: number) {
    const credits = PLANS.find((x) => x.id === plan)?.credits || 0;
    const { error } = await sb().rpc('najm_admin_set_plan', { p_user: u.id, p_plan: plan, p_days: daysN, p_credits: plan === 'free' ? 0 : credits });
    flash(error ? t('تعمل هذه الميزة بعد تحديث قاعدة البيانات', 'Needs the database update') : t('تم تحديث الباقة', 'Plan updated')); load();
  }
  async function suspend(u: Prof, on: boolean) {
    const { error } = await sb().rpc('najm_admin_suspend', { p_user: u.id, p_on: on });
    flash(error ? t('تعمل هذه الميزة بعد تحديث قاعدة البيانات', 'Needs the database update') : on ? t('انوقف الحساب', 'Suspended') : t('رجع الحساب', 'Restored')); load();
  }
  async function closeHelp(h: Help) { await sb().from('najm_help_requests').update({ status: 'done' }).eq('id', h.id); load(); }
  async function sendReply() {
    if (!thread || !reply.trim()) return;
    const { error } = await sb().from('najm_support').insert({ user_id: thread, sender: 'admin', body: reply.trim() });
    if (!error) { setReply(''); load(); } else flash(error.message);
  }
  useEffect(() => {
    if (!thread || !sup) return;
    if (sup.some((m) => m.user_id === thread && m.sender === 'user' && !m.seen_by_admin)) sb().from('najm_support').update({ seen_by_admin: true }).eq('user_id', thread).eq('sender', 'user').then(() => load());
  }, [thread, sup]); // eslint-disable-line
  async function broadcast() {
    const { data, error } = await sb().rpc('najm_admin_broadcast', { p_title: bc.title, p_body: bc.body, p_link: bc.link, p_plan: bc.plan || null });
    flash(error ? t('تعمل هذه الميزة بعد تحديث قاعدة البيانات', 'Needs the database update') : t(`انبعت لـ ${data} مستخدم`, `Sent to ${data} users`)); if (!error) setBc({ title: '', body: '', link: '', plan: '' });
  }
  function exportCsv() {
    const rows = [['name', 'email', 'phone', 'plan', 'credits', 'projects', 'joined'], ...filtered.map((u) => [u.full_name || '', emails[u.id] || '', u.phone || '', eff(u), String(u.credits), String(projs.filter((p) => p.owner === u.id).length), u.created_at.slice(0, 10)])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })); a.download = 'najm-users.csv'; a.click();
  }

  if (ok === false) return (<><Header minimal /><main className="wrap"><div className="card empty" style={{ marginTop: 40 }}><h3>{t('هذه الصفحة مخصّصة لفريق بلانت فقط', 'Planet team only')}</h3></div></main></>);
  const su = sel ? userOf(sel) : null;
  const threads = sup ? [...new Set(sup.map((m) => m.user_id))].map((id) => { const ms = sup.filter((m) => m.user_id === id); return { id, last: ms[ms.length - 1], unread: ms.filter((m) => m.sender === 'user' && !m.seen_by_admin).length }; }).sort((a, b) => +new Date(b.last.created_at) - +new Date(a.last.created_at)) : [];
  const NAV: [Tab, string, Parameters<typeof Ico>[0]['d'], number?][] = [
    ['overview', t('نظرة عامة', 'Overview'), 'bolt'], ['users', t('المشتركين', 'Subscribers'), 'user'], ['payments', t('الدفعات', 'Payments'), 'card', pendingPays],
    ['support', t('الدعم الفني', 'Support'), 'chat', supThreads], ['help', t('طلبات بلانت', 'Planet requests'), 'help', newHelp], ['projects', t('المشاريع', 'Projects'), 'folder'], ['broadcast', t('إشعار للكل', 'Broadcast'), 'bell'],
  ];

  return (
    <>
      <Header minimal />
      <main className="ad">
        <aside className="ad-side">
          <div className="ad-brand"><span className="eyebrow">Najm Admin</span><b>{t('لوحة بلانت', 'Planet console')}</b></div>
          {NAV.map(([k, l, ic, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Ico d={ic} s={17} /> {l}{!!n && <b className="ad-n">{n}</b>}</button>)}
          {notif === 'default' && <button className="ad-notif" onClick={() => Notification.requestPermission().then(setNotif)}><Ico d="bell" s={16} /> {t('فعّل إشعارات المتصفح', 'Enable notifications')}</button>}
        </aside>
        <section className="ad-main">
          {pendingCount > 0 && <div className="card admin-alert"><b>{t(`بانتظارك: ${pendingPays} دفعة، ${supThreads} محادثة دعم، ${newHelp} طلب`, `Waiting: ${pendingPays} payments, ${supThreads} support chats, ${newHelp} requests`)}</b></div>}

          {tab === 'overview' && (
            <>
              <div className="ad-kpis">
                {[[t('المشتركون', 'Users'), stats.users, `+${stats.new7} ${t('هذا الأسبوع', 'this week')}`], [t('مشتركون بباقات مدفوعة', 'Paying'), stats.paying, `${stats.conv}% ${t('تحويل', 'conversion')}`], [t('دخل هذا الشهر', 'Revenue this month'), stats.revenueMonth.toLocaleString('en-US') + ' EGP', `${t('الكل', 'All time')} ${stats.revenueAll.toLocaleString('en-US')}`], [t('نشطين 7 أيام', 'Active 7d'), stats.active7, `${stats.new30} ${t('جديد خلال 30 يوماً', 'new in 30d')}`],
                  [t('المشاريع', 'Projects'), stats.projects, `${stats.published} ${t('منشور', 'live')}`], [t('البناء والتعديل خلال 7 أيام', 'Builds 7d'), stats.builds7, `${stats.credits30.toLocaleString('en-US')} ${t('نجمة في 30 يوماً', 'stars in 30d')}`], [t('باقات تنتهي قريباً', 'Expiring 7d'), stats.expiring7, t('تابعهم للتجديد', 'follow up to renew')], [t('بانتظارك', 'Waiting'), pendingCount, t('دفعات ودعم وطلبات', 'payments, support, requests')]].map(([l, v, s]) => (
                  <div key={String(l)} className="card ad-kpi"><span className="muted">{l}</span><b>{v}</b><small>{s}</small></div>))}
              </div>
              <div className="ad-charts">
                <div className="card"><div className="ad-ch-h"><b>{t('التسجيلات', 'Signups')}</b><span className="muted">30 {t('يوم', 'days')} · {stats.signups.reduce((a, b) => a + b, 0)}</span></div><Spark data={stats.signups} color="#B794FF" /></div>
                <div className="card"><div className="ad-ch-h"><b>{t('الدخل', 'Revenue')}</b><span className="muted">{stats.revenue.reduce((a, b) => a + b, 0).toLocaleString('en-US')} EGP</span></div><Spark data={stats.revenue} /></div>
                <div className="card"><div className="ad-ch-h"><b>{t('عمليات البناء', 'Builds')}</b><span className="muted">{stats.buildsD.reduce((a, b) => a + b, 0)}</span></div><Spark data={stats.buildsD} color="#34D399" /></div>
              </div>
              <div className="ad-charts">
                <div className="card"><div className="ad-ch-h"><b>{t('توزيع الباقات', 'Plans')}</b></div><Donut parts={['free', 'start', 'pro', 'business'].map((k, i) => ({ label: t(PLANS.find((p) => p.id === k)!.ar, PLANS.find((p) => p.id === k)!.en), value: stats.byPlan[k] || 0, color: ['#6B6380', '#FCBB00', '#B794FF', '#34D399'][i] }))} /></div>
                <div className="card"><div className="ad-ch-h"><b>{t('الموديلات الأكثر استخداماً', 'Top models')}</b></div>
                  <div className="ad-bars">{Object.entries(stats.models).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => { const max = Math.max(...Object.values(stats.models)); return <div key={k}><span>{k}</span><i style={{ width: (v / max) * 100 + '%' }} /><b>{v}</b></div>; })}{!Object.keys(stats.models).length && <p className="muted">{t('لا توجد بيانات بعد', 'No data yet')}</p>}</div></div>
                <div className="card"><div className="ad-ch-h"><b>{t('نوع المشاريع', 'Project types')}</b></div>
                  <div className="ad-bars">{Object.entries(stats.kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const max = Math.max(...Object.values(stats.kinds)); return <div key={k}><span>{k}</span><i style={{ width: (v / max) * 100 + '%', background: '#B794FF' }} /><b>{v}</b></div>; })}</div></div>
              </div>
              <div className="card ad-recent"><div className="ad-ch-h"><b>{t('آخر المشتركين', 'Latest subscribers')}</b><button className="ab-link" onClick={() => setTab('users')}>{t('كلهم', 'All')}</button></div>
                {users.slice(0, 6).map((u) => <button key={u.id} className="ad-urow" onClick={() => { setSel(u.id); setTab('users'); }}><span className="ab-av">{u.avatar_url ? <img src={u.avatar_url} alt="" /> : <span>{(u.full_name || emails[u.id] || '?').slice(0, 1).toUpperCase()}</span>}</span><span><b>{u.full_name || emails[u.id]}</b><small className="muted">{emails[u.id]}</small></span><em className={'pill ' + eff(u)}>{eff(u)}</em><small className="muted">{new Date(u.created_at).toLocaleDateString('en-GB')}</small></button>)}
              </div>
            </>
          )}

          {tab === 'users' && (
            <div className="card">
              <div className="ad-tools">
                <input className="input" placeholder={t('ابحث بالاسم، الإيميل، الرقم…', 'Search name, email, phone…')} value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="ad-filt">{['all', 'free', 'start', 'pro', 'business', 'suspended'].map((k) => <button key={k} className={planF === k ? 'on' : ''} onClick={() => setPlanF(k)}>{k === 'all' ? t('الكل', 'All') : k === 'suspended' ? t('موقوف', 'Suspended') : t(PLANS.find((p) => p.id === k)!.ar, PLANS.find((p) => p.id === k)!.en)} <small>{k === 'all' ? users.length : k === 'suspended' ? users.filter((u) => u.suspended).length : stats.byPlan[k] || 0}</small></button>)}</div>
                <button className="btn btn-ghost sm" onClick={exportCsv}>CSV</button>
              </div>
              <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('المشترك', 'Subscriber')}</th><th>{t('الواتساب', 'WhatsApp')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('النجوم', 'Stars')}</th><th>{t('المشاريع', 'Projects')}</th><th>{t('دفع', 'Paid')}</th><th>{t('انضم', 'Joined')}</th><th>{t('آخر ظهور', 'Last seen')}</th></tr></thead>
                <tbody>{filtered.map((u) => <tr key={u.id} className="ad-click" onClick={() => setSel(u.id)}><td><b>{u.full_name || '—'}</b>{u.is_admin && <em className="pill approved" style={{ marginInlineStart: 6 }}>admin</em>}{u.suspended && <em className="pill rejected" style={{ marginInlineStart: 6 }}>{t('موقوف', 'suspended')}</em>}<br /><span className="muted" dir="ltr">{emails[u.id]}</span></td><td dir="ltr">{u.phone}</td><td><span className={'pill ' + eff(u)}>{eff(u)}</span></td><td>{u.credits.toLocaleString('en-US')}</td><td>{projs.filter((p) => p.owner === u.id).length}</td><td>{pays.filter((p) => p.user_id === u.id && p.status === 'approved').reduce((a, p) => a + p.amount_egp, 0).toLocaleString('en-US')}</td><td>{new Date(u.created_at).toLocaleDateString('en-GB')}</td><td>{u.last_seen_at ? new Date(u.last_seen_at).toLocaleDateString('en-GB') : '—'}</td></tr>)}</tbody></table></div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('العميل', 'Client')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('الطريقة', 'Method')}</th><th>{t('المرجع', 'Ref')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
                <tbody>{pays.map((p) => { const u = userOf(p.user_id); return (
                  <tr key={p.id}><td>{new Date(p.created_at).toLocaleString('en-GB')}</td><td>{u?.full_name}<br /><span className="muted">{emails[p.user_id]}<br />{u?.phone}</span></td><td>{p.plan}</td><td dir="ltr">{payAmount(p)}</td><td>{p.method}</td><td dir="ltr">{p.reference}</td><td><span className={'pill ' + p.status}>{p.status}</span></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{p.receipt_path && <button className="btn btn-ghost sm" onClick={() => receipt(p.receipt_path!)}>{t('الإيصال', 'Receipt')}</button>}
                      {p.status === 'pending' && <><button className="btn btn-mint sm" onClick={() => review(p, true)}>{t('تفعيل', 'Approve')}</button><button className="btn btn-ghost sm" onClick={() => review(p, false)}>{t('ارفض', 'Reject')}</button></>}</td></tr>); })}</tbody></table>
            </div>
          )}

          {tab === 'support' && (
            sup === null ? <div className="card empty"><h3>{t('تعمل دردشة الدعم بعد تحديث قاعدة البيانات', 'Support chat goes live after the database update')}</h3></div> : (
              <div className="card ad-inbox">
                <div className="ad-threads">{threads.length === 0 && <p className="muted" style={{ padding: 16 }}>{t('لا توجد محادثات بعد', 'No conversations yet')}</p>}
                  {threads.map((th) => <button key={th.id} className={thread === th.id ? 'on' : ''} onClick={() => setThread(th.id)}><b>{nameOf(th.id)}</b><small className="muted">{th.last.body.slice(0, 60)}</small>{th.unread > 0 && <em className="ad-n">{th.unread}</em>}</button>)}</div>
                <div className="ad-conv">
                  {!thread ? <p className="muted" style={{ margin: 'auto' }}>{t('اختار محادثة', 'Pick a conversation')}</p> : (
                    <>
                      <div className="ad-conv-h"><b>{nameOf(thread)}</b><span className="muted" dir="ltr">{emails[thread]} · {userOf(thread)?.phone}</span><button className="ab-link" onClick={() => setSel(thread)}>{t('ملف المشترك', 'Profile')}</button></div>
                      <div className="ad-conv-b">{sup.filter((m) => m.user_id === thread).map((m) => <div key={m.id} className={'sc-msg ' + (m.sender === 'admin' ? 'user' : 'admin')} dir="auto">{m.body}<em>{new Date(m.created_at).toLocaleString('en-GB')}</em></div>)}</div>
                      <form className="sc-input" onSubmit={(e) => { e.preventDefault(); sendReply(); }}><input dir="auto" value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('اكتب ردك…', 'Write a reply…')} /><button disabled={!reply.trim()}>➤</button></form>
                    </>
                  )}
                </div>
              </div>
            )
          )}

          {tab === 'help' && (
            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('العميل', 'Client')}</th><th>{t('الطلب', 'Request')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
                <tbody>{help.map((h) => { const pr = projs.find((p) => p.id === h.project_id); return (
                  <tr key={h.id}><td>{new Date(h.created_at).toLocaleString('en-GB')}</td><td>{nameOf(h.user_id)}<br /><span className="muted">{emails[h.user_id]}</span></td><td>{h.message}<br /><span className="muted">{pr?.name}</span></td><td>{h.status}</td>
                    <td style={{ display: 'flex', gap: 6 }}>{h.phone && <a className="btn btn-mint sm" target="_blank" href={`https://wa.me/${h.phone.replace(/\D/g, '').replace(/^0/, '20')}`}>WhatsApp</a>}{h.status === 'new' && <button className="btn btn-ghost sm" onClick={() => closeHelp(h)}>{t('تم', 'Done')}</button>}</td></tr>); })}</tbody></table>
            </div>
          )}

          {tab === 'projects' && (
            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="table"><thead><tr><th>{t('المشروع', 'Project')}</th><th>{t('النوع', 'Type')}</th><th>{t('العميل', 'Client')}</th><th>{t('الحالة', 'Status')}</th><th>{t('آخر تعديل', 'Updated')}</th></tr></thead>
                <tbody>{projs.map((p) => <tr key={p.id}><td>{p.name}</td><td>{p.kind}</td><td>{nameOf(p.owner)}</td><td>{p.published && p.slug ? <a href={'/s/' + p.slug} target="_blank" style={{ color: 'var(--mint)' }}>/s/{p.slug}</a> : t('مسودة', 'Draft')}</td><td>{new Date(p.updated_at).toLocaleDateString('en-GB')}</td></tr>)}</tbody></table>
            </div>
          )}

          {tab === 'broadcast' && (
            <div className="card acc-card">
              <h2>{t('إشعار لكل المشتركين', 'Notify all subscribers')}</h2>
              <p className="muted" style={{ marginBottom: 14 }}>{t('يظهر في جرس الإشعارات لدى كل مشترك (أو باقة محدّدة): عروض، مزايا جديدة، صيانة…', 'Shows in every subscriber’s bell (or one plan): offers, new features, maintenance…')}</p>
              <div className="acc-grid">
                <label>{t('العنوان', 'Title')}<input className="input" value={bc.title} onChange={(e) => setBc({ ...bc, title: e.target.value })} /></label>
                <label>{t('رابط (اختياري)', 'Link (optional)')}<input className="input" dir="ltr" value={bc.link} onChange={(e) => setBc({ ...bc, link: e.target.value })} placeholder="/billing" /></label>
                <label style={{ gridColumn: '1/-1' }}>{t('النص', 'Message')}<textarea className="input" rows={3} value={bc.body} onChange={(e) => setBc({ ...bc, body: e.target.value })} /></label>
                <label>{t('لمين', 'Audience')}<select className="input" value={bc.plan} onChange={(e) => setBc({ ...bc, plan: e.target.value })}><option value="">{t('الكل', 'Everyone')}</option>{PLANS.map((p) => <option key={p.id} value={p.id}>{t(p.ar, p.en)}</option>)}</select></label>
              </div>
              <button className="btn btn-mint" disabled={!bc.title.trim()} onClick={broadcast}>{t('ابعت الإشعار', 'Send')}</button>
            </div>
          )}
        </section>

        {su && (
          <div className="ad-drawer-bg" onClick={() => setSel(null)}>
            <aside className="ad-drawer" onClick={(e) => e.stopPropagation()}>
              <button className="ad-x" onClick={() => setSel(null)}>✕</button>
              <div className="acc-id"><span className="ab-av xl">{su.avatar_url ? <img src={su.avatar_url} alt="" /> : <span>{(su.full_name || emails[su.id] || '?').slice(0, 1).toUpperCase()}</span>}</span><b>{su.full_name || '—'}</b><small className="muted" dir="ltr">{emails[su.id]}</small><span className={'acc-plan' + (eff(su) !== 'free' ? ' on' : '')}>{eff(su)}{su.plan_expires_at && eff(su) !== 'free' ? ' · ' + new Date(su.plan_expires_at).toLocaleDateString('en-GB') : ''}</span></div>
              <div className="ad-dgrid">
                <div><span className="muted">{t('النجوم', 'Stars')}</span><b>{su.credits.toLocaleString('en-US')}</b></div>
                <div><span className="muted">{t('المشاريع', 'Projects')}</span><b>{projs.filter((p) => p.owner === su.id).length}</b></div>
                <div><span className="muted">{t('دفع', 'Paid')}</span><b>{pays.filter((p) => p.user_id === su.id && p.status === 'approved').reduce((a, p) => a + p.amount_egp, 0).toLocaleString('en-US')}</b></div>
                <div><span className="muted">{t('استهلك 30 يوم', 'Used 30d')}</span><b>{(-logs.filter((l) => l.user_id === su.id && l.delta < 0).reduce((a, l) => a + l.delta, 0)).toLocaleString('en-US')}</b></div>
              </div>
              <div className="ad-dsec"><b>{t('تواصل', 'Contact')}</b><div className="ad-dact">{su.phone && <a className="btn btn-mint sm" target="_blank" href={`https://wa.me/${su.phone.replace(/\D/g, '').replace(/^0/, '20')}`}>WhatsApp</a>}<a className="btn btn-ghost sm" href={`mailto:${emails[su.id]}`}>Email</a><button className="btn btn-ghost sm" onClick={() => { setThread(su.id); setTab('support'); setSel(null); }}>{t('دردشة الدعم', 'Support chat')}</button></div></div>
              <div className="ad-dsec"><b>{t('إضافة نجوم', 'Add stars')}</b><div className="ad-dact">{[500, 1000, 3000, 10000].map((n) => <button key={n} className="btn btn-ghost sm" onClick={() => grant(su, n)}>+{n.toLocaleString('en-US')}</button>)}<button className="btn btn-ghost sm" onClick={() => { const v = parseInt(prompt(t('كم نجمة؟', 'How many stars?'), '200') || '', 10); if (v) grant(su, v); }}>{t('عدد آخر', 'Other')}</button></div></div>
              <div className="ad-dsec"><b>{t('الباقة', 'Plan')}</b><div className="ad-dact">{PLANS.map((p) => <button key={p.id} className={'btn sm ' + (eff(su) === p.id ? 'btn-mint' : 'btn-ghost')} onClick={() => setPlan(su, p.id, 30)}>{t(p.ar, p.en)}</button>)}</div><small className="muted">{t('يفعّل الباقة 30 يوماً ويضيف نجومها', 'Activates 30 days and adds the plan stars')}</small></div>
              <div className="ad-dsec"><b>{t('المشاريع', 'Projects')}</b>{projs.filter((p) => p.owner === su.id).slice(0, 8).map((p) => <div key={p.id} className="ad-dp"><span>{p.name}</span><em className="muted">{p.kind}</em>{p.published && p.slug ? <a href={'/s/' + p.slug} target="_blank" className="ab-link">{t('افتح', 'Open')}</a> : <span className="muted">{t('مسودة', 'Draft')}</span>}</div>)}</div>
              <div className="ad-dsec"><b>{t('آخر النشاط', 'Recent activity')}</b>{logs.filter((l) => l.user_id === su.id).slice(-8).reverse().map((l, i) => <div key={i} className="ad-dp"><span>{l.reason.split(' ')[0]}</span><em className={l.delta < 0 ? 'neg' : 'pos'} dir="ltr">{l.delta > 0 ? '+' : ''}{l.delta}</em><span className="muted">{new Date(l.created_at).toLocaleDateString('en-GB')}</span></div>)}</div>
              {!su.is_admin && <button className="btn btn-ghost" style={{ color: '#FF6B81', marginTop: 10 }} onClick={() => suspend(su, !su.suspended)}>{su.suspended ? t('رجّع الحساب', 'Restore account') : t('أوقف الحساب', 'Suspend account')}</button>}
            </aside>
          </div>
        )}
        {toast && <div className="ad-toast">{toast}</div>}
      </main>
    </>
  );
}
