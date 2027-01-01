'use client';
import { useApp, usePoll } from '@/lib/ctx';
import { rpc } from '@/lib/api';
import { Top, TabBar } from '@/components/ui';
import { OrderList } from '@/components/OrderList';
import { useNeedLogin, Loading } from '@/components/guard';

export default function Orders() {
  const ok = useNeedLogin(); const { L } = useApp();
  const { data } = usePoll<any[]>(() => rpc('tam_orders_mine'), 8000, [ok]);
  if (!ok) return <Loading />;
  return <main className="shell"><Top title={L('طلباتي', 'My requests')} /><OrderList items={data} as="customer" /><TabBar kind="customer" /></main>;
}
