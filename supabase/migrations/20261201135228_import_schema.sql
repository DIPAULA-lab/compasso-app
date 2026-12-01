-- Quarta migração, posterior às três versões já gravadas em produção.
-- compasso_private já existe lá e não está no histórico remoto.
-- O único repair admitido é: supabase migration repair --status applied 20261201135228 --remote
-- Nunca use --status reverted.
-- Área de transferência: não expor este schema na Data API.
-- Nenhuma credencial externa é importada. Sem policies: só o administrador lê.
create schema if not exists compasso_private;
revoke all on schema compasso_private from public, anon, authenticated;

create table if not exists compasso_private.imports (
  snapshot_id uuid primary key,
  source_sha256 text not null check (length(source_sha256) = 64),
  exported_at timestamptz not null,
  expected_count integer not null check (expected_count >= 0),
  collection_counts jsonb not null,
  imported_at timestamptz not null default now()
);

create table if not exists compasso_private.import_documents (
  snapshot_id uuid not null references compasso_private.imports(snapshot_id),
  collection text not null,
  id text not null,
  source_json text not null check (jsonb_typeof(source_json::jsonb) = 'object'),
  source_updated_at timestamptz not null,
  source_sha256 text not null check (length(source_sha256) = 64),
  primary key (snapshot_id, collection, id)
);

alter table compasso_private.imports enable row level security;
alter table compasso_private.import_documents enable row level security;
revoke all on all tables in schema compasso_private from public, anon, authenticated;
