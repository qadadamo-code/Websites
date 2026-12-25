'use client';
import { sb } from '@/lib/supabase/client';

// The owner's library: images, logos, files and saved page sections, shared by all of their projects.
export type AssetKind = 'image' | 'logo' | 'file' | 'block';
export type Asset = { id: number; kind: AssetKind; name: string; url: string | null; mime: string | null; size: number | null; html?: string | null; created_at: string };

export const kindFor = (name: string, mime: string, logo = false): AssetKind =>
  mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(name) ? (logo || /logo|لوجو|لوغو|شعار/i.test(name) ? 'logo' : 'image') : 'file';

/** Adds an uploaded file to the library. Silent: the library is a convenience and never blocks an upload. */
export async function remember(a: { name: string; url: string; path?: string; mime?: string; size?: number; logo?: boolean; projectId?: string }) {
  try {
    await sb().from('najm_assets').insert({ kind: kindFor(a.name, a.mime || '', a.logo), name: a.name.slice(0, 120) || 'file', url: a.url, path: a.path || null, mime: (a.mime || '').slice(0, 120) || null, size: a.size ?? null, project_id: a.projectId || null });
  } catch { /* already in the library, full, or not available yet */ }
}

export async function listAssets(kinds?: AssetKind[]): Promise<Asset[] | null> {
  let q = sb().from('najm_assets').select('id,kind,name,url,mime,size,created_at' + (kinds?.includes('block') ? ',html' : '')).order('created_at', { ascending: false }).limit(300);
  if (kinds?.length) q = q.in('kind', kinds);
  const { data, error } = await q;
  if (error) return null;
  return (data as unknown as Asset[]) || [];
}

export async function saveBlock(name: string, html: string): Promise<string | null> {
  const { error } = await sb().from('najm_assets').insert({ kind: 'block', name: name.slice(0, 120) || 'section', html });
  if (!error) return null;
  return /LIBRARY_FULL/.test(error.message) ? 'FULL' : /octet_length|check/i.test(error.message) ? 'BIG' : 'FAILED';
}

export const fmtBytes = (n: number | null) => (n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
