import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {hintNumbers, qualifies, findMergedPullRequest, run, DEFAULT_DELAYS_MS} from './require-merged-pr.mjs';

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
const production = jobBlock('production');
const productionIf = "(github.event_name == 'push' || github.event_name == 'workflow_dispatch') && github.ref == 'refs/heads/main'";
const previewIf = "github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name == github.repository && vars.COMPASSO_ENABLE_PREVIEWS == 'true'";
assert.equal(ifLine(production), productionIf);
assert.equal(ifLine(preview), previewIf);
assert.equal(ifLine(verify), '');
assert.match(workflow, /on:\n  push:\n    branches: \['\*\*'\]\n  pull_request:\n    branches: \[main\]\n  workflow_dispatch:\n/);
assert.deepEqual(workflow.split('\n').filter(line => line.includes('workflow_dispatch')).map(line => line.trim()), [
  'workflow_dispatch:',
  `if: ${productionIf}`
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
const guardCode = guardSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
assert.doesNotMatch(guardCode, /head_commit|event\.before|github\.event|GITHUB_EVENT_NAME|GITHUB_REF\b/);
assert.match(guardSource, /git\/ref\/heads\/main/);
assert.match(guardSource, /env\.GITHUB_SHA/);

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
console.log('OK: guard de merge exige PR mergeado em main e cobre o indice vazio da API.');
