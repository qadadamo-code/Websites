# najm نجم

Planet Creative Marketing's self-serve AI website builder.

- Next.js 15 app (this folder), deployed on Vercel (root directory `najm`).
- Supabase project "Planet Co", tables prefixed `najm_` (see `supabase/schema.sql`).
- AI generation through Vercel AI Gateway (`NAJM_MODEL`, default `anthropic/claude-sonnet-5.5`).
- Published sites are served at `/s/<slug>`.
- Optional env: `NEXT_PUBLIC_PAY_INSTAPAY`, `NEXT_PUBLIC_PAY_VODAFONE`, `NEXT_PUBLIC_PAY_BANK` (payment instructions shown on /billing).
