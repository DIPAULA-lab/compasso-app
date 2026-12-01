-- Versão e nome iguais ao histórico de produção (20261018213231).
-- Só schema. Sem dados, sem segredo e sem URL de produção.
-- Banco do app: todo acesso precisa de sessão e autorização do administrador.
create table if not exists public.app_members (
  user_id uuid primary key references auth.users(id),
  created_at timestamptz not null default now()
);
alter table public.app_members enable row level security;
revoke all on public.app_members from public, anon, authenticated;
grant select on public.app_members to authenticated;
drop policy if exists members_read_self on public.app_members;
create policy members_read_self on public.app_members for select to authenticated
  using (user_id = (select auth.uid()));

create table if not exists public.docs (
  user_id uuid not null references auth.users(id),
  collection text not null check (length(collection) between 1 and 120),
  id text not null check (length(id) between 1 and 240),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);
alter table public.docs enable row level security;
revoke all on public.docs from public, anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;

drop policy if exists docs_read_own on public.docs;
create policy docs_read_own on public.docs for select to authenticated
  using (user_id = (select auth.uid()) and user_id in (select user_id from public.app_members));
drop policy if exists docs_create_own on public.docs;
create policy docs_create_own on public.docs for insert to authenticated
  with check (user_id = (select auth.uid()) and user_id in (select user_id from public.app_members));
drop policy if exists docs_update_own on public.docs;
create policy docs_update_own on public.docs for update to authenticated
  using (user_id = (select auth.uid()) and user_id in (select user_id from public.app_members))
  with check (user_id = (select auth.uid()) and user_id in (select user_id from public.app_members));
drop policy if exists docs_delete_own on public.docs;
create policy docs_delete_own on public.docs for delete to authenticated
  using (user_id = (select auth.uid()) and user_id in (select user_id from public.app_members));

-- As chaves antigas necessárias para DELETE incluem user_id, collection e id.
alter table public.docs replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'docs'
  ) then
    alter publication supabase_realtime add table public.docs;
  end if;
end $$;
