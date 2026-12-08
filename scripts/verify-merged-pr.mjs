import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {hintNumbers, qualifies, findMergedPullRequest, run, DEFAULT_DELAYS_MS} from './require-merged-pr.mjs';
import {
  PRODUCTION_URL,
  assertStamp,
  bareTag,
  candidateTagNames,
  formatDeployStamp,
  markDeploy,
  nextAvailableTag,
  previousDeployTag,
  pullFromCommitMessage,
  pullsFromMessages,
  pushRefRunsWorkflow,
  renderReleaseNotes,
  run as runTagDeploy,
  shouldMarkDeploy,
  summaryText
} from './tag-deploy.mjs';

const REPO = 'acme/app';
const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const TOKEN = 'super-secret-token';

function pr({number, sha = SHA, base = 'main', merged = true}) {
  return {number, merged_at: merged ? '2026-12-02T17:49:27Z' : null, merge_commit_sha: sha, base: {ref: base}};
}
function commit(message) {
  return {sha: SHA, commit: {message}};
}
function response(body, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
}
function router(routes) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
    assert.equal(String(url).includes(TOKEN), false);
    const path = String(url).replace('https://api.github.com', '');
    calls.push(path);
    for (const route of routes) {
      if (!route.when(path)) continue;
      const result = route.body(path);
      return result instanceof Response ? result : response(result, route.status ?? 200);
    }
    return response({message: 'not mocked'}, 500);
  };
  return {calls, fetchImpl};
}
function pathOf(urlPath) {
  return urlPath.split('?')[0];
}
function pageOf(urlPath) {
  return Number(new URL(urlPath, 'https://api.github.com').searchParams.get('page') || '1');
}
function capture() {
  const logs = {out: '', err: ''};
  const log = console.log;
  const error = console.error;
  console.log = (...parts) => { logs.out += parts.join(' ') + '\n'; };
  console.error = (...parts) => { logs.err += parts.join(' ') + '\n'; };
  return {logs, restore: () => { console.log = log; console.error = error; }};
}

assert.deepEqual(hintNumbers('Merge pull request #29 from DIPAULA-lab/cursor/inicio-qa-fixes-ab2b'), [29]);
assert.deepEqual(hintNumbers('Versiona o Supabase, os docs de nuvem e os scripts de operação (#13)'), [13]);
assert.deepEqual(hintNumbers("Merge branch 'main' into cursor/inicio-qa-fixes-ab2b"), []);
assert.deepEqual(hintNumbers('Veja o pull request #29 no corpo\n\nMerge pull request #8'), []);
assert.equal(qualifies(pr({number: 29}), SHA), true);
assert.equal(qualifies(pr({number: 29, merged: false}), SHA), false);
assert.equal(qualifies(pr({number: 29, base: 'develop'}), SHA), false);
assert.equal(qualifies(pr({number: 29, sha: OTHER}), SHA), false);
assert.equal(qualifies(pr({number: 29, sha: SHA.slice(0, 7)}), SHA), false);
assert.deepEqual(DEFAULT_DELAYS_MS, [0, 2000, 4000, 8000]);

async function find(routes, options = {}) {
  const mock = router(routes);
  const found = await findMergedPullRequest({
    repository: REPO,
    sha: SHA,
    token: TOKEN,
    fetchImpl: mock.fetchImpl,
    delaysMs: options.delaysMs ?? [0],
    sleep: options.sleep,
    log: options.log ?? (() => {}),
    methods: options.methods,
    maxPages: options.maxPages
  });
  return {found, calls: mock.calls};
}

const indexed = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => [pr({number: 26})]}
]);
assert.equal(indexed.found.number, 26);
assert.equal(indexed.found.via, 'commits/pulls');
assert.equal(indexed.calls.some(path => path.startsWith('/search/issues')), false);

const apiMerge = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('Merge pull request #29 from DIPAULA-lab/cursor/inicio-qa-fixes-ab2b\n\nTitulo')},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls/29`, body: () => pr({number: 29})}
]);
assert.equal(apiMerge.found.number, 29);
assert.equal(apiMerge.found.via, 'mensagem');
assert.deepEqual(apiMerge.found.trace, ['commits/pulls:miss', 'mensagem:match']);
assert.equal(apiMerge.calls.some(path => path.startsWith('/search/issues')), false);

const hintedButWrong = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('Merge pull request #1 from acme/direct')},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls/1`, body: () => pr({number: 1, sha: OTHER})},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => [pr({number: 30})]}
]);
assert.equal(hintedButWrong.found.number, 30);
assert.equal(hintedButWrong.found.via, 'lista');

const rebase = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('Fix bug\n\nCitado no #29, sem ser o merge.')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: path => pageOf(path) === 1 ? Array.from({length: 100}, (_, i) => pr({number: 100 + i, sha: OTHER})) : [pr({number: 44})]}
]);
assert.equal(rebase.found.number, 44);
assert.equal(rebase.found.via, 'lista');
assert.equal(rebase.calls.some(path => path === `/repos/${REPO}/pulls/29`), false);

const bySearch = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('Titulo customizado sem numero')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: [{number: 26}]})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls/26`, body: () => pr({number: 26})}
]);
assert.equal(bySearch.found.number, 26);
assert.equal(bySearch.found.via, 'busca');
assert.ok(bySearch.calls.some(path => decodeURIComponent(path).includes(SHA)));

const contained = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => [pr({number: 29, sha: OTHER})]},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('Merge pull request #29 from acme/branch')},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls/29`, body: () => pr({number: 29, sha: OTHER})},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: [{number: 29}]})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => [pr({number: 29, sha: OTHER})]}
]);
assert.equal(contained.found.number, null);

const openAndOtherBase = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => [pr({number: 7, merged: false}), pr({number: 8, base: 'develop'})]},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('wip')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => []}
]);
assert.equal(openAndOtherBase.found.number, null);
assert.ok(openAndOtherBase.found.trace.includes('lista:miss'));

const slept = [];
const retried = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('wip')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => []}
], {delaysMs: DEFAULT_DELAYS_MS, sleep: ms => { slept.push(ms); }});
assert.equal(retried.found.number, null);
assert.deepEqual(slept, [2000, 4000, 8000]);

let attempts = 0;
const recovered = await find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('wip')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => {
    attempts += 1;
    if (attempts === 1) return response({message: 'unavailable'}, 503);
    return [pr({number: 29})];
  }}
], {delaysMs: [0, 0], sleep: async () => {}});
assert.equal(recovered.found.number, 29);
assert.equal(recovered.found.via, 'lista');

await assert.rejects(() => find([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('wip')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => response({message: 'down'}, 500)}
], {delaysMs: [0, 0], sleep: async () => {}}), /GitHub HTTP 500/);

await assert.rejects(() => find([
  {when: () => true, body: () => Array.from({length: 100}, (_, i) => pr({number: i + 1, sha: OTHER}))}
], {methods: ['lista'], maxPages: 2, delaysMs: [0]}), /incompleta/);

const env = {GITHUB_REPOSITORY: REPO, GITHUB_SHA: SHA, GH_TOKEN: TOKEN};
const published = router([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => [pr({number: 26})]},
  {when: path => path === `/repos/${REPO}/git/ref/heads/main`, body: () => ({object: {sha: SHA}})}
]);
const io = capture();
const code = await run(env, {fetchImpl: published.fetchImpl, delaysMs: [0], log: () => {}});
io.restore();
assert.equal(code, 0);
assert.match(io.logs.out, /PR #26 \(commits\/pulls\) confere com o commit na main\./);
assert.equal(`${io.logs.out}${io.logs.err}`.includes(TOKEN), false);

const stale = router([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => [pr({number: 26})]},
  {when: path => path === `/repos/${REPO}/git/ref/heads/main`, body: () => ({object: {sha: OTHER}})}
]);
const staleIo = capture();
const staleCode = await run(env, {fetchImpl: stale.fetchImpl, delaysMs: [0], log: () => {}});
staleIo.restore();
assert.equal(staleCode, 1);
assert.match(staleIo.logs.err, /Execucao antiga: main ja avancou\./);

const direct = router([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('push direto')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => []}
]);
const directIo = capture();
const directCode = await run(env, {fetchImpl: direct.fetchImpl, delaysMs: [0], log: () => {}});
directIo.restore();
assert.equal(directCode, 1);
assert.match(directIo.logs.err, /Publicacao exige merge de PR na main\./);

const down = router([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('wip')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => response({message: 'down'}, 500)}
]);
const downIo = capture();
const downCode = await run(env, {fetchImpl: down.fetchImpl, delaysMs: [0], log: () => {}});
downIo.restore();
assert.equal(downCode, 1);
assert.match(downIo.logs.err, /GitHub HTTP 500/);
assert.doesNotMatch(downIo.logs.err, /Publicacao exige merge/);
assert.equal(downIo.logs.err.includes(TOKEN), false);

function dispatchEnv(extra = {}) {
  return {GITHUB_REPOSITORY: REPO, GITHUB_SHA: SHA, GH_TOKEN: TOKEN, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', ...extra};
}
const manual = router([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => [pr({number: 30})]},
  {when: path => path === `/repos/${REPO}/git/ref/heads/main`, body: () => ({object: {sha: SHA}})}
]);
const manualIo = capture();
const manualCode = await run(dispatchEnv(), {fetchImpl: manual.fetchImpl, delaysMs: [0], log: () => {}});
manualIo.restore();
assert.equal(manualCode, 0);
assert.match(manualIo.logs.out, /PR #30 \(commits\/pulls\) confere com o commit na main\./);

const manualDirect = router([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => []},
  {when: path => pathOf(path) === `/repos/${REPO}/commits/${SHA}`, body: () => commit('disparo sem merge')},
  {when: path => path.startsWith('/search/issues'), body: () => ({items: []})},
  {when: path => pathOf(path) === `/repos/${REPO}/pulls`, body: () => []}
]);
const manualDirectIo = capture();
const manualDirectCode = await run(dispatchEnv(), {fetchImpl: manualDirect.fetchImpl, delaysMs: [0], log: () => {}});
manualDirectIo.restore();
assert.equal(manualDirectCode, 1);
assert.match(manualDirectIo.logs.err, /Publicacao exige merge de PR na main\./);

const manualStale = router([
  {when: path => path.includes('/commits/') && path.includes('/pulls'), body: () => [pr({number: 30})]},
  {when: path => path === `/repos/${REPO}/git/ref/heads/main`, body: () => ({object: {sha: OTHER}})}
]);
const manualStaleIo = capture();
const manualStaleCode = await run(dispatchEnv(), {fetchImpl: manualStale.fetchImpl, delaysMs: [0], log: () => {}});
manualStaleIo.restore();
assert.equal(manualStaleCode, 1);
assert.match(manualStaleIo.logs.err, /Execucao antiga: main ja avancou\./);

const workflow = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
const guardSource = readFileSync(new URL('./require-merged-pr.mjs', import.meta.url), 'utf8');
function jobBlock(name, next) {
  const start = workflow.indexOf(`\n  ${name}:`);
  const end = next ? workflow.indexOf(`\n  ${next}:`) : workflow.length;
  assert.ok(start !== -1 && end > start, name);
  return workflow.slice(start, end);
}
function ifLine(block) {
  const line = block.split('\n').find(item => item.startsWith('    if:'));
  return line ? line.slice('    if:'.length).trim() : '';
}
const verify = jobBlock('verify', 'preview');
const preview = jobBlock('preview', 'production');
const production = jobBlock('production', 'deploy-tag');
const deployTag = jobBlock('deploy-tag');
const productionIf = "(github.event_name == 'push' || github.event_name == 'workflow_dispatch') && github.ref == 'refs/heads/main'";
const deployTagIf = `needs.production.result == 'success' && ${productionIf}`;
const previewIf = "github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository && vars.COMPASSO_ENABLE_PREVIEWS == 'true'";
assert.equal(ifLine(production), productionIf);
assert.equal(ifLine(preview), previewIf);
assert.equal(ifLine(deployTag), deployTagIf);
assert.equal(ifLine(verify), '');
assert.match(workflow, /on:\n  push:\n    branches: \['\*\*'\]\n    tags-ignore: \['\*\*'\]\n  pull_request:\n    branches: \[main\]\n  workflow_dispatch:\n/);
assert.doesNotMatch(workflow, /\n {4}tags:\n/);
assert.deepEqual(workflow.split('\n').filter(line => line.includes('workflow_dispatch')).map(line => line.trim()), [
  'workflow_dispatch:',
  `if: ${productionIf}`,
  `if: ${deployTagIf}`
]);
function publishes({eventName, ref}) {
  return (eventName === 'push' || eventName === 'workflow_dispatch') && ref === 'refs/heads/main';
}
for (const [eventName, ref, expected] of [
  ['push', 'refs/heads/main', true],
  ['push', 'refs/heads/feature', false],
  ['workflow_dispatch', 'refs/heads/main', true],
  ['workflow_dispatch', 'refs/heads/cursor/pages-manual-dispatch-cba2', false],
  ['workflow_dispatch', 'refs/tags/main', false],
  ['pull_request', 'refs/heads/main', false],
  ['pull_request', 'refs/pull/31/merge', false],
  ['schedule', 'refs/heads/main', false]
]) assert.equal(publishes({eventName, ref}), expected, `${eventName} ${ref}`);
function previews({eventName}) {
  return eventName === 'pull_request';
}
assert.equal(previews({eventName: 'workflow_dispatch'}), false);
assert.equal(previews({eventName: 'push'}), false);
assert.equal(previews({eventName: 'pull_request'}), true);
assert.match(production, /needs: verify/);
assert.match(production, /github\.ref == 'refs\/heads\/main'/);
assert.match(production, /contents: read/);
assert.match(production, /pull-requests: read/);
assert.doesNotMatch(production, /contents: write|pull-requests: write|actions: write|id-token:/);
assert.match(production, /name: Exigir merge de pull request/);
assert.match(production, /node scripts\/require-merged-pr\.mjs/);
assert.match(production, /environment:\n {6}name: production\n {6}url: https:\/\/compasso-dipaula\.pages\.dev\n {4}concurrency:\n {6}group: compasso-pages-production\n {6}cancel-in-progress: false/);
assert.match(preview, /group: pages-preview-\$\{?\{ github\.event\.pull_request\.number \}\}?/);
assert.match(preview, /cancel-in-progress: true/);
assert.match(workflow, /permissions:\n {2}contents: read\n/);
assert.doesNotMatch(production, /commits\/\$GITHUB_SHA\/pulls/);
assert.doesNotMatch(workflow, /COMPASSO_SKIP_MAIN_TIP/);
assert.doesNotMatch(workflow, /--slurp[\s\S]{0,120}--jq/);
assert.equal((workflow.match(/group: compasso-pages-production/g) || []).length, 1);
assert.equal((workflow.match(/contents: write/g) || []).length, 1);
assert.equal((workflow.match(/tag-deploy\.mjs/g) || []).length, 1);
assert.match(deployTag, /needs: production/);
assert.match(deployTag, /\n {4}continue-on-error: true\n/);
assert.match(deployTag, /\n {8}continue-on-error: true\n/);
assert.match(deployTag, /permissions:\n {6}contents: write\n/);
assert.match(deployTag, /persist-credentials: false/);
assert.match(deployTag, /GH_TOKEN: \$\{\{ github\.token \}\}/);
assert.match(deployTag, /node scripts\/tag-deploy\.mjs/);
assert.doesNotMatch(deployTag, /concurrency:|environment:|secrets\.|wrangler|pages deploy|CLOUDFLARE|require-merged-pr|pull-requests:|actions:|id-token:/);
const guardAt = production.indexOf('Exigir merge de pull request');
const publishAt = production.indexOf('Publicar public no projeto existente');
const confirmAt = production.indexOf('Confirmar deploy');
assert.ok(guardAt !== -1 && guardAt < publishAt && publishAt < confirmAt);
assert.doesNotMatch(production, /tag-deploy|contents: write/);
assert.doesNotMatch(verify, /contents: write/);
assert.doesNotMatch(preview, /contents: write/);
assert.ok(production.includes(PRODUCTION_URL));
const guardCode = guardSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
assert.doesNotMatch(guardCode, /head_commit|event\.before|github\.event|GITHUB_EVENT_NAME|GITHUB_REF\b/);
assert.match(guardSource, /git\/ref\/heads\/main/);
assert.match(guardSource, /env\.GITHUB_SHA/);

const tagSource = readFileSync(new URL('./tag-deploy.mjs', import.meta.url), 'utf8');
const deployDoc = readFileSync(new URL('../docs/DEPLOY.md', import.meta.url), 'utf8');
assert.doesNotMatch(tagSource, /cloudflare|wrangler|child_process|git push|'PATCH'|'DELETE'|pages deploy/i);
assert.doesNotMatch(tagSource, /git\/ref\/heads\/main|enforceMergedPullRequest/);
assert.match(deployDoc, /deploy-AAAA-MM-DD-HHMM/);
assert.match(deployDoc, /America\/Sao_Paulo/);
assert.match(deployDoc, /tags-ignore/);
assert.match(deployDoc, /contents: write/);
assert.match(deployDoc, /v1\.0\.0/);
assert.match(deployDoc, /Não criar `deploy-\*` à mão\./);
assert.match(deployDoc, /git tag -a v1\.0\.0/);

assert.equal(formatDeployStamp(new Date('2026-12-08T22:17:00Z')), '2026-12-08-1917');
assert.equal(formatDeployStamp(new Date('2026-12-09T02:59:00Z')), '2026-12-08-2359');
assert.equal(formatDeployStamp(new Date('2026-12-09T03:00:00Z')), '2026-12-09-0000');
assert.equal(formatDeployStamp(new Date('2026-06-15T15:00:00Z')), '2026-06-15-1200');
assert.equal(formatDeployStamp(new Date('2026-01-01T03:05:00Z')), '2026-01-01-0005');
assert.equal(formatDeployStamp(new Date('2026-12-08T12:07:00Z')), '2026-12-08-0907');
assert.throws(() => assertStamp('2026-12-08-2460'), /Stamp invalido/);
assert.equal(bareTag('refs/tags/deploy-2026-12-08-1917'), 'deploy-2026-12-08-1917');
const candidates = candidateTagNames('2026-12-08-1917');
assert.equal(candidates[0], 'deploy-2026-12-08-1917');
assert.equal(candidates[1], 'deploy-2026-12-08-1917-2');
assert.equal(candidates.at(-1), 'deploy-2026-12-08-1917-20');
assert.equal(nextAvailableTag('2026-12-08-1917', []), 'deploy-2026-12-08-1917');
assert.equal(nextAvailableTag('2026-12-08-1917', ['deploy-2026-12-08-1917', 'refs/tags/deploy-2026-12-08-1917-2']), 'deploy-2026-12-08-1917-3');
assert.throws(() => nextAvailableTag('2026-12-08-1917', candidates), /sobrescrever/);
assert.equal(previousDeployTag([]), null);
assert.equal(previousDeployTag(['v1.0.0', 'deploy-notes', 'refs/tags/deploy-2026-12-08-1917-10', 'deploy-2026-12-08-1917-2', 'deploy-2026-12-08-1918']), 'deploy-2026-12-08-1918');
assert.equal(previousDeployTag(['deploy-2026-12-08-1917-10', 'deploy-2026-12-08-1917-2', 'deploy-2026-12-08-1917']), 'deploy-2026-12-08-1917-10');
assert.equal(pullFromCommitMessage('Veja o pull request #29 no corpo\n\nMerge pull request #8'), null);
assert.deepEqual(pullFromCommitMessage('Merge pull request #29 from DIPAULA-lab/cursor/inicio-qa-fixes-ab2b\n\nTitulo'), {number: 29, title: 'Titulo'});
assert.deepEqual(pullFromCommitMessage('Versiona o Supabase, os docs de nuvem e os scripts de operação (#13)'), {number: 13, title: 'Versiona o Supabase, os docs de nuvem e os scripts de operação'});
assert.deepEqual(pullsFromMessages([
  'Ajuste interno',
  'Merge pull request #30 from acme/a\n\nPrimeiro\n\nVeja #99',
  'Merge pull request #30 from acme/a\n\nDuplicado',
  'Outro (#31)'
]), [{number: 30, title: 'Primeiro'}, {number: 31, title: 'Outro'}]);
const noPreviousNotes = renderReleaseNotes({tag: 'deploy-2026-12-08-1917', sha: SHA, previous: null, deployPull: {number: 31, title: 'Titulo do deploy'}});
assert.match(noPreviousNotes, /Não havia tag `deploy-\*` anterior/);
assert.match(noPreviousNotes, /#31 Titulo do deploy/);
assert.doesNotMatch(noPreviousNotes, /PRs incluídos/);
const missingNotes = renderReleaseNotes({tag: 'deploy-2026-12-08-1917', sha: SHA, previous: null});
assert.match(missingNotes, /O PR deste deploy não foi identificado/);
assert.match(summaryText({tag: 'deploy-2026-12-08-1917', sha: SHA}), /Tag de deploy: deploy-2026-12-08-1917/);
for (const ref of ['refs/tags/deploy-2026-12-08-1917', 'refs/tags/deploy-2026-12-08-1917-2', 'refs/tags/v1.0.0']) {
  assert.equal(pushRefRunsWorkflow(ref), false, ref);
  assert.equal(shouldMarkDeploy({productionResult: 'success', eventName: 'push', ref}), false, ref);
}
assert.equal(pushRefRunsWorkflow('refs/heads/main'), true);
assert.equal(pushRefRunsWorkflow('refs/heads/cursor/pages-manual-dispatch-cba2'), true);
assert.equal(shouldMarkDeploy({productionResult: 'success', eventName: 'push', ref: 'refs/heads/main'}), true);
assert.equal(shouldMarkDeploy({productionResult: 'success', eventName: 'workflow_dispatch', ref: 'refs/heads/main'}), true);
assert.equal(shouldMarkDeploy({productionResult: 'failure', eventName: 'push', ref: 'refs/heads/main'}), false);
assert.equal(shouldMarkDeploy({productionResult: 'skipped', eventName: 'workflow_dispatch', ref: 'refs/heads/main'}), false);
assert.equal(shouldMarkDeploy({productionResult: 'success', eventName: 'pull_request', ref: 'refs/heads/main'}), false);
assert.equal(shouldMarkDeploy({productionResult: 'success', eventName: 'workflow_dispatch', ref: 'refs/heads/cursor/pages-manual-dispatch-cba2'}), false);

const envTag = {GITHUB_REPOSITORY: REPO, GITHUB_SHA: SHA, GH_TOKEN: TOKEN};
const nowTag = new Date('2026-12-08T22:17:00Z');
function tagLogs() {
  const logs = {out: '', err: ''};
  return {
    logs,
    log: (...parts) => { logs.out += `${parts.join(' ')}\n`; },
    error: (...parts) => { logs.err += `${parts.join(' ')}\n`; }
  };
}
function routeDeploy(options = {}) {
  const {
    refs = [],
    compareCommits = [],
    compareTotal = null,
    compareStatus = 200,
    commitMessage = 'Merge pull request #31 from acme/branch\n\nTitulo do deploy',
    commitStatus = 200,
    tagStatus = 201,
    tagSha = null,
    releaseStatus = 201,
    collide = [],
    failureMessage = 'Reference already exists'
  } = options;
  const collisions = new Set(collide);
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`);
    assert.equal(String(url).includes(TOKEN), false);
    assert.equal(String(url).startsWith('https://api.github.com/'), true);
    const path = String(url).replace('https://api.github.com', '');
    const body = init.body ? JSON.parse(init.body) : null;
    const method = init.method || 'GET';
    calls.push({method, path, body});
    assert.notEqual(method, 'PATCH');
    assert.notEqual(method, 'DELETE');
    const respond = (status, payload) => new Response(payload === null ? '' : JSON.stringify(payload), {status, headers: {'content-type': 'application/json'}});
    if (method === 'GET' && path === `/repos/${REPO}/git/matching-refs/tags/deploy-`) {
      return respond(200, refs.map(ref => ({ref: ref.startsWith('refs/') ? ref : `refs/tags/${ref}`, object: {sha: OTHER, type: 'commit'}})));
    }
    if (method === 'POST' && path === `/repos/${REPO}/git/refs`) {
      assert.equal(body.sha, SHA);
      assert.equal(body.force, undefined);
      assert.match(body.ref, /^refs\/tags\/deploy-\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?$/);
      const name = body.ref.slice('refs/tags/'.length);
      if (collisions.has(name)) return respond(422, {message: failureMessage});
      if (tagStatus !== 201) return respond(tagStatus, {message: failureMessage});
      return respond(201, {ref: body.ref, object: {sha: tagSha || body.sha, type: 'commit'}});
    }
    if (method === 'GET' && path === `/repos/${REPO}/commits/${SHA}`) {
      return respond(commitStatus, {sha: SHA, commit: {message: commitMessage}});
    }
    if (method === 'GET' && path.startsWith(`/repos/${REPO}/compare/`)) {
      return respond(compareStatus, {total_commits: compareTotal ?? compareCommits.length, commits: compareCommits.map(message => ({sha: SHA, commit: {message}}))});
    }
    if (method === 'POST' && path === `/repos/${REPO}/releases`) {
      assert.equal(body.tag_name, body.name);
      assert.equal(body.target_commitish, SHA);
      assert.equal(body.make_latest, false);
      assert.equal(body.draft, false);
      assert.equal(body.prerelease, false);
      assert.equal(body.generate_release_notes, false);
      if (releaseStatus === 422) return respond(422, {message: 'Validation Failed', errors: [{code: 'already_exists', field: 'tag_name'}]});
      if (releaseStatus !== 201) return respond(releaseStatus, {message: 'release down'});
      return respond(201, {tag_name: body.tag_name});
    }
    return respond(500, {message: 'not mocked'});
  };
  return {calls, fetchImpl};
}
function tagPosts(calls) {
  return calls.filter(call => call.method === 'POST' && call.path.endsWith('/git/refs')).map(call => call.body.ref);
}
function releaseCall(calls) {
  return calls.find(call => call.method === 'POST' && call.path.endsWith('/releases'));
}

const fresh = routeDeploy();
const freshIo = tagLogs();
const freshResult = await markDeploy(envTag, {now: nowTag, fetchImpl: fresh.fetchImpl, log: freshIo.log, error: freshIo.error});
assert.equal(freshResult.code, 0);
assert.equal(freshResult.tag, 'deploy-2026-12-08-1917');
assert.deepEqual(tagPosts(fresh.calls), ['refs/tags/deploy-2026-12-08-1917']);
assert.match(releaseCall(fresh.calls).body.body, /Não havia tag `deploy-\*` anterior/);
assert.match(releaseCall(fresh.calls).body.body, /#31 Titulo do deploy/);
assert.doesNotMatch(releaseCall(fresh.calls).body.body, /PRs incluídos/);
assert.equal(fresh.calls.some(call => call.path.includes('/git/ref/heads/main') || /cloudflare|dispatch/i.test(call.path)), false);
assert.equal(`${freshIo.logs.out}${freshIo.logs.err}`.includes(TOKEN), false);
assert.equal(await runTagDeploy(envTag, {now: nowTag, fetchImpl: fresh.fetchImpl, log: () => {}, error: () => {}}), 0);

const ranged = routeDeploy({
  refs: ['deploy-2026-12-01-1000'],
  compareCommits: [
    'Ajuste interno sem numero',
    'Merge pull request #30 from acme/a\n\nPrimeiro\n\nVeja #99',
    'Outro (#31)'
  ]
});
const rangedIo = tagLogs();
const rangedResult = await markDeploy(envTag, {now: nowTag, fetchImpl: ranged.fetchImpl, log: rangedIo.log, error: rangedIo.error});
assert.equal(rangedResult.code, 0);
assert.equal(rangedResult.tag, 'deploy-2026-12-08-1917');
assert.deepEqual(tagPosts(ranged.calls), ['refs/tags/deploy-2026-12-08-1917']);
assert.equal(ranged.calls.find(call => call.path.includes('/compare/')).path, `/repos/${REPO}/compare/deploy-2026-12-01-1000...${SHA}`);
const rangedNotes = releaseCall(ranged.calls).body.body;
assert.match(rangedNotes, /Desde: `deploy-2026-12-01-1000`/);
assert.match(rangedNotes, /PRs incluídos:/);
assert.match(rangedNotes, /#30 Primeiro/);
assert.match(rangedNotes, /#31 Outro/);
assert.doesNotMatch(rangedNotes, /#99/);

const sameMinute = routeDeploy({refs: ['deploy-2026-12-08-1917'], compareCommits: ['Merge pull request #31 from acme/branch\n\nTitulo do deploy']});
const sameMinuteResult = await markDeploy(envTag, {now: nowTag, fetchImpl: sameMinute.fetchImpl, log: () => {}, error: () => {}});
assert.equal(sameMinuteResult.tag, 'deploy-2026-12-08-1917-2');
assert.deepEqual(tagPosts(sameMinute.calls), ['refs/tags/deploy-2026-12-08-1917-2']);
assert.equal(sameMinute.calls.find(call => call.path.includes('/compare/')).path, `/repos/${REPO}/compare/deploy-2026-12-08-1917...${SHA}`);

const raced = routeDeploy({collide: ['deploy-2026-12-08-1917']});
const racedResult = await markDeploy(envTag, {now: nowTag, fetchImpl: raced.fetchImpl, log: () => {}, error: () => {}});
assert.equal(racedResult.code, 0);
assert.equal(racedResult.tag, 'deploy-2026-12-08-1917-2');
assert.deepEqual(tagPosts(raced.calls), ['refs/tags/deploy-2026-12-08-1917', 'refs/tags/deploy-2026-12-08-1917-2']);
assert.equal(raced.calls.some(call => call.method === 'PATCH' || call.method === 'DELETE'), false);

const tagDown = routeDeploy({tagStatus: 500, failureMessage: 'tag down'});
const tagDownIo = tagLogs();
const tagDownResult = await markDeploy(envTag, {now: nowTag, fetchImpl: tagDown.fetchImpl, log: tagDownIo.log, error: tagDownIo.error});
assert.equal(tagDownResult.code, 1);
assert.equal(tagPosts(tagDown.calls).length, 1);
assert.equal(releaseCall(tagDown.calls), undefined);
assert.match(tagDownIo.logs.err, /ao criar a tag/);
assert.equal(tagDownIo.logs.err.includes(TOKEN), false);

const badRef = routeDeploy({tagStatus: 422, failureMessage: 'Validation Failed'});
const badRefResult = await markDeploy(envTag, {now: nowTag, fetchImpl: badRef.fetchImpl, log: () => {}, error: () => {}});
assert.equal(badRefResult.code, 1);
assert.equal(tagPosts(badRef.calls).length, 1);
assert.equal(releaseCall(badRef.calls), undefined);

const wrongSha = routeDeploy({tagSha: OTHER});
const wrongShaResult = await markDeploy(envTag, {now: nowTag, fetchImpl: wrongSha.fetchImpl, log: () => {}, error: () => {}});
assert.equal(wrongShaResult.code, 1);
assert.equal(releaseCall(wrongSha.calls), undefined);
assert.equal(wrongSha.calls.some(call => call.method === 'PATCH' || call.method === 'DELETE'), false);

const releaseDown = routeDeploy({releaseStatus: 500});
const releaseDownIo = tagLogs();
const releaseDownResult = await markDeploy(envTag, {now: nowTag, fetchImpl: releaseDown.fetchImpl, log: releaseDownIo.log, error: releaseDownIo.error});
assert.equal(releaseDownResult.code, 1);
assert.deepEqual(tagPosts(releaseDown.calls), ['refs/tags/deploy-2026-12-08-1917']);
assert.match(releaseDownIo.logs.err, /A tag deploy-2026-12-08-1917 foi mantida/);
assert.equal(releaseDown.calls.some(call => call.method === 'DELETE'), false);

const releaseExists = routeDeploy({releaseStatus: 422});
const releaseExistsIo = tagLogs();
const releaseExistsResult = await markDeploy(envTag, {now: nowTag, fetchImpl: releaseExists.fetchImpl, log: releaseExistsIo.log, error: releaseExistsIo.error});
assert.equal(releaseExistsResult.code, 0);
assert.match(releaseExistsIo.logs.out, /ja existia/);
assert.equal(releaseExists.calls.filter(call => call.path.endsWith('/releases')).length, 1);

const listGap = routeDeploy({refs: ['deploy-2026-12-01-1000'], compareStatus: 500});
const listGapResult = await markDeploy(envTag, {now: nowTag, fetchImpl: listGap.fetchImpl, log: () => {}, error: () => {}});
assert.equal(listGapResult.code, 0);
assert.match(releaseCall(listGap.calls).body.body, /Não foi possível listar os PRs desde a tag anterior/);
assert.match(releaseCall(listGap.calls).body.body, /#31 Titulo do deploy/);

const unnamed = routeDeploy({commitMessage: 'push direto'});
const unnamedResult = await markDeploy(envTag, {now: nowTag, fetchImpl: unnamed.fetchImpl, log: () => {}, error: () => {}});
assert.equal(unnamedResult.code, 0);
assert.match(releaseCall(unnamed.calls).body.body, /Não havia tag `deploy-\*` anterior/);
assert.match(releaseCall(unnamed.calls).body.body, /O PR deste deploy não foi identificado/);

const many = Array.from({length: 51}, (_, index) => `Mudanca ${index + 1} (#${index + 1})`);
const truncated = routeDeploy({refs: ['deploy-2026-12-01-0900'], compareCommits: many, compareTotal: 400});
const truncatedResult = await markDeploy(envTag, {now: nowTag, fetchImpl: truncated.fetchImpl, log: () => {}, error: () => {}});
assert.equal(truncatedResult.code, 0);
const truncatedNotes = releaseCall(truncated.calls).body.body;
assert.equal(truncatedNotes.split('\n').filter(line => line.startsWith('- #')).length, 50);
assert.match(truncatedNotes, /lista pode estar incompleta/);
assert.doesNotMatch(truncatedNotes, /- #51 /);

const exhausted = routeDeploy({collide: candidateTagNames('2026-12-08-1917')});
const exhaustedIo = tagLogs();
const exhaustedResult = await markDeploy(envTag, {now: nowTag, fetchImpl: exhausted.fetchImpl, log: exhaustedIo.log, error: exhaustedIo.error});
assert.equal(exhaustedResult.code, 1);
assert.equal(tagPosts(exhausted.calls).length, candidates.length);
assert.equal(releaseCall(exhausted.calls), undefined);
assert.match(exhaustedIo.logs.err, /sem sobrescrever/);
assert.equal(exhausted.calls.some(call => call.method === 'PATCH' || call.method === 'DELETE'), false);

const fetched = [];
const noToken = await markDeploy({GITHUB_REPOSITORY: REPO, GITHUB_SHA: SHA}, {
  now: nowTag,
  fetchImpl: () => { fetched.push(true); throw new Error('nao deveria consultar'); },
  log: () => {},
  error: () => {}
});
assert.equal(noToken.code, 1);
assert.deepEqual(fetched, []);

async function live() {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || execFileSync('gh', ['auth', 'token'], {encoding: 'utf8'}).trim();
  const repository = 'DIPAULA-lab/compasso-app';
  const accepted = [
    ['45c00cd26e90bce310e37544daf3bd465ae4cee3', 29],
    ['562d4d09cfcc0d9717e20e7abf811094070142c7', 28],
    ['4cccff58cba9996a2adb9ba2a0356aa69eb5e39c', 27],
    ['bfbd4f9ffeabd10a3779a10305f637dd937f4d02', 26]
  ];
  const rejected = [
    'd5c9a4757d7acfbcee8b95fd76e71d63e1f12a48',
    '76bad8585a6a4f7320a296b954bb1c83c51393e8'
  ];
  for (const [sha, number] of accepted) {
    const found = await findMergedPullRequest({repository, sha, token, delaysMs: [0], log: () => {}});
    const listed = await findMergedPullRequest({repository, sha, token, delaysMs: [0], log: () => {}, methods: ['lista']});
    console.log(`aceito ${sha.slice(0, 7)} PR #${found.number} via ${found.via} [${found.trace.join(', ')}]; lista=#${listed.number}`);
    assert.equal(found.number, number);
    assert.equal(found.mergeCommitSha, sha);
    assert.equal(listed.number, number);
  }
  for (const sha of rejected) {
    const found = await findMergedPullRequest({repository, sha, token, delaysMs: [0], log: () => {}});
    console.log(`recusado ${sha.slice(0, 7)} [${(found.trace || []).join(', ')}]`);
    assert.equal(found.number, null);
    assert.ok(found.trace.includes('lista:miss'));
  }
}

if (process.argv.includes('--live')) await live();
console.log('OK: guard de merge, tag de deploy e o workflow nao republicam em tag.');
