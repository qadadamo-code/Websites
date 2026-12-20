import { randomBytes } from 'node:crypto';
import { sbServer } from '@/lib/supabase/server';
import { allowStrict } from '@/lib/rateLimit';

export const maxDuration = 60;

// Figma import: the owner pastes a link to a Figma frame (or file) and a personal access token from their own Figma
// account. Najm reads that frame through Figma's API (texts, colours, fonts, sections, size), renders one picture of
// it, and returns a brief plus the picture, which the builder uses to rebuild the design with real, editable elements.
// The token is used for this request only: it is not stored anywhere.

type Node = { id: string; name: string; type: string; visible?: boolean; characters?: string; style?: { fontFamily?: string; fontSize?: number; fontWeight?: number };
  fills?: { type: string; visible?: boolean; color?: { r: number; g: number; b: number; a?: number } }[]; children?: Node[]; absoluteBoundingBox?: { width: number; height: number } };

const API = 'https://api.figma.com/v1';
const hex = (c: { r: number; g: number; b: number }) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

/** figma.com/{design,file,proto,board}/KEY/Name?node-id=12-34  ->  { key, node: '12:34' } */
function parseLink(raw: string): { key: string; node: string | null } | null {
  let u: URL; try { u = new URL(raw.trim().startsWith('http') ? raw.trim() : 'https://' + raw.trim()); } catch { return null; }
  if (!/(^|\.)figma\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/(?:design|file|proto)\/([A-Za-z0-9]{10,64})(?:\/|$)/);
  if (!m) return null;
  const n = (u.searchParams.get('node-id') || '').replace('-', ':');
  return { key: m[1], node: /^\d+:\d+$/.test(n) ? n : null };
}

async function figma(path: string, token: string) {
  const r = await fetch(API + path, { headers: { 'X-Figma-Token': token }, signal: AbortSignal.timeout(20000), cache: 'no-store' });
  if (r.status === 403 || r.status === 401) throw new Error('TOKEN');
  if (r.status === 404) throw new Error('NOT_FOUND');
  if (r.status === 429) throw new Error('RATE');
  if (!r.ok) throw new Error('FIGMA_' + r.status);
  return r.json();
}

/** What the frame says, in reading order, with its colours, fonts and top-level sections. */
function digest(root: Node) {
  const texts: { t: string; size: number }[] = [], colors = new Map<string, number>(), fonts = new Map<string, number>();
  let seen = 0;
  const walk = (n: Node, depth: number) => {
    if (n.visible === false || seen++ > 4000) return;
    for (const f of n.fills || []) if (f.type === 'SOLID' && f.visible !== false && f.color && (f.color.a ?? 1) > 0.3) { const h = hex(f.color); colors.set(h, (colors.get(h) || 0) + 1); }
    if (n.type === 'TEXT' && n.characters?.trim()) {
      if (texts.length < 160) texts.push({ t: n.characters.replace(/\s+/g, ' ').trim().slice(0, 400), size: n.style?.fontSize || 14 });
      if (n.style?.fontFamily) fonts.set(n.style.fontFamily, (fonts.get(n.style.fontFamily) || 0) + 1);
    }
    for (const c of n.children || []) walk(c, depth + 1);
  };
  walk(root, 0);
  const sections = (root.children || []).filter((c) => c.visible !== false).slice(0, 20).map((c) => c.name.slice(0, 60));
  const big = Math.max(...texts.map((x) => x.size), 14);
  const lines = texts.map((x) => (x.size >= big * 0.75 ? '# ' : x.size >= 20 ? '## ' : '') + x.t);
  return {
    lines, sections,
    colors: [...colors.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).filter((c) => c !== '#ffffff' && c !== '#000000').slice(0, 6),
    fonts: [...fonts.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f).slice(0, 3),
    size: root.absoluteBoundingBox ? `${Math.round(root.absoluteBoundingBox.width)}×${Math.round(root.absoluteBoundingBox.height)}` : '',
    mobile: (root.absoluteBoundingBox?.width || 1440) < 600,
  };
}

/** POST {url, token}: reads one Figma frame and returns {brief, image, summary}. */
export async function POST(req: Request) {
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (!(await allowStrict('figma:' + auth.user.id, 3600, 30))) return Response.json({ error: 'RATE' }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { url?: string; token?: string };
  const link = parseLink(String(b.url || ''));
  if (!link) return Response.json({ error: 'BAD_URL' }, { status: 400 });
  const token = String(b.token || '').trim();
  if (!/^[A-Za-z0-9_-]{20,120}$/.test(token)) return Response.json({ error: 'TOKEN' }, { status: 400 });

  try {
    let node: Node | null = null, fileName = '';
    if (link.node) {
      const j = await figma(`/files/${link.key}/nodes?ids=${encodeURIComponent(link.node)}`, token);
      fileName = j.name || '';
      node = j.nodes?.[link.node]?.document || null;
    } else {
      // no frame in the link: take the first frame on the first page
      const j = await figma(`/files/${link.key}?depth=2`, token);
      fileName = j.name || '';
      const page = (j.document?.children || [])[0] as Node | undefined;
      const first = (page?.children || []).find((c: Node) => ['FRAME', 'COMPONENT', 'SECTION'].includes(c.type));
      if (first) { const k = await figma(`/files/${link.key}/nodes?ids=${encodeURIComponent(first.id)}`, token); node = k.nodes?.[first.id]?.document || null; }
    }
    if (!node) return Response.json({ error: 'NO_FRAME' }, { status: 422 });
    const d = digest(node);

    // one picture of the frame, kept in the owner's own upload folder so the builder can look at it
    let image = '';
    try {
      const im = await figma(`/images/${link.key}?ids=${encodeURIComponent(node.id)}&format=png&scale=1`, token);
      const src = im.images?.[node.id];
      if (typeof src === 'string' && /^https:\/\/[a-z0-9.-]+\.amazonaws\.com\//i.test(src)) {
        const r = await fetch(src, { signal: AbortSignal.timeout(20000) });
        const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : null;
        if (buf && buf.length < 12 * 1024 * 1024 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
          const path = `${auth.user.id}/figma/${Date.now()}-${randomBytes(8).toString('hex')}.png`;
          const { data: up } = await s.storage.from('najm-uploads').createSignedUploadUrl(path);
          if (up) {
            const { error } = await s.storage.from('najm-uploads').uploadToSignedUrl(path, up.token, buf, { contentType: 'image/png' });
            if (!error) image = s.storage.from('najm-uploads').getPublicUrl(path).data.publicUrl;
          }
        }
      }
    } catch { /* the brief alone is still useful */ }

    const brief = [
      'ابنِ هذا التصميم القادم من Figma كموقع حقيقي متجاوب داخل نجم.',
      '- التزم بترتيب الأقسام والنصوص والألوان والخطوط كما في التصميم، وأعد بناءه بعناصر HTML حقيقية قابلة للتعديل (لا تضع صورة التصميم نفسها في الصفحة).',
      d.mobile ? '- التصميم لشاشة جوال: اجعله يعمل جيداً على الشاشات الكبيرة أيضاً.' : '- التصميم لشاشة كبيرة: اجعله يعمل جيداً على الجوال أيضاً.',
      '- إن كانت هناك صور فوتوغرافية في التصميم فضع مكانها صوراً مناسبة، وأبقِ الأزرار والروابط عاملة.',
      `اسم الملف في Figma: ${fileName} · الإطار: ${node.name}${d.size ? ' · المقاس ' + d.size : ''}`,
      d.sections.length ? `الأقسام بالترتيب: ${d.sections.join(' ← ')}` : '',
      d.colors.length ? `الألوان: ${d.colors.join(' , ')}` : '',
      d.fonts.length ? `الخطوط: ${d.fonts.join(' , ')}` : '',
      d.lines.length ? 'النصوص كما وردت في التصميم (# للعناوين الكبيرة):\n' + d.lines.join('\n') : '',
    ].filter(Boolean).join('\n').slice(0, 9000);

    return Response.json({ brief, image, summary: { file: fileName, frame: node.name, size: d.size, colors: d.colors, fonts: d.fonts, sections: d.sections.length, texts: d.lines.length } });
  } catch (e) {
    const m = String((e as Error).message || e);
    if (m === 'TOKEN' || m === 'NOT_FOUND' || m === 'RATE') return Response.json({ error: m }, { status: m === 'RATE' ? 429 : 422 });
    console.error('figma import', m.slice(0, 120));
    return Response.json({ error: 'FAILED' }, { status: 502 });
  }
}
