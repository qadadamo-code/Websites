'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { PLANS } from '@/lib/plans';

type Pay = { id: string; user_id: string; plan: string; amount_egp: number; method: string; reference: string | null; receipt_path: string | null; status: string; created_at: string };
type User = { id: string; email: string; full_name: string | null; phone: string | null; credits: number; plan: string; created_at: string; projects: number };
type Help = { id: string; user_id: string; project_id: string | null; phone: string | null; message: string | null; status: string; created_at: string };
type Proj = { id: string; name: string; slug: string | null; published: boolean; owner: string; updated_at: string };

export default function Admin() {
  const { t } = useUI(); const router = useRouter();
  const [tab, setTab] = useState<'payments' | 'help' | 'users' | 'projects'>('payments');
  const [pays, setPays] = useState<Pay[]>([]); const [users, setUsers] = useState<User[]>([]);
  const [help, setHelp] = useState<Help[]>([]); const [projs, setProjs] = useState<Proj[]>([]);
  const [ok, setOk] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);
  async function load() {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/admin'); return; }
    const { data: prof } = await s.from('najm_profiles').select('is_admin').eq('id', u.user.id).single();
    if (!prof?.is_admin) { setOk(false); return; } setOk(true);
    const [a, b, c, d] = await Promise.all([
      s.from('najm_payments').select('*').order('created_at', { ascending: false }).limit(200),
      s.rpc('najm_admin_users'),
      s.from('najm_help_requests').select('*').order('created_at', { ascending: false }).limit(200),
      s.from('najm_projects').select('id,name,slug,published,owner,updated_at').order('updated_at', { ascending: false }).limit(300),
    ]);
    setPays(a.data || []); setUsers(b.data || []); setHelp(c.data || []); setProjs(d.data || []); setLoaded(true);
  }
  useEffect(() => { load(); const iv = setInterval(load, 20000); return () => clearInterval(iv); }, []); // eslint-disable-line
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  useEffect(() => {
    const ids = [...pays.filter((p) => p.status === 'pending').map((p) => 'p' + p.id), ...help.filter((h) => h.status === 'new').map((h) => 'h' + h.id)];
    if (seen.current === null) { if (loaded) seen.current = new Set(ids); return; }
    const added = ids.filter((x) => !seen.current!.has(x));
    if (added.length) {
      added.forEach((x) => seen.current!.add(x));
      setFresh((f) => [...f, ...added]);
      try { const c = new AudioContext(); const o = c.createOscillator(); const g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.setValueAtTime(.15, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .6); o.start(); o.stop(c.currentTime + .6); } catch { /* no audio */ }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Najm', { body: t('في دفعة أو طلب جديد بلوحة الإدارة', 'New payment or request in the admin console') });
    }
  }, [pays, help, loaded]); // eslint-disable-line
  const pendingCount = pays.filter((p) => p.status === 'pending').length + help.filter((h) => h.status === 'new').length;
  useEffect(() => { document.title = (pendingCount ? `(${pendingCount}) ` : '') + 'Najm Admin'; }, [pendingCount]);
  const [notif, setNotif] = useState<string>('default');
  useEffect(() => { if (typeof Notification !== 'undefined') setNotif(Notification.permission); }, []);
  const userOf = (id: string) => users.find((u) => u.id === id);
  async function review(p: Pay, approve: boolean) {
    const credits = p.plan === 'wa' ? 0 : PLANS.find((x) => x.id === p.plan)?.credits || 0;
    const { error } = await sb().rpc('najm_review_payment', { p_id: p.id, p_approve: approve, p_credits: credits });
    if (error) alert(error.message); load();
  }
  async function receipt(path: string) {
    const { data } = await sb().storage.from('najm-receipts').createSignedUrl(path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank');
  }
  async function grant(u: User) {
    const v = prompt(t('كم كريدت بدك تضيف؟', 'Credits to add?'), '50'); const n = parseInt(v || '', 10);
    if (!n) return; await sb().rpc('najm_admin_grant', { p_user: u.id, p_credits: n }); load();
  }
  async function closeHelp(h: Help) { await sb().from('najm_help_requests').update({ status: 'done' }).eq('id', h.id); load(); }
  if (ok === false) return (<><Header minimal /><main className="wrap"><div className="card empty" style={{ marginTop: 40 }}><h3>{t('هاي الصفحة لفريق بلانت بس', 'Planet team only')}</h3></div></main></>);
  const pending = pays.filter((p) => p.status === 'pending').length;
  const newHelp = help.filter((h) => h.status === 'new').length;
  return (
    <>
      <Header minimal />
      <main className="wrap" style={{ paddingBottom: 60 }}>
        <div className="dash-head"><div><span className="eyebrow">Najm Admin</span><h1>{t('لوحة بلانت', 'Planet console')}</h1></div></div>
        {(pendingCount > 0 || notif === 'default') && (
          <div className="card admin-alert">
            {pendingCount > 0
              ? <b>{t(`عندك ${pendingCount} بانتظارك: دفعات للتفعيل أو طلبات مساعدة`, `${pendingCount} waiting: payments to approve or help requests`)}{fresh.length > 0 && <span className="badge-dot" style={{ marginInlineStart: 8 }}>{t('جديد', 'new')}</span>}</b>
              : <span className="muted">{t('فعّل إشعارات المتصفح عشان يطلعلك تنبيه بكل دفعة جديدة وهالصفحة مفتوحة.', 'Enable browser notifications to get an alert for each new payment while this page is open.')}</span>}
            {notif === 'default' && <button className="btn btn-mint sm" onClick={() => Notification.requestPermission().then(setNotif)}>{t('فعّل الإشعارات', 'Enable notifications')}</button>}
          </div>
        )}
        <div className="stat" style={{ marginBottom: 20 }}>
          <div className="card"><span className="muted">{t('المستخدمين', 'Users')}</span><b>{users.length}</b></div>
          <div className="card"><span className="muted">{t('المشاريع', 'Projects')}</span><b>{projs.length}</b></div>
          <div className="card"><span className="muted">{t('منشور', 'Live')}</span><b>{projs.filter((p) => p.published).length}</b></div>
          <div className="card"><span className="muted">{t('دفعات معلّقة', 'Pending payments')}</span><b>{pending}</b></div>
          <div className="card"><span className="muted">{t('طلبات مساعدة', 'Help requests')}</span><b>{newHelp}</b></div>
        </div>
        <div className="tabs">
          {([['payments', t('الدفعات', 'Payments')], ['help', t('طلبات فريق بلانت', 'Planet requests')], ['users', t('المستخدمين', 'Users')], ['projects', t('المشاريع', 'Projects')]] as const).map(([k, l]) =>
            <button key={k} className={'btn sm ' + (tab === k ? 'btn-mint' : 'btn-ghost')} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        <div className="card" style={{ overflowX: 'auto' }}>
          {tab === 'payments' && (
            <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('العميل', 'Client')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('الطريقة', 'Method')}</th><th>{t('المرجع', 'Ref')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
              <tbody>{pays.map((p) => { const u = userOf(p.user_id); return (
                <tr key={p.id}><td>{new Date(p.created_at).toLocaleString('en-GB')}</td><td>{u?.full_name}<br /><span className="muted">{u?.email}<br />{u?.phone}</span></td><td>{p.plan}</td><td>{p.amount_egp.toLocaleString('en-US')}</td><td>{p.method}</td><td dir="ltr">{p.reference}</td><td>{p.status}</td>
                  <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{p.receipt_path && <button className="btn btn-ghost sm" onClick={() => receipt(p.receipt_path!)}>{t('الإيصال', 'Receipt')}</button>}
                    {p.status === 'pending' && <><button className="btn btn-mint sm" onClick={() => review(p, true)}>{t('فعّل', 'Approve')}</button><button className="btn btn-ghost sm" onClick={() => review(p, false)}>{t('ارفض', 'Reject')}</button></>}</td></tr>); })}</tbody></table>
          )}
          {tab === 'help' && (
            <table className="table"><thead><tr><th>{t('التاريخ', 'Date')}</th><th>{t('العميل', 'Client')}</th><th>{t('الطلب', 'Request')}</th><th>{t('الحالة', 'Status')}</th><th></th></tr></thead>
              <tbody>{help.map((h) => { const u = userOf(h.user_id); const pr = projs.find((p) => p.id === h.project_id); return (
                <tr key={h.id}><td>{new Date(h.created_at).toLocaleString('en-GB')}</td><td>{u?.full_name}<br /><span className="muted">{u?.email}</span></td><td>{h.message}<br /><span className="muted">{pr?.name}</span></td><td>{h.status}</td>
                  <td style={{ display: 'flex', gap: 6 }}>{h.phone && <a className="btn btn-mint sm" target="_blank" href={`https://wa.me/${h.phone.replace(/\D/g, '').replace(/^0/, '20')}`}>WhatsApp</a>}{h.status === 'new' && <button className="btn btn-ghost sm" onClick={() => closeHelp(h)}>{t('تم', 'Done')}</button>}</td></tr>); })}</tbody></table>
          )}
          {tab === 'users' && (
            <table className="table"><thead><tr><th>{t('الاسم', 'Name')}</th><th>{t('الإيميل', 'Email')}</th><th>{t('الواتساب', 'WhatsApp')}</th><th>{t('الباقة', 'Plan')}</th><th>{t('الكريدت', 'Credits')}</th><th>{t('المشاريع', 'Projects')}</th><th></th></tr></thead>
              <tbody>{users.map((u) => <tr key={u.id}><td>{u.full_name}</td><td dir="ltr">{u.email}</td><td dir="ltr">{u.phone}</td><td>{u.plan}</td><td>{u.credits}</td><td>{u.projects}</td><td><button className="btn btn-ghost sm" onClick={() => grant(u)}>{t('أضف كريدت', 'Add credits')}</button></td></tr>)}</tbody></table>
          )}
          {tab === 'projects' && (
            <table className="table"><thead><tr><th>{t('المشروع', 'Project')}</th><th>{t('العميل', 'Client')}</th><th>{t('الحالة', 'Status')}</th><th>{t('آخر تعديل', 'Updated')}</th></tr></thead>
              <tbody>{projs.map((p) => <tr key={p.id}><td>{p.name}</td><td>{userOf(p.owner)?.email}</td><td>{p.published && p.slug ? <a href={'/s/' + p.slug} target="_blank" style={{ color: 'var(--mint)' }}>/s/{p.slug}</a> : t('مسودة', 'Draft')}</td><td>{new Date(p.updated_at).toLocaleDateString('en-GB')}</td></tr>)}</tbody></table>
          )}
        </div>
      </main>
    </>
  );
}
