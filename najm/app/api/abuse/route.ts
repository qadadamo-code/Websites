import { createHmac } from 'crypto';
import { sbAnon } from '@/lib/supabase/server';
import { allow, visitorKey } from '@/lib/rateLimit';
import { SITES_WILDCARD } from '@/lib/env';

export const dynamic = 'force-dynamic';
const REASONS = ['phishing', 'scam', 'malware', 'illegal', 'impersonation', 'copyright', 'spam', 'adult', 'other'];
const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[a-z]{2,24}$/i;

/** Which Najm site a pasted address or name points to: /s/<slug>, <slug>.<sites domain>, a customer's own domain, or a bare slug. */
async function slugFrom(site: string): Promise<string | null> {
  const v = site.trim().toLowerCase();
  if (/^[a-z0-9-]{2,64}$/.test(v)) return v;
  let u: URL;
  try { u = new URL(/^https?:\/\//.test(v) ? v : 'https://' + v); } catch { return null; }
  const m = u.pathname.match(/^\/s\/([a-z0-9-]{1,64})(\/|$)/);
  if (m) return m[1];
  if (SITES_WILDCARD && u.hostname.endsWith('.' + SITES_WILDCARD)) return u.hostname.slice(0, -(SITES_WILDCARD.length + 1)) || null;
  const { data } = await sbAnon().rpc('najm_site_by_host', { p_host: u.hostname.replace(/^www\./, '') });
  return typeof data === 'string' && data ? data : null;
}

/** POST {site, reason, details, email}: a public report about a site made with Najm. Reviewed by the Najm team. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { site?: string; reason?: string; details?: string; email?: string; company?: string };
  if (b.company) return Response.json({ ok: true }); // a hidden field only bots fill in
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  const vk = visitorKey(req);
  if (!(await allow('abuse:' + vk, 3600, 5))) return Response.json({ error: 'RATE' }, { status: 429 });
  const site = String(b.site || '').slice(0, 500);
  const reason = REASONS.includes(String(b.reason)) ? String(b.reason) : '';
  const details = String(b.details || '').replace(/\s+\n/g, '\n').trim().slice(0, 2000);
  const email = String(b.email || '').trim().slice(0, 200);
  if (!site || !reason) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  if (email && !EMAIL.test(email)) return Response.json({ error: 'BAD_EMAIL' }, { status: 400 });
  if (details.length < 10) return Response.json({ error: 'DETAILS' }, { status: 400 });
  const slug = await slugFrom(site);
  if (!slug) return Response.json({ error: 'SITE' }, { status: 404 });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const ipHash = ip ? createHmac('sha256', secret).update('abuse-ip:' + ip).digest('hex').slice(0, 16) : '';
  const { data, error } = await sbAnon().rpc('najm_abuse_report', { p_secret: secret, p_slug: slug, p_url: /^https?:\/\//i.test(site) ? site : '', p_reason: reason, p_details: details, p_email: email, p_ip: ipHash });
  if (error) return Response.json({ error: 'FAILED' }, { status: 500 });
  const r = (data || {}) as { ok?: boolean; error?: string; id?: number };
  if (!r.ok) return Response.json({ error: r.error === 'rate' ? 'RATE' : 'SITE' }, { status: r.error === 'rate' ? 429 : 404 });
  return Response.json({ ok: true, id: r.id });
}
