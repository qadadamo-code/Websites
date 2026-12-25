'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../env';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let c: any = null;
export function sb(): SupabaseClient { if (!c) c = createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { auth: { experimental: { passkey: true } } } as Parameters<typeof createBrowserClient>[2]); return c as SupabaseClient; }
