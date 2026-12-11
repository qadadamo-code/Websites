import { isAnyToken, sha256hex } from '@/lib/mcp/oauth';
import { NO_STORE } from '@/lib/mcp/http';
import { revokeToken, mcpConfigured } from '@/lib/mcp/db';
import { allow, visitorKey } from '@/lib/rateLimit';

// Token revocation (RFC 7009): an access or refresh token ends the whole connection. Always 200, as the RFC says.
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (mcpConfigured() && (await allow('mcp-rev:' + visitorKey(req), 60, 60))) {
    try {
      const raw = await req.text();
      const form = (req.headers.get('content-type') || '').includes('application/json') ? new URLSearchParams(Object.entries(JSON.parse(raw) || {}).map(([k, v]) => [k, String(v ?? '')])) : new URLSearchParams(raw);
      const t = form.get('token');
      if (raw.length < 8000 && isAnyToken(t)) await revokeToken(sha256hex(t));
    } catch { /* always 200 */ }
  }
  return new Response(null, { status: 200, headers: NO_STORE });
}
