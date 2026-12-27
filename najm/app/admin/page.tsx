'use client';
import { csvCell } from '@/lib/csv';
import { AdminLessons } from '@/components/AdminLessons';
import { AdminSurvey } from '@/components/AdminSurvey';
import { AdminSupportAccess } from '@/components/AdminSupportAccess';
import { AdminAgencies } from '@/components/AdminAgencies';
import { payAmount, PADDLE_USD } from '@/lib/paddle';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { Ico } from '@/components/AccountBar';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { usePlans } from '@/components/usePlans';
import { SupportAttach } from '@/components/SupportAttach';
import { OpsBox } from '@/components/admin/OpsBox';
import { AbuseBox } from '@/components/admin/AbuseBox';
import { SlowQueries } from '@/components/admin/SlowQueries';
import { BuildStats } from '@/components/admin/BuildStats';
import { AiCosts } from '@/components/admin/AiCosts';
import { PlanPricing } from '@/components/admin/PlanPricing';
import { IncidentsBox } from '@/components/admin/IncidentsBox';
import { AdminGallery } from '@/components/admin/AdminGallery';
import { AdminRoles, ROLE_LABEL, type AdminRole } from '@/components/admin/AdminRoles';
import { MODELS } from '@/lib/models';
import QRCode from 'qrcode';

type Pay = { id: string; user_id: string; plan: string; amount_egp: number; method: string; reference: string | null; receipt_path: string | null; status: string; created_at: string; reviewed_at?: string | null; months?: number | null; coupon?: string | null; stars?: number | null };
type Prof = { id: string; full_name: string | null; phone: string | null; company?: string | null; avatar_url?: string | null; credits: number; plan: string; plan_expires_at: string | null; is_admin: boolean; suspended?: boolean; created_at: string; last_seen_at?: string | null; admin_role?: AdminRole | null; paddle_status?: string | null; paddle_subscription_id?: string | null };
type Help = { id: string; user_id: string; project_id: string | null; phone: string | null; message: string | null; status: string; created_at: string };
type Proj = { id: string; name: string; slug: string | null; published: boolean; owner: string; kind: string; updated_at: string; created_at?: string; archived_at?: string | null };
type Log = { user_id: string; delta: number; reason: string; created_at: string };
type Sup = { id: number; user_id: string; sender: 'user' | 'admin'; body: string; attachment?: string | null; created_at: string; seen_by_admin: boolean };
type Tab = 'survey' | 'overview' | 'users' | 'payments' | 'support' | 'help' | 'projects' | 'broadcast' | 'coupons' | 'links' | 'log' | 'domains' | 'lessons' | 'costs' | 'pricing' | 'roles' | 'perf' | 'ops' | 'abuse';
// What each admin role sees. Owners see everything; the server enforces the sensitive actions too (schema_v26).
const ROLE_TABS: Record<AdminRole, Tab[] | null> = { owner: null, support: ['users', 'support', 'projects', 'help', 'ops', 'abuse'], finance: ['overview', 'payments', 'costs'] };
type Dom = { domain: string; user_id: string; project_id: string | null; price_egp: number; status: string; expires_at: string | null; created_at: string };
type ALog = { id: number; admin: string; action: string; target: string | null; detail: string | null; created_at: string };
type Canned = { id: number; title: string; body: string };
type Coupon = { code: string; kind: 'stars' | 'plan'; percent: number; stars: number; plan: string | null; days: number; max_uses: number | null; used: number; expires_at: string | null; active: boolean; note: string | null; created_at: string };
type CUse = { code: string; user_id: string; created_at: string };
type Ann = { id: number; title: string; body: string | null; link: string | null; cta: string | null; plan: string | null; active: boolean; starts_at: string; ends_at: string | null; created_at: string };
type LinkT = { code: string; label: string; target: string; scans: number; signups: number; last_scan: string | null; created_at: string };
const SITE = 'https://najm.theplanetco.com';
const ACT: Record<string, [string, string]> = { alert_limits: ['حدود التنبيه', 'Alert limits'], flag: ['مفتاح تشغيل', 'Feature switch'], release_build: ['تحرير بناء عالق', 'Stuck build released'], payment_approve: ['تفعيل دفعة', 'Payment approved'], payment_reject: ['رفض دفعة', 'Payment rejected'], grant_stars: ['منح نجوم', 'Stars granted'], set_plan: ['تغيير الباقة', 'Plan changed'], custom_plan: ['باقة خاصة', 'Custom plan'], suspend: ['إيقاف حساب', 'Suspended'], unsuspend: ['إعادة تفعيل حساب', 'Unsuspended'], edit_user: ['تعديل بيانات مشترك', 'User edited'], project_unpublish: ['إلغاء نشر مشروع', 'Project unpublished'], project_archive: ['أرشفة مشروع', 'Project archived'], project_restore: ['استرجاع مشروع', 'Project restored'], project_delete: ['حذف مشروع', 'Project deleted'], coupon_create: ['إنشاء قسيمة', 'Coupon created'], coupon_delete: ['حذف قسيمة', 'Coupon deleted'], announcement_create: ['نشر إعلان', 'Announcement'], broadcast: ['إشعار عام', 'Broadcast'], notify_segment: ['إشعار شريحة', 'Segment notification'], domain_activate: ['تفعيل نطاق', 'Domain activated'], domain_fail: ['تعذّر تسجيل نطاق', 'Domain failed'], set_role: ['تغيير صلاحية مسؤول', 'Admin role changed'], plans_override: ['تعديل أسعار الباقات', 'Plan prices changed'], delete_user: ['حذف حساب نهائياً', 'Account deleted'] };
const rnd = (n: number) => Array.from({ length: n }).map(() => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

const DAY = 86400000;
const days30 = () => Array.from({ length: 30 }).map((_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); return new Date(d.getTime() - (29 - i) * DAY); });
const eff = (p: Prof) => (p.plan !== 'free' && p.plan_expires_at && new Date(p.plan_expires_at) > new Date() ? p.plan : 'free');
// a running card (Paddle) subscription on an active paid plan
const card = (p: Prof) => eff(p) !== 'free' && !!p.paddle_subscription_id && ['active', 'trialing', 'past_due'].includes(p.paddle_status || '');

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
  const { PLANS, ready: plansReady } = usePlans();
  const [tab, setTab] = useState<Tab>('overview');
  // a link such as /admin?tab=abuse (from an alert) opens that section
  useEffect(() => { const k = new URLSearchParams(location.search).get('tab'); if (k && ['overview', 'users', 'payments', 'support', 'projects', 'ops', 'abuse', 'costs', 'log'].includes(k)) setTab(k as Tab); }, []);
  const [role, setRole] = useState<AdminRole>('owner'); const [me, setMe] = useState<string | null>(null);
  const [churn, setChurn] = useState<{ base: number; churned: number; rate: number | null } | null>(null);
  const [ins, setIns] = useState<{ funnel: { signed_up: number; built: number; published: number; paying: number }; cohorts: { week: string; users: number; active_after_7d: number }[]; features: { feature: string; stars: number; uses: number }[]; site_errors: { project: string; slug: string; errors: number; kinds: number }[] } | null>(null);
  const [file, setFile] = useState<File | null>(null); const [sending, setSending] = useState(false);
  const [pays, setPays] = useState<Pay[]>([]); const [users, setUsers] = useState<Prof[]>([]); const [emails, setEmails] = useState<Record<string, string>>({});
  const [help, setHelp] = useState<Help[]>([]); const [projs, setProjs] = useState<Proj[]>([]); const [logs, setLogs] = useState<Log[]>([]);
  const [sup, setSup] = useState<Sup[] | null>(null);
  const [ok, setOk] = useState<boolean | null>(null); const [loaded, setLoaded] = useState(false);
  const [q, setQ] = useState(''); const [planF, setPlanF] = useState('all'); const [sel, setSel] = useState<string | null>(null);
  const [thread, setThread] = useState<string | null>(null); const [reply, setReply] = useState('');
  const [bc, setBc] = useState({ title: '', body: '', link: '', plan: '' }); const [toast, setToast] = useState('');
  const [coupons, setCoupons] = useState<Coupon[]>([]); const [uses, setUses] = useState<CUse[]>([]); const [anns, setAnns] = useState<Ann[]>([]); const [links, setLinks] = useState<LinkT[]>([]);
  const [cf, setCf] = useState({ code: '', kind: 'stars', percent: '20', stars: '1000', plan: 'start', days: '30', max: '', exp: '', note: '' });
  const [af, setAf] = useState({ title: '', body: '', link: '', cta: '', plan: '', ends: '' });
  const [lf, setLf] = useState({ label: '', code: '', target: '/signup' });
  const [qr, setQr] = useState<{ code: string; url: string } | null>(null); const [openC, setOpenC] = useState<string | null>(null);
  const [ed, setEd] = useState<{ name: string; phone: string; company: string; credits: string } | null>(null);
  const [doms, setDoms] = useState<Dom[]>([]);
  const [alog, setAlog] = useState<ALog[]>([]); const [canned, setCanned] = useState<Canned[]>([]); const [cn, setCn] = useState<{ title: string; body: string } | null>(null);
  const [seg, setSeg] = useState<{ title: string; body: string; link: string } | null>(null);
  const [cp, setCp] = useState({ plan: 'pro', days: '30', stars: '' }); const [del, setDel] = useState(''); const [pq, setPq] = useState('');

  async function load() {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/admin'); return; }
    // select('*') keeps working before schema_v26 adds admin_role (missing role = owner, as the server treats it)
    const { data: prof } = await s.from('najm_profiles').select('*').eq('id', u.user.id).single();
    if (!prof?.is_admin) { setOk(false); return; } setOk(true);
    const myRole = (['owner', 'support', 'finance'].includes(prof.admin_role) ? prof.admin_role : 'owner') as AdminRole;
    setRole(myRole); setMe(u.user.id);
    if (myRole !== 'support') s.rpc('najm_admin_churn', { p_days: 30 }).then(({ data, error }) => setChurn(error ? null : (data as { base: number; churned: number; rate: number | null })));
    if (myRole !== 'support') s.rpc('najm_admin_insights', { p_days: 30 }).then(({ data, error }) => setIns(error ? null : (data as typeof ins)));
    const since = new Date(Date.now() - 31 * DAY).toISOString();
    const [a, b, c, d, e, f, g, h, i, j, k, l1, l2, l3] = await Promise.all([
      s.from('najm_payments').select('*').order('created_at', { ascending: false }).limit(500),
      s.from('najm_profiles').select('*').order('created_at', { ascending: false }).limit(2000),
      s.from('najm_help_requests').select('*').order('created_at', { ascending: false }).limit(300),
      s.from('najm_projects').select('id,name,slug,published,owner,kind,updated_at,created_at,archived_at').order('updated_at', { ascending: false }).limit(2000),
      s.from('najm_credit_log').select('user_id,delta,reason,created_at').gte('created_at', since).limit(5000),
      s.rpc('najm_admin_users_v5'),
      s.from('najm_support').select('id,user_id,sender,body,attachment,created_at,seen_by_admin').order('id').limit(3000),
      s.from('najm_coupons').select('*').order('created_at', { ascending: false }).limit(500),
      s.from('najm_coupon_uses').select('*').order('created_at', { ascending: false }).limit(3000),
      s.from('najm_announcements').select('*').order('id', { ascending: false }).limit(100),
      s.from('najm_links').select('*').order('created_at', { ascending: false }).limit(300),
      s.from('najm_admin_log').select('*').order('id', { ascending: false }).limit(400),
      s.from('najm_canned').select('id,title,body').order('id').limit(60),
      s.from('najm_domains').select('*').order('created_at', { ascending: false }).limit(300),
    ]);
    setDoms((l3.data as Dom[]) || []);
    setAlog((l1.data as ALog[]) || []); setCanned((l2.data as Canned[]) || []);
    setCoupons((h.data as Coupon[]) || []); setUses((i.data as CUse[]) || []); setAnns((j.data as Ann[]) || []); setLinks((k.data as LinkT[]) || []);
    // an unpaid Paymob checkout is not a payment to review; paid ones arrive already approved
    setPays((a.data || []).filter((x: { method?: string; status?: string }) => x.method !== 'paymob' || x.status === 'approved')); setUsers((b.data as Prof[]) || []); setHelp(c.data || []); setProjs((d.data as Proj[]) || []); setLogs((e.data as Log[]) || []);
    setEmails(Object.fromEntries(((f.data as { id: string; email: string }[]) || []).map((x) => [x.id, x.email])));
    setSup(g.error ? null : (g.data as Sup[])); setLoaded(true);
  }
  useEffect(() => { load(); const iv = setInterval(load, 20000); return () => clearInterval(iv); }, []); // eslint-disable-line
  useEffect(() => { setEd(null); setDel(''); }, [sel]);
  function flash(m: string) { setToast(m); setTimeout(() => setToast(''), 3000); }
  const canTab = (k: Tab) => { const allowed = ROLE_TABS[role]; return !allowed || allowed.includes(k); };
  const isOwner = role === 'owner';
  // a narrower role lands on its first section, never on one it cannot see
  useEffect(() => { if (!canTab(tab)) setTab((ROLE_TABS[role] || ['overview'])[0]); }, [role, tab]); // eslint-disable-line
  // every admin action is written to najm_admin_log (who, what, on whom)
  const logAct = (action: string, target?: string | null, detail?: string | null) => { sb().from('najm_admin_log').insert({ action, target: target || null, detail: detail ? String(detail).slice(0, 300) : null }).then(() => {}); };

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
      // card payments (Paddle) are charged in USD; the amount column holds dollars for them
      usdMonth: approved.filter((p) => p.method === 'paddle').filter((p) => new Date(p.reviewed_at || p.created_at) >= monthStart).reduce((a, p) => a + Number(p.amount_egp), 0),
      usdAll: approved.filter((p) => p.method === 'paddle').reduce((a, p) => a + Number(p.amount_egp), 0),
      projects: projs.length, published: projs.filter((p) => p.published).length,
      builds7: builds.filter((l) => now - +new Date(l.created_at) < 7 * DAY).length,
      credits30: -logs.filter((l) => l.delta < 0).reduce((a, l) => a + l.delta, 0),
      conv: users.length ? Math.round((users.filter((u) => eff(u) !== 'free').length / users.length) * 100) : 0,
      signups: D.map((d) => users.filter((u) => inDay(u.created_at, d)).length),
      revenue: D.map((d) => approved.filter((p) => p.method !== 'paddle' && inDay(p.reviewed_at || p.created_at, d)).reduce((a, p) => a + p.amount_egp, 0)),
      buildsD: D.map((d) => builds.filter((l) => inDay(l.created_at, d)).length),
      byPlan, models,
      // monthly value of subscriptions active right now: card subscribers at their Paddle USD price, everyone else at the current transfer list price (EGP)
      mrr: users.filter((u) => !card(u)).reduce((x, u) => x + (PLANS.find((p) => p.id === eff(u))?.price || 0), 0),
      mrrUsd: users.filter(card).reduce((x, u) => x + (PADDLE_USD[eff(u)] || 0), 0),
      cardSubs: users.filter((u) => eff(u) !== 'free' && card(u)).length,
      lapsed30: users.filter((u) => u.plan !== 'free' && u.plan_expires_at && +new Date(u.plan_expires_at) < now && now - +new Date(u.plan_expires_at) < 30 * DAY).length,
      spend: Object.entries(logs.filter((l) => l.delta < 0).reduce((x, l) => { x[l.user_id] = (x[l.user_id] || 0) - l.delta; return x; }, {} as Record<string, number>)).sort((x, y) => y[1] - x[1]).slice(0, 8),
      kinds: projs.reduce((a, p) => { a[p.kind || 'website'] = (a[p.kind || 'website'] || 0) + 1; return a; }, {} as Record<string, number>),
    };
  }, [users, pays, projs, logs, D, PLANS]);

  const userOf = (id: string) => users.find((u) => u.id === id);
  const nameOf = (id: string) => userOf(id)?.full_name || emails[id] || id.slice(0, 8);
  const nowT = Date.now();
  const SEGS: Record<string, { ar: string; en: string; f: (u: Prof) => boolean }> = {
    expiring: { ar: 'تنتهي خلال 7 أيام', en: 'Expiring in 7d', f: (u) => eff(u) !== 'free' && +new Date(u.plan_expires_at!) - nowT < 7 * DAY },
    expired: { ar: 'انتهت باقتهم', en: 'Plan expired', f: (u) => u.plan !== 'free' && eff(u) === 'free' },
    inactive: { ar: 'غير نشطين 30 يوماً', en: 'Inactive 30d', f: (u) => nowT - +new Date(u.last_seen_at || u.created_at) > 30 * DAY },
    lowstars: { ar: 'رصيد أقل من 400', en: 'Under 400 stars', f: (u) => eff(u) !== 'free' && u.credits < 400 },
    noproject: { ar: 'بلا مشروع', en: 'No project', f: (u) => !projs.some((p) => p.owner === u.id) },
  };
  const filtered = users.filter((u) => (planF === 'all' || eff(u) === planF || (planF === 'suspended' && u.suspended) || !!SEGS[planF]?.f(u)) && (!q || [u.full_name, u.phone, emails[u.id], u.company].some((x) => x && x.toLowerCase().includes(q.toLowerCase()))));

  async function review(p: Pay, approve: boolean) {
    if (!plansReady) { flash(t('لحظة، يجري تحميل أسعار الباقات.', 'One moment, plan prices are loading.')); return; } // stars come from the current plan prices
    const credits = p.plan === 'wa' || p.plan === 'pack' || p.plan === 'domain' ? 0 : PLANS.find((x) => x.id === p.plan)?.credits || 0;
    const { error } = await sb().rpc('najm_review_payment', { p_id: p.id, p_approve: approve, p_credits: credits });
    if (!error) fetch('/api/billing/notify', { method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true, body: JSON.stringify({ kind: 'reviewed', ids: [p.id] }) }).catch(() => {}); // email + WhatsApp to the customer
    if (!error) logAct(approve ? 'payment_approve' : 'payment_reject', p.user_id, `${p.plan} ${payAmount(p)} ${p.method}`);
    flash(error ? errMsg(error) : approve ? t('تم التفعيل', 'Approved') : t('رُفضت الدفعة', 'Rejected')); load();
  }
  async function receipt(path: string) { const { data } = await sb().storage.from('najm-receipts').createSignedUrl(path, 300); if (data?.signedUrl) window.open(data.signedUrl, '_blank'); }
  async function grant(u: Prof, n: number) { if (!n) return; const { error } = await sb().rpc('najm_admin_grant', { p_user: u.id, p_credits: n }); if (!error) logAct('grant_stars', u.id, String(n)); flash(error ? errMsg(error) : t(`أُضيفت ${n} نجمة`, `Added ${n} stars`)); load(); }
  async function setPlan(u: Prof, plan: string, daysN: number) {
    const credits = PLANS.find((x) => x.id === plan)?.credits || 0;
    const { error } = await sb().rpc('najm_admin_set_plan', { p_user: u.id, p_plan: plan, p_days: daysN, p_credits: plan === 'free' ? 0 : credits });
    if (!error) logAct('set_plan', u.id, `${plan} ${daysN}d`);
    flash(error ? errMsg(error) : t('تم تحديث الباقة', 'Plan updated')); load();
  }
  async function suspend(u: Prof, on: boolean) {
    const { error } = await sb().rpc('najm_admin_suspend', { p_user: u.id, p_on: on });
    if (!error) logAct(on ? 'suspend' : 'unsuspend', u.id);
    flash(error ? errMsg(error) : on ? t('أُوقف الحساب', 'Suspended') : t('أُعيد تفعيل الحساب', 'Restored')); load();
  }
  async function closeHelp(h: Help) { await sb().from('najm_help_requests').update({ status: 'done' }).eq('id', h.id); load(); }
  async function sendReply() {
    if (!thread || (!reply.trim() && !file) || sending) return;
    setSending(true);
    let attachment: string | null = null;
    if (file) {
      // same path as customer uploads: a one-time signed URL in the admin's own folder of najm-uploads (allowed file types only)
      if (file.size > 20 * 1024 * 1024) { setSending(false); flash(t('الحد الأقصى لحجم الملف 20 ميغابايت.', 'Files up to 20 MB.')); return; }
      const r = await fetch('/api/upload-url', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId: 'support', name: file.name }) });
      const j = (await r.json().catch(() => ({}))) as { path?: string; token?: string; publicUrl?: string; error?: string };
      if (!r.ok || !j.path || !j.token || !j.publicUrl) { setSending(false); flash(j.error === 'TYPE' ? t('نوع الملف غير مسموح.', 'This file type is not allowed.') : t('تعذّر رفع الملف.', 'Could not upload the file.')); return; }
      const up = await sb().storage.from('najm-uploads').uploadToSignedUrl(j.path, j.token, file, { contentType: file.type || 'application/octet-stream' });
      if (up.error) { setSending(false); flash(t('تعذّر رفع الملف.', 'Could not upload the file.')); return; }
      attachment = j.publicUrl;
    }
    const body = reply.trim() || (file ? t('مرفق: ', 'Attachment: ') + file.name : '');
    const { error } = await sb().from('najm_support').insert({ user_id: thread, sender: 'admin', body, attachment });
    setSending(false);
    if (!error) { setReply(''); setFile(null); load(); } else flash(error.message);
  }
  useEffect(() => {
    if (!thread || !sup) return;
    if (sup.some((m) => m.user_id === thread && m.sender === 'user' && !m.seen_by_admin)) sb().from('najm_support').update({ seen_by_admin: true }).eq('user_id', thread).eq('sender', 'user').then(() => load());
  }, [thread, sup]); // eslint-disable-line
  async function broadcast() {
    const { data, error } = await sb().rpc('najm_admin_broadcast', { p_title: bc.title, p_body: bc.body, p_link: bc.link, p_plan: bc.plan || null });
    flash(error ? t('تعمل هذه الميزة بعد تحديث قاعدة البيانات', 'Needs the database update') : t(`انبعت لـ ${data} مستخدم`, `Sent to ${data} users`)); if (!error) { logAct('broadcast', bc.plan || 'all', bc.title); setBc({ title: '', body: '', link: '', plan: '' }); }
  }
  async function notifySeg() {
    if (!seg || !seg.title.trim() || !filtered.length) return;
    const { data, error } = await sb().rpc('najm_admin_notify_users', { p_users: filtered.map((u) => u.id), p_title: seg.title.trim(), p_body: seg.body.trim(), p_link: seg.link.trim() || null });
    flash(error ? error.message : t(`أُرسل الإشعار. عدد المستلمين: ${data}`, `Sent to ${data} users`)); if (!error) { setSeg(null); load(); }
  }
  async function domAct(d: Dom, action: 'activate' | 'fail') {
    const { error } = await sb().rpc('najm_admin_domain', { p_domain: d.domain, p_action: action });
    flash(error ? error.message : action === 'activate' ? t('فُعّل النطاق وأُبلغ العميل', 'Domain activated, customer notified') : t('سُجّل التعذّر وأُبلغ العميل', 'Marked failed, customer notified')); load();
  }
  async function addCanned() {
    if (!cn || !cn.title.trim() || !cn.body.trim()) return;
    const { error } = await sb().from('najm_canned').insert({ title: cn.title.trim(), body: cn.body.trim() });
    flash(error ? error.message : t('حُفظ الرد الجاهز', 'Saved reply added')); if (!error) { setCn(null); load(); }
  }
  async function rmCanned(c: Canned) { const { error } = await sb().from('najm_canned').delete().eq('id', c.id); if (error) flash(error.message); load(); }
  const needDb = t('تعمل هذه الميزة بعد تحديث قاعدة البيانات', 'Needs the database update');
  // server errors from the role checks and the delete guard, in words an admin can act on
  function errMsg(e: { message?: string } | null | undefined): string {
    const m = e?.message || '';
    if (/forbidden/.test(m)) return t('صلاحيتك لا تسمح بهذا الإجراء.', 'Your role does not allow this action.');
    if (/LIMIT/.test(m)) return t('يستطيع الدعم الفني إضافة حتى 5,000 نجمة في المرة.', 'Support can add up to 5,000 stars at a time.');
    if (/CONFIRM_MISMATCH/.test(m)) return t('البريد المكتوب لا يطابق بريد المشترك.', 'The typed email does not match.');
    if (/PENDING_PAYMENTS/.test(m)) return t('للمشترك دفعات بانتظار المراجعة. راجعها أولاً ثم احذف الحساب.', 'This user has payments waiting for review. Review them first.');
    if (/ACTIVE_CARD_SUBSCRIPTION/.test(m)) return t('للمشترك اشتراك بالبطاقة ما زال يتجدد. ألغه من Paddle أولاً حتى لا يُخصم منه بعد الحذف.', 'This user has a card subscription that still renews. Cancel it in Paddle first.');
    if (/SHARED_ACCOUNT/.test(m)) return t('هذا الحساب مستخدم في تطبيق آخر على قاعدة البيانات نفسها، فلا يُحذف من هنا. أوقفه بدلاً من الحذف.', 'This account is used by another app on the same database, so it cannot be deleted here. Suspend it instead.');
    if (/IS_ADMIN|SELF/.test(m)) return t('لا يمكن حذف حساب مسؤول من هنا.', 'An admin account cannot be deleted here.');
    if (/does not exist|Could not find|PGRST202/.test(m)) return needDb;
    return m || needDb;
  }
  async function saveUser(u: Prof) {
    if (!ed) return;
    const c = parseInt(ed.credits, 10);
    // only owners change the balance; other roles send no balance so a concurrent spend is never overwritten
    const sendC = role === 'owner' && Number.isFinite(c) ? c : null;
    const { error } = await sb().rpc('najm_admin_update_user', { p_user: u.id, p_name: ed.name, p_phone: ed.phone, p_company: ed.company, p_credits: sendC });
    flash(error ? errMsg(error) : t('حُفظت البيانات', 'Saved')); if (!error) { logAct('edit_user', u.id, sendC !== null ? `stars=${sendC}` : null); setEd(null); load(); }
  }
  async function customPlan(u: Prof) {
    const d = Math.max(1, parseInt(cp.days, 10) || 30); const st = cp.stars === '' ? PLANS.find((x) => x.id === cp.plan)?.credits || 0 : Math.max(0, parseInt(cp.stars, 10) || 0);
    const { error } = await sb().rpc('najm_admin_set_plan', { p_user: u.id, p_plan: cp.plan, p_days: d, p_credits: st });
    if (!error) logAct('custom_plan', u.id, `${cp.plan} ${d}d ${st} stars`);
    flash(error ? errMsg(error) : t(`فُعّلت الباقة ${d} يوماً مع ${st} نجمة`, `Plan active for ${d} days with ${st} stars`)); load();
  }
  async function delUser(u: Prof) {
    // the server checks the typed email again, refuses accounts it must not delete, and logs the deletion itself
    if (!confirm(t('حذف الحساب وكل مشاريعه نهائياً؟ لا يمكن التراجع عن ذلك.', 'Delete the account and all its projects forever? This cannot be undone.'))) return;
    const { error } = await sb().rpc('najm_admin_delete_user', { p_user: u.id, p_confirm: del.trim() });
    flash(error ? errMsg(error) : t('حُذف الحساب نهائياً', 'Account deleted')); if (!error) { setSel(null); setDel(''); load(); }
  }
  async function projAct(p: Proj, action: 'unpublish' | 'archive' | 'restore' | 'delete') {
    const { error } = await sb().rpc('najm_admin_project', { p_id: p.id, p_action: action });
    flash(error ? errMsg(error) : t('تم', 'Done')); if (!error) { logAct('project_' + action, p.owner, p.name); load(); }
  }
  async function addCoupon() {
    const code = (cf.code.trim() || 'NAJM-' + rnd(6)).toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const { error } = await sb().from('najm_coupons').insert({ code, kind: cf.kind === 'plan' ? 'plan' : 'stars', percent: cf.kind === 'discount' ? Math.min(90, Math.max(1, parseInt(cf.percent, 10) || 0)) : 0, stars: cf.kind === 'discount' ? 0 : Math.max(0, parseInt(cf.stars, 10) || 0), plan: cf.kind === 'plan' ? cf.plan : null, days: Math.max(1, parseInt(cf.days, 10) || 30), max_uses: cf.max ? Math.max(1, parseInt(cf.max, 10) || 1) : null, expires_at: cf.exp ? new Date(cf.exp + 'T23:59:59').toISOString() : null, note: cf.note || null });
    flash(error ? (error.code === '23505' ? t('هذا الرمز مستخدم من قبل', 'Code already exists') : error.message) : t(`أُنشئت القسيمة ${code}`, `Coupon ${code} created`)); if (!error) { logAct('coupon_create', code, cf.kind); setCf({ ...cf, code: '', note: '' }); load(); }
  }
  async function setCoupon(c: Coupon, active: boolean) { const { error } = await sb().from('najm_coupons').update({ active }).eq('code', c.code); if (error) flash(error.message); load(); }
  async function rmCoupon(c: Coupon) { const { error } = await sb().from('najm_coupons').delete().eq('code', c.code); if (!error) logAct('coupon_delete', c.code); flash(error ? error.message : t('حُذفت القسيمة', 'Coupon deleted')); load(); }
  async function addAnn() {
    const { error } = await sb().from('najm_announcements').insert({ title: af.title.trim(), body: af.body || null, link: af.link || null, cta: af.cta || null, plan: af.plan || null, ends_at: af.ends ? new Date(af.ends + 'T23:59:59').toISOString() : null });
    flash(error ? error.message : t('نُشر الإعلان', 'Announcement published')); if (!error) { logAct('announcement_create', null, af.title); setAf({ title: '', body: '', link: '', cta: '', plan: '', ends: '' }); load(); }
  }
  async function setAnn(a: Ann, active: boolean) { const { error } = await sb().from('najm_announcements').update({ active }).eq('id', a.id); if (error) flash(error.message); load(); }
  async function rmAnn(a: Ann) { const { error } = await sb().from('najm_announcements').delete().eq('id', a.id); if (error) flash(error.message); load(); }
  async function addLink() {
    const code = (lf.code.trim() || rnd(6)).toLowerCase().replace(/[^a-z0-9-]/g, '');
    const { error } = await sb().from('najm_links').insert({ code, label: lf.label.trim(), target: lf.target.trim() || '/' });
    flash(error ? (error.code === '23505' ? t('هذا الرمز مستخدم من قبل', 'Code already exists') : error.message) : t('أُنشئ الرابط', 'Link created')); if (!error) { setLf({ label: '', code: '', target: '/signup' }); load(); }
  }
  async function rmLink(l: LinkT) { const { error } = await sb().from('najm_links').delete().eq('code', l.code); if (error) flash(error.message); load(); }
  async function showQr(l: LinkT) { const url = await QRCode.toDataURL(`${SITE}/go/${l.code}`, { width: 720, margin: 2, color: { dark: '#1A0B3D', light: '#FFFFFF' } }); setQr({ code: l.code, url }); }
  const copy = (x: string) => { navigator.clipboard?.writeText(x).then(() => flash(t('نُسخ', 'Copied'))).catch(() => {}); };
  function exportCsv() {
    const rows = [['name', 'email', 'phone', 'plan', 'credits', 'projects', 'joined'], ...filtered.map((u) => [u.full_name || '', emails[u.id] || '', u.phone || '', eff(u), String(u.credits), String(projs.filter((p) => p.owner === u.id).length), u.created_at.slice(0, 10)])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' })); a.download = 'najm-users.csv'; a.click();
  }

  if (ok === false) return (<><Header minimal /><main className="wrap"><div className="card empty" style={{ marginTop: 40 }}><h3>{t('هذه الصفحة مخصّصة لإدارة نجم', 'Admins only')}</h3></div></main></>);
  const su = sel ? userOf(sel) : null;
  const threads = sup ? [...new Set(sup.map((m) => m.user_id))].map((id) => { const ms = sup.filter((m) => m.user_id === id); return { id, last: ms[ms.length - 1], unread: ms.filter((m) => m.sender === 'user' && !m.seen_by_admin).length }; }).sort((a, b) => +new Date(b.last.created_at) - +new Date(a.last.created_at)) : [];
  type NavI = [Tab, string, Parameters<typeof Ico>[0]['d'], number?];
  const NAV_ALL: [string, NavI[]][] = [
    [t('المتابعة', 'Monitor'), [['overview', t('نظرة عامة', 'Overview'), 'bolt'], ['payments', t('المدفوعات', 'Payments'), 'card', pendingPays], ['costs', t('الكلفة والهامش', 'Cost & margin'), 'card'], ['support', t('الدعم', 'Support'), 'chat', supThreads], ['log', t('سجل الإجراءات', 'Action log'), 'folder'], ['lessons', t('تعلّم نجم', 'Learning'), 'bolt'], ['perf', t('أداء قاعدة البيانات', 'Database speed'), 'gear'], ['ops', t('التشغيل', 'Operations'), 'bolt'], ['abuse', t('بلاغات الإساءة', 'Abuse reports'), 'shield']]],
    [t('الإدارة', 'Manage'), [['users', t('المشتركون', 'Subscribers'), 'user'], ['projects', t('المشاريع', 'Projects'), 'folder'], ['domains', t('النطاقات', 'Domains'), 'share', doms.filter((d) => d.status === 'paid').length], ...((help.length ? [['help', t('طلبات سابقة', 'Old requests'), 'help', newHelp]] : []) as NavI[]), ['pricing', t('أسعار الباقات', 'Plan prices'), 'gear'], ['roles', t('صلاحيات المسؤولين', 'Admin roles'), 'shield']]],
    [t('النمو', 'Growth'), [['coupons', t('القسائم والعروض', 'Coupons & offers'), 'gift'], ['links', t('روابط QR', 'QR links'), 'share'], ['broadcast', t('الإعلانات', 'Announcements'), 'bell'], ['survey', t('أسئلة الترحيب', 'Welcome answers'), 'user']]],
  ];
  const NAV = NAV_ALL.map(([g, items]) => [g, items.filter(([k]) => canTab(k))] as [string, NavI[]]).filter(([, items]) => items.length);
  const activeAnn = anns.filter((a) => a.active && (!a.ends_at || new Date(a.ends_at) > new Date())).length;

  return (
    <>
      <Header minimal />
      <main className="ad">
        <aside className="ad-side">
          <div className="ad-brand"><span className="eyebrow">Najm Admin</span><b>{t('لوحة الإدارة', 'Console')}</b>{!isOwner && <small className="muted">{t('صلاحيتك: ', 'Your role: ')}{t(...ROLE_LABEL[role])}</small>}</div>
          {NAV.map(([g, items]) => <div key={g} className="ad-grp"><span>{g}</span>{items.map(([k, l, ic, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Ico d={ic} s={17} /> {l}{!!n && <b className="ad-n">{n}</b>}</button>)}</div>)}
          {notif === 'default' && <button className="ad-notif" onClick={() => Notification.requestPermission().then(setNotif)}><Ico d="bell" s={16} /> {t('فعّل إشعارات المتصفح', 'Enable notifications')}</button>}
        </aside>
        <section className="ad-main">
          {pendingCount > 0 && <div className="card admin-alert"><b>{t(`بانتظارك: ${pendingPays} دفعة، ${supThreads} محادثة دعم، ${newHelp} طلب`, `Waiting: ${pendingPays} payments, ${supThreads} support chats, ${newHelp} requests`)}</b></div>}

          {tab === 'overview' && (
            <>
              <div className="ad-kpis">
                {[[t('المشتركون', 'Users'), stats.users, `+${stats.new7} ${t('هذا الأسبوع', 'this week')}`], [t('مشتركون بباقات مدفوعة', 'Paying'), stats.paying, `${stats.conv}% ${t('تحويل', 'conversion')}`], [t('دخل التحويلات هذا الشهر', 'Transfers this month'), stats.revenueMonth.toLocaleString('en-US') + ' EGP', `${t('الإجمالي', 'All time')} ${stats.revenueAll.toLocaleString('en-US')} EGP`], [t('دخل البطاقات هذا الشهر', 'Card revenue this month'), '$' + stats.usdMonth.toLocaleString('en-US', { maximumFractionDigits: 2 }), `${t('الإجمالي', 'All time')} $${stats.usdAll.toLocaleString('en-US', { maximumFractionDigits: 2 })}`], [t('قيمة الاشتراكات الفعّالة شهرياً', 'Active subscriptions / month'), stats.mrr.toLocaleString('en-US') + ' EGP' + (stats.mrrUsd ? ' + $' + stats.mrrUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) : ''), stats.cardSubs ? t(`التحويل بسعر القائمة الحالي، و${stats.cardSubs} اشتراك بالبطاقة بالدولار`, `transfers at current list price, ${stats.cardSubs} card subscriptions in USD`) : t('بسعر القائمة للباقات السارية الآن', 'list price of plans active now')], [t('باقات انتهت ولم تُجدَّد', 'Lapsed, not renewed'), stats.lapsed30, `${stats.lapsed30 + stats.paying ? Math.round((stats.lapsed30 / (stats.lapsed30 + stats.paying)) * 100) : 0}% ${t('خلال 30 يوماً', 'in 30 days')}`], [t('معدل الإلغاء الشهري', 'Monthly churn'), churn ? (churn.rate ?? 0) + '%' : '—', churn ? t(`لم يجدّد ${churn.churned} من أصل ${churn.base} من المشتركين الدافعين خلال 30 يوماً`, `${churn.churned} of ${churn.base} paying subscribers did not renew in 30 days`) : t('يظهر بعد تحديث قاعدة البيانات', 'shown after the database update')], [t('نشطين 7 أيام', 'Active 7d'), stats.active7, `${stats.new30} ${t('جديد خلال 30 يوماً', 'new in 30d')}`],
                  [t('المشاريع', 'Projects'), stats.projects, `${stats.published} ${t('منشور', 'live')}`], [t('البناء والتعديل خلال 7 أيام', 'Builds 7d'), stats.builds7, `${stats.credits30.toLocaleString('en-US')} ${t('نجمة في 30 يوماً', 'stars in 30d')}`], [t('باقات تنتهي قريباً', 'Expiring 7d'), stats.expiring7, t('تابعهم للتجديد', 'follow up to renew')], [t('بانتظارك', 'Waiting'), pendingCount, t('دفعات ودعم وطلبات', 'payments, support, requests')],
                  [t('القسائم المستخدمة', 'Coupons redeemed'), uses.length, `${coupons.filter((c) => c.active).length} ${t('قسيمة فعّالة', 'active')}`], [t('مسح روابط QR', 'QR scans'), links.reduce((a, l) => a + l.scans, 0), `${links.reduce((a, l) => a + l.signups, 0)} ${t('تسجيلاً منها', 'signups')}`], [t('إعلانات ظاهرة الآن', 'Live announcements'), activeAnn, t('تظهر أعلى صفحات الموقع', 'shown at the top of the site')]].map(([l, v, s]) => (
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
              <div className="card"><div className="ad-ch-h"><b>{t('الأكثر استهلاكاً للنجوم', 'Top star usage')}</b><span className="muted">30 {t('يوم', 'days')}</span></div>
                <div className="ad-bars">{stats.spend.map(([id, v]) => <div key={id}><span>{nameOf(id)}</span><i style={{ width: (v / stats.spend[0][1]) * 100 + '%', background: '#FCBB00' }} /><b>{v.toLocaleString('en-US')}</b></div>)}{!stats.spend.length && <p className="muted">{t('لا توجد بيانات بعد', 'No data yet')}</p>}</div></div>
              {ins && <div className="card"><div className="ad-ch-h"><b>{t('رحلة المشتركين الجدد', 'New user journey')}</b><span className="muted">30 {t('يوم', 'days')}</span></div>
                <div className="ad-bars">{([[t('سجّلوا', 'Signed up'), ins.funnel.signed_up], [t('بنوا مشروعاً', 'Built a project'), ins.funnel.built], [t('نشروا', 'Published'), ins.funnel.published], [t('اشتركوا بباقة', 'Paying'), ins.funnel.paying]] as [string, number][]).map(([k, v]) => <div key={k}><span>{k}</span><i style={{ width: (ins.funnel.signed_up ? (v / ins.funnel.signed_up) * 100 : 0) + '%', background: '#7C4DFF' }} /><b>{v} {ins.funnel.signed_up ? `· ${Math.round((v / ins.funnel.signed_up) * 100)}%` : ''}</b></div>)}</div>
                <div className="ad-ch-h" style={{ marginTop: 12 }}><b>{t('بقوا نشطين بعد أسبوع', 'Still active after a week')}</b></div>
                <div className="ad-bars">{ins.cohorts.map((c) => <div key={c.week}><span dir="ltr">{c.week}</span><i style={{ width: (c.users ? (c.active_after_7d / c.users) * 100 : 0) + '%', background: '#12B886' }} /><b>{c.active_after_7d}/{c.users}</b></div>)}</div>
              </div>}
              {ins && <div className="card"><div className="ad-ch-h"><b>{t('النجوم حسب الميزة', 'Stars by feature')}</b><span className="muted">30 {t('يوم', 'days')}</span></div>
                <div className="ad-bars">{ins.features.slice(0, 10).map((f) => <div key={f.feature}><span>{f.feature || '—'}</span><i style={{ width: (f.stars / (ins.features[0]?.stars || 1)) * 100 + '%', background: '#FCBB00' }} /><b>{Number(f.stars).toLocaleString('en-US')} · {f.uses}×</b></div>)}</div>
                {ins.site_errors.length > 0 && <><div className="ad-ch-h" style={{ marginTop: 12 }}><b>{t('مواقع منشورة فيها أخطاء', 'Published sites with errors')}</b></div>
                  <div className="ad-bars">{ins.site_errors.map((e) => <div key={e.slug}><span>{e.project}</span><i style={{ width: (e.errors / (ins.site_errors[0]?.errors || 1)) * 100 + '%', background: '#E5484D' }} /><b>{e.errors} · {e.kinds}</b></div>)}</div></>}
              </div>}
              <div className="card ad-recent"><div className="ad-ch-h"><b>{t('آخر المشتركين', 'Latest subscribers')}</b><button className="ab-link" onClick={() => setTab('users')}>{t('كلهم', 'All')}</button></div>
                {users.slice(0, 6).map((u) => <button key={u.id} className="ad-urow" onClick={() => { setSel(u.id); setTab('users'); }}><span className="ab-av">{u.avatar_url ? <img src={u.avatar_url} alt="" /> : <span>{(u.full_name || emails[u.id] || '?').slice(0, 1).toUpperCase()}</span>}</span><span><b>{u.full_name || emails[u.id]}</b><small className="muted">{emails[u.id]}</small></span><em className={'pill ' + eff(u)}>{eff(u)}</em><small className="muted">{new Date(u.created_at).toLocaleDateString('en-GB')}</small></button>)}
              </div>
            </>
          )}

          {tab === 'users' && <AdminAgencies />}
          {tab === 'users' && (
            <div className="card">
              <div className="ad-tools">
                <input className="input" placeholder={t('ابحث بالاسم، الإيميل، الرقم…', 'Search name, email, phone…')} value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="ad-filt">{['all', 'free', 'start', 'pro', 'business', 'suspended'].map((k) => <button key={k} className={planF === k ? 'on' : ''} onClick={() => setPlanF(k)}>{k === 'all' ? t('الكل', 'All') : k === 'suspended' ? t('موقوف', 'Suspended') : t(PLANS.find((p) => p.id === k)!.ar, PLANS.find((p) => p.id === k)!.en)} <small>{k === 'all' ? users.length : k === 'suspended' ? users.filter((u) => u.suspended).length : stats.byPlan[k] || 0}</small></button>)}</div>
                <button className="btn btn-ghost sm" onClick={exportCsv}>CSV</button>
              </div>
              <div className="ad-seg">
                <span className="muted">{t('شرائح', 'Segments')}</span>
                <div className="ad-filt">{Object.entries(SEGS).map(([k, v]) => <button key={k} className={planF === k ? 'on' : ''} onClick={() => setPlanF(planF === k ? 'all' : k)}>{t(v.ar, v.en)} <small>{users.filter(v.f).length}</small></button>)}</div>
                <button className="btn btn-dark sm" disabled={!filtered.length} onClick={() => setSeg(seg ? null : { title: '', body: '', link: planF === 'expiring' || planF === 'expired' ? '/billing' : planF === 'lowstars' ? '/billing?mode=pack' : '' })}>{t(`إرسال إشعار (${filtered.length})`, `Send notification (${filtered.length})`)}</button>
              </div>
              {seg && (
                <div className="ad-segf">
                  <input className="input" dir="auto" placeholder={t('عنوان الإشعار', 'Notification title')} value={seg.title} onChange={(e) => setSeg({ ...seg, title: e.target.value })} />
                  <input className="input" dir="auto" placeholder={t('النص (اختياري)', 'Text (optional)')} value={seg.body} onChange={(e) => setSeg({ ...seg, body: e.target.value })} />
                  <input className="input" dir="ltr" placeholder="/billing" value={seg.link} onChange={(e) => setSeg({ ...seg, link: e.target.value })} />
                  <button className="btn btn-dark sm" disabled={!seg.title.trim()} onClick={notifySeg}>{t('إرسال إلى الجرس', 'Send to the bell')}</button>
                  <small className="muted">{t('يصل الإشعار إلى جرس الإشعارات داخل المنصة للمشتركين الظاهرين في القائمة الآن.', 'Goes to the in-app bell of the users listed now.')}</small>
                </div>
              )}
              <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('المشترك', 'Subscriber')}</th><th>{t('الواتساب', 'WhatsApp')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('النجوم', 'Stars')}</th><th>{t('المشاريع', 'Projects')}</th><th>{t('دفع', 'Paid')}</th><th>{t('انضم', 'Joined')}</th><th>{t('آخر ظهور', 'Last seen')}</th></tr></thead>
                <tbody>{filtered.map((u) => <tr key={u.id} className="ad-click" onClick={() => setSel(u.id)}><td><b>{u.full_name || '—'}</b>{u.is_admin && <em className="pill approved" style={{ marginInlineStart: 6 }}>admin</em>}{u.suspended && <em className="pill rejected" style={{ marginInlineStart: 6 }}>{t('موقوف', 'suspended')}</em>}<br /><span className="muted" dir="ltr">{emails[u.id]}</span></td><td dir="ltr">{u.phone}</td><td><span className={'pill ' + eff(u)}>{eff(u)}</span></td><td>{u.credits.toLocaleString('en-US')}</td><td>{projs.filter((p) => p.owner === u.id).length}</td><td>{pays.filter((p) => p.user_id === u.id && p.status === 'approved').reduce((a, p) => a + p.amount_egp, 0).toLocaleString('en-US')}</td><td>{new Date(u.created_at).toLocaleDateString('en-GB')}</td><td>{u.last_seen_at ? new Date(u.last_seen_at).toLocaleDateString('en-GB') : '—'}</td></tr>)}</tbody></table></div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('العميل', 'Client')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('الطريقة', 'Method')}</th><th>{t('المرجع', 'Ref')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
                <tbody>{pays.map((p) => { const u = userOf(p.user_id); return (
                  <tr key={p.id}><td>{new Date(p.created_at).toLocaleString('en-GB')}</td><td>{u?.full_name}<br /><span className="muted">{emails[p.user_id]}<br />{u?.phone}</span></td><td>{p.plan === 'domain' ? <span dir="ltr">{(p as Pay & { domain?: string }).domain || 'domain'}</span> : p.plan === 'pack' ? t(`حزمة ${(p.stars || 0).toLocaleString('en-US')} نجمة`, `${p.stars || 0} star pack`) : p.plan}{(p.months || 1) > 1 && <><br /><em className="pill approved">{t('سنوي', 'Yearly')}</em></>}{p.coupon && <><br /><span className="muted" dir="ltr">{p.coupon}</span></>}</td><td dir="ltr">{payAmount(p)}</td><td>{p.method}</td><td dir="ltr">{p.reference}</td><td><span className={'pill ' + p.status}>{p.status}</span></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{p.receipt_path && <button className="btn btn-ghost sm" onClick={() => receipt(p.receipt_path!)}>{t('الإيصال', 'Receipt')}</button>}
                      {p.status === 'pending' && <><button className="btn btn-mint sm" onClick={() => review(p, true)}>{t('تفعيل', 'Approve')}</button><button className="btn btn-ghost sm" onClick={() => review(p, false)}>{t('ارفض', 'Reject')}</button></>}</td></tr>); })}</tbody></table>
            </div>
          )}

          {tab === 'support' && <IncidentsBox />}
          {tab === 'support' && <AdminSupportAccess />}
          {tab === 'support' && (
            sup === null ? <div className="card empty"><h3>{t('تعمل دردشة الدعم بعد تحديث قاعدة البيانات', 'Support chat goes live after the database update')}</h3></div> : (
              <div className="card ad-inbox">
                <div className="ad-threads">{threads.length === 0 && <p className="muted" style={{ padding: 16 }}>{t('لا توجد محادثات بعد', 'No conversations yet')}</p>}
                  {threads.map((th) => <button key={th.id} className={thread === th.id ? 'on' : ''} onClick={() => setThread(th.id)}><b>{nameOf(th.id)}</b><small className="muted">{th.last.body.slice(0, 60) || (th.last.attachment ? t('مرفق', 'Attachment') : '')}</small>{th.unread > 0 && <em className="ad-n">{th.unread}</em>}</button>)}</div>
                <div className="ad-conv">
                  {!thread ? <p className="muted" style={{ margin: 'auto' }}>{t('اختار محادثة', 'Pick a conversation')}</p> : (
                    <>
                      <div className="ad-conv-h"><b>{nameOf(thread)}</b><span className="muted" dir="ltr">{emails[thread]} · {userOf(thread)?.phone}</span><button className="ab-link" onClick={() => setSel(thread)}>{t('ملف المشترك', 'Profile')}</button></div>
                      <div className="ad-conv-b">{sup.filter((m) => m.user_id === thread).map((m) => <div key={m.id} className={'sc-msg ' + (m.sender === 'admin' ? 'user' : 'admin')} dir="auto">{m.body}<SupportAttach url={m.attachment} /><em>{new Date(m.created_at).toLocaleString('en-GB')}</em></div>)}</div>
                      <div className="ad-canned">
                        {canned.map((c) => <span key={c.id} className="ad-cn"><button type="button" onClick={() => setReply(c.body)} title={c.body}>{c.title}</button><button type="button" className="x" aria-label="delete" onClick={() => rmCanned(c)}>×</button></span>)}
                        <button type="button" className="ad-cn-add" onClick={() => setCn(cn ? null : { title: '', body: reply })}>{t('+ رد جاهز', '+ Saved reply')}</button>
                      </div>
                      {cn && <div className="ad-cnf"><input className="input" dir="auto" placeholder={t('اسم قصير للرد', 'Short name')} value={cn.title} onChange={(e) => setCn({ ...cn, title: e.target.value })} /><input className="input" dir="auto" placeholder={t('نص الرد', 'Reply text')} value={cn.body} onChange={(e) => setCn({ ...cn, body: e.target.value })} /><button type="button" className="btn btn-dark sm" disabled={!cn.title.trim() || !cn.body.trim()} onClick={addCanned}>{t('حفظ', 'Save')}</button></div>}
                      {file && <div className="ad-dact" style={{ padding: '0 10px' }}><span className="muted" dir="ltr" style={{ fontSize: 13 }}>{file.name}</span><button type="button" className="ab-link" onClick={() => setFile(null)}>{t('إزالة المرفق', 'Remove attachment')}</button></div>}
                      <form className="sc-input" onSubmit={(e) => { e.preventDefault(); sendReply(); }}>
                        <label title={t('إرفاق ملف', 'Attach a file')} aria-label={t('إرفاق ملف', 'Attach a file')} style={{ width: 44, height: 44, borderRadius: 14, border: '1px solid var(--line)', display: 'grid', placeItems: 'center', cursor: 'pointer', flex: 'none' }}>
                          <input type="file" hidden accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip" onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }} />
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M21.4 11.1l-9.2 9.2a6 6 0 01-8.5-8.5l9.2-9.2a4 4 0 015.7 5.7l-9.2 9.2a2 2 0 01-2.8-2.8l8.5-8.5" /></svg>
                        </label>
                        <input dir="auto" value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('اكتب ردك…', 'Write a reply…')} /><button disabled={sending || (!reply.trim() && !file)}>{sending ? '…' : '➤'}</button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            )
          )}

          {tab === 'domains' && (
            <div className="card" style={{ overflowX: 'auto' }}>
              <div className="ad-tools"><b>{t('طلبات النطاقات', 'Domain orders')}</b><span className="muted">{t('بعد تأكيد الدفع: سجّل النطاق من Vercel وأضفه إلى مشروع najm، ثم اضغط «تم الربط».', 'After payment: register the domain in Vercel, add it to the najm project, then press Connected.')}</span></div>
              {doms.length === 0 ? <p className="muted" style={{ padding: 12 }}>{t('لا توجد طلبات نطاقات بعد.', 'No domain orders yet.')}</p> : (
                <table className="table"><thead><tr><th>{t('النطاق', 'Domain')}</th><th>{t('العميل', 'Client')}</th><th>{t('المشروع', 'Project')}</th><th>{t('المدفوع', 'Paid')}</th><th>{t('الحالة', 'Status')}</th><th>{t('ينتهي', 'Expires')}</th><th></th></tr></thead>
                  <tbody>{doms.map((d) => <tr key={d.domain}><td dir="ltr"><b>{d.domain}</b></td><td><button className="ab-link" onClick={() => setSel(d.user_id)}>{nameOf(d.user_id)}</button></td><td>{projs.find((p) => p.id === d.project_id)?.name || '—'}</td><td>{d.price_egp.toLocaleString('en-US')} EGP</td><td><span className={'pill ' + (d.status === 'active' ? 'approved' : d.status === 'failed' ? 'rejected' : 'pending')}>{d.status === 'active' ? t('يعمل', 'Active') : d.status === 'failed' ? t('تعذّر', 'Failed') : t('بانتظار التسجيل', 'To register')}</span></td><td>{d.expires_at ? new Date(d.expires_at).toLocaleDateString('en-GB') : '—'}</td>
                    <td><div className="ad-dact">{d.status !== 'active' && <button className="btn btn-dark sm" onClick={() => domAct(d, 'activate')}>{t('تم الربط', 'Connected')}</button>}{d.status === 'paid' && <button className="btn btn-ghost sm" onClick={() => domAct(d, 'fail')}>{t('تعذّر التسجيل', 'Failed')}</button>}</div></td></tr>)}</tbody></table>)}
            </div>
          )}

          {tab === 'lessons' && <AdminLessons />}
          {tab === 'perf' && <SlowQueries />}
          {tab === 'ops' && <OpsBox owner={isOwner} />}
          {tab === 'abuse' && <AbuseBox />}
          {tab === 'costs' && <BuildStats />}
          {tab === 'costs' && <AiCosts onPick={isOwner || role === 'support' ? (id) => setSel(id) : undefined} />}
          {tab === 'pricing' && <PlanPricing onSaved={(m) => flash(m)} />}
          {tab === 'roles' && <AdminRoles me={me} onChanged={(m) => { flash(m); load(); }} admins={users.filter((u) => u.is_admin).map((u) => ({ id: u.id, name: u.full_name || emails[u.id] || u.id.slice(0, 8), email: emails[u.id] || '', role: (u.admin_role && u.admin_role in ROLE_LABEL ? u.admin_role : 'owner') as AdminRole }))} />}
          {tab === 'survey' && <AdminSurvey />}
          {tab === 'log' && (
            <div className="card" style={{ overflowX: 'auto' }}>
              <div className="ad-tools"><b>{t('سجل إجراءات الإدارة', 'Admin action log')}</b><span className="muted">{t('آخر 400 إجراء', 'Last 400 actions')}</span></div>
              {alog.length === 0 ? <p className="muted" style={{ padding: 12 }}>{t('لا توجد إجراءات مسجّلة بعد. يبدأ التسجيل من الآن.', 'No actions logged yet. Logging starts now.')}</p> : (
                <table className="table"><thead><tr><th>{t('الوقت', 'Time')}</th><th>{t('المسؤول', 'Admin')}</th><th>{t('الإجراء', 'Action')}</th><th>{t('على', 'Target')}</th><th>{t('تفاصيل', 'Details')}</th></tr></thead>
                  <tbody>{alog.map((l) => <tr key={l.id}><td>{new Date(l.created_at).toLocaleString('en-GB')}</td><td>{nameOf(l.admin)}</td><td>{ACT[l.action] ? t(ACT[l.action][0], ACT[l.action][1]) : l.action}</td><td>{l.target && /^[0-9a-f-]{36}$/.test(l.target) ? <button className="ab-link" onClick={() => setSel(l.target)}>{nameOf(l.target)}</button> : <span dir="ltr">{l.target || '—'}</span>}</td><td dir="auto">{l.detail || '—'}</td></tr>)}</tbody></table>)}
            </div>
          )}

          {tab === 'help' && (
            <div className="card" style={{ overflowX: 'auto' }}>
              <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('العميل', 'Client')}</th><th>{t('الطلب', 'Request')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
                <tbody>{help.map((h) => { const pr = projs.find((p) => p.id === h.project_id); return (
                  <tr key={h.id}><td>{new Date(h.created_at).toLocaleString('en-GB')}</td><td>{nameOf(h.user_id)}<br /><span className="muted">{emails[h.user_id]}</span></td><td>{h.message}<br /><span className="muted">{pr?.name}</span></td><td>{h.status}</td>
                    <td style={{ display: 'flex', gap: 6 }}>{h.phone && <a className="btn btn-mint sm" target="_blank" href={`https://wa.me/${h.phone.replace(/\D/g, '').replace(/^0/, '20')}`}>WhatsApp</a>}{h.status === 'new' && <button className="btn btn-ghost sm" onClick={() => closeHelp(h)}>{t('تم', 'Done')}</button>}</td></tr>); })}</tbody></table>
            </div>
          )}

          {tab === 'projects' && <AdminGallery />}
          {tab === 'projects' && <p style={{ margin: '4px 0 12px' }}><a className="btn btn-ghost sm" href="/admin/templates">{t('بناء القوالب الجاهزة', 'Build the ready templates')}</a> <a className="btn btn-ghost sm" href="/admin/bench">{t('تجربة دليل الصنعة', 'Craft benchmark')}</a> <a className="btn btn-ghost sm" href="/admin/gate">{t('نتائج بوابة الجودة', 'Quality gate results')}</a></p>}
          {tab === 'projects' && (
            <div className="card">
              <div className="ad-tools"><input className="input" placeholder={t('ابحث باسم المشروع أو صاحبه…', 'Search project or owner…')} value={pq} onChange={(e) => setPq(e.target.value)} /><span className="muted">{projs.length} {t('مشروعاً', 'projects')} · {projs.filter((p) => p.published).length} {t('منشور', 'live')}</span></div>
              <div style={{ overflowX: 'auto' }}><table className="table"><thead><tr><th>{t('المشروع', 'Project')}</th><th>{t('النوع', 'Type')}</th><th>{t('صاحبه', 'Owner')}</th><th>{t('الحالة', 'Status')}</th><th>{t('آخر تعديل', 'Updated')}</th><th></th></tr></thead>
                <tbody>{projs.filter((p) => !pq || [p.name, nameOf(p.owner), emails[p.owner], p.slug].some((x) => x && x.toLowerCase().includes(pq.toLowerCase()))).slice(0, 400).map((p) => <tr key={p.id}><td><b>{p.name}</b></td><td>{p.kind}</td><td><button className="ab-link" onClick={() => setSel(p.owner)}>{nameOf(p.owner)}</button></td><td>{p.archived_at ? <em className="pill rejected">{t('مؤرشف', 'Archived')}</em> : p.published && p.slug ? <a href={'/s/' + p.slug} target="_blank" style={{ color: 'var(--mint)' }} dir="ltr">/s/{p.slug}</a> : t('مسودة', 'Draft')}</td><td>{new Date(p.updated_at).toLocaleDateString('en-GB')}</td>
                  <td><div className="ad-dact">{p.published && <button className="btn btn-ghost sm" onClick={() => projAct(p, 'unpublish')}>{t('إلغاء النشر', 'Unpublish')}</button>}{p.archived_at ? <button className="btn btn-ghost sm" onClick={() => projAct(p, 'restore')}>{t('استرجاع', 'Restore')}</button> : <button className="btn btn-ghost sm" onClick={() => projAct(p, 'archive')}>{t('أرشفة', 'Archive')}</button>}</div></td></tr>)}</tbody></table></div>
            </div>
          )}

          {tab === 'coupons' && (
            <>
              <div className="card acc-card">
                <h2>{t('قسيمة أو عرض جديد', 'New coupon or offer')}</h2>
                <p className="muted" style={{ marginBottom: 14 }}>{t('ثلاثة أنواع: نجوم إضافية أو باقة خاصة لمدة تحدّدها، ويُدخل المشترك رمزهما في صفحة حسابه. أو خصم بنسبة مئوية يُدخل رمزه في صفحة الدفع عند التحويل.', 'A coupon is a code the subscriber enters on the account page. Two kinds: bonus stars, or a special plan for a period you choose.')}</p>
                <div className="acc-grid">
                  <label>{t('النوع', 'Kind')}<select className="input" value={cf.kind} onChange={(e) => setCf({ ...cf, kind: e.target.value })}><option value="stars">{t('نجوم إضافية', 'Bonus stars')}</option><option value="plan">{t('باقة خاصة لمدة محدّدة', 'Special plan for a period')}</option><option value="discount">{t('خصم بنسبة عند الدفع بالتحويل', 'Percent discount at transfer checkout')}</option></select></label>
                  <label>{t('الرمز (يُولَّد تلقائياً إن تُرك فارغاً)', 'Code (auto if empty)')}<input className="input" dir="ltr" value={cf.code} onChange={(e) => setCf({ ...cf, code: e.target.value.toUpperCase() })} placeholder="NAJM-XXXXXX" /></label>
                  {cf.kind === 'plan' && <label>{t('الباقة', 'Plan')}<select className="input" value={cf.plan} onChange={(e) => setCf({ ...cf, plan: e.target.value })}>{PLANS.filter((p) => p.id !== 'free').map((p) => <option key={p.id} value={p.id}>{t(p.ar, p.en)}</option>)}</select></label>}
                  {cf.kind === 'plan' && <label>{t('المدة بالأيام', 'Days')}<input className="input" dir="ltr" inputMode="numeric" value={cf.days} onChange={(e) => setCf({ ...cf, days: e.target.value })} /></label>}
                  {cf.kind === 'discount' ? <label>{t('نسبة الخصم %', 'Discount %')}<input className="input" dir="ltr" inputMode="numeric" value={cf.percent} onChange={(e) => setCf({ ...cf, percent: e.target.value })} /></label> : <label>{t('عدد النجوم', 'Stars')}<input className="input" dir="ltr" inputMode="numeric" value={cf.stars} onChange={(e) => setCf({ ...cf, stars: e.target.value })} /></label>}
                  <label>{t('أقصى عدد استخدامات (فارغ = بلا حد)', 'Max uses (empty = unlimited)')}<input className="input" dir="ltr" inputMode="numeric" value={cf.max} onChange={(e) => setCf({ ...cf, max: e.target.value })} /></label>
                  <label>{t('ينتهي في (اختياري)', 'Expires (optional)')}<input className="input" type="date" dir="ltr" value={cf.exp} onChange={(e) => setCf({ ...cf, exp: e.target.value })} /></label>
                  <label>{t('ملاحظة داخلية', 'Internal note')}<input className="input" dir="auto" value={cf.note} onChange={(e) => setCf({ ...cf, note: e.target.value })} /></label>
                </div>
                <button className="btn btn-mint" onClick={addCoupon}>{t('إنشاء القسيمة', 'Create coupon')}</button>
              </div>
              <div className="card" style={{ overflowX: 'auto' }}>
                <table className="table"><thead><tr><th>{t('الرمز', 'Code')}</th><th>{t('العرض', 'Offer')}</th><th>{t('الاستخدام', 'Uses')}</th><th>{t('ينتهي', 'Expires')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
                  <tbody>{coupons.length === 0 && <tr><td colSpan={6} className="muted">{t('لا توجد قسائم بعد.', 'No coupons yet.')}</td></tr>}
                    {coupons.map((c) => { const us = uses.filter((u) => u.code === c.code); const dead = !!c.expires_at && new Date(c.expires_at) < new Date(); return [
                      <tr key={c.code}><td><button className="ad-code" dir="ltr" onClick={() => copy(c.code)} title={t('نسخ', 'Copy')}>{c.code}</button>{c.note && <><br /><span className="muted">{c.note}</span></>}</td>
                        <td>{c.percent > 0 ? t(`خصم ${c.percent}% عند الدفع`, `${c.percent}% off at checkout`) : c.kind === 'plan' ? t(`باقة ${PLANS.find((p) => p.id === c.plan)?.ar || c.plan} لمدة ${c.days} يوماً${c.stars ? ` + ${c.stars.toLocaleString('en-US')} نجمة` : ''}`, `${c.plan} for ${c.days} days${c.stars ? ` + ${c.stars} stars` : ''}`) : t(`${c.stars.toLocaleString('en-US')} نجمة`, `${c.stars} stars`)}</td>
                        <td><button className="ab-link" onClick={() => setOpenC(openC === c.code ? null : c.code)} dir="ltr">{c.used}{c.max_uses ? ' / ' + c.max_uses : ''}</button></td>
                        <td>{c.expires_at ? new Date(c.expires_at).toLocaleDateString('en-GB') : '—'}</td>
                        <td><span className={'pill ' + (c.active && !dead ? 'approved' : 'rejected')}>{dead ? t('منتهية', 'Expired') : c.active ? t('فعّالة', 'Active') : t('موقوفة', 'Paused')}</span></td>
                        <td><div className="ad-dact"><button className="btn btn-ghost sm" onClick={() => setCoupon(c, !c.active)}>{c.active ? t('إيقاف', 'Pause') : t('تفعيل', 'Activate')}</button>{c.used === 0 && <button className="btn btn-ghost sm" style={{ color: '#FF6B81' }} onClick={() => rmCoupon(c)}>{t('حذف', 'Delete')}</button>}</div></td></tr>,
                      openC === c.code && <tr key={c.code + 'u'}><td colSpan={6} className="ad-sub">{us.length === 0 ? <span className="muted">{t('لم يستخدمها أحد بعد.', 'Nobody used it yet.')}</span> : us.map((u) => <button key={u.user_id} className="ad-chip" onClick={() => setSel(u.user_id)}>{nameOf(u.user_id)} <small>{new Date(u.created_at).toLocaleDateString('en-GB')}</small></button>)}</td></tr>]; })}</tbody></table>
              </div>
            </>
          )}

          {tab === 'links' && (
            <>
              <div className="card acc-card">
                <h2>{t('رابط QR جديد للمتابعة', 'New tracked QR link')}</h2>
                <p className="muted" style={{ marginBottom: 14 }}>{t('أنشئ رابطاً لكل حملة أو مطبوعة أو إعلان. يُحسب كل مسح، ويُحسب كل حساب جديد جاء منه.', 'Create one link per campaign, print or ad. Every scan is counted, and every new account that came from it.')}</p>
                <div className="acc-grid">
                  <label>{t('الاسم (مثال: إعلان فيسبوك ديسمبر)', 'Name (e.g. Facebook ad December)')}<input className="input" dir="auto" value={lf.label} onChange={(e) => setLf({ ...lf, label: e.target.value })} /></label>
                  <label>{t('يفتح الصفحة', 'Opens page')}<select className="input" dir="ltr" value={lf.target} onChange={(e) => setLf({ ...lf, target: e.target.value })}>{['/signup', '/', '/pricing', '/features', '/billing'].map((x) => <option key={x}>{x}</option>)}</select></label>
                  <label>{t('الرمز في الرابط (اختياري)', 'Code in link (optional)')}<input className="input" dir="ltr" value={lf.code} onChange={(e) => setLf({ ...lf, code: e.target.value.toLowerCase() })} placeholder="dec-fb" /></label>
                </div>
                <button className="btn btn-mint" disabled={!lf.label.trim()} onClick={addLink}>{t('إنشاء الرابط', 'Create link')}</button>
              </div>
              <div className="card" style={{ overflowX: 'auto' }}>
                <table className="table"><thead><tr><th>{t('الاسم', 'Name')}</th><th>{t('الرابط', 'Link')}</th><th>{t('المسح', 'Scans')}</th><th>{t('التسجيلات', 'Signups')}</th><th>{t('آخر مسح', 'Last scan')}</th><th></th></tr></thead>
                  <tbody>{links.length === 0 && <tr><td colSpan={6} className="muted">{t('لا توجد روابط بعد.', 'No links yet.')}</td></tr>}
                    {links.map((l) => <tr key={l.code}><td><b>{l.label}</b><br /><span className="muted" dir="ltr">{l.target}</span></td><td><button className="ad-code" dir="ltr" onClick={() => copy(`${SITE}/go/${l.code}`)}>/go/{l.code}</button></td><td><b>{l.scans}</b></td><td><b>{l.signups}</b>{l.scans > 0 && <small className="muted"> · {Math.round((l.signups / l.scans) * 100)}%</small>}</td><td>{l.last_scan ? new Date(l.last_scan).toLocaleString('en-GB') : '—'}</td>
                      <td><div className="ad-dact"><button className="btn btn-ghost sm" onClick={() => showQr(l)}>QR</button><button className="btn btn-ghost sm" style={{ color: '#FF6B81' }} onClick={() => rmLink(l)}>{t('حذف', 'Delete')}</button></div></td></tr>)}</tbody></table>
              </div>
            </>
          )}

          {tab === 'broadcast' && (
            <>
            <div className="card acc-card">
              <h2>{t('إعلان أعلى الموقع', 'Site banner')}</h2>
              <p className="muted" style={{ marginBottom: 14 }}>{t('شريط يظهر أعلى صفحات نجم للجميع أو لباقة محدّدة، حتى تاريخ انتهائه أو إيقافه. مناسب للعروض والمزايا الجديدة.', 'A bar at the top of Najm pages for everyone or one plan, until it ends or you pause it.')}</p>
              <div className="acc-grid">
                <label>{t('العنوان', 'Title')}<input className="input" dir="auto" value={af.title} onChange={(e) => setAf({ ...af, title: e.target.value })} /></label>
                <label>{t('نص قصير (اختياري)', 'Short text (optional)')}<input className="input" dir="auto" value={af.body} onChange={(e) => setAf({ ...af, body: e.target.value })} /></label>
                <label>{t('نص الزر (اختياري)', 'Button text (optional)')}<input className="input" dir="auto" value={af.cta} onChange={(e) => setAf({ ...af, cta: e.target.value })} /></label>
                <label>{t('رابط الزر', 'Button link')}<input className="input" dir="ltr" value={af.link} onChange={(e) => setAf({ ...af, link: e.target.value })} placeholder="/billing" /></label>
                <label>{t('يظهر لمن', 'Audience')}<select className="input" value={af.plan} onChange={(e) => setAf({ ...af, plan: e.target.value })}><option value="">{t('الجميع', 'Everyone')}</option>{PLANS.map((p) => <option key={p.id} value={p.id}>{t(p.ar, p.en)}</option>)}</select></label>
                <label>{t('ينتهي في (اختياري)', 'Ends (optional)')}<input className="input" type="date" dir="ltr" value={af.ends} onChange={(e) => setAf({ ...af, ends: e.target.value })} /></label>
              </div>
              <button className="btn btn-mint" disabled={!af.title.trim()} onClick={addAnn}>{t('نشر الإعلان', 'Publish')}</button>
              {anns.length > 0 && <div className="ad-list">{anns.map((a) => { const dead = !!a.ends_at && new Date(a.ends_at) < new Date(); return <div key={a.id}><span><b dir="auto">{a.title}</b><small className="muted" dir="auto">{[a.body, a.plan ? t('لباقة ', 'Plan ') + a.plan : t('للجميع', 'Everyone'), a.ends_at ? t('حتى ', 'until ') + new Date(a.ends_at).toLocaleDateString('en-GB') : ''].filter(Boolean).join(' · ')}</small></span><em className={'pill ' + (a.active && !dead ? 'approved' : 'rejected')}>{dead ? t('انتهى', 'Ended') : a.active ? t('ظاهر', 'Live') : t('موقوف', 'Paused')}</em><button className="btn btn-ghost sm" onClick={() => setAnn(a, !a.active)}>{a.active ? t('إيقاف', 'Pause') : t('إظهار', 'Show')}</button><button className="btn btn-ghost sm" style={{ color: '#FF6B81' }} onClick={() => rmAnn(a)}>{t('حذف', 'Delete')}</button></div>; })}</div>}
            </div>
            <div className="card acc-card">
              <h2>{t('إشعار في جرس المشتركين', 'Bell notification')}</h2>
              <p className="muted" style={{ marginBottom: 14 }}>{t('يظهر في جرس الإشعارات لدى كل مشترك (أو باقة محدّدة): عروض، مزايا جديدة، صيانة…', 'Shows in every subscriber’s bell (or one plan): offers, new features, maintenance…')}</p>
              <div className="acc-grid">
                <label>{t('العنوان', 'Title')}<input className="input" value={bc.title} onChange={(e) => setBc({ ...bc, title: e.target.value })} /></label>
                <label>{t('رابط (اختياري)', 'Link (optional)')}<input className="input" dir="ltr" value={bc.link} onChange={(e) => setBc({ ...bc, link: e.target.value })} placeholder="/billing" /></label>
                <label style={{ gridColumn: '1/-1' }}>{t('النص', 'Message')}<textarea className="input" rows={3} value={bc.body} onChange={(e) => setBc({ ...bc, body: e.target.value })} /></label>
                <label>{t('لمين', 'Audience')}<select className="input" value={bc.plan} onChange={(e) => setBc({ ...bc, plan: e.target.value })}><option value="">{t('الكل', 'Everyone')}</option>{PLANS.map((p) => <option key={p.id} value={p.id}>{t(p.ar, p.en)}</option>)}</select></label>
              </div>
              <button className="btn btn-mint" disabled={!bc.title.trim()} onClick={broadcast}>{t('إرسال الإشعار', 'Send')}</button>
            </div>
            </>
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
              {(isOwner || role === 'support') && <div className="ad-dsec"><b>{t('إضافة نجوم', 'Add stars')}</b><div className="ad-dact">{[500, 1000, 3000, 10000].map((n) => <button key={n} className="btn btn-ghost sm" onClick={() => grant(su, n)}>+{n.toLocaleString('en-US')}</button>)}<button className="btn btn-ghost sm" onClick={() => { const v = parseInt(prompt(t('كم نجمة؟', 'How many stars?'), '200') || '', 10); if (v) grant(su, v); }}>{t('عدد آخر', 'Other')}</button></div>{!isOwner && <small className="muted">{t('حتى 5,000 نجمة في المرة.', 'Up to 5,000 stars at a time.')}</small>}</div>}
              {(isOwner || role === 'support') && <div className="ad-dsec"><b>{t('بيانات المشترك', 'Details')}</b>
                {!ed ? <div className="ad-dact"><button className="btn btn-ghost sm" onClick={() => setEd({ name: su.full_name || '', phone: su.phone || '', company: su.company || '', credits: String(su.credits) })}>{isOwner ? t('تعديل البيانات والرصيد', 'Edit details & balance') : t('تعديل البيانات', 'Edit details')}</button></div> : (
                  <div className="ad-form">
                    <label>{t('الاسم', 'Name')}<input className="input" dir="auto" value={ed.name} onChange={(e) => setEd({ ...ed, name: e.target.value })} /></label>
                    <label>{t('الهاتف', 'Phone')}<input className="input" dir="ltr" value={ed.phone} onChange={(e) => setEd({ ...ed, phone: e.target.value })} /></label>
                    <label>{t('الشركة', 'Company')}<input className="input" dir="auto" value={ed.company} onChange={(e) => setEd({ ...ed, company: e.target.value })} /></label>
                    {isOwner && <label>{t('رصيد النجوم', 'Stars balance')}<input className="input" dir="ltr" inputMode="numeric" value={ed.credits} onChange={(e) => setEd({ ...ed, credits: e.target.value })} /></label>}
                    <div className="ad-dact"><button className="btn btn-mint sm" onClick={() => saveUser(su)}>{t('حفظ', 'Save')}</button><button className="btn btn-ghost sm" onClick={() => setEd(null)}>{t('إلغاء', 'Cancel')}</button></div>
                  </div>)}
              </div>}
              {isOwner && <div className="ad-dsec"><b>{t('باقة خاصة', 'Special plan')}</b>
                <div className="ad-form row">
                  <label>{t('الباقة', 'Plan')}<select className="input" value={cp.plan} onChange={(e) => setCp({ ...cp, plan: e.target.value })}>{PLANS.filter((p) => p.id !== 'free').map((p) => <option key={p.id} value={p.id}>{t(p.ar, p.en)}</option>)}</select></label>
                  <label>{t('الأيام', 'Days')}<input className="input" dir="ltr" inputMode="numeric" value={cp.days} onChange={(e) => setCp({ ...cp, days: e.target.value })} /></label>
                  <label>{t('النجوم', 'Stars')}<input className="input" dir="ltr" inputMode="numeric" value={cp.stars} placeholder={String(PLANS.find((x) => x.id === cp.plan)?.credits || 0)} onChange={(e) => setCp({ ...cp, stars: e.target.value })} /></label>
                </div>
                <div className="ad-dact"><button className="btn btn-ghost sm" onClick={() => customPlan(su)}>{t('تفعيل الباقة الخاصة', 'Activate special plan')}</button></div>
              </div>}
              {isOwner && <div className="ad-dsec"><b>{t('الباقة', 'Plan')}</b><div className="ad-dact">{PLANS.map((p) => <button key={p.id} className={'btn sm ' + (eff(su) === p.id ? 'btn-mint' : 'btn-ghost')} onClick={() => setPlan(su, p.id, 30)}>{t(p.ar, p.en)}</button>)}</div><small className="muted">{t('يفعّل الباقة 30 يوماً ويضيف نجومها', 'Activates 30 days and adds the plan stars')}</small></div>}
              <div className="ad-dsec"><b>{t('المشاريع', 'Projects')}</b>{projs.filter((p) => p.owner === su.id).slice(0, 8).map((p) => <div key={p.id} className="ad-dp"><span>{p.name}</span><em className="muted">{p.kind}</em>{p.published && p.slug ? <a href={'/s/' + p.slug} target="_blank" className="ab-link">{t('افتح', 'Open')}</a> : <span className="muted">{t('مسودة', 'Draft')}</span>}</div>)}</div>
              <div className="ad-dsec"><b>{t('آخر النشاط', 'Recent activity')}</b>{logs.filter((l) => l.user_id === su.id).slice(-8).reverse().map((l, i) => <div key={i} className="ad-dp"><span>{l.reason.split(' ')[0]}</span><em className={l.delta < 0 ? 'neg' : 'pos'} dir="ltr">{l.delta > 0 ? '+' : ''}{l.delta}</em><span className="muted">{new Date(l.created_at).toLocaleDateString('en-GB')}</span></div>)}</div>
              {!su.is_admin && (isOwner || role === 'support') && <div className="ad-dsec"><b>{t('إجراءات الحساب', 'Account actions')}</b>
                <div className="ad-dact"><button className="btn btn-ghost sm" style={{ color: '#FF6B81' }} onClick={() => suspend(su, !su.suspended)}>{su.suspended ? t('إعادة تفعيل الحساب', 'Restore account') : t('إيقاف الحساب', 'Suspend account')}</button></div>
                {isOwner && <><small className="muted">{t('الحذف النهائي يمسح الحساب وكل مشاريعه ولا يمكن التراجع عنه. تبقى سجلات الدفعات المعتمدة والنطاقات محفوظة للمحاسبة. اكتب بريد المشترك للتأكيد.', 'Permanent deletion removes the account and all its projects. Approved payments and domains are kept for accounting. Type the email to confirm.')}</small>
                <div className="ad-dact"><input className="input" dir="ltr" style={{ flex: 1, minWidth: 0 }} value={del} onChange={(e) => setDel(e.target.value)} placeholder={emails[su.id] || ''} /><button className="btn btn-ghost sm" style={{ color: '#FF6B81' }} disabled={!emails[su.id] || del.trim().toLowerCase() !== (emails[su.id] || '').toLowerCase()} onClick={() => delUser(su)}>{t('حذف نهائي', 'Delete forever')}</button></div></>}
              </div>}
            </aside>
          </div>
        )}
        {qr && <div className="ad-drawer-bg" onClick={() => setQr(null)}><div className="ad-qr" onClick={(e) => e.stopPropagation()}><img src={qr.url} alt="QR" /><code dir="ltr">{SITE}/go/{qr.code}</code><div className="ad-dact"><a className="btn btn-mint sm" href={qr.url} download={`najm-qr-${qr.code}.png`}>{t('تنزيل الصورة', 'Download PNG')}</a><button className="btn btn-ghost sm" onClick={() => copy(`${SITE}/go/${qr.code}`)}>{t('نسخ الرابط', 'Copy link')}</button><button className="btn btn-ghost sm" onClick={() => setQr(null)}>{t('إغلاق', 'Close')}</button></div></div></div>}
        {toast && <div className="ad-toast">{toast}</div>}
      </main>
    </>
  );
}
