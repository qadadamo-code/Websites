'use client';
import Link from 'next/link';
import { useUI } from '@/components/providers';
import type { Perm } from '@/lib/memberHome';

type Here = 'orders' | 'store' | 'data' | 'analytics' | 'view';
/** Links between the pages of a member with a custom role (shown only when they have more than one). */
export function MemberNav({ id, role, perms, here }: { id: string; role: string | null; perms: Perm[]; here: Here }) {
  const { t } = useUI();
  if (role !== 'custom') return null;
  const items: [string, string, string, boolean][] = [];
  if (perms.includes('edit')) items.push([`/build/${id}`, 'تعديل الموقع', 'Edit the site', false]);
  if (perms.includes('orders')) items.push([`/p/${id}/orders`, 'الطلبات', 'Orders', here === 'orders']);
  if (perms.includes('store') || perms.includes('finance')) items.push([`/p/${id}/store`, 'المتجر', 'Store', here === 'store']);
  if (perms.includes('data')) items.push([`/p/${id}/data`, 'البيانات', 'Data', here === 'data']);
  if (perms.includes('analytics')) items.push([`/p/${id}/insights`, 'التحليلات', 'Analytics', here === 'analytics']);
  items.push([`/p/${id}/view`, 'معاينة الموقع', 'View the site', here === 'view']);
  if (items.length < 2) return null;
  return (
    <nav className="kinds mnav" aria-label={t('صفحات صلاحياتك', 'Your pages')}>
      {items.map(([href, ar, en, on]) => <Link key={href} href={href} className={'kind' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined}>{t(ar, en)}</Link>)}
    </nav>
  );
}
