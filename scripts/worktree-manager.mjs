/**
 * 多 Worktree 並行與 Leader-Worker 編排協調器（零依賴）
 *
 * 子指令：
 *   create        建立隔離 Worktree、分配 Slot／連接埠偏移（.worktree-env.json）並登記租約
 *   brief         生成新開或接手 Worker Agent 之冷啟動派工與斷點接手包
 *   checkpoint    更新任務狀態機（active | blocked | ready_for_review | approved）與進度摘要
 *   verify-scope  硬性檢查實際 Git diff 是否越出 Leader 核准的 ownedPaths 白名單
 *   status        Leader 總控視圖（狀態機、範圍越界、N×N git merge-tree 交叉衝突矩陣）
 *   heartbeat     刷新 Agent 工作租約續租時間
 *   cleanup       安全移除乾淨 Worktree（未提交修改保護）、可選安全刪分支並釋放租約
 *   gc            清理 Worktree 已不存在之過期殘留租約
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  claimLease,
  DEFAULT_TTL_HOURS,
  detectBaseRef,
  heartbeatLease,
  normalizeScopeList,
  normalizeScopePath,
  pathMatchesScope,
  readAgentLeases,
  releaseLease,
  resolvePrimaryRoot,
  runGit,
  sanitizeBranchSlug,
  scopesOverlap,
  tryGit,
  updateLeaseState,
  validateAgentId,
  validateLeaseCollisions,
} from './preflight-git.mjs';

const SAFE_TASK_RE = /^TD-\d{3,}$/;
const SAFE_BRANCH_RE = /^(feat|fix|sec|refactor|docs|test|chore)\/[a-zA-Z0-9._-]+$/;
const SAFE_REF_RE = /^[a-zA-Z0-9._/-]+$/;
const MAX_SLOTS = 16;

function validateTaskId(task) {
  if (!task || !SAFE_TASK_RE.test(task)) {
    throw new Error(`無效的任務編號（格式必須為 TD-XXX）：${String(task)}`);
  }
  return task;
}

function validateBranchName(branch) {
  if (
    !branch ||
    !SAFE_BRANCH_RE.test(branch) ||
    branch.includes('..') ||
    branch.endsWith('.lock')
  ) {
    throw new Error(
      `無效的分支名稱（格式須為 <type>/<slug>，僅允許英數字與 ._-）：${String(branch)}`,
    );
  }
  return branch;
}

function validateGitRef(refName) {
  if (!refName || !SAFE_REF_RE.test(refName) || refName.startsWith('-') || refName.includes('..')) {
    throw new Error(`無效的 Git 參照名稱：${String(refName)}`);
  }
  return refName;
}

function allocateSlot(activeLeases) {
  const used = new Set(
    activeLeases
      .map((l) => l.slot)
      .filter((s) => Number.isInteger(s) && s >= 1 && s <= MAX_SLOTS),
  );
  for (let slot = 1; slot <= MAX_SLOTS; slot += 1) {
    if (!used.has(slot)) return slot;
  }
  throw new Error(`已達並行槽位上限（${MAX_SLOTS}），請先清理已完成之 Worktree`);
}

function runMergeTreeCheck(repoRoot, refA, refB) {
  try {
    const treeSha = execFileSync('git', ['merge-tree', '--write-tree', refA, refB], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    })
      .trim()
      .split(/\r?\n/)[0];
    return { conflict: false, treeSha: treeSha || '', summary: '零衝突' };
  } catch (err) {
    const stdout = err && typeof err === 'object' && 'stdout' in err ? String(err.stdout || '') : '';
    const stderr = err && typeof err === 'object' && 'stderr' in err ? String(err.stderr || '') : '';
    const detail = `${stdout}\n${stderr}`.trim();
    const conflictLines = detail
      .split(/\r?\n/)
      .filter((line) => line.includes('CONFLICT'))
      .slice(0, 5);
    return {
      conflict: true,
      treeSha: '',
      summary: conflictLines.join(' | ') || detail.slice(0, 240) || 'merge-tree 失敗',
    };
  }
}

function collectWorktreeChangedFiles(worktreePath, baseRef) {
  const files = new Set();
  const diffRes = tryGit(['diff', '--name-only', '-z', `${baseRef}...HEAD`], worktreePath);
  if (diffRes.ok) {
    const raw = execFileSync('git', ['diff', '--name-only', '-z', `${baseRef}...HEAD`], {
      cwd: worktreePath,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });
    for (const entry of raw.split('\0').filter(Boolean)) {
      const norm = normalizeScopePath(entry);
      if (norm) files.add(norm);
    }
  }

  const statusRaw = execFileSync('git', ['status', '--porcelain=v1', '-z'], {
    cwd: worktreePath,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });
  const tokens = statusRaw.split('\0').filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const entry = tokens[i];
    const xy = entry.slice(0, 2);
    const filePart = entry.slice(3);
    if (filePart) {
      const norm = normalizeScopePath(filePart);
      if (norm) files.add(norm);
    }
    if ((xy.includes('R') || xy.includes('C')) && tokens[i + 1]) {
      const normRenamed = normalizeScopePath(tokens[i + 1]);
      if (normRenamed) files.add(normRenamed);
      i += 1;
    }
  }

  return Array.from(files).sort();
}

export function createManagedWorktree(options = {}) {
  const safeId = validateAgentId(options.agentId);
  const safeTask = validateTaskId(options.task);
  const safeBranch = validateBranchName(options.branch);
  const preferredMain = validateGitRef(options.main || 'main');
  const basePort = Number.isInteger(options.basePort) ? options.basePort : 3000;
  const ownedPaths = normalizeScopeList(options.paths);
  const { primaryRoot } = resolvePrimaryRoot(options.cwd);
  const { baseRef } = detectBaseRef(primaryRoot, preferredMain);

  const { activeLeases, scopeWarnings } = validateLeaseCollisions({
    primaryRoot,
    agentId: safeId,
    task: safeTask,
    branch: safeBranch,
    scopes: ownedPaths,
    strictScopes: Boolean(options.strictScopes),
  });

  const existingBranch = tryGit(['rev-parse', '--verify', safeBranch], primaryRoot);
  if (existingBranch.ok) {
    throw new Error(`分支已存在：${safeBranch}，請改用新分支或先清理舊分支`);
  }

  const slot = allocateSlot(activeLeases);
  const portOffset = slot * 100;
  const suggestedAppPort = basePort + portOffset;

  const parentDir = dirname(primaryRoot);
  const repoName = basename(primaryRoot);
  const slug = sanitizeBranchSlug(safeBranch);
  const worktreePath = resolve(parentDir, `${repoName}-wt-${slug}`);
  const relCheck = relative(parentDir, worktreePath);
  if (relCheck.startsWith('..') || isAbsolute(relCheck)) {
    throw new Error(`Worktree 路徑越界：${worktreePath}`);
  }
  if (existsSync(worktreePath)) {
    throw new Error(`目標 Worktree 目錄已存在：${worktreePath}`);
  }

  execFileSync('git', ['worktree', 'add', '-b', safeBranch, worktreePath, baseRef], {
    cwd: primaryRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });

  const envPayload = {
    agentId: safeId,
    task: safeTask,
    branch: safeBranch,
    slot,
    portOffset,
    suggestedAppPort,
    ownedPaths,
    createdAt: new Date().toISOString(),
  };

  try {
    writeFileSync(
      resolve(worktreePath, '.worktree-env.json'),
      `${JSON.stringify(envPayload, null, 2)}\n`,
      'utf8',
    );
    const leaseRes = claimLease({
      cwd: worktreePath,
      agentId: safeId,
      task: safeTask,
      branch: safeBranch,
      paths: ownedPaths,
      strictScopes: Boolean(options.strictScopes),
      slot,
      portOffset,
      status: 'active',
      note: 'Worktree initialized by worktree-manager',
    });
    return {
      ok: true,
      agentId: safeId,
      task: safeTask,
      branch: safeBranch,
      baseRef,
      worktreePath,
      slot,
      portOffset,
      suggestedAppPort,
      ownedPaths,
      scopeWarnings: [...scopeWarnings, ...(leaseRes.scopeWarnings || [])],
      leasePath: leaseRes.lockPath,
    };
  } catch (err) {
    try {
      execFileSync('git', ['worktree', 'remove', '--force', worktreePath], {
        cwd: primaryRoot,
        stdio: 'ignore',
        shell: false,
      });
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

export function buildAgentBrief(options = {}) {
  const safeId = validateAgentId(options.agentId);
  const { primaryRoot } = resolvePrimaryRoot(options.cwd);
  const { active, stale } = readAgentLeases(primaryRoot, DEFAULT_TTL_HOURS, null);
  const lease = [...active, ...stale].find((l) => l.agentId === safeId);
  if (!lease) {
    throw new Error(`找不到 Agent '${safeId}' 的租約紀錄`);
  }

  const wtPath = lease.worktreePath && existsSync(lease.worktreePath) ? lease.worktreePath : primaryRoot;
  const recentCommitsRaw = tryGit(['log', '-n', '3', '--oneline'], wtPath);
  const dirtyStatusRaw = tryGit(['status', '--short'], wtPath);

  const plansDir = resolve(wtPath, 'plans');
  const taskToken = lease.task.toLowerCase();
  let matchedPlan = null;
  if (existsSync(plansDir)) {
    const planFile = readdirSync(plansDir).find(
      (name) => name.endsWith('.md') && name.toLowerCase().includes(taskToken),
    );
    if (planFile) matchedPlan = `plans/${planFile}`;
  }

  const envFile = resolve(wtPath, '.worktree-env.json');
  let envConfig = null;
  if (existsSync(envFile)) {
    try {
      envConfig = JSON.parse(readFileSync(envFile, 'utf8'));
    } catch {
      envConfig = null;
    }
  }

  const coldStartReadingList = [
    'AGENTS.md',
    'docs/agent-notes/PROJECT_CONTEXT.md',
    'docs/agent-notes/INDEX.md',
    ...(matchedPlan ? [matchedPlan] : ['plans/00-handoff-index.md']),
  ];

  return {
    ok: true,
    agentId: lease.agentId,
    task: lease.task,
    branch: lease.branch,
    worktreePath: lease.worktreePath || wtPath,
    status: lease.status,
    slot: lease.slot,
    portOffset: lease.portOffset,
    suggestedAppPort: envConfig?.suggestedAppPort ?? null,
    ownedPaths: lease.ownedPaths,
    lastCheckpointNote: lease.lastCheckpointNote,
    lastCheckpointAt: lease.lastCheckpointAt,
    matchedPlan,
    coldStartReadingList,
    recentCommits: recentCommitsRaw.ok && recentCommitsRaw.stdout ? recentCommitsRaw.stdout.split(/\r?\n/) : [],
    uncommittedFiles: dirtyStatusRaw.ok && dirtyStatusRaw.stdout ? dirtyStatusRaw.stdout.split(/\r?\n/) : [],
  };
}

export function checkpointAgent(options = {}) {
  return updateLeaseState({
    cwd: options.cwd,
    agentId: options.agentId,
    status: options.status,
    note: options.note || '',
  });
}

export function verifyAgentScope(options = {}) {
  const safeId = validateAgentId(options.agentId);
  const preferredMain = validateGitRef(options.main || 'main');
  const { primaryRoot } = resolvePrimaryRoot(options.cwd);
  const { baseRef } = detectBaseRef(primaryRoot, preferredMain);
  const { active, stale } = readAgentLeases(primaryRoot, DEFAULT_TTL_HOURS, null);
  const lease = [...active, ...stale].find((l) => l.agentId === safeId);
  if (!lease) {
    throw new Error(`找不到 Agent '${safeId}' 的租約紀錄`);
  }

  const wtPath = lease.worktreePath;
  if (!wtPath || !existsSync(wtPath)) {
    throw new Error(`Agent '${safeId}' 的 Worktree 目錄不存在：${wtPath}`);
  }

  const changedFiles = collectWorktreeChangedFiles(wtPath, baseRef);
  const ownedPaths = lease.ownedPaths || [];
  if (ownedPaths.length === 0) {
    return {
      ok: true,
      restricted: false,
      agentId: safeId,
      baseRef,
      ownedPaths: [],
      changedFiles,
      violations: [],
      message: '未宣告 ownedPaths（無範圍限制）',
    };
  }

  const violations = changedFiles.filter(
    (file) => !ownedPaths.some((scope) => pathMatchesScope(file, scope)),
  );

  return {
    ok: violations.length === 0,
    restricted: true,
    agentId: safeId,
    baseRef,
    ownedPaths,
    changedFiles,
    violations,
  };
}

export function getOrchestrationStatus(options = {}) {
  const preferredMain = validateGitRef(options.main || 'main');
  const ttlHours = Number.isFinite(options.ttlHours) ? options.ttlHours : DEFAULT_TTL_HOURS;
  const { primaryRoot, worktrees } = resolvePrimaryRoot(options.cwd);
  const { mainBranch, baseRef } = detectBaseRef(primaryRoot, preferredMain);
  const { active, stale } = readAgentLeases(primaryRoot, ttlHours, null);

  const scopeOverlaps = [];
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      const overlaps = scopesOverlap(a.ownedPaths, b.ownedPaths);
      if (overlaps.length > 0) {
        scopeOverlaps.push({
          agents: [a.agentId, b.agentId],
          tasks: [a.task, b.task],
          overlaps,
        });
      }
    }
  }

  const scopeAudit = {};
  const baseConflicts = [];
  const activeBranches = [];

  for (const lease of active) {
    if (lease.worktreePath && existsSync(lease.worktreePath) && lease.ownedPaths.length > 0) {
      try {
        scopeAudit[lease.agentId] = verifyAgentScope({
          cwd: primaryRoot,
          agentId: lease.agentId,
          main: mainBranch,
        });
      } catch (err) {
        scopeAudit[lease.agentId] = {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
    if (
      lease.branch &&
      lease.branch !== 'unspecified' &&
      lease.branch !== mainBranch &&
      tryGit(['rev-parse', '--verify', lease.branch], primaryRoot).ok
    ) {
      activeBranches.push(lease);
      const baseCheck = runMergeTreeCheck(primaryRoot, baseRef, lease.branch);
      baseConflicts.push({
        agentId: lease.agentId,
        task: lease.task,
        branch: lease.branch,
        ...baseCheck,
      });
    }
  }

  const pairwiseConflicts = [];
  for (let i = 0; i < activeBranches.length; i += 1) {
    for (let j = i + 1; j < activeBranches.length; j += 1) {
      const a = activeBranches[i];
      const b = activeBranches[j];
      const res = runMergeTreeCheck(primaryRoot, a.branch, b.branch);
      pairwiseConflicts.push({
        agents: [a.agentId, b.agentId],
        branches: [a.branch, b.branch],
        ...res,
      });
    }
  }

  const recommendedMergeOrder = activeBranches
    .map((lease) => {
      const baseHasConflict = baseConflicts.some(
        (c) => c.agentId === lease.agentId && c.conflict,
      );
      const scopeFailed = scopeAudit[lease.agentId] && scopeAudit[lease.agentId].ok === false;
      const pairCount = pairwiseConflicts.filter(
        (p) => p.conflict && p.agents.includes(lease.agentId),
      ).length;
      return {
        agentId: lease.agentId,
        task: lease.task,
        branch: lease.branch,
        status: lease.status,
        baseHasConflict,
        scopeFailed: Boolean(scopeFailed),
        pairwiseConflictCount: pairCount,
      };
    })
    .sort((a, b) => {
      if (a.baseHasConflict !== b.baseHasConflict) return a.baseHasConflict ? 1 : -1;
      if (a.scopeFailed !== b.scopeFailed) return a.scopeFailed ? 1 : -1;
      if (a.pairwiseConflictCount !== b.pairwiseConflictCount) {
        return a.pairwiseConflictCount - b.pairwiseConflictCount;
      }
      return a.task.localeCompare(b.task);
    });

  return {
    ok: true,
    primaryRoot,
    mainBranch,
    baseRef,
    worktrees,
    activeLeases: active,
    staleLeases: stale,
    scopeOverlaps,
    scopeAudit,
    baseConflicts,
    pairwiseConflicts,
    recommendedMergeOrder,
  };
}

export function pathKey(p, platform = process.platform) {
  const resolved = resolve(p);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function cleanupManagedWorktree(options = {}) {
  const safeId = validateAgentId(options.agentId);
  const force = Boolean(options.force);
  const deleteBranch = Boolean(options.deleteBranch);
  const { primaryRoot, worktrees } = resolvePrimaryRoot(options.cwd);
  const { active, stale } = readAgentLeases(primaryRoot, DEFAULT_TTL_HOURS, null);
  const lease = [...active, ...stale].find((l) => l.agentId === safeId);
  if (!lease) {
    throw new Error(`找不到 Agent '${safeId}' 的租約紀錄`);
  }

  const targetWt = lease.worktreePath ? resolve(lease.worktreePath) : '';
  if (!targetWt || pathKey(targetWt) === pathKey(primaryRoot)) {
    throw new Error(`拒絕清理主工作區，僅可清理獨立 Worktree：${targetWt}`);
  }

  const trackedWt = worktrees.find((w) => pathKey(w.path) === pathKey(targetWt));
  if (trackedWt && existsSync(targetWt)) {
    const dirtyOut = runGit(['status', '--porcelain'], targetWt);
    if (dirtyOut && !force) {
      throw new Error(
        `Worktree 尚有未提交／未追蹤變更，拒絕移除（請先提交或加 --force）：${targetWt}`,
      );
    }
    const removeArgs = ['worktree', 'remove'];
    if (force) removeArgs.push('--force');
    removeArgs.push(targetWt);
    execFileSync('git', removeArgs, {
      cwd: primaryRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });
  }

  execFileSync('git', ['worktree', 'prune'], {
    cwd: primaryRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });

  let branchDeleted = false;
  if (deleteBranch && lease.branch && lease.branch !== 'unspecified') {
    const existsRes = tryGit(['rev-parse', '--verify', lease.branch], primaryRoot);
    if (existsRes.ok) {
      execFileSync('git', ['branch', '-d', lease.branch], {
        cwd: primaryRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
      });
      branchDeleted = true;
    }
  }

  const leaseRes = releaseLease({ cwd: primaryRoot, agentId: safeId });
  return {
    ok: true,
    agentId: safeId,
    worktreeRemoved: Boolean(trackedWt),
    worktreePath: targetWt,
    branchDeleted,
    leaseReleased: leaseRes.removed,
  };
}

export function gcStaleLeases(options = {}) {
  const ttlHours = Number.isFinite(options.ttlHours) ? options.ttlHours : DEFAULT_TTL_HOURS;
  const initialRoot = resolvePrimaryRoot(options.cwd).primaryRoot;
  execFileSync('git', ['worktree', 'prune'], {
    cwd: initialRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });

  const { primaryRoot, worktrees } = resolvePrimaryRoot(initialRoot);
  const registeredPaths = new Set(worktrees.map((w) => pathKey(w.path)));
  const { stale } = readAgentLeases(primaryRoot, ttlHours, null);

  const removed = [];
  const skipped = [];
  for (const lease of stale) {
    const wt = lease.worktreePath ? resolve(lease.worktreePath) : '';
    const stillExists = wt && (existsSync(wt) || registeredPaths.has(pathKey(wt)));
    if (stillExists) {
      skipped.push({ agentId: lease.agentId, reason: 'Worktree 仍存在於磁碟或 Git 列表中' });
    } else {
      releaseLease({ cwd: primaryRoot, agentId: lease.agentId });
      removed.push(lease.agentId);
    }
  }

  return { ok: true, removed, skipped };
}

function parseCliArgs(argv) {
  const [command, ...rest] = argv;
  const opts = { command };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--strict-scopes') opts.strictScopes = true;
    else if (arg === '--delete-branch') opts.deleteBranch = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--agent' && rest[i + 1]) {
      opts.agentId = rest[i + 1];
      i += 1;
    } else if (arg === '--task' && rest[i + 1]) {
      opts.task = rest[i + 1];
      i += 1;
    } else if (arg === '--branch' && rest[i + 1]) {
      opts.branch = rest[i + 1];
      i += 1;
    } else if (arg === '--main' && rest[i + 1]) {
      opts.main = rest[i + 1];
      i += 1;
    } else if ((arg === '--paths' || arg === '--scopes') && rest[i + 1]) {
      opts.paths = rest[i + 1];
      i += 1;
    } else if (arg === '--base-port' && rest[i + 1]) {
      opts.basePort = Number.parseInt(rest[i + 1], 10);
      i += 1;
    } else if (arg === '--ttl-hours' && rest[i + 1]) {
      opts.ttlHours = Number.parseFloat(rest[i + 1]);
      i += 1;
    } else if (arg === '--status' && rest[i + 1]) {
      opts.status = rest[i + 1];
      i += 1;
    } else if (arg === '--note' && rest[i + 1]) {
      opts.note = rest[i + 1];
      i += 1;
    } else if (arg === '--cwd' && rest[i + 1]) {
      opts.cwd = rest[i + 1];
      i += 1;
    }
  }
  return opts;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const opts = parseCliArgs(process.argv.slice(2));
  try {
    let result;
    switch (opts.command) {
      case 'create':
        result = createManagedWorktree(opts);
        break;
      case 'brief':
        result = buildAgentBrief(opts);
        break;
      case 'checkpoint':
        result = checkpointAgent(opts);
        break;
      case 'verify-scope':
        result = verifyAgentScope(opts);
        break;
      case 'status':
        result = getOrchestrationStatus(opts);
        break;
      case 'heartbeat':
        result = heartbeatLease(opts);
        break;
      case 'cleanup':
        result = cleanupManagedWorktree(opts);
        break;
      case 'gc':
        result = gcStaleLeases(opts);
        break;
      default:
        throw new Error(
          `未知或缺少子指令：${String(opts.command || '')}（可用：create, brief, checkpoint, verify-scope, status, heartbeat, cleanup, gc）`,
        );
    }

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (opts.command === 'status') {
      console.log(
        `[wt] STATUS primary=${result.primaryRoot} base=${result.baseRef} worktrees=${result.worktrees.length} activeLeases=${result.activeLeases.length}`,
      );
      for (const l of result.activeLeases) {
        console.log(
          `  - ${l.agentId} [${l.status}] task=${l.task} branch=${l.branch} slot=${l.slot ?? '-'} portOffset=${l.portOffset ?? '-'} paths=[${l.ownedPaths.join(',')}]`,
        );
      }
      if (result.scopeOverlaps.length > 0) {
        console.log('[wt] 宣告路徑重疊警告：');
        for (const o of result.scopeOverlaps) {
          console.log(`  - ${o.agents.join(' <-> ')}: ${o.overlaps.map((p) => p.join('~')).join(', ')}`);
        }
      }
      if (result.pairwiseConflicts.some((p) => p.conflict)) {
        console.log('[wt] N×N 分支交叉合併衝突預警：');
        for (const p of result.pairwiseConflicts.filter((x) => x.conflict)) {
          console.log(`  - ${p.branches.join(' x ')}: ${p.summary}`);
        }
      }
    } else if (opts.command === 'brief') {
      console.log(`[wt] BRIEF agent=${result.agentId} task=${result.task} status=${result.status}`);
      console.log(`  branch: ${result.branch}`);
      console.log(`  worktree: ${result.worktreePath}`);
      console.log(`  slot/port: slot=${result.slot ?? '-'} appPort=${result.suggestedAppPort ?? '-'}`);
      console.log(`  ownedPaths: ${result.ownedPaths.join(', ') || '(unrestricted)'}`);
      console.log(`  lastCheckpoint: ${result.lastCheckpointNote || '(none)'}`);
      console.log(`  coldStartDocs: ${result.coldStartReadingList.join(' -> ')}`);
    } else if (opts.command === 'verify-scope') {
      if (result.ok) {
        console.log(
          `[wt] SCOPE_OK agent=${result.agentId} checked=${result.changedFiles.length} file(s)`,
        );
      } else {
        console.error(
          `[wt] SCOPE_VIOLATION agent=${result.agentId} outOfScope=[${result.violations.join(', ')}]`,
        );
      }
    } else {
      console.log(`[wt] ${opts.command.toUpperCase()}_OK`, JSON.stringify(result));
    }

    if (opts.command === 'verify-scope' && !result.ok) {
      process.exit(1);
    }
    process.exit(0);
  } catch (err) {
    console.error(`[wt] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
