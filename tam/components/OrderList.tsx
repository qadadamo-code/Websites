'use client';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { useApp, fmt, ago } from '@/lib/ctx';
import { TradeIcon, Skel, Empty } from './ui';
import { StatusPill } from './order';

export function OrderList({ items, as }: { items: any[] | null; as: 'customer' | 'pro' }) {
  const { L, lang, trades } = useApp();
  if (!items) return <Skel h={76} n={4} />;
  const xs = items.filter((o) => o.as === as);
  if (!xs.length) return <Empty icon={<ClipboardList size={26} />} title={L('لسه مفيش طلبات', 'Nothing here yet')}
    action={as === 'customer' ? <Link className="btn brand sm mt8" href="/app/new">{L('اطلب حرفي', 'Book a pro')}</Link> : undefined} />;
  return (
    <div className="col">
      {xs.map((o) => { const t = trades.find((x) => x.id === o.trade_id); return (
        <Link key={o.id} href={`/order/${o.id}`} className="card row" style={{ padding: 12 }}>
          {o.media?.[0] ? <img src={o.media[0]} alt="" style={{ width: 56, height: 56, borderRadius: 16, objectFit: 'cover' }} />
            : <span className="trade" style={{ padding: 0, border: 0, background: 'none' }}><span className="ic" style={{ width: 56, height: 56 }}><TradeIcon name={t?.icon} /></span></span>}
          <div className="grow col gap4" style={{ minWidth: 0 }}>
            <div className="row between"><b className="ellipsis">{o.title || (t ? (lang === 'ar' ? t.ar : t.en) : '')}</b><span className="tiny muted">{ago(o.created_at, lang)}</span></div>
            <div className="row gap6 wrap"><StatusPill s={o.status} as={as} />
              {o.final_price ? <span className="small bold num">{fmt(o.final_price)} {L('ج', 'EGP')}</span> : <span className="small muted num">{fmt(o.offer_price)} {L('ج', 'EGP')}</span>}
              {o.other && <span className="small muted ellipsis">{o.other}</span>}</div>
          </div>
        </Link>); })}
    </div>
  );
}
