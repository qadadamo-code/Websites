// Synthetic, disconnected PostgreSQL-compatible fixture. No network, credentials, or production DB.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { PGlite } = require(process.env.NAJM_PGLITE_PATH || '@electric-sql/pglite');
import fs from 'node:fs';
export const db = new PGlite();
export const A='00000000-0000-0000-0000-000000000001';
export const B='00000000-0000-0000-0000-000000000002';
export const P='00000000-0000-0000-0000-000000000011';
export const Q='00000000-0000-0000-0000-000000000012';
await db.exec(`
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.user_id',true),'')::uuid $$;
create role anon; create role authenticated;
create table public.najm_projects (id uuid primary key, owner uuid not null, html text, updated_at timestamptz default now(), archived_at timestamptz);
create function public.najm_owns(p_project uuid) returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from najm_projects where id=p_project and owner=auth.uid()) $$;
create function public.najm_member_of(uuid) returns boolean language sql stable as $$ select false $$;
create function public.najm_member_edits(uuid) returns boolean language sql stable as $$ select false $$;
create function public.najm_is_admin() returns boolean language sql stable as $$ select false $$;
create table public.najm_records (id bigserial primary key, project_id uuid not null references public.najm_projects(id) on delete cascade, collection text not null, data jsonb not null default '{}'::jsonb, scope text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.najm_records enable row level security;
create policy najm_records_owner on public.najm_records for all using (najm_owns(project_id)) with check (najm_owns(project_id));
create table public.najm_versions(project_id uuid, owner uuid, html text, label text, kind text);
grant usage on schema auth to anon, authenticated; grant select,insert,update,delete on public.najm_records to authenticated; grant select on public.najm_projects to authenticated; grant usage on sequence public.najm_records_id_seq to authenticated;
insert into public.najm_projects(id,owner) values ('${P}','${A}'), ('${Q}','${B}');
select set_config('app.user_id','${A}',false);`);
let old = fs.readFileSync(new URL('../../supabase/schema_v32_data.sql', import.meta.url), 'utf8').split('-- Nightly: snapshot')[0];
await db.exec(old);
export async function q(sql, params=[]){ return (await db.query(sql,params)).rows; }
export async function e(sql){return await db.exec(sql);}
export async function fixtures(){
 await q(`insert into najm_collections(project_id,name,fields) values($1,'parents','[]'),($1,'children','[{"key":"parent","type":"ref","ref":"parents"}]'),($1,'invoices','[{"key":"qty","type":"number","required":true,"min":1},{"key":"discount","type":"number","min":0,"max":100}]')`,[P]);
 const [{id:parentId}]=await q(`insert into najm_records(project_id,collection,data) values($1,'parents','{"name":"a"}') returning id`,[P]);
 const [{id:childId}]=await q(`insert into najm_records(project_id,collection,data) values($1,'children',jsonb_build_object('parent', $2::text, 'other','old')) returning id`,[P,String(parentId)]); return {parentId,childId};
}
export async function backup(){return (await q(`select najm_backup_now($1) as id`,[P]))[0].id;}
export async function restore(id){return (await q(`select najm_backup_restore($1,'data')`,[id]))[0];}
