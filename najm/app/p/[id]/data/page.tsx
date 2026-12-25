'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import { memberHome, memberAccess, type Perm } from '@/lib/memberHome';
import { MemberNav } from '@/components/hub/MemberNav';
import { DataBox } from '@/components/hub/DataBox';
import '@/components/hub/hub.css';

/** The data tables of a project, for a member invited with the "data" role. */
export default function MemberData() {
  const { t } = useUI(); const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState<string | null>(null);
  const [acc, setAcc] = useState<{ role: string | null; perms: Perm[] }>({ role: null, perms: [] });
  useEffect(() => {
    (async () => {
      const s = sb();
      const { data: u } = await s.auth.getUser();
      if (!u.user) { router.replace('/login?next=/p/' + id + '/data'); return; }
      const { data: proj } = await s.from('najm_projects').select('id,name,owner').eq('id', id).maybeSingle();
      if (!proj) { router.replace('/dashboard'); return; }
      if (proj.owner === u.user.id) { router.replace('/p/' + id + '?tab=data'); return; }
      const ma = await memberAccess(s, id);
      if (!ma.perms.includes('data')) { router.replace(memberHome(id, ma.role, ma.perms)); return; }
      setAcc(ma);
      setName(proj.name);
    })();
  }, [id, router]);
  return (
    <>
      <Header minimal />
      <main className="wrap">
        <div className="dash-head"><div><span className="eyebrow">{t('إدارة البيانات', 'Data')}</span><h1>{name || '…'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{acc.role === 'custom' ? t('لديك في هذا المشروع صلاحيات محددة اختارها صاحبه. تنتقل بين صفحاتك من الأزرار أدناه.', 'You have specific permissions in this project, chosen by its owner. Move between your pages with the buttons below.') : t('دورك في هذا المشروع: البيانات. تدير الجداول وسجلاتها وحقولها، ولا تعدّل الموقع.', 'Your role in this project: data. You manage the tables, their rows and fields, and cannot change the site.')}</p></div>
          <Link className="btn btn-ghost" href="/dashboard">{t('مشاريعي', 'My projects')}</Link></div>
        <MemberNav id={id} role={acc.role} perms={acc.perms} here="data" />
        {name && <DataBox projectId={id} member />}
      </main>
    </>
  );
}
