# Supabase local do Compasso

A CLI reproduz o schema a partir de `migrations/`. O banco de produção já tem esse schema. Este diretório não está ligado a esse projeto.

`config.toml` é só local. O `project_id` `compasso-local` distingue containers nesta máquina. Não é o ref do projeto hospedado. Não rode `supabase config push` com este arquivo: `site_url`, os redirects e `verify_jwt` quebrariam o login de produção. `enable_signup = true` também é só deste stack. O app publica `authAllowSignup: false` em `public/config.js`, e o cadastro em produção está fechado. Um config push reabriria o cadastro.

## Subir o banco local

É preciso Docker e a [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) 3.1 ou mais recente (este `config.toml` foi gerado com a 3.4). Na raiz do repositório:

```bash
supabase start
supabase db reset
supabase migration list
```

Sem `--remote`, os três atuam no stack local. `db reset` apaga o banco local, aplica as migrações em ordem e depois `seed.sql`. `migration list` deve mostrar as quatro versões abaixo dos dois lados locais.

Ordem:

1. `20261018213231_compasso_authenticated_documents` — `app_members`, `docs`, RLS e a publicação `supabase_realtime`. Mesma versão já gravada em produção.
2. `20261018220551_compasso_strava_and_push` — tabelas de serviço, RLS, grants e as extensões `pg_cron` e `pg_net`. Mesma versão já gravada em produção. Sem `insert` e sem `cron.schedule`.
3. `20261018225507_compasso_installation_session` — `compasso_install_tickets`. Mesma versão já gravada em produção.
4. `20261201135228_import_schema` — schema `compasso_private`, sem acesso pela Data API. É a única versão que a produção ainda não tem no histórico. As tabelas já existem lá; foram criadas pelo SQL Editor.

`compasso_private` fica fora de `api.schemas` (`public` e `graphql_public` apenas).

Para parar: `supabase stop`. Os dados locais permanecem até o próximo `db reset`.

## O que não é migração

Estes arquivos ficam em `scripts/` e não entram em `db reset` nem em `db push`:

| Arquivo | Por quê |
| --- | --- |
| `scripts/link-account.sql` | Operação administrativa de dados. Liga um snapshot já importado à conta do dono. Exige `set_config` na sessão. |
| `scripts/test-access.sql` | Teste manual de permissões, revertido no final. Precisa de uma linha em `app_members`. |
| `scripts/production-bootstrap.sql` | Passo único de um projeto novo. A produção já o recebeu. O script aborta se as chaves ou o job já existem. |

## Seed somente local

`seed.sql` grava três linhas em `public.compasso_runtime`, com `on conflict do nothing`:

- `cron_token` e `webhook_verify`: textos fixos e evidentemente falsos (`local-only-…-not-a-secret`).
- `app_origins`: apenas `http://localhost:3000` e `http://127.0.0.1:3000`.

Uma chave que já existe não é substituída. Não há token, origem nem usuário copiados da produção.

## Bootstrap de produção (já feito)

As três migrações alinhadas ao histórico não inserem `cron_token`, `webhook_verify` nem `app_origins`, e não chamam `cron.schedule`. Isso fica em `scripts/production-bootstrap.sql`, que não é migração.

Na produção essas três chaves e o job `compasso-cloud-minute` já existem. O script aborta sem escrever. O SQL gravado no histórico remoto usou `timeout_milliseconds = 1000`. Este arquivo usa `5000`. Não recrie o job para alinhar o timeout.

## Edge Functions

Há duas funções, `functions/compasso-cloud` e `functions/compasso-installation`. No runtime elas leem só `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. O Supabase injeta as duas. Não as cadastre como secrets do projeto.

`config.toml` deixa `verify_jwt = false` nas duas, para o stack local. O gateway precisa aceitar o retorno OAuth, o webhook, o cron e o consumo do ticket de instalação, que chegam sem JWT de usuário. As rotas de conta chamam `auth.getUser` e consultam `app_members` dentro da função.

Antes do primeiro `supabase functions deploy` de cada função, confira no painel o `verify_jwt` que a produção já usa. O deploy grava o valor do `config.toml` e também aceita `--no-verify-jwt` na CLI. Qualquer um dos dois pode mudar o ajuste do projeto sem aviso no código da função. Só publique se o valor conferido for o mesmo que a produção já tem. Ligar `verify_jwt` no gateway quebra OAuth, webhook, cron e o consumo do ticket.

Publicar, manualmente, no projeto já ligado pela CLI, e só depois dessa conferência:

```bash
supabase functions deploy compasso-cloud
supabase functions deploy compasso-installation
```

Na CLI 3 o deploy é remoto, pede confirmação e usa o projeto ligado. `--remote=<ref>` escolhe outro. Este repositório não dispara esse comando. Não use `--prune`.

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

## O que não fazer contra produção

Estes comandos não fazem parte de subir o banco local:

- `supabase migration repair --status reverted` — apaga linhas de `supabase_migrations.schema_migrations`. Não desfaz tabela nem cron, e some com o registro do SQL que criou os segredos e o job. A CLI sugere isso quando o remoto tem versões sem arquivo local. Não siga essa sugestão.
- `supabase db push --include-seed` — aplicaria `seed.sql` no alvo. No remoto, isso tentaria gravar tokens falsos e origens localhost.
- `supabase config push` — publicaria `site_url`, redirects, `verify_jwt` e `enable_signup = true`. Isso quebraria o login e reabriria o cadastro, que em produção está fechado (`authAllowSignup: false` no app).
- `supabase db reset --remote` — apaga o banco remoto.
- `supabase functions deploy` e `supabase db push --remote` — gravam no projeto ligado. Não rode os dois como parte do setup local.

`db reset` e `migration list` sem `--remote` são só locais.

Se um `db push` remoto algum dia for mesmo necessário, primeiro `supabase db push --dry-run --skip-vault --remote`. `--dry-run` só imprime. `--skip-vault` não sincroniza segredos de vault antes das migrações. Sem `--yes` a CLI 3 pede confirmação e, sem TTY, recusa a escrita.

## Histórico: o que a produção já tem

O histórico remoto tem exatamente as três primeiras versões desta pasta, com os mesmos nomes. Nenhuma delas deve ser marcada de novo, nem como `applied` nem como `reverted`. O arquivo local não é uma cópia byte a byte do SQL gravado lá: faltam o `insert` de `compasso_runtime` e o `cron.schedule`, de propósito.

`compasso_private` já existe em produção e não está nesse histórico. A quarta migração, `20261201135228`, é a única pendência de histórico.

## Procedimento de leitura, e o único repair

Responsabilidade do Matheus, quando for reconciliar. Não faz parte deste repositório rodar isso.

A CLI 3.4 usa `--remote`. `--linked` não existe nessa versão.

1. Instalar a CLI 3.1 ou mais recente. `supabase login` guarda o token fora do repositório.
2. `supabase link --project-ref <ref>`. O link não pede a senha do banco. Ele grava `supabase/.temp/project-ref`, `linked-project.json` e `pooler-url`. `.temp` está no `.gitignore`. Não commitar essa pasta. A senha do banco não vai para arquivo nenhum: nos comandos seguintes ela entra por `--password` ou por variável da sessão.
3. `supabase migration list --remote`. Só lê `supabase_migrations.schema_migrations`. A conexão é privilegiada. O comando não altera schema. As três versões de outubro devem aparecer dos dois lados. `20261201135228` deve aparecer só no local.
4. `supabase db diff --from remote --to migrations`, sem `-f`. Precisa de Docker. Imprime o diff e não aplica no remoto. `-f` gravaria uma migração local. Não use.

O único comando que escreve em produção, e só na tabela de histórico:

```bash
supabase migration repair --status applied 20261201135228 --remote
```

Ele faz `INSERT` de `version`, `name` e `statements` dessa migração. Não executa o SQL. A CLI pede confirmação. Sem TTY, exige `--yes`. Confira antes, no `migration list`, que as tabelas de `compasso_private` já existem e que a versão ainda não está no remoto.

Não marque as três versões de outubro. Não use `--status reverted`. Não dê `db push` para "completar" o histórico: com as três versões alinhadas, o push pendente seria executar `20261201135228` na produção. O repair acima evita essa execução.

## Extensões no stack local

A imagem Postgres da CLI já carrega `pg_cron` (em `pg_catalog`) e aceita `pg_net` (em `extensions`). A migração `compasso_strava_and_push` cria as duas com `create extension if not exists`. Não foi preciso mudar `config.toml` para isso.

O job `compasso-cloud-minute` não é criado no `db reset`. `cron.job` fica sem essa rotina, de propósito.
