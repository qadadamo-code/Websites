export const SB_URL = 'https://fxgljuswxeovwimfokml.supabase.co';
// Public key only. Every Tam table is closed to it; all reads and writes go through the tam-api Edge Function,
// which checks the session token and runs the business rules with the service role on the server.
export const SB_ANON = 'sb_publishable_l9G4Rf4BwKtJfXjLbqtzoA_lerUfKHZ';
export const API = `${SB_URL}/functions/v1/tam-api`;
export const BUCKET = 'tam-media';
