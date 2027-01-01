'use client';
import { useState } from 'react';
import { Plus, Copy, Camera, ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useApp, usePoll, fmt, ago } from '@/lib/ctx';
import { rpc, upload } from '@/lib/api';
import { Top, TabBar, Sheet, Spin, Skel } from '@/components/ui';
import { useNeedLogin, Loading } from '@/components/guard';

export default function WalletPage() {
  const ok = useNeedLogin(); const { L, lang, fail, toast } = useApp();
  const { data: w, setData } = usePoll<any>(() => rpc('tam_wallet'), 15000, [ok]);
  const [open, setOpen] = useState(false); const [amt, setAmt] = useState(200); const [rec, setRec] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (!ok) return <Loading />;
  const copy = (s: string) => { navigator.clipboard?.writeText(s); toast(L('اتنسخ', 'Copied')); };
  const kinds: Record<string, string> = { commission: L('عمولة', 'Commission'), topup: L('شحن', 'Top-up'), adjust: L('تسوية', 'Adjustment'), refund: L('استرداد', 'Refund') };
  return (
    <main className="shell">
      <Top title={L('المحفظة', 'Wallet')} />
      {!w ? <Skel h={120} /> : (<div className="col gap16">
        <div className="snap col gap6">
          <span className="small" style={{ opacity: .7 }}>{L('رصيدك', 'Balance')}</span>
          <b className="num" style={{ fontSize: 44, letterSpacing: '-.03em', color: Number(w.balance) < 0 ? '#FFB199' : '#fff' }} dir="ltr">{fmt(w.balance)} <small style={{ fontSize: 16, opacity: .6 }}>EGP</small></b>
          <span className="tiny" style={{ opacity: .7 }}>{L('الطلبات بتقف لو الرصيد نزل تحت', 'Jobs pause below')} <span className="num" dir="ltr">-{fmt(w.neg_limit)}</span></span>
          <button className="btn brand mt8" onClick={() => setOpen(true)}><Plus size={18} />{L('اشحن رصيد', 'Top up')}</button>
        </div>
        <div className="row gap6">
          <div className="card grow"><div className="tiny muted">{L('دخلك الأسبوع ده', 'This week')}</div><b className="num" style={{ fontSize: 22 }}>{fmt(w.earned_week)}</b></div>
          <div className="card grow"><div className="tiny muted">{L('الشهر ده', 'This month')}</div><b className="num" style={{ fontSize: 22 }}>{fmt(w.earned_month)}</b> <span className="tiny muted num">· {w.jobs_month} {L('شغلانة', 'jobs')}</span></div>
        </div>
        <h3 className="h3">{L('الحركات', 'Activity')}</h3>
        {w.tx.length === 0 && <p className="muted small">{L('لسه مفيش حركات', 'No activity yet')}</p>}
        {w.tx.map((t: any) => (
          <div key={t.id} className="card flat row" style={{ padding: 12 }}>
            <span className="iconbtn" style={{ background: Number(t.amount) >= 0 ? 'color-mix(in srgb,var(--ok) 15%,transparent)' : 'var(--soft)' }}>{Number(t.amount) >= 0 ? <ArrowDownLeft size={18} color="var(--ok)" /> : <ArrowUpRight size={18} />}</span>
            <div className="grow"><b className="small">{kinds[t.kind] || t.kind}</b><div className="tiny muted">{t.note} · {ago(t.created_at, lang)}</div></div>
            <div className="col" style={{ alignItems: 'flex-end', gap: 2 }}><b className="num" dir="ltr">{Number(t.amount) > 0 ? '+' : ''}{fmt(t.amount)}</b>
              {t.status !== 'done' && <span className={`pill ${t.status === 'pending' ? 'warn' : 'bad'}`}>{t.status === 'pending' ? L('بيتراجع', 'Reviewing') : L('مرفوض', 'Rejected')}</span>}</div>
          </div>))}
      </div>)}
      <Sheet open={open} onClose={() => setOpen(false)} title={L('شحن الرصيد', 'Top up')}>
        {w && <div className="col gap16">
          <p className="small muted" style={{ margin: 0 }}>{L('حوّل المبلغ على أي وسيلة، وارفع صورة الإيصال. الرصيد بيتضاف بعد المراجعة.', 'Transfer with either method and upload the receipt. Credit is added after review.')}</p>
          {[['InstaPay', w.instapay], [L('فودافون كاش', 'Vodafone Cash'), w.vfcash]].filter(([, v]) => v).map(([k, v]) => (
            <button key={k} type="button" className="card flat row between" onClick={() => copy(String(v))}><span>{k}</span><b className="num row gap6" dir="ltr">{v}<Copy size={15} /></b></button>))}
          <div className="field"><label>{L('المبلغ', 'Amount')}</label><input className="input num" inputMode="numeric" value={amt} onChange={(e) => setAmt(parseInt(e.target.value) || 0)} /></div>
          {rec ? <img src={rec} alt="" style={{ borderRadius: 14, maxHeight: 200, objectFit: 'cover' }} /> : (
            <button type="button" className="btn ghost" disabled={busy} onClick={() => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
              i.onchange = async () => { const f = i.files?.[0]; if (!f) return; setBusy(true); try { setRec(await upload(f, 'receipts')); } catch (e) { fail(e); } finally { setBusy(false); } }; i.click(); }}>
              {busy ? <Spin /> : <Camera size={18} />}{L('ارفع صورة الإيصال', 'Upload receipt')}</button>)}
          <button className="btn brand block" disabled={busy || !rec || amt < 20} onClick={async () => { setBusy(true);
            try { setData(await rpc('tam_topup', { p_amount: amt, p_receipt: rec })); setOpen(false); setRec(null); toast(L('اتبعت للمراجعة', 'Sent for review')); } catch (e) { fail(e); } finally { setBusy(false); } }}>
            {L('ابعت', 'Submit')} · <span className="num">{fmt(amt)}</span></button>
        </div>}
      </Sheet>
      <TabBar kind="pro" />
    </main>
  );
}
