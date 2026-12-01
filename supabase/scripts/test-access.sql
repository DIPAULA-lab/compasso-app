-- Teste manual de permissões. Não é migração: `supabase db reset` e `db push` não o aplicam.
-- A transação é revertida. Exige um membro já existente em public.app_members.
-- Ver supabase/README.md.
-- Teste de permissões com fixtures temporárias; a transação é revertida.
begin;
select set_config('compasso.test_owner', (
  select user_id::text from public.app_members order by created_at limit 1
), true);
select set_config('request.jwt.claim.sub', current_setting('compasso.test_owner'), true);
select set_config('request.jwt.claims', json_build_object(
  'sub', current_setting('compasso.test_owner'), 'role', 'authenticated'
)::text, true);
set local role authenticated;

do $owner_access$
declare test_id text := 'access-probe-' || gen_random_uuid()::text; denied boolean := false;
begin
  if (select count(*) from public.docs) = 0 then
    raise exception 'A conta autorizada não consegue ler os históricos';
  end if;
  insert into public.docs(user_id,collection,id,data)
    values(auth.uid(),'_checks',test_id,'{"probe":true}');
  update public.docs set data = '{"probe":"updated"}'
    where user_id = auth.uid() and collection = '_checks' and id = test_id;
  if not exists(select 1 from public.docs where id = test_id and data->>'probe' = 'updated') then
    raise exception 'A conta autorizada não consegue atualizar seus próprios registros';
  end if;
  begin
    update public.docs set user_id = gen_random_uuid() where id = test_id;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'É possível transferir um registro para outro dono'; end if;
  delete from public.docs where user_id = auth.uid() and collection = '_checks' and id = test_id;
  if exists(select 1 from public.docs where id = test_id) then
    raise exception 'A conta autorizada não consegue excluir seus próprios registros';
  end if;
end $owner_access$;

-- Um JWT de outra identidade não deve enxergar nem criar dados.
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
select set_config('request.jwt.claims', json_build_object(
  'sub', current_setting('request.jwt.claim.sub'), 'role', 'authenticated'
)::text, true);
do $unauthorized_access$
declare denied boolean := false;
begin
  if exists(select 1 from public.docs) or exists(select 1 from public.app_members) then
    raise exception 'Uma conta não autorizada consegue ler dados';
  end if;
  begin
    insert into public.docs(user_id,collection,id,data)
      values(auth.uid(),'_checks','unauthorized','{}');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'Uma conta não autorizada consegue inserir dados'; end if;
  denied := false;
  begin
    insert into public.app_members(user_id) values(auth.uid());
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'Uma conta consegue autorizar a si própria'; end if;
end $unauthorized_access$;

set local role anon;
do $anonymous_access$
declare denied boolean := false;
begin
  begin perform 1 from public.docs;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'Um visitante anônimo consegue acessar documentos'; end if;
end $anonymous_access$;
rollback;
select 'owner CRUD, ownership protection, unauthorized account and anonymous access: passed' as result;
