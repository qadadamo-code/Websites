// Public Supabase config (publishable key is safe to ship to the browser).
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://fxgljuswxeovwimfokml.supabase.co';
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_l9G4Rf4BwKtJfXjLbqtzoA_lerUfKHZ';
// Published sites live on their own origin, separate from the app (see middleware.ts).
export const SITES_ORIGIN = 'https://' + (process.env.NEXT_PUBLIC_SITES_HOST || 'najm-six.vercel.app');
export const WHATSAPP = '201203101104';
export const MODEL = process.env.NAJM_MODEL || 'anthropic/claude-sonnet-5.5';
