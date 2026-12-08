# Orbit: configuração nativa da integração de saúde

Este repositório **não tem** projeto Capacitor (`capacitor.config.*`, `ios/`, `android/`). A estratégia de loja continua em aberto, então estes trechos **não foram aplicados**. Eles entram no app nativo quando essa pasta existir. Até lá, `public/health-sync.js` fica inativo na web e na PWA.

Plugin fixado em `package.json`: `@capgo/capacitor-health` **9.0.0**. O manifesto abaixo foi lido do pacote na branch `main` em 08/12/2026. O site não empacota o plugin: o deploy web publica só `public/`.

O JavaScript chama o plugin pelo bridge do Capacitor (`Capacitor.registerPlugin('Health')`), sem bundler. No aparelho, depois de `npx cap sync`, o mesmo `public/` é o `www` do app.

## O que o código já pede

- `requestAuthorization({ read: ['workouts'], write: [], requestHistoryAccess: true })`
- `checkAuthorization` com as mesmas opções, na abertura e ao voltar para primeiro plano
- `queryWorkouts` numa janela de **90 dias** no iOS e no Android quando o histórico é autorizado, e de **30 dias** quando o Android não concede `READ_HEALTH_DATA_HISTORY` (teto do Health Connect)
- Nenhum `saveSample` e nenhum outro tipo além de `workouts`

A janela de 90 dias é a releitura da spec (seção 5: 30 a 90 dias). A permissão de histórico é o que permite essa janela no Android. Fora dela, nada é apagado.

## iOS

Capability **HealthKit**. Entitlement só este, sem Clinical Health Records e sem background delivery:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.developer.healthkit</key>
  <true/>
</dict>
</plist>
```

Em `ios/App/App/Info.plist`, acrescentar a purpose string de leitura. **Não** acrescentar `NSHealthUpdateUsageDescription`: o app só lê. Se o App Store Connect recusar com ITMS-90683 por causa do código de escrita que o plugin traz no binário, parar e decidir (a spec deixa o `capacitor-health` do mley como contingência). Não inventar um texto de escrita.

**Não** colocar `healthkit` em `UIRequiredDeviceCapabilities`. A integração é opcional.

```xml
<key>NSHealthShareUsageDescription</key>
<string>O Orbit lê os treinos do app Saúde (tipo, data, hora e duração) para marcar seus hábitos de treino e contar para as metas. Os treinos são sincronizados com a sua conta do Orbit. Nada é usado para publicidade. Você pode desligar quando quiser, em Ajustes.</string>
```

O iOS não informa se a leitura foi negada. O app trata “sem dados” como estado normal.

## Android

O manifest do plugin declara dezenas de `READ_*` e `WRITE_*`. O app fica só com `READ_EXERCISE` (o plugin já declara; não remover) e acrescenta o histórico. Tudo o mais sai com `tools:node="remove"` no `android/app/src/main/AndroidManifest.xml`, para o merge não herdar escrita nem tipos que não lemos.

O plugin já traz a `<queries>` do `com.google.android.apps.healthdata`, a activity `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` e o `activity-alias` `VIEW_PERMISSION_USAGE`. Não remover esses três.

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.health.READ_HEALTH_DATA_HISTORY" />

    <uses-permission android:name="android.permission.health.READ_STEPS" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_STEPS" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_DISTANCE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_DISTANCE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_ACTIVE_CALORIES_BURNED" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_ACTIVE_CALORIES_BURNED" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_HEART_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_HEART_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_WEIGHT" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_WEIGHT" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_SLEEP" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_SLEEP" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_RESPIRATORY_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_RESPIRATORY_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_OXYGEN_SATURATION" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_OXYGEN_SATURATION" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_RESTING_HEART_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_RESTING_HEART_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_HEART_RATE_VARIABILITY" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_HEART_RATE_VARIABILITY" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_VO2_MAX" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_VO2_MAX" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_BLOOD_PRESSURE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_BLOOD_PRESSURE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_BLOOD_GLUCOSE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_BLOOD_GLUCOSE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_BODY_TEMPERATURE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_BODY_TEMPERATURE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_HEIGHT" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_HEIGHT" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_FLOORS_CLIMBED" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_FLOORS_CLIMBED" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_BODY_FAT" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_BODY_FAT" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_BASAL_BODY_TEMPERATURE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_BASAL_BODY_TEMPERATURE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_BASAL_METABOLIC_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_BASAL_METABOLIC_RATE" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_TOTAL_CALORIES_BURNED" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_TOTAL_CALORIES_BURNED" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_MINDFULNESS" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_MINDFULNESS" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_HYDRATION" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_HYDRATION" tools:node="remove" />
    <uses-permission android:name="android.permission.health.READ_NUTRITION" tools:node="remove" />
    <uses-permission android:name="android.permission.health.WRITE_NUTRITION" tools:node="remove" />
</manifest>
```

Conferir o manifest **merged** (não só o do app) antes de enviar à Play: não pode sobrar nenhum `WRITE_*`, nem `READ_DISTANCE`, `READ_ACTIVE_CALORIES_BURNED`, `READ_HEART_RATE` ou outro tipo que não seja exercício. `READ_EXERCISE` e `READ_HEALTH_DATA_HISTORY` ficam.

Leitura só em primeiro plano. Não pedir a permissão de leitura em background.

### Texto da rationale e da declaração no Play Console

> O Orbit lê os treinos da Conexão Saúde (tipo, data, hora e duração) para marcar seus hábitos de treino e contar para as metas. Os treinos são sincronizados com a sua conta do Orbit. Nada é usado para publicidade. Você pode desligar quando quiser, em Ajustes.

A activity de rationale do plugin abre a string `health_connect_privacy_policy_url` ou, se ela não existir, `www/privacypolicy.html` dentro dos assets. A URL pública ainda não está definida (texto pronto na spec, seção 7.2, para o Lançamento). Sem essa URL ou sem o HTML, o link “Privacy policy” do Health Connect abre uma página vazia.

### Declaração Health Connect / Data safety

Declarar só o que o app lê: **Exercise**, mais o acesso ao histórico. Não declarar Distance, Active calories, Heart rate, Sleep nem rota. Health apps: “Activity and Fitness”. Data safety: Fitness info, coletado, finalidade funcionalidade do app, sem venda e sem publicidade. A opção “users can request that data be deleted” só quando o fluxo de exclusão de conta existir. Ele **não** está neste PR.

Android 13 ou inferior precisa do app Conexão Saúde instalado. Quando `Health.isAvailable()` vem falso, Ajustes mostra um bloco provisório (não desenhado) com o link da Play Store (`com.google.android.apps.healthdata`).

### Abrir ajustes

- **Android:** `Health.openHealthConnectSettings()` abre a tela da Conexão Saúde (permissões ou instalação). Se a chamada falhar, o fallback é a ficha na Play Store. O plugin documenta que este método não faz nada no iOS.
- **iOS:** `App.openUrl({ url: 'app-settings:' })` abre a página do app nos Ajustes. O HealthKit não publica uma URL para a lista de permissão de leitura (`getRequestStatusForAuthorization` só diz se o pedido já foi apresentado, não se a leitura foi negada). Não usar esquemas privados (`prefs:`).

### Ícone do app Saúde

A licença "Developer Artwork License Agreement for HealthKit" não permite versionar nem distribuir o ícone fora da interface de um app iOS de quem é membro do Apple Developer Program. `public/apple-health-icon.png` está no `.gitignore`. No empacotamento do iOS, quem tem a licença copia o PNG oficial (SHA256 `83be5922e0e48ff8f46889b98a18bc2a56d3ac1ae77da7495d277d4a71a81ce6`, sem alterar os bytes) para o `www` do app, com esse nome. O site e a PWA não pedem o arquivo. Os dois logos da Conexão Saúde estão em `public/` e o teste confere o SHA256.

## O que falta para testar no aparelho

1. Decidir a estratégia de loja e criar o projeto Capacitor (a spec assume Capacitor 9: Node 24+, iOS 16+, Xcode 27, Android minSdk 26, compileSdk 37). Este documento não faz essa escolha.
2. `npm install` (o plugin declara peer `@capacitor/core` ^9) e `npx cap sync`.
3. Colar o entitlement, o `Info.plist` e o manifest acima.
4. Publicar a política de privacidade e apontar a URL na string `health_connect_privacy_policy_url`.
5. Build de teste (TestFlight e teste fechado da Play). Conferir o manifest merged, o ITMS-90683 e o identificador de fonte do Strava (`com.strava` no Android é o palpite da spec; no iOS não está confirmado).
6. Confirmar no aparelho que um treino marca o hábito com `autoW`, sobe a meta e a área, e que o mesmo treino vindo do Strava fica num registro só.

Não há migration. Os documentos usam a coleção `workouts` de `public.docs`, com `source: 'health'`, sob as RLS que já existem.
