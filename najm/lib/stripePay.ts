// Card payments through the site owner's own Stripe account (Checkout Sessions). The money goes straight to the
// owner; Najm never sees a card. An order is marked paid only after the server reads the session back from Stripe
// with the owner's key and the amount, currency and our order reference all match.
import { sbAnon } from '@/lib/supabase/server';
import { connection } from '@/lib/connections';
import { announcePaid } from '@/lib/payServer';

const timeout = (ms: number) => AbortSignal.timeout(ms);

/** Starts a Stripe Checkout Session for one order. The whole order is one line, so discounts, delivery and tax match the total exactly. */
export async function stripeCheckout(o: { projectId: string; ref: string; total: number; currency: string; site: string; email?: string; back: string }): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const c = await connection<{ key: string }>(o.projectId, 'stripe');
  if (!c?.key) return { ok: false, error: 'STRIPE_OFF' };
  const f = new URLSearchParams();
  f.set('mode', 'payment');
  // Stripe's shortest allowed life (30 min) plus a margin, inside the 45-minute stock hold (schema v105)
  f.set('expires_at', String(Math.floor(Date.now() / 1000) + 35 * 60));
  f.set('client_reference_id', o.ref);
  f.set('metadata[najm_ref]', o.ref);
  f.set('payment_intent_data[metadata][najm_ref]', o.ref);
  f.set('success_url', o.back + '?sx={CHECKOUT_SESSION_ID}');
  f.set('cancel_url', o.back);
  f.set('line_items[0][quantity]', '1');
  f.set('line_items[0][price_data][currency]', o.currency.toLowerCase());
  f.set('line_items[0][price_data][unit_amount]', String(Math.round(o.total * 100)));
  f.set('line_items[0][price_data][product_data][name]', `${o.site} · #${o.ref.slice(2, 10).toUpperCase()}`.slice(0, 120));
  if (o.email) f.set('customer_email', o.email);
  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST', headers: { authorization: 'Bearer ' + c.key, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': 'najm-' + o.ref },
      body: f.toString(), signal: timeout(15000), cache: 'no-store',
    });
    const j = await r.json().catch(() => ({})) as { id?: string; url?: string };
    if (!r.ok || !j.id || !j.url || !/^https:\/\/checkout\.stripe\.com\//.test(j.url)) return { ok: false, error: 'STRIPE' };
    const secret = process.env.NAJM_CRON_SECRET;
    if (secret) await sbAnon().rpc('najm_stripe_set', { p_secret: secret, p_ref: o.ref, p_session: j.id });
    return { ok: true, url: j.url };
  } catch { return { ok: false, error: 'STRIPE' }; }
}

/** Reads a waiting Stripe order back from Stripe and records the result once. */
export async function settleStripe(row: { ref: string; project_id: string; session: string }) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret || !/^cs_(live|test)_/.test(row.session)) return null;
  const c = await connection<{ key: string }>(row.project_id, 'stripe');
  if (!c?.key) return null;
  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(row.session), { headers: { authorization: 'Bearer ' + c.key }, signal: timeout(10000), cache: 'no-store' });
    if (!r.ok) return null;
    const s = await r.json() as { id?: string; client_reference_id?: string; payment_status?: string; status?: string; amount_total?: number; currency?: string };
    if (s.id !== row.session || s.client_reference_id !== row.ref) return null;
    const { data } = await sbAnon().rpc('najm_stripe_mark', {
      p_secret: secret, p_ref: row.ref, p_session: row.session, p_paid: s.payment_status === 'paid', p_amount_minor: Number(s.amount_total || 0), p_currency: String(s.currency || ''), p_expired: s.status === 'expired',
    });
    const d = data as { status: string; new: boolean } | null;
    if (d?.new) await announcePaid(row.ref, 'stripe');
    return d;
  } catch { return null; }
}

/** The order page and the nightly job: settle one order, or every Stripe order still waiting from the last three days. */
export async function sweepStripe(ref?: string) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return 0;
  const { data, error } = await sbAnon().rpc('najm_stripe_pending', { p_secret: secret, p_ref: ref ?? null });
  if (error) return 0;
  let n = 0;
  for (const row of (data || []) as { ref: string; project_id: string; session: string }[]) if ((await settleStripe(row))?.new) n++;
  return n;
}
