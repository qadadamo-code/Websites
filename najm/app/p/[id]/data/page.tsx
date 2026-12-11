'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { memberHome } from '@/lib/memberHome';
import { DataBox } from '@/components/hub/DataBox';
import '@/components/hub/hub.css';

/** The data tables of a project, for a member invited with the "data" role. */
export default function MemberData() {
  const { t } = useUI(); const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace('/login?next=/p/' + id + '/data'); return; }
      const { data: proj } = await s.from('najm_projects').select('id,name,owner').eq('id', id).maybeSingle();
      if (!proj) { router.replace('/dashboard'); return; }
      if (proj.owner === u.user.id) { router.replace('/p/' + id + '?tab=data'); return; }
      const { data: role } = await s.rpc('najm_member_role', { p_project: id });
      if (role !== 'data') { router.replace(memberHome(id, role as string | null)); return; }
      setName(proj.name);
    })();
  }, [id, router]);
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <div className="dash-head"><div><span className="eyebrow">{t('إدارة البيانات', 'Data')}</span><h1>{name || '…'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{t('دورك في هذا المشروع: البيانات. تدير الجداول وسجلاتها وحقولها، ولا تعدّل الموقع.', 'Your role in this project: data. You manage the tables, their rows and fields, and cannot change the site.')}</p></div>
          <Link className="btn btn-ghost" href="/dashboard">{t('مشاريعي', 'My projects')}</Link></div>
        {name && <DataBox projectId={id} member />}
      </main>
    </>
  );
}
