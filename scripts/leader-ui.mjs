#!/usr/bin/env node
/**
 * Leader UI — zero-dependency local TUI (TD-014).
 *
 * Developer 輸入需求／指令，Leader 以固定高信噪比模板輸出。
 * - 不開 TCP 埠、不常駐、不引入第三方依賴。
 * - API Key 僅接受環境變數或 stdin；禁止命令列參數，永不落地、永不輸出。
 * - 預設不連網；本 MVP 不含任何外部 API 呼叫。
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..');
const DEFAULT_KEY_ENV = 'LEADER_UI_API_KEY';
const KEY_ENV_RE = /^[A-Z0-9_]+$/;
const REDACTED = '[REDACTED]';
const SECRET_PATTERNS = [
  /\bBearer\s+[A-Za-z0-9._~+/-]{8,}/g,
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{8,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{8,}/g,
  /\bAKIA[0-9A-Z]{12,}/g,
  /\bxox[baprs]-[A-Za-z0-9-]{8,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:api[_-]?key|token|secret|password)\s*[=:]\s*[^\s"']{6,}/gi,
];

const REPORT_REQUIRED = [
  '## 里程碑摘要',
  '- 目前狀態：',
  '- 進行中任務：',
  '- 需要 Developer 決策：',
  '- 風險與阻塞：',
  '- Gate 2／Gate 3 請求：',
  '- 下一步：',
];

const DRY_RUN_ACTIONS = new Set(['create', 'checkpoint', 'verify-scope', 'cleanup', 'gc']);

export function redactSecret(text, secret = '') {
  let output = String(text);
  if (secret) {
    output = output.split(secret).join(REDACTED);
  }
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, REDACTED);
  }
  return output;
}

export class SafeWriter {
  constructor(write, secret = '') {
    this.write = write;
    this.secret = secret;
  }

  line(text = '') {
    this.write(`${redactSecret(text, this.secret)}\n`);
  }
}

export function validateKeyEnvName(name) {
  if (typeof name !== 'string' || !KEY_ENV_RE.test(name)) {
    throw new Error('無效的 --key-env 名稱（僅允許 A-Z、0-9、_）');
  }
  return name;
}

export function resolveApiKey({ env = process.env, keyEnv = DEFAULT_KEY_ENV, keyStdin = '' } = {}) {
  const name = validateKeyEnvName(keyEnv);
  const fromStdin = String(keyStdin || '').split(/\r?\n/, 1)[0].trim();
  if (fromStdin) {
    return fromStdin;
  }
  const value = env && typeof env[name] === 'string' ? env[name].trim() : '';
  return value;
}

export function validateReport(text) {
  const body = String(text || '');
  const errors = [];
  if (body.length > 64 * 1024) {
    errors.push('報告超過 64KB 上限');
  }
  if (redactSecret(body) !== body) {
    errors.push('報告含疑似密鑰或 Token，請先脫敏');
  }
  for (const anchor of REPORT_REQUIRED) {
    if (!body.includes(anchor)) {
      errors.push(`缺少必要欄位：${anchor}`);
    }
  }
  if (body.includes('diff --git')) {
    errors.push('禁止在 Leader 報告中貼入原始 diff');
  }
  if (body.split(/\r?\n/).length > 200) {
    errors.push('報告超過 200 行，請改為里程碑摘要');
  }
  if (body.split(/\r?\n/).some((line) => line.length > 4000)) {
    errors.push('報告含超長行，疑似原始日誌');
  }
  return { ok: errors.length === 0, errors };
}

export function summarizeStatus(status) {
  const leases = Array.isArray(status?.activeLeases) ? status.activeLeases : [];
  const conflicts = Array.isArray(status?.pairwiseConflicts)
    ? status.pairwiseConflicts.filter((entry) => entry.conflict)
    : [];
  const overlaps = Array.isArray(status?.scopeOverlaps) ? status.scopeOverlaps : [];
  const lines = [
    '## Leader 狀態摘要',
    `- 基準分支：${status?.mainBranch || 'main'}（base=${status?.baseRef || 'origin/main'}）`,
    `- 活躍租約：${leases.length}`,
  ];
  for (const lease of leases) {
    lines.push(
      `  - ${lease.agentId} [${lease.status}] task=${lease.task} branch=${lease.branch} paths=${(lease.ownedPaths || []).join(',') || '-'}`,
    );
  }
  lines.push(`- 宣告路徑重疊：${overlaps.length}`);
  lines.push(`- 交叉合併衝突：${conflicts.length}`);
  return { text: lines.join('\n'), leases, conflicts, overlaps };
}

export function renderLeaderReply(input) {
  const summary = String(input || '').trim().replace(/\s+/g, ' ').slice(0, 200) || '(未提供需求)';
  return [
    '## 里程碑摘要（TD-XXX / Wave N）',
    '- 目前狀態：已收到 Developer 輸入，等待 Leader 依 Cut & Dispatch 契約拆解。',
    `- 進行中任務：${summary}`,
    '- 需要 Developer 決策：無（若涉及架構／範圍變更，Leader 將另行升級）。',
    '- 風險與阻塞：無（本機 UI 不連網，僅作輸入／輸出適配）。',
    '- Gate 2／Gate 3 請求：尚未進入 Gate 2；不得繞過三份獨立審查。',
    '- 下一步：Leader 產生派工單；任何租約操作預設為 --dry-run。',
  ].join('\n');
}

export function renderHelp() {
  return [
    'Leader UI（TD-014）— 零依賴本機 TUI',
    '',
    '用法：',
    '  node scripts/leader-ui.mjs                 互動式 REPL（TTY）',
    '  node scripts/leader-ui.mjs --once --input <file|->  單次輸入並輸出 Leader 報告',
    '  node scripts/leader-ui.mjs --status        輸出目前租約與衝突摘要',
    '  node scripts/leader-ui.mjs --report <file> 驗證 Leader 報告格式',
    '  node scripts/leader-ui.mjs --dry-run <action> [--agent <id> --task TD-XXX --branch <ref>]',
    '  node scripts/leader-ui.mjs --prompt-key   啟動時隱藏輸入 API Key（需 TTY）',
    '  node scripts/leader-ui.mjs --help',
    '',
    'API Key：',
    '  - 僅接受環境變數（預設 LEADER_UI_API_KEY）、--prompt-key（需 TTY、隱藏輸入）或 --key-stdin。',
    '  - 禁止 --api-key（避免 shell history）；不會寫入任何檔案或日誌。',
    '  - 本 MVP 不連網；Key 僅用於輸出脫敏，不會被使用或傳送。',
  ].join('\n');
}

export function isShellCommand(line) {
  return /^(?:\$env:\w+\s*=|set(?:\s+\/p)?\s+\w+\s*=|setx\s+\w+(?:\s|$)|export\s+\w+\s*=)/i.test(
    String(line || '').trim(),
  );
}

export function promptHidden({ prompt = 'API Key: ', stdin = process.stdin, stdout = process.stdout } = {}) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) {
      reject(new Error('--prompt-key 需要 TTY；非互動環境請用環境變數或 --key-stdin'));
      return;
    }
    const rl = createInterface({ input: stdin, output: stdout, terminal: true });
    if (typeof rl._writeToOutput !== 'function') {
      rl.close();
      reject(new Error('目前 Node 版本不支援隱藏輸入；請改用環境變數或 --key-stdin'));
      return;
    }
    const original = rl._writeToOutput;
    rl._writeToOutput = () => {};
    stdout.write(prompt);
    rl.question('', (answer) => {
      rl._writeToOutput = original;
      rl.close();
      stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

export function parseArgs(argv) {
  for (const token of argv) {
    if (token === '--api-key' || token.startsWith('--api-key=')) {
      throw new Error('禁止以命令列傳入 API Key；請改用環境變數或 --key-stdin');
    }
  }
  const opts = { keyEnv: DEFAULT_KEY_ENV };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--status') opts.status = true;
    else if (arg === '--once') opts.once = true;
    else if (arg === '--key-stdin') opts.keyStdin = true;
    else if (arg === '--prompt-key') opts.promptKey = true;
    else if (arg === '--input' && argv[i + 1]) {
      opts.input = argv[i + 1];
      i += 1;
    } else if (arg === '--report' && argv[i + 1]) {
      opts.report = argv[i + 1];
      i += 1;
    } else if (arg === '--key-env' && argv[i + 1]) {
      opts.keyEnv = validateKeyEnvName(argv[i + 1]);
      i += 1;
    } else if (arg === '--dry-run' && argv[i + 1]) {
      opts.dryRun = argv[i + 1];
      i += 1;
    } else if (arg === '--agent' && argv[i + 1]) {
      opts.agent = argv[i + 1];
      i += 1;
    } else if (arg === '--task' && argv[i + 1]) {
      opts.task = argv[i + 1];
      i += 1;
    } else if (arg === '--branch' && argv[i + 1]) {
      opts.branch = argv[i + 1];
      i += 1;
    } else if (arg === '--api-key' || arg.startsWith('--api-key=')) {
      throw new Error('禁止以命令列傳入 API Key；請改用環境變數或 --key-stdin');
    } else if (arg.startsWith('-')) {
      throw new Error(`未知參數：${arg}`);
    }
  }
  return opts;
}

const SAFE_AGENT_RE = /^[A-Za-z0-9._-]+$/;
const SAFE_TASK_RE = /^TD-\d{3,}$/;
const SAFE_BRANCH_RE = /^[A-Za-z0-9._/-]+$/;

function assertDryRunValue(label, value, pattern) {
  if (!value) return value;
  if (!pattern.test(value) || value.startsWith('-') || value.includes('..')) {
    throw new Error(`dry-run 參數 ${label} 不合法`);
  }
  return value;
}

export function buildDryRunCommand({ action, agent, task, branch }) {
  if (!DRY_RUN_ACTIONS.has(action)) {
    throw new Error(`不允許的 dry-run action：${action}`);
  }
  const parts = ['node', 'scripts/worktree-manager.mjs', action];
  if (agent) parts.push('--agent', assertDryRunValue('agent', agent, SAFE_AGENT_RE));
  if (task) parts.push('--task', assertDryRunValue('task', task, SAFE_TASK_RE));
  if (branch) parts.push('--branch', assertDryRunValue('branch', branch, SAFE_BRANCH_RE));
  if (action === 'cleanup') parts.push('--delete-branch');
  return parts.join(' ');
}

export function sanitizeChildEnv(env = process.env) {
  const output = {};
  for (const [name, value] of Object.entries(env || {})) {
    if (/(_API_KEY|_TOKEN|_SECRET|PASSWORD)$/i.test(name)) continue;
    output[name] = value;
  }
  return output;
}

export function readStatus({ env = process.env } = {}) {
  const output = execFileSync(
    process.execPath,
    [resolve(REPO_ROOT, 'scripts', 'worktree-manager.mjs'), 'status', '--main', 'main', '--json'],
    { cwd: REPO_ROOT, encoding: 'utf8', env: sanitizeChildEnv(env) },
  );
  return JSON.parse(output);
}

export async function runRepl({
  stdin = process.stdin,
  stdout = process.stdout,
  secret = '',
  statusProvider = readStatus,
} = {}) {
  const rl = createInterface({ input: stdin, output: stdout, prompt: 'developer> ' });
  const writer = new SafeWriter((text) => stdout.write(text), secret);
  writer.line('Leader UI（TD-014）。輸入 /help 查看指令，/quit 離開。');
  rl.prompt();
  for await (const line of rl) {
    const input = line.trim();
    if (!input) {
      rl.prompt();
      continue;
    }
    if (input === '/quit' || input === '/exit') {
      rl.close();
      break;
    }
    if (input === '/help') {
      writer.line(renderHelp());
    } else if (input === '/status') {
      writer.line(summarizeStatus(statusProvider()).text);
    } else if (isShellCommand(input)) {
      writer.line('提示：請先在終端設定環境變數，再啟動 UI；REPL 內只接受 /help、/status、/quit 或需求文字。');
    } else {
      writer.line(renderLeaderReply(input));
    }
    rl.prompt();
  }
}

function readInputText(value) {
  if (value === '-') {
    return readFileSync(0, 'utf8');
  }
  return readFileSync(value, 'utf8');
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${redactSecret(error.message)}\n`);
    process.exitCode = 2;
    return;
  }
  const writer = new SafeWriter((text) => process.stdout.write(text));
  if (opts.promptKey && (opts.status || opts.report || opts.dryRun || opts.keyStdin)) {
    writer.line('KEY_ERROR: --prompt-key 不可與 --status／--report／--dry-run／--key-stdin 併用');
    process.exitCode = 2;
    return;
  }

  if (opts.help) {
    writer.line(renderHelp());
    return;
  }
  if (opts.report) {
    let reportText = '';
    try {
      reportText = readFileSync(opts.report, 'utf8');
    } catch (error) {
      writer.line(`REPORT_UNREADABLE: 無法讀取報告檔案 (${error.code || 'UNKNOWN'})`);
      process.exitCode = 1;
      return;
    }
    const result = validateReport(reportText);
    if (result.ok) {
      writer.line('REPORT_OK');
      return;
    }
    for (const message of result.errors) writer.line(`REPORT_INVALID: ${message}`);
    process.exitCode = 1;
    return;
  }
  if (opts.dryRun) {
    try {
      writer.line(
        `[dry-run] ${buildDryRunCommand({
          action: opts.dryRun,
          agent: opts.agent,
          task: opts.task,
          branch: opts.branch,
        })}`,
      );
    } catch (error) {
      writer.line(`[dry-run] 拒絕：${error.message}`);
      process.exitCode = 1;
    }
    return;
  }
  if (opts.status) {
    try {
      writer.line(summarizeStatus(readStatus()).text);
    } catch (error) {
      writer.line(`STATUS_ERROR: ${error.message}`);
      process.exitCode = 1;
    }
    return;
  }
  if (opts.once) {
    if (!opts.input) {
      writer.line('ONCE_ERROR: 需要 --input <file|->');
      process.exitCode = 2;
      return;
    }
    if (opts.keyStdin && opts.input === '-') {
      writer.line('ONCE_ERROR: --key-stdin 不可與 --input - 併用');
      process.exitCode = 2;
      return;
    }
    if (opts.promptKey && opts.input === '-') {
      writer.line('ONCE_ERROR: --prompt-key 不可與 --input - 併用');
      process.exitCode = 2;
      return;
    }
    let key = '';
    try {
      if (opts.promptKey) {
        if (!process.stdin.isTTY) throw new Error('--prompt-key 需要 TTY；請改用環境變數或 --key-stdin');
        key = await promptHidden();
      } else if (opts.keyStdin) {
        key = resolveApiKey({ env: process.env, keyEnv: opts.keyEnv, keyStdin: readFileSync(0, 'utf8') });
      } else {
        key = resolveApiKey({ env: process.env, keyEnv: opts.keyEnv });
      }
    } catch (error) {
      writer.line(`KEY_ERROR: ${error.message}`);
      process.exitCode = 2;
      return;
    }
    let input = '';
    try {
      input = readInputText(opts.input);
    } catch (error) {
      writer.line(`ONCE_ERROR: 無法讀取輸入檔案 (${error.code || 'UNKNOWN'})`);
      process.exitCode = 2;
      return;
    }
    writer.secret = key;
    writer.line(renderLeaderReply(input));
    return;
  }
  if (!process.stdin.isTTY) {
    writer.line('ERROR: 非 TTY 環境請使用 --once --input 或 --status。');
    process.exitCode = 2;
    return;
  }
  if (opts.keyStdin) {
    writer.line('ERROR: REPL 不支援 --key-stdin；請改用環境變數或 --once。');
    process.exitCode = 2;
    return;
  }
  let replKey = '';
  try {
    if (opts.promptKey) replKey = await promptHidden();
    else replKey = resolveApiKey({ env: process.env, keyEnv: opts.keyEnv });
  } catch (error) {
    writer.line(`KEY_ERROR: ${error.message}`);
    process.exitCode = 2;
    return;
  }
  runRepl({ stdin: process.stdin, stdout: process.stdout, secret: replKey }).catch((error) => {
    process.stderr.write(`${redactSecret(error.message, replKey)}\n`);
    process.exitCode = 1;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${redactSecret(error.message)}\n`);
    process.exitCode = 1;
  });
}
