'use client';
import { ManagedBy } from '@/components/ManagedBy';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { Star } from '@/components/Logo';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { siteLimit } from '@/lib/plans';
import '@/components/hub/hub.css';
import { IncomingHandoffs } from '@/components/IncomingHandoffs';
import { memberHome } from '@/lib/memberHome';
import { FeatureGuide } from '@/components/FeatureGuide';
/** Search text: case and common Arabic letter variants do not matter. */
const norm = (v: string) => v.toLowerCase().normalize('NFKC').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652\u0640]/g, '').trim();
type P = { id: string; name: string; slug: string | null; published: boolean; html: string | null; updated_at: string; folder?: string | null };
export default function Dashboard() {
  const { t } = useUI(); const router = useRouter();
  const [projects, setProjects] = useState<P[] | null>(null);
  const [shared, setShared] = useState<P[]>([]);
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [permsMap, setPermsMap] = useState<Record<string, string[]>>({});
  const [q, setQ] = useState('');
  const [profile, setProfile] = useState<{ credits: number; plan: string; full_name: string | null; is_admin: boolean; plan_expires_at?: string | null } | null>(null);
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace('/login?next=/dashboard'); return; }
      const { data: prof } = await s.rpc('najm_ensure_profile', { p_name: null, p_phone: null });
      setProfile(prof);
      try { if (Date.now() - new Date(u.user.created_at).getTime() < 15 * 60_000 && !localStorage.getItem('najm-welcomed')) { localStorage.setItem('najm-welcomed', '1'); fetch('/api/welcome', { method: 'POST' }).catch(() => {}); } } catch { /* storage blocked */ }
      const src = document.cookie.match(/(?:^|; )najm-src=([a-z0-9-]+)/)?.[1]; if (src) { s.rpc('najm_set_source', { p_code: src }).then(({ error }) => { if (!error) document.cookie = 'najm-src=; Max-Age=0; path=/'; }); }
      const rf = localStorage.getItem('najm-ref'); if (rf) { s.rpc('najm_set_referrer', { p_code: rf }).then(({ error }) => { if (!error) localStorage.removeItem('najm-ref'); }); }
      const { data } = await s.from('najm_projects').select('id,name,slug,published,html,updated_at,folder').eq('owner', u.user.id).order('updated_at', { ascending: false });
      setProjects(data || []);
      // projects other people invited this account to
      const mail = (u.user.email || '').toLowerCase();
      if (mail) {
        const r1 = await s.from('najm_members').select('project_id,role,perms').eq('email', mail);
        const ms = (r1.error ? (await s.from('najm_members').select('project_id,role').eq('email', mail)).data : r1.data) as { project_id: string; role?: string; perms?: string[] | null }[] | null;
        const ids = (ms || []).map((m) => m.project_id);
        setRoles(Object.fromEntries((ms || []).map((m) => [m.project_id, m.role || 'editor']))); setPermsMap(Object.fromEntries((ms || []).map((m) => [m.project_id, m.perms || []])));
        if (ids.length) { const { data: sh } = await s.from('najm_projects').select('id,name,slug,published,html,updated_at').in('id', ids).order('updated_at', { ascending: false }); setShared(sh || []); }
      }
    })();
  }, [router]);
  const [folder, setFolder] = useState('');
  const [mv, setMv] = useState<P | null>(null);
  const [fname, setFname] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const folders = Array.from(new Set((projects || []).map((p) => p.folder).filter(Boolean) as string[])).sort();
  const nq = norm(q);
  const hit = (p: P) => !nq || [p.name, p.slug || '', p.folder || ''].some((v) => norm(v).includes(nq));
  const shown = (projects || []).filter((p) => (!folder || p.folder === folder) && hit(p));
  const sharedShown = shared.filter(hit);
  const memberHref = (pid: string) => memberHome(pid, roles[pid], permsMap[pid]);
  const roleText = (pid: string) => (roles[pid] === 'orders' ? t('الطلبات', 'Orders') : roles[pid] === 'viewer' ? t('مشاهد', 'Viewer') : roles[pid] === 'data' ? t('البيانات', 'Data') : roles[pid] === 'analyst' ? t('التحليلات', 'Analytics') : roles[pid] === 'store' ? t('المنتجات والمخزون', 'Products and stock') : roles[pid] === 'accountant' ? t('المحاسب', 'Accountant') : roles[pid] === 'custom' ? t('صلاحيات مخصصة', 'Custom permissions') : t('محرّر', 'Editor'));
  async function duplicate(p: P) {
    if (busy) return; setBusy(p.id); setMsg('');
    const s = sb();
    const { data: u } = await s.auth.getUser();
    const { data: src } = await s.from('najm_projects').select('name,prompt,kind,html,memory,model,folder').eq('id', p.id).single();
    if (!u.user || !src) { setBusy(''); setMsg(t('تعذّر نسخ المشروع.', 'Could not copy the project.')); return; }
    if (src.html) {
      const { data: pf } = await s.from('najm_profiles').select('plan,is_admin').eq('id', u.user.id).single();
      const lim = siteLimit(pf?.plan, pf?.is_admin);
      if (lim !== null && (projects || []).filter((x) => x.html).length >= lim) { setBusy(''); setMsg(lim === 1 ? t('باقتك تشمل موقعاً واحداً، فلا يمكن نسخه. الترقية إلى «أعمال» تتيح 5 مواقع.', 'Your plan covers one site, so it cannot be copied. Business allows 5 sites.') : t('وصلت إلى عدد المواقع في باقتك (5).', 'You reached the number of sites in your plan (5).')); return; }
    }
    const { data, error } = await s.from('najm_projects').insert({ owner: u.user.id, name: (src.name + ' ' + t('(نسخة)', '(copy)')).slice(0, 80), prompt: src.prompt, kind: src.kind, html: src.html, memory: src.memory, model: src.model, folder: src.folder }).select('id,name,slug,published,html,updated_at,folder').single();
    setBusy('');
    if (error || !data) { setMsg(t('تعذّر نسخ المشروع: ', 'Could not copy: ') + (error?.message || '')); return; }
    setProjects((ps) => [data as P, ...(ps || [])]); setMsg(t('أُنشئت نسخة من المشروع. النسخة غير منشورة.', 'Copy created. It is not published.'));
  }
  async function moveTo(name: string | null) {
    if (!mv) return;
    const v = name ? name.trim().slice(0, 40) : null;
    const { error } = await sb().from('najm_projects').update({ folder: v || null }).eq('id', mv.id);
    if (error) { setMsg(error.message); return; }
    setProjects((ps) => (ps || []).map((x) => (x.id === mv.id ? { ...x, folder: v || null } : x)));
    if (folder && v !== folder && !(projects || []).some((x) => x.id !== mv.id && x.folder === folder)) setFolder('');
    setMv(null); setFname('');
  }
  async function logout() { await sb().auth.signOut(); router.replace('/'); }
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <div className="dash-head">
          <div><span className="eyebrow">{t('لوحة التحكم', 'Dashboard')}</span><h1>{t('مرحباً', 'Hi')}{profile?.full_name ? '، ' + profile.full_name : ''}</h1><ManagedBy /></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Link href="/templates" className="btn btn-ghost">{t('القوالب', 'Templates')}</Link><Link href="/" className="btn btn-mint"><Star size={14} color="#1A0B3D" /> {t('مشروع جديد', 'New project')}</Link></div>
        </div>
        <IncomingHandoffs />
        <div className="stat">
          <div className="card"><span className="muted">{t('النجوم', 'Stars')}</span><b>{profile?.credits ?? '…'}</b></div>
          <div className="card"><span className="muted">{t('الباقة', 'Plan')}</span><b style={{ textTransform: 'capitalize' }}>{profile?.plan ?? '…'}</b>{profile?.plan_expires_at && profile.plan !== 'free' ? <small className="muted">{new Date(profile.plan_expires_at) > new Date() ? t('تتجدد قبل ', 'Renew by ') : t('انتهت ', 'Ended ')}{new Date(profile.plan_expires_at).toLocaleDateString('en-GB')}</small> : null}</div>
          <div className="card" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Link href="/library" className="btn btn-ghost sm">{t('مكتبتي', 'My library')}</Link>
            <Link href="/billing?mode=pack" className="btn btn-ghost sm">{t('شحن النجوم', 'Top up')}</Link>
            {profile?.is_admin && <Link href="/admin" className="btn btn-ghost sm">{t('الإدارة', 'Admin')}</Link>}
            <button className="btn btn-ghost sm" onClick={logout}>{t('تسجيل الخروج', 'Log out')}</button>
          </div>
        </div>
        {projects && <FeatureGuide projects={projects} />}
        <h2 style={{ fontSize: 22, margin: '36px 0 16px' }}>{t('مشاريعك', 'Your projects')}</h2>
        {((projects || []).length + shared.length > 1 || q) && (
          <div className="dsh-search">
            <input className="input" type="search" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث باسم المشروع أو الرابط أو المجلد', 'Search by project name, link or folder')} aria-label={t('بحث في المشاريع', 'Search projects')} />
            {q && <button className="btn btn-ghost sm" onClick={() => setQ('')}>{t('مسح', 'Clear')}</button>}
          </div>)}
        {q && shown.length === 0 && sharedShown.length === 0 && (
          <div className="card empty"><h3>{t('لا توجد مشاريع تطابق بحثك', 'No projects match your search')}</h3><p className="muted">{t('جرّب كلمة أخرى، أو امسح البحث لترى كل مشاريعك.', 'Try another word, or clear the search to see all your projects.')}</p><button className="btn btn-ghost" onClick={() => setQ('')}>{t('امسح البحث', 'Clear search')}</button></div>
        )}
        {projects && projects.length === 0 && shared.length === 0 && (
          <div className="card empty"><Star size={40} /><h3>{t('لا توجد مشاريع بعد', 'Nothing built yet')}</h3><p className="muted">{t('صِف فكرتك بجملة ليبدأ نجم البناء.', 'Describe your idea and Najm starts.')}</p><Link href="/" className="btn btn-mint">{t('ابنِ أول مشروع', 'Build your first site')}</Link></div>
        )}
        {sharedShown.length > 0 && (<>
          <div className="grid g3" style={{ marginBottom: 28 }}>
            {sharedShown.map((p) => (
              <Link key={p.id} href={memberHref(p.id)} className="card proj">
                <div className="thumb">{p.html ? <iframe srcDoc={p.html} sandbox="" loading="lazy" title={p.name} /> : <div className="gen"><Star size={30} /></div>}</div>
                <div className="proj-b"><b>{p.name}</b><span className="badge">{t('مشترك معك', 'Shared with you')} · {roleText(p.id)}</span><span className="muted" style={{ fontSize: 13 }}>{new Date(p.updated_at).toLocaleDateString('en-GB')}</span></div>
              </Link>))}
          </div>
        </>)}
        {folders.length > 0 && (
          <div className="fd-bar">
            <button className={'chip te-chip' + (!folder ? ' on' : '')} onClick={() => setFolder('')}>{t('الكل', 'All')} · {(projects || []).length}</button>
            {folders.map((f) => <button key={f} dir="auto" className={'chip te-chip' + (folder === f ? ' on' : '')} onClick={() => setFolder(f)}>{f} · {(projects || []).filter((p) => p.folder === f).length}</button>)}
          </div>)}
        {msg && <p className="muted" style={{ margin: '0 0 14px', fontSize: 14 }}>{msg}</p>}
        <div className="grid g3">
          {shown.map((p) => (
            <Link key={p.id} href={'/build/' + p.id} className="card proj">
              <div className="thumb">{p.html ? <iframe srcDoc={p.html} sandbox="" loading="lazy" title={p.name} /> : <div className="gen"><Star size={30} /></div>}</div>
              <div className="proj-b"><b>{p.name}</b>
                <span className={'badge' + (p.published ? ' live' : '')}>{p.published ? t('منشور', 'Live') : t('مسودة', 'Draft')}</span>
                <span className="muted" style={{ fontSize: 13 }}>{new Date(p.updated_at).toLocaleDateString('en-GB')}</span>
                <span className="fd-acts"><span className="btn btn-ghost sm" onClick={(e) => { e.preventDefault(); router.push('/p/' + p.id); }}>{t('إدارة النشاط', 'Business')}</span>
                  <span className="btn btn-ghost sm" onClick={(e) => { e.preventDefault(); duplicate(p); }}>{busy === p.id ? '…' : t('نسخ', 'Copy')}</span>
                  <span className="btn btn-ghost sm" onClick={(e) => { e.preventDefault(); setMv(p); setFname(p.folder || ''); }}>{p.folder ? p.folder : t('مجلد', 'Folder')}</span></span></div>
            </Link>
          ))}
        </div>
      </main>
      {mv && (
        <div className="modal-bg" onClick={() => setMv(null)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0 }}>{t('مجلد المشروع', 'Project folder')}</h3>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t('المجلدات ترتّب مشاريعك في هذه الصفحة فقط، ولا تغيّر شيئاً في الموقع نفسه.', 'Folders only organise this page. They change nothing in the site itself.')}</p>
            {folders.length > 0 && <div className="fd-bar" style={{ margin: 0 }}>{folders.map((f) => <button key={f} dir="auto" className={'chip te-chip' + (fname === f ? ' on' : '')} onClick={() => setFname(f)}>{f}</button>)}</div>}
            <input className="input" dir="auto" maxLength={40} value={fname} onChange={(e) => setFname(e.target.value)} placeholder={t('اسم المجلد', 'Folder name')} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-dark sm" disabled={!fname.trim()} onClick={() => moveTo(fname)}>{t('حفظ', 'Save')}</button>
              {mv.folder && <button className="btn btn-ghost sm" onClick={() => moveTo(null)}>{t('إخراج من المجلد', 'Remove from folder')}</button>}
              <button className="btn btn-ghost sm" onClick={() => setMv(null)}>{t('إلغاء', 'Cancel')}</button>
            </div>
          </div>
        </div>)}
    </>
  );
}
