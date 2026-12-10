-- v24: several chats inside one project. A message without chat_id belongs to the main chat.
create table if not exists public.najm_chats (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.najm_projects(id) on delete cascade,
  owner uuid not null references auth.users(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists najm_chats_project on public.najm_chats(project_id, created_at);
alter table public.najm_chats enable row level security;
create policy najm_chats_sel on public.najm_chats for select using (owner = auth.uid() or najm_owns(project_id) or najm_member_of(project_id));
create policy najm_chats_ins on public.najm_chats for insert with check (owner = auth.uid() and (najm_owns(project_id) or najm_member_of(project_id)));
create policy najm_chats_upd on public.najm_chats for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy najm_chats_del on public.najm_chats for delete using (owner = auth.uid() or najm_owns(project_id));
alter table public.najm_messages add column if not exists chat_id uuid references public.najm_chats(id) on delete cascade;
create index if not exists najm_messages_chat on public.najm_messages(chat_id, id) where chat_id is not null;
