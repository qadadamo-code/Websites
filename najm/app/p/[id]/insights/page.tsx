'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { memberHome } from '@/lib/memberHome';
import { StatsBox } from '@/components/hub/StatsBox';
import '@/components/hub/hub.css';

/** The analytics of a project, read only, for a member invited with the "analyst" role. */
export default function MemberInsights() {
  const { t } = useUI(); const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [p, setP] = useState<{ name: string; published: boolean } | null>(null);
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace('/login?next=/p/' + id + '/insights'); return; }
      const { data: proj } = await s.from('najm_projects').select('id,name,owner,published').eq('id', id).maybeSingle();
      if (!proj) { router.replace('/dashboard'); return; }
      if (proj.owner === u.user.id) { router.replace('/p/' + id + '?tab=stats'); return; }
      const { data: role } = await s.rpc('najm_member_role', { p_project: id });
      if (role !== 'analyst') { router.replace(memberHome(id, role as string | null)); return; }
      setP({ name: proj.name, published: !!proj.published });
    })();
  }, [id, router]);
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <div className="dash-head"><div><span className="eyebrow">{t('التحليلات', 'Analytics')}</span><h1>{p?.name || '…'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{t('دورك في هذا المشروع: التحليلات. ترى الأرقام وتصدّرها، ولا تعدّل شيئاً.', 'Your role in this project: analytics. You see and export the numbers, and change nothing.')}</p></div>
          <Link className="btn btn-ghost" href="/dashboard">{t('مشاريعي', 'My projects')}</Link></div>
        {p && <StatsBox projectId={id} published={p.published} />}
      </main>
    </>
  );
}
