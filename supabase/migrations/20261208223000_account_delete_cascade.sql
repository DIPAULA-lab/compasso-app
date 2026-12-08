-- Quinta migração. Não está em produção.
-- Não rode supabase db push enquanto 20261201135228 ainda estiver só no histórico local:
-- o push executaria as duas. O procedimento está em supabase/README.md.
-- Não use --status reverted, --include-seed, config push nem db reset --remote.
--
-- docs.user_id e app_members.user_id passam a acompanhar auth.users.
-- A função compasso-cloud continua apagando as linhas antes, para revogar
-- Strava e Google e para funcionar se esta migração ainda não tiver sido aplicada.
-- A função SQL abaixo é a mesma limpeza numa transação só, chamada com a service role.
-- compasso_private não entra: não tem user_id. É cópia administrativa de importação.

do $$
declare
  target text;
  fk record;
  found boolean;
begin
  foreach target in array array['docs', 'app_members']
  loop
    found := false;
    for fk in
      select con.conname, pg_get_constraintdef(con.oid) as def
      from pg_constraint con
      where con.conrelid = ('public.' || quote_ident(target))::regclass
        and con.contype = 'f'
        and pg_get_constraintdef(con.oid) ilike '%REFERENCES auth.users%'
    loop
      found := true;
      if fk.def not ilike '%ON DELETE CASCADE%' then
        execute format('alter table public.%I drop constraint %I', target, fk.conname);
        execute format(
          'alter table public.%I add constraint %I foreign key (user_id) references auth.users(id) on delete cascade',
          target, target || '_user_id_fkey');
      end if;
    end loop;
    if not found then
      execute format(
        'alter table public.%I add constraint %I foreign key (user_id) references auth.users(id) on delete cascade',
        target, target || '_user_id_fkey');
    end if;
  end loop;
end $$;

create or replace function public.delete_own_account_data(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if target is null then
    raise exception 'missing user' using errcode = '22023';
  end if;
  delete from public.compasso_push_deliveries
    where device_id in (select id from public.compasso_push_devices where user_id = target);
  delete from public.compasso_push_devices where user_id = target;
  delete from public.docs where user_id = target;
  delete from public.compasso_connections where user_id = target;
  delete from public.compasso_oauth_states where user_id = target;
  delete from public.compasso_install_tickets where user_id = target;
  delete from public.app_members where user_id = target;
end;
$$;

revoke all on function public.delete_own_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_own_account_data(uuid) to service_role;
