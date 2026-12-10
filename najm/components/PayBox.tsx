'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useUI } from '@/components/providers';
import { sb } from '@/lib/supabase/client';

type St = { enabled: boolean; public_key: string | null; integration_ids: number[]; secret_hint: string | null; has_hmac: boolean; updated_at: string | null };
type Ord = { ref: string; items: { name: string; qty: number }[]; total: number; customer: { name?: string; phone?: string }; verified: boolean; status: string; method: string | null; created_at: string; paid_at: string | null };

/** Online payment inside the published site, with the owner's own Paymob account. */
export function PayBox({ projectId, slug, published }: { projectId: string; slug: string | null; published: boolean }) {
  const { t } = useUI();
  const [st, setSt] = useState<St | null>(null);
  const [miss, setMiss] = useState(false);
  const [f, setF] = useState({ pub: '', sec: '', hmac: '', ids: '', on: true });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [ords, setOrds] = useState<Ord[]>([]);
  const [open, setOpen] = useState(false);
  const [paidPlan, setPaidPlan] = useState(true);

  const load = useCallback(async () => {
    const s = sb();
    const [{ data, error }, { data: o }] = await Promise.all([
      s.rpc('najm_pay_keys_status', { p_project: projectId }),
      s.from('najm_pay_orders').select('ref,items,total,customer,verified,status,method,created_at,paid_at').eq('project_id', projectId).order('created_at', { ascending: false }).limit(50),
    ]);
    if (error) { setMiss(true); return; }
    const { data: u } = await s.auth.getUser();
    if (u.user) {
      const { data: pf } = await s.from('najm_profiles').select('plan,plan_expires_at,is_admin').eq('id', u.user.id).single();
      const pr = pf as { plan: string; plan_expires_at: string | null; is_admin?: boolean } | null;
      if (pr) setPaidPlan(!!pr.is_admin || (pr.plan !== 'free' && (!pr.plan_expires_at || new Date(pr.plan_expires_at) > new Date())));
    }
    const d = data as St; setSt(d); setOrds((o as Ord[]) || []);
    setF((x) => ({ ...x, pub: d.public_key || '', ids: (d.integration_ids || []).join(', '), on: d.enabled || !d.public_key }));
    setOpen(!d.public_key);
  }, [projectId]);
  useEffect(() => { load(); }, [load]);

  async function save(enable?: boolean) {
    setMsg(null);
    const ids = f.ids.split(/[\s,،]+/).map((x) => parseInt(x, 10)).filter((n) => Number.isFinite(n) && n > 0);
    const on = enable ?? f.on;
    if (on) {
      if (!f.pub.trim() || (!f.sec.trim() && !st?.secret_hint) || (!f.hmac.trim() && !st?.has_hmac) || !ids.length) { setMsg({ ok: false, text: t('أكمل المفتاح العام والسري وHMAC ورقم وسيلة دفع واحدة على الأقل.', 'Fill in the public key, secret key, HMAC and at least one integration ID.') }); return; }
      if (!/^(egy|are|omn|sau|pak)_pk_(test|live)_/.test(f.pub.trim())) { setMsg({ ok: false, text: t('المفتاح العام يبدأ عادة بـ egy_pk_live_ أو egy_pk_test_. انسخه من لوحة Paymob.', 'The public key usually starts with egy_pk_live_ or egy_pk_test_.') }); return; }
      if (f.sec.trim() && !/^(egy|are|omn|sau|pak)_sk_(test|live)_/.test(f.sec.trim())) { setMsg({ ok: false, text: t('المفتاح السري يبدأ عادة بـ egy_sk_live_ أو egy_sk_test_.', 'The secret key usually starts with egy_sk_live_ or egy_sk_test_.') }); return; }
      const mode = (k: string) => (k.includes('_test_') ? 'test' : 'live');
      if (f.sec.trim() && mode(f.pub) !== mode(f.sec)) { setMsg({ ok: false, text: t('المفتاحان من وضعين مختلفين (تجريبي وحقيقي). استخدم مفتاحين من نفس الوضع.', 'The two keys are from different modes (test and live).') }); return; }
    }
    setBusy(true);
    const { data, error } = await sb().rpc('najm_pay_keys_save', { p_project: projectId, p_public: f.pub, p_secret: f.sec, p_hmac: f.hmac, p_integrations: ids, p_enabled: on });
    setBusy(false);
    if (error) { setMsg({ ok: false, text: t('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save.') }); return; }
    setSt(data as St); setF((x) => ({ ...x, sec: '', hmac: '', on })); setOpen(false);
    setMsg({ ok: true, text: on ? t('تم. يظهر زر «ادفع أونلاين» في موقعك المنشور خلال دقيقة.', 'Done. The Pay online button shows on your live site within a minute.') : t('أوقفت الدفع الإلكتروني. تبقى مفاتيحك محفوظة.', 'Online payment is off. Your keys stay saved.') });
  }

  if (miss) return <div className="card"><p className="muted">{t('الدفع الإلكتروني قيد التفعيل على المنصة. جرّب بعد قليل.', 'Online payment is being switched on for the platform. Try again shortly.')}</p></div>;
  if (!st) return <div className="card"><p className="muted">…</p></div>;
  const live = st.enabled && paidPlan;
  const paid = ords.filter((o) => o.status === 'paid');
  const sum = paid.reduce((a, o) => a + Number(o.total), 0);
  const testMode = (st.public_key || '').includes('_test_');
  const fmt = (n: number) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card pay-hero">
        <div className="pay-hero-top">
          <div>
            <span className={'pay-dot' + (live ? ' on' : '')} />
            <b style={{ fontSize: 18 }}>{live ? t('موقعك يستقبل الدفع الإلكتروني', 'Your site takes online payments') : t('الدفع الإلكتروني في موقعك', 'Online payment on your site')}</b>
            {live && testMode && <span className="badge" style={{ marginInlineStart: 8 }}>{t('وضع تجريبي', 'Test mode')}</span>}
            <p className="muted" style={{ margin: '6px 0 0' }}>{t('عملاؤك يدفعون بالبطاقة أو المحفظة الإلكترونية من داخل موقعك، والمبلغ يذهب إلى حسابك في Paymob مباشرة. نجم لا يلمس أموالك ولا يأخذ عمولة.', 'Customers pay by card or mobile wallet on your site, straight into your own Paymob account. Najm never touches the money and takes no commission.')}</p>
          </div>
          {st.public_key && <button className={'btn ' + (st.enabled ? 'btn-ghost' : 'btn-mint')} disabled={busy} onClick={() => save(!st.enabled)}>{st.enabled ? t('إيقاف', 'Turn off') : t('تشغيل', 'Turn on')}</button>}
        </div>
        {!paidPlan && <div className="err" style={{ marginTop: 12 }}>{t('الدفع الإلكتروني متاح في الباقات المدفوعة. ', 'Online payment is part of the paid plans. ')}<Link href="/billing">{t('اختر باقة', 'Choose a plan')}</Link></div>}
        {paidPlan && st.enabled && !published && <p className="muted" style={{ marginTop: 10 }}>{t('انشر الموقع ليظهر زر الدفع للعملاء.', 'Publish the site so customers see the pay button.')}</p>}
        {paid.length > 0 && (
          <div className="stat s3" style={{ marginTop: 16 }}>
            <div className="card"><span className="muted">{t('مدفوعات مؤكدة', 'Confirmed payments')}</span><b>{paid.length}</b></div>
            <div className="card"><span className="muted">{t('إجمالي المحصَّل', 'Collected')}</span><b>{fmt(sum)} <small className="muted" style={{ fontSize: 14 }}>EGP</small></b></div>
            <div className="card"><span className="muted">{t('متوسط الطلب', 'Average order')}</span><b>{fmt(sum / paid.length)}</b></div>
          </div>)}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <b>{t('ربط حساب Paymob', 'Connect your Paymob account')}</b>
          {st.public_key && !open && <button className="btn btn-ghost sm" onClick={() => setOpen(true)}>{t('تعديل المفاتيح', 'Edit keys')}</button>}
        </div>
        {st.public_key && !open ? (
          <p className="muted" dir="ltr" style={{ margin: 0, fontSize: 13 }}>{st.public_key.slice(0, 18)}… · secret {st.secret_hint || '—'} · HMAC {st.has_hmac ? '✓' : '—'} · IDs {(st.integration_ids || []).join(', ')}</p>
        ) : (<>
          <ol className="muted pay-steps">
            <li>{t('افتح لوحة Paymob، ثم «الإعدادات» وانسخ المفتاح العام والمفتاح السري وHMAC.', 'In the Paymob dashboard, open Settings and copy the public key, secret key and HMAC.')}</li>
            <li>{t('من «وسائل الدفع» (Payment Integrations) انسخ رقم كل وسيلة تريدها: البطاقة، المحفظة، فوري…', 'From Payment Integrations, copy the ID of each method you want: card, wallet, kiosk…')}</li>
            <li>{t('ابدأ بمفاتيح الوضع التجريبي لتجرّب، ثم بدّلها بالحقيقية.', 'Start with test keys to try it, then switch to live keys.')}</li>
          </ol>
          <label className="field">{t('المفتاح العام (Public key)', 'Public key')}<input className="input" dir="ltr" autoComplete="off" value={f.pub} onChange={(e) => setF({ ...f, pub: e.target.value })} placeholder="egy_pk_live_…" /></label>
          <label className="field">{t('المفتاح السري (Secret key)', 'Secret key')}<input className="input" dir="ltr" type="password" autoComplete="new-password" value={f.sec} onChange={(e) => setF({ ...f, sec: e.target.value })} placeholder={st.secret_hint ? t('محفوظ ', 'Saved ') + st.secret_hint + t('، اتركه فارغاً للإبقاء عليه', ', leave empty to keep it') : 'egy_sk_live_…'} /></label>
          <label className="field">HMAC<input className="input" dir="ltr" type="password" autoComplete="new-password" value={f.hmac} onChange={(e) => setF({ ...f, hmac: e.target.value })} placeholder={st.has_hmac ? t('محفوظ، اتركه فارغاً للإبقاء عليه', 'Saved, leave empty to keep it') : ''} /></label>
          <label className="field">{t('أرقام وسائل الدفع (Integration IDs)', 'Integration IDs')}<input className="input" dir="ltr" value={f.ids} onChange={(e) => setF({ ...f, ids: e.target.value })} placeholder="4512345, 4512346" /></label>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t('المفتاح السري وHMAC لا يُعرضان بعد الحفظ، ولا تصل إليهما صفحات موقعك.', 'The secret key and HMAC are never shown again and never reach your site pages.')}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-mint" disabled={busy} onClick={() => save(true)}>{busy ? '…' : t('احفظ وفعّل', 'Save and turn on')}</button>
            {st.public_key && <button className="btn btn-ghost" onClick={() => setOpen(false)}>{t('إلغاء', 'Cancel')}</button>}
          </div>
        </>)}
        {msg && <div className={msg.ok ? 'ok' : 'err'}>{msg.text}</div>}
      </div>

      <div className="card">
        <b>{t('كيف يظهر في موقعك', 'How it shows on your site')}</b>
        <p className="muted" style={{ margin: '6px 0 0' }}>{t('المواقع الجديدة تأتي بزر «ادفع أونلاين» بجانب زر الطلب عبر واتساب. لموقع قديم اكتب لنجم في المحرر: «أضف الدفع الإلكتروني لكل منتج». يتحقق نجم من أن اسم كل منتج وسعره موجودان في صفحتك، وينبّهك إن لم يتطابقا.', 'New sites come with a Pay online button next to the WhatsApp order button. For an older site, ask Najm in the editor: "add online payment to each product". Najm checks each paid item name and price against your page and flags any that do not match.')}</p>
        {slug && <Link className="btn btn-ghost sm" style={{ marginTop: 10 }} href={'/build/' + projectId}>{t('افتح المحرر', 'Open the editor')}</Link>}
      </div>

      {ords.length > 0 && (
        <div className="card">
          <b>{t('آخر عمليات الدفع', 'Latest payments')}</b>
          <div style={{ overflowX: 'auto', marginTop: 10 }}><table className="table"><thead><tr><th>{t('العميل', 'Customer')}</th><th>{t('الطلب', 'Order')}</th><th>{t('المبلغ', 'Amount')}</th><th>{t('الحالة', 'Status')}</th><th>{t('الوقت', 'Time')}</th></tr></thead>
            <tbody>{ords.map((o) => (
              <tr key={o.ref}><td>{o.customer?.name || '—'}<br /><small className="muted" dir="ltr">{o.customer?.phone}</small></td>
                <td style={{ fontSize: 13 }}>{(o.items || []).map((i) => `${i.qty} × ${i.name}`).join('، ')}
                  {o.status === 'paid' && !o.verified && <div className="pay-warn">{t('السعر أو الاسم لا يطابق صفحتك، راجع المبلغ قبل التسليم', 'Price or name does not match your page, check the amount before delivering')}</div>}</td>
                <td dir="ltr">{fmt(o.total)}</td>
                <td><span className={'badge' + (o.status === 'paid' ? ' live' : '')}>{o.status === 'paid' ? t('مدفوع', 'Paid') : o.status === 'failed' ? t('لم يكتمل', 'Failed') : t('بانتظار الدفع', 'Pending')}</span></td>
                <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{new Date(o.paid_at || o.created_at).toLocaleString('en-GB')}</td></tr>))}</tbody></table></div>
        </div>)}
    </div>
  );
}
