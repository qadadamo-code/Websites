'use client';
import { useApp } from '@/lib/ctx';

export function statusText(s: string, L: (a: string, e: string) => string, as: 'customer' | 'pro' = 'customer') {
  const m: Record<string, [string, string]> = {
    open: as === 'customer' ? ['مستني عروض', 'Waiting for offers'] : ['مفتوح', 'Open'],
    accepted: ['اتحجز', 'Booked'], on_way: ['الحرفي في الطريق', 'Pro on the way'], arrived: ['الحرفي وصل', 'Pro arrived'],
    working: ['شغال', 'In progress'], done: as === 'customer' ? ['خلص، أكّد من فضلك', 'Done, please confirm'] : ['مستني تأكيد الزبون', 'Awaiting confirmation'],
    completed: ['تم', 'Completed'], cancelled: ['اتلغى', 'Cancelled'], expired: ['انتهى', 'Expired'],
  };
  const v = m[s] || [s, s]; return L(v[0], v[1]);
}
export function StatusPill({ s, as }: { s: string; as?: 'customer' | 'pro' }) {
  const { L } = useApp();
  const cls = s === 'completed' ? 'ok' : s === 'cancelled' || s === 'expired' ? 'bad' : s === 'open' ? 'warn' : s === 'done' ? 'brand' : 'dark';
  return <span className={`pill ${cls}`}>{statusText(s, L, as)}</span>;
}
const ORDER = ['open', 'accepted', 'on_way', 'arrived', 'working', 'done', 'completed'];
export function Steps({ s }: { s: string }) {
  const i = ORDER.indexOf(s);
  return <div className="steps" aria-hidden>{ORDER.slice(1).map((_, k) => <i key={k} className={k < i ? 'on' : ''} />)}</div>;
}
