// Lógica pura da integração de saúde: tipo → hábito, deduplicação com o Strava,
// fuso e data local, e o id health-{plataforma}-{hash}.
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const source = read('../public/health-sync.js');
const html = read('../public/index.html');

function load(extra) {
  const sandbox = {
    console, Intl, Date, Math, JSON, Object, Promise, Set, Map, Array, String, Number,
    RegExp, Error, Symbol, queueMicrotask, setTimeout, clearTimeout, isFinite
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  Object.assign(sandbox, extra);
  vm.runInNewContext(source, sandbox, {filename: 'health-sync.js'});
  return sandbox.COMPASSO_HEALTH;
}

const H = load();
const zone = 'America/Sao_Paulo';
const today = '2026-12-08';
const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);

for (const sample of ['', 'abc', '6F9619FF-8B86-D011-B42D-00CF4FC964FF', 'saúde']) {
  assert.equal(H.sha256Hex(sample), createHash('sha256').update(sample).digest('hex'), sample);
}

const nativeId = '6F9619FF-8B86-D011-B42D-00CF4FC964FF';
const iosId = H.healthDocId('ios', nativeId);
assert.equal(iosId, H.healthDocId('ios', nativeId), 'o mesmo platformId gera o mesmo id');
assert.equal(iosId, 'health-ios-' + H.healthHash(nativeId));
assert.match(iosId, /^health-ios-[0-9a-f]{32}$/);
assert.equal(iosId.includes(nativeId), false, 'o id nativo não vai para o documento');
assert.notEqual(H.healthDocId('ios', 'a'), H.healthDocId('ios', 'A'));
assert.notEqual(H.healthDocId('ios', 'a'), H.healthDocId('android', 'a'));
assert.equal(H.healthDocId('web', 'a'), '');
assert.equal(H.healthDocId('ios', ''), '');

assert.equal(H.mapHealthType('running'), 'run');
assert.equal(H.mapHealthType('runningTreadmill'), 'run');
assert.equal(H.mapHealthType('cycling'), 'ride');
assert.equal(H.mapHealthType('bikingStationary'), 'ride');
assert.equal(H.mapHealthType('handCycling'), 'ride');
assert.equal(H.mapHealthType('swimming'), 'swim');
assert.equal(H.mapHealthType('swimmingPool'), 'swim');
assert.equal(H.mapHealthType('swimmingOpenWater'), 'swim');
assert.equal(H.mapHealthType('walking'), 'walk');
assert.equal(H.mapHealthType('hiking'), 'walk');
assert.equal(H.mapHealthType('traditionalStrengthTraining'), 'strength');
assert.equal(H.mapHealthType('functionalStrengthTraining'), 'strength');
assert.equal(H.mapHealthType('strengthTraining'), 'strength');
assert.equal(H.mapHealthType('weightlifting'), 'strength');
assert.equal(H.mapHealthType('yoga'), 'other');
assert.equal(H.mapHealthType('soccer'), 'other');
assert.equal(H.mapHealthType('highIntensityIntervalTraining'), 'other');
assert.equal(H.healthTitle('run', 'running'), 'Corrida');
assert.equal(H.healthTitle('strength', 'weightlifting'), 'Musculação');
assert.equal(H.healthTitle('other', 'yoga'), 'Yoga');
assert.equal(H.healthTitle('other', 'soccer'), 'Futebol');
assert.equal(H.healthTitle('other', 'highIntensityIntervalTraining'), 'HIIT');

function local(iso, timeZone) {
  const parts = H.localParts(iso, timeZone);
  assert.equal(H.civilToUtcMs(parts.date, parts.startTime, timeZone), Date.parse(iso));
  return parts;
}
same(local('2026-12-08T09:40:00.000Z', zone), {date: '2026-12-08', startTime: '06:40'});
same(local('2026-12-08T02:30:00.000Z', zone), {date: '2026-12-07', startTime: '23:30'});
same(local('2026-07-15T23:30:00.000Z', 'Europe/Lisbon'), {date: '2026-07-16', startTime: '00:30'});
same(local('2026-07-15T03:30:00.000Z', 'America/New_York'), {date: '2026-07-14', startTime: '23:30'});
same(local('2026-01-15T04:30:00.000Z', 'America/New_York'), {date: '2026-01-14', startTime: '23:30'});
assert.equal(H.localParts('não-é-data', zone), null);
assert.equal(H.addDays('2026-12-08', -29), '2026-11-09');
assert.equal(H.addDays('2026-01-01', -1), '2025-12-31');
assert.equal(H.windowDaysFor('ios', false), 90);
assert.equal(H.windowDaysFor('android', true), 90);
assert.equal(H.windowDaysFor('android', false), 30);

const run = (start, end) => ({type: 'run', sport: 'Running', start, end});
const hour = 3600000;
assert.equal(H.sameSession(run(0, hour), run(18 * 60000, hour + 18 * 60000)), true, 'sobreposição de exatamente 70% do menor');
assert.equal(H.sameSession(run(0, hour), run(18 * 60000 + 1, hour + 18 * 60000 + 1)), false, 'abaixo de 70% e começo fora de 5 min');
assert.equal(H.sameSession(run(0, 100000), {type: 'run', sport: 'Running', start: 300000, end: 400000}), true, 'começo 5 min depois, sem sobreposição');
assert.equal(H.sameSession(run(0, 100000), {type: 'run', sport: 'Running', start: 300001, end: 400001}), false);
assert.equal(H.sameSession(run(0, 3600000), {type: 'ride', sport: 'Cycling', start: 0, end: 3600000}), false, 'tipos diferentes não são o mesmo treino');
assert.equal(H.sameSession({type: 'other', sport: 'Yoga', start: 0, end: 1000}, {type: 'other', sport: 'Yoga', start: 0, end: 1000}), true);
assert.equal(H.sameSession({type: 'other', sport: 'Yoga', start: 0, end: 1000}, {type: 'other', sport: 'Soccer', start: 0, end: 1000}), false);
assert.equal(H.isStravaSource('com.strava', ''), true);
assert.equal(H.isStravaSource('com.strava.android', 'Strava'), true);
assert.equal(H.isStravaSource('com.apple.health.healthkit', 'Apple Watch'), false);

function plan(over) {
  return H.planImport(Object.assign({
    platform: 'ios', timeZone: zone, today, windowDays: 90, stravaConnected: false, readOk: true,
    ledger: {suppressed: {}}, existing: [], incoming: []
  }, over));
}
const rawRun = {
  workoutType: 'running', duration: 1920, startDate: '2026-12-08T09:40:00.000Z', endDate: '2026-12-08T10:12:00.000Z',
  platformId: nativeId, sourceId: 'com.apple.health.healthkit', sourceName: 'Apple Watch',
  totalDistance: 5000, totalEnergyBurned: 400
};
const first = plan({incoming: [rawRun]});
assert.equal(first.upserts.length, 1);
assert.equal(first.deleteIds.length, 0);
const doc = first.upserts[0];
assert.equal(doc.id, iosId);
same(Object.keys(doc.data), ['type', 'title', 'date', 'startTime', 'durMin', 'timeSec', 'sport', 'source', 'healthPlatform', 'exercises', 'notes']);
same(doc.data, {
  type: 'run', title: 'Corrida', date: '2026-12-08', startTime: '06:40', durMin: 32, timeSec: 1920,
  sport: 'Running', source: 'health', healthPlatform: 'ios', exercises: [], notes: ''
});
for (const key of ['km', 'calories', 'effort', 'avgHr', 'maxHr', 'elev', 'platformId', 'sourceId', 'sourceName']) {
  assert.equal(Object.hasOwn(doc.data, key), false, key);
}

const again = plan({incoming: [rawRun], existing: [{id: doc.id, ...doc.data}]});
assert.equal(again.upserts.length, 0, 'reimportar o mesmo treino não grava de novo');
assert.equal(again.deleteIds.length, 0);

const fromEnd = plan({incoming: [{workoutType: 'cycling', startDate: '2026-12-08T09:40:00.000Z', endDate: '2026-12-08T10:12:00.000Z', platformId: 'bike-1'}]});
assert.equal(fromEnd.upserts[0].data.type, 'ride');
assert.equal(fromEnd.upserts[0].data.timeSec, 1920);
assert.equal(plan({incoming: [{workoutType: 'running', duration: 0, startDate: '2026-12-08T09:40:00.000Z', platformId: 'x'}]}).upserts.length, 0);
assert.equal(plan({incoming: [{workoutType: 'running', duration: 60, startDate: '2026-12-08T09:40:00.000Z'}]}).upserts.length, 0);

const strava = {id: 'strava-9', source: 'strava', type: 'run', title: 'Manhã', date: '2026-12-08', startTime: '06:41', durMin: 30, timeSec: 1800, sport: 'Run'};
const lost = plan({incoming: [rawRun], existing: [strava], stravaConnected: true});
assert.equal(lost.upserts.length, 0, 'o Strava vence e o treino de saúde não é criado');
assert.equal(lost.ledger.suppressed[H.healthHash(nativeId)], today);
const stored = {id: iosId, ...doc.data};
const removed = plan({incoming: [], existing: [strava, stored], readOk: false});
same(removed.deleteIds, [iosId], 'se o registro de saúde já existe, o Strava o apaga');
assert.equal(removed.ledger.suppressed[H.healthHash(nativeId)], today);

const edited = {...stored, healthEdited: true, title: 'Longão', notes: 'trilha'};
same(plan({incoming: [], existing: [strava, edited], readOk: false}).deleteIds, [iosId], 'na duplicata, o Strava vence mesmo com edição');

const later = {id: 'strava-10', source: 'strava', type: 'run', date: '2026-12-08', startTime: '18:00', durMin: 30, timeSec: 1800, sport: 'Run'};
assert.equal(plan({incoming: [rawRun], existing: [later]}).upserts.length, 1, 'outro horário não é o mesmo treino');
const ride = {id: 'strava-11', source: 'strava', type: 'ride', date: '2026-12-08', startTime: '06:40', durMin: 32, timeSec: 1920, sport: 'Ride'};
assert.equal(plan({incoming: [rawRun], existing: [ride]}).upserts.length, 1, 'pedal no mesmo horário não engole a corrida');

const midnight = {workoutType: 'running', duration: 1800, startDate: '2026-12-08T02:30:00.000Z', platformId: 'night'};
const night = plan({incoming: [midnight]});
assert.equal(night.upserts[0].data.date, '2026-12-07');
assert.equal(night.upserts[0].data.startTime, '23:30');
const utcClock = {id: 'strava-12', source: 'strava', type: 'run', date: '2026-12-08', startTime: '02:30', durMin: 30, timeSec: 1800, sport: 'Run'};
assert.equal(plan({incoming: [midnight], existing: [utcClock]}).upserts.length, 1, 'a comparação usa a hora local, não o relógio UTC');
const localStrava = {...utcClock, date: '2026-12-07', startTime: '23:30'};
assert.equal(plan({incoming: [midnight], existing: [localStrava]}).upserts.length, 0);

const fromStrava = {workoutType: 'running', duration: 1200, startDate: '2026-12-08T15:00:00.000Z', platformId: 'dup', sourceId: 'com.strava.android', sourceName: 'Strava'};
assert.equal(plan({incoming: [fromStrava], stravaConnected: true}).upserts.length, 1, 'o cliente não sincroniza mais o Strava: a mesma fonte entra pela saúde');
assert.equal(plan({incoming: [fromStrava], stravaConnected: false}).upserts.length, 1, 'sem conexão antiga, a mesma fonte entra');
const keptId = H.healthDocId('ios', 'dup');
const healthDup = {id: keptId, source: 'health', type: 'run', title: 'Corrida', date: '2026-12-08', startTime: '12:00', durMin: 20, timeSec: 1200, sport: 'Running', healthPlatform: 'ios', exercises: [], notes: ''};
const stillThere = plan({incoming: [fromStrava], stravaConnected: true, existing: [healthDup]});
assert.equal(stillThere.deleteIds.includes(keptId), false, 'sem treino do Strava já gravado, o registro de saúde fica');
const storedStrava = {id: 'strava-13', source: 'strava', type: 'run', title: 'Meio-dia', date: '2026-12-08', startTime: '12:00', durMin: 20, timeSec: 1200, sport: 'Run'};
const deduped = plan({incoming: [fromStrava], existing: [storedStrava, healthDup]});
assert.equal(deduped.upserts.length, 0, 'a sessão já gravada pelo Strava não vira outro treino');
assert.equal(deduped.deleteIds.includes(keptId), true, 'a cópia de saúde da mesma sessão sai');
assert.equal(deduped.deleteIds.includes('strava-13'), false, 'o treino do Strava não é apagado');
assert.equal(plan({incoming: [], existing: [strava, stored], readOk: true}).deleteIds.includes('strava-9'), false);

const old = {id: H.healthDocId('ios', 'old'), source: 'health', type: 'walk', title: 'Caminhada', date: '2026-11-08', startTime: '08:00', durMin: 20, timeSec: 1200, sport: 'Walking', healthPlatform: 'ios', exercises: [], notes: ''};
const edge = {...old, id: H.healthDocId('ios', 'edge'), date: '2026-11-09'};
const noted = {...edge, id: H.healthDocId('ios', 'noted'), date: '2026-12-01', notes: 'dor no joelho'};
const android = {...edge, id: H.healthDocId('android', 'other-phone'), date: '2026-12-01', healthPlatform: 'android'};
const manual = {id: 'manual-1', source: 'manual', type: 'run', date: '2026-12-01', startTime: '07:00', durMin: 20, timeSec: 1200};
const gone = plan({incoming: [], existing: [stored, old, edge, noted, android, manual], windowDays: 30});
assert.equal(gone.windowStart, '2026-11-09');
same(gone.deleteIds, [iosId, edge.id], 'some da fonte só dentro da janela, e só desta plataforma');
assert.equal(H.userEdited(noted), true);
assert.equal(gone.deleteIds.includes(noted.id), false);
assert.equal(gone.deleteIds.includes(old.id), false);
assert.equal(gone.deleteIds.includes(android.id), false);
assert.equal(gone.deleteIds.includes(manual.id), false);

const blocked = plan({incoming: [rawRun], ledger: {suppressed: {[H.healthHash(nativeId)]: '2026-12-01'}}, existing: [stored]});
assert.equal(blocked.upserts.length, 0);
same(blocked.deleteIds, [iosId], 'hash suprimido não volta na leitura deste aparelho');
const fromOtherDevice = plan({incoming: [], readOk: false, ledger: {suppressed: {[H.healthHash(nativeId)]: '2026-12-01'}}, existing: [stored]});
assert.equal(fromOtherDevice.deleteIds.length, 0, 'o navegador não apaga um treino só porque o livro-razão local o suprimiu');

const custom = {...stored, title: 'Longão'};
assert.equal(plan({incoming: [rawRun], existing: [{...custom, healthEdited: true}]}).upserts.length, 0, 'edição do usuário não é reescrita');

assert.equal(H.IOS_HEALTH_NAME, 'app Saúde');
assert.equal(H.ANDROID_HEALTH_NAME, 'Conexão Saúde');
assert.equal(H.PRIVACY_POLICY_URL, 'privacidade.html');
assert.equal(load().settingsSection(), '', 'na web a seção não existe');
const ui = (over) => H.settingsMarkup(Object.assign({
  native: 'ios', availability: {available: true}, busy: false, workouts: [],
  timeZone: zone, today, link: {connected: false}
}, over));
const iosUi = ui({});
assert.match(iosUi, /data-act="health-open"/);
assert.match(iosUi, />Treinos</);
assert.match(iosUi, /app Saúde/);
assert.match(iosUi, /desconectado/);
assert.match(iosUi, /Marca hábitos e metas sozinho/);
assert.match(iosUi, /apple-health-icon\.png/);
assert.doesNotMatch(iosUi, /Provisório|Strava|Health Connect|Saúde Connect|<style|#[0-9a-f]{3,8}/i);
const onUi = ui({link: {connected: true, lastSync: '2026-12-08T17:32:00.000Z', lastError: '', lastReadCount: 2, everRead: true, readConfirmed: true, permission: ''}});
assert.match(onUi, /conectado/);
assert.match(onUi, /Última sincronização: hoje, 14:32/);
assert.match(onUi, /data-act="health-sync"/);
assert.match(onUi, /data-act="health-disconnect"/);
const yesterday = ui({link: {connected: true, lastSync: '2026-12-07T17:32:00.000Z', lastError: '', lastReadCount: 1, everRead: true, readConfirmed: true}});
assert.match(yesterday, /Última sincronização: ontem, 14:32/);
const empty = ui({link: {connected: true, lastSync: '2026-12-08T17:32:00.000Z', lastError: '', lastReadCount: 0, everRead: false, readConfirmed: true, permission: ''}});
assert.match(empty, /sem treinos lidos/);
assert.match(empty, /Confira o acesso nos ajustes/);
assert.match(empty, /data-act="health-settings"/);
function emptyLink(count, ever, confirmed) {
  return {connected: true, lastSync: '2026-12-08T17:32:00.000Z', lastError: '', lastReadCount: count, everRead: ever, readConfirmed: confirmed, permission: ''};
}
assert.equal(H.showEmptyRead('ios', emptyLink(0, false, true), []), true);
assert.equal(H.showEmptyRead('ios', emptyLink(0, true, true), []), false, 'já lemos um treino neste aparelho');
assert.equal(H.showEmptyRead('ios', emptyLink(0, false, true), [{source: 'health', healthPlatform: 'ios'}]), false, 'a conta já tem treino desta plataforma');
assert.equal(H.showEmptyRead('ios', emptyLink(0, false, false), []), false, 'o pedido ainda não foi apresentado');
assert.equal(H.showEmptyRead('ios', Object.assign(emptyLink(0, false, true), {lastSync: ''}), []), false, 'a leitura ainda não concluiu');
assert.equal(H.showEmptyRead('android', emptyLink(0, false, true), []), false, 'no Android a negação vem do plugin');
const had = ui({link: emptyLink(0, true, true)});
assert.match(had, /conectado/);
assert.doesNotMatch(had, /sem treinos lidos/);
const err = ui({link: {connected: true, lastError: 'sync', lastAttempt: '2026-12-08T17:32:00.000Z', lastReadCount: 0, everRead: false, readConfirmed: true}});
assert.match(err, /· erro/);
assert.match(err, /Última tentativa: hoje, 14:32/);
assert.match(err, /Tentar de novo/);
assert.doesNotMatch(err, /sem treinos lidos/);
const androidUi = ui({native: 'android', availability: {available: false}, link: {connected: false}});
assert.match(androidUi, /Provisório, pendente do Designer/);
assert.match(androidUi, /play\.google\.com\/store\/apps\/details\?id=com\.google\.android\.apps\.healthdata/);
assert.match(androidUi, /Conexão Saúde/);
assert.doesNotMatch(androidUi, /apple-health-icon/);
const denied = ui({native: 'android', link: {connected: true, permission: 'denied', lastError: ''}});
assert.match(denied, /Conexão Saúde/);
assert.match(denied, /Sem permissão\. Libere nos ajustes\./);
assert.match(denied, /health_connect_logo\.png/);
assert.match(denied, /health_connect_logo_white\.png/);
assert.doesNotMatch(denied, /· sem permissão|apple-health-icon/);
assert.match(H.consentMarkup('ios'), /Os treinos do app Saúde marcam seus hábitos de treino e contam para as metas/);
assert.match(H.consentMarkup('ios'), /Nada é usado para publicidade/);
assert.match(H.consentMarkup('ios'), /Política de privacidade/);
assert.match(H.consentMarkup('ios'), /data-act="health-dismiss"/);
assert.match(H.consentMarkup('ios'), /data-act="health-consent"/);
assert.match(H.consentMarkup('ios'), /apple-health-icon\.png/);
assert.doesNotMatch(H.consentMarkup('ios'), /Supabase|Health Connect|Permitir acesso/);
assert.match(H.consentMarkup('android'), /Os treinos da Conexão Saúde marcam seus hábitos/);
assert.match(H.consentMarkup('android'), /health_connect_logo\.png/);
assert.match(H.consentMarkup('android'), /Em seguida, o Android pede a sua permissão/);
assert.match(H.disconnectMarkup('ios'), /Desconectar<br>o app Saúde\?/);
assert.match(H.disconnectMarkup('ios'), /sheet-foot stack/);
assert.match(H.disconnectMarkup('ios'), /data-act="health-keep"/);
assert.match(H.disconnectMarkup('ios'), /data-act="health-purge"/);
assert.match(H.disconnectMarkup('ios'), /data-act="health-back"/);
assert.match(H.disconnectMarkup('ios'), /ajustes do iPhone/);
assert.match(H.disconnectMarkup('android'), /Desconectar a<br>Conexão Saúde\?/);
assert.match(H.disconnectMarkup('android'), /configurações da Conexão Saúde/);
assert.equal(H.uiState({native: 'web'}), 'hidden');
assert.equal(H.syncWhen('2026-12-08T17:32:00.000Z', today, zone), 'hoje, 14:32');

assert.equal(html.includes('src="health-sync.js"'), true);
assert.equal(html.includes('href="health-sync.css"'), true);
assert.equal(html.includes('COMPASSO_HEALTH.settingsSection()'), true);
assert.equal(html.includes('COMPASSO_HEALTH.afterStrava()'), false);
assert.equal(html.includes('COMPASSO_HEALTH.onDataReady()'), true);
assert.equal(html.includes('COMPASSO_HEALTH.markEdited(doc)'), true);
assert.equal(html.includes('data-act="strava-sync"'), false);
assert.equal(html.includes('Sincronizar Strava'), false);
assert.equal(html.includes("mcp.callTool('Strava'"), false);
assert.equal(html.includes('<b>Strava</b>'), false);
assert.match(html, /\.toast\{[^}]*bottom:calc\(84px/);
assert.match(html, /:root\[data-theme="dark"\]\{[^}]*--bad:#FF0049/);
{
  const render = html.slice(html.indexOf('function renderSettings'), html.indexOf('function localPanel'));
  assert.ok(render.includes('COMPASSO_HEALTH.settingsSection()'));
  assert.ok(render.indexOf('COMPASSO_HEALTH.settingsSection()') < render.indexOf('localPanel()'));
}
assert.equal(html.includes("read: ['workouts']"), false);
assert.match(source, /read: \['workouts'\]/);
assert.match(source, /write: \[\]/);
assert.match(source, /requestHistoryAccess: true/);
assert.doesNotMatch(source, /saveSample|NSHealthUpdateUsageDescription|WRITE_/);
assert.equal(existsSync(new URL('../public/apple-health-icon.png', import.meta.url)), false, 'o ícone da Apple não entra no repositório');
const logoHash = name => createHash('sha256').update(readFileSync(new URL('../public/' + name, import.meta.url))).digest('hex');
assert.equal(logoHash('health_connect_logo.png'), 'f0a04c920d6871fe132d6d333bc7627b985ad8ec3242df0f4f54a1a13b9f000e');
assert.equal(logoHash('health_connect_logo_white.png'), 'dd8808916076475436e012d75aea0bd021a76f059c7c2a81ea572be51d6f3b08');
assert.match(read('../.gitignore'), /public\/apple-health-icon\.png/);

console.log('OK: tipo, deduplicação, fuso, data local e id health-{plataforma}-{hash}.');
