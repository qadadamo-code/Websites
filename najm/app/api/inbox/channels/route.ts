import { sbServer } from '@/lib/supabase/server';
import { sbAnon } from '@/lib/supabase/server';
import { allowStrict } from '@/lib/rateLimit';
import { TG_TOKEN } from '@/lib/connections';
import { UUID } from '@/lib/inbox';
import { channelSecret } from '@/lib/inboxServer';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://najm.theplanetco.com').replace(/\/+$/, '');
const tg = async (token: string, method: string, body?: unknown) => {
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(9000), cache: 'no-store' });
    return (await r.json().catch(() => ({}))) as { ok?: boolean; result?: Record<string, unknown> };
  } catch { return { ok: false } as { ok?: boolean; result?: Record<string, unknown> }; }
};

/** POST {project, action}: connect or disconnect a channel of the project's inbox (owner and editors).
 * telegram: {token} the owner's own bot token, checked with Telegram, then the bot is pointed at this project.
 * widget: creates the chat window for any website and returns its id.
 * off: {channel} disconnects; conversations stay, credentials are forgotten. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const project = typeof b.project === 'string' && UUID.test(b.project) ? b.project : '';
  if (!project) return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: can } = await s.rpc('najm_agent_can', { p_project: project });
  if (can !== true) return Response.json({ error: 'EDITORS_ONLY' }, { status: 403 });
  const secret = process.env.NAJM_CRON_SECRET;
  if (!secret) return Response.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  if (!(await allowStrict('inboxch:' + auth.user.id, 600, 20))) return Response.json({ error: 'RATE' }, { status: 429 });

  if (b.action === 'telegram') {
    const token = String(b.token || '').trim();
    if (!TG_TOKEN.test(token)) return Response.json({ error: 'TG_TOKEN' }, { status: 400 });
    const me = await tg(token, 'getMe');
    if (!me.ok || !me.result?.id) return Response.json({ error: 'TG_TOKEN' }, { status: 400 });
    const { data, error } = await sbAnon().rpc('najm_inbox_channel_save', { p_secret: secret, p_project: project, p_kind: 'telegram', p_external: String(me.result.id), p_name: '@' + String(me.result.username || ''), p_value: { token } });
    const saved = data as { id?: string; hook_key?: string; error?: string } | null;
    if (error || !saved) return Response.json({ error: 'NOT_READY' }, { status: 503 });
    if (saved.error === 'TAKEN') return Response.json({ error: 'TAKEN' }, { status: 409 });
    const hook = await tg(token, 'setWebhook', { url: `${SITE}/api/inbox/hook/telegram/${saved.id}`, secret_token: saved.hook_key, allowed_updates: ['message'], drop_pending_updates: true });
    if (!hook.ok) { await s.rpc('najm_inbox_channel_off', { p_channel: saved.id }); return Response.json({ error: 'TG_HOOK' }, { status: 502 }); }
    return Response.json({ ok: true, id: saved.id, name: '@' + String(me.result.username || '') });
  }

  if (b.action === 'widget') {
    const { data: list } = await s.rpc('najm_inbox_channels_list', { p_project: project });
    const have = ((list as { id: string; kind: string }[]) || []).find((c) => c.kind === 'widget');
    if (have) return Response.json({ ok: true, id: have.id });
    const { data, error } = await sbAnon().rpc('najm_inbox_channel_save', { p_secret: secret, p_project: project, p_kind: 'widget', p_external: '', p_name: 'widget', p_value: {} });
    const saved = data as { id?: string } | null;
    if (error || !saved?.id) return Response.json({ error: 'NOT_READY' }, { status: 503 });
    return Response.json({ ok: true, id: saved.id });
  }

  if (b.action === 'off') {
    const channel = typeof b.channel === 'string' && UUID.test(b.channel) ? b.channel : '';
    const ch = channel ? await channelSecret(channel) : null;
    if (!ch || ch.project !== project) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    if (ch.kind === 'telegram' && ch.secret?.token) await tg(ch.secret.token, 'deleteWebhook');
    const { error } = await s.rpc('najm_inbox_channel_off', { p_channel: channel });
    return Response.json({ ok: !error });
  }
  return Response.json({ error: 'BAD_INPUT' }, { status: 400 });
}
