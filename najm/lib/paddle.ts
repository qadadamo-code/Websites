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
