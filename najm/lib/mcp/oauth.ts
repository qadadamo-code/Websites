import crypto from 'node:crypto';

// Claude connector (remote MCP server): constants and the OAuth 2.1 pieces that need no database.
// Pattern taken from Planet CRM's connector: public clients with PKCE S256 only, client registration without storage
// (the client_id is itself a signed token carrying the client name and its redirect address), and only Claude's own
// callback addresses may be registered or redirected to (no open redirect).

export const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'] as const;
export const MCP_LATEST_PROTOCOL = MCP_PROTOCOL_VERSIONS[0];
export const MCP_SERVER_INFO = { name: 'najm', title: 'Najm', version: '1.0.0' } as const;

export const MCP_PATH = '/api/mcp';
export const OAUTH_PATHS = {
  authorize: '/account/claude',
  register: '/api/mcp/oauth/register',
  token: '/api/mcp/oauth/token',
  revoke: '/api/mcp/oauth/revoke',
  resourceWellKnown: '/.well-known/oauth-protected-resource/api/mcp',
} as const;

export const SCOPE_READ = 'najm.read';
export const SCOPE_WRITE = 'najm.write';
export const MCP_SCOPES = [SCOPE_READ, SCOPE_WRITE] as const;
export type McpScope = (typeof MCP_SCOPES)[number];

/** Known scopes only. Nothing asked (or only offline_access) means both; write always brings read. */
export function normalizeScopes(raw: unknown): McpScope[] {
  const asked = String(raw ?? '').split(/[\s,]+/).filter(Boolean);
  const known = MCP_SCOPES.filter((s) => asked.includes(s));
  if (!known.length) return asked.length && !asked.every((a) => a === 'offline_access') ? [SCOPE_READ] : [...MCP_SCOPES];
  return known.includes(SCOPE_WRITE) ? [...MCP_SCOPES] : known;
}

export const ACCESS_TTL_S = 60 * 60;
export const CONSENT_TTL_S = 10 * 60;
const CLIENT_TTL_S = 60 * 60 * 24 * 365 * 5;

/** Claude's hosted apps (web, desktop, phone) all use this one callback. */
export const HOSTED_REDIRECT_URIS: readonly string[] = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];
export const redirectUriAllowed = (uri: unknown): uri is string => typeof uri === 'string' && HOSTED_REDIRECT_URIS.includes(uri);

// ───────────── hashing and signing ─────────────
export const b64u = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** sha256 as hex: the only form of a token or code that reaches the database. */
export const sha256hex = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
/** PKCE S256: base64url(sha256(verifier)). */
export const pkceChallenge = (verifier: string) => b64u(crypto.createHash('sha256').update(verifier).digest());
export const randomToken = (bytes = 32) => b64u(crypto.randomBytes(bytes));

function signingKey(): Buffer | null {
  const secret = process.env.NAJM_CRON_SECRET || '';
  if (secret.length < 16) return null;
  // a key of its own, derived from the server secret, so connector tokens can never be confused with other signatures
  return crypto.createHmac('sha256', secret).update('najm-mcp-signing-v1').digest();
}
function sign(scope: string, payload: Record<string, unknown>, ttlS: number): string | null {
  const key = signingKey();
  if (!key) return null;
  const body = b64u(Buffer.from(JSON.stringify({ ...payload, s: scope, x: Date.now() + ttlS * 1000 })));
  const mac = b64u(crypto.createHmac('sha256', key).update(body).digest());
  return `${body}.${mac}`;
}
function verify<T>(scope: string, token: unknown): (T & { x: number }) | null {
  const key = signingKey();
  if (!key || typeof token !== 'string' || token.length > 2000) return null;
  const [body, mac, ...rest] = token.split('.');
  if (!body || !mac || rest.length) return null;
  const want = b64u(crypto.createHmac('sha256', key).update(body).digest());
  const a = Buffer.from(mac), b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    if (!p || p.s !== scope || typeof p.x !== 'number' || p.x < Date.now()) return null;
    return p;
  } catch { return null; }
}
const clean = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export type OAuthError = { ok: false; error: string; description: string; status?: number };
const oerr = (error: string, description: string, status = 400): OAuthError => ({ ok: false, error, description, status });

// ───────────── client registration (RFC 7591), stored nowhere ─────────────
const CLIENT_PREFIX = 'najmc_';
export type McpClient = { id: string; name: string; redirectUris: string[] };

export function registerClient(body: unknown): { ok: true; response: Record<string, unknown> } | OAuthError {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return oerr('invalid_client_metadata', 'JSON object expected');
  const b = body as Record<string, unknown>;
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris : null;
  if (!uris || !uris.length || uris.length > 5) return oerr('invalid_redirect_uri', 'redirect_uris: 1-5 entries required');
  if (!uris.every(redirectUriAllowed)) return oerr('invalid_redirect_uri', 'Only the Claude callback (https://claude.ai/api/mcp/auth_callback) can be registered');
  const grants = Array.isArray(b.grant_types) ? b.grant_types.map(String) : ['authorization_code', 'refresh_token'];
  if (!grants.includes('authorization_code') || grants.some((g) => g !== 'authorization_code' && g !== 'refresh_token')) return oerr('invalid_client_metadata', 'grant_types: authorization_code and refresh_token only');
  const rts = Array.isArray(b.response_types) ? b.response_types.map(String) : ['code'];
  if (rts.some((r) => r !== 'code')) return oerr('invalid_client_metadata', 'response_types: code only');
  const name = clean(b.client_name, 80) || 'Claude';
  const redirectUris = [...new Set(uris.map(String))];
  const signed = sign('client', { n: name, r: redirectUris }, CLIENT_TTL_S);
  if (!signed) return oerr('temporarily_unavailable', 'connector is not configured', 503);
  const id = CLIENT_PREFIX + signed;
  return { ok: true, response: {
    client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: redirectUris,
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
    scope: normalizeScopes(b.scope).join(' '),
  } };
}

export function readClient(clientId: unknown): McpClient | null {
  if (typeof clientId !== 'string' || !clientId.startsWith(CLIENT_PREFIX)) return null;
  const p = verify<{ n: string; r: string[] }>('client', clientId.slice(CLIENT_PREFIX.length));
  if (!p || !Array.isArray(p.r) || !p.r.length || !p.r.every(redirectUriAllowed)) return null;
  return { id: clientId, name: clean(p.n, 80) || 'Claude', redirectUris: p.r.map(String) };
}

// ───────────── the authorization request ─────────────
export type AuthRequest = { clientId: string; clientName: string; redirectUri: string; state: string; challenge: string; scopes: McpScope[]; resource: string };
export type AuthRequestResult =
  | { ok: true; req: AuthRequest }
  /** shown on our page: the client or its return address is not trusted, so no redirect */
  | { ok: false; fatal: true; error: string; description: string }
  /** sent back to the client on its checked return address */
  | { ok: false; fatal: false; redirectUri: string; state: string; error: string; description: string };

export const sameResource = (a: string, b: string) => a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase();
const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;

export function parseAuthRequest(q: { get(name: string): string | null }, resource: string): AuthRequestResult {
  const client = readClient(q.get('client_id'));
  if (!client) return { ok: false, fatal: true, error: 'invalid_client', description: 'Unknown or expired client. Remove the connector in Claude and add it again.' };
  const redirectUri = String(q.get('redirect_uri') || (client.redirectUris.length === 1 ? client.redirectUris[0] : ''));
  if (!redirectUriAllowed(redirectUri) || !client.redirectUris.includes(redirectUri)) return { ok: false, fatal: true, error: 'invalid_redirect_uri', description: 'redirect_uri is not registered for this client' };
  const state = String(q.get('state') || '').slice(0, 1024);
  const back = (error: string, description: string): AuthRequestResult => ({ ok: false, fatal: false, redirectUri, state, error, description });
  if (q.get('response_type') !== 'code') return back('unsupported_response_type', 'response_type must be code');
  const challenge = String(q.get('code_challenge') || '');
  if (!challenge) return back('invalid_request', 'code_challenge is required (PKCE)');
  if ((q.get('code_challenge_method') || 'plain') !== 'S256') return back('invalid_request', 'code_challenge_method must be S256');
  if (!CHALLENGE_RE.test(challenge)) return back('invalid_request', 'malformed code_challenge');
  const asked = q.get('resource');
  if (asked && !sameResource(asked, resource)) return back('invalid_target', 'resource does not match this MCP server');
  return { ok: true, req: { clientId: client.id, clientName: client.name, redirectUri, state, challenge, scopes: normalizeScopes(q.get('scope')), resource } };
}

export function redirectBack(redirectUri: string, params: Record<string, string>): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
}

// CSRF for the consent page: a signed token tied to the signed-in user and to this exact request.
const reqDigest = (r: AuthRequest) => sha256hex(JSON.stringify([r.clientId, r.redirectUri, r.state, r.challenge, r.scopes, r.resource]));
export const signConsent = (uid: string, r: AuthRequest) => sign('consent', { i: uid, h: reqDigest(r) }, CONSENT_TTL_S);
export function verifyConsent(token: unknown, uid: string, r: AuthRequest): boolean {
  const p = verify<{ i: string; h: string }>('consent', token);
  if (!p || p.i !== uid) return false;
  const a = Buffer.from(String(p.h)), b = Buffer.from(reqDigest(r));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ───────────── tokens ─────────────
const AT_PREFIX = 'najm_mcp_at_', RT_PREFIX = 'najm_mcp_rt_';
const TOKEN_RE = /^najm_mcp_(at|rt)_[A-Za-z0-9_-]{43}$/;
export const isAccessToken = (t: unknown): t is string => typeof t === 'string' && TOKEN_RE.test(t) && t.startsWith(AT_PREFIX);
export const isRefreshToken = (t: unknown): t is string => typeof t === 'string' && TOKEN_RE.test(t) && t.startsWith(RT_PREFIX);
export const isAnyToken = (t: unknown): t is string => typeof t === 'string' && TOKEN_RE.test(t);
export function mintPair() {
  const access = AT_PREFIX + randomToken(32), refresh = RT_PREFIX + randomToken(32);
  return { access, refresh, atHash: sha256hex(access), rtHash: sha256hex(refresh) };
}
export const CODE_RE = /^najm_mcp_code_[A-Za-z0-9_-]{43}$/;
export const newCode = () => 'najm_mcp_code_' + randomToken(32);
const VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;
export const verifierOk = (v: unknown): v is string => typeof v === 'string' && VERIFIER_RE.test(v);
