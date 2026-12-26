import type { SupabaseClient } from '@supabase/supabase-js';

// store: products, stock and coupons; finance: sales, profit and expenses (schema v107)
export type Perm = 'edit' | 'orders' | 'data' | 'analytics' | 'store' | 'finance';
export const PERMS: Perm[] = ['edit', 'orders', 'data', 'analytics', 'store', 'finance'];

/** A member's permissions from their role; a custom role carries its own list. */
export const permsOf = (role: string | null | undefined, perms?: string[] | null): Perm[] =>
  role === 'editor' ? ['edit'] : role === 'orders' ? ['orders'] : role === 'data' ? ['data'] : role === 'analyst' ? ['analytics']
    : role === 'store' ? ['store'] : role === 'accountant' ? ['finance']
    : role === 'custom' ? PERMS.filter((p) => (perms || []).includes(p)) : [];

/** Where an invited member lands: the builder when they may edit, otherwise their first page. */
export const memberHome = (id: string, role: string | null | undefined, perms?: string[] | null) => {
  const ps = permsOf(role, perms);
  return ps.includes('edit') ? `/build/${id}` : ps.includes('orders') ? `/p/${id}/orders` : ps.includes('store') || ps.includes('finance') ? `/p/${id}/store` : ps.includes('data') ? `/p/${id}/data`
    : ps.includes('analytics') ? `/p/${id}/insights` : role === 'viewer' || role === 'custom' ? `/p/${id}/view` : `/build/${id}`;
};

/** The signed-in member's role and permissions in a project (null role when not a member). */
export async function memberAccess(s: SupabaseClient, id: string): Promise<{ role: string | null; perms: Perm[] }> {
  const { data: role } = await s.rpc('najm_member_role', { p_project: id });
  let raw: string[] | null = null;
  if (role === 'custom') { const { data } = await s.rpc('najm_member_perms', { p_project: id }); raw = (data as string[] | null) || []; }
  return { role: (role as string | null) || null, perms: permsOf(role as string | null, raw) };
}
