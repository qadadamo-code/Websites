import { createHmac, randomUUID } from 'crypto';
import { sbAnon } from '@/lib/supabase/server';
import { assertPublicUrl, pinnedFetch } from '@/lib/safeFetch';

// Outgoing webhooks: every new order, booking, review and contact message is POSTed as JSON to the owner's URLs
// (Zapier, Make, n8n, Google Sheets, shipping or invoicing tools). Each body is signed with the project's secret:
// header X-Najm-Signature = "sha256=" + hex(HMAC-SHA256(secret, raw body)).
// X-Najm-Signature-V2 also covers the time: "sha256=" + hex(HMAC-SHA256(secret, X-Najm-Timestamp + "." + raw body)),
// so a receiver can refuse old or replayed deliveries.
export const HOOK_EVENTS = new Set(['order', 'booking', 'review', 'contact']);
const TIMEOUT = 5000;

export const signBody = (secret: string, body: string) => 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

type Targets = { project: { id: string; name: string; slug: string | null }; secret: string; hooks: { id: number; url: string }[] } | null;
export type HookResult = { id: number; status: number; error: string | null };

export async function deliver(url: string, body: string, secret: string, event: string): Promise<{ status: number; error: string | null }> {
  try {
    const u = await assertPublicUrl(url);
    if (u.protocol !== 'https:') return { status: 0, error: 'HTTPS_ONLY' };
    const ts = String(Math.floor(Date.now() / 1000));
    const r = await pinnedFetch(u, {
      method: 'POST', signal: AbortSignal.timeout(TIMEOUT), body,
      headers: { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)), 'user-agent': 'Najm-Webhooks/1.0', 'x-najm-event': event, 'x-najm-delivery': randomUUID(),
        'x-najm-timestamp': ts, 'x-najm-signature': signBody(secret, body), 'x-najm-signature-v2': signBody(secret, ts + '.' + body) },
    });
    try { await r.body?.cancel(); } catch { /* ignore */ }
    return { status: r.status, error: r.status >= 200 && r.status < 300 ? null : r.status >= 300 && r.status < 400 ? 'REDIRECT_NOT_FOLLOWED' : 'HTTP_' + r.status };
  } catch (e) {
    const m = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError' ? 'TIMEOUT' : /^BLOCKED|TOO_MANY/.test((e as Error).message) ? 'BLOCKED_ADDRESS' : 'NETWORK';
    return { status: 0, error: m };
  }
}

/** Sends one event to the project's webhooks and records each delivery. By slug for live sites, by id for test sends. */
export async function sendHooks(target: { slug?: string; projectId?: string }, event: string, data: Record<string, unknown>, total: number | null, onlyId?: number): Promise<HookResult[]> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return [];
  const sb = sbAnon();
  const { data: t } = await sb.rpc('najm_hook_targets', { p_secret: secret, p_slug: target.slug || null, p_project: target.projectId || null });
  const tg = t as Targets;
  if (!tg || !tg.hooks?.length) return [];
  const body = JSON.stringify({ event, project: tg.project, data, total, created_at: new Date().toISOString() });
  const hooks = onlyId ? tg.hooks.filter((h) => h.id === onlyId) : tg.hooks;
  const out = await Promise.all(hooks.map(async (h) => ({ id: h.id, ...(await deliver(h.url, body, tg.secret, event)) })));
  await Promise.all(out.map((r) => sb.rpc('najm_hook_result', { p_secret: secret, p_id: r.id, p_status: r.status, p_error: r.error })));
  return out;
}
