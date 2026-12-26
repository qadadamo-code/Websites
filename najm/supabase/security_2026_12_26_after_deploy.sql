-- Security fixes of 26 Dec 2026, second step (audit finding NAJM-07). NOT APPLIED: run by hand in the SQL editor.
-- ORDER MATTERS. Run this file only when BOTH are true:
--   1. security_2026_12_26.sql has been run (najm_db_s exists), and
--   2. the code of the same pull request is LIVE in production (the route /api/db/[slug] calls najm_db_s).
-- Run earlier, every customer system's data page stops working until the rollback below is run.
-- Before running, open one published system, enter its PIN and add or edit a row: it must work.

-- ───────────── NAJM-07: najm_db is no longer callable with the public key ─────────────
-- After this, the PIN can only be tried through the server route. najm_db_s is security definer, so its own call
-- to najm_db keeps working.
do $$
begin
  if to_regprocedure('public.najm_db_s(text,text,text,text,text,bigint,jsonb)') is null then
    raise exception 'najm_db_s not found: run security_2026_12_26.sql first';
  end if;
end $$;

revoke execute on function public.najm_db(text, text, text, text, bigint, jsonb) from public, anon, authenticated;

-- Check (expects false, false):
--   select has_function_privilege('anon', 'public.najm_db(text,text,text,text,bigint,jsonb)', 'execute'),
--          has_function_privilege('authenticated', 'public.najm_db(text,text,text,text,bigint,jsonb)', 'execute');
-- Then open a published system again, enter its PIN and add or edit a row.
-- Rollback (restores the state before this file):
--   grant execute on function public.najm_db(text, text, text, text, bigint, jsonb) to anon, authenticated;
