# Login do Compasso na nuvem

O login utiliza Supabase Auth com link temporário por e-mail. O usuário confirma
o link no dispositivo em que deseja entrar. A biblioteca mantém e renova a sessão
nesse navegador; sair usa `scope: 'local'`, preservando os outros dispositivos.

O plano gratuito usado nesta configuração envia o template padrão de magic link.
O painel atual exige SMTP próprio ou plano pago para personalizar templates com
OTP. A interface suporta `authMethod: 'otp'` para uma configuração futura de SMTP;
o padrão é `magiclink`.

## Configuração atual

- Projeto: `givneltvddpmlnakatgp`.
- `public/config.js` usa apenas a chave publicável e a URL do projeto.
- `authAllowSignup: false` impede que a interface cadastre novos usuários.
- A criação da primeira conta ocorreu em uma cópia local de preparação, pelo
  fluxo normal de confirmação de e-mail. A cópia de preparação também foi
  alterada para `authAllowSignup: false` após a confirmação.
- O banco só libera documentos para IDs autorizados em `public.app_members`.
  Um usuário autenticado não pode autorizar a si próprio.
- `public.docs` usa a chave `(user_id, collection, id)` e RLS por dono, em todas
  as operações. Visitantes não têm permissões na tabela.
- As tabelas de transferência em `compasso_private` continuam inacessíveis
  aos papéis de visitante e de usuário do aplicativo.

## Vincular o histórico

O script `supabase/scripts/link-account.sql` deve ser executado como administrador em
uma transação, com os parâmetros locais `compasso.owner_email`,
`compasso.snapshot_id` e `compasso.snapshot_sha256`. Ele exige um e-mail
confirmado em `auth.users`, verifica a cópia importada e copia os documentos
preservando IDs, JSON e datas. Havendo alterações conflitantes no destino,
interrompe a vinculação em vez de sobrescrevê-las. Não é uma migração: `db reset`
e `db push` não o aplicam.

As permissões do app estão na migração `20261018213231_compasso_authenticated_documents`, em `supabase/migrations/`.
Na produção elas já tinham sido aplicadas pelo SQL Editor, na migração remota
`compasso_authenticated_documents`. O teste `supabase/scripts/test-access.sql`
usa fixtures dentro de uma transação revertida para verificar operações do
proprietário, proteção da propriedade, isolamento de uma identidade não
autorizada e bloqueio de acesso anônimo. Também não entra nas migrações.

O comprovante da vinculação fica junto do snapshot em `.compasso-private/`.
Essa pasta não pode ser enviada ao GitHub nem publicada no site.

## Endereço HTTPS e notificações (18/10/2026)

O endereço atual é https://compasso-dipaula.pages.dev. O Site URL foi atualizado
e os retornos à raiz desse endereço e às prévias locais da porta 3000 estão
permitidos. O Strava foi transferido para a nuvem; o Google Calendar fica
desativado por decisão do usuário. A implantação e o uso dos lembretes estão
descritos em [STRAVA_NOTIFICACOES.md](STRAVA_NOTIFICACOES.md).

## Checklist da transferência inicial

1. Publicar somente os arquivos da pasta `public/`.
2. Configurar o Site URL e os retornos permitidos no Supabase Auth para o
   endereço HTTPS definitivo (concluído em 18/10/2026).
3. Confirmar o login no endereço definitivo em cada dispositivo.
4. Reconciliar alterações locais feitas após o snapshot antes de mudar o
   uso diário para a nuvem. A instalação em localhost:8080 continua usando
   seu SQLite; a prévia em localhost:3000 usa o Supabase.
5. Configurar as integrações separadamente: Strava ativo na nuvem;
   Google Calendar desativado por decisão do usuário.

## Revisão de segurança

Os testes de acesso passaram. O Advisor retorna duas observações informativas
porque as tabelas privadas de importação têm RLS sem políticas, intencionalmente
negando acesso ao app.

Ele também retorna o aviso de [proteção contra senhas vazadas desativada](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
O fluxo implementado usa links de acesso e não cria senhas de usuários. Se for
adicionado login por senha, revisar esse controle e a política de senhas.

Referência: [login por e-mail no Supabase](https://supabase.com/docs/guides/auth/auth-email-passwordless).
