import { sbAnon } from '@/lib/supabase/server';

// Project secrets: API keys the owner keeps under a name. The value stays in the vault; the server adds it to a
// request only for the address the owner set, so a published page can use a service without ever holding its key.

export const SECRET_NAME = /^[A-Z][A-Z0-9_]{1,39}$/;
export const SECRET_BASE = /^https:\/\/[a-z0-9.-]+(:[0-9]{2,5})?(\/[A-Za-z0-9._~%/-]*)?$/;
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type Method = (typeof METHODS)[number];
export type SecretUse = { value: string; base_url: string; auth: 'bearer' | 'header' | 'query'; param: string; methods: Method[]; project: string };

export async function secretUse(by: { project?: string; slug?: string }, name: string): Promise<SecretUse | null> {
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret || !SECRET_NAME.test(name)) return null;
  const { data, error } = await sbAnon().rpc('najm_secret_use', { p_secret: secret, p_project: by.project || null, p_slug: by.slug || null, p_name: name });
  if (error || !data) return null;
  return data as SecretUse;
}

/** Joins the owner's base address and the page's path, and refuses anything that would leave that address. */
export function targetUrl(base: string, path: string, query?: Record<string, unknown>): URL | null {
  const p = String(path || '');
  if (p && (!p.startsWith('/') || p.includes('..') || p.includes('//') || /[\s\\#?]/.test(p) || p.length > 500)) return null;
  const b = new URL(base);
  const root = b.pathname.replace(/\/+$/, '');
  const u = new URL(b.origin + root + p);
  if (u.origin !== b.origin || !(u.pathname === root || u.pathname.startsWith(root + '/') || root === '')) return null;
  if (query && typeof query === 'object') {
    let n = 0;
    for (const [k, v] of Object.entries(query)) {
      if (++n > 30 || !/^[A-Za-z0-9_.\-[\]]{1,60}$/.test(k) || v == null) continue;
      u.searchParams.set(k, String(v).slice(0, 500));
    }
  }
  return u;
}

/** Adds the key the way the owner chose: Authorization: Bearer, a named header, or a named query parameter. */
export function withKey(s: SecretUse, u: URL, headers: Record<string, string>) {
  if (s.auth === 'query') u.searchParams.set(s.param || 'key', s.value);
  else if (s.auth === 'header') headers[(s.param || 'x-api-key').toLowerCase()] = s.value;
  else headers.authorization = 'Bearer ' + s.value;
}
