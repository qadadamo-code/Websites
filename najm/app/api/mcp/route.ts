import { bearerOf, mcpOrigin, mcpResource, NO_STORE, originAllowed, wwwAuthenticate } from '@/lib/mcp/http';
import { handleRpc, protocolHeaderOk, rpcError, RPC, toolCallCount } from '@/lib/mcp/rpc';
import { isAccessToken, sha256hex } from '@/lib/mcp/oauth';
import { authenticate, mcpConfigured } from '@/lib/mcp/db';
import { listTools, callTool } from '@/lib/mcp/tools';
import { allow, visitorKey } from '@/lib/rateLimit';
import { flagOn } from '@/lib/flags';

// Najm's remote MCP server (Streamable HTTP, stateless JSON answers). Claude connects here with an OAuth access
// token approved by the owner on /account/claude. Builds started from a tool keep running after the answer.
export const dynamic = 'force-dynamic';
export const maxDuration = 800;

const MAX_BODY = 256 * 1024;
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { ...NO_STORE, ...headers } });

export async function POST(req: Request) {
  if (!originAllowed(req)) return json(rpcError(null, RPC.INVALID_REQUEST, 'Origin not allowed'), 403);
  if (!mcpConfigured()) return json(rpcError(null, RPC.INTERNAL, 'Connector is not configured'), 503);
  if (!protocolHeaderOk(req.headers.get('mcp-protocol-version'))) return json(rpcError(null, RPC.INVALID_REQUEST, 'Unsupported MCP-Protocol-Version'), 400);
  if (!(await allow('mcp-ip:' + visitorKey(req), 60, 600))) return json(rpcError(null, RPC.INVALID_REQUEST, 'Too many requests'), 429, { 'retry-after': '30' });

  const token = bearerOf(req);
  if (!isAccessToken(token)) return json({ error: 'invalid_token', error_description: 'Sign in to Najm to use this connector' }, 401, { 'www-authenticate': wwwAuthenticate(req, token ? 'invalid_token' : undefined) });

  let payload: unknown;
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json(rpcError(null, RPC.INVALID_REQUEST, 'Request too large'), 413);
    payload = JSON.parse(raw);
  } catch { return json(rpcError(null, RPC.PARSE, 'Parse error'), 400); }

  if (await flagOn('mcp_paused')) return json(rpcError(null, RPC.INTERNAL, 'Najm is paused for maintenance, retry shortly'), 503, { 'retry-after': '300' });
  const auth = await authenticate(sha256hex(token), mcpResource(req), toolCallCount(payload));
  if (auth.status === 'unavailable') return json(rpcError(null, RPC.INTERNAL, 'Najm is unavailable, retry shortly'), 503, { 'retry-after': '10' });
  if (auth.status === 'rate') return json(rpcError(null, RPC.INVALID_REQUEST, 'Rate limit: 60 tool calls a minute'), 429, { 'retry-after': String(auth.retry || 30) });
  if (auth.status !== 'ok' || !auth.grant) {
    return json({ error: 'invalid_token', error_description: auth.status === 'suspended' ? 'account suspended' : 'token ' + auth.status }, 401, { 'www-authenticate': wwwAuthenticate(req, 'invalid_token') });
  }
  const scopes = auth.scopes || [];
  const ctx = { grant: auth.grant, scopes, origin: mcpOrigin(req) };
  const out = await handleRpc(payload, { listTools: () => listTools(scopes), callTool: (name, args) => callTool(name, args, ctx) });
  return out.body === undefined ? new Response(null, { status: out.status, headers: NO_STORE }) : json(out.body, out.status);
}

// No server-to-client stream: GET and DELETE are not offered (the spec allows 405).
export function GET() { return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST', ...NO_STORE } }); }
export function DELETE() { return new Response('Method Not Allowed', { status: 405, headers: { allow: 'POST', ...NO_STORE } }); }
