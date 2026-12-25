'use client';
import { usePlans } from './usePlans';

const fmt = (n: number) => Number(n).toLocaleString('en-US');

/** The WhatsApp add-on price, following the admin's price override. */
export function WaPrice() {
  const { WA_ADDON } = usePlans();
  return <>{fmt(WA_ADDON.price)}</>;
}

/** The cheapest paid plan price, following the admin's price override. */
export function MinPlanPrice() {
  const { PLANS } = usePlans();
  const paid = PLANS.filter((p) => p.price > 0).map((p) => p.price);
  return <>{fmt(paid.length ? Math.min(...paid) : 0)}</>;
}
