# Orbit: integração com Apple Health e Health Connect (spec técnica)

Status: **aprovada pelo Matheus** e usada na implementação (PR da integração, 08/12/2026). O texto abaixo é a spec da versão 2, com as decisões dele de 08/12 às 17h33.

Decisões finais que fecham as perguntas 1 e 2 da seção 8, e que o código segue: ler só tipo, data, hora e duração (sem distância, calorias, frequência cardíaca ou rota); no Android, pedir também `READ_HEALTH_DATA_HISTORY`. Somente leitura. A deduplicação é a da seção 5: o Strava vence, por sobreposição de horário e tipo, no fuso do aparelho.

A pergunta 3 (estratégia de loja) continua em aberto. O repositório não tem projeto Capacitor; a configuração nativa está documentada em `docs/native/orbit-saude-capacitor.md` e não foi aplicada. As telas de consentimento e de Ajustes são provisórias. A exclusão de conta não entra neste PR. Não há migration nova.
Data: 08/12/2026 (horário de Brasília). Autor: Engenheiro. Base: `main` do repositório `DIPAULA-lab/compasso-app` em `b932325` (leitura).
O app se chama Orbit (antes Compasso). Esta spec assume Capacitor (a estratégia de loja ainda está em aberto). Não mexe na Home, no `index.html` nem na paleta; qualquer UI mínima está marcada como ponto para o Designer.

## 0. Resumo

- Plugin **decidido**: `@capgo/capacitor-health` v9, com remoção das permissões de escrita no manifest. O `capacitor-health` (mley, MIT) fica só como contingência.
- Dados **decididos**: leitura só de treinos, e os treinos ficam no Supabase (opção B), na coleção `workouts` da tabela `public.docs`. O registro é reduzido: tipo, data local, hora, duração, origem. Distância e calorias continuam opcionais. Toda migration nova entra no versionamento da pasta `supabase/` do repositório e tem RLS.
- Conta de loja **decidida**: pessoa física, com o app enquadrado como **aplicativo de produtividade**.
- O treino marca o hábito e conta para meta e área sem mudar nenhuma regra do app, porque `autoW()` já calcula tudo a partir de `S.workouts`.
- Strava continua opcional; o hábito manual continua como plano B; na web/PWA não há HealthKit/Health Connect.
- As três decisões pendentes da versão 1 foram respondidas (seção "O que mudou com as decisões"). Restam perguntas menores na seção 8.

## O que mudou com as decisões (08/12, 17h33)

| # | Decisão do Matheus | O que muda na spec |
|---|---|---|
| 1 | "Temos um projeto no cursor de supabase versioning, pode guardar todos os dados no supabase mesmo." | **Decidido: opção B, dados no Supabase.** Nova seção 7.1 (desenho do dado, RLS, retenção, exclusão). Textos de permissão agora dizem que os dados vão para a conta do usuário na nuvem. Política de privacidade ganha texto pronto (seção 7.2). Rótulos das lojas passam a declarar "Fitness" (Apple) e "Fitness info" (Play) como coletados. A cláusula do Play sobre sync entre plataformas é reanalisada (seção 7.3). |
| 2 | "Pode usar o plugin recomendado (Capgo)." | **Decidido: `@capgo/capacitor-health` v9.** Saiu da lista de decisões abertas. O mley fica só como contingência (seção 2). |
| 3 | "A conta vai ser de pessoa física. Vamos enquadrar o app como aplicativo de produtividade." | **Decidido: pessoa física, categoria Produtividade.** Nova seção 7.4 com o risco na Apple (guidelines 5.1.1(ix), 5.1.3, 2.5.1 e o contrato de licença) e mitigações. |

**Destaques dos três pontos pedidos:**
- **Textos de permissão:** a `NSHealthShareUsageDescription` e a justificativa do Health Connect agora dizem que os treinos lidos são sincronizados com a conta do usuário no Supabase, e que não são usados para publicidade (seção 3, textos marcados **[ATUALIZADO]**).
- **Política de privacidade:** seção 7.2, pronta para o Lançamento usar, com onde ficam os dados, para que servem, base legal da LGPD, compartilhamento, retenção e exclusão, e os impactos no App Privacy (Apple) e no Data Safety (Google).
- **Risco na Apple (pessoa física + HealthKit + Produtividade):** seção 7.4. Resumo: a 5.1.1(ix) usa "should" (deveria), e um app de hábitos que só lê treinos não é "healthcare". Mas a regra tem uma segunda parte, "or that require sensitive user information", e o contrato de licença da Apple diz que o HealthKit deve ser usado para fins de saúde e fitness. Enquadrar como produtividade reduz o risco da primeira parte, não elimina a segunda. O risco é moderado e gerenciável com as mitigações da seção 7.4.

## 1. Como o Strava funciona hoje (o que a nova integração deve espelhar)

Tudo abaixo foi lido no código da `main`. Onde não ficou claro, está dito.

| Tema | Como é hoje | Onde |
|---|---|---|
| Tipos de treino | `WT` = `strength`, `run`, `swim`, `ride`, `walk`, `other`. `sportType(st)` converte o esporte do Strava (`/Run$/`→run, `WeightTraining`→strength, `Swim`, `/Ride$/`→ride, `Walk`/`Hike`→walk, resto→other) | `public/index.html` ~L1295–1297 |
| Documento do treino | `mapStrava(a)`: `type, title, date, startTime, durMin, km, timeSec, calories, effort, avgHr, maxHr, elev, sport, source:'strava', stravaId, exercises:[], notes:''` | `public/index.html` ~L1322; equivalente na nuvem `workout()` em `supabase/functions/compasso-cloud/index.ts` ~L96 |
| ID e deduplicação | ID do documento = `strava-{id}`. No cliente, `syncStrava()` pula o ID já existente. Na nuvem, `saveActivity()` faz upsert e preserva `exercises` e `notes` | `index.html` ~L1477; `index.ts` ~L106 |
| Onde ficam | Tabela `public.docs` (`user_id, collection, id, data jsonb`), coleção `workouts`, com RLS por usuário e `app_members` | `supabase/migrations/20261018213231_*` |
| Fuso e data | `date` e `startTime` vêm de `start_local` (hora local do atleta); sem conversão de fuso | `mapStrava`, `workout()` |
| Hábito marcado | Não é gravado em `habitlog`. `autoW(hid,key)` calcula a partir de `S.workouts` por data e tipo (`habit.autoW` = `any` ou um tipo). `doneOn()` inclui `autoW` | `index.html` ~L1151–1162 |
| Meta e área | `goalParts()` → `habitGoalDone()` → `doneOn()`. Área vem de `habit.cat` e `goal.cat`. A meta semanal de treinos (`settings.workoutTarget`) conta `S.workouts` direto | `index.html` ~L1671–1700, `wThisWeek` ~L1377 |
| Lembretes na nuvem | `reminders.mjs` L62 lê `workouts` + `autoW` para não lembrar hábito já feito | `supabase/functions/compasso-cloud/reminders.mjs` |
| Exclusão na fonte | Webhook do Strava: se a API devolve 404, apaga `strava-{id}`. Exclusão manual no Orbit (`w-del`/`delUndo`): pelo código, a sincronização seguinte parece recriar o treino (upsert sem lista de exclusões). **Inferência, não testado** | `index.ts` ~L129–133 |
| Offline | Backend Supabase mantém `docs` só em memória (`Supa.pull`); `sw.js` não faz cache; escrita offline falha. Fila offline é o ticket T18 do roadmap, não implementado | `public/compasso-shim.js`, `public/sw.js` |
| Não encontrado | Campo de área no treino; política de privacidade; tela de consentimento de saúde | — |

Consequência de projeto: **basta a nova fonte produzir documentos `workouts` válidos**. Hábito, meta, área, meta semanal, gráficos e lembretes continuam sem alteração.

## 2. Plugins candidatos

Dados de npm e GitHub em 08/12/2026.

| Plugin | Versão (data) | Capacitor | Licença | Workouts iOS+Android | Observações |
|---|---|---|---|---|---|
| `@capgo/capacitor-health` | 9.0.0 (01/12/26) | ^9 (major segue o do Capacitor) | MPL-2.0 | Sim, `queryWorkouts()` com paginação por `anchor`; retorna tipo, duração, distância, energia, início, fim, `sourceId`, `platformId` | 119 versões, ativo. iOS 16+, Android minSdk 26. Manifest traz ~45 permissões, inclusive todas as `WRITE_*`. Já inclui a atividade de rationale. Tem código de escrita |
| `capacitor-health` (mley) | 8.4.0 (23/09/26) | >=8 | MIT | Sim, `queryWorkouts()` com opções de FC e rota | Manifest só com `READ_*`. Mantido por uma pessoa |
| `@capawesome-team/capacitor-health` | — | >=8 | Premium (US$19/mês, 1 SDK incluso) | Sim, `readWorkouts()` | Permissões declaradas pelo app. Pago; fonte fechada |
| `@perfood/capacitor-healthkit` | 1.3.2 (02/2025) | ^4 | MIT | Só iOS | Antigo. Descartar |
| `capacitor-health-connect` (ubie-oss) | 0.7.0 (08/2024) | ^5 | Apache-2.0 | Só Android | Parado. Descartar |

Limitações dos plugins (lidas no código do pacote):
- Nenhum expõe `HKAnchoredObjectQuery`, observer/background delivery (iOS) nem `getChanges` (Health Connect). Só leitura por janela de tempo. Detectar exclusão exige reler a janela e comparar.
- Datas vêm em UTC (`Z`) no iOS e no Android, sem o fuso de origem.
- Capgo no Android agrega distância e calorias de todas as fontes no intervalo do treino (pode superestimar).
- O Capgo iOS, com `write: []`, não pede escrita. Mas o binário contém código de escrita, e o App Store Connect pode exigir `NSHealthUpdateUsageDescription` (erro ITMS-90683, confirmado só em relato público). Validar no primeiro upload ao TestFlight.

**Decidido pelo Matheus (08/12, 17h33): `@capgo/capacitor-health` v9.** Motivos: acompanha o Capacitor 9, é gratuito e ativo, e já traz a atividade de rationale. Condições que continuam valendo: remover as permissões `WRITE_*` e as que não usamos com `tools:node="remove"`; validar ITMS-90683; considerar fork sem as funções de escrita se o ITMS-90683 aparecer.
**Contingência (não é decisão aberta):** se o Capgo não passar na revisão da Play por causa do manifest largo, ou no App Store Connect pelo ITMS-90683, avaliar `capacitor-health` (mley, manifest só leitura).

## 3. Permissões e textos de uso

### iOS
- Capability HealthKit (entitlement `com.apple.developer.healthkit`). Não marcar Clinical Health Records.
- `NSHealthShareUsageDescription` (obrigatória). **Não** usar `NSHealthUpdateUsageDescription` (o app só lê), salvo se o ITMS-90683 exigir (ver seção 2).
- Remover `healthkit` de `UIRequiredDeviceCapabilities`, pois a integração é opcional.
- `requestAuthorization({ read: ['workouts'], write: [] })`.
- Entitlement de background delivery: **não** na fase 1.
- O iOS não informa se a leitura foi negada; o app trata "sem dados" como estado normal.

Texto sugerido **[ATUALIZADO com a decisão 1: nuvem]** (pt-BR):
> O Orbit lê os seus treinos no app Saúde (tipo, data, horário e duração) para marcar automaticamente os hábitos de treino e contar para as suas metas. Esses treinos são sincronizados com a sua conta do Orbit na nuvem (Supabase), para que você os veja em todos os seus aparelhos. O Orbit não grava nada no app Saúde, não vende seus dados e não os usa para publicidade.

English:
> Orbit reads your workouts from the Health app (type, date, time and duration) to automatically check off your workout habits and count toward your goals. These workouts are synced to your Orbit account in the cloud (Supabase) so you can see them on all your devices. Orbit does not write to Health, does not sell your data and never uses it for advertising.

### Android
- Permissões no manifest do app: `android.permission.health.READ_EXERCISE` (obrigatória), `READ_DISTANCE` e `READ_ACTIVE_CALORIES_BURNED` (só se decidirmos ler distância e calorias; sem elas os totais ficam nulos). Opcional: `READ_HEALTH_DATA_HISTORY` (histórico além de 30 dias).
- Declarar a atividade com `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` e o `activity-alias` `VIEW_PERMISSION_USAGE` (o Capgo já traz; apontar para a política de privacidade em URL pública).
- `<queries>` para `com.google.android.apps.healthdata` (Android 13 ou inferior precisa do app Health Connect instalado; Android 14+ já vem no sistema).
- Play Console: declaração de Health Connect (tipos de dados) e declaração Health apps ("Activity and Fitness"). Só declarar o que o app lê.
- Leitura só com o app em primeiro plano (sem a permissão de leitura em background).

Texto sugerido **[ATUALIZADO com a decisão 1: nuvem]** (pt-BR, rationale e justificativa na declaração do Play Console):
> O Orbit lê os treinos que você registrou no Health Connect (tipo, data, horário e duração) para marcar automaticamente seus hábitos de treino e contar para suas metas. Esses treinos são sincronizados com a sua conta do Orbit na nuvem (Supabase), para que você os veja em todos os seus aparelhos. Você escolhe o que compartilhar e pode desconectar e apagar os dados importados a qualquer momento no Orbit. Os dados não são vendidos nem usados para publicidade.

English:
> Orbit reads the workouts you logged in Health Connect (type, date, time and duration) to automatically check off your workout habits and count toward your goals. These workouts are synced to your Orbit account in the cloud (Supabase) so you can see them on all your devices. You choose what to share, and you can disconnect and delete the imported data at any time in Orbit. Your data is never sold or used for advertising.

## 4. Quais dados ler (minimização)

| Campo | Ler? | Justificativa |
|---|---|---|
| Tipo do treino | Sim | Necessário para `autoW` (hábito por tipo) |
| Início e fim | Sim | Data local, hora e deduplicação por sobreposição |
| Duração | Sim | `durMin`/`timeSec`, estatísticas de horas |
| Distância | Opcional (decisão do Matheus) | Só útil para corrida/pedal/natação; exige `READ_DISTANCE` |
| Calorias ativas | Opcional | Só exibição; exige `READ_ACTIVE_CALORIES_BURNED` |
| Frequência cardíaca, rota, passos, sono | **Não** | Sem função no escopo |
| Nome/ID da fonte (`sourceId`) | Só no aparelho, para deduplicação | Não vai para o Supabase |
| `platformId` (UUID do HealthKit / ID do Health Connect) | Só no aparelho, como livro-razão | Evitar reimportar e detectar exclusão |
| Data/hora de início e fim em UTC, fuso de origem | Não vai para o Supabase | O registro na nuvem guarda só `date` e `startTime` locais, como o Strava |

Padrão para a fase 1: tipo, data, hora e duração. Distância e calorias continuam atrás de decisão do Matheus. **[ATUALIZADO]** Com os dados no Supabase, a regra de minimização continua: só entra na nuvem o que o app usa para marcar hábito, meta e área.

## 5. Mapeamento para hábitos e metas

- Tipos do Health viram os mesmos tipos de `WT`: running→`run`, cycling/bikingStationary→`ride`, swimming/swimmingPool/swimmingOpenWater→`swim`, walking/hiking→`walk`, traditionalStrengthTraining/functionalStrengthTraining/strengthTraining/weightlifting→`strength`, resto→`other`, com `sport` guardando o nome do esporte para `sportPT()`.
- Documento: mesmo formato do Strava, com `source:'health'`, ID `health-{plataforma}-{hash(platformId)}` (hash para não gravar o ID nativo na nuvem), `exercises:[]`, `notes:''`.
- Hábito, meta, área e meta semanal funcionam sem mudança (seção 1). Nenhuma UI nova é obrigatória para isso.
- **Deduplicação com o Strava** (um treino pode chegar pelos dois caminhos; o Strava escreve no Apple Health e no Health Connect, e o Strava lê treinos do app Workout):
  1. Dois treinos são o mesmo se o tipo for compatível e os intervalos se sobrepuserem em pelo menos 70% do menor, ou o início diferir em até 5 minutos.
  2. O Strava vence (mais rico, editável). O registro de saúde equivalente não é criado; se já existir, é apagado.
  3. Uma reconciliação no cliente roda após cada importação (Strava ou Health), porque a função da nuvem do Strava não conhece os registros de saúde.
  4. O aparelho guarda um livro-razão de `platformId` já vistos/suprimidos, para não recriar.
  5. Fontes cujo `sourceId` seja do Strava (provável `com.strava` no Android) podem ser ignoradas quando o Strava está conectado. **Validar em aparelho**; o identificador no iOS não foi confirmado.
- **Fuso e data local:** o plugin entrega UTC. Regra: usar o fuso informado pela fonte quando existir (iOS: metadado de fuso do treino, Android: `startZoneOffset`; nenhum dos dois é exposto pelo plugin hoje, a validar); senão, o fuso do aparelho no momento da importação. Isso pode errar o dia de quem viajou; aceitar e documentar.
- **Exclusão na fonte:** a cada sincronização relê-se a janela (30 a 90 dias). Registro que sumiu da fonte é apagado do Orbit, exceto se o usuário o editou. Fora da janela, nada é apagado. Exclusão manual no Orbit entra no livro-razão para não voltar.

## 6. Offline, sincronização e web/PWA

- **Quando sincroniza:** na abertura do app e ao voltar para primeiro plano, mais um botão "Sincronizar" (como `strava-sync`). Sem background na fase 1: o Health Connect só lê em primeiro plano e o HealthKit em background exige entitlement, observer nativo e o aparelho desbloqueado (o armazenamento de saúde é criptografado quando bloqueado).
- **Offline:** a leitura do Health é local e funciona sem rede. A gravação no Supabase falha sem rede (comportamento atual do app). Fila local de pendências só depois do T18.
- **Web/PWA:** não há HealthKit nem Health Connect. `Health.isAvailable()` indica indisponível; o app esconde a opção e mantém Strava (nuvem) ou hábito manual. Treinos de saúde já gravados no Supabase aparecem normalmente em qualquer aparelho.
- **Android sem Health Connect:** Android 13 ou inferior exige instalar o app; mostrar mensagem e link da loja.
- **Primeiro uso:** importar os últimos 30 dias (limite do Health Connect sem a permissão de histórico).

## 7. Privacidade e revisão das lojas

### 7.0 Regras que valem
- **Apple:** 5.1.3(i) divulgar os dados lidos e não usar para publicidade, marketing ou mineração; 5.1.3(ii) não guardar dado pessoal de saúde no iCloud; 5.1.2(vi) HealthKit não vale para marketing; 5.1.1(i) política de privacidade no app e na ficha, com retenção e exclusão; 5.1.1(v) exclusão de conta dentro do app; 5.1.1(ix) ver seção 7.4. O contrato de licença do Apple Developer Program (seção de HealthKit) exige que o uso seja para fins de saúde e fitness e que isso fique claro no texto de marketing e na interface.
- **Google Play:** política de Health Connect (casos de uso aprovados, Minimum Scope, Limited Use, aviso e controle transparentes; proíbe vender e publicidade); declaração Health apps ("Activity and Fitness"); Data safety com "Fitness info"; política de privacidade em URL pública e dentro do app.
- **LGPD:** dado de saúde é dado pessoal sensível (art. 5º, II). Para dado sensível, a base usual é o consentimento específico e destacado para finalidades específicas (art. 11, I). A base e a redação precisam ser confirmadas pelo Lançamento, com revisão jurídica se houver.

### 7.1 Desenho do dado no Supabase **[NOVO, decisão 1]**

**Decidido:** os treinos lidos do Apple Health e do Health Connect ficam no Supabase, na conta do usuário.

**Onde:** reutilizar a tabela `public.docs` e a coleção `workouts`, que o Strava já usa. Motivos:
- `autoW()`, `doneOn()`, `goalParts()`, a meta semanal e os lembretes (`reminders.mjs` L62) já leem `workouts`. Uma tabela nova exigiria mudar o cliente, o shim e os lembretes.
- As políticas RLS de `docs` já existem: `user_id = (select auth.uid())` e o usuário em `app_members`, para select, insert, update e delete (`supabase/migrations/20261018213231_compasso_authenticated_documents.sql`).
- O documento tem o mesmo formato do Strava, só que com `source:'health'` e menos campos.

**Documento (campo `data` jsonb), fase 1:**
| Campo | Exemplo | Observação |
|---|---|---|
| `type` | `"run"` | Um dos seis tipos de `WT` |
| `title` | `"Corrida"` | Nome do tipo, ou esporte traduzido |
| `date` | `"2026-12-08"` | Data **local** |
| `startTime` | `"06:40"` | Hora **local** de início |
| `durMin` / `timeSec` | `32` / `1920` | Duração |
| `sport` | `"running"` | Tipo original da fonte, para `sportPT()` |
| `source` | `"health"` | Distingue de `strava` e `manual` |
| `healthPlatform` | `"ios"` ou `"android"` | Só para diagnóstico de deduplicação; pode ser omitido |
| `exercises` / `notes` | `[]` / `""` | Iguais ao Strava |
| `km`, `calories` | — | Só se o Matheus decidir ler distância e calorias |
| Não gravar | `platformId`, `sourceId`, FC, rota, hora de fim em UTC | Ficam no aparelho ou não são lidos |

**ID do documento:** `health-{plataforma}-{hash}`, com hash do `platformId` nativo. Assim o ID nativo não vai para a nuvem e o mesmo treino não duplica se o mesmo aparelho sincronizar de novo.

**Migration de saúde:** **não há migration nova para os treinos.** Reutilizar `docs` é só gravar documentos com `source:'health'`; nenhuma tabela, coluna ou política nova para essa integração. A exclusão de conta usa a migração separada `20261208223000`. Também não há migration para o livro-razão de exclusões: ele fica no aparelho e, se precisar ir para a nuvem, cabe num documento da própria `docs` (coleção `meta`, por exemplo `meta/health_ledger`, só com hashes). Se algum dia surgir uma tabela nova, ela entra pelo fluxo de migrations versionadas da pasta `supabase/` do repositório, com RLS por `auth.uid()`, e só com PR e OK do Matheus.

**RLS:** as políticas atuais de `docs` bastam para o dia a dia. Não é preciso política nova de leitura. A exclusão de conta (Apple 5.1.1(v)) está no app, em tela provisória, e na função `compasso-cloud`. Ela apaga `docs` (incluindo `workouts`) antes de apagar o usuário no Auth. A migração `20261208223000_account_delete_cascade` acrescenta `on delete cascade` em `docs.user_id` e `app_members.user_id`, que hoje referenciam `auth.users(id)` sem cascade. Essa migração e o deploy da função ainda não foram aplicados em produção: o procedimento está em `supabase/README.md`.

**Livro-razão de exclusões (dedup):** fica no aparelho, com os `platformId` vistos ou suprimidos. Limite: se o usuário usar dois aparelhos, o livro-razão não sincroniza e um treino apagado no Orbit pode voltar pelo outro aparelho. Se isso incomodar, a saída é um documento em `docs` (`meta/health_ledger`) só com hashes dos IDs suprimidos, também sem migration. Decisão menor para o Matheus.

**Retenção:**
- Os treinos importados ficam enquanto a conta existir, ou até o usuário apagar.
- Ao desconectar o Apple Health ou o Health Connect em Ajustes, o Orbit pergunta se deve apagar os treinos importados (`source:'health'`) e apaga se o usuário confirmar. Revogar a permissão no sistema não apaga nada no Supabase por si só, porque o app não é avisado.
- Exclusão de conta: apaga os documentos do usuário, incluindo `workouts`, as conexões, os avisos, a sessão e o usuário no Auth. O que não sai está na seção 7.2.1.
- Backups do Supabase, conferidos em 8 de dezembro de 2026: a organização do projeto está no plano Free. A documentação atual do Supabase diz que esse plano não tem backup automático diário nem PITR. Pro guarda 7 dias, Team 14 e Enterprise até 30. Se o plano mudar, o prazo passa a ser o do plano novo.

**Publicidade:** nenhum dado de saúde é usado para publicidade, marketing ou mineração, nem compartilhado com terceiros para isso (Apple 5.1.3(i) e 5.1.2(vi); Play Limited Use).

### 7.2 Política de privacidade: texto pronto para o Lançamento **[NOVO]**

> **Dados do Apple Saúde e do Health Connect**
>
> Se você ativar a integração com o Apple Saúde (iPhone) ou com o Health Connect (Android), o Orbit lê os seus treinos: tipo de treino, data, horário de início e duração. A integração é opcional e só começa depois que você autoriza no sistema e no Orbit.
>
> **Onde ficam.** Os treinos lidos são enviados e guardados na sua conta do Orbit, em servidores do Supabase, junto com os seus outros dados (hábitos, metas, tarefas e agenda). Assim eles aparecem em todos os seus aparelhos. O Orbit não guarda dados de saúde no iCloud.
>
> **Para que servem.** Só para marcar automaticamente os hábitos de treino e contar esses treinos nas suas metas e áreas. Não usamos esses dados para publicidade, marketing, criação de perfis nem mineração de dados, e não os vendemos.
>
> **Base legal (LGPD).** Dados de treino são dados pessoais sensíveis referentes à saúde. O tratamento se baseia no seu consentimento específico e destacado, dado quando você conecta a integração. Você pode revogar esse consentimento a qualquer momento, desconectando a integração nos Ajustes do Orbit ou retirando a permissão no Apple Saúde ou no Health Connect.
>
> **Com quem são compartilhados.** Com o Supabase, que hospeda o banco de dados e processa os dados em nosso nome. Não compartilhamos com anunciantes, corretores de dados ou outros terceiros. Os servidores do banco estão na região us-east-1 (Estados Unidos), conferida nos dados do projeto em 8 de dezembro de 2026. Isso é transferência internacional. [Salvaguarda contratual da transferência, a confirmar pelo Lançamento: cláusulas do contrato com o Supabase.]
>
> **Por quanto tempo.** Enquanto a sua conta existir ou até você apagar os treinos. Ao desconectar a integração, você pode escolher apagar os treinos importados. Ao excluir a sua conta, os dados descritos na seção 7.2.1 são apagados. O projeto está no plano Free do Supabase, que não faz backup automático do banco. Se o plano for alterado, as cópias passam a seguir o prazo desse plano (Pro, 7 dias; Team, 14 dias; Enterprise, até 30 dias).
>
> **Seus direitos.** Você pode acessar, corrigir, exportar e apagar seus dados, e revogar o consentimento. A exclusão da conta está em Ajustes. Contato: [e-mail de privacidade].

### 7.2.1 Exclusão da conta **[NOVO, 8 de dezembro de 2026]**

A tela em Ajustes é provisória, pendente do Designer. A pessoa confirma digitando EXCLUIR ou, na nuvem, o e-mail da conta. A ação não tem desfazer.

**O que a exclusão apaga na nuvem**, só da conta cujo JWT foi validado:

- `public.docs`: hábitos, tarefas, metas, treinos (manuais, Strava e saúde), agenda, planos e ajustes.
- `public.app_members`.
- `public.compasso_connections`: token do Strava. Antes de apagar, o servidor pede ao Strava para revogar (`deauthorize`). Se o Strava não responder, a exclusão continua e o erro fica no log, sem o token.
- `public.compasso_oauth_states`, `public.compasso_push_devices`, `public.compasso_push_deliveries` e `public.compasso_install_tickets`.
- O usuário em Supabase Auth, com a sessão.
- O token do Google Calendar, quando o aparelho ainda o tem: o servidor chama a revogação do Google. O Orbit não guarda esse token no banco.

**O que a exclusão apaga no aparelho:** localStorage, IndexedDB, caches do service worker, o documento em memória (`compasso-shim.js`), a inscrição de push e a sessão. No fim, uma confirmação simples.

**O que a exclusão apaga no servidor local** (`server/compasso.py`, um SQLite por computador, sem contas separadas): as linhas de `docs` e `settings` (tokens e segredo do Strava, calorias em cache, ID do Google), os arquivos de backup automático da pasta de dados e a revogação do Strava e do Google, quando houver token. O arquivo `compasso.db` fica vazio. Um arquivo que não seja backup do Compasso, colocado na mesma pasta, não é apagado.

**O que não é apagado:**

- `compasso_private.imports` e `compasso_private.import_documents`. Não têm `user_id`. São uma área interna de importação, invisível no app. Se um administrador tiver deixado ali uma cópia antiga dos documentos, ela permanece e precisa ser apagada à parte.
- `public.compasso_runtime` e `public.compasso_cloud_jobs`: configuração do serviço, não da pessoa.
- O projeto Supabase em si. No plano Free atual não há backup automático do banco. Um backup manual feito fora do app, ou um arquivo exportado pela pessoa, também fica onde ela o guardou.
- Os dados que o Strava e o Google mantêm nos serviços deles. O Orbit só revoga o acesso.
- O registro do servidor local em `~/Compasso/logs`, que pode ter o primeiro nome do atleta numa linha de conexão.
- Logs de plataforma do Supabase e da Cloudflare. O prazo desses logs não foi medido nesta mudança; não é o prazo de backup do banco.

Enquanto a conta existe, o servidor local continua guardando os últimos 60 backups diários e o primeiro de cada mês. A exclusão remove esses arquivos. Isso é diferente do backup do Supabase, que no plano Free não é feito.

**Impactos nos rótulos das lojas:**
- **Apple, App Privacy:** declarar **Health & Fitness → Fitness**, "linked to you", finalidade "App Functionality", sem "tracking". Como o dado sai do aparelho e fica no Supabase, é "coleta" e precisa ser declarado. Dados de saúde do Strava já colocam a categoria em jogo, então não é uma categoria nova.
- **Google Play, Data safety:** declarar **Fitness info**, coletado, processado pelo provedor de serviço (Supabase, não conta como "compartilhamento"), finalidade "App functionality", criptografado em trânsito, com opção de o usuário pedir exclusão. O fluxo existe no app; marque "users can request that data be deleted" só depois que a função e a migração estiverem em produção.
- **Google Play, declarações:** Health apps ("Activity and Fitness") e a declaração de tipos de dados do Health Connect (Exercise; Distance e Active calories só se forem lidos).
- As respostas devem bater com o comportamento real e com a política acima.

### 7.3 Google Play: sync entre plataformas **[ATUALIZADO]**

A política de Health Connect diz: "Do not use Health Connect with apps that sync data between incompatible devices or platforms." Como os dados agora vão para a nuvem, o treino lido no Android pode aparecer no iPhone ou na web do mesmo usuário.

- Leitura que defendo: a cláusula mira apps que fazem ponte entre ecossistemas de saúde incompatíveis (por exemplo, replicar dados do Health Connect para outro serviço de saúde). O Orbit guarda os dados do próprio usuário na conta dele, para o próprio app, o que é diferente. **Não é interpretação oficial; confirmar com o Lançamento.**
- Mitigações: consentimento específico que diz que os dados vão para a nuvem; só os campos mínimos; só a conta do usuário; sem terceiros; declarar na política e nas declarações do Play; usar o Supabase como hospedagem, não como novo destino de dados.
- O Strava já guarda treinos no Supabase hoje, então o desenho não cria um fluxo novo de nuvem.

### 7.4 Risco na Apple: conta de pessoa física, HealthKit, categoria Produtividade **[NOVO, decisão 3]**

Fontes: App Review Guidelines, atualizadas em 16/10/2026, e o Apple Developer Program License Agreement.

| Regra | O que diz (resumo fiel) | Efeito no Orbit |
|---|---|---|
| **5.1.1(ix)** | Apps que prestam serviços em áreas muito reguladas (cita healthcare) **ou que exigem informações sensíveis do usuário** "should be submitted by a legal entity", não por desenvolvedor individual | A primeira parte não se aplica bem: o Orbit é de hábitos e metas, sem serviço de saúde. A segunda parte é o ponto fraco: o HealthKit dá acesso a dado sensível. "Should" deixa margem ao revisor |
| **5.1.3(i), (ii)** | Não usar dado de saúde para publicidade ou mineração; divulgar os dados lidos; não guardar dado pessoal de saúde no iCloud | Vale para qualquer conta. Mitigado pelos textos, pela política e por não usar iCloud (o Supabase não é iCloud) |
| **5.1.2(vi)** | Dados de HealthKit não podem ser usados para marketing, publicidade ou mineração | Cumprido: só marca hábito e meta |
| **2.5.1** | Apps devem usar APIs para o propósito previsto; "HealthKit should be used for health and fitness purposes and integrate with the Health app" | O Orbit usa o HealthKit para hábitos de treino, um uso de fitness. Precisa ficar evidente na descrição e na interface |
| **Contrato, seção HealthKit** | Não acessar HealthKit a menos que seja para fins de saúde, movimento ou fitness, com uso evidente no marketing e na UI | Mesmo ponto da 2.5.1 |
| **5.1.1(ii), (iii)** | Purpose strings claras; minimização | Textos da seção 3; só treinos |
| **2.5.4** | Apps multitarefa só podem usar serviços em background para os fins previstos (VoIP, áudio, localização etc.) | Pouco relevante: a fase 1 não usa background |
| **4.2** | Funcionalidade mínima | Já mapeado pelo Lançamento para o empacotamento Capacitor |

**A 5.1.1(ix) se aplica?** Minha leitura: **parcialmente**. Enquadrar o app como produtividade e não oferecer serviço de saúde afasta a parte "healthcare". Mas a regra também fala de apps "that require sensitive user information", e ler treinos do HealthKit é acesso a dado sensível. Não há como garantir que a Apple não aplique a regra. Relatos públicos mostram que apps de bem-estar em conta individual já passaram na revisão e que a aplicação varia com o quanto o revisor julga o app "médico". Conclusão: risco **moderado**, aceitável para o Matheus decidir manter, com as mitigações abaixo e um plano caso haja rejeição.

**Mitigações concretas:**
1. **Categoria:** Produtividade como principal. Não usar Saúde e Fitness como principal. Evitar secundária de saúde se não for necessária.
2. **Textos da loja:** descrever o Orbit como organizador de hábitos, metas e tarefas. Mencionar a integração com o app Saúde como recurso opcional para marcar hábitos de treino. Sem alegações médicas, de diagnóstico, de tratamento ou de precisão de medidas (1.4.1).
3. **Minimização:** só treinos (tipo, data, hora, duração); sem FC, rota, sono ou peso; sem escrita no HealthKit.
4. **Transparência:** consentimento antes do pedido do sistema; textos de permissão e política dizendo o que é lido, que vai para a nuvem e que não há publicidade.
5. **Notas para a revisão (App Review Information):** explicar que o app é de produtividade, que lê apenas treinos para marcar hábitos, que o dado fica na conta do usuário no Supabase, que não há publicidade e que a conta é do desenvolvedor individual. Incluir conta de teste.
6. **Não usar iCloud** para dado de saúde; excluir o armazenamento local do backup se ele guardar treinos.
7. **Plano se houver rejeição citando 5.1.1(ix):** responder explicando o enquadramento; se a Apple mantiver, avaliar conta de organização (exige D-U-N-S) ou desligar a integração HealthKit na versão iOS e manter Strava e manual. Registrar a decisão.

## 8. Riscos e decisões em aberto

**Decidido pelo Matheus (08/12, 17h33):** dados no Supabase (opção B); plugin `@capgo/capacitor-health`; conta de loja de pessoa física, app enquadrado como produtividade.

**Ainda em aberto para o Matheus:**
1. Ler distância e calorias, ou só tipo, data, hora e duração?
2. Pedir histórico além de 30 dias no Android (`READ_HEALTH_DATA_HISTORY`)?
3. Estratégia de loja (Capacitor vs nativo); esta spec assume Capacitor.
4. Telas mínimas para o Designer: consentimento antes de conectar (T10), item em Ajustes para conectar, desconectar e sincronizar, pergunta "apagar treinos importados?" ao desconectar, estado "Health Connect não instalado".
5. Livro-razão de exclusões só no aparelho ou também na nuvem (documento `meta/health_ledger`, sem migration)?
6. Aceitar o risco moderado da 5.1.1(ix) com as mitigações, ou preparar conta de organização como reserva?
7. Região do Supabase e prazos de backup: conferidos em 8 de dezembro de 2026. Região `us-east-1`. Plano Free, sem backup automático. A salvaguarda contratual da transferência internacional continua em aberto.

**Riscos:**
- ITMS-90683 por código de escrita no plugin; mitigar com texto honesto ou fork.
- Permissões `WRITE_*` do plugin reprovam a revisão da Play se não forem removidas.
- Sem API de mudanças: exclusão só por releitura da janela.
- Dia errado por fuso (UTC sem origem); duplicatas se a regra de sobreposição falhar; calorias e distância superestimadas no Android.
- **Apple, pessoa física + HealthKit:** 5.1.1(ix) pode ser aplicada pela parte "sensitive user information"; 2.5.1 e o contrato pedem uso de fitness evidente. Ver seção 7.4.
- **Dados na nuvem:** o Supabase passa a guardar dado sensível; exige consentimento específico, exclusão de conta funcionando e RLS conferida. O cascade de `docs` entra na migração `20261208223000`, ainda não aplicada em produção.
- Play: cláusula de sync entre plataformas (seção 7.3).
- Dependência de plugin mantido por terceiros; o Capacitor 9 exige Node 24+, Xcode 27 e compileSdk 37.
- O app hoje é online-only; a experiência offline depende do T18.

## 9. Plano em fases e critérios de aceite (só texto, para depois do OK)

**Fase 0, decisões:** as três decisões principais estão tomadas. Faltam as perguntas da seção 8. Lançamento usa o texto da seção 7.2 na política (T05/T10); Designer faz as telas mínimas.

**Fase 1, leitura nativa e gravação no Supabase (TestFlight e teste fechado da Play):**
- Instalar `@capgo/capacitor-health`, capability, `Info.plist`, manifest enxuto e rationale.
- Ler treinos dos últimos 30 dias, mapear, gravar documentos `workouts` com `source:'health'` na coleção existente, pelo fluxo normal do document store (sem migration nova).
- Aceite: treino do Apple Watch/Health Connect aparece em Treinos; hábito com `autoW` marca sozinho; meta e área sobem; o lembrete de hábito pendente não sai para hábito já marcado por treino; o treino aparece em outro aparelho da mesma conta; outro usuário não consegue ler (RLS); sem permissão não quebra nada; `NSHealthUpdateUsageDescription` e permissões de escrita ausentes (ou justificadas); só os campos mínimos vão para a nuvem; nenhuma migration aplicada em produção sem PR e OK do Matheus.

**Fase 2, deduplicação e exclusão:**
- Reconciliação com o Strava, livro-razão, releitura da janela.
- Aceite: mesmo treino por Strava e Health gera um só registro; apagar na fonte remove no Orbit; apagar no Orbit não volta; teste com Strava→Apple Health e Strava→Health Connect.

**Fase 3, consentimento, ajustes, exclusão e privacidade:**
- Tela de consentimento, conectar/desconectar com pergunta de apagar os importados, textos pt-BR/en com a menção à nuvem, política publicada, exclusão de conta apagando `docs`.
- Aceite: consentimento explícito antes do pedido do sistema; desconectar e apagar funcionam; exclusão de conta remove os treinos; Data safety, App Privacy e declaração Health apps conferem com o comportamento real e com a política.

**Fase 4, revisão das lojas:**
- Aceite: build aprovado no TestFlight e na Play (teste fechado), sem rejeição por 5.1.3, 5.1.1(ix), ITMS-90683 ou permissões. Se houver rejeição por 5.1.1(ix), seguir o plano da seção 7.4.

**Fase 5, melhorias:** histórico além de 30 dias, background (entitlement e observer nativo), fila offline (T18).

## 10. Fontes

- Repositório: https://github.com/DIPAULA-lab/compasso-app (arquivos citados na seção 1)
- npm: https://www.npmjs.com/package/@capgo/capacitor-health · https://www.npmjs.com/package/capacitor-health
- GitHub: https://github.com/Cap-go/capacitor-health · https://github.com/mley/capacitor-health · https://github.com/perfood/capacitor-healthkit · https://github.com/ubie-oss/capacitor-health-connect
- Capawesome: https://capawesome.io/docs/sdks/capacitor/health/ · https://capawesome.io/pricing/
- Apple: https://developer.apple.com/app-store/review/guidelines/ · https://developer.apple.com/documentation/healthkit/setting-up-healthkit · https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data · https://developer.apple.com/documentation/healthkit/hkhealthstore/enablebackgrounddelivery(for:frequency:withcompletion:) · https://developer.apple.com/documentation/bundleresources/information-property-list/nshealthshareusagedescription · https://developer.apple.com/app-store/app-privacy-details/
- Android: https://developer.android.com/health-and-fitness/health-connect/get-started · https://developer.android.com/health-and-fitness/health-connect/sync-data
- Google Play: https://support.google.com/googleplay/android-developer/answer/9888170 · https://support.google.com/googleplay/android-developer/answer/14738291 · https://support.google.com/googleplay/android-developer/answer/10787469
- Strava: https://support.strava.com/en-us/articles/15402024-apple-health-and-strava · https://support.strava.com/en-us/articles/15401554-health-connect-and-strava
- Apple Developer Program License Agreement: https://developer.apple.com/support/terms/apple-developer-program-license-agreement/
- LGPD, Lei 13.709/2018: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- ITMS-90683: https://stackoverflow.com/questions/62746101/error-itms-90683-missing-purpose-string-in-info-plist
