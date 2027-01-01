'use client';
import Link from 'next/link';
import { Camera, ChevronLeft, ChevronRight, Zap } from 'lucide-react';
import { useApp, usePoll, fmt } from '@/lib/ctx';
import { rpc } from '@/lib/api';
import { Top, TabBar, TradeIcon } from '@/components/ui';
import { useNeedLogin, Loading } from '@/components/guard';
import { StatusPill } from '@/components/order';

export default function Home() {
  const ok = useNeedLogin(); const { L, me, trades, lang } = useApp();
  const { data } = usePoll<any[]>(() => rpc('tam_orders_mine'), 8000, [ok]);
  if (!ok) return <Loading />;
  const active = (data || []).filter((o) => o.as === 'customer' && ['open', 'accepted', 'on_way', 'arrived', 'working', 'done'].includes(o.status));
  const groups = [['home', L('البيت', 'Home')], ['finishing', L('تشطيبات', 'Finishing')], ['auto', L('العربية', 'Car')]] as const;
  const Arrow = lang === 'ar' ? ChevronLeft : ChevronRight;
  return (
    <main className="shell">
      <Top title={<span className="muted small" style={{ fontWeight: 500 }}>{L('أهلاً', 'Hi')}, <b style={{ color: 'var(--fg)' }}>{me?.name?.split(' ')[0]}</b></span>} />
      <Link href="/app/new" className="snap col gap16" style={{ display: 'flex' }}>
        <div className="col gap4">
          <span className="tiny" style={{ opacity: .7, fontWeight: 600 }}>{L('عندك مشكلة في البيت أو العربية؟', 'Something broken at home or in the car?')}</span>
          <b style={{ fontSize: 26, lineHeight: 1.2 }}>{L('صوّرها، وسيب الباقي علينا', 'Snap it, leave the rest to us')}</b>
        </div>
        <div className="row between">
          <span className="small" style={{ opacity: .75 }}>{L('عروض من حرفيين حواليك في دقايق', 'Offers from nearby pros in minutes')}</span>
          <span className="shutter"><span><Camera size={22} /></span></span>
        </div>
      </Link>

      {active.length > 0 && (
        <section className="mt24 col">
          <div className="row between"><h2 className="h3">{L('طلبات شغالة', 'Active requests')}</h2><Link className="small muted" href="/app/orders">{L('الكل', 'All')}</Link></div>
          {active.map((o) => (
            <Link key={o.id} href={`/order/${o.id}`} className="card row" style={{ padding: 12 }}>
              <span className="trade" style={{ padding: 0, border: 0, background: 'none' }}><span className="ic"><TradeIcon name={trades.find((t) => t.id === o.trade_id)?.icon} /></span></span>
              <div className="grow col gap4" style={{ minWidth: 0 }}>
                <b className="ellipsis">{o.title || trades.find((t) => t.id === o.trade_id)?.[lang]}</b>
                <div className="row gap6"><StatusPill s={o.status} />
                  {o.status === 'open' && <span className="small muted num">{o.offers_n} {L('عرض', 'offers')}</span>}
                  {o.final_price && <span className="small num bold">{fmt(o.final_price)} {L('ج', 'EGP')}</span>}</div>
              </div>
              <Arrow size={18} className="muted" />
            </Link>))}
        </section>
      )}

      {groups.map(([g, gt]) => (
        <section key={g} className="mt24 col">
          <h2 className="h3">{gt}</h2>
          <div className="trades">
            {trades.filter((t) => t.grp === g).map((t) => (
              <Link key={t.id} href={`/app/new?trade=${t.id}`} className="trade"><span className="ic"><TradeIcon name={t.icon} /></span>{lang === 'ar' ? t.ar : t.en}</Link>))}
          </div>
        </section>
      ))}
      <p className="tiny muted center mt24 row" style={{ justifyContent: 'center' }}><Zap size={13} />{L('الطلب مجاني، والدفع كاش بعد الشغل', 'Free to request, pay cash after the job')}</p>
      <TabBar kind="customer" />
    </main>
  );
}
