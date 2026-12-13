/**
 * CI 安全紅線、高風險密鑰特徵、PR 標題與 changelog 歷史不可變守衛（零依賴）
 *
 * 用法：
 *   node scripts/ci-guard.mjs [--root <repoRoot>] [--base <git-ref>] [--pr-title <title> | --pr-title-env <ENV>]
 *     [--gate2-packet <path>] [--json]
 *
 * 檢查項目：
 *  1) 已追蹤／暫存紅線檔案攔截（.env、*.key、*.pem、*.db*、*.log、.agent-locks/、.worktree-env.json 等）。
 *  2) 高風險密鑰特徵掃描（私鑰 PEM 區塊、GitHub PAT、AWS Access Key、Slack Token 等）。
 *  3) 若指定 --base <git-ref>：驗證 changelog.md 自基準版首個版本標題起之歷史段落一字未改。
 *  4) 若指定 --pr-title / --pr-title-env：驗證 PR 標題必須以 TD-XXX 命名（例如 TD-005 或 TD-005: 摘要）。
 *  5) 若指定 --gate2-packet <path>：以 scripts/gate2-packet.mjs 驗證 Gate 2 派工包／審查報告 schema。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent } from './gate2-packet.mjs';
import { redactSecret } from './leader-ui.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(HERE, '..');
const SAFE_REF_RE = /^[a-zA-Z0-9._/-]+$/;
const SAFE_ENV_NAME_RE = /^[A-Z0-9_]+$/;
export const PR_TITLE_RE = /^TD-\d{3,}(?:\s*\/\s*TD-\d{3,})*(?:(?:\s*[:：\-—]\s*|\s+)\S.*)?$/;
const MAX_SCAN_BYTES = 512 * 1024;

const REDLINE_PATH_RULES = [
  {
    label: '環境變數檔 (.env)',
    test: (p) => /(^|\/)\.env(\.|$)/i.test(p) && !/(^|\/)\.env\.example$/i.test(p),
  },
  {
    label: '私鑰或憑證檔',
    test: (p) =>
      /\.(key|pem|crt|csr|p12|pfx)$/i.test(p) ||
      /(^|\/)(id_rsa|id_ed25519)(\.|$)/i.test(p),
  },
  {
    label: '資料庫或運行期資料檔',
    test: (p) =>
      /\.(db|db-journal|db-wal|db-shm|sqlite|sqlite3)$/i.test(p) ||
      /(^|\/)(data|backups)\//i.test(p),
  },
  {
    label: '日誌或建置／相依產物',
    test: (p) =>
      /\.log$/i.test(p) || /(^|\/)(node_modules|dist|build|coverage)\//i.test(p),
  },
  {
    label: 'Agent 並發鎖或 Worktree 環境檔',
    test: (p) =>
      /(^|\/)\.agent-locks\//i.test(p) ||
      /(^|\/)\.worktree-env\.json$/i.test(p) ||
      /(^|\/)\$null$/i.test(p),
  },
];

const SECRET_PATTERNS = [
  {
    name: 'Private Key PEM Block',
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\s]{16,}/,
  },
  {
    name: 'GitHub Token',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,})\b/,
  },
  {
    name: 'AWS Access Key ID',
    regex: /\bAKIA[0-9A-Z]{16}\b/,
  },
  {
    name: 'Slack Token',
    regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  },
];

function runGitRaw(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });
}

function listTrackedFiles(repoRoot) {
  const raw = runGitRaw(['ls-files', '-z'], repoRoot);
  return raw
    .split('\0')
    .filter(Boolean)
    .map((p) => p.replace(/\\/g, '/'));
}

export function checkTrackedRedlineFiles(trackedFiles) {
  const violations = [];
  for (const relPath of trackedFiles) {
    for (const rule of REDLINE_PATH_RULES) {
      if (rule.test(relPath)) {
        violations.push({ file: relPath, rule: rule.label });
        break;
      }
    }
  }
  return violations;
}

export function scanTrackedSecrets(repoRoot, trackedFiles) {
  const findings = [];
  for (const relPath of trackedFiles) {
    const absPath = resolve(repoRoot, relPath);
    if (!existsSync(absPath)) continue;
    let buf;
    try {
      buf = readFileSync(absPath);
    } catch {
      continue;
    }
    if (buf.length > MAX_SCAN_BYTES || buf.includes(0)) continue;
    const text = buf.toString('utf8');
    const lines = text.split(/\r?\n/);

    for (const pattern of SECRET_PATTERNS) {
      if (pattern.name === 'Private Key PEM Block') {
        if (pattern.regex.test(text)) {
          findings.push({ file: relPath, line: 1, pattern: pattern.name });
        }
        continue;
      }
      for (let i = 0; i < lines.length; i += 1) {
        if (pattern.regex.test(lines[i] || '')) {
          findings.push({ file: relPath, line: i + 1, pattern: pattern.name });
        }
      }
    }
  }
  return findings;
}

function normalizeEol(text) {
  return text.replace(/\r\n/g, '\n').replace(/\s+$/, '');
}

function extractHistoricalBlock(markdown) {
  const norm = normalizeEol(markdown);
  const match = norm.match(/^##\s+(?:v\d+\.\d+\.\d+|Alpha\s*\d+\.\d+\.\d+)\b/m);
  if (!match || match.index === undefined) return null;
  return norm.slice(match.index);
}

export function checkChangelogImmutability(repoRoot, baseRef) {
  if (!baseRef) {
    return { checked: false, ok: true, errors: [] };
  }
  if (!SAFE_REF_RE.test(baseRef) || baseRef.startsWith('-') || baseRef.includes('..')) {
    return {
      checked: true,
      ok: false,
      errors: [`無效的比對基準 Git 參照：${String(baseRef)}`],
    };
  }

  let baseChangelog;
  try {
    baseChangelog = runGitRaw(['show', `${baseRef}:changelog.md`], repoRoot);
  } catch {
    return {
      checked: false,
      ok: true,
      errors: [],
      note: `基準 ${baseRef} 尚無 changelog.md，略過歷史比對`,
    };
  }

  const changelogPath = resolve(repoRoot, 'changelog.md');
  if (!existsSync(changelogPath)) {
    return { checked: true, ok: false, errors: ['changelog.md 遺失'] };
  }

  const baseHistory = extractHistoricalBlock(baseChangelog);
  if (!baseHistory) {
    return { checked: true, ok: true, errors: [] };
  }

  const currentNorm = normalizeEol(readFileSync(changelogPath, 'utf8'));
  if (!currentNorm.endsWith(baseHistory)) {
    return {
      checked: true,
      ok: false,
      errors: [
        `changelog.md 違反歷史不可變原則：基準 ${baseRef} 既有版本條目遭到修改或移除（僅允許於最頂部新增版本）`,
      ],
    };
  }

  return { checked: true, ok: true, errors: [] };
}

export function checkPrTitle(prTitle) {
  if (prTitle === null || prTitle === undefined) {
    return { checked: false, ok: true, prTitle: null, errors: [] };
  }
  const raw = String(prTitle);
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n]/.test(raw) || !PR_TITLE_RE.test(trimmed)) {
    return {
      checked: true,
      ok: false,
      prTitle: trimmed,
      errors: [
        `PR 標題不符合 TD-XXX 命名規範：「${trimmed}」（必須以 TD-XXX 開頭，例如：TD-005 或 TD-005: 摘要）`,
      ],
    };
  }
  return { checked: true, ok: true, prTitle: trimmed, errors: [] };
}

export function runCiGuard(options = {}) {
  const repoRoot = resolve(options.repoRoot ?? DEFAULT_REPO_ROOT);
  const errors = [];

  let trackedFiles;
  try {
    trackedFiles = listTrackedFiles(repoRoot);
  } catch (err) {
    return {
      ok: false,
      repoRoot,
      trackedFilesCount: 0,
      redlineViolations: [],
      secretFindings: [],
      changelogCheck: { checked: false, ok: false, errors: [] },
      prTitleCheck: { checked: false, ok: true, prTitle: null, errors: [] },
      errors: [`無法讀取 git ls-files：${err instanceof Error ? err.message : String(err)}`],
    };
  }

  const redlineViolations = checkTrackedRedlineFiles(trackedFiles);
  for (const v of redlineViolations) {
    errors.push(`偵測到已追蹤紅線檔案 [${v.rule}]：${v.file}`);
  }

  const secretFindings = scanTrackedSecrets(repoRoot, trackedFiles);
  for (const f of secretFindings) {
    errors.push(`偵測到疑似高風險密鑰 (${f.pattern})：${f.file}:${f.line}`);
  }

  const changelogCheck = checkChangelogImmutability(repoRoot, options.baseRef || null);
  if (!changelogCheck.ok) {
    errors.push(...changelogCheck.errors);
  }

  let resolvedPrTitle = options.prTitle ?? null;
  let prTitleCheck;
  if (options.prTitleEnv) {
    if (!SAFE_ENV_NAME_RE.test(options.prTitleEnv)) {
      prTitleCheck = {
        checked: true,
        ok: false,
        prTitle: null,
        errors: [`無效的環境變數名稱（僅允許大寫英數字與底線）：${String(options.prTitleEnv)}`],
      };
    } else {
      resolvedPrTitle = process.env[options.prTitleEnv] ?? '';
      prTitleCheck = checkPrTitle(resolvedPrTitle);
    }
  } else {
    prTitleCheck = checkPrTitle(resolvedPrTitle);
  }

  if (!prTitleCheck.ok) {
    errors.push(...prTitleCheck.errors);
  }

  let gate2PacketCheck = { checked: false, ok: true, kind: null, errors: [] };
  if (options.gate2Kind && !options.gate2PacketPath) {
    errors.push('--gate2-kind 需搭配 --gate2-packet');
  }
  if (options.gate2PacketPath) {
    const packetPath = resolve(repoRoot, options.gate2PacketPath);
    try {
      const source = readFileSync(packetPath, 'utf8');
      const result = validateContent(source, { strict: true, kind: options.gate2Kind });
      const safeErrors = result.errors.map((error) => redactSecret(error));
      gate2PacketCheck = { checked: true, ok: result.ok, kind: result.kind, errors: safeErrors };
      for (const error of safeErrors) errors.push(`Gate 2 派工包驗證失敗：${error}`);
    } catch (error) {
      const message = redactSecret(error instanceof Error ? error.message : String(error));
      gate2PacketCheck = { checked: true, ok: false, kind: null, errors: [`無法讀取派工包：${message}`] };
      errors.push(gate2PacketCheck.errors[0]);
    }
  }

  return {
    ok: errors.length === 0,
    repoRoot,
    trackedFilesCount: trackedFiles.length,
    redlineViolations,
    secretFindings,
    changelogCheck,
    prTitleCheck,
    gate2PacketCheck,
    errors,
  };
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--root' && argv[i + 1]) {
      opts.repoRoot = argv[i + 1];
      i += 1;
    } else if (arg === '--base' && argv[i + 1]) {
      opts.baseRef = argv[i + 1];
      i += 1;
    } else if (arg === '--pr-title' && argv[i + 1] !== undefined) {
      opts.prTitle = argv[i + 1];
      i += 1;
    } else if (arg === '--pr-title-env' && argv[i + 1]) {
      opts.prTitleEnv = argv[i + 1];
      i += 1;
    } else if (arg === '--gate2-packet' && argv[i + 1]) {
      opts.gate2PacketPath = argv[i + 1];
      i += 1;
    } else if (arg === '--gate2-kind' && argv[i + 1]) {
      opts.gate2Kind = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('-')) {
      throw new Error(`未知或缺少值的參數：${arg}`);
    }
  }
  return opts;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`[ci-guard] ERROR: ${redactSecret(error.message)}`);
    process.exit(2);
  }
  const result = runCiGuard(opts);
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }
  if (result.ok) {
    console.log(
      `[ci-guard] CI_GUARD_OK trackedFiles=${result.trackedFilesCount} changelogChecked=${result.changelogCheck.checked} prTitleChecked=${result.prTitleCheck.checked} gate2PacketChecked=${result.gate2PacketCheck.checked}`,
    );
    process.exit(0);
  }
  for (const err of result.errors) {
    console.error(`[ci-guard] ERROR: ${err}`);
  }
  process.exit(1);
}
