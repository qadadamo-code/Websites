// WhatsApp Cloud API (Meta) helpers. Env: WA_TOKEN, WA_PHONE_ID, WA_ALERT_TEMPLATE (optional, 1 body param, lang ar)
const G = process.env.WA_GRAPH_URL || 'https://graph.facebook.com/v21.0';
export const waReady = () => !!(process.env.WA_TOKEN && process.env.WA_PHONE_ID);

async function post(body: unknown) {
  const r = await fetch(`${G}/${process.env.WA_PHONE_ID}/messages`, {
    method: 'POST', headers: { authorization: `Bearer ${process.env.WA_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...(body as object) }),
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, j } as { ok: boolean; j: { error?: { code?: number; message?: string } } };
}

export async function waText(to: string, text: string) {
  if (!waReady()) return { ok: false, j: { error: { message: 'WA not configured' } } };
  return post({ to, type: 'text', text: { body: text.slice(0, 4000), preview_url: true } });
}

export async function waImage(to: string, link: string, caption: string) {
  if (!waReady()) return { ok: false, j: {} };
  return post({ to, type: 'image', image: { link, caption: caption.slice(0, 1000) } });
}

// Proactive message: free-form inside the 24h window, otherwise the approved utility template.
export async function waNotify(to: string, text: string) {
  const r = await waText(to, text);
  if (r.ok) return r;
  const tpl = process.env.WA_ALERT_TEMPLATE;
  if (!tpl) return r;
  return post({ to, type: 'template', template: { name: tpl, language: { code: process.env.WA_ALERT_LANG || 'ar' },
    components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\s+/g, ' ').slice(0, 900) }] }] } });
}

// Reply buttons (inside the 24h window). Titles are limited to 20 characters by WhatsApp.
export async function waButtons(to: string, text: string, buttons: { id: string; title: string }[]) {
  if (!waReady()) return { ok: false, j: {} };
  return post({ to, type: 'interactive', interactive: { type: 'button', body: { text: text.slice(0, 1000) },
    action: { buttons: buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id, title: b.title.slice(0, 20) } })) } } });
}

// One-time code through an approved AUTHENTICATION template with a copy-code button (env WA_OTP_TEMPLATE).
export async function waOtp(to: string, code: string) {
  const name = process.env.WA_OTP_TEMPLATE;
  if (!waReady() || !name) return { ok: false, j: { error: { message: 'OTP template not configured' } } };
  return post({ to, type: 'template', template: { name, language: { code: process.env.WA_OTP_LANG || 'ar' }, components: [
    { type: 'body', parameters: [{ type: 'text', text: code }] },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
  ] } });
}

export async function waMarkRead(id: string) {
  if (!waReady()) return;
  await post({ status: 'read', message_id: id }).catch(() => {});
}

export async function waMedia(id: string): Promise<{ data: Uint8Array; mime: string } | null> {
  if (!waReady()) return null;
  const h = { authorization: `Bearer ${process.env.WA_TOKEN}` };
  const meta = await fetch(`${G}/${id}`, { headers: h }).then((r) => r.json()).catch(() => null) as { url?: string; mime_type?: string } | null;
  if (!meta?.url) return null;
  const r = await fetch(meta.url, { headers: h });
  if (!r.ok) return null;
  return { data: new Uint8Array(await r.arrayBuffer()), mime: (meta.mime_type || 'audio/ogg').split(';')[0] };
}

export async function verifySignature(raw: string, sig: string | null) {
  const secret = process.env.WA_APP_SECRET;
  if (!secret) return true; // not configured yet
  if (!sig?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const hex = Array.from(mac).map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex === sig.slice(7);
}
