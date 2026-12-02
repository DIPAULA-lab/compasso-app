// Publica em main só se o SHA for o merge_commit_sha de um PR já mergeado em main.
// GET /commits/{sha}/pulls, a busca por SHA e associatedPullRequests ficam vazios
// quando o merge é feito pela API (o objeto do PR continua correto). Push direto
// não tem esse merge_commit_sha e é recusado. Falha fechado se a lista não fechar.
// Push e workflow_dispatch usam o mesmo critério. O script não lê campos do evento
// de push (github.event.before, head_commit) nem GITHUB_REF: no disparo manual,
// GITHUB_SHA já é o commit da ref escolhida, e a ponta da main é relida na API.
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const API = 'https://api.github.com';
export const DEFAULT_DELAYS_MS = [0, 2000, 4000, 8000];
const METHODS = ['commits/pulls', 'mensagem', 'busca', 'lista'];

export function qualifies(pr, sha) {
  if (!pr?.merged_at || pr.base?.ref !== 'main') return false;
  const merge = String(pr.merge_commit_sha || '').toLowerCase();
  return /^[0-9a-f]{40}$/.test(merge) && merge === String(sha || '').toLowerCase();
}

export function hintNumbers(subject) {
  const line = String(subject || '').split('\n')[0];
  const numbers = [];
  const merge = line.match(/^Merge pull request #(\d+)\b/i);
  if (merge) numbers.push(Number(merge[1]));
  const squash = line.match(/\(#(\d+)\)\s*$/);
  if (squash) numbers.push(Number(squash[1]));
  return [...new Set(numbers.filter(number => Number.isInteger(number) && number > 0))];
}

function assertRepository(repository) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository || '')) throw new Error('Repositorio invalido.');
}

function assertSha(sha) {
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('SHA completo obrigatorio.');
}

function createClient({token, fetchImpl = globalThis.fetch, timeoutMs = 20000}) {
  if (!token) throw new Error('Falta GH_TOKEN.');
  return async function getJson(path, {soft404 = false} = {}) {
    let response;
    try {
      response = await fetchImpl(API + path, {
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'compasso-require-merged-pr',
          'X-GitHub-Api-Version': '2022-11-28'
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (error) {
      throw new Error(`Falha ao consultar o GitHub (${error.name || 'erro'}).`);
    }
    if (response.status === 404 && soft404) return null;
    if (!response.ok) throw new Error(`GitHub HTTP ${response.status} em ${path.split('?')[0]}`);
    try {
      return await response.json();
    } catch {
      throw new Error('Resposta invalida do GitHub.');
    }
  };
}

async function collectAssociated(getJson, repository, sha) {
  const all = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await getJson(`/repos/${repository}/commits/${sha}/pulls?per_page=100&page=${page}`);
    if (!Array.isArray(batch)) throw new Error('Resposta inesperada em commits/pulls.');
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

async function scanMerged(getJson, repository, sha, maxPages) {
  for (let page = 1; page <= maxPages; page++) {
    const batch = await getJson(`/repos/${repository}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=100&page=${page}`);
    if (!Array.isArray(batch)) throw new Error('Resposta inesperada ao listar pulls.');
    const hit = batch.find(pr => qualifies(pr, sha));
    if (hit) return hit;
    if (batch.length < 100) return null;
  }
  throw new Error('Lista de pulls mergeados incompleta.');
}

async function lookOnce({getJson, repository, sha, methods, maxPages}) {
  const trace = [];
  const finish = (pr, via) => ({
    number: pr.number,
    mergeCommitSha: String(pr.merge_commit_sha).toLowerCase(),
    via,
    trace: [...trace, `${via}:match`]
  });
  const enabled = name => methods.includes(name);

  if (enabled('commits/pulls')) {
    try {
      const hit = (await collectAssociated(getJson, repository, sha)).find(pr => qualifies(pr, sha));
      if (hit) return finish(hit, 'commits/pulls');
      trace.push('commits/pulls:miss');
    } catch {
      trace.push('commits/pulls:erro');
    }
  }

  if (enabled('mensagem')) {
    try {
      const commit = await getJson(`/repos/${repository}/commits/${sha}`, {soft404: true});
      let hit = null;
      for (const number of hintNumbers(commit?.commit?.message)) {
        const pr = await getJson(`/repos/${repository}/pulls/${number}`, {soft404: true});
        if (qualifies(pr, sha)) { hit = pr; break; }
      }
      if (hit) return finish(hit, 'mensagem');
      trace.push('mensagem:miss');
    } catch {
      trace.push('mensagem:erro');
    }
  }

  if (enabled('busca')) {
    try {
      const query = `repo:${repository} is:pr is:merged base:main ${sha}`;
      const data = await getJson(`/search/issues?q=${encodeURIComponent(query)}&per_page=10`);
      let hit = null;
      for (const item of (data?.items || []).slice(0, 10)) {
        const pr = await getJson(`/repos/${repository}/pulls/${item.number}`, {soft404: true});
        if (qualifies(pr, sha)) { hit = pr; break; }
      }
      if (hit) return finish(hit, 'busca');
      trace.push('busca:miss');
    } catch {
      trace.push('busca:erro');
    }
  }

  if (enabled('lista')) {
    const hit = await scanMerged(getJson, repository, sha, maxPages);
    if (hit) return finish(hit, 'lista');
    trace.push('lista:miss');
  }

  return {number: null, mergeCommitSha: null, via: null, trace};
}

export async function findMergedPullRequest(options) {
  const repository = options.repository;
  const sha = String(options.sha || '').toLowerCase();
  assertRepository(repository);
  assertSha(sha);
  const getJson = createClient(options);
  const methods = options.methods ?? METHODS;
  const delays = options.delaysMs ?? DEFAULT_DELAYS_MS;
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const log = options.log ?? console.log;
  const maxPages = options.maxPages ?? 50;
  let lastEmpty = null;
  let lastError = null;
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt] > 0) {
      log(`Publicacao ainda sem confirmacao do PR; nova tentativa em ${delays[attempt] / 1000}s.`);
      await sleep(delays[attempt]);
    }
    try {
      const found = await lookOnce({getJson, repository, sha, methods, maxPages});
      if (found.number) return found;
      lastEmpty = found;
      lastError = null;
    } catch (error) {
      lastError = error;
      lastEmpty = null;
    }
  }
  if (lastError) throw lastError;
  return lastEmpty ?? {number: null, mergeCommitSha: null, via: null, trace: []};
}

export async function enforceMergedPullRequest(env = process.env, options = {}) {
  const repository = env.GITHUB_REPOSITORY;
  const sha = String(env.GITHUB_SHA || '').toLowerCase();
  const token = env.GH_TOKEN || env.GITHUB_TOKEN;
  assertRepository(repository);
  assertSha(sha);
  if (!token) throw new Error('Falta GH_TOKEN.');
  const found = await findMergedPullRequest({repository, sha, token, ...options});
  if (!found?.number) {
    console.error('Publicacao exige merge de PR na main.');
    if (found?.trace?.length) console.error(found.trace.join(', '));
    return 1;
  }
  const getJson = createClient({token, fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs});
  const ref = await getJson(`/repos/${repository}/git/ref/heads/main`);
  const tip = String(ref?.object?.sha || '').toLowerCase();
  if (tip !== found.mergeCommitSha) {
    console.error('Execucao antiga: main ja avancou.');
    return 1;
  }
  console.log(`PR #${found.number} (${found.via}) confere com o commit na main.`);
  return 0;
}

export async function run(env = process.env, options = {}) {
  try {
    return await enforceMergedPullRequest(env, options);
  } catch (error) {
    console.error(error.message || 'Nao foi possivel confirmar o merge do PR na main.');
    return 1;
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invoked) {
  run(process.env).then(code => {
    process.exitCode = code;
  });
}
