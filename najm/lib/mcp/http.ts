import { MCP_PATH, MCP_SCOPES, OAUTH_PATHS } from './oauth';

// HTTP helpers for the Claude connector: origin, resource, discovery documents and the 401 header.

/** The app origin as Claude sees it. MCP_PUBLIC_ORIGIN pins it; otherwise the origin the request arrived on. */
export function mcpOrigin(req: Request): string {
  const fixed = String(process.env.MCP_PUBLIC_ORIGIN || '').trim().replace(/\/+$/, '');
  if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(fixed)) return fixed.toLowerCase();
  return new URL(req.url).origin.toLowerCase();
}
export const mcpResource = (req: Request) => `${mcpOrigin(req)}${MCP_PATH}`;

export const NO_STORE = { 'cache-control': 'no-store', pragma: 'no-cache' } as const;

/** RFC 9728: the protected resource document. */
export function protectedResourceMetadata(req: Request) {
  const o = mcpOrigin(req);
  return { resource: `${o}${MCP_PATH}`, authorization_servers: [o], scopes_supported: [...MCP_SCOPES], bearer_methods_supported: ['header'], resource_name: 'Najm' };
}

/** RFC 8414: the authorization server document. PKCE S256 only, public clients, dynamic registration. */
export function authorizationServerMetadata(req: Request) {
  const o = mcpOrigin(req);
  return {
    issuer: o,
    authorization_endpoint: `${o}${OAUTH_PATHS.authorize}`,
    token_endpoint: `${o}${OAUTH_PATHS.token}`,
    registration_endpoint: `${o}${OAUTH_PATHS.register}`,
    revocation_endpoint: `${o}${OAUTH_PATHS.revoke}`,
    response_types_supported: ['code'],
    response_modes_supported: ['query'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [...MCP_SCOPES],
  };
}

/** WWW-Authenticate for a 401: points Claude at the resource document, which starts the sign-in. */
export function wwwAuthenticate(req: Request, error?: 'invalid_token'): string {
  const parts = [`resource_metadata="${mcpOrigin(req)}${OAUTH_PATHS.resourceWellKnown}"`, `scope="${MCP_SCOPES.join(' ')}"`];
  if (error) parts.push(`error="${error}"`);
  return `Bearer ${parts.join(', ')}`;
}

export function bearerOf(req: Request): string {
  const m = (req.headers.get('authorization') || '').match(/^Bearer\s+(\S+)\s*$/i);
  return m ? m[1] : '';
}

/** Browser requests from other sites are refused (DNS rebinding and cross-site calls). Claude's servers send no Origin. */
export function originAllowed(req: Request): boolean {
  const o = req.headers.get('origin');
  if (!o) return true;
  return o.toLowerCase() === mcpOrigin(req) || o === 'https://claude.ai' || o === 'https://claude.com';
}
