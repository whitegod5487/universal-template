import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  claimLease,
  detectBaseRef,
  heartbeatLease,
  inspectPreflight,
  validateGitRef,
} from '../scripts/preflight-git.mjs';
import {
  buildAgentBrief,
  checkpointAgent,
  cleanupManagedWorktree,
  createManagedWorktree,
  gcStaleLeases,
  getOrchestrationStatus,
  pathKey,
  verifyAgentScope,
} from '../scripts/worktree-manager.mjs';
import { verifyDocs } from '../scripts/verify-docs.mjs';
import { checkPrTitle, runCiGuard } from '../scripts/ci-guard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');

function runGit(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  }).trim();
}

function initGitSandbox() {
  const sandboxDir = mkdtempSync(join(tmpdir(), 'ut-gov-sandbox-'));
  const repoDir = join(sandboxDir, 'demo-repo');
  mkdirSync(join(repoDir, 'src', 'auth'), { recursive: true });
  mkdirSync(join(repoDir, 'src', 'billing'), { recursive: true });
  mkdirSync(join(repoDir, 'plans'), { recursive: true });

  runGit(['init', '-b', 'main'], repoDir);
  runGit(['config', '--local', 'user.name', 'Test'], repoDir);
  runGit(['config', '--local', 'user.email', 'test@localhost'], repoDir);

  writeFileSync(join(repoDir, '.gitignore'), '.agent-locks/\n.worktree-env.json\n', 'utf8');
  writeFileSync(join(repoDir, 'src', 'auth', 'login.js'), 'export const auth = 1;\n', 'utf8');
  writeFileSync(join(repoDir, 'src', 'billing', 'invoice.js'), 'export const bill = 1;\n', 'utf8');
  writeFileSync(join(repoDir, 'plans', '01-td-101-auth-plan.md'), '# TD-101 Plan\n', 'utf8');
  writeFileSync(
    join(repoDir, 'changelog.md'),
    '# Changelog\n\n## v0.1.0 — 2026-12-01\n\nInitial baseline.\n',
    'utf8',
  );

  runGit(['add', '-A'], repoDir);
  runGit(['commit', '-m', 'chore: init'], repoDir);
  return { sandboxDir, repoDir };
}

function buildValidDocsFixture(repoDir) {
  mkdirSync(join(repoDir, 'docs', 'agent-notes'), { recursive: true });
  mkdirSync(join(repoDir, 'plans'), { recursive: true });
  mkdirSync(join(repoDir, 'scripts'), { recursive: true });

  writeFileSync(join(repoDir, 'AGENTS.md'), '# AGENTS\n\nShort router.\n', 'utf8');
  writeFileSync(join(repoDir, 'SECURITY.md'), '# SECURITY\n', 'utf8');
  writeFileSync(join(repoDir, 'DECISIONS.md'), '# DECISIONS\n', 'utf8');
  writeFileSync(join(repoDir, 'README.md'), 'scripts/app.mjs docs/agent-notes/INDEX.md docs/agent-notes/PROJECT_CONTEXT.md\n', 'utf8');
  writeFileSync(join(repoDir, 'scripts', 'app.mjs'), '// app\n', 'utf8');
  writeFileSync(join(repoDir, 'changelog.md'), '# Changelog\n\n## v0.1.0 — 2026-12-01\n', 'utf8');
  writeFileSync(join(repoDir, 'plans', '00-handoff-index.md'), '| `01` | `TD-001` | [`01-init.md`](01-init.md) |\n', 'utf8');
  writeFileSync(join(repoDir, 'plans', '01-init.md'), '# Plan 01\n', 'utf8');
  writeFileSync(
    join(repoDir, 'To Do List.md'),
    [
      '# To Do List',
      '> **下一個可用編號**：`TD-003`',
      '',
      '## 待辦項目',
      '### [A] TD-001 — High priority',
      '- **Plan**：[`plans/01-init.md`](plans/01-init.md)',
      '### [B] TD-002 — Medium priority',
      '',
      '## 已完成項目',
      '',
    ].join('\n'),
    'utf8',
  );
  writeFileSync(
    join(repoDir, 'docs', 'agent-notes', 'PROJECT_CONTEXT.md'),
    [
      '# PROJECT_CONTEXT',
      '## 1. 專案定位與當前基線',
      'Core baseline.',
      '## 2. 明確非目標與禁止漂移邊界（Non-Goals）',
      'No bloat.',
      '## 3. 核心架構與領域不變量（Core Invariants）',
      'Pure Node.',
      '## 4. 新 Agent 冷啟動接手動線',
      'Read AGENTS.md first.',
    ].join('\n'),
    'utf8',
  );
  writeFileSync(
    join(repoDir, 'docs', 'agent-notes', 'INDEX.md'),
    '# Index\n\n- [`runtime.md`](runtime.md)\n',
    'utf8',
  );
  writeFileSync(
    join(repoDir, 'docs', 'agent-notes', 'runtime.md'),
    [
      '# Runtime Note',
      '',
      '> **Scope Paths**: `scripts/app.mjs`',
      '> **Last Verified**: 2026-12-10',
      '> **Capacity**: Max 10 entries / 150 lines',
      '',
      '### [NOTE-001] Sample',
      'Valid note.',
    ].join('\n'),
    'utf8',
  );
}

test('preflight-git blocks duplicate task/branch collisions, warns/blocks scope overlap, and supports heartbeat', () => {
  const { sandboxDir, repoDir } = initGitSandbox();
  try {
    const first = claimLease({
      cwd: repoDir,
      agentId: 'worker-a',
      task: 'TD-101',
      branch: 'feat/td-101-auth',
      paths: 'src/auth',
    });
    assert.equal(first.ok, true);

    assert.throws(
      () =>
        claimLease({
          cwd: repoDir,
          agentId: 'worker-b',
          task: 'TD-101',
          branch: 'feat/td-102-other',
        }),
      /任務碰撞/,
    );

    assert.throws(
      () =>
        claimLease({
          cwd: repoDir,
          agentId: 'worker-b',
          task: 'TD-102',
          branch: 'feat/td-101-auth',
        }),
      /分支碰撞/,
    );

    const warnLease = claimLease({
      cwd: repoDir,
      agentId: 'worker-b',
      task: 'TD-102',
      branch: 'feat/td-102-auth-fix',
      paths: 'src/auth/login.js',
      strictScopes: false,
    });
    assert.equal(warnLease.scopeWarnings.length, 1);

    assert.throws(
      () =>
        claimLease({
          cwd: repoDir,
          agentId: 'worker-c',
          task: 'TD-103',
          branch: 'feat/td-103-auth-strict',
          paths: 'src/auth',
          strictScopes: true,
        }),
      /嚴格範圍隔離阻斷/,
    );

    const hb = heartbeatLease({ cwd: repoDir, agentId: 'worker-a' });
    assert.equal(hb.ok, true);
    assert.ok(hb.payload.updatedAt);
  } finally {
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test('preflight-git enforces ref whitelist for main/branch, fails closed, and keeps errors redacted', () => {
  const validRefs = [
    'main',
    'master',
    'origin/main',
    'feat/td-004-preflight-ref-whitelist',
    'release/2026.12',
  ];
  for (const ref of validRefs) {
    assert.equal(validateGitRef(ref, '--main'), ref);
  }

  const unsafeRefs = [
    '',
    '-main',
    '--upload-pack=evil',
    'main..backup',
    'main;touch pwned',
    '$(touch pwned)',
    'main\nSECRET=1',
    'refs/heads/main\u0000',
    'main branch',
  ];
  for (const ref of unsafeRefs) {
    assert.throws(() => validateGitRef(ref, '--main'), /無效的 --main/);
  }

  // 錯誤訊息不得回顯原始輸入（含敏感疑似值或控制字元）
  const secretLikeRef = `${['ghp', 'A'.repeat(24)].join('_')};rm -rf /`;
  try {
    validateGitRef(secretLikeRef, '--branch');
    assert.fail('expected validateGitRef to reject secret-like ref');
  } catch (error) {
    assert.ok(error instanceof Error);
    assert.match(error.message, /^無效的 --branch/);
    assert.ok(!error.message.includes('ghp_'));
    assert.ok(!error.message.includes('rm -rf'));
    assert.ok(!error.message.includes('\n'));
  }

  const { sandboxDir, repoDir } = initGitSandbox();
  try {
    assert.deepEqual(detectBaseRef(repoDir, 'main'), { mainBranch: 'main', baseRef: 'main' });
    assert.throws(() => detectBaseRef(repoDir, '--upload-pack=evil'), /無效的 --main/);

    const scriptPath = join(REPO_ROOT, 'scripts', 'preflight-git.mjs');
    const cliOk = spawnSync(
      process.execPath,
      [scriptPath, '--main', 'main', '--branch', 'feat/td-004-cli-ok'],
      { cwd: repoDir, encoding: 'utf8', shell: false },
    );
    assert.equal(cliOk.status, 0);
    assert.match(cliOk.stdout, /MODE=BRANCH/);

    const okRes = inspectPreflight({ cwd: repoDir, main: 'main', branch: 'feat/td-004-ref-ok' });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.mode, 'BRANCH');

    const badMainRes = inspectPreflight({
      cwd: repoDir,
      main: '--upload-pack=evil',
      branch: 'feat/td-004-ref-ok',
    });
    assert.equal(badMainRes.ok, false);
    assert.match(badMainRes.error, /無效的 --main/);
    assert.ok(!badMainRes.error.includes('--upload-pack'));

    const badBranchRes = inspectPreflight({
      cwd: repoDir,
      main: 'main',
      branch: 'feat/td-004;touch-pwned',
    });
    assert.equal(badBranchRes.ok, false);
    assert.match(badBranchRes.error, /無效的 --branch/);
    assert.ok(!badBranchRes.error.includes('touch-pwned'));

    for (const badBranch of [
      '-b',
      'feat/td-004..x',
      'feat/td-004;touch-pwned',
      'feat/td-004\nSECRET=1',
    ]) {
      assert.throws(
        () =>
          claimLease({
            cwd: repoDir,
            agentId: 'worker-bad-ref',
            task: 'TD-104',
            branch: badBranch,
            paths: 'src/auth',
          }),
        /無效的 branch/,
      );
    }
    assert.equal(existsSync(join(repoDir, '.agent-locks', 'worker-bad-ref.json')), false);

    const okLease = claimLease({
      cwd: repoDir,
      agentId: 'worker-ref-ok',
      task: 'TD-105',
      branch: 'sec/td-105-ref-ok',
      paths: 'src/auth',
    });
    assert.equal(okLease.ok, true);
    assert.equal(okLease.payload.branch, 'sec/td-105-ref-ok');

    const cliBadMain = spawnSync(process.execPath, [scriptPath, '--main', '--upload-pack=evil'], {
      cwd: repoDir,
      encoding: 'utf8',
      shell: false,
    });
    assert.equal(cliBadMain.status, 2);
    assert.match(cliBadMain.stderr, /\[preflight\] ERROR: 無效的 --main/);
    assert.ok(!cliBadMain.stderr.includes('--upload-pack'));

    const cliBadBranch = spawnSync(
      process.execPath,
      [scriptPath, '--main', 'main', '--branch', 'feat/x;id'],
      { cwd: repoDir, encoding: 'utf8', shell: false },
    );
    assert.equal(cliBadBranch.status, 2);
    assert.match(cliBadBranch.stderr, /無效的 --branch/);

    const cliBadClaim = spawnSync(
      process.execPath,
      [scriptPath, '--claim', 'worker-cli-bad', '--task', 'TD-106', '--branch', '-x'],
      { cwd: repoDir, encoding: 'utf8', shell: false },
    );
    assert.equal(cliBadClaim.status, 1);
    assert.match(cliBadClaim.stderr, /無效的 branch/);
    assert.equal(existsSync(join(repoDir, '.agent-locks', 'worker-cli-bad.json')), false);
  } finally {
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test('worktree-manager orchestrates parallel worktrees, slots, brief, checkpoint, verify-scope, NxN conflicts, cleanup, and gc', () => {
  const { sandboxDir, repoDir } = initGitSandbox();
  try {
    const wt1 = createManagedWorktree({
      cwd: repoDir,
      agentId: 'worker-101',
      task: 'TD-101',
      branch: 'feat/td-101-auth',
      paths: 'src/auth',
      strictScopes: true,
      basePort: 4000,
    });
    assert.equal(wt1.ok, true);
    assert.equal(wt1.slot, 1);
    assert.equal(wt1.portOffset, 100);
    assert.equal(wt1.suggestedAppPort, 4100);
    const env1 = JSON.parse(readFileSync(join(wt1.worktreePath, '.worktree-env.json'), 'utf8'));
    assert.equal(env1.slot, 1);
    assert.equal(env1.suggestedAppPort, 4100);

    const wt2 = createManagedWorktree({
      cwd: repoDir,
      agentId: 'worker-102',
      task: 'TD-102',
      branch: 'feat/td-102-billing',
      paths: 'src/billing',
      strictScopes: true,
      basePort: 4000,
    });
    assert.equal(wt2.slot, 2);
    assert.equal(wt2.suggestedAppPort, 4200);

    const cp = checkpointAgent({
      cwd: repoDir,
      agentId: 'worker-101',
      status: 'blocked',
      note: 'Waiting on shared schema',
    });
    assert.equal(cp.payload.status, 'blocked');

    const brief = buildAgentBrief({ cwd: repoDir, agentId: 'worker-101' });
    assert.equal(brief.task, 'TD-101');
    assert.equal(brief.matchedPlan, 'plans/01-td-101-auth-plan.md');
    assert.equal(brief.lastCheckpointNote, 'Waiting on shared schema');
    assert.ok(brief.coldStartReadingList.includes('docs/agent-notes/PROJECT_CONTEXT.md'));

    // In-scope edit passes verify-scope
    writeFileSync(join(wt1.worktreePath, 'src', 'auth', 'login.js'), 'export const auth = 2;\n', 'utf8');
    const scopeOk = verifyAgentScope({ cwd: repoDir, agentId: 'worker-101', main: 'main' });
    assert.equal(scopeOk.ok, true);
    assert.deepEqual(scopeOk.violations, []);

    // Out-of-scope edit fails verify-scope AND creates NxN conflict with wt2 when committed
    writeFileSync(join(wt1.worktreePath, 'src', 'billing', 'invoice.js'), 'export const bill = 99;\n', 'utf8');
    const scopeFail = verifyAgentScope({ cwd: repoDir, agentId: 'worker-101', main: 'main' });
    assert.equal(scopeFail.ok, false);
    assert.deepEqual(scopeFail.violations, ['src/billing/invoice.js']);

    // Cleanup refuses dirty worktree unless --force
    assert.throws(
      () => cleanupManagedWorktree({ cwd: repoDir, agentId: 'worker-101' }),
      /尚有未提交／未追蹤變更/,
    );

    // Commit conflicting edit on both wt1 and wt2 to test NxN merge-tree conflict matrix
    runGit(['add', '-A'], wt1.worktreePath);
    runGit(['commit', '-m', 'feat: edit billing from wt1'], wt1.worktreePath);

    writeFileSync(join(wt2.worktreePath, 'src', 'billing', 'invoice.js'), 'export const bill = 42;\n', 'utf8');
    runGit(['add', '-A'], wt2.worktreePath);
    runGit(['commit', '-m', 'feat: edit billing from wt2'], wt2.worktreePath);

    const status = getOrchestrationStatus({ cwd: repoDir, main: 'main' });
    assert.equal(status.activeLeases.length, 2);
    assert.equal(status.scopeAudit['worker-101'].ok, false);
    assert.equal(status.pairwiseConflicts.length, 1);
    assert.equal(status.pairwiseConflicts[0].conflict, true);

    // Cleanup cleanly once committed (without --delete-branch since unmerged)
    const cleaned1 = cleanupManagedWorktree({ cwd: repoDir, agentId: 'worker-101' });
    assert.equal(cleaned1.ok, true);
    assert.equal(cleaned1.worktreeRemoved, true);
    assert.equal(cleaned1.leaseReleased, true);
    assert.equal(existsSync(wt1.worktreePath), false);

    // Force-delete wt2 worktree directory manually & mark lock stale to test gc
    rmSync(wt2.worktreePath, { recursive: true, force: true });
    const staleLockPath = join(repoDir, '.agent-locks', 'worker-102.json');
    const staleData = JSON.parse(readFileSync(staleLockPath, 'utf8'));
    const oldDate = new Date(Date.now() - 10 * 3600 * 1000).toISOString();
    staleData.updatedAt = oldDate;
    staleData.claimedAt = oldDate;
    writeFileSync(staleLockPath, JSON.stringify(staleData), 'utf8');
    const oldTime = new Date(Date.now() - 10 * 3600 * 1000);
    utimesSync(staleLockPath, oldTime, oldTime);

    const gcRes = gcStaleLeases({ cwd: repoDir, ttlHours: 4 });
    assert.deepEqual(gcRes.removed, ['worker-102']);
    assert.equal(existsSync(staleLockPath), false);
  } finally {
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test('verifyDocs passes on current repo and catches progressive-disclosure, anti-drift, link, priority, and orphan regressions', () => {
  const realRes = verifyDocs({ repoRoot: REPO_ROOT, maxStaleDays: 90, strict: true });
  assert.equal(realRes.ok, true, `Expected real repo verifyDocs ok, got: ${realRes.errors.join('; ')}`);

  const tempDir = mkdtempSync(join(tmpdir(), 'ut-anti-rot-'));
  try {
    buildValidDocsFixture(tempDir);
    const okRes = verifyDocs({ repoRoot: tempDir, maxStaleDays: 90, now: '2026-12-13', strict: true });
    assert.equal(okRes.ok, true, `Expected fixture ok, got: ${okRes.errors.join('; ')}`);

    // Break multiple invariants at once
    writeFileSync(join(tempDir, 'AGENTS.md'), Array(125).fill('line').join('\n'), 'utf8');
    writeFileSync(join(tempDir, 'docs', 'agent-notes', 'PROJECT_CONTEXT.md'), '# Short\n', 'utf8');
    writeFileSync(join(tempDir, 'plans', '02-orphan.md'), '# Orphan [bad](missing.md)\n', 'utf8');
    writeFileSync(
      join(tempDir, 'docs', 'agent-notes', 'orphan-note.md'),
      '> **Scope Paths**: `scripts/does-not-exist.mjs`\n> **Last Verified**: 2020-01-01\n',
      'utf8',
    );
    writeFileSync(
      join(tempDir, 'To Do List.md'),
      [
        '# To Do List',
        '> **下一個可用編號**：`TD-003`',
        '## 待辦項目',
        '### [C] TD-001 — Low',
        '### [A] TD-002 — High after Low',
        '## 已完成項目',
      ].join('\n'),
      'utf8',
    );

    const failRes = verifyDocs({ repoRoot: tempDir, maxStaleDays: 90, now: '2026-12-13', strict: true });
    assert.equal(failRes.ok, false);
    assert.ok(failRes.errors.some((e) => e.includes('AGENTS.md 超過漸進式披露行數上限')));
    assert.ok(failRes.errors.some((e) => e.includes('PROJECT_CONTEXT.md 缺少必要章節')));
    assert.ok(failRes.errors.some((e) => e.includes('孤兒計劃書')));
    assert.ok(failRes.errors.some((e) => e.includes('斷裂相對連結')));
    assert.ok(failRes.errors.some((e) => e.includes('孤兒筆記')));
    assert.ok(failRes.errors.some((e) => e.includes('綁定的程式碼路徑不存在')));
    assert.ok(failRes.errors.some((e) => e.includes('已過期')));
    assert.ok(failRes.errors.some((e) => e.includes('優先級排序錯誤')));
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('ci-guard passes on real repo and blocks tracked redlines, secrets, and changelog history tampering', () => {
  const realGuard = runCiGuard({ repoRoot: REPO_ROOT, baseRef: 'origin/main' });
  assert.equal(realGuard.ok, true, `Expected real repo ci-guard ok, got: ${realGuard.errors.join('; ')}`);

  const { sandboxDir, repoDir } = initGitSandbox();
  try {
    const cleanGuard = runCiGuard({ repoRoot: repoDir, baseRef: 'main' });
    assert.equal(cleanGuard.ok, true);

    // 1. Track a redline file (.env) and .agent-locks file
    writeFileSync(join(repoDir, '.env'), 'SECRET=1\n', 'utf8');
    mkdirSync(join(repoDir, '.agent-locks'), { recursive: true });
    writeFileSync(join(repoDir, '.agent-locks', 'bad.json'), '{}', 'utf8');
    runGit(['add', '-f', '.env', '.agent-locks/bad.json'], repoDir);

    // 2. Track a synthetic secret token (assembled dynamically so test file itself stays clean)
    const fakePat = ['ghp', 'a'.repeat(36)].join('_');
    writeFileSync(join(repoDir, 'leaked.txt'), `token=${fakePat}\n`, 'utf8');
    runGit(['add', 'leaked.txt'], repoDir);

    // 3. Mutate historical changelog entry
    writeFileSync(
      join(repoDir, 'changelog.md'),
      '# Changelog\n\n## v0.2.0 — 2026-12-13\nNew.\n\n## v0.1.0 — 2026-12-01\n\nRewritten history!\n',
      'utf8',
    );

    const badGuard = runCiGuard({ repoRoot: repoDir, baseRef: 'main' });
    assert.equal(badGuard.ok, false);
    assert.ok(badGuard.errors.some((e) => e.includes('.env')));
    assert.ok(badGuard.errors.some((e) => e.includes('.agent-locks/bad.json')));
    assert.ok(badGuard.errors.some((e) => e.includes('GitHub Token')));
    assert.ok(badGuard.errors.some((e) => e.includes('違反歷史不可變原則')));
  } finally {
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test('ci-guard validates TD-XXX PR title convention and supports --pr-title-env safely', () => {
  const validTitles = [
    'TD-005',
    'TD-005: Enforce PR naming',
    'TD-005 — 新增規範',
    'TD-005 - fix check',
    'TD-005 / TD-006: Batch update',
    'TD-1234 summary with space',
  ];
  for (const title of validTitles) {
    const res = checkPrTitle(title);
    assert.equal(res.ok, true, `Expected valid PR title '${title}', got: ${res.errors.join('; ')}`);
    assert.equal(res.checked, true);
  }

  const invalidTitles = [
    'feat(ci): add check (TD-005)',
    'td-005: lowercase',
    'TD-05: too short',
    'TD-005:',
    'TD-005extra',
    'Update docs',
    '',
    'TD-005\ninjected',
    '$(echo pwned)',
  ];
  for (const title of invalidTitles) {
    const res = checkPrTitle(title);
    assert.equal(res.ok, false, `Expected invalid PR title '${title}' to fail`);
    assert.equal(res.checked, true);
  }

  const omitted = runCiGuard({ repoRoot: REPO_ROOT });
  assert.equal(omitted.prTitleCheck.checked, false);
  assert.equal(omitted.prTitleCheck.ok, true);

  const cliPass = execFileSync(
    process.execPath,
    ['scripts/ci-guard.mjs', '--pr-title-env', 'TEST_PR_TITLE'],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: { ...process.env, TEST_PR_TITLE: 'TD-005: Valid PR title via env' },
      shell: false,
    },
  );
  assert.match(cliPass, /prTitleChecked=true/);

  assert.throws(() => {
    execFileSync(
      process.execPath,
      ['scripts/ci-guard.mjs', '--pr-title-env', 'TEST_PR_TITLE'],
      {
        cwd: REPO_ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, TEST_PR_TITLE: 'feat: missing td prefix' },
        shell: false,
      },
    );
  });
});

test('worktree-manager pathKey normalizes Windows drive/path casing and blocks primary-root cleanup', () => {
  assert.equal(pathKey('C:\\Temp\\Repo', 'win32'), pathKey('c:\\temp\\repo', 'win32'));
  assert.notEqual(pathKey('/tmp/Repo', 'linux'), pathKey('/tmp/repo', 'linux'));

  const { sandboxDir, repoDir } = initGitSandbox();
  try {
    claimLease({
      cwd: repoDir,
      agentId: 'primary-guard',
      task: 'TD-999',
      branch: 'sec/td-999-guard-check',
    });

    const lockFile = join(repoDir, '.agent-locks', 'primary-guard.json');
    const lockData = JSON.parse(readFileSync(lockFile, 'utf8'));
    lockData.worktreePath =
      process.platform === 'win32'
        ? repoDir.replace(/^([A-Za-z]):/, (_, d) => `${d === d.toUpperCase() ? d.toLowerCase() : d.toUpperCase()}:`)
        : `${repoDir}/.`;
    writeFileSync(lockFile, JSON.stringify(lockData, null, 2), 'utf8');

    assert.throws(
      () => cleanupManagedWorktree({ cwd: repoDir, agentId: 'primary-guard' }),
      /拒絕清理主工作區/,
    );
  } finally {
    rmSync(sandboxDir, { recursive: true, force: true });
  }
});

test('review protocol docs stay aligned on reduced re-review and SECURITY carve-out', () => {
  const agents = readFileSync(new URL('../AGENTS.md', import.meta.url), 'utf8');
  const review = readFileSync(new URL('../docs/REVIEW_AGENTS.md', import.meta.url), 'utf8');
  const decisions = readFileSync(new URL('../DECISIONS.md', import.meta.url), 'utf8');
  const multi = readFileSync(new URL('../docs/MULTI_AGENT_ORCHESTRATION.md', import.meta.url), 'utf8');
  const plan = readFileSync(
    new URL('../plans/04-td-006-leader-single-interface-plan.md', import.meta.url),
    'utf8',
  );
  for (const text of [agents, review, decisions, multi, plan]) {
    assert.match(text, /批准人/);
    assert.match(text, /reviewed_sha/);
    assert.match(text, /事後補記/);
    assert.match(text, /禁外部 URL/);
    assert.match(text, /`SECURITY` 類 finding 一律三方全量重審/);
    assert.match(text, /不得(以任何理由)?縮減/);
  }
  assert.match(agents, /縮減重審僅限 Developer 書面批准/);
  assert.match(review, /於審查前建立/);
  assert.match(decisions, /於審查前建立/);
  assert.match(multi, /於審查前建立/);
  assert.match(plan, /於審查前建立/);
});
