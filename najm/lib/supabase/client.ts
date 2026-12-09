'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../env';
let c: SupabaseClient | null = null;
export function sb(): SupabaseClient { if (!c) c = createBrowserClient(SUPABASE_URL, SUPABASE_KEY); return c; }
