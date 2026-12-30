-- v112 (30 Dec 2026): two security fixes. Changes one function and one storage rule. Removes no data, safe to run twice.
--
-- 1) Referral reward could be farmed: every throwaway account that made a first build paid its inviter 1,000 stars.
--    Now the inviter is paid only when the invited account has a confirmed email or phone, is not the inviter's own
--    account, and the inviter has had fewer than 10 paid invitations in the last 30 days. The invited person's own
--    rewards are unchanged. An invitation that fails these checks at the moment of the first build is not paid later.
-- 2) Files in najm-uploads are public. The upload page already refuses web pages and programs by name; this rule makes
--    the storage itself refuse them too (SVG, HTML, scripts), for anyone who calls the storage API directly.

do $$
begin
  if to_regprocedure('public.najm_claim_reward(text)') is null then
    raise exception 'najm_claim_reward(text) not found: its shape changed, do not run this file';
  end if;
end $$;

create or replace function public.najm_claim_reward(p_kind text)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare me najm_profiles; ok boolean := false; amt int := 0; confirmed boolean := false; recent int := 0;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select * into me from najm_profiles where id = auth.uid();
  if exists(select 1 from najm_rewards where user_id = me.id and kind = p_kind) then raise exception 'ALREADY'; end if;
  if p_kind = 'profile' then amt := 300; ok := me.full_name is not null and me.phone is not null and me.avatar_url is not null;
  elsif p_kind = 'first_build' then amt := 300; ok := exists(select 1 from najm_projects where owner = me.id and html is not null);
  elsif p_kind = 'first_publish' then amt := 500; ok := exists(select 1 from najm_projects where owner = me.id and published);
  elsif p_kind = 'three_projects' then amt := 700; ok := (select count(*) from najm_projects where owner = me.id and html is not null) >= 3;
  elsif p_kind = 'first_payment' then amt := 1000; ok := exists(select 1 from najm_payments where user_id = me.id and status = 'approved');
  else raise exception 'UNKNOWN'; end if;
  if not ok then raise exception 'NOT_YET'; end if;
  insert into najm_rewards(user_id, kind, credits) values (me.id, p_kind, amt);
  update najm_profiles set credits = credits + amt where id = me.id;
  insert into najm_credit_log(user_id, delta, reason) values (me.id, amt, 'reward ' || p_kind);
  if p_kind = 'first_build' and me.referred_by is not null and me.referred_by <> me.id then
    -- one inviter at a time, so the 30-day count below cannot be passed by parallel claims
    perform 1 from najm_profiles where id = me.referred_by for update;
    select (u.email_confirmed_at is not null or u.phone_confirmed_at is not null) into confirmed from auth.users u where u.id = me.id;
    select count(*) into recent from najm_rewards where user_id = me.referred_by and kind like 'ref:%' and created_at > now() - interval '30 days';
    if coalesce(confirmed, false) and recent < 10 and not coalesce(me.suspended, false)
       and not exists(select 1 from najm_profiles r where r.id = me.referred_by and coalesce(r.suspended, false))
       and not exists(select 1 from najm_rewards where user_id = me.referred_by and kind = 'ref:' || me.id) then
      insert into najm_rewards(user_id, kind, credits) values (me.referred_by, 'ref:' || me.id, 1000);
      update najm_profiles set credits = credits + 1000 where id = me.referred_by;
      insert into najm_credit_log(user_id, delta, reason) values (me.referred_by, 1000, 'referral');
      perform najm_notify(me.referred_by, 'reward', 'حصلت على 1,000 نجمة', 'بنى الشخص الذي دعوته أول موقع له.', '/account?tab=referral');
    end if;
  end if;
  return amt;
end $function$;

drop policy if exists najm_uploads_ins on storage.objects;
create policy najm_uploads_ins on storage.objects for insert to authenticated
  with check (
    bucket_id = 'najm-uploads'
    and (storage.foldername(name))[1] = (auth.uid())::text
    and lower(name) !~ '\.(svgz?|html?|xhtml|xml|xsl|js|mjs|php[0-9]?|phtml|exe|bat|cmd|sh|msi|apk|jar|scr|com|vbs|ps1|dll|dmg|app|lnk|hta|swf)(\.[a-z0-9]{1,8})?$'
  );
