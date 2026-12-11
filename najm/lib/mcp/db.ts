import { sbAnon } from '@/lib/supabase/server';

// Database side of the Claude connector. Every function is a SECURITY DEFINER function gated by the server secret
// (schema_v51_mcp.sql); the tables themselves are closed to every client.
const SECRET = () => process.env.NAJM_CRON_SECRET || '';
export const mcpConfigured = () => SECRET().length >= 16;

export type OpResult = { ok: true; data: unknown } | { ok: false; error: string; [k: string]: unknown };

async function call<T>(fn: string, args: Record<string, unknown>): Promise<{ data: T | null; error: string | null }> {
  const { data, error } = await sbAnon().rpc(fn, { p_secret: SECRET(), ...args });
  if (error) { console.error('najm mcp', fn, error.message); return { data: null, error: error.message }; }
  return { data: data as T, error: null };
}

export async function exchangeCode(a: { codeHash: string; clientHash: string; redirectUri: string; challenge: string; resource: string; atHash: string; rtHash: string }) {
  const { data, error } = await call<{ ok: boolean; error?: string; grant?: string; scopes?: string[] }>('najm_mcp_exchange', {
    p_code_hash: a.codeHash, p_client_hash: a.clientHash, p_redirect: a.redirectUri, p_challenge: a.challenge, p_resource: a.resource, p_at_hash: a.atHash, p_rt_hash: a.rtHash,
  });
  return error ? { ok: false as const, unavailable: true, error: 'storage unavailable' } : { ...(data || { ok: false, error: 'failed' }), unavailable: false };
}

export async function refreshGrant(a: { rtHash: string; clientHash: string; newAt: string; newRt: string }) {
  const { data, error } = await call<{ ok: boolean; error?: string; grant?: string; scopes?: string[]; expires_in?: number }>('najm_mcp_refresh', {
    p_rt_hash: a.rtHash, p_client_hash: a.clientHash, p_new_at: a.newAt, p_new_rt: a.newRt,
  });
  return error ? { ok: false as const, unavailable: true, error: 'storage unavailable' } : { ...(data || { ok: false, error: 'failed' }), unavailable: false };
}

export type AuthStatus = { status: 'ok' | 'invalid' | 'expired' | 'revoked' | 'suspended' | 'rate' | 'unavailable'; grant?: string; scopes?: string[]; retry?: number };
export async function authenticate(atHash: string, resource: string, calls: number): Promise<AuthStatus> {
  const { data, error } = await call<AuthStatus>('najm_mcp_auth', { p_at_hash: atHash, p_resource: resource, p_calls: calls });
  if (error || !data) return { status: 'unavailable' };
  return data;
}

export async function revokeToken(hash: string) {
  await call<boolean>('najm_mcp_revoke_token', { p_hash: hash });
}

export async function op(grant: string, name: string, args: Record<string, unknown> = {}): Promise<OpResult> {
  const { data, error } = await call<OpResult>('najm_mcp_op', { p_grant: grant, p_op: name, p_args: args });
  if (error || !data) return { ok: false, error: 'SERVER' };
  return data;
}
