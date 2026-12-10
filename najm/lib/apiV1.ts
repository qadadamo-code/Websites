import crypto from 'node:crypto';
import { sbAnon } from '@/lib/supabase/server';
import { SITES_ORIGIN } from '@/lib/env';

// Public developer API (v1). Every request carries "Authorization: Bearer najm_sk_...".
// The key never reaches the database: only its sha256 does, through one SECURITY DEFINER function (najm_api)
// that checks the key, the plan (Pro, Business, admins) and the rate limit (120 requests a minute per key).
const KEY = /^najm_sk_[0-9a-f]{48}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Op = 'me' | 'projects' | 'project' | 'orders';
type Args = { project?: string; since?: string | null; limit?: number; type?: string };
type Out = { status: string; limit?: number; remaining?: number; reset?: number; data?: unknown };

const MSG: Record<string, [number, string]> = {
  invalid: [401, 'Missing, invalid or revoked API key.'],
  plan: [403, 'The API is available on the Pro and Business plans.'],
  rate: [429, 'Rate limit reached: 120 requests a minute per key.'],
  not_found: [404, 'Not found.'],
  bad_request: [400, 'Bad request.'],
};

export function apiError(status: number, code: string, message: string, headers?: Record<string, string>) {
  return Response.json({ error: { code, message } }, { status, headers: { 'cache-control': 'no-store', ...headers } });
}

/** Live address of a published project: its own domain when connected, otherwise the sites origin. */
export function liveUrl(p: { slug?: string | null; domain?: string | null; published?: boolean | null }) {
  if (!p.published || !p.slug) return null;
  return p.domain ? 'https://' + p.domain : `${SITES_ORIGIN}/s/${p.slug}`;
}

export type ApiResult = { ok: true; data: unknown; headers: Record<string, string> } | { ok: false; res: Response };

export async function apiCall(req: Request, op: Op, a: Args = {}): Promise<ApiResult> {
  const auth = req.headers.get('authorization') || '';
  const key = auth.replace(/^Bearer\s+/i, '').trim();
  if (!/^Bearer\s+/i.test(auth) || !KEY.test(key)) return { ok: false, res: apiError(401, 'invalid', MSG.invalid[1]) };
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  const { data, error } = await sbAnon().rpc('najm_api', {
    p_secret: process.env.NAJM_CRON_SECRET || '',
    p_hash: hash,
    p_op: op,
    p_project: a.project ?? null,
    p_since: a.since ?? null,
    p_limit: a.limit ?? 50,
    p_type: a.type ?? 'order',
  });
  if (error) { console.error('api v1', op, error.message); return { ok: false, res: apiError(500, 'server_error', 'Something went wrong. Try again later.') }; }
  const r = (data || {}) as Out;
  const h: Record<string, string> = {};
  if (r.limit != null) { h['x-ratelimit-limit'] = String(r.limit); h['x-ratelimit-remaining'] = String(r.remaining ?? 0); h['x-ratelimit-reset'] = String(r.reset ?? 0); }
  if (r.status === 'rate' && r.reset) h['retry-after'] = String(Math.max(1, r.reset - Math.floor(Date.now() / 1000)));
  if (r.status !== 'ok') { const [code, msg] = MSG[r.status] || [500, 'Something went wrong.']; return { ok: false, res: apiError(code, r.status || 'server_error', msg, h) }; }
  return { ok: true, data: r.data, headers: h };
}

export function apiJson(body: unknown, headers: Record<string, string>) {
  return Response.json(body, { headers: { 'cache-control': 'no-store', ...headers } });
}
