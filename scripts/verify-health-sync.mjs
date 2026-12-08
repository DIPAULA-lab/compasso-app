// Lógica pura da integração de saúde: tipo → hábito, deduplicação com o Strava,
// fuso e data local, e o id health-{plataforma}-{hash}.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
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
assert.equal(plan({incoming: [fromStrava], stravaConnected: true}).upserts.length, 0, 'fonte Strava ignorada com o Strava conectado');
assert.equal(plan({incoming: [fromStrava], stravaConnected: false}).upserts.length, 1, 'sem Strava conectado, a mesma fonte entra');
const keptId = H.healthDocId('ios', 'dup');
const stillThere = plan({
  incoming: [fromStrava], stravaConnected: true,
  existing: [{id: keptId, source: 'health', type: 'run', title: 'Corrida', date: '2026-12-08', startTime: '12:00', durMin: 20, timeSec: 1200, sport: 'Running', healthPlatform: 'ios', exercises: [], notes: ''}]
});
assert.equal(stillThere.deleteIds.includes(keptId), false, 'ignorar a fonte não apaga o que já estava, enquanto não houver treino do Strava');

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

assert.equal(H.CONSENT_IOS.includes('não os usa para publicidade'), true);
assert.equal(H.CONSENT_IOS.includes('Supabase'), true);
assert.equal(H.CONSENT_ANDROID.includes('Health Connect'), true);
assert.equal(H.CONSENT_ANDROID.includes('apagar os dados importados'), true);
assert.equal(load().settingsSection(), '', 'na web a seção não existe');
const iosUi = H.settingsMarkup({native: 'ios', availability: {available: true}, link: {connected: false}, busy: false, msg: ''});
assert.match(iosUi, /Provisório, pendente do Designer/);
assert.match(iosUi, /data-act="health-open"/);
assert.doesNotMatch(iosUi, /<style|#[0-9a-f]{3,8}/i);
const androidUi = H.settingsMarkup({native: 'android', availability: {available: false}, link: {connected: false}, busy: false, msg: ''});
assert.match(androidUi, /play\.google\.com\/store\/apps\/details\?id=com\.google\.android\.apps\.healthdata/);
const onUi = H.settingsMarkup({native: 'ios', availability: {available: true}, link: {connected: true, lastSync: '', historyAccess: null}, busy: false, msg: ''});
assert.match(onUi, /data-act="health-sync"/);
assert.match(onUi, /data-act="health-disconnect"/);
assert.match(H.consentMarkup('ios'), /O Orbit lê os seus treinos no app Saúde/);
assert.match(H.consentMarkup('android'), /O Orbit lê os treinos que você registrou no Health Connect/);
assert.match(H.disconnectMarkup(), /data-act="health-purge"/);
assert.match(H.disconnectMarkup(), /data-act="health-keep"/);

assert.equal(html.includes('src="health-sync.js"'), true);
assert.equal(html.includes('COMPASSO_HEALTH.settingsSection()'), true);
assert.equal(html.includes('COMPASSO_HEALTH.afterStrava()'), true);
assert.equal(html.includes('COMPASSO_HEALTH.onDataReady()'), true);
assert.equal(html.includes('COMPASSO_HEALTH.markEdited(doc)'), true);
assert.equal(html.includes("read: ['workouts']"), false);
assert.match(source, /read: \['workouts'\]/);
assert.match(source, /write: \[\]/);
assert.match(source, /requestHistoryAccess: true/);
assert.doesNotMatch(source, /saveSample|NSHealthUpdateUsageDescription|WRITE_/);

console.log('OK: tipo, deduplicação, fuso, data local e id health-{plataforma}-{hash}.');
