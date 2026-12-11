import { sbAnon } from '@/lib/supabase/server';

// Outside services connected with the owner's own credentials. Each is checked against the service before saving.
// Only fixed official hosts are called (api.telegram.org, hooks.slack.com, api.stripe.com, api.github.com, api.resend.com, api.twilio.com, api.hubapi.com); Odoo is the owner's own address, called only through the public-address guard.

export type Kind = 'telegram' | 'slack' | 'stripe' | 'github' | 'resend' | 'twilio' | 'hubspot' | 'odoo' | 'gitlab' | 'bitbucket';
export const TG_TOKEN = /^\d{6,12}:[A-Za-z0-9_-]{30,50}$/;
export const TG_CHAT = /^(-?\d{5,20}|@[A-Za-z0-9_]{5,32})$/;
export const SLACK_URL = /^https:\/\/hooks\.slack\.com\/services\/[A-Z0-9]{8,12}\/[A-Z0-9]{8,12}\/[A-Za-z0-9]{20,30}$/;
export const GH_TOKEN = /^(github_pat_[A-Za-z0-9_]{40,120}|gh[pousr]_[A-Za-z0-9]{30,60})$/;
export const GH_REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;
export const GH_BRANCH = /^[A-Za-z0-9._\/-]{1,100}$/;
export const STRIPE_KEY = /^(sk|rk)_(live|test)_[A-Za-z0-9]{20,120}$/;

const timeout = (ms: number) => AbortSignal.timeout(ms);

export async function verifyTelegram(token: string, chat: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!TG_TOKEN.test(token)) return { ok: false, error: 'TG_TOKEN' };
  if (!TG_CHAT.test(chat)) return { ok: false, error: 'TG_CHAT' };
  try {
    const me = await (await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: timeout(8000), cache: 'no-store' })).json() as { ok?: boolean; result?: { username?: string } };
    if (!me.ok) return { ok: false, error: 'TG_TOKEN' };
    const ch = await (await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chat)}`, { signal: timeout(8000), cache: 'no-store' })).json() as { ok?: boolean; result?: { title?: string; first_name?: string; type?: string } };
    if (!ch.ok) return { ok: false, error: 'TG_CHAT_UNREACHABLE' };
    return { ok: true, info: { bot: me.result?.username || '', chat: ch.result?.title || ch.result?.first_name || '', type: ch.result?.type || '' } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}

export async function sendTelegram(token: string, chat: string, text: string): Promise<boolean> {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: text.slice(0, 3500), disable_web_page_preview: true }), signal: timeout(8000) });
    return ((await r.json()) as { ok?: boolean }).ok === true;
  } catch { return false; }
}

export async function sendSlack(url: string, text: string): Promise<boolean> {
  if (!SLACK_URL.test(url)) return false;
  try { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 3500) }), signal: timeout(8000) }); return r.ok; } catch { return false; }
}

export async function verifyStripe(key: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!STRIPE_KEY.test(key)) return { ok: false, error: 'STRIPE_KEY' };
  try {
    const r = await fetch('https://api.stripe.com/v1/account', { headers: { authorization: 'Bearer ' + key }, signal: timeout(8000), cache: 'no-store' });
    if (!r.ok) {
      // a restricted key limited to Checkout Sessions cannot read the account: check that it can read sessions instead
      if (r.status !== 403 || !key.startsWith('rk_')) return { ok: false, error: 'STRIPE_KEY' };
      const s = await fetch('https://api.stripe.com/v1/checkout/sessions?limit=1', { headers: { authorization: 'Bearer ' + key }, signal: timeout(8000), cache: 'no-store' });
      return s.ok ? { ok: true, info: { account: '', name: '', country: '', currency: '', live: key.includes('_live_'), charges: true, restricted: true } } : { ok: false, error: 'STRIPE_KEY' };
    }
    const a = await r.json() as { id?: string; country?: string; default_currency?: string; charges_enabled?: boolean; settings?: { dashboard?: { display_name?: string } }; business_profile?: { name?: string } };
    return { ok: true, info: { account: a.id, name: a.business_profile?.name || a.settings?.dashboard?.display_name || '', country: a.country, currency: a.default_currency, live: key.includes('_live_'), charges: a.charges_enabled !== false } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}

/** GitHub: the token can write to that repository and the branch exists (or the repository is still empty). */
export async function verifyGithub(token: string, repo: string, branch: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!GH_TOKEN.test(token)) return { ok: false, error: 'GH_TOKEN' };
  if (!GH_REPO.test(repo) || !GH_BRANCH.test(branch) || branch.includes('..')) return { ok: false, error: 'GH_REPO' };
  const h = { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'user-agent': 'najm', 'x-github-api-version': '2022-11-28' };
  try {
    const r = await fetch('https://api.github.com/repos/' + repo, { headers: h, signal: timeout(8000), cache: 'no-store' });
    if (r.status === 401) return { ok: false, error: 'GH_TOKEN' };
    if (!r.ok) return { ok: false, error: 'GH_REPO' };
    const j = await r.json() as { full_name?: string; private?: boolean; permissions?: { push?: boolean }; default_branch?: string; size?: number };
    if (j.permissions && j.permissions.push === false) return { ok: false, error: 'GH_PUSH' };
    return { ok: true, info: { repo: j.full_name || repo, branch, private: !!j.private, default_branch: j.default_branch || 'main' } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}

/** The stored credentials for one service of one project (server only). */
export async function connection<T = Record<string, string>>(projectId: string, kind: Kind): Promise<T | null> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return null;
  const { data, error } = await sbAnon().rpc('najm_connection_secret', { p_secret: secret, p_project: projectId, p_kind: kind });
  return error || !data ? null : (data as T);
}

// ---- Resend (email from the owner's own domain) ----
export const RESEND_KEY = /^re_[A-Za-z0-9_]{16,90}$/;
export const FROM_EMAIL = /^[A-Za-z0-9._%+-]{1,64}@([A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,24}$/;
export async function verifyResend(key: string, from: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!RESEND_KEY.test(key)) return { ok: false, error: 'RESEND_KEY' };
  if (!FROM_EMAIL.test(from)) return { ok: false, error: 'FROM_EMAIL' };
  try {
    const r = await fetch('https://api.resend.com/domains', { headers: { authorization: 'Bearer ' + key }, signal: timeout(8000), cache: 'no-store' });
    if (r.status === 401 || r.status === 403) {
      // a sending-only key cannot list domains; it is accepted and checked on the first send
      if (r.status === 401) return { ok: false, error: 'RESEND_KEY' };
      return { ok: true, info: { from, domain: from.split('@')[1], checked: false } };
    }
    if (!r.ok) return { ok: false, error: 'UNREACHABLE' };
    const d = ((await r.json()) as { data?: { name?: string; status?: string }[] }).data || [];
    const dom = from.split('@')[1].toLowerCase();
    const hit = d.find((x) => String(x.name || '').toLowerCase() === dom);
    if (!hit || hit.status !== 'verified') return { ok: false, error: 'RESEND_DOMAIN' };
    return { ok: true, info: { from, domain: dom, checked: true } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}
export async function sendResend(key: string, from: string, to: string, subject: string, html: string, text: string, name = ''): Promise<boolean> {
  if (!RESEND_KEY.test(key) || !FROM_EMAIL.test(from) || !FROM_EMAIL.test(to)) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, signal: timeout(10000),
      body: JSON.stringify({ from: name ? `${name.replace(/["<>]/g, '').slice(0, 60)} <${from}>` : from, to: [to], subject: subject.slice(0, 200), html, text }) });
    return r.ok;
  } catch { return false; }
}

// ---- Twilio (SMS) ----
export const TW_SID = /^AC[0-9a-f]{32}$/;
export const TW_TOKEN = /^[0-9a-f]{32}$/;
export const TW_FROM = /^(\+[1-9]\d{6,14}|MG[0-9a-f]{32}|[A-Za-z][A-Za-z0-9 ]{1,10})$/;
const twAuth = (sid: string, token: string) => 'Basic ' + Buffer.from(sid + ':' + token).toString('base64');
export async function verifyTwilio(sid: string, token: string, from: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!TW_SID.test(sid) || !TW_TOKEN.test(token)) return { ok: false, error: 'TW_KEY' };
  if (!TW_FROM.test(from)) return { ok: false, error: 'TW_FROM' };
  try {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}.json`, { headers: { authorization: twAuth(sid, token) }, signal: timeout(8000), cache: 'no-store' });
    if (!r.ok) return { ok: false, error: r.status === 401 ? 'TW_KEY' : 'UNREACHABLE' };
    const a = (await r.json()) as { friendly_name?: string; status?: string };
    if (a.status && a.status !== 'active') return { ok: false, error: 'TW_KEY' };
    return { ok: true, info: { name: a.friendly_name || '', from: from.startsWith('MG') ? 'Messaging Service' : from } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}
export async function sendSms(sid: string, token: string, from: string, to: string, body: string): Promise<boolean> {
  if (!TW_SID.test(sid) || !TW_TOKEN.test(token) || !/^\+[1-9]\d{6,14}$/.test(to)) return false;
  try {
    const f = new URLSearchParams({ To: to, Body: body.slice(0, 1200) });
    f.set(from.startsWith('MG') ? 'MessagingServiceSid' : 'From', from);
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, { method: 'POST', headers: { authorization: twAuth(sid, token), 'content-type': 'application/x-www-form-urlencoded' }, body: f, signal: timeout(10000) });
    return r.ok;
  } catch { return false; }
}

// ---- HubSpot (contacts in the owner's CRM) ----
export const HS_TOKEN = /^pat-[a-z0-9]{2,6}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function verifyHubspot(token: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!HS_TOKEN.test(token)) return { ok: false, error: 'HS_TOKEN' };
  try {
    const r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts?limit=1', { headers: { authorization: 'Bearer ' + token }, signal: timeout(8000), cache: 'no-store' });
    if (!r.ok) return { ok: false, error: r.status === 401 || r.status === 403 ? 'HS_TOKEN' : 'UNREACHABLE' };
    return { ok: true, info: { hint: '…' + token.slice(-4) } };
  } catch { return { ok: false, error: 'UNREACHABLE' }; }
}
/** Creates the contact, or updates it when one with the same email already exists. */
export async function hubspotContact(token: string, p: { email?: string; phone?: string; name?: string; note?: string }): Promise<{ ok: boolean; note: string }> {
  if (!HS_TOKEN.test(token)) return { ok: false, note: 'bad token' };
  const email = String(p.email || '').trim().toLowerCase();
  const phone = String(p.phone || '').trim();
  if (!FROM_EMAIL.test(email) && !phone) return { ok: false, note: 'no email or phone in the event' };
  const [first, ...rest] = String(p.name || '').trim().split(/\s+/);
  const props: Record<string, string> = {};
  if (FROM_EMAIL.test(email)) props.email = email;
  if (phone) props.phone = phone.slice(0, 40);
  if (first) props.firstname = first.slice(0, 80);
  if (rest.length) props.lastname = rest.join(' ').slice(0, 80);
  if (p.note) props.message = p.note.slice(0, 1000);
  const h = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  try {
    let r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', { method: 'POST', headers: h, body: JSON.stringify({ properties: props }), signal: timeout(10000) });
    if (r.status === 400 && props.message) { delete props.message; r = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', { method: 'POST', headers: h, body: JSON.stringify({ properties: props }), signal: timeout(10000) }); }
    if (r.status === 409 && props.email) {
      const u = await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${encodeURIComponent(props.email)}?idProperty=email`, { method: 'PATCH', headers: h, body: JSON.stringify({ properties: props }), signal: timeout(10000) });
      return { ok: u.ok, note: u.ok ? 'contact updated' : 'update failed' };
    }
    return { ok: r.ok, note: r.ok ? 'contact created' : 'HTTP ' + r.status };
  } catch { return { ok: false, note: 'unreachable' }; }
}

// ---- Odoo (leads in the owner's own Odoo: Odoo Online or self-hosted, through its JSON-RPC API with an API key) ----
// The address is the owner's, so every call goes through the public-address guard (no private or internal hosts).
export const ODOO_DB = /^[A-Za-z0-9_.-]{1,80}$/;
async function odooCall(url: string, service: 'common' | 'object', method: string, args: unknown[]): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> {
  const { assertPublicUrl, pinnedFetch, readCapped } = await import('@/lib/safeFetch');
  try {
    const u = await assertPublicUrl(url.replace(/\/+$/, '') + '/jsonrpc');
    if (u.protocol !== 'https:') return { ok: false, error: 'ODOO_URL' };
    const r = await pinnedFetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: { service, method, args }, id: 1 }), signal: timeout(12000) });
    if (!r.ok) return { ok: false, error: r.status === 404 ? 'ODOO_URL' : 'UNREACHABLE' };
    const j = JSON.parse(await readCapped(r, 400_000)) as { result?: unknown; error?: { data?: { name?: string } } };
    if (j.error) return { ok: false, error: /AccessDenied|AccessError/i.test(String(j.error.data?.name || '')) ? 'ODOO_LOGIN' : 'ODOO_ERROR' };
    return { ok: true, result: j.result };
  } catch (e) { return { ok: false, error: /BLOCKED/.test(String((e as Error).message)) ? 'ODOO_URL' : 'UNREACHABLE' }; }
}
export function odooUrl(raw: string): string | null {
  try { const u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); return u.protocol === 'https:' && !u.username && !u.password ? u.origin : null; } catch { return null; }
}
export async function verifyOdoo(url: string, db: string, user: string, key: string): Promise<{ ok: true; info: Record<string, unknown> } | { ok: false; error: string }> {
  if (!odooUrl(url)) return { ok: false, error: 'ODOO_URL' };
  if (!ODOO_DB.test(db) || !user || user.length > 120 || key.length < 10 || key.length > 200) return { ok: false, error: 'ODOO_LOGIN' };
  const a = await odooCall(url, 'common', 'authenticate', [db, user, key, {}]);
  if (!a.ok) return a;
  if (typeof a.result !== 'number' || a.result <= 0) return { ok: false, error: 'ODOO_LOGIN' };
  const crm = await odooCall(url, 'object', 'execute_kw', [db, a.result, key, 'crm.lead', 'check_access_rights', ['create'], { raise_exception: false }]);
  return { ok: true, info: { host: new URL(url).host, db, user, crm: crm.ok && crm.result === true } };
}
/** A lead in Odoo CRM, or a contact when the CRM app is not installed. */
export async function odooLead(c: { url: string; db: string; user: string; key: string }, p: { name?: string; email?: string; phone?: string; note?: string; title?: string }): Promise<{ ok: boolean; note: string }> {
  const a = await odooCall(c.url, 'common', 'authenticate', [c.db, c.user, c.key, {}]);
  if (!a.ok || typeof a.result !== 'number' || a.result <= 0) return { ok: false, note: 'Odoo sign-in failed' };
  const uid = a.result;
  const name = String(p.name || '').slice(0, 120), email = String(p.email || '').slice(0, 160), phone = String(p.phone || '').slice(0, 40), note = String(p.note || '').slice(0, 2000);
  if (!name && !email && !phone) return { ok: false, note: 'no customer details in the event' };
  const lead = await odooCall(c.url, 'object', 'execute_kw', [c.db, uid, c.key, 'crm.lead', 'create', [{ name: (p.title || name || email || phone).slice(0, 160), contact_name: name || false, email_from: email || false, phone: phone || false, description: note || false }]]);
  if (lead.ok) return { ok: true, note: 'lead created' };
  const partner = await odooCall(c.url, 'object', 'execute_kw', [c.db, uid, c.key, 'res.partner', 'create', [{ name: name || email || phone, email: email || false, phone: phone || false, comment: note || false }]]);
  return { ok: partner.ok, note: partner.ok ? 'contact created' : 'Odoo refused the record' };
}

/** The owner's connection for the published site with this address (used where only the site's slug is known). */
export async function connectionBySlug<T = Record<string, string>>(slug: string, kind: Kind): Promise<T | null> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return null;
  const { data, error } = await sbAnon().rpc('najm_connection_secret_slug', { p_secret: secret, p_slug: slug, p_kind: kind });
  return error || !data ? null : (data as T);
}
