import { isRefreshToken, mintPair, pkceChallenge, readClient, sha256hex, verifierOk, sameResource, CODE_RE, ACCESS_TTL_S } from '@/lib/mcp/oauth';
import { mcpResource, NO_STORE } from '@/lib/mcp/http';
import { exchangeCode, refreshGrant, mcpConfigured } from '@/lib/mcp/db';
import { visitorKey, allowStrict } from '@/lib/rateLimit';

// Token endpoint (OAuth 2.1): authorization_code with PKCE S256, and refresh_token with rotation.
// Public client, no secret: the guard is the one-time code with its code_verifier, or the current refresh token.
export const dynamic = 'force-dynamic';

const fail = (error: string, description: string, status = 400) => Response.json({ error, error_description: description }, { status, headers: NO_STORE });

export async function POST(req: Request) {
  if (!mcpConfigured()) return fail('temporarily_unavailable', 'connector is not configured', 503);
  if (!(await allowStrict('mcp-tok:' + visitorKey(req), 60, 120))) return fail('temporarily_unavailable', 'Too many requests, retry later', 429);
  let form: URLSearchParams;
  try {
    const raw = await req.text();
    if (raw.length > 8000) return fail('invalid_request', 'body too large');
    if ((req.headers.get('content-type') || '').includes('application/json')) {
      const o = JSON.parse(raw);
      form = new URLSearchParams(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, v]) => [k, String(v ?? '')]));
    } else form = new URLSearchParams(raw);
  } catch { return fail('invalid_request', 'malformed body'); }

  const grantType = form.get('grant_type');
  const clientId = form.get('client_id') || '';
  const client = readClient(clientId);
  if (!client) return fail('invalid_client', 'unknown client_id', 401);
  const pair = mintPair();

  if (grantType === 'authorization_code') {
    const code = form.get('code') || '';
    const verifier = form.get('code_verifier');
    if (!CODE_RE.test(code)) return fail('invalid_grant', 'unknown code');
    if (!verifierOk(verifier)) return fail('invalid_grant', 'code_verifier is required');
    const resource = form.get('resource');
    if (resource && !sameResource(resource, mcpResource(req))) return fail('invalid_target', 'resource mismatch');
    const r = await exchangeCode({ codeHash: sha256hex(code), clientHash: sha256hex(clientId), redirectUri: form.get('redirect_uri') || (client.redirectUris.length === 1 ? client.redirectUris[0] : ''),
      challenge: pkceChallenge(verifier), resource: mcpResource(req), atHash: pair.atHash, rtHash: pair.rtHash });
    if (r.unavailable) return fail('temporarily_unavailable', 'storage unavailable, retry', 503);
    if (!r.ok) return fail('invalid_grant', r.error || 'invalid grant');
    return Response.json({ access_token: pair.access, token_type: 'Bearer', expires_in: ACCESS_TTL_S, refresh_token: pair.refresh, scope: (r.scopes || []).join(' ') }, { headers: NO_STORE });
  }
  if (grantType === 'refresh_token') {
    const rt = form.get('refresh_token');
    if (!isRefreshToken(rt)) return fail('invalid_grant', 'unknown refresh token');
    const r = await refreshGrant({ rtHash: sha256hex(rt), clientHash: sha256hex(clientId), newAt: pair.atHash, newRt: pair.rtHash });
    if (r.unavailable) return fail('temporarily_unavailable', 'storage unavailable, retry', 503);
    if (!r.ok) return fail('invalid_grant', r.error || 'invalid grant');
    return Response.json({ access_token: pair.access, token_type: 'Bearer', expires_in: r.expires_in || ACCESS_TTL_S, refresh_token: pair.refresh, scope: (r.scopes || []).join(' ') }, { headers: NO_STORE });
  }
  return fail('unsupported_grant_type', 'authorization_code and refresh_token only');
}
