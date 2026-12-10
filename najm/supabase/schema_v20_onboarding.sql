-- v20: welcome questions after sign-up (one row per account). Used to personalise the first screen and as a survey.
create table if not exists najm_onboarding (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text check (role is null or length(role) <= 24),
  goal text check (goal is null or length(goal) <= 24),
  field text check (field is null or length(field) <= 24),
  source text check (source is null or length(source) <= 24),
  skipped boolean not null default false,
  created_at timestamptz not null default now()
);
alter table najm_onboarding enable row level security;
create policy najm_onb_sel on najm_onboarding for select using (user_id = auth.uid() or najm_is_admin());
create policy najm_onb_ins on najm_onboarding for insert with check (user_id = auth.uid());
create policy najm_onb_upd on najm_onboarding for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Admin survey totals: counts only, no personal data.
create or replace function najm_admin_onboarding() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not najm_is_admin() then '{}'::jsonb else jsonb_build_object(
    'total', (select count(*) from najm_onboarding),
    'skipped', (select count(*) from najm_onboarding where skipped),
    'role', (select coalesce(jsonb_object_agg(k, n), '{}') from (select role k, count(*) n from najm_onboarding where role is not null group by 1) a),
    'goal', (select coalesce(jsonb_object_agg(k, n), '{}') from (select goal k, count(*) n from najm_onboarding where goal is not null group by 1) a),
    'field', (select coalesce(jsonb_object_agg(k, n), '{}') from (select field k, count(*) n from najm_onboarding where field is not null group by 1) a),
    'source', (select coalesce(jsonb_object_agg(k, n), '{}') from (select source k, count(*) n from najm_onboarding where source is not null group by 1) a)
  ) end;
$$;
revoke all on function najm_admin_onboarding() from public, anon;
grant execute on function najm_admin_onboarding() to authenticated;
