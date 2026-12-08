// Depois de Producao Pages confirmar o deploy, cria a tag deploy-AAAA-MM-DD-HHMM
// no horário de Brasília, apontando para o commit publicado. Não reescreve tag
// existente: no mesmo minuto usa o sufixo -2, -3, … A falha daqui não publica
// de novo; o workflow ignora push de tags e o job usa continue-on-error.
import {appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {hintNumbers} from './require-merged-pr.mjs';

const API = 'https://api.github.com';
const ZONE = 'America/Sao_Paulo';
const MAX_SUFFIX = 20;
const MAX_PULLS = 50;
export const PRODUCTION_URL = 'https://compasso-dipaula.pages.dev';
const STAMP = /^\d{4}-\d{2}-\d{2}-\d{4}$/;
const DEPLOY_TAG = /^deploy-(\d{4}-\d{2}-\d{2}-\d{4})(?:-(\d+))?$/;

export function assertStamp(stamp) {
  if (!STAMP.test(stamp || '')) throw new Error('Stamp invalido.');
  const hour = Number(stamp.slice(-4, -2));
  const minute = Number(stamp.slice(-2));
  if (hour > 23 || minute > 59) throw new Error('Stamp invalido.');
}

export function formatDeployStamp(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const raw = type => parts.find(item => item.type === type)?.value || '';
  const stamp = `${raw('year')}-${raw('month').padStart(2, '0')}-${raw('day').padStart(2, '0')}-${raw('hour').padStart(2, '0')}${raw('minute').padStart(2, '0')}`;
  assertStamp(stamp);
  return stamp;
}

export function bareTag(name) {
  return String(name || '').replace(/^refs\/tags\//, '');
}

export function candidateTagNames(stamp) {
  assertStamp(stamp);
  const base = `deploy-${stamp}`;
  const names = [base];
  for (let suffix = 2; suffix <= MAX_SUFFIX; suffix++) names.push(`${base}-${suffix}`);
  return names;
}

export function nextAvailableTag(stamp, existing) {
  const taken = new Set((existing || []).map(bareTag));
  const name = candidateTagNames(stamp).find(item => !taken.has(item));
  if (!name) throw new Error('Nao foi possivel escolher um nome de tag sem sobrescrever.');
  return name;
}

export function previousDeployTag(names) {
  const parsed = [];
  for (const name of names || []) {
    const bare = bareTag(name);
    const match = bare.match(DEPLOY_TAG);
    if (!match) continue;
    const suffix = match[2] === undefined ? 0 : Number(match[2]);
    if (!Number.isInteger(suffix) || suffix < 0) continue;
    parsed.push({name: bare, stamp: match[1], suffix});
  }
  parsed.sort((a, b) => (a.stamp < b.stamp ? -1 : a.stamp > b.stamp ? 1 : a.suffix - b.suffix));
  return parsed.length ? parsed[parsed.length - 1].name : null;
}

export function pullFromCommitMessage(message) {
  const text = String(message || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const numbers = hintNumbers(text);
  if (numbers.length !== 1) return null;
  const number = numbers[0];
  const [subject, ...rest] = text.split('\n');
  if (/^Merge pull request #\d+\b/i.test(subject)) {
    const title = rest.map(line => line.trim()).find(Boolean) || '';
    return {number, title};
  }
  const squash = subject.match(/^(.*)\(#\d+\)\s*$/);
  if (squash) return {number, title: squash[1].trim()};
  return {number, title: ''};
}

export function pullsFromMessages(messages) {
  const seen = new Map();
  for (const message of messages || []) {
    const pull = pullFromCommitMessage(message);
    if (!pull || seen.has(pull.number)) continue;
    seen.set(pull.number, pull);
  }
  return [...seen.values()];
}

function formatPull(pull) {
  const title = String(pull.title || '').replace(/\s+/g, ' ').trim();
  return title ? `- #${pull.number} ${title}` : `- #${pull.number}`;
}

export function renderReleaseNotes({tag, sha, previous, pulls = [], deployPull = null, truncated = false, listFailed = false, deployLookupFailed = false}) {
  const lines = [
    'Publicação de produção do Compasso.',
    '',
    `- Tag: \`${tag}\``,
    `- Commit: \`${sha}\``,
    `- Produção: ${PRODUCTION_URL}`
  ];
  if (!previous) {
    lines.push('', 'Não havia tag `deploy-*` anterior.');
    if (deployPull) lines.push('', 'PR deste deploy:', formatPull(deployPull));
    else if (deployLookupFailed) lines.push('', 'Não foi possível identificar o PR deste deploy.');
    else lines.push('', 'O PR deste deploy não foi identificado.');
  } else {
    lines.push(`- Desde: \`${previous}\``);
    if (listFailed) {
      lines.push('', 'Não foi possível listar os PRs desde a tag anterior.');
      if (deployPull) lines.push('', 'PR deste deploy:', formatPull(deployPull));
    } else if (pulls.length) {
      lines.push('', 'PRs incluídos:');
      for (const pull of pulls) lines.push(formatPull(pull));
    } else if (deployPull) {
      lines.push('', 'Nenhum PR identificado entre a tag anterior e este commit.', '', 'PR deste deploy:', formatPull(deployPull));
    } else {
      lines.push('', 'Nenhum PR identificado entre a tag anterior e este commit.');
    }
    if (truncated) lines.push('', 'A comparação passou do limite da API; a lista pode estar incompleta.');
  }
  return `${lines.join('\n')}\n`;
}

export function shouldMarkDeploy({productionResult, eventName, ref}) {
  return productionResult === 'success'
    && (eventName === 'push' || eventName === 'workflow_dispatch')
    && ref === 'refs/heads/main';
}

// O workflow declara push.branches e push.tags-ignore. Push de tag não entra.
export function pushRefRunsWorkflow(ref) {
  return typeof ref === 'string' && ref.startsWith('refs/heads/');
}

export function summaryText({tag, sha}) {
  return `Tag de deploy: ${tag}\n\nCommit: ${sha}\n`;
}

function assertRepository(repository) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository || '')) throw new Error('Repositorio invalido.');
}

function assertSha(sha) {
  if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('SHA completo obrigatorio.');
}

function alreadyExists(data) {
  if (/already exists/i.test(String(data?.message || ''))) return true;
  const errors = Array.isArray(data?.errors) ? data.errors : [];
  return errors.some(item => item?.code === 'already_exists');
}

async function github(fetchImpl, token, path, {method = 'GET', body} = {}) {
  let response;
  try {
    response = await fetchImpl(API + path, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'compasso-tag-deploy',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? {'Content-Type': 'application/json'} : {})
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(20000)
    });
  } catch (error) {
    throw new Error(`Falha ao consultar o GitHub (${error.name || 'erro'}).`);
  }
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Resposta invalida do GitHub.');
    }
  }
  return {status: response.status, data, path: path.split('?')[0]};
}

function messagesFromCompare(data) {
  if (!data || !Array.isArray(data.commits)) throw new Error('Resposta inesperada ao comparar commits.');
  return {
    messages: data.commits.map(item => item?.commit?.message || ''),
    truncated: Number(data.total_commits) > data.commits.length
  };
}

async function markDeployOnce(env, options, log) {
  const repository = env.GITHUB_REPOSITORY;
  const sha = String(env.GITHUB_SHA || '').toLowerCase();
  const token = env.GH_TOKEN || env.GITHUB_TOKEN;
  assertRepository(repository);
  assertSha(sha);
  if (!token) throw new Error('Falta GH_TOKEN.');
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const stamp = formatDeployStamp(options.now ?? new Date());
  const listed = await github(fetchImpl, token, `/repos/${repository}/git/matching-refs/tags/deploy-`);
  if (listed.status !== 200 || !Array.isArray(listed.data)) {
    throw new Error(`GitHub HTTP ${listed.status} ao listar tags de deploy.`);
  }
  const existing = listed.data.map(item => item?.ref).filter(Boolean);
  const previous = previousDeployTag(existing);
  if (previous && !DEPLOY_TAG.test(previous)) throw new Error('Tag anterior inesperada.');

  const taken = existing.slice();
  let tag = null;
  for (let attempt = 0; attempt < candidateTagNames(stamp).length; attempt++) {
    const name = nextAvailableTag(stamp, taken);
    const created = await github(fetchImpl, token, `/repos/${repository}/git/refs`, {
      method: 'POST',
      body: {ref: `refs/tags/${name}`, sha}
    });
    if (created.status === 201 || created.status === 200) {
      const got = String(created.data?.object?.sha || '').toLowerCase();
      if (got !== sha) throw new Error('Tag criada com SHA inesperado.');
      tag = name;
      break;
    }
    if (created.status === 422 && alreadyExists(created.data)) {
      taken.push(name);
      continue;
    }
    throw new Error(`GitHub HTTP ${created.status} ao criar a tag.`);
  }
  if (!tag) throw new Error('Nao foi possivel criar a tag sem sobrescrever.');
  log(`Tag ${tag} aponta para ${sha}.`);

  let deployPull = null;
  let deployLookupFailed = false;
  try {
    const commit = await github(fetchImpl, token, `/repos/${repository}/commits/${sha}`);
    if (commit.status === 200) deployPull = pullFromCommitMessage(commit.data?.commit?.message);
    else deployLookupFailed = true;
  } catch {
    deployLookupFailed = true;
  }

  let pulls = [];
  let truncated = false;
  let listFailed = false;
  if (previous) {
    try {
      const compare = await github(fetchImpl, token, `/repos/${repository}/compare/${encodeURIComponent(previous)}...${sha}`);
      if (compare.status !== 200) listFailed = true;
      else {
        const parsed = messagesFromCompare(compare.data);
        const all = pullsFromMessages(parsed.messages);
        truncated = parsed.truncated || all.length > MAX_PULLS;
        pulls = all.slice(0, MAX_PULLS);
      }
    } catch {
      listFailed = true;
    }
  }

  const notes = renderReleaseNotes({tag, sha, previous, pulls, deployPull, truncated, listFailed, deployLookupFailed});
  const release = await github(fetchImpl, token, `/repos/${repository}/releases`, {
    method: 'POST',
    body: {
      tag_name: tag,
      target_commitish: sha,
      name: tag,
      body: notes,
      draft: false,
      prerelease: false,
      make_latest: false,
      generate_release_notes: false
    }
  });
  if (release.status !== 201 && release.status !== 200) {
    if (release.status === 422 && alreadyExists(release.data)) {
      log(`Release ${tag} ja existia; a tag nao foi reescrita.`);
      return {code: 0, tag, notes};
    }
    throw new Error(`Falha ao criar o Release (HTTP ${release.status}). A tag ${tag} foi mantida.`);
  }
  log(`Release ${tag} criado.`);
  return {code: 0, tag, notes};
}

export async function markDeploy(env = process.env, options = {}) {
  const error = options.error ?? console.error;
  try {
    const outcome = await markDeployOnce(env, options, options.log ?? console.log);
    if (outcome.code === 0 && env.GITHUB_STEP_SUMMARY) {
      try {
        appendFileSync(env.GITHUB_STEP_SUMMARY, summaryText(outcome));
      } catch {
        // O resumo do job é auxiliar. A tag e o Release já foram criados.
      }
    }
    return outcome;
  } catch (failure) {
    error(failure.message || 'Falha ao criar a tag de deploy.');
    return {code: 1, tag: null, notes: null};
  }
}

export async function run(env = process.env, options = {}) {
  try {
    const result = await markDeploy(env, options);
    return result.code;
  } catch (failure) {
    (options.error ?? console.error)(failure.message || 'Falha ao criar a tag de deploy.');
    return 1;
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invoked) {
  run(process.env).then(code => {
    process.exitCode = code;
  });
}
