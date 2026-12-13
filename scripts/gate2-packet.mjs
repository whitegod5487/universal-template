#!/usr/bin/env node
/**
 * Gate 2 Review Packet CLI（零依賴，TD-007）
 *
 * 將 docs/REVIEW_AGENTS.md §2（派工包規格）與 §4.1（統一回報 schema）
 * 從文件規範升級為可機器檢核的 CLI。
 *
 * 用法：
 *   node scripts/gate2-packet.mjs generate --agent <id> [--task TD-XXX] [--plan <path>]
 *       [--round <n>] [--previous-findings <ids>] [--main main]
 *       [--tests <text>] [--gate1 <text>] [--risks <text>]
 *       [--out-of-scope <text>] [--out <repo-relative .md>] [--json]
 *   node scripts/gate2-packet.mjs validate --file <path> [--strict] [--kind packet|report] [--json]
 *   node scripts/gate2-packet.mjs --help
 *
 * 設計原則：
 * - 只讀租約與 git，不修改工作區（除明確 --out，且限 repo 內 .md）。
 * - 禁止虛構：未提供之測試／Gate 1 內容會寫入 PENDING 標記，validate 必定失敗。
 * - 密鑰、Token、PII 與原始 patch 一律拒絕；連結僅允許 repo 相對路徑或本 repo GitHub PR／Issue／Commit。
 */

import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { redactSecret } from './leader-ui.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');

const SAFE_SHA_RE = /^[0-9a-f]{40}$/;
const SHORT_SHA_RE = /^[0-9a-f]{7,40}$/;
const SAFE_TASK_RE = /^TD-\d{3,}$/;
const SAFE_AGENT_RE = /^[a-zA-Z0-9._-]+$/;
const SAFE_REF_RE = /^[a-zA-Z0-9._/-]+$/;
const SAFE_PATH_RE = /^[a-zA-Z0-9._/ -]+$/;
const ROLE_RE = /^(security|conflict-regression|goal-anti-drift)$/;
const VERDICT_RE = /^(APPROVE|BLOCK)$/;
const SEVERITY_RE = /^[A-E]$/;
const MAX_PACKET_BYTES = 256 * 1024;
const PENDING = 'PENDING';
const OUT_DENY_SEGMENTS = new Set([
  '.git',
  '.agent-locks',
  'node_modules',
  'data',
  'backups',
  'dist',
  'build',
  'coverage',
]);

export const REQUIRED_PACKET_FIELDS = [
  'task',
  'plan',
  'branch',
  'base_sha',
  'head_sha',
  'reviewed_sha',
  'owned_paths',
  'out_of_scope',
];

export const REQUIRED_SECTIONS = [
  '## Diff Stat',
  '## Changed Files',
  '## Test Evidence',
  '## Gate 1 Report',
  '## Security Contact Points / Known Risks',
];

const HEADER_FIELD_RE = /^- ([a-z_]+):\s*(.*)$/;
const EXTERNAL_LIKE_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|www\.)/i;

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

let cachedRepoSlug;

function repoGithubUrlRegex() {
  if (cachedRepoSlug === undefined) {
    try {
      const remote = execFileSync('git', ['config', '--get', 'remote.origin.url'], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        shell: false,
      }).trim();
      const match = /github\.com[/:]([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?$/.exec(remote);
      cachedRepoSlug = match ? `${match[1]}/${match[2]}` : null;
    } catch {
      cachedRepoSlug = null;
    }
  }
  if (!cachedRepoSlug) return null;
  const [owner, repo] = cachedRepoSlug.split('/');
  return new RegExp(
    `^https://github\\.com/${escapeRegExp(owner)}/${escapeRegExp(repo)}/(pull|issues|commit)/[A-Za-z0-9._-]+$`,
  );
}

function fail(code, message) {
  return Object.assign(new Error(message), { code });
}

export function validateTaskId(task) {
  if (!SAFE_TASK_RE.test(String(task || ''))) throw fail('BAD_TASK', `無效的任務編號：${task}`);
  return String(task);
}

export function validateSha(sha, { strict = true } = {}) {
  const text = String(sha || '');
  const re = strict ? SAFE_SHA_RE : SHORT_SHA_RE;
  if (!re.test(text)) throw fail('BAD_SHA', `無效的 SHA（需 40 碼小寫十六進位）：${text}`);
  return text;
}

function validateRef(ref) {
  const text = String(ref || '');
  if (!SAFE_REF_RE.test(text) || text.startsWith('-') || text.includes('..')) {
    throw fail('BAD_REF', `無效的 git ref：${text}`);
  }
  return text;
}

function validatePath(p) {
  const text = String(p || '');
  if (!text || isAbsolute(text) || text.includes('..') || !SAFE_PATH_RE.test(text)) {
    throw fail('BAD_PATH', `無效的路徑：${text}`);
  }
  return text;
}

/** 將多行區塊中的清單項目轉義，避免偽造派工包標頭欄位。 */
function quoteBlock(text) {
  return redactSecret(text).replace(/^(- |#{1,6} |```)/gm, '\\$1');
}

export function buildPacket(input = {}) {
  const task = validateTaskId(input.task);
  const branch = validateRef(input.branch);
  const baseSha = validateSha(input.baseSha);
  const headSha = validateSha(input.headSha);
  const reviewedSha = validateSha(input.reviewedSha || headSha);
  const ownedPaths = Array.isArray(input.ownedPaths) ? input.ownedPaths.map(validatePath) : [];
  if (ownedPaths.length === 0) throw fail('BAD_OWNED_PATHS', 'owned_paths 不可為空');
  const outOfScope = String(input.outOfScope || '').trim();
  if (!outOfScope) throw fail('BAD_OUT_OF_SCOPE', 'out_of_scope 不可為空');
  if (/[\r\n]/.test(outOfScope)) throw fail('BAD_OUT_OF_SCOPE', 'out_of_scope 不可含換行');
  const plan = String(input.plan || 'none').trim();
  if (!plan || /[\r\n]/.test(plan)) throw fail('BAD_PLAN', 'plan 不可為空或含換行');

  const round = Number.parseInt(String(input.round ?? '1'), 10);
  if (!Number.isInteger(round) || round < 1) throw fail('BAD_ROUND', `無效的 round：${input.round}`);
  const previousFindings = String(input.previousFindings || (round > 1 ? '' : 'none')).trim();
  if (round > 1 && !previousFindings) {
    throw fail('MISSING_PREVIOUS_FINDINGS', 'round > 1 時必須提供前次 finding ID');
  }
  if (/[\r\n]/.test(previousFindings)) throw fail('BAD_PREVIOUS_FINDINGS', 'previous_findings 不可含換行');

  const diffStat = String(input.diffStat || '').trim() || `${PENDING}：請貼 git diff --stat <base>...<head>`;
  const changedFiles = String(input.changedFiles || '').trim() || `${PENDING}：請貼 git diff --name-status`;
  const tests = String(input.tests || '').trim() || `${PENDING}：請貼實際執行指令與結果`;
  const gate1 = String(input.gate1 || '').trim() || `${PENDING}：請貼 Gate 1 自審摘要`;
  const risks = String(input.risks || '').trim() || `${PENDING}：請列出安全觸點與已知風險`;

  return [
    `# Gate 2 Review Packet — ${task}`,
    '',
    `- task: ${task}`,
    `- plan: ${plan}`,
    `- branch: ${branch}`,
    `- base_sha: ${baseSha}`,
    `- head_sha: ${headSha}`,
    `- reviewed_sha: ${reviewedSha}`,
    `- round: ${round}`,
    `- previous_findings: ${previousFindings}`,
    `- owned_paths: ${ownedPaths.join(', ')}`,
    `- out_of_scope: ${redactSecret(outOfScope)}`,
    '',
    '## Diff Stat',
    '',
    '```text',
    quoteBlock(diffStat),
    '```',
    '',
    '## Changed Files',
    '',
    '```text',
    quoteBlock(changedFiles),
    '```',
    '',
    '## Test Evidence',
    '',
    '```text',
    quoteBlock(tests),
    '```',
    '',
    '## Gate 1 Report',
    '',
    '```text',
    quoteBlock(gate1),
    '```',
    '',
    '## Security Contact Points / Known Risks',
    '',
    quoteBlock(risks),
    '',
  ].join('\n');
}

export function parsePacket(text) {
  const fields = {};
  const duplicates = [];
  const header = String(text).split(/\r?\n## /)[0];
  for (const line of header.split(/\r?\n/)) {
    const match = HEADER_FIELD_RE.exec(line);
    if (!match) continue;
    if (Object.prototype.hasOwnProperty.call(fields, match[1])) duplicates.push(match[1]);
    fields[match[1]] = match[2].trim();
  }
  Object.defineProperty(fields, '__duplicates', { value: duplicates, enumerable: false });
  return fields;
}

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  colon: ':',
  sol: '/',
  period: '.',
  commat: '@',
  quest: '?',
  equals: '=',
};

/** 解碼實體與反斜線轉義，避免 `javascript&#58;`、`https\\://` 之類繞過。 */
export function decodeEntities(text) {
  return String(text)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number.parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match)
    .replace(/\\([/:])/g, '$1');
}

function collectLinks(text, { includeBare }) {
  const links = new Set();
  const push = (value) => {
    if (value) links.add(value);
  };
  for (const match of String(text).matchAll(/\]\(\s*<?([^)>\s]+)>?\s*\)/g)) push(match[1]);
  for (const match of String(text).matchAll(/^\[[^\]]+\]:\s*(\S+)\s*$/gm)) push(match[1]);
  for (const match of String(text).matchAll(/href\s*=\s*["']?([^"'\s>]+)["']?/gi)) push(match[1]);
  for (const match of String(text).matchAll(/<((?:[a-z][a-z0-9+.-]*:)[^>\s]+)>/gi)) push(match[1]);
  if (includeBare) {
    for (const match of String(text).matchAll(/https?:\/\/[^\s<>"'`)\]]+/gi)) push(match[0]);
    for (const match of String(text).matchAll(/(?:^|[\s(="'`])(\/\/[^\s<>"'`)\]]+)/g)) push(match[1]);
    for (const match of String(text).matchAll(/www\.[^\s<>"'`)\]]+/gi)) push(match[0]);
    for (const match of String(text).matchAll(/\b(?:javascript|data|vbscript|file|mailto)\s*:/gi)) push(match[0]);
  }
  return [...links];
}

function checkLinks(text, errors) {
  const source = String(text);
  const fences = source.match(/```[\s\S]*?```/g) || [];
  const unfenced = decodeEntities(source.replace(/```[\s\S]*?```/g, ''));
  // fence 內僅檢核 markdown／autolink，避免測試證據中的一般網址誤判；fence 外則全域掃描。
  const candidates = [
    ...collectLinks(unfenced, { includeBare: true }),
    ...collectLinks(decodeEntities(fences.join('\n')), { includeBare: false }),
  ];
  const seen = new Set();
  for (const raw of candidates) {
    const link = raw
      .replace(/^<|>$/g, '')
      .replace(/[.,;!?]+$/, '');
    if (!link || seen.has(link)) continue;
    seen.add(link);
    if (!EXTERNAL_LIKE_RE.test(link)) continue; // 僅沒有 scheme、// 或 www. 者視為 repo 相對路徑
    const allowed = repoGithubUrlRegex();
    if (!allowed || !allowed.test(link)) {
      errors.push(`禁止外部連結（僅允許本 repo 相對路徑或本 repo GitHub PR／Issue／Commit）：${link}`);
    }
  }
}

function checkCommonHygiene(text, errors) {
  if (Buffer.byteLength(text, 'utf8') > MAX_PACKET_BYTES) {
    errors.push(`內容超過 ${MAX_PACKET_BYTES} bytes 上限`);
  }
  if (/^diff --git /m.test(text)) {
    errors.push('禁止貼入原始 patch（偵測到 diff --git）');
  }
  if (redactSecret(text) !== text) {
    errors.push('偵測到疑似密鑰／Token／密碼特徵，請先脫敏');
  }
}

export function validatePacket(text, { strict = true } = {}) {
  const errors = [];
  const source = String(text ?? '');
  checkCommonHygiene(source, errors);

  const fields = parsePacket(source);
  if (fields.__duplicates.length > 0) {
    errors.push(`標頭欄位重複：${[...new Set(fields.__duplicates)].join(', ')}`);
  }
  for (const name of REQUIRED_PACKET_FIELDS) {
    const value = fields[name];
    if (!value) {
      errors.push(`缺少必填欄位：${name}`);
      continue;
    }
    if (value.startsWith(PENDING)) errors.push(`欄位 ${name} 仍為 PENDING，禁止虛構或預填`);
  }
  if (/\bPENDING\b/.test(source)) {
    errors.push('派工包仍含 PENDING 標記：請補實際測試／Gate 1 證據後再送審');
  }

  if (fields.task && !SAFE_TASK_RE.test(fields.task)) errors.push(`task 格式錯誤：${fields.task}`);
  if (fields.branch && (!SAFE_REF_RE.test(fields.branch) || fields.branch.startsWith('-'))) {
    errors.push(`branch 格式錯誤：${fields.branch}`);
  }
  for (const name of ['base_sha', 'head_sha', 'reviewed_sha']) {
    if (!fields[name]) continue;
    const re = strict ? SAFE_SHA_RE : SHORT_SHA_RE;
    if (!re.test(fields[name])) errors.push(`${name} 需為 ${strict ? '40' : '7–40'} 碼小寫十六進位：${fields[name]}`);
  }
  if (fields.owned_paths) {
    for (const p of fields.owned_paths.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!SAFE_PATH_RE.test(p) || p.includes('..') || isAbsolute(p)) errors.push(`owned_paths 含無效路徑：${p}`);
    }
  }
  for (const section of REQUIRED_SECTIONS) {
    if (!source.includes(section)) errors.push(`缺少必要章節：${section}`);
  }
  const round = Number.parseInt(fields.round || '1', 10);
  if (Number.isInteger(round) && round > 1 && (!fields.previous_findings || fields.previous_findings === 'none')) {
    errors.push('重審派工包必須附前次 finding ID（previous_findings 不可為 none）');
  }
  checkLinks(source, errors);
  return { ok: errors.length === 0, fields, errors };
}

export function validateReviewReport(text) {
  const errors = [];
  const source = String(text ?? '');
  checkCommonHygiene(source, errors);

  const fields = {};
  for (const line of source.split(/\r?\n/)) {
    const match = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (match) fields[match[1]] = match[2].trim();
  }
  if (!fields.role || !ROLE_RE.test(fields.role)) errors.push('role 必須為 security／conflict-regression／goal-anti-drift');
  if (!fields.verdict || !VERDICT_RE.test(fields.verdict)) errors.push('verdict 必須為 APPROVE 或 BLOCK');
  if (!fields.evidence) errors.push('缺少 evidence');
  if (!fields.unresolved) errors.push('缺少 unresolved（無則填 none）');
  if (!fields.reviewed_sha) errors.push('缺少 reviewed_sha');
  else if (!SAFE_SHA_RE.test(fields.reviewed_sha)) errors.push(`reviewed_sha 需為 40 碼：${fields.reviewed_sha}`);

  const findingsMatch = /^findings:\s*(.*)$/m.exec(source);
  let trimmedFindings = '';
  if (!findingsMatch) {
    errors.push('缺少 findings 區塊（無 finding 請填 none）');
  } else if (findingsMatch[1].trim()) {
    trimmedFindings = findingsMatch[1].trim();
  } else {
    const rest = source.slice(findingsMatch.index + findingsMatch[0].length);
    trimmedFindings = (rest.split(/\n\s*\n/)[0] || '').trim();
    if (!trimmedFindings) errors.push('缺少 findings 區塊（無 finding 請填 none）');
  }
  if (trimmedFindings && trimmedFindings !== 'none') {
    const ids = [...trimmedFindings.matchAll(/^\s*-?\s*id:\s*([A-Za-z0-9_-]+)/gm)].map((m) => m[1]);
    if (ids.length === 0) errors.push('findings 區塊需包含至少一筆 id');
    const severities = [...trimmedFindings.matchAll(/severity:\s*([A-Za-z])/g)].map((m) => m[1]);
    for (const sev of severities) {
      if (!SEVERITY_RE.test(sev)) errors.push(`findings 含無效 severity：${sev}`);
    }
    if (severities.length !== ids.length) errors.push('每筆 finding 必須同時具備 id 與 severity');
  }
  const securityFinding = /security[-_]?finding["']?\s*[:：]\s*["']?(?:yes|true|1)\b/i.test(source);
  const reducedReview = /reduced[-_]?review["']?\s*[:：]\s*["']?(?:yes|true|1)\b/i.test(source);
  if (securityFinding && reducedReview) {
    errors.push('SECURITY 類 finding 不得適用縮減重審（需三方全量重審）');
  }
  checkLinks(source, errors);
  return { ok: errors.length === 0, fields, errors };
}

export function detectKind(text) {
  const source = String(text);
  return /^role:\s*/m.test(source) && !/^## Diff Stat/m.test(source) ? 'report' : 'packet';
}

export function validateContent(text, options = {}) {
  const kind = options.kind || detectKind(text);
  if (kind !== 'packet' && kind !== 'report') {
    return { ok: false, kind: null, fields: {}, errors: [`未知的 kind：${kind}`] };
  }
  const result = kind === 'report' ? validateReviewReport(text) : validatePacket(text, options);
  return { ...result, kind };
}

export function resolveLeaseRoot() {
  try {
    const commonDir = execFileSync('git', ['rev-parse', '--git-common-dir'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      shell: false,
    }).trim();
    const absolute = isAbsolute(commonDir) ? commonDir : resolve(REPO_ROOT, commonDir);
    return dirname(absolute);
  } catch {
    return REPO_ROOT;
  }
}

export function readLease(agentId) {
  if (!SAFE_AGENT_RE.test(String(agentId || ''))) throw fail('BAD_AGENT', `無效的 agent id：${agentId}`);
  const leaseRoot = resolveLeaseRoot();
  const path = resolve(leaseRoot, '.agent-locks', `${agentId}.json`);
  if (!existsSync(path)) {
    throw fail('LEASE_NOT_FOUND', `找不到租約：${relative(leaseRoot, path).replace(/\\/g, '/')}`);
  }
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function resolveSafeOutPath(out) {
  const target = resolve(process.cwd(), out);
  if (!/\.md$/i.test(target)) throw fail('BAD_OUT', '--out 僅允許 .md 檔');
  const rel = relative(REPO_ROOT, target);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
    throw fail('BAD_OUT', '--out 必須位於 repo 內（避免任意路徑覆寫）');
  }
  const firstSegment = rel.split(/[\\/]/)[0];
  if (OUT_DENY_SEGMENTS.has(firstSegment.toLowerCase())) {
    throw fail('BAD_OUT', `--out 不可寫入 ${firstSegment}/（紅線或 Git 中繼資料）`);
  }
  const dir = dirname(target);
  if (existsSync(dir)) {
    const realRoot = realpathSync(REPO_ROOT);
    const realDir = realpathSync(dir);
    const realRel = relative(realRoot, realDir);
    if (realRel.startsWith('..') || isAbsolute(realRel)) {
      throw fail('BAD_OUT', '--out 目錄經 symlink 指向 repo 外');
    }
  }
  if (existsSync(target)) {
    if (lstatSync(target).isSymbolicLink()) throw fail('BAD_OUT', '--out 不可為 symlink');
    const head = readFileSync(target, 'utf8').slice(0, 64);
    if (!head.startsWith('# Gate 2 Review Packet')) {
      throw fail('BAD_OUT', '--out 目標已存在且非派工包，拒絕覆寫');
    }
  }
  return target;
}

function git(args) {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', shell: false }).trim();
}

export function generatePacket({
  agentId,
  task,
  plan,
  round = 1,
  previousFindings,
  main = 'main',
  tests,
  gate1,
  risks,
  outOfScope,
} = {}) {
  const lease = readLease(agentId);
  const mainRef = validateRef(main);
  let baseSha;
  try {
    baseSha = git(['rev-parse', '--verify', `origin/${mainRef}`]);
  } catch {
    baseSha = git(['rev-parse', '--verify', mainRef]);
  }
  const headSha = git(['rev-parse', 'HEAD']);
  let diffStat = '';
  let changedFiles = '';
  try {
    diffStat = git(['diff', '--stat', `${baseSha}...${headSha}`]);
    changedFiles = git(['diff', '--name-status', `${baseSha}...${headSha}`]);
  } catch {
    diffStat = `${PENDING}：無法取得 diff stat`;
    changedFiles = `${PENDING}：無法取得 changed files`;
  }
  return buildPacket({
    task: task || lease.task,
    plan: plan || 'none',
    branch: lease.branch,
    baseSha,
    headSha,
    reviewedSha: headSha,
    ownedPaths: lease.ownedPaths || lease.scopes || [],
    outOfScope: outOfScope || '',
    diffStat: diffStat || '(no changes)',
    changedFiles: changedFiles || '(no changes)',
    tests,
    gate1,
    risks,
    round,
    previousFindings,
  });
}

export function parseArgs(argv) {
  const opts = { command: null, round: 1, main: 'main', json: false, strict: true };
  const args = [...argv];
  if (args[0] && !args[0].startsWith('-')) opts.command = args.shift();
  const takeValue = (flag) => {
    const value = args.shift();
    if (value === undefined) throw fail('BAD_ARGS', `${flag} 需要值`);
    return value;
  };
  while (args.length > 0) {
    const arg = args.shift();
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--no-strict') opts.strict = false;
    else if (arg === '--agent') opts.agentId = takeValue(arg);
    else if (arg === '--main') opts.main = takeValue(arg);
    else if (arg === '--task') opts.task = takeValue(arg);
    else if (arg === '--plan') opts.plan = takeValue(arg);
    else if (arg === '--round') opts.round = Number.parseInt(takeValue(arg), 10);
    else if (arg === '--previous-findings') opts.previousFindings = takeValue(arg);
    else if (arg === '--tests') opts.tests = takeValue(arg);
    else if (arg === '--gate1') opts.gate1 = takeValue(arg);
    else if (arg === '--risks') opts.risks = takeValue(arg);
    else if (arg === '--out-of-scope') opts.outOfScope = takeValue(arg);
    else if (arg === '--out') opts.out = takeValue(arg);
    else if (arg === '--file') opts.file = takeValue(arg);
    else if (arg === '--kind') opts.kind = takeValue(arg);
    else if (arg.startsWith('-')) throw fail('BAD_ARGS', `未知參數：${arg}`);
  }
  return opts;
}

function usage() {
  return [
    'Gate 2 Review Packet CLI（TD-007）— 零依賴',
    '',
    '用法：',
    '  node scripts/gate2-packet.mjs generate --agent <id> [--task TD-XXX] [--plan <path>]',
    '    [--round <n>] [--previous-findings <ids>] [--main main]',
    '    [--tests <text>] [--gate1 <text>] [--risks <text>]',
    '    [--out-of-scope <text>] [--out <repo-relative .md>] [--json]',
    '  node scripts/gate2-packet.mjs validate --file <path> [--kind packet|report] [--no-strict] [--json]',
    '',
    '安全：',
    '  - 不寫入任何檔案（除非明確 --out；僅允許 repo 內 .md，且拒絕紅線目錄與非派工包覆寫）。',
    '  - 派工包／報告若含密鑰、原始 patch 或外部連結，validate 一律失敗。',
    '  - 未提供測試／Gate 1 內容會標記 PENDING，禁止虛構通過。',
  ].join('\n');
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${redactSecret(error.message)}\n`);
    process.exitCode = 2;
    return;
  }
  if (opts.help || !opts.command) {
    process.stdout.write(`${usage()}\n`);
    process.exitCode = opts.help ? 0 : 2;
    return;
  }
  if (opts.command === 'generate') {
    try {
      const outPath = opts.out ? resolveSafeOutPath(opts.out) : null;
      const packet = generatePacket(opts);
      if (outPath) {
        writeFileSync(outPath, packet, 'utf8');
        process.stdout.write(`[gate2-packet] WROTE ${opts.out}\n`);
      } else {
        process.stdout.write(packet);
      }
      process.exitCode = 0;
    } catch (error) {
      process.stderr.write(`[gate2-packet] ERROR (${error.code || 'GENERATE_FAILED'}): ${redactSecret(error.message)}\n`);
      process.exitCode = 2;
    }
    return;
  }
  if (opts.command === 'validate') {
    if (!opts.file) {
      process.stderr.write('[gate2-packet] ERROR (BAD_ARGS): 需要 --file <path>\n');
      process.exitCode = 2;
      return;
    }
    try {
      const filePath = resolve(process.cwd(), opts.file);
      if (statSync(filePath).size > MAX_PACKET_BYTES) {
        throw fail('FILE_TOO_LARGE', `檔案超過 ${MAX_PACKET_BYTES} bytes 上限`);
      }
      const source = readFileSync(filePath, 'utf8');
      const result = validateContent(source, { strict: opts.strict, kind: opts.kind });
      if (opts.json) {
        process.stdout.write(
          `${JSON.stringify({ ok: result.ok, kind: result.kind, errors: result.errors }, null, 2)}\n`,
        );
      } else if (result.ok) {
        process.stdout.write(`[gate2-packet] VALID kind=${result.kind}\n`);
      } else {
        for (const error of result.errors) process.stderr.write(`[gate2-packet] ERROR: ${redactSecret(error)}\n`);
      }
      process.exitCode = result.ok ? 0 : 1;
    } catch (error) {
      process.stderr.write(`[gate2-packet] ERROR (${error.code || 'READ_FAILED'}): ${redactSecret(error.message)}\n`);
      process.exitCode = 2;
    }
    return;
  }
  process.stderr.write(`[gate2-packet] ERROR (BAD_COMMAND): 未知子指令：${opts.command}\n`);
  process.exitCode = 2;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
