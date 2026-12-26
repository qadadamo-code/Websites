-- Security fixes of 26 Dec 2026 (audit findings NAJM-07 and NAJM-10). NOT APPLIED: run by hand in the SQL editor.
-- Safe to run before or after the code of the same pull request is live, and safe to run twice.
-- It adds one function and sets one bucket limit. It deletes nothing and changes no row of customer data.
-- The second file, security_2026_12_26_after_deploy.sql, must wait until the new code is live in production.

-- ───────────── NAJM-07: a system's data PIN is only checked through the server ─────────────
-- Today najm_db (the data API of customer systems, opened by a 4 to 12 digit PIN) can be called straight at
-- /rest/v1/rpc/najm_db with the public key, without passing through /api/db/<slug>.
-- najm_db_s is the same function behind the server secret, like the other p_secret functions: it checks the secret
-- and hands every argument to najm_db unchanged, so answers, errors, the wrong-PIN counter and the lock stay the same.
-- The route /api/db/[slug] calls najm_db_s when it exists and falls back to najm_db while it does not.
do $$
begin
  if to_regprocedure('public.najm_db(text,text,text,text,bigint,jsonb)') is null then
    raise exception 'najm_db(text,text,text,text,bigint,jsonb) not found: its shape changed, do not run this file';
  end if;
  if pg_get_function_result('public.najm_db(text,text,text,text,bigint,jsonb)'::regprocedure) <> 'jsonb' then
    raise exception 'najm_db no longer returns jsonb: its shape changed, do not run this file';
  end if;
end $$;

create or replace function public.najm_db_s(p_secret text, p_slug text, p_pin text, p_op text, p_collection text, p_id bigint default null, p_data jsonb default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  return public.najm_db(p_slug, p_pin, p_op, p_collection, p_id, p_data);
end $$;
revoke execute on function public.najm_db_s(text, text, text, text, text, bigint, jsonb) from public;
grant execute on function public.najm_db_s(text, text, text, text, text, bigint, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';

-- Check (expects one row, security definer = true):
--   select proname, prosecdef from pg_proc where oid = to_regprocedure('public.najm_db_s(text,text,text,text,text,bigint,jsonb)');
-- Rollback (if the after_deploy file was run, run ITS rollback first; the route then falls back to najm_db by itself):
--   drop function if exists public.najm_db_s(text, text, text, text, text, bigint, jsonb);
--   notify pgrst, 'reload schema';

-- ───────────── NAJM-10: a size limit on the uploads bucket ─────────────
-- The bucket najm-uploads had no size limit of its own, so a signed-in account could store files of any size by
-- uploading straight to Storage. 50 MB is above every limit the app itself sets (the largest is 20 MB, admin
-- attachments) and leaves room for the videos the upload route allows. The largest file stored on the audit day
-- was 0.6 MB. A lower limit that is already set is kept.
update storage.buckets set file_size_limit = 52428800
  where id = 'najm-uploads' and (file_size_limit is null or file_size_limit > 52428800);

-- Check:
--   select id, public, file_size_limit from storage.buckets where id = 'najm-uploads';
-- Rollback:
--   update storage.buckets set file_size_limit = null where id = 'najm-uploads';
