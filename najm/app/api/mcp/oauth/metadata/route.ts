import { authorizationServerMetadata, protectedResourceMetadata } from '@/lib/mcp/http';

// OAuth discovery documents for the Claude connector, served on the standard paths by rewrites in next.config.mjs:
//   /.well-known/oauth-protected-resource[/api/mcp] -> ?f=resource (RFC 9728)
//   /.well-known/oauth-authorization-server[/api/mcp] -> ?f=as (RFC 8414)
// Public: endpoint addresses and scopes only.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const f = url.searchParams.get('f') || (url.pathname.includes('oauth-protected-resource') ? 'resource' : url.pathname.includes('oauth-authorization-server') ? 'as' : '');
  const body = f === 'as' ? authorizationServerMetadata(req) : f === 'resource' ? protectedResourceMetadata(req) : null;
  if (!body) return Response.json({ error: 'not_found' }, { status: 404 });
  return Response.json(body, { headers: { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' } });
}
