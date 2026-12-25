-- v49: WhatsApp site edits go through the same path as the site-building chat.
-- An owner who linked and verified a WhatsApp number can edit their site by message: the edit is locked like a
-- chat build (one at a time), recorded in the project chat, kept as a draft when one is waiting or when a published
-- site would get a broken page, saved in the version history, and charged by real usage like the chat.
-- Also: at most 5 wrong linking codes per code (a typo'd number can no longer be guessed into an account).
-- All functions are server-only (NAJM_CRON_SECRET) and act only on projects owned by the verified number's account.

alter table public.najm_wa add column if not exists tries int not null default 0;

create or replace function public.najm_wa_verify(p_secret text, p_phone text, p_code text)
 returns boolean language plpgsql security definer set search_path to 'public' as $function$
declare ok boolean;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  update najm_wa set verified = true, code = null, tries = 0
    where phone = p_phone and code = p_code and code_exp > now() and tries < 5 returning true into ok;
  if ok is null then
    -- a wrong code counts against every waiting code for this number; after 5 the code is void
    update najm_wa set tries = tries + 1, code = case when tries + 1 >= 5 then null else code end
      where phone = p_phone and not verified and code is not null;
  end if;
  return coalesce(ok, false);
end $function$;

create or replace function public.najm_wa_start(p_phone text, p_project uuid)
 returns text language plpgsql security definer set search_path to 'public' as $function$
declare c text; ph text;
begin
  if not najm_aal_ok() then raise exception 'MFA_REQUIRED'; end if;
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  ph := regexp_replace(coalesce(p_phone,''), '\D', '', 'g');
  if ph ~ '^01\d{9}$' then ph := '2' || ph; end if;
  if length(ph) < 10 then raise exception 'bad phone'; end if;
  if exists (select 1 from najm_wa where phone = ph and user_id <> auth.uid() and verified) then raise exception 'phone used'; end if;
  c := lpad((floor(random()*1000000))::int::text, 6, '0');
  insert into najm_wa(user_id, phone, verified, code, code_exp, active_project, tries)
    values (auth.uid(), ph, false, c, now() + interval '30 minutes', p_project, 0)
  on conflict (user_id) do update set phone = excluded.phone, verified = false, code = excluded.code, code_exp = excluded.code_exp,
    active_project = coalesce(excluded.active_project, najm_wa.active_project), tries = 0;
  return c;
end $function$;

-- Start an edit from WhatsApp. Returns {ok:false, err} or the material the edit needs.
create or replace function public.najm_wa_edit_begin(p_secret text, p_phone text, p_project uuid, p_text text, p_min int)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare w najm_wa; pr najm_projects; pf najm_profiles; paid boolean; d najm_drafts; mid bigint; live int;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into w from najm_wa where phone = p_phone and verified;
  if w.user_id is null then return jsonb_build_object('ok', false, 'err', 'NOT_LINKED'); end if;
  select * into pr from najm_projects where id = p_project and owner = w.user_id and archived_at is null for update;
  if pr.id is null then return jsonb_build_object('ok', false, 'err', 'NOT_FOUND'); end if;
  if coalesce(pr.html, '') = '' then return jsonb_build_object('ok', false, 'err', 'NO_SITE'); end if;
  select * into pf from najm_profiles where id = w.user_id;
  if coalesce(pf.suspended, false) then return jsonb_build_object('ok', false, 'err', 'SUSPENDED'); end if;
  paid := pf.is_admin or (pf.plan is not null and pf.plan <> 'free' and (pf.plan_expires_at is null or pf.plan_expires_at > now()));
  if not paid then return jsonb_build_object('ok', false, 'err', 'PLAN_REQUIRED'); end if;
  if pf.credits < greatest(coalesce(p_min, 30), 1) then return jsonb_build_object('ok', false, 'err', 'NO_CREDITS', 'credits', pf.credits); end if;
  if pr.building_since is not null and pr.building_since > now() - interval '10 minutes' then return jsonb_build_object('ok', false, 'err', 'BUSY'); end if;
  select count(*) into live from najm_projects where owner = w.user_id and id <> pr.id and building_since > now() - interval '10 minutes';
  if live >= 2 then return jsonb_build_object('ok', false, 'err', 'BUSY'); end if;
  select * into d from najm_drafts where project_id = pr.id;
  update najm_projects set building_since = now() where id = pr.id;
  insert into najm_messages(project_id, owner, role, content) values (pr.id, w.user_id, 'user', '[واتساب] ' || left(coalesce(p_text, ''), 4000)) returning id into mid;
  return jsonb_build_object('ok', true, 'msg_id', mid, 'user_id', w.user_id, 'project_id', pr.id, 'name', pr.name, 'slug', pr.slug,
    'kind', pr.kind, 'memory', pr.memory, 'brain', pr.brain, 'published', pr.published, 'updated_at', pr.updated_at,
    'html', case when d.project_id is not null and coalesce(d.html, '') <> '' then d.html else pr.html end,
    'draft', d.project_id is not null and coalesce(d.html, '') <> '', 'draft_prompt', d.prompt,
    'plan', pf.plan, 'is_admin', pf.is_admin, 'credits', pf.credits, 'phone', pf.phone);
end $function$;

-- Save the result exactly as the chat does, charge the real usage (capped at the balance) and record the reply.
create or replace function public.najm_wa_edit_finish(p_secret text, p_phone text, p_project uuid, p_html text, p_to_draft boolean,
  p_label text, p_reply text, p_charge int, p_reason text, p_brain jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare w najm_wa; pr najm_projects; d najm_drafts; n int; charge int; before_ int; left_ int; lbl text;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into w from najm_wa where phone = p_phone and verified;
  select * into pr from najm_projects where id = p_project and owner = w.user_id for update;
  if w.user_id is null or pr.id is null then raise exception 'forbidden'; end if;
  if coalesce(p_html, '') = '' then raise exception 'empty html'; end if;
  lbl := left(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g'), 140);
  if p_to_draft then
    select * into d from najm_drafts where project_id = pr.id;
    if d.project_id is not null then
      update najm_drafts set html = p_html, prompt = right(concat_ws(' · ', nullif(d.prompt, ''), nullif(lbl, '')), 400), created_by = w.user_id, updated_at = now() where project_id = pr.id;
    else
      insert into najm_drafts(project_id, html, prompt, created_by, base_at, created_at, updated_at) values (pr.id, p_html, lbl, w.user_id, coalesce(pr.updated_at, now()), now(), now());
    end if;
    update najm_projects set building_since = null, brain = coalesce(p_brain, brain) where id = pr.id;
  else
    select count(*) into n from najm_versions where project_id = pr.id;
    if n = 0 then insert into najm_versions(project_id, owner, html, label, kind) values (pr.id, w.user_id, pr.html, 'النسخة السابقة', 'base'); end if;
    update najm_projects set html = p_html, updated_at = now(), building_since = null, brain = coalesce(p_brain, brain) where id = pr.id;
    insert into najm_versions(project_id, owner, html, label, kind) values (pr.id, w.user_id, p_html, coalesce(nullif(lbl, ''), 'تعديل من واتساب'), 'edit');
    delete from najm_versions where id in (select id from najm_versions where project_id = pr.id order by created_at desc offset 60);
  end if;
  insert into najm_messages(project_id, owner, role, content) values (pr.id, w.user_id, 'assistant', '[واتساب] ' || left(coalesce(p_reply, 'تم.'), 8000));
  select credits into before_ from najm_profiles where id = w.user_id for update;
  charge := least(greatest(coalesce(p_charge, 0), 0), greatest(before_, 0), 20000);
  left_ := before_;
  if charge > 0 then
    update najm_profiles set credits = credits - charge where id = w.user_id returning credits into left_;
    insert into najm_credit_log(user_id, delta, reason) values (w.user_id, -charge, left('whatsapp edit ' || pr.id || ' ' || coalesce(p_reason, ''), 200));
    if before_ >= 400 and left_ < 400 then
      perform najm_notify(w.user_id, 'balance', 'رصيدك من النجوم منخفض', 'بقي في رصيدك ' || left_ || ' نجمة. اشحن رصيدك لتكمل العمل دون توقف.', '/billing?mode=pack');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'charge', charge, 'credits', left_);
end $function$;

-- A failed edit: unlock the project and drop the recorded request, nothing is charged.
create or replace function public.najm_wa_edit_fail(p_secret text, p_phone text, p_project uuid, p_msg bigint)
 returns void language plpgsql security definer set search_path to 'public' as $function$
declare w najm_wa;
begin
  if not najm_secret_ok(p_secret) then raise exception 'unauthorized'; end if;
  select * into w from najm_wa where phone = p_phone and verified;
  if w.user_id is null then return; end if;
  update najm_projects set building_since = null where id = p_project and owner = w.user_id;
  delete from najm_messages where id = p_msg and project_id = p_project and owner = w.user_id and role = 'user';
end $function$;

revoke execute on function public.najm_wa_edit_begin(text,text,uuid,text,int), public.najm_wa_edit_finish(text,text,uuid,text,boolean,text,text,int,text,jsonb),
  public.najm_wa_edit_fail(text,text,uuid,bigint), public.najm_wa_verify(text,text,text) from public;
grant execute on function public.najm_wa_edit_begin(text,text,uuid,text,int), public.najm_wa_edit_finish(text,text,uuid,text,boolean,text,text,int,text,jsonb),
  public.najm_wa_edit_fail(text,text,uuid,bigint), public.najm_wa_verify(text,text,text) to anon, authenticated;
