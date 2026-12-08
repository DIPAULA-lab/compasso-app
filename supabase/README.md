# Supabase local do Compasso

A CLI reproduz o schema a partir de `migrations/`. A produção tem as três primeiras versões no histórico. A quarta (`compasso_private`) já existe lá e ainda não está no histórico. A quinta, a exclusão de conta, não está na produção. Este diretório não está ligado a esse projeto.

`config.toml` é só local. O `project_id` `compasso-local` distingue containers nesta máquina. Não é o ref do projeto hospedado. Não rode `supabase config push` com este arquivo: `site_url`, os redirects e `verify_jwt` quebrariam o login de produção. `enable_signup = true` também é só deste stack. O app publica `authAllowSignup: false` em `public/config.js`, e o cadastro em produção está fechado. Um config push reabriria o cadastro.

## Subir o banco local

É preciso Docker e a [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) 3.1 ou mais recente (este `config.toml` foi gerado com a 3.4). Na raiz do repositório:

```bash
supabase start
supabase db reset
supabase migration list
```

Sem `--remote`, os três atuam no stack local. `db reset` apaga o banco local, aplica as migrações em ordem e depois `seed.sql`. `migration list` deve mostrar as cinco versões abaixo dos dois lados locais.

Ordem:

1. `20261018213231_compasso_authenticated_documents` — `app_members`, `docs`, RLS e a publicação `supabase_realtime`. Mesma versão já gravada em produção.
2. `20261018220551_compasso_strava_and_push` — tabelas de serviço, RLS, grants e as extensões `pg_cron` e `pg_net`. Mesma versão já gravada em produção. Sem `insert` e sem `cron.schedule`.
3. `20261018225507_compasso_installation_session` — `compasso_install_tickets`. Mesma versão já gravada em produção.
4. `20261201135228_import_schema` — schema `compasso_private`, sem acesso pela Data API. A produção ainda não tem esta versão no histórico. As tabelas já existem lá; foram criadas pelo SQL Editor. Não execute este SQL de novo: o acerto é o repair da seção abaixo.
5. `20261208223000_account_delete_cascade` — `on delete cascade` em `docs` e `app_members`, e a função `delete_own_account_data` só para `service_role`. Não está em produção. Não aplique sem autorização. O procedimento está na seção "Exclusão de conta".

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

`compasso_private` já existe em produção e não está nesse histórico. A quarta migração, `20261201135228`, continua pendente de histórico e não deve ser executada de novo. A quinta, `20261208223000`, também está só no local, e essa sim precisa ser executada quando for autorizada. Não dê `db push` enquanto as duas estiverem pendentes: o push rodaria as duas.

## Procedimento de leitura, e o único repair

Responsabilidade do Matheus, quando for reconciliar. Não faz parte deste repositório rodar isso.

A CLI 3.4 usa `--remote`. `--linked` não existe nessa versão.

1. Instalar a CLI 3.1 ou mais recente. `supabase login` guarda o token fora do repositório.
2. `supabase link --project-ref <ref>`. O link não pede a senha do banco. Ele grava `supabase/.temp/project-ref`, `linked-project.json` e `pooler-url`. `.temp` está no `.gitignore`. Não commitar essa pasta. A senha do banco não vai para arquivo nenhum: nos comandos seguintes ela entra por `--password` ou por variável da sessão.
3. `supabase migration list --remote`. Só lê `supabase_migrations.schema_migrations`. A conexão é privilegiada. O comando não altera schema. As três versões de outubro devem aparecer dos dois lados. `20261201135228` e `20261208223000` devem aparecer só no local, até cada uma ser tratada como está escrito aqui.
4. `supabase db diff --from remote --to migrations`, sem `-f`. Precisa de Docker. Imprime o diff e não aplica no remoto. `-f` gravaria uma migração local. Não use.

O único comando que escreve em produção, e só na tabela de histórico:

```bash
supabase migration repair --status applied 20261201135228 --remote
```

Ele faz `INSERT` de `version`, `name` e `statements` dessa migração. Não executa o SQL. A CLI pede confirmação. Sem TTY, exige `--yes`. Confira antes, no `migration list`, que as tabelas de `compasso_private` já existem e que a versão ainda não está no remoto.

Não marque as três versões de outubro. Não use `--status reverted`. Não dê `db push` para "completar" o histórico: com as três versões alinhadas, o push pendente executaria `20261201135228` e também `20261208223000`. O repair acima evita a execução da quarta. A quinta tem o procedimento próprio, abaixo.

## Exclusão de conta

A rota `POST /account/delete` fica em `functions/compasso-cloud`. Ela valida o JWT com `auth.getUser`, usa só o id dessa sessão e apaga as linhas antes de apagar o usuário no Auth. A função SQL `delete_own_account_data` faz a mesma limpeza numa transação, e o cascade cobre uma linha que reapareça no meio. Enquanto a migração não estiver aplicada, a função da nuvem apaga as tabelas uma a uma.

Não rode os comandos abaixo sem autorização. Não use `db push --include-seed`, `config push`, `db reset --remote` nem `migration repair --status reverted`.

Primeiro, deixe `20261201135228` no histórico remoto pelo repair da seção anterior, se ainda não estiver. Confira com leitura:

```bash
supabase migration list --remote
```

Quando essa versão aparecer dos dois lados e a única pendente for `20261208223000`:

```bash
supabase db push --dry-run --skip-vault --remote
```

O dry-run tem de listar apenas `20261208223000_account_delete_cascade`. Aí, para aplicar:

```bash
supabase db push --skip-vault --remote
```

A CLI pede confirmação. Sem TTY, recusa a escrita se faltar `--yes`. Não acrescente `--yes` sem ler o dry-run.

A função já publicada precisa ser publicada de novo para ganhar a rota. Antes, confira no painel que `verify_jwt` de `compasso-cloud` continua `false`, o mesmo valor de `config.toml`. O deploy grava esse valor. Se o painel estiver diferente, não publique.

```bash
supabase functions deploy compasso-cloud
```

Não use `--prune`. Não publique `compasso-installation` por causa desta mudança. A rota nova funciona antes da migração, pelos deletes explícitos. A migração é a rede de segurança e a transação única.

## Extensões no stack local

A imagem Postgres da CLI já carrega `pg_cron` (em `pg_catalog`) e aceita `pg_net` (em `extensions`). A migração `compasso_strava_and_push` cria as duas com `create extension if not exists`. Não foi preciso mudar `config.toml` para isso.

O job `compasso-cloud-minute` não é criado no `db reset`. `cron.job` fica sem essa rotina, de propósito.
