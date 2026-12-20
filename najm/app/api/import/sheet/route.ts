import { sbServer } from '@/lib/supabase/server';
import { safeFetch, readCapped } from '@/lib/safeFetch';
import { allowStrict } from '@/lib/rateLimit';
import { parseCsv } from '@/lib/sheet';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Reads a table the owner already keeps elsewhere: a Google Sheet shared as "anyone with the link", or any public CSV link.
// Only what that link already shows to anyone; no keys and no sign-in.
function csvUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const g = u.hostname === 'docs.google.com' && u.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (g) {
    const gid = (u.hash.match(/gid=(\d+)/) || u.search.match(/gid=(\d+)/) || [])[1];
    return `https://docs.google.com/spreadsheets/d/${g[1]}/export?format=csv${gid ? '&gid=' + gid : ''}`;
  }
  if (/\.csv$/i.test(u.pathname) || /[?&](format|output)=csv\b/i.test(u.search)) return u.toString();
  return null;
}

/** POST {url}: {source, rows} where rows[0] is the header. */
export async function POST(req: Request) {
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  if (!(await allowStrict('sheetimport:' + auth.user.id, 600, 15))) return Response.json({ error: 'RATE' }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { url?: string };
  const url = csvUrl(String(b.url || '').trim());
  if (!url) return Response.json({ error: 'BAD_URL' }, { status: 400 });
  let text = '';
  try {
    const r = await safeFetch(url, { timeout: 15000, headers: { accept: 'text/csv,text/plain' } });
    if (!r.ok) return Response.json({ error: r.status === 401 || r.status === 403 || r.status === 404 ? 'PRIVATE' : 'FETCH' }, { status: 502 });
    text = await readCapped(r, 8_000_000);
  } catch { return Response.json({ error: 'FETCH' }, { status: 502 }); }
  // a private Google Sheet answers with its sign-in page, not CSV
  if (/^\s*<(!doctype|html)/i.test(text)) return Response.json({ error: 'PRIVATE' }, { status: 403 });
  const rows = parseCsv(text, 5001);
  if (rows.length < 2) return Response.json({ error: 'EMPTY' }, { status: 422 });
  return Response.json({ source: url.includes('docs.google.com') ? 'google' : 'csv', rows });
}
