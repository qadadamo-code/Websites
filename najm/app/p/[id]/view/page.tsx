'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { siteUrl } from '@/lib/env';
import { memberHome, memberAccess, type Perm } from '@/lib/memberHome';
import { MemberNav } from '@/components/hub/MemberNav';

type P = { id: string; name: string; slug: string | null; published: boolean; html: string | null; owner: string; updated_at: string };

/** Read-only look at a project for a member invited with the "viewer" role. */
export default function MemberView() {
  const { t } = useUI(); const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [p, setP] = useState<P | null>(null);
  const [wide, setWide] = useState(true);
  const [acc, setAcc] = useState<{ role: string | null; perms: Perm[] }>({ role: null, perms: [] });
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace('/login?next=/p/' + id + '/view'); return; }
      const { data } = await s.from('najm_projects').select('id,name,slug,published,html,owner,updated_at').eq('id', id).maybeSingle();
      if (!data) { router.replace('/dashboard'); return; }
      if (data.owner !== u.user.id) {
        const ma = await memberAccess(s, id);
        if (ma.role !== 'viewer' && ma.role !== 'custom') { router.replace(memberHome(id, ma.role, ma.perms)); return; }
        setAcc(ma);
      }
      setP(data as P);
    })();
  }, [id, router]);
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <div className="dash-head"><div><span className="eyebrow">{t('اطلاع فقط', 'View only')}</span><h1>{p?.name || '…'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{acc.role === 'custom' ? t('لديك في هذا المشروع صلاحيات محددة اختارها صاحبه. تنتقل بين صفحاتك من الأزرار أدناه.', 'You have specific permissions in this project, chosen by its owner. Move between your pages with the buttons below.') : t('دورك في هذا المشروع: مشاهد. ترى الموقع كما هو، ولا يمكنك تعديله.', 'Your role in this project: viewer. You see the site as it is and cannot change it.')}</p></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-ghost" onClick={() => setWide(!wide)}>{wide ? t('عرض الجوال', 'Phone view') : t('عرض الحاسوب', 'Desktop view')}</button>
            {p?.published && p.slug && <a className="btn btn-ghost" href={siteUrl(p.slug)} target="_blank" rel="noopener">{t('افتح الموقع المنشور', 'Open the live site')}</a>}
            <Link className="btn btn-ghost" href="/dashboard">{t('مشاريعي', 'My projects')}</Link>
          </div></div>
        <MemberNav id={id} role={acc.role} perms={acc.perms} here="view" />
        <div className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', justifyContent: 'center', background: 'var(--card-2)' }}>
          {p?.html ? <iframe title={p.name} srcDoc={p.html} sandbox="allow-scripts" style={{ width: wide ? '100%' : 390, height: '78vh', border: 0, background: '#fff' }} />
            : <p className="muted" style={{ padding: 40 }}>{p ? t('لم يُبنَ الموقع بعد.', 'The site is not built yet.') : t('جارٍ التحميل…', 'Loading…')}</p>}
        </div>
      </main>
    </>
  );
}
