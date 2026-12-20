'use client';
import { useCallback, useEffect, useState } from 'react';
import { Check, EyeOff, Trash2 } from 'lucide-react';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

// Product reviews written by the store's visitors (schema v91). Nothing appears on the site before the owner approves it.

type Review = { id: number; product: string; name: string; rating: number; body: string; status: 'pending' | 'approved' | 'hidden'; verified: boolean; created_at: string };
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

export function ReviewsBox({ projectId, say }: { projectId: string; say: (ok: string, err?: string) => void }) {
  const { t } = useUI();
  const [rows, setRows] = useState<Review[] | null>(null);
  const [off, setOff] = useState(false);
  const [delAsk, setDelAsk] = useState<number | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb().from('najm_product_reviews').select('id,product,name,rating,body,status,verified,created_at').eq('project_id', projectId).order('created_at', { ascending: false }).limit(300);
    if (error) { setOff(true); setRows([]); return; }
    setRows((data as Review[]) || []);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  async function setStatus(r: Review, status: Review['status']) {
    const { error } = await sb().from('najm_product_reviews').update({ status }).eq('id', r.id).eq('project_id', projectId);
    if (error) { say('', t('لم يُحفظ.', 'Not saved.')); return; }
    say(status === 'approved' ? t('ظهر التقييم في المتجر. قد يتأخر ظهوره دقيقة.', 'The review is now on the store. It may take a minute to show.') : t('أُخفي التقييم من المتجر.', 'The review is hidden from the store.'));
    load();
  }
  async function del(r: Review) {
    if (delAsk !== r.id) { setDelAsk(r.id); return; }
    setDelAsk(null);
    const { error } = await sb().from('najm_product_reviews').delete().eq('id', r.id).eq('project_id', projectId);
    if (error) { say('', t('لم يُحذف.', 'Not deleted.')); return; }
    say(t('حُذف التقييم.', 'Review deleted.')); load();
  }

  if (off) return <div className="db-main"><p className="muted">{t('التقييمات غير مفعّلة بعد على هذا الخادم.', 'Reviews are not switched on yet.')}</p></div>;
  if (!rows) return <div className="db-main"><p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p></div>;
  const pending = rows.filter((r) => r.status === 'pending').length;
  const LABEL: Record<Review['status'], [string, string]> = { pending: ['بانتظار موافقتك', 'Waiting for you'], approved: ['ظاهر في المتجر', 'On the store'], hidden: ['مخفي', 'Hidden'] };
  return (
    <div className="db-main">
      <div className="db-tools"><span className="muted">{t('تقييمات زوار متجرك للمنتجات. لا يظهر أي تقييم في المتجر قبل موافقتك. علامة «مشترٍ» تعني أن صاحب التقييم كتب رقم طلب فيه هذا المنتج.', 'Reviews from your store visitors. Nothing shows on the store before you approve it. "Buyer" means the reviewer gave an order number that contains this product.')}</span></div>
      {pending > 0 && <p className="muted">{t(`${pending} تقييم بانتظار موافقتك.`, `${pending} waiting for your approval.`)}</p>}
      {rows.length === 0 && <p className="muted">{t('لا تقييمات بعد. لتظهر خانة التقييم في متجرك، اطلب من نجم: «أضف تقييمات العملاء تحت كل منتج».', 'No reviews yet. To show the review box on your store, ask Najm: "add customer reviews under each product".')}</p>}
      {rows.length > 0 && (
        <div className="db-tb"><table>
          <thead><tr><th>{t('المنتج', 'Product')}</th><th>{t('التقييم', 'Rating')}</th><th>{t('الاسم والنص', 'Name and text')}</th><th>{t('الحالة', 'Status')}</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td dir="auto">{r.product}</td>
              <td style={{ whiteSpace: 'nowrap' }} aria-label={`${r.rating}/5`}>{stars(r.rating)}</td>
              <td dir="auto"><b>{r.name}</b>{r.verified && <span className="muted"> · {t('مشترٍ', 'Buyer')}</span>}<br />{r.body}<br /><span className="muted">{String(r.created_at).slice(0, 10)}</span></td>
              <td>{t(LABEL[r.status][0], LABEL[r.status][1])}</td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {r.status !== 'approved' && <button className="btn btn-primary sm" onClick={() => setStatus(r, 'approved')}><Check size={13} /> {t('وافق', 'Approve')}</button>}{' '}
                {r.status === 'approved' && <button className="btn btn-ghost sm" onClick={() => setStatus(r, 'hidden')}><EyeOff size={13} /> {t('أخفِ', 'Hide')}</button>}{' '}
                <button className="btn btn-ghost sm" onClick={() => del(r)}><Trash2 size={13} /> {delAsk === r.id ? t('تأكيد الحذف', 'Confirm delete') : t('حذف', 'Delete')}</button>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}
