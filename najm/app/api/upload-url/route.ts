import { sbServer } from '@/lib/supabase/server';

/** Gives the signed-in user a one-time signed upload URL in their own folder of najm-uploads. */
export async function POST(req: Request) {
  const { projectId, name } = (await req.json()) as { projectId?: string; name?: string };
  const s = await sbServer();
  const { data: auth } = await s.auth.getUser();
  if (!auth.user) return Response.json({ error: 'AUTH' }, { status: 401 });
  const safe = (name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80) || 'file';
  const path = `${auth.user.id}/${(projectId || 'misc').replace(/[^a-zA-Z0-9-]/g, '')}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
  const { data, error } = await s.storage.from('najm-uploads').createSignedUploadUrl(path);
  if (error || !data) { console.error('najm upload-url', error?.message); return Response.json({ error: error?.message || 'FAILED' }, { status: 500 }); }
  const publicUrl = s.storage.from('najm-uploads').getPublicUrl(path).data.publicUrl;
  return Response.json({ path, token: data.token, publicUrl });
}
