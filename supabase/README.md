# Supabase local do Compasso

A CLI reproduz o schema a partir de `migrations/`. O banco de produção **já tem** esse schema, aplicado antes pelo SQL Editor. Este diretório não está ligado a esse projeto.

`config.toml` usa o `project_id` local `compasso-local`. Esse nome só distingue containers nesta máquina. Não é o ref do projeto hospedado, e este arquivo não deve recebê-lo.

## Subir o banco local

É preciso Docker e a [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) 3.1 ou mais recente (este `config.toml` foi gerado com a 3.4). Na raiz do repositório:

```bash
supabase start
supabase db reset
```

Os dois comandos atuam no stack local. `db reset` apaga o banco local, aplica as migrações em ordem e, em seguida, `seed.sql`.

Ordem das migrações:

1. `import_schema` — schema `compasso_private`, sem acesso pela Data API.
2. `app_schema` — `app_members`, `docs`, RLS e a publicação `supabase_realtime`.
3. `cloud_services` — tabelas de serviço, RLS, grants e as extensões `pg_cron` e `pg_net`.
4. `installation_login` — `compasso_install_tickets`.

`compasso_private` fica fora de `api.schemas` em `config.toml` (`public` e `graphql_public` apenas).

Para parar: `supabase stop`. Os dados locais permanecem até o próximo `db reset`.

## O que não é migração

Estes arquivos ficam em `scripts/` e não entram em `db reset` nem em `db push`:

| Arquivo | Por quê |
| --- | --- |
| `scripts/link-account.sql` | Operação administrativa de dados. Liga um snapshot já importado à conta do dono. Exige `set_config` na sessão. |
| `scripts/test-access.sql` | Teste manual de permissões, revertido no final. Precisa de uma linha em `app_members`. |
| `scripts/production-bootstrap.sql` | Passo único de um projeto novo. A produção já o recebeu. |

## Seed somente local

`seed.sql` grava três linhas em `public.compasso_runtime`:

- `cron_token` e `webhook_verify`: textos fixos e evidentemente falsos (`local-only-…-not-a-secret`).
- `app_origins`: apenas `http://localhost:3000` e `http://127.0.0.1:3000`.

Não há token, origem nem usuário copiados da produção. Não rode este seed no projeto remoto (`db push` com seed, `db reset --remote` ou `--sql-paths` apontando para lá).

## Bootstrap de produção (já feito; não repetir)

As migrações não fazem o seguinte, porque repetir isso no banco que já está no ar gira segredo, duplica o agendamento ou apaga a origem pública:

- `insert` de `cron_token` e `webhook_verify` com `gen_random_bytes`;
- `insert` de `app_origins`;
- `cron.schedule('compasso-cloud-minute', …)` chamando a Edge Function.

O procedimento único, para um projeto que ainda não tem essas linhas, está comentado em `scripts/production-bootstrap.sql`. Ele exige a URL da função e as origens HTTPS na sessão, recusa localhost e aborta se a chave ou o job já existirem. Não coloque o ref do projeto dentro do arquivo.

## Edge Functions

Há duas funções, `functions/compasso-cloud` e `functions/compasso-installation`. No runtime elas leem só `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. O Supabase injeta as duas; não as cadastre como secrets do projeto.

`config.toml` deixa `verify_jwt = false` nas duas. O gateway precisa aceitar o retorno OAuth, o webhook, o cron e o consumo do ticket de instalação, que chegam sem JWT de usuário. As rotas de conta chamam `auth.getUser` e consultam `app_members` dentro da função.

Publicar, manualmente, no projeto já ligado pela CLI:

```bash
supabase functions deploy compasso-cloud
supabase functions deploy compasso-installation
```

Na CLI 3 o deploy é remoto, pede confirmação e usa o projeto ligado (`--remote` escolhe outro). Este repositório não dispara esse comando. Não use `--prune`.

Para servir localmente, com o stack no ar: `supabase functions serve`. As mesmas variáveis são injetadas no stack local.

## Chaves em `public.compasso_runtime`

Só os nomes. Os valores não ficam no Git.

| Chave | Quem grava |
| --- | --- |
| `cron_token` | Bootstrap único. O job envia este valor em `X-Compasso-Job`. |
| `webhook_verify` | Bootstrap único. O Strava o devolve na verificação do webhook. |
| `app_origins` | Bootstrap único em produção; no banco local, o seed. |
| `strava_app` | Configuração manual da integração (id e segredo do aplicativo Strava). |
| `vapid` | A função `compasso-cloud` gera na primeira vez, se a chave não existir. |
| `webhook_id` | A função grava ao registrar o webhook do Strava. |

`cron_token`, `webhook_verify`, `strava_app` e `vapid` são segredos. `anon` e `authenticated` não têm grant nessas tabelas, e não há policy de cliente.

## Aviso: produção já tem o schema

Não rode `supabase link` contra o projeto de produção, nem `supabase db push`, nem `supabase db reset --remote`, nem `supabase functions deploy`, como parte de subir o banco local. `db reset` sem `--remote` é só local. `db reset --remote` apaga o banco remoto.

Antes de qualquer `db push` no projeto que já está no ar, o histórico remoto precisa ser reconciliado. As versões locais ainda não existem em `supabase_migrations.schema_migrations` de produção. Sem isso, um push tenta aplicar de novo um schema que já está lá.

A reconciliação é um passo posterior, de responsabilidade do Matheus. O comando, depois de ligar o projeto de propósito e conferir `supabase migration list --remote`, é marcar as versões como já aplicadas **sem executá-las**:

```bash
supabase migration list --remote
supabase migration repair --status applied \
  20261201135228 20261201135230 20261201135231 20261201135233 \
  --remote
```

A CLI 3 pede confirmação; num terminal sem prompt é preciso `--yes`. Conferir antes que o schema remoto corresponde a estas migrações. Marcar como `reverted` ou dar push antes do repair não faz parte deste passo.

## Extensões no stack local

A imagem Postgres da CLI já carrega `pg_cron` (em `pg_catalog`) e aceita `pg_net` (em `extensions`). A migração `cloud_services` cria as duas com `create extension if not exists`. Não foi preciso mudar `config.toml` para isso.

O job `compasso-cloud-minute` não é criado no `db reset`. `cron.job` fica sem essa rotina, de propósito.
