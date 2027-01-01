'use client';
import { use, useEffect, useState } from 'react';
import { BadgeCheck, Star } from 'lucide-react';
import { useApp, ago } from '@/lib/ctx';
import { rpc } from '@/lib/api';
import { Top, Avatar, Stars, Level, Skel, TradeIcon } from '@/components/ui';

export default function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params); const { L, lang, trades } = useApp(); const [d, setD] = useState<any>(null);
  useEffect(() => { rpc('tam_pro_reviews', { p_pro: id }, false).then(setD).catch(() => setD({})); }, [id]);
  const p = d?.pro;
  return (
    <main className="shell">
      <Top back={() => history.back()} title="" />
      {!d ? <Skel h={120} /> : !p ? <p className="muted">{L('مش موجود', 'Not found')}</p> : (
        <div className="col gap16">
          <div className="card col gap16" style={{ alignItems: 'center', textAlign: 'center' }}>
            <Avatar src={p.photo} name={p.name} size={96} />
            <div><b className="h2 row gap6" style={{ justifyContent: 'center' }}>{p.name}{p.verified && <BadgeCheck size={20} color="var(--blue)" />}</b>
              <div className="row gap6 mt8" style={{ justifyContent: 'center' }}><Stars v={p.rating} n={p.rating_n} /><Level lv={p.level} /></div></div>
            <div className="row gap16 num small"><span><b style={{ fontSize: 20 }}>{p.jobs}</b> {L('شغلانة', 'jobs')}</span><span><b style={{ fontSize: 20 }}>{p.years}</b> {L('سنة خبرة', 'yrs')}</span></div>
            <div className="row wrap gap6" style={{ justifyContent: 'center' }}>{(p.trades || []).map((t: string) => { const x = trades.find((y) => y.id === t); return x && <span key={t} className="pill"><TradeIcon name={x.icon} size={14} />{lang === 'ar' ? x.ar : x.en}</span>; })}</div>
            {p.bio && <p style={{ margin: 0 }} dir="auto">{p.bio}</p>}
          </div>
          {p.portfolio?.length > 0 && <div className="gallery">{p.portfolio.map((u: string, i: number) => <img key={i} src={u} alt="" />)}</div>}
          <h3 className="h3">{L('آراء الزباين', 'Reviews')}</h3>
          {d.reviews.length === 0 && <p className="muted small">{L('لسه مفيش تقييمات', 'No reviews yet')}</p>}
          {d.reviews.map((r: any, i: number) => (
            <div key={i} className="card flat col gap4"><div className="row between"><b>{r.by}</b><span className="row gap4">{Array.from({ length: r.stars }).map((_, k) => <Star key={k} size={13} fill="#F5A524" stroke="#F5A524" />)}</span></div>
              {r.body && <p className="small" style={{ margin: 0 }} dir="auto">{r.body}</p>}<span className="tiny muted">{ago(r.at, lang)}</span></div>))}
        </div>)}
    </main>
  );
}
