'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';
import '@/components/hub/hub.css';
import { memberHome, memberAccess, type Perm } from '@/lib/memberHome';
import { MemberNav } from '@/components/hub/MemberNav';
import { StoreBox } from '@/components/hub/StoreBox';

/** The store for a member with the products-and-stock role (products, stock, coupons) or the accountant role
 *  (sales, profit, expenses), schema v107. The owner and editors use the full store in the project hub. */
export default function MemberStore() {
  const { t } = useUI(); const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [name, setName] = useState('');
  const [acc, setAcc] = useState<{ role: string | null; perms: Perm[] } | null>(null);
  const load = useCallback(async () => {
    const s = sb();
    const { data: u } = await s.auth.getUser();
    if (!u.user) { router.replace('/login?next=/p/' + id + '/store'); return; }
    const { data: proj } = await s.from('najm_projects').select('id,name,owner').eq('id', id).maybeSingle();
    if (!proj) { router.replace('/dashboard'); return; }
    if (proj.owner === u.user.id) { router.replace('/p/' + id + '?tab=store'); return; }
    const ma = await memberAccess(s, id);
    if (!ma.perms.includes('store') && !ma.perms.includes('finance')) { router.replace(memberHome(id, ma.role, ma.perms)); return; }
    setName(proj.name); setAcc(ma);
  }, [id, router]);
  useEffect(() => { load(); }, [load]);
  const only: ('pos' | 'products' | 'stock' | 'coupons' | 'report' | 'expenses')[] = [];
  if (acc?.perms.includes('store')) only.push('pos', 'products', 'stock', 'coupons');
  if (acc?.perms.includes('finance')) only.push('report', 'expenses');
  return (
    <>
      <Header minimal />
      <main className="wrap hub ord-wrap">
        <div className="dash-head"><div><span className="eyebrow">{t('المتجر', 'Store')}</span><h1>{name || '…'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{acc?.perms.includes('finance') && !acc.perms.includes('store') ? t('تطّلع هنا على المبيعات والأرباح، وتسجّل مصروفات المتجر.', 'Here you see sales and profit and record the store\'s expenses.') : t('تدير هنا المنتجات وأسعارها وصورها، والمخزون والكوبونات.', 'Here you manage products, prices, photos, stock and coupons.')}</p></div>
          <Link className="btn btn-ghost" href="/dashboard">{t('مشاريعي', 'My projects')}</Link></div>
        {acc && <MemberNav id={id} role={acc.role} perms={acc.perms} here="store" />}
        {acc && only.length > 0 ? <StoreBox projectId={id} only={only} /> : <p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p>}
      </main>
    </>
  );
}
