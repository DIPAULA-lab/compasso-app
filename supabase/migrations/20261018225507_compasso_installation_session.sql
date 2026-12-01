-- Versão e nome iguais ao histórico de produção (20261018225507).
-- Só schema. Sem dados e sem URL de produção.
-- Credencial curta para abrir uma sessão independente no app instalado.
-- O navegador já autenticado emite a autorização; o app a usa uma única vez.
create table if not exists public.compasso_install_tickets (
  hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  origin text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists compasso_install_tickets_owner on public.compasso_install_tickets(user_id, created_at);
alter table public.compasso_install_tickets enable row level security;
revoke all on public.compasso_install_tickets from public, anon, authenticated;
grant all on public.compasso_install_tickets to service_role;
