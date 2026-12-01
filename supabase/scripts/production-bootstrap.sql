-- Bootstrap manual de UM projeto novo. Não é migração.
-- `supabase db reset` e `db push` não executam este arquivo.
--
-- A produção do Compasso já recebeu o equivalente (tokens, origem e o job
-- compasso-cloud-minute). Não rode de novo lá: gerar outro cron_token ou
-- webhook_verify gira o segredo do job e da verificação do Strava; agendar de
-- novo duplica a rotina; regravar app_origins apaga a origem pública.
--
-- Este script aborta se qualquer uma dessas chaves ou o job já existirem.
-- Não contém o ref do projeto nem segredo. Defina na sessão, com valores deste
-- projeto, antes de executar como postgres no SQL Editor:
--
--   select set_config('compasso.functions_base',
--     'https://<ref>.supabase.co/functions/v1/compasso-cloud', false);
--   select set_config('compasso.app_origins',
--     '["https://origem-publica-do-app"]', false);
--
-- Localmente use supabase/seed.sql. Não aponte functions_base para produção
-- a partir de um banco de teste.

do $compasso_bootstrap$
declare
  base text := nullif(current_setting('compasso.functions_base', true), '');
  origins jsonb;
  job text;
begin
  begin
    origins := nullif(current_setting('compasso.app_origins', true), '')::jsonb;
  exception when others then
    raise exception 'compasso.app_origins precisa ser um array JSON de origens HTTPS';
  end;

  if base is null or base !~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/compasso-cloud$' then
    raise exception 'Defina compasso.functions_base com a URL da função deste projeto';
  end if;
  if origins is null or jsonb_typeof(origins) <> 'array' or jsonb_array_length(origins) = 0 then
    raise exception 'Defina compasso.app_origins com a origem HTTPS pública';
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(origins) as origin(value)
    where value !~ '^https://'
      or value ilike '%localhost%'
      or value ilike '%127.0.0.1%'
  ) then
    raise exception 'app_origins de bootstrap não aceita localhost nem URL sem HTTPS';
  end if;
  if exists (
    select 1 from public.compasso_runtime
    where key in ('cron_token', 'webhook_verify', 'app_origins')
  ) then
    raise exception 'compasso_runtime já tem bootstrap; não gire segredo nem regrave a origem';
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron')
     or not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise exception 'pg_cron e pg_net precisam existir antes do agendamento';
  end if;
  if exists (select 1 from cron.job where jobname = 'compasso-cloud-minute') then
    raise exception 'O agendamento compasso-cloud-minute já existe; não duplique';
  end if;

  insert into public.compasso_runtime (key, value) values
    ('cron_token', to_jsonb(encode(extensions.gen_random_bytes(32), 'hex'))),
    ('webhook_verify', to_jsonb(encode(extensions.gen_random_bytes(24), 'hex'))),
    ('app_origins', origins);

  job := format($job$
    select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Compasso-Job', (select value #>> '{}' from public.compasso_runtime where key = 'cron_token')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 5000
    );
  $job$, base || '/jobs');

  perform cron.schedule('compasso-cloud-minute', '* * * * *', job);
end $compasso_bootstrap$;
