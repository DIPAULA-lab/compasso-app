-- Script manual de dados. Não é migração: `supabase db reset` e `db push` não o aplicam.
-- Operação administrativa única, depois de um snapshot em compasso_private.
-- Ver supabase/README.md. Não coloca segredo nenhum neste arquivo.
-- Execute em uma transação como administrador depois de definir, com set_config:
-- compasso.owner_email, compasso.snapshot_id, compasso.snapshot_sha256.
-- Nenhum documento existente com conteúdo ou data diferente é sobrescrito.
do $compasso_link$
declare
  owner_id uuid;
  batch_id uuid := current_setting('compasso.snapshot_id')::uuid;
  batch compasso_private.imports%rowtype;
  total integer;
begin
  select id into strict owner_id from auth.users
    where lower(email) = lower(current_setting('compasso.owner_email'))
      and email_confirmed_at is not null
      and deleted_at is null and not coalesce(is_anonymous, false);
  select * into strict batch from compasso_private.imports where snapshot_id = batch_id;
  if batch.source_sha256 <> current_setting('compasso.snapshot_sha256') then
    raise exception 'O snapshot não corresponde à cópia local verificada';
  end if;
  select count(*) into total from compasso_private.import_documents where snapshot_id = batch_id;
  if total <> batch.expected_count or exists (
    select 1 from compasso_private.import_documents where snapshot_id = batch_id
      and encode(sha256(convert_to(source_json, 'UTF8')), 'hex') <> source_sha256
  ) then
    raise exception 'A cópia de transferência está incompleta ou divergente';
  end if;
  if exists (
    select 1 from compasso_private.import_documents i
    join public.docs d on d.user_id = owner_id and d.collection = i.collection and d.id = i.id
    where i.snapshot_id = batch_id
      and (d.data is distinct from i.source_json::jsonb or d.updated_at <> i.source_updated_at)
  ) then
    raise exception 'Há alterações no app; reconciliar antes de importar novamente';
  end if;

  insert into public.app_members(user_id) values(owner_id) on conflict do nothing;
  insert into public.docs(user_id, collection, id, data, updated_at)
    select owner_id, collection, id, source_json::jsonb, source_updated_at
    from compasso_private.import_documents where snapshot_id = batch_id
    on conflict (user_id, collection, id) do nothing;

  select count(*) into total
    from compasso_private.import_documents i join public.docs d
      on d.user_id = owner_id and d.collection = i.collection and d.id = i.id
        and d.data = i.source_json::jsonb and d.updated_at = i.source_updated_at
    where i.snapshot_id = batch_id;
  if total <> batch.expected_count then
    raise exception 'O conteúdo vinculado à conta não corresponde à origem';
  end if;
end $compasso_link$;
