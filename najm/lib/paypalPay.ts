// PayPal checkout through the site owner's own PayPal business account (REST app: client id and secret).
// The money goes straight to the owner; Najm never sees the buyer's PayPal account or card. An order is marked paid
// only after the server captures it at PayPal with the owner's credentials and the amount, currency and our order
// reference all match.
import { sbAnon } from '@/lib/supabase/server';
import { connection } from '@/lib/connections';
import { announcePaid } from '@/lib/payServer';

const timeout = (ms: number) => AbortSignal.timeout(ms);
export const PP_ID = /^[A-Za-z0-9_-]{40,100}$/;
export const PP_SECRET = /^[A-Za-z0-9_-]{40,100}$/;
export const PP_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];
type Creds = { id: string; secret: string; mode: 'live' | 'sandbox' };
const api = (mode: string) => (mode === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com');

async function token(c: Creds): Promise<string | null> {
  try {
    const r = await fetch(api(c.mode) + '/v1/oauth2/token', {
      method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(c.id + ':' + c.secret).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials', signal: timeout(10000), cache: 'no-store',
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { access_token?: string };
    return typeof j.access_token === 'string' ? j.access_token : null;
  } catch { return null; }
}

/** Checks the owner's REST app credentials with PayPal before saving them. */
export async function verifyPaypal(id: string, secret: string, mode: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!PP_ID.test(id) || !PP_SECRET.test(secret)) return { ok: false, error: 'PP_KEY' };
  const m = mode === 'sandbox' ? 'sandbox' : 'live';
  try {
    const r = await fetch(api(m) + '/v1/oauth2/token', {
      method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials', signal: timeout(10000), cache: 'no-store',
    });
    if (r.status === 401 || r.status === 400) return { ok: false, error: 'PP_KEY' };
    if (!r.ok) return { ok: false, error: 'UNREACHABLE' };
    return { ok: true, info: { mode: m, live: m === 'live', hint: '…' + id.slice(-6) } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}

/** Creates a PayPal order for one store order and returns the page where the buyer approves it. */
export async function paypalCheckout(o: { projectId: string; ref: string; total: number; currency: string; site: string; back: string }): Promise<{ ok: true; url: string; sandbox: boolean } | { ok: false; error: string }> {
  const c = await connection<Creds>(o.projectId, 'paypal');
  if (!c?.id || !PP_CURRENCIES.includes(o.currency)) return { ok: false, error: 'PAYPAL_OFF' };
  const tk = await token(c);
  if (!tk) return { ok: false, error: 'PAYPAL' };
  try {
    const r = await fetch(api(c.mode) + '/v2/checkout/orders', {
      method: 'POST', headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json', 'paypal-request-id': 'najm-' + o.ref },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [{ reference_id: o.ref, custom_id: o.ref, invoice_id: o.ref, description: `${o.site} · #${o.ref.slice(2, 10).toUpperCase()}`.slice(0, 120), amount: { currency_code: o.currency, value: o.total.toFixed(2) } }],
        payment_source: { paypal: { experience_context: { brand_name: o.site.slice(0, 120) || 'Najm', user_action: 'PAY_NOW', shipping_preference: 'NO_SHIPPING', return_url: o.back + '?pp=1', cancel_url: o.back } } },
      }),
      signal: timeout(15000), cache: 'no-store',
    });
    const j = (await r.json().catch(() => ({}))) as { id?: string; links?: { rel?: string; href?: string }[] };
    const url = (j.links || []).find((l) => l.rel === 'payer-action' || l.rel === 'approve')?.href || '';
    if (!r.ok || !j.id || !/^https:\/\/www\.(sandbox\.)?paypal\.com\//.test(url)) return { ok: false, error: 'PAYPAL' };
    const secret = process.env.NAJM_CRON_SECRET;
    if (secret) await sbAnon().rpc('najm_paypal_set', { p_secret: secret, p_ref: o.ref, p_order: j.id });
    return { ok: true, url, sandbox: c.mode === 'sandbox' };
  } catch { return { ok: false, error: 'PAYPAL' }; }
}

type PPOrder = { id?: string; status?: string; purchase_units?: { reference_id?: string; custom_id?: string; payments?: { captures?: { id?: string; status?: string; custom_id?: string; amount?: { value?: string; currency_code?: string } }[] } }[] };

/** Reads a waiting order at PayPal, captures it once the buyer approved, and records the result once. */
export async function settlePaypal(row: { ref: string; project_id: string; order: string }) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret || !/^[A-Z0-9]{10,40}$/.test(row.order)) return null;
  const c = await connection<Creds>(row.project_id, 'paypal');
  if (!c?.id) return null;
  const tk = await token(c);
  if (!tk) return null;
  const base = api(c.mode) + '/v2/checkout/orders/' + encodeURIComponent(row.order);
  try {
    let r = await fetch(base, { headers: { authorization: 'Bearer ' + tk }, signal: timeout(10000), cache: 'no-store' });
    if (!r.ok) return null;
    let o = (await r.json()) as PPOrder;
    if (o.id !== row.order || o.purchase_units?.[0]?.reference_id !== row.ref) return null;
    if (o.status === 'APPROVED') {
      r = await fetch(base + '/capture', { method: 'POST', headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json', 'paypal-request-id': 'najm-cap-' + row.ref }, signal: timeout(15000), cache: 'no-store' });
      if (!r.ok) return null;
      o = (await r.json()) as PPOrder;
    }
    const cap = o.purchase_units?.[0]?.payments?.captures?.[0];
    const paid = o.status === 'COMPLETED' && cap?.status === 'COMPLETED' && (cap.custom_id === undefined || cap.custom_id === row.ref);
    const { data } = await sbAnon().rpc('najm_paypal_mark', {
      p_secret: secret, p_ref: row.ref, p_order: row.order, p_paid: paid, p_amount_minor: Math.round(Number(cap?.amount?.value || 0) * 100), p_currency: String(cap?.amount?.currency_code || ''),
      p_txn: String(cap?.id || ''), p_failed: o.status === 'VOIDED' || cap?.status === 'DECLINED' || cap?.status === 'FAILED',
    });
    const d = data as { status: string; new: boolean } | null;
    if (d?.new) await announcePaid(row.ref, 'paypal');
    return d;
  } catch { return null; }
}

/** The order page and the nightly job: settle one order, or every PayPal order still waiting from the last three days. */
export async function sweepPaypal(ref?: string) {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return 0;
  const { data, error } = await sbAnon().rpc('najm_paypal_pending', { p_secret: secret, p_ref: ref ?? null });
  if (error) return 0;
  let n = 0;
  for (const row of (data || []) as { ref: string; project_id: string; order: string }[]) if ((await settlePaypal(row))?.new) n++;
  return n;
}
