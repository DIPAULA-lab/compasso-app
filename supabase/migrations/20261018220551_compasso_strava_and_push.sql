-- Versão e nome iguais ao histórico de produção (20261018220551).
-- Só schema. O insert de compasso_runtime e o cron.schedule não entram aqui.
-- Somente o serviço da nuvem pode ler credenciais e endereços de push.
-- O cliente utiliza a Edge Function, que valida sessão e associação ao app.
-- Sem linhas de compasso_runtime, sem app_origins e sem cron.schedule:
-- isso é bootstrap manual único (supabase/scripts/production-bootstrap.sql).
-- O banco local recebe só dados falsos em supabase/seed.sql.
create table if not exists public.compasso_runtime (
  key text primary key,
  value jsonb not null
);
create table if not exists public.compasso_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  last_sync timestamptz,
  last_error text,
  lease_until timestamptz
);
create table if not exists public.compasso_oauth_states (
  hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  return_url text not null,
  expires_at timestamptz not null
);
create table if not exists public.compasso_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null,
  app_url text not null,
  label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists compasso_push_devices_user on public.compasso_push_devices(user_id);
create table if not exists public.compasso_push_deliveries (
  device_id uuid not null references public.compasso_push_devices(id) on delete cascade,
  event_key text not null,
  state text not null default 'pending' check (state in ('pending','sent','expired')),
  lease_until timestamptz,
  attempts integer not null default 0,
  sent_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (device_id, event_key)
);
create index if not exists compasso_deliveries_created on public.compasso_push_deliveries(created_at);
create table if not exists public.compasso_cloud_jobs (
  name text primary key,
  lease_until timestamptz not null,
  last_success timestamptz,
  last_error text
);

alter table public.compasso_runtime enable row level security;
alter table public.compasso_connections enable row level security;
alter table public.compasso_oauth_states enable row level security;
alter table public.compasso_push_devices enable row level security;
alter table public.compasso_push_deliveries enable row level security;
alter table public.compasso_cloud_jobs enable row level security;
revoke all on public.compasso_runtime, public.compasso_connections,
  public.compasso_oauth_states, public.compasso_push_devices,
  public.compasso_push_deliveries, public.compasso_cloud_jobs from public, anon, authenticated;
grant all on public.compasso_runtime, public.compasso_connections,
  public.compasso_oauth_states, public.compasso_push_devices,
  public.compasso_push_deliveries, public.compasso_cloud_jobs to service_role;
-- Não há políticas para clientes nessas tabelas: a ausência é intencional.

-- Extensões usadas pelo agendamento manual. O job em si não é criado aqui.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
