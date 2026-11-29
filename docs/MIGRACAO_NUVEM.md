# Transferência do banco local para o Supabase

O banco local continua sendo a origem dos dados até a mudança dos dois dispositivos
para o app na nuvem. Não sincronize o arquivo SQLite pelo Drive ou iCloud.

## Criar uma cópia consistente

Na raiz do projeto, escolha uma pasta nova dentro de `.compasso-private/`:

```bash
python3 scripts/compasso-cloud-export.py --out .compasso-private/transferencia-01
```

O exportador abre `~/Compasso/dados/compasso.db` somente para leitura, obtém um
snapshot transacional e preserva as coleções, IDs, conteúdo JSON e datas. Inclui
habitlog, que contém as execuções históricas dos hábitos. Não restaura itens
excluídos a partir de backups antigos.

A saída contém um backup compatível com o Compasso, documentos com checksums,
um manifesto com contagens e dois scripts SQL. Os arquivos são privados e
ignorados pelo Git. Nunca coloque essa pasta dentro de `public/`, envie-a ao
GitHub ou publique-a na Cloudflare.

As credenciais e tokens da tabela SQLite `settings` não são exportados. As
integrações com Google e Strava precisam ser configuradas separadamente.

## Importar e conferir

1. No projeto Supabase destinado ao Compasso, execute `01-import-private.sql`
   no SQL Editor como administrador.
2. Confira o resultado: todas as coleções devem apresentar `content_verified=true`.
   O script aborta a transação se uma contagem ou checksum divergir.
3. Execute `02-verify.sql` novamente para verificar os dados persistidos.

A identidade do snapshot depende de seu conteúdo; repetir o mesmo script não
duplica os registros. A transferência fica em `compasso_private`, sem permissões
para visitantes ou usuários autenticados e sem exposição pela Data API.

## Vincular ao login do Compasso e ativar

A conta administrativa criada com GitHub para entrar no painel do Supabase não
é automaticamente uma conta de usuário do app em `auth.users`.

Após configurar o login do app, é necessário vincular o snapshot ao ID de usuário
correto e transferir os documentos para `public.docs`. A tabela usada pelo
adaptador tem chave `(user_id, collection, id)`; o acesso precisa de RLS por dono,
com políticas de SELECT, INSERT, UPDATE e DELETE. Visitantes não recebem acesso.

Antes de ativar o app nos dois dispositivos:

- atualizar o snapshot caso o banco do Mac tenha recebido novas alterações;
- comparar o conteúdo transferido com a origem e verificar as regras de acesso;
- testar alterações, exclusões e reconexão entre sessões;
- configurar as integrações e uma rotina de backup na nuvem.

Uma cópia verificada na área privada conclui a transferência inicial, mas não
ativa por si só a sincronização ou o acesso pelo celular.

A vinculação ao primeiro login e os próximos passos estão em
[LOGIN_NUVEM.md](LOGIN_NUVEM.md).
