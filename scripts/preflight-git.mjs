/**
 * 開工前 Git Branch 與並發 Agent Worktree 隔離檢查腳本（零依賴）
 *
 * 用途：
 *  1) 唯讀檢查當前 repo 是否有其他 Agent 正在修改檔案或持有工作租約：
 *     - 主工作區是否有未提交修改（git status --porcelain）
 *     - 主工作區是否停留在非主幹分支
 *     - 是否已存在多個 Git Worktree
 *     - .git 目錄是否存在 .lock 鎖檔
 *     - .agent-locks/*.json 是否存在尚未過期之活躍租約
 *  2) 依檢查結果建議安全指令：
 *     - 無並發改動 -> `MODE: BRANCH`（git checkout -b ...）
 *     - 偵測到並發改動 -> `MODE: WORKTREE`（git worktree add -b ...）
 *  3) 支援登記與釋放 Agent 工作租約（--claim / --release）。
 *
 * 用法：
 *   node scripts/preflight-git.mjs [--branch <name>] [--main <main>] [--self <agent-id>] [--json]
 *   node scripts/preflight-git.mjs --claim <agent-id> --task <TD-XXX> --branch <name>
 *   node scripts/preflight-git.mjs --release <agent-id>
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAFE_AGENT_ID_RE = /^[a-zA-Z0-9._-]+$/;
const DEFAULT_TTL_HOURS = 4;

function runGit(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  }).trim();
}

function tryGit(args, cwd) {
  try {
    return { ok: true, stdout: runGit(args, cwd) };
  } catch (error) {
    return {
      ok: false,
      stdout: '',
      stderr: error instanceof Error ? error.message : String(error),
    };
  }
}

function validateAgentId(agentId) {
  if (!agentId || !SAFE_AGENT_ID_RE.test(agentId) || agentId === '.' || agentId === '..') {
    throw new Error(`無效的 agent-id（僅允許英數字、點、底線與連字號）：${String(agentId)}`);
  }
  return agentId;
}

function sanitizeBranchSlug(branchName) {
  const cleaned = String(branchName || 'task')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || 'task';
}

function resolveLockPath(repoRoot, agentId) {
  const safeId = validateAgentId(agentId);
  const locksDir = resolve(repoRoot, '.agent-locks');
  const lockPath = resolve(locksDir, `${safeId}.json`);
  const rel = relative(locksDir, lockPath);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Lock 路徑越界：${lockPath}`);
  }
  return { locksDir, lockPath };
}

function listGitLockFiles(gitDir) {
  const found = [];
  if (!existsSync(gitDir)) return found;

  for (const entry of readdirSync(gitDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.lock')) {
      found.push(entry.name);
    }
  }

  const worktreesMetaDir = resolve(gitDir, 'worktrees');
  if (existsSync(worktreesMetaDir)) {
    for (const wt of readdirSync(worktreesMetaDir, { withFileTypes: true })) {
      if (!wt.isDirectory()) continue;
      const wtDir = resolve(worktreesMetaDir, wt.name);
      for (const entry of readdirSync(wtDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.lock')) {
          found.push(`worktrees/${wt.name}/${entry.name}`);
        }
      }
    }
  }

  return found;
}

function parseWorktreeList(porcelainOutput) {
  if (!porcelainOutput) return [];
  const blocks = porcelainOutput.split(/\r?\n\r?\n/).filter(Boolean);
  return blocks.map((block) => {
    const info = { path: '', head: '', branch: null, detached: false };
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('worktree ')) info.path = line.slice('worktree '.length).trim();
      else if (line.startsWith('HEAD ')) info.head = line.slice('HEAD '.length).trim();
      else if (line.startsWith('branch ')) {
        info.branch = line.slice('branch '.length).replace('refs/heads/', '').trim();
      } else if (line === 'detached') {
        info.detached = true;
      }
    }
    return info;
  });
}

function readAgentLeases(repoRoot, ttlHours, selfId) {
  const locksDir = resolve(repoRoot, '.agent-locks');
  const active = [];
  const stale = [];
  if (!existsSync(locksDir)) return { active, stale };

  const ttlMs = ttlHours * 60 * 60 * 1000;
  const now = Date.now();

  for (const entry of readdirSync(locksDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const filePath = resolve(locksDir, entry.name);
    const agentId = entry.name.replace(/\.json$/, '');
    if (selfId && agentId === selfId) continue;

    try {
      const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
      const ts = Date.parse(parsed.updatedAt || parsed.claimedAt || '');
      const ageMs = Number.isFinite(ts) ? now - ts : 0;
      const record = {
        agentId,
        task: parsed.task || 'unknown',
        branch: parsed.branch || 'unknown',
        worktreePath: parsed.worktreePath || '',
        claimedAt: parsed.claimedAt || '',
        ageMinutes: Math.max(0, Math.round(ageMs / 60000)),
      };
      if (Number.isFinite(ts) && ageMs > ttlMs) {
        stale.push(record);
      } else {
        active.push(record);
      }
    } catch {
      active.push({
        agentId,
        task: 'unreadable-lock',
        branch: 'unknown',
        worktreePath: '',
        claimedAt: '',
        ageMinutes: 0,
      });
    }
  }

  return { active, stale };
}

function detectBaseRef(repoRoot, preferredMain) {
  const hasOriginMain = tryGit(['rev-parse', '--verify', `origin/${preferredMain}`], repoRoot);
  if (hasOriginMain.ok) {
    return { mainBranch: preferredMain, baseRef: `origin/${preferredMain}` };
  }
  const hasLocalMain = tryGit(['rev-parse', '--verify', preferredMain], repoRoot);
  if (hasLocalMain.ok) {
    return { mainBranch: preferredMain, baseRef: preferredMain };
  }
  const hasMaster = tryGit(['rev-parse', '--verify', 'master'], repoRoot);
  if (hasMaster.ok) {
    return { mainBranch: 'master', baseRef: 'master' };
  }
  return { mainBranch: preferredMain, baseRef: 'HEAD' };
}

export function inspectPreflight(options = {}) {
  const cwd = resolve(options.cwd || process.cwd());
  const branchName = options.branch || '<type>/td-XXX-<slug>';
  const preferredMain = options.main || 'main';
  const ttlHours = Number.isFinite(options.ttlHours) ? options.ttlHours : DEFAULT_TTL_HOURS;
  const selfId = options.self ? validateAgentId(options.self) : null;

  const topRes = tryGit(['rev-parse', '--show-toplevel'], cwd);
  if (!topRes.ok) {
    return {
      ok: false,
      error: `目前目錄並非 Git repository：${cwd}`,
    };
  }

  const repoRoot = resolve(topRes.stdout);
  const commonGitDirRaw = runGit(['rev-parse', '--git-common-dir'], cwd);
  const commonGitDir = resolve(cwd, commonGitDirRaw);
  const worktrees = parseWorktreeList(runGit(['worktree', 'list', '--porcelain'], repoRoot));
  const primaryRoot = worktrees[0]?.path ? resolve(worktrees[0].path) : repoRoot;
  const { mainBranch, baseRef } = detectBaseRef(primaryRoot, preferredMain);

  const statusOut = runGit(['status', '--porcelain'], primaryRoot);
  const dirtyFiles = statusOut ? statusOut.split(/\r?\n/).filter(Boolean) : [];

  const currentBranchRes = tryGit(['branch', '--show-current'], primaryRoot);
  const currentBranch = currentBranchRes.ok ? currentBranchRes.stdout : '';

  const gitLocks = listGitLockFiles(commonGitDir);
  const { active: activeLeases, stale: staleLeases } = readAgentLeases(
    primaryRoot,
    ttlHours,
    selfId,
  );

  const reasons = [];
  if (dirtyFiles.length > 0) {
    reasons.push(`主工作區有 ${dirtyFiles.length} 個未提交／未追蹤檔案`);
  }
  if (currentBranch && currentBranch !== mainBranch) {
    reasons.push(`主工作區目前停留於任務分支 '${currentBranch}'（非 '${mainBranch}'）`);
  }
  if (!currentBranch) {
    reasons.push('主工作區處於 detached HEAD 狀態');
  }
  if (worktrees.length > 1) {
    reasons.push(`目前已有 ${worktrees.length} 個活躍 Git Worktree`);
  }
  if (gitLocks.length > 0) {
    reasons.push(`偵測到 Git 鎖檔：${gitLocks.join(', ')}`);
  }
  if (activeLeases.length > 0) {
    const names = activeLeases.map((l) => `${l.agentId}(${l.task})`).join(', ');
    reasons.push(`偵測到其他活躍 Agent 租約：${names}`);
  }

  const mode = reasons.length > 0 ? 'WORKTREE' : 'BRANCH';
  const repoName = basename(primaryRoot);
  const wtSlug = sanitizeBranchSlug(branchName);
  const suggestedWorktreePath = resolve(dirname(primaryRoot), `${repoName}-wt-${wtSlug}`);

  const recommendedCommands =
    mode === 'BRANCH'
      ? [
          `git checkout -b ${branchName} ${baseRef}`,
          `node scripts/preflight-git.mjs --claim <agent-id> --task <TD-XXX> --branch ${branchName}`,
        ]
      : [
          `git worktree add -b ${branchName} "${suggestedWorktreePath}" ${baseRef}`,
          `cd "${suggestedWorktreePath}"`,
          `node scripts/preflight-git.mjs --claim <agent-id> --task <TD-XXX> --branch ${branchName}`,
        ];

  return {
    ok: true,
    mode,
    repoRoot: primaryRoot,
    mainBranch,
    baseRef,
    currentBranch: currentBranch || '(detached)',
    reasons,
    dirtyFilesCount: dirtyFiles.length,
    dirtyFilesSample: dirtyFiles.slice(0, 10),
    worktrees,
    gitLocks,
    activeLeases,
    staleLeases,
    suggestedWorktreePath: mode === 'WORKTREE' ? suggestedWorktreePath : null,
    recommendedCommands,
  };
}

export function claimLease({ cwd, agentId, task, branch }) {
  const targetCwd = resolve(cwd || process.cwd());
  const topRes = tryGit(['rev-parse', '--show-toplevel'], targetCwd);
  if (!topRes.ok) {
    throw new Error(`目前目錄並非 Git repository：${targetCwd}`);
  }
  const commonGitDir = resolve(targetCwd, runGit(['rev-parse', '--git-common-dir'], targetCwd));
  const primaryWorktreeRoot = dirname(commonGitDir);
  const { locksDir, lockPath } = resolveLockPath(primaryWorktreeRoot, agentId);

  mkdirSync(locksDir, { recursive: true });
  const nowIso = new Date().toISOString();
  const payload = {
    agentId,
    task: task || 'unspecified',
    branch: branch || tryGit(['branch', '--show-current'], targetCwd).stdout || 'unspecified',
    worktreePath: resolve(topRes.stdout),
    pid: process.pid,
    claimedAt: nowIso,
    updatedAt: nowIso,
  };
  writeFileSync(lockPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return { ok: true, lockPath, payload };
}

export function releaseLease({ cwd, agentId }) {
  const targetCwd = resolve(cwd || process.cwd());
  const topRes = tryGit(['rev-parse', '--show-toplevel'], targetCwd);
  if (!topRes.ok) {
    throw new Error(`目前目錄並非 Git repository：${targetCwd}`);
  }
  const commonGitDir = resolve(targetCwd, runGit(['rev-parse', '--git-common-dir'], targetCwd));
  const primaryWorktreeRoot = dirname(commonGitDir);
  const { lockPath } = resolveLockPath(primaryWorktreeRoot, agentId);
  if (existsSync(lockPath)) {
    unlinkSync(lockPath);
    return { ok: true, removed: true, lockPath };
  }
  return { ok: true, removed: false, lockPath };
}

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--branch' && argv[i + 1]) {
      opts.branch = argv[i + 1];
      i += 1;
    } else if (arg === '--main' && argv[i + 1]) {
      opts.main = argv[i + 1];
      i += 1;
    } else if (arg === '--cwd' && argv[i + 1]) {
      opts.cwd = argv[i + 1];
      i += 1;
    } else if (arg === '--self' && argv[i + 1]) {
      opts.self = argv[i + 1];
      i += 1;
    } else if (arg === '--ttl-hours' && argv[i + 1]) {
      opts.ttlHours = Number.parseFloat(argv[i + 1]);
      i += 1;
    } else if (arg === '--claim' && argv[i + 1]) {
      opts.claim = argv[i + 1];
      i += 1;
    } else if (arg === '--release' && argv[i + 1]) {
      opts.release = argv[i + 1];
      i += 1;
    } else if (arg === '--task' && argv[i + 1]) {
      opts.task = argv[i + 1];
      i += 1;
    }
  }
  return opts;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  try {
    if (opts.claim) {
      const res = claimLease({
        cwd: opts.cwd,
        agentId: opts.claim,
        task: opts.task,
        branch: opts.branch,
      });
      if (opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`[preflight] LEASE_CLAIMED agent=${opts.claim} file=${res.lockPath}`);
      }
      process.exit(0);
    }

    if (opts.release) {
      const res = releaseLease({ cwd: opts.cwd, agentId: opts.release });
      if (opts.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(
          `[preflight] LEASE_RELEASED agent=${opts.release} removed=${res.removed}`,
        );
      }
      process.exit(0);
    }

    const result = inspectPreflight(opts);
    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.ok ? 0 : 2);
    }

    if (!result.ok) {
      console.error(`[preflight] ERROR: ${result.error}`);
      process.exit(2);
    }

    console.log(`[preflight] MODE=${result.mode}`);
    console.log(`[preflight] repo=${result.repoRoot} current=${result.currentBranch} base=${result.baseRef}`);
    if (result.reasons.length > 0) {
      console.log('[preflight] 偵測到並發／非乾淨狀態原因：');
      for (const reason of result.reasons) {
        console.log(`  - ${reason}`);
      }
    } else {
      console.log('[preflight] 主工作區乾淨且無其他活躍 Agent 租約，可直接建立任務分支。');
    }
    if (result.staleLeases.length > 0) {
      console.log('[preflight] 過期租約提示（已超過 TTL，僅作參考）：');
      for (const lease of result.staleLeases) {
        console.log(`  - ${lease.agentId} (${lease.task}, ${lease.ageMinutes}m ago)`);
      }
    }
    console.log('[preflight] 建議執行指令：');
    for (const cmd of result.recommendedCommands) {
      console.log(`  ${cmd}`);
    }
    process.exit(0);
  } catch (err) {
    console.error(`[preflight] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
