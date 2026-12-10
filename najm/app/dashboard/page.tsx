'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { Star } from '@/components/Logo';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
type P = { id: string; name: string; slug: string | null; published: boolean; html: string | null; updated_at: string };
export default function Dashboard() {
  const { t } = useUI(); const router = useRouter();
  const [projects, setProjects] = useState<P[] | null>(null);
  const [shared, setShared] = useState<P[]>([]);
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
      const { data } = await s.from('najm_projects').select('id,name,slug,published,html,updated_at').eq('owner', u.user.id).order('updated_at', { ascending: false });
      setProjects(data || []);
      // projects other people invited this account to
      const mail = (u.user.email || '').toLowerCase();
      if (mail) {
        const { data: ms } = await s.from('najm_members').select('project_id').eq('email', mail);
        const ids = (ms || []).map((m) => m.project_id);
        if (ids.length) { const { data: sh } = await s.from('najm_projects').select('id,name,slug,published,html,updated_at').in('id', ids).order('updated_at', { ascending: false }); setShared(sh || []); }
      }
    })();
  }, [router]);
  async function logout() { await sb().auth.signOut(); router.replace('/'); }
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <div className="dash-head">
          <div><span className="eyebrow">{t('لوحة التحكم', 'Dashboard')}</span><h1>{t('مرحباً', 'Hi')}{profile?.full_name ? '، ' + profile.full_name : ''}</h1></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><Link href="/templates" className="btn btn-ghost">{t('القوالب', 'Templates')}</Link><Link href="/" className="btn btn-mint"><Star size={14} color="#1A0B3D" /> {t('مشروع جديد', 'New project')}</Link></div>
        </div>
        <div className="stat">
          <div className="card"><span className="muted">{t('النجوم', 'Stars')}</span><b>{profile?.credits ?? '…'}</b></div>
          <div className="card"><span className="muted">{t('الباقة', 'Plan')}</span><b style={{ textTransform: 'capitalize' }}>{profile?.plan ?? '…'}</b>{profile?.plan_expires_at && profile.plan !== 'free' ? <small className="muted">{new Date(profile.plan_expires_at) > new Date() ? t('تتجدد قبل ', 'Renew by ') : t('انتهت ', 'Ended ')}{new Date(profile.plan_expires_at).toLocaleDateString('en-GB')}</small> : null}</div>
          <div className="card" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Link href="/billing" className="btn btn-ghost sm">{t('شحن النجوم', 'Top up')}</Link>
            {profile?.is_admin && <Link href="/admin" className="btn btn-ghost sm">{t('الإدارة', 'Admin')}</Link>}
            <button className="btn btn-ghost sm" onClick={logout}>{t('تسجيل الخروج', 'Log out')}</button>
          </div>
        </div>
        <h2 style={{ fontSize: 22, margin: '36px 0 16px' }}>{t('مشاريعك', 'Your projects')}</h2>
        {projects && projects.length === 0 && shared.length === 0 && (
          <div className="card empty"><Star size={40} /><h3>{t('لا توجد مشاريع بعد', 'Nothing built yet')}</h3><p className="muted">{t('صِف فكرتك بجملة ليبدأ نجم البناء.', 'Describe your idea and Najm starts.')}</p><Link href="/" className="btn btn-mint">{t('ابنِ أول مشروع', 'Build your first site')}</Link></div>
        )}
        {shared.length > 0 && (<>
          <div className="grid g3" style={{ marginBottom: 28 }}>
            {shared.map((p) => (
              <Link key={p.id} href={'/build/' + p.id} className="card proj">
                <div className="thumb">{p.html ? <iframe srcDoc={p.html} sandbox="" loading="lazy" title={p.name} /> : <div className="gen"><Star size={30} /></div>}</div>
                <div className="proj-b"><b>{p.name}</b><span className="badge">{t('مشترك معك', 'Shared with you')}</span><span className="muted" style={{ fontSize: 13 }}>{new Date(p.updated_at).toLocaleDateString('en-GB')}</span></div>
              </Link>))}
          </div>
        </>)}
        <div className="grid g3">
          {projects?.map((p) => (
            <Link key={p.id} href={'/build/' + p.id} className="card proj">
              <div className="thumb">{p.html ? <iframe srcDoc={p.html} sandbox="" loading="lazy" title={p.name} /> : <div className="gen"><Star size={30} /></div>}</div>
              <div className="proj-b"><b>{p.name}</b>
                <span className={'badge' + (p.published ? ' live' : '')}>{p.published ? t('منشور', 'Live') : t('مسودة', 'Draft')}</span>
                <span className="muted" style={{ fontSize: 13 }}>{new Date(p.updated_at).toLocaleDateString('en-GB')}</span>
                <span style={{ display: 'flex', gap: 6, marginTop: 4 }}><span className="btn btn-ghost sm" onClick={(e) => { e.preventDefault(); router.push('/p/' + p.id); }}>{t('إدارة النشاط', 'Business')}</span></span></div>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
