import { registerClient } from '@/lib/mcp/oauth';
import { NO_STORE } from '@/lib/mcp/http';
import { visitorKey, allowStrict } from '@/lib/rateLimit';

// Dynamic client registration (RFC 7591). Stores nothing: the client_id is a signed token with the client name and
// its return address, and only Claude's own callback is accepted. A registered client has no rights at all until
// the owner approves it while signed in to Najm.
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!(await allowStrict('mcp-reg:' + visitorKey(req), 60, 30))) return Response.json({ error: 'temporarily_unavailable', error_description: 'Too many registrations, retry later' }, { status: 429, headers: NO_STORE });
  let body: unknown;
  try { const raw = await req.text(); if (raw.length > 8000) throw new Error('large'); body = JSON.parse(raw); }
  catch { return Response.json({ error: 'invalid_client_metadata', error_description: 'JSON body expected' }, { status: 400, headers: NO_STORE }); }
  const r = registerClient(body);
  if (!r.ok) return Response.json({ error: r.error, error_description: r.description }, { status: r.status || 400, headers: NO_STORE });
  return Response.json(r.response, { status: 201, headers: NO_STORE });
}
