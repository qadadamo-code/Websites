import { sbServer } from '@/lib/supabase/server';

// Voice assistant calls. The agent id is public; the daily talk time per account is enforced here.
const AGENT = () => process.env.NEXT_PUBLIC_NAJM_VOICE_AGENT || '';

export async function GET() {
  return Response.json({ on: !!AGENT() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (!AGENT()) return Response.json({ error: 'OFF' }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string; seconds?: number };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });

  if (b.action === 'end') {
    if (!b.id || !/^[0-9a-f-]{36}$/i.test(b.id)) return Response.json({ error: 'BAD' }, { status: 400 });
    await s.rpc('najm_voice_end', { p_id: b.id, p_seconds: Math.max(0, Math.min(3600, Math.round(Number(b.seconds) || 0))) });
    return Response.json({ ok: true });
  }

  const { data, error } = await s.rpc('najm_voice_start');
  if (error || !data) return Response.json({ error: 'FAILED' }, { status: 500 });
  if (data.error) return Response.json({ error: String(data.error).toUpperCase() }, { status: data.error === 'auth' ? 401 : 429 });

  // With a server key the call starts from a short-lived token, so the agent can be closed to everyone else.
  let token: string | null = null;
  const key = process.env.ELEVENLABS_API_KEY;
  if (key) {
    try {
      const r = await fetch('https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=' + encodeURIComponent(AGENT()), { headers: { 'xi-api-key': key }, cache: 'no-store' });
      if (r.ok) token = ((await r.json()) as { token?: string }).token || null;
    } catch { /* fall back to the public agent */ }
  }
  return Response.json({ id: data.id, max: data.max, agentId: token ? null : AGENT(), token });
}
