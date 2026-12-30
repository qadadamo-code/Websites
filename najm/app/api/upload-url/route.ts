import { randomBytes } from 'node:crypto';
import { sbServer } from '@/lib/supabase/server';

// File types a customer may attach. Everything else (programs, scripts, web pages) is refused.
// SVG is refused too: it is a document that can carry script, and this bucket is public.
const ALLOWED = /\.(png|jpe?g|webp|gif|avif|heic|heif|bmp|tiff?|ico|pdf|docx?|xlsx?|pptx?|csv|tsv|txt|md|json|rtf|odt|ods|odp|mp3|m4a|wav|ogg|aac|mp4|mov|webm|m4v|zip|ai|psd|eps|ttf|otf|woff2?)$/i;

/** Gives the signed-in user a one-time signed upload URL in their own folder of najm-uploads. */
export async function POST(req: Request) {
  const { projectId, name } = (await req.json().catch(() => ({}))) as { projectId?: string; name?: string };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const raw = String(name || 'file').normalize('NFKC');
  // the real type is the LAST extension; names like photo.jpg.exe or page.html are refused
  if (!ALLOWED.test(raw.trim()) || /\.(html?|xhtml|js|mjs|php\d?|phtml|exe|bat|cmd|sh|msi|apk|jar|scr|com|vbs|ps1|dll|dmg|app|lnk|hta|svgz?|xml|xsl|swf)(\.|$)/i.test(raw)) return Response.json({ error: 'TYPE' }, { status: 415 });
  const safe = raw.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.').slice(-80) || 'file';
  const path = `${auth.user.id}/${String(projectId || 'misc').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40) || 'misc'}/${Date.now()}-${randomBytes(8).toString('hex')}-${safe}`;
  const { data, error } = await s.storage.from('najm-uploads').createSignedUploadUrl(path);
  if (error || !data) { console.error('najm upload-url', error?.message); return Response.json({ error: 'FAILED' }, { status: 500 }); }
  const publicUrl = s.storage.from('najm-uploads').getPublicUrl(path).data.publicUrl;
  return Response.json({ path, token: data.token, publicUrl });
}
