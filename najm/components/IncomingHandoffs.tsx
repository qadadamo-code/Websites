'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type In = { id: number; project: string; from: string; keep_access: boolean; created_at: string };

/** Projects someone asked to hand over to this account: accept (become the owner) or decline. */
export function IncomingHandoffs() {
  const { t } = useUI(); const router = useRouter();
  const [list, setList] = useState<In[]>([]); const [busy, setBusy] = useState<number | null>(null); const [err, setErr] = useState('');
  useEffect(() => { sb().rpc('najm_transfers_incoming').then(({ data, error }) => setList(error ? [] : ((data as In[]) || []))); }, []);
  async function answer(x: In, ok: boolean) {
    if (ok && !window.confirm(t(`قبول مشروع «${x.project}»؟ يصبح في حسابك وتُدفع تكاليفه من رصيدك.`, `Accept "${x.project}"? It moves to your account and is paid from your balance.`))) return;
    setBusy(x.id); setErr('');
    const { data, error } = await sb().rpc('najm_transfer_answer', { p_id: x.id, p_accept: ok });
    setBusy(null);
    if (error) { setErr(t('تعذّر تنفيذ الطلب. ربما أُلغي أو انتهت مدته.', 'Could not do that. It may have been cancelled or expired.')); return; }
    setList((l) => l.filter((y) => y.id !== x.id));
    if (ok && data) router.push('/p/' + data);
  }
  if (!list.length) return null;
  return (
    <div className="card ih">
      <b>{t('مشاريع بانتظار قبولك', 'Projects waiting for you')}</b>
      {err && <div className="err">{err}</div>}
      {list.map((x) => (
        <div key={x.id} className="ih-row">
          <span>{t(`يريد ${x.from} نقل مشروع «${x.project}» إلى حسابك`, `${x.from} wants to hand "${x.project}" to your account`)}{x.keep_access ? t('، ويبقى عضواً محرراً فيه.', ', staying on as an editor.') : '.'}</span>
          <div><button className="btn btn-mint sm" disabled={busy === x.id} onClick={() => answer(x, true)}>{t('قبول', 'Accept')}</button> <button className="btn btn-ghost sm" disabled={busy === x.id} onClick={() => answer(x, false)}>{t('رفض', 'Decline')}</button></div>
        </div>
      ))}
    </div>
  );
}
