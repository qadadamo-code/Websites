import { sbServer } from '@/lib/supabase/server';
import { sbAnon } from '@/lib/supabase/server';
import { allowStrict } from '@/lib/rateLimit';
import { TG_TOKEN } from '@/lib/connections';
import { UUID } from '@/lib/inbox';
import { channelSecret } from '@/lib/inboxServer';
import { META_GRAPH, META_KINDS, type MetaKind } from '@/lib/inboxChannels';
import { appProof } from '@/lib/metaSig';
import { youtubeReady } from '@/lib/inboxYoutube';
import { tiktokReady } from '@/lib/inboxTiktok';
import { xReady } from '@/lib/inboxX';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** GET: which sign-in channels this Najm installation can offer (they need Najm's own app on that service). No secrets. */
export async function GET() {
  return Response.json({ youtube: youtubeReady(), tiktok: tiktokReady(), x: xReady() }, { headers: { 'cache-control': 'private, max-age=60' } });
}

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

  if (b.action === 'meta') {
    // The owner's own Meta app: the token sends answers, the app secret proves that notifications are Meta's.
    const kind = (META_KINDS as readonly string[]).includes(String(b.kind)) ? (b.kind as MetaKind) : null;
    const token = String(b.token || '').trim(), appSecret = String(b.app_secret || '').trim(), phone = String(b.phone_id || '').trim();
    if (!kind || !/^[A-Za-z0-9_|.-]{40,600}$/.test(token) || !/^[a-f0-9]{32}$/i.test(appSecret) || (kind === 'whatsapp' && !/^[0-9]{8,25}$/.test(phone))) return Response.json({ error: 'META_INPUT' }, { status: 400 });
    const graph = async (path: string, method = 'GET') => {
      try {
        const u = new URL(META_GRAPH + path); u.searchParams.set('appsecret_proof', appProof(token, appSecret));
        const r = await fetch(u, { method, headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(9000), cache: 'no-store' });
        return (await r.json().catch(() => ({}))) as Record<string, unknown> & { error?: { code?: number; message?: string } };
      } catch { return { error: { code: -1 } } as Record<string, unknown> & { error?: { code?: number; message?: string } }; }
    };
    const fail = (j: { error?: { code?: number; message?: string } }) => Response.json({ error: j.error?.code === -1 ? 'META_UNREACHABLE' : /appsecret_proof/i.test(j.error?.message || '') ? 'META_SECRET' : 'META_TOKEN' }, { status: 400 });
    let external = '', name = '', page = '';
    if (kind === 'whatsapp') {
      const j = await graph(`/${phone}?fields=display_phone_number,verified_name`);
      if (j.error || !j.display_phone_number) return fail(j);
      external = phone; name = String(j.verified_name || j.display_phone_number).slice(0, 80);
    } else {
      const j = await graph('/me?fields=id,name,instagram_business_account{id,username}');
      if (j.error || !/^[0-9]{5,25}$/.test(String(j.id || ''))) return fail(j);
      page = String(j.id);
      if (kind === 'messenger') { external = page; name = String(j.name || '').slice(0, 80); }
      else {
        const ig = j.instagram_business_account as { id?: string; username?: string } | undefined;
        if (!ig?.id || !/^[0-9]{5,25}$/.test(String(ig.id))) return Response.json({ error: 'META_NO_IG' }, { status: 400 });
        external = String(ig.id); name = '@' + String(ig.username || '').slice(0, 60);
      }
    }
    const { data, error } = await sbAnon().rpc('najm_inbox_channel_save', { p_secret: secret, p_project: project, p_kind: kind, p_external: external, p_name: name, p_value: { token, app_secret: appSecret, ...(page ? { page } : {}) } });
    const saved = data as { id?: string; hook_key?: string; error?: string } | null;
    if (error || !saved) return Response.json({ error: 'NOT_READY' }, { status: 503 });
    if (saved.error === 'TAKEN') return Response.json({ error: 'TAKEN' }, { status: 409 });
    // a Page delivers its messages only to apps subscribed to it
    // and its comments only when the token may read them; without that, messages alone still work
    let sub = kind === 'whatsapp' ? null : await graph(`/${page}/subscribed_apps?subscribed_fields=messages,feed`, 'POST'), comments = !!sub && sub.success === true;
    if (sub && !comments) sub = await graph(`/${page}/subscribed_apps?subscribed_fields=messages`, 'POST');
    return Response.json({ ok: true, id: saved.id, name, hook: `${SITE}/api/inbox/hook/meta/${saved.id}`, verify: saved.hook_key, subscribed: !sub || sub.success === true, comments });
  }

  if (b.action === 'hook') {
    const channel = typeof b.channel === 'string' && UUID.test(b.channel) ? b.channel : '';
    const ch = channel ? await channelSecret(channel) : null;
    if (!ch || ch.project !== project || !ch.active || !(META_KINDS as readonly string[]).includes(ch.kind)) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    return Response.json({ ok: true, hook: `${SITE}/api/inbox/hook/meta/${ch.id}`, verify: ch.hook_key });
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
