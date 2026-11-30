# Sessão do Compasso na Tela de Início

## Correção de 18/10/2026

O Safari e o aplicativo instalado usam armazenamentos separados. A sessão do
Supabase fica no localStorage, que não é copiado ao adicionar um aplicativo à
Tela de Início. O WebKit copia cookies na instalação (iOS 17.2 ou posterior),
sem manter compartilhamento posterior entre os dois ambientes.

Para a instalação receber o acesso, `compasso-installation` emite um ticket
aleatório de 256 bits a partir de uma sessão autenticada e de um membro
autorizado. Um cookie temporário `__Host-compasso-install` contém esse ticket,
com Secure, SameSite=Strict, Path=/, sem Domain, e validade máxima de 10 minutos.

O aplicativo instalado consome o ticket uma única vez. O serviço confere
novamente o membro e o e-mail confirmado, e solicita um hash de verificação ao
Supabase sem enviar e-mail. O cliente verifica o hash pelo Supabase e recebe
uma sessão independente, persistida pelo SDK com renovação automática.

Os refresh tokens do Safari e do aplicativo instalado não são copiados entre
ambientes. O ticket é armazenado somente como SHA-256 em tabela com RLS ativo,
sem acesso para anon ou authenticated. As rotas de emissão e revogação exigem
JWT validado por getUser; o consumo exige o ticket aleatório válido e a origem
autorizada. Os logs não registram tickets, hashes de verificação ou sessões.

O serviço foi separado de `compasso-cloud`; a função existente continua na
versão 3. A criação da sessão segue a verificação normal do Supabase e mantém
as regras de acesso de app_members e public.docs.

## Como renovar um ícone criado antes da correção

1. Remover o ícone antigo da Tela de Início. Os dados permanecem no Supabase.
2. Abrir https://compasso-dipaula.pages.dev no Safari e atualizar a página.
3. Com a conta aberta, ir a Ajustes → Preparar acesso na Tela de Início.
4. Aguardar a mensagem de acesso preparado e, em até 10 minutos, usar
   Compartilhar → Adicionar à Tela de Início.
5. Abrir pelo novo ícone. Depois disso, a sessão própria fica salva no app.

O mecanismo depende da cópia inicial de cookies do WebKit. Em iOS anterior ao
17.2, ou se a autorização expirar antes da instalação, usar uma vez a opção
de colar o link do e-mail dentro do aplicativo instalado. Nas aberturas seguintes,
o SDK reutiliza a sessão salva. Não há garantia de permanência após sair da conta,
revogar a sessão ou apagar os dados do aplicativo.

Uma falha temporária de rede ao retomar a sessão agora mostra a opção de tentar
novamente, em vez de apresentar imediatamente um novo formulário de e-mail.

## Validação

- Sintaxe do adaptador e da página conferida.
- RLS e ausência de privilégios de leitura para clientes confirmados no banco.
- Publicação da função específica de instalação confirmada.
- A instalação e a reabertura no iPhone precisam ser confirmadas no aparelho.

Para desativar somente a passagem inicial de instalação, limpar
`installationEndpoint` em `public/config.js` e republicar os arquivos públicos.
As sessões já abertas continuam usando o armazenamento padrão do SDK.

O Advisor informa RLS sem políticas para a tabela de tickets, intencionalmente
negando acesso direto aos clientes ([referência](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)).

Referências: [WebKit 17.2](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/),
[sessões do Supabase](https://supabase.com/docs/guides/auth/sessions),
[generateLink](https://supabase.com/docs/reference/javascript/auth-admin-generatelink).
