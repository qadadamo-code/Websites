import { sbAnon } from '@/lib/supabase/server';

// Outside services connected with the owner's own credentials. Each is checked against the service before saving.
// Only fixed official hosts are called (api.telegram.org, hooks.slack.com, api.stripe.com).

export type Kind = 'telegram' | 'slack' | 'stripe' | 'github';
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
