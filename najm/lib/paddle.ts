// Paddle Billing (Merchant of Record): card + PayPal + Apple/Google Pay, auto-renewing monthly plans.
// Public values (client token + price ids) are safe in the browser; secrets stay server-only.
export const PADDLE_ENV = (process.env.NEXT_PUBLIC_PADDLE_ENV || 'production') as 'sandbox' | 'production';
export const PADDLE_TOKEN = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN || '';
export const PADDLE_PRICES: Record<string, string> = {
  start: process.env.NEXT_PUBLIC_PADDLE_PRICE_START || '',
  pro: process.env.NEXT_PUBLIC_PADDLE_PRICE_PRO || '',
  business: process.env.NEXT_PUBLIC_PADDLE_PRICE_BUSINESS || '',
  wa: process.env.NEXT_PUBLIC_PADDLE_PRICE_WA || '',
};
export const paddleReady = (plan?: string) => !!PADDLE_TOKEN && (plan ? !!PADDLE_PRICES[plan] : Object.values(PADDLE_PRICES).some(Boolean));
export const planForPrice = (priceId?: string | null) => (priceId ? Object.keys(PADDLE_PRICES).find((k) => PADDLE_PRICES[k] && PADDLE_PRICES[k] === priceId) || null : null);
export const PADDLE_API = PADDLE_ENV === 'sandbox' ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com';
// Card prices are charged in USD (Paddle has no EGP). Format: "start:9.99,pro:19.99,business:49,wa:24".
export const PADDLE_USD: Record<string, number> = Object.fromEntries(
  (process.env.NEXT_PUBLIC_PADDLE_USD || '').split(',').map((x) => x.split(':')).filter((x) => x.length === 2 && Number(x[1]) > 0).map(([k, v]) => [k.trim(), Number(v)]),
);
export const usdLabel = (plan: string) => (PADDLE_USD[plan] ? '$' + PADDLE_USD[plan].toFixed(2).replace(/\.00$/, '') : '');

/** Amount of a payment row as the customer paid it: card payments are in USD, manual ones in EGP. */
export const payAmount = (r: { plan: string; amount_egp: number; method?: string | null }) => (r.method === 'paddle' ? usdLabel(r.plan) || '$' + r.amount_egp : r.amount_egp.toLocaleString('en-US') + ' EGP');
