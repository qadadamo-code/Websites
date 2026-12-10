'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase/client';
import { useUI } from '@/components/providers';
import { PLANS as DEF_PLANS, PACKS as DEF_PACKS, WA_ADDON as DEF_WA } from '@/lib/plans';
import { usdLabel } from '@/lib/paddle';
import { refreshPlans, usePlans } from '@/components/usePlans';

type Form = { plans: Record<string, { price: string; credits: string }>; packs: Record<string, { stars: string; price: string }>; wa: string };
const int = (v: string) => (/^\d+$/.test(v.trim()) ? parseInt(v.trim(), 10) : NaN);

/** Owner edits transfer prices and stars without a deploy. Saved to najm_settings through an owner-only RPC. */
export function PlanPricing({ onSaved }: { onSaved?: (msg: string) => void }) {
  const { t } = useUI();
  const eff = usePlans();
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!eff.ready || f) return;
    setF({
      plans: Object.fromEntries(eff.PLANS.filter((p) => p.id !== 'free').map((p) => [p.id, { price: String(p.price), credits: String(p.credits) }])),
      packs: Object.fromEntries(eff.PACKS.map((k) => [k.id, { stars: String(k.stars), price: String(k.price) }])),
      wa: String(eff.WA_ADDON.price),
    });
  }, [eff.ready]); // eslint-disable-line

  if (!f) return <div className="card"><p className="muted">{t('جارٍ التحميل…', 'Loading…')}</p></div>;

  const bad = [
    ...Object.values(f.plans).flatMap((p) => [int(p.price) >= 1 ? '' : 'x', int(p.credits) >= 0 ? '' : 'x']),
    ...Object.values(f.packs).flatMap((p) => [int(p.price) >= 1 ? '' : 'x', int(p.stars) >= 1 ? '' : 'x']),
    int(f.wa) >= 1 ? '' : 'x',
  ].some(Boolean) || new Set(Object.values(f.packs).map((p) => p.stars.trim())).size !== Object.keys(f.packs).length;

  async function save(reset: boolean) {
    if (!f) return;
    setBusy(true); setMsg('');
    const doc = reset ? null : {
      plans: Object.fromEntries(Object.entries(f.plans).map(([k, v]) => [k, { price: int(v.price), credits: int(v.credits) }])),
      packs: Object.fromEntries(Object.entries(f.packs).map(([k, v]) => [k, { stars: int(v.stars), price: int(v.price) }])),
      wa: { price: int(f.wa) },
    };
    const { error } = await sb().rpc('najm_admin_set_plans', { p_doc: doc });
    setBusy(false);
    if (error) { setMsg(/forbidden/.test(error.message) ? t('تعديل الأسعار للمالك فقط.', 'Only an owner can change prices.') : /DUPLICATE_PACK/.test(error.message) ? t('لا يجوز أن تتساوى حزمتان في عدد النجوم.', 'Two packs cannot have the same number of stars.') : /BAD_/.test(error.message) ? t('تحقق من القيم: أرقام صحيحة موجبة فقط.', 'Check the values: positive whole numbers only.') : t('تعمل هذه الميزة بعد تحديث قاعدة البيانات.', 'Needs the database update.')); return; }
    await refreshPlans();
    if (reset) {
      setF({
        plans: Object.fromEntries(DEF_PLANS.filter((p) => p.id !== 'free').map((p) => [p.id, { price: String(p.price), credits: String(p.credits) }])),
        packs: Object.fromEntries(DEF_PACKS.map((k) => [k.id, { stars: String(k.stars), price: String(k.price) }])),
        wa: String(DEF_WA.price),
      });
    }
    const done = reset ? t('أُعيدت الأسعار الافتراضية', 'Default prices restored') : t('حُفظت الأسعار وتظهر للعملاء الآن', 'Prices saved and live for customers');
    setMsg(done); onSaved?.(done);
  }

  const def = (id: string) => DEF_PLANS.find((p) => p.id === id)!;
  const defPack = (id: string) => DEF_PACKS.find((p) => p.id === id)!;
  return (
    <>
      <div className="card acc-card">
        <h2>{t('أسعار الباقات والنجوم', 'Plan prices and stars')}</h2>
        <p className="muted" style={{ marginBottom: 6 }}>{t('يسري تعديل الأسعار على الدفع بالتحويل فقط (إنستاباي وفودافون كاش والتحويل البنكي). أسعار الدفع بالبطاقة ثابتة في Paddle بالدولار ولا تتغير من هنا.', 'Price edits apply to transfer payments only (InstaPay, Vodafone Cash, bank). Card prices are fixed in Paddle in USD and do not change here.')}</p>
        <p className="muted" style={{ marginBottom: 14 }}>{t('تعديل عدد النجوم يسري على كل طرق الدفع، ويُطبَّق عند تفعيل الدفعة. الدفعات المعلّقة تُفعَّل بعدد النجوم الحالي وقت المراجعة. إن أرسل عميل إيصالاً بسعر قديم بعد الحفظ، تطلب منه صفحة الدفع تحديث الصفحة.', 'Star edits apply to every payment method, at activation. Pending payments get the star count in force when reviewed. A customer who submits an old price after a save is asked to reload the page.')}</p>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>{t('الباقة', 'Plan')}</th><th>{t('سعر التحويل شهرياً (جنيه)', 'Transfer price / month (EGP)')}</th><th>{t('النجوم شهرياً', 'Stars / month')}</th><th>{t('سعر البطاقة', 'Card price')}</th></tr></thead>
            <tbody>{Object.entries(f.plans).map(([id, v]) => (
              <tr key={id}>
                <td><b>{t(def(id).ar, def(id).en)}</b><br /><span className="muted">{t('الافتراضي', 'Default')} {def(id).price.toLocaleString('en-US')} · {def(id).credits.toLocaleString('en-US')}</span></td>
                <td><input className="input" dir="ltr" inputMode="numeric" style={{ width: 120 }} value={v.price} onChange={(e) => setF({ ...f, plans: { ...f.plans, [id]: { ...v, price: e.target.value } } })} /></td>
                <td><input className="input" dir="ltr" inputMode="numeric" style={{ width: 120 }} value={v.credits} onChange={(e) => setF({ ...f, plans: { ...f.plans, [id]: { ...v, credits: e.target.value } } })} /></td>
                <td dir="ltr" className="muted">{usdLabel(id) || '—'}<br /><small>{t('ثابت في Paddle', 'fixed in Paddle')}</small></td>
              </tr>))}
              <tr>
                <td><b>{t(DEF_WA.ar, DEF_WA.en)}</b><br /><span className="muted">{t('الافتراضي', 'Default')} {DEF_WA.price.toLocaleString('en-US')}</span></td>
                <td><input className="input" dir="ltr" inputMode="numeric" style={{ width: 120 }} value={f.wa} onChange={(e) => setF({ ...f, wa: e.target.value })} /></td>
                <td className="muted">{t('لا يمنح نجوماً', 'No stars')}</td>
                <td dir="ltr" className="muted">{usdLabel('wa') || '—'}<br /><small>{t('ثابت في Paddle', 'fixed in Paddle')}</small></td>
              </tr>
            </tbody>
          </table>
          <table className="table" style={{ marginTop: 14 }}>
            <thead><tr><th>{t('حزمة النجوم', 'Star pack')}</th><th>{t('عدد النجوم', 'Stars')}</th><th>{t('السعر (جنيه)', 'Price (EGP)')}</th></tr></thead>
            <tbody>{Object.entries(f.packs).map(([id, v]) => (
              <tr key={id}>
                <td><b dir="ltr">{id}</b><br /><span className="muted">{t('الافتراضي', 'Default')} {defPack(id).stars.toLocaleString('en-US')} · {defPack(id).price.toLocaleString('en-US')}</span></td>
                <td><input className="input" dir="ltr" inputMode="numeric" style={{ width: 120 }} value={v.stars} onChange={(e) => setF({ ...f, packs: { ...f.packs, [id]: { ...v, stars: e.target.value } } })} /></td>
                <td><input className="input" dir="ltr" inputMode="numeric" style={{ width: 120 }} value={v.price} onChange={(e) => setF({ ...f, packs: { ...f.packs, [id]: { ...v, price: e.target.value } } })} /></td>
              </tr>))}</tbody>
          </table>
        </div>
        <div className="ad-dact" style={{ marginTop: 14 }}>
          <button className="btn btn-mint" disabled={busy || bad} onClick={() => save(false)}>{t('حفظ الأسعار', 'Save prices')}</button>
          <button className="btn btn-ghost" disabled={busy || !eff.overridden} onClick={() => { if (confirm(t('إعادة كل الأسعار والنجوم إلى القيم الافتراضية؟', 'Restore every price and star count to the defaults?'))) save(true); }}>{t('إعادة الافتراضي', 'Restore defaults')}</button>
          {eff.overridden && eff.doc?.updated_at && <small className="muted">{t('آخر تعديل', 'Last change')} {new Date(eff.doc.updated_at).toLocaleString('en-GB')}</small>}
        </div>
        {bad && <p className="muted" style={{ color: '#FF6B81' }}>{t('أدخل أرقاماً صحيحة موجبة، ولا تكرّر عدد النجوم في حزمتين.', 'Enter positive whole numbers, and do not repeat a star count across packs.')}</p>}
        {msg && <p className="muted">{msg}</p>}
      </div>
    </>
  );
}
