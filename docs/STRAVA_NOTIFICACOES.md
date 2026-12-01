# Strava e notificações na nuvem

Endereço: https://compasso-dipaula.pages.dev

## Uso

- Entre com a conta já autorizada do Compasso.
- No iPhone, adicione o Compasso à Tela de Início pelo Safari e abra pelo ícone.
- Em **Ajustes → Notificações e lembretes**, ative neste aparelho e envie um aviso de teste. Faça isso em cada aparelho.
- Se o link de login abrir no Safari separado do aplicativo instalado, peça outro link e copie-o do e-mail sem abri-lo. Use **Entrar com o link recebido no e-mail** no Compasso instalado. O link é verificado diretamente pelo Supabase; ele não é enviado ao serviço de notificações.
- Os horários, tipos de aviso e fuso são editáveis e sincronizados pela conta.
- Horário inicial dos hábitos: 9h; cada hábito tem seu próprio campo de horário.
- Tarefas: 1 dia e 60 minutos antes. Sem hora própria, o prazo é considerado às 18h; esse padrão é editável.
- Compromissos: 15 minutos antes do início, com ajuste individual.
- Resumo: 8h. Hábitos ainda pendentes: 20h.
- Tarefas concluídas, hábitos arquivados, hábitos já feitos e metas semanais já atingidas não disparam os respectivos lembretes.
- É necessário internet. Tela bloqueada ou apagada é compatível; aparelho totalmente desligado não recebe naquele momento. O sistema operacional, o modo Foco e o navegador podem atrasar ou silenciar avisos. Não é um serviço de alarmes com garantia de entrega no segundo exato.
- Sair da conta remove os avisos deste aparelho para evitar mostrar dados da conta anterior.

## Estrutura

Frontend em `public/`, publicado no Cloudflare Pages. Somente arquivos públicos são enviados; backups e dados privados estão fora dessa pasta.

Edge Function `compasso-cloud` no Supabase:

- verifica JWT com `auth.getUser` e consulta `app_members` em toda operação da conta;
- armazena tokens e segredo do Strava somente em tabelas sem privilégios para `anon` e `authenticated`, com RLS ativo;
- renova e persiste os tokens do Strava na nuvem;
- importa atividades usando o mesmo ID `strava-{id}` e preserva exercícios, notas e campos adicionais existentes;
- faz leitura incremental do histórico em páginas; sincronização periódica a cada 15 minutos e webhook para novas atividades, alterações e exclusões;
- confirma mudanças consultando a API autenticada. O Strava não assina seus webhooks;
- utiliza estado OAuth aleatório, de uso único e validade de 15 minutos, e destinos de retorno permitidos;
- registra cada dispositivo separadamente e envia Web Push criptografado com VAPID;
- valida os domínios de entrega para evitar requisições a endereços arbitrários;
- remove inscrições recusadas com 404/410;
- impede envio duplicado por chave do evento e aparelho, com reserva temporária para concorrência e nova tentativa em falhas transitórias;
- executa a agenda a cada minuto via `pg_cron` e `pg_net`, sem depender de navegadores ou do Mac ligado;
- considera até 10 minutos de atraso da rotina. Os pushes têm validade limitada para evitar avisos antigos;
- não armazena sessões ou dados pessoais no cache do service worker.

`verify_jwt=false` na função é necessário para o retorno OAuth, verificação do webhook e chamada do cron. As rotas de usuário fazem validação própria do JWT e da associação ao app. As rotas internas exigem um segredo aleatório protegido no banco. O navegador nunca recebe esse segredo ou a chave de serviço.

O Google Calendar está desativado nesta versão, inclusive as consultas periódicas e indicadores de conexão. A agenda utiliza os eventos do próprio Compasso.

## Operação e limites

- Backend: `supabase/functions/compasso-cloud/` e as tabelas da migração `20261018220551_compasso_strava_and_push`. O agendamento `pg_cron`/`pg_net` é o bootstrap manual em `supabase/scripts/production-bootstrap.sql`, já aplicado na produção; as migrações não o recriam.
- Dependências fixadas: Supabase JS 2.118.0 e web-push 3.6.7.
- Serviço gratuito sujeito às cotas e políticas de disponibilidade do Supabase, Cloudflare e APIs dos provedores. Uma pausa do projeto Supabase interrompe sincronização e lembretes.
- A rotina inicial está dimensionada para uso pessoal: até 500 inscrições por execução, 10 aparelhos por conta e 20 conexões Strava por lote. Antes de abertura pública ampla, adicionar paginação/filas, limites de uso e cumprir as aprovações dos provedores.
- Não desativar a integração por erro temporário. `needs_reauth` exige nova autorização do usuário; `rate_limited` aguarda a retomada automática.
- O callback OAuth do Strava é `https://givneltvddpmlnakatgp.supabase.co/functions/v1/compasso-cloud/strava/callback`. O domínio de callback do aplicativo Strava precisa aceitar `givneltvddpmlnakatgp.supabase.co` para conexões novas ou reconexões.
- Em 18/10/2026, o domínio de callback e o Website do aplicativo Strava foram atualizados para a nuvem na conta correta do proprietário.
- O login usa o Site URL público e permite explicitamente o retorno à raiz pública e às prévias locais na porta 3000.
- O app instalado antigo na porta 8080 usa o banco local até o corte da instalação. Para dados compartilhados, usar o endereço HTTPS nos aparelhos.

## Verificações realizadas em 18/10/2026

- Primeira sincronização real do Strava na nuvem concluída, sem erro; histórico ampliado de 73 para 239 treinos, mantendo os documentos existentes.
- Webhook do Strava registrado com sucesso.
- Domínio OAuth atualizado e reconexão completa confirmada com retorno pelo Supabase ao Compasso, sem depender do servidor local para a troca de tokens.
- Renovação real do token executada na nuvem após simular expiração; sincronização concluída novamente sem erro.
- Agendador ativo e execução confirmada no banco.
- Regras de fuso, recorrência mensal/semanal, prazos, compromissos, hábitos concluídos e atraso conferidas.
- Endpoints protegidos recusaram acessos sem autenticação; origens não permitidas foram recusadas.
- RLS e ausência de leitura por `anon`/`authenticated` confirmadas nas seis tabelas de serviço.
- Os 102 IDs originais continuam presentes; os 29 documentos de outras coleções continuam iguais à importação e notas/exercícios dos 73 treinos originais estão preservados.
- Há somente um job de agendamento ativo para a rotina de notificações.
- Inscrição Web Push no Safari do Mac registrada e envio real de teste aceito pelo serviço de push. A recepção visual no aparelho e com bloqueio depende da conferência do usuário.
- Conferência no iPhone depende da autorização e do teste no próprio aparelho.

## Limite do serviço de e-mail

O provedor de e-mail padrão do Supabase permite somente **2 envios por hora por projeto**. Em 18/10/2026, o login no celular recebeu `over_email_send_rate_limit` (HTTP 429), sem envio de nova mensagem. O aplicativo agora distingue esse erro do intervalo normal de 60 segundos entre solicitações. Essa cota é do provedor; não foi reduzida a proteção de autenticação nem foi contornada a verificação do e-mail.

Após a liberação, solicitar um único link e usá-lo no aparelho desejado. Para disponibilização a mais usuários ou maior volume de login, configurar SMTP próprio ou um Send Email Hook: [limites oficiais](https://supabase.com/docs/guides/auth/rate-limits), [SMTP próprio](https://supabase.com/docs/guides/auth/auth-smtp).

O Advisor informa RLS sem políticas nas tabelas privadas/de serviço: é intencional para negar acesso de clientes ([documentação](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)). Mantém o aviso prévio de proteção contra senhas vazadas desativada; este login usa links por e-mail, sem senha ([referência](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)).

Em 18/10/2026 às 19h37 (Brasília), após a renovação da janela de envio, um único pedido de link para a conta do proprietário foi aceito com HTTP 200. A recepção no iPhone e o teste de notificações precisam ser confirmados pelo usuário.
