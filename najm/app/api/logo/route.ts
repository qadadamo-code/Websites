import { generateObject } from 'ai';
import { z } from 'zod';
import { sbServer } from '@/lib/supabase/server';
import { FAST_MODEL, gatewayErrorCode, ACTION_CREDITS } from '@/lib/models';
import { creditGuard } from '@/lib/credits';
import { charge, chargeKey } from '@/lib/charge';
import { sanitizeSvg } from '@/lib/svgSafe';

export const maxDuration = 90;

const schema = z.object({
  logos: z.array(z.object({
    title: z.string().describe('Two or three words naming the concept, in the language of the business name'),
    idea: z.string().describe('One short sentence explaining the idea behind the mark'),
    svg: z.string().describe('A complete standalone SVG document'),
  })),
});
const STYLES: Record<string, string> = {
  modern: 'modern geometric, confident and simple',
  classic: 'classic and elegant, timeless, refined proportions',
  playful: 'friendly and playful, rounded shapes, warm',
  minimal: 'ultra minimal, one strong shape, lots of negative space',
  arabic: 'inspired by Arabic calligraphy and geometric Islamic patterns, modern execution',
};
const HEX = /^#[0-9a-f]{6}$/i;

/** POST {projectId, name, field, colors[], style}: 4 to 6 logo concepts as clean SVG. Charged like one content batch. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { projectId?: string; name?: string; field?: string; colors?: unknown; style?: string };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const { data: p } = await s.from('najm_projects').select('id,name,prompt').eq('id', String(b.projectId || '')).eq('owner', auth.user.id).single();
  if (!p) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  const name = String(b.name || p.name || '').trim().slice(0, 40);
  if (!name) return Response.json({ error: 'EMPTY' }, { status: 400 });
  const field = String(b.field || p.prompt || '').trim().slice(0, 300);
  const colors = (Array.isArray(b.colors) ? b.colors : []).filter((c): c is string => typeof c === 'string' && HEX.test(c)).slice(0, 3);
  const style = STYLES[String(b.style || 'modern')] || STYLES.modern;
  const cost = ACTION_CREDITS.content;
  const blocked = await creditGuard(s, auth.user.id, cost);
  if (blocked) return blocked;
  try {
    const { object } = await generateObject({
      model: FAST_MODEL,
      schema,
      prompt: `You are a senior brand identity designer. Design 6 distinct logo concepts for the business "${name}".
What the business does: ${field || 'a small business in Egypt'}
Style direction: ${style}
${colors.length ? `Brand colours to use (first is primary): ${colors.join(', ')}. You may add one dark neutral (#16131f) and white.` : 'Choose a fitting palette of at most 3 colours per concept.'}

Each concept must be a different idea (for example: a symbol built from the first letter, an abstract mark about the field, a badge or emblem, a pure wordmark, a monogram, a symbol plus name lockup).
SVG rules (strict):
- One standalone <svg> with viewBox="0 0 512 512" and no width or height attributes. Keep the drawing inside a safe margin of 32 units.
- Use only: svg, g, path, circle, ellipse, rect, line, polyline, polygon, text, tspan, defs, linearGradient, radialGradient, stop, clipPath.
- Never use: script, style elements, style attributes, class, image, use, a, foreignObject, filter, animate, event handlers, external links or fonts.
- Colours as fill and stroke attributes. Gradients only through url(#id) defined in the same file.
- If the concept shows the business name, write it with <text> using font-family="Tajawal, Cairo, 'IBM Plex Sans Arabic', Arial, sans-serif", font-weight="700", text-anchor="middle", and keep it short and large enough to read at 64px.
- The mark must read well on both a white and a dark background: do not rely on a white shape without an outline.
- Clean, balanced, professional vector work with few nodes. Under 6 KB each.`,
    });
    const logos = object.logos
      .map((l) => ({ title: l.title.slice(0, 60), idea: l.idea.slice(0, 200), svg: sanitizeSvg(l.svg, 20_000) }))
      .filter((l): l is { title: string; idea: string; svg: string } => !!l.svg)
      .slice(0, 6);
    if (logos.length < 2) return Response.json({ error: 'FAILED' }, { status: 502 });
    await charge(s, p.id, cost, 'logo ' + p.id, chargeKey('logo'));
    await s.from('najm_content').insert({ project_id: p.id, owner: auth.user.id, kind: 'logo', content: { name, field, colors, style: b.style || 'modern', logos } });
    return Response.json({ logos, cost });
  } catch (e) {
    return Response.json({ error: gatewayErrorCode(e) }, { status: 502 });
  }
}
