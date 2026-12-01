-- SOMENTE BANCO LOCAL. `supabase db reset` aplica este arquivo depois das migrações.
-- Não usar em produção e não passar --include-seed / --sql-paths contra o projeto remoto:
-- os tokens abaixo são fixos e falsos, e as origens são só localhost.
-- Produção já tem cron_token, webhook_verify e app_origins reais. Não os substitua.

-- DO NOTHING: uma chave que já existe não é substituída.
-- Não usar com `db push --include-seed` no projeto remoto.
insert into public.compasso_runtime (key, value) values
  ('cron_token', '"local-only-cron-token-not-a-secret"'::jsonb),
  ('webhook_verify', '"local-only-webhook-verify-not-a-secret"'::jsonb),
  ('app_origins', '["http://localhost:3000","http://127.0.0.1:3000"]'::jsonb)
on conflict (key) do nothing;
