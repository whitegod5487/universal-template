import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  claimLease,
  inspectPreflight,
  releaseLease,
} from '../scripts/preflight-git.mjs';
import { verifyDocs } from '../scripts/verify-docs.mjs';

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

function collectMarkdownFiles(dir, results = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '.agent-locks') {
      continue;
    }
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectMarkdownFiles(fullPath, results);
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(fullPath);
    }
  }
  return results;
}

function createTempGovernanceRepo(rootDir) {
  mkdirSync(join(rootDir, 'plans'), { recursive: true });
  writeFileSync(join(rootDir, 'AGENTS.md'), '# AGENTS\n', 'utf8');
  writeFileSync(join(rootDir, 'SECURITY.md'), '# SECURITY\n', 'utf8');
  writeFileSync(join(rootDir, 'DECISIONS.md'), '# DECISIONS\n', 'utf8');
  writeFileSync(join(rootDir, 'changelog.md'), '# Changelog\n\n## v0.1.0 — 2026-12-13\n', 'utf8');
  writeFileSync(join(rootDir, 'plans', '01-init.md'), '# Plan\n', 'utf8');
  writeFileSync(
    join(rootDir, 'To Do List.md'),
    [
      '# To Do List',
      '> **下一個可用編號**：`TD-002`',
      '',
      '### [A] TD-001 — Init',
      '- **Plan**：[`plans/01-init.md`](plans/01-init.md)',
      '',
    ].join('\n'),
    'utf8',
  );
}

test('verifyDocs passes on universal-template repository with valid SemVer changelog', () => {
  const result = verifyDocs({ repoRoot: REPO_ROOT });
  assert.equal(result.ok, true, `Expected verifyDocs ok, got errors: ${result.errors.join('; ')}`);
  assert.match(result.changelogVersion ?? '', /^v\d+\.\d+\.\d+$/);
  assert.deepEqual(result.errors, []);
});

test('verifyDocs catches missing files, duplicate TD IDs, bad next ID, and broken plan links', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'ut-verify-docs-'));
  try {
    createTempGovernanceRepo(tempDir);
    assert.equal(verifyDocs({ repoRoot: tempDir }).ok, true);

    writeFileSync(
      join(tempDir, 'To Do List.md'),
      [
        '# To Do List',
        '> **下一個可用編號**：`TD-001`',
        '',
        '### [A] TD-001 — First',
        '### [B] TD-001 — Duplicate',
        '- **Plan**：[`plans/missing-plan.md`](plans/missing-plan.md)',
        '',
      ].join('\n'),
      'utf8',
    );

    const res = verifyDocs({ repoRoot: tempDir });
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes('重複項目編號：TD-001')));
    assert.ok(res.errors.some((e) => e.includes('下一個可用編號')));
    assert.ok(res.errors.some((e) => e.includes('不存在或越界之計劃書')));

    rmSync(join(tempDir, 'SECURITY.md'));
    const missingRes = verifyDocs({ repoRoot: tempDir });
    assert.equal(missingRes.ok, false);
    assert.ok(missingRes.errors.some((e) => e.includes('缺少核心治理檔案：SECURITY.md')));
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('preflight-git detects BRANCH vs WORKTREE isolation and manages leases safely', () => {
  const tempRepo = mkdtempSync(join(tmpdir(), 'ut-preflight-'));
  try {
    runGit(['init', '-b', 'main'], tempRepo);
    runGit(['config', '--local', 'user.name', 'Test'], tempRepo);
    runGit(['config', '--local', 'user.email', 'test@localhost'], tempRepo);
    writeFileSync(join(tempRepo, '.gitignore'), '.agent-locks/\n', 'utf8');
    writeFileSync(join(tempRepo, 'README.md'), '# Test\n', 'utf8');
    runGit(['add', '-A'], tempRepo);
    runGit(['commit', '-m', 'init'], tempRepo);

    const cleanRes = inspectPreflight({ cwd: tempRepo, main: 'main', branch: 'feat/td-002-demo' });
    assert.equal(cleanRes.ok, true);
    assert.equal(cleanRes.mode, 'BRANCH');
    assert.equal(cleanRes.currentBranch, 'main');

    const claimed = claimLease({
      cwd: tempRepo,
      agentId: 'agent-alpha',
      task: 'TD-002',
      branch: 'feat/td-002-demo',
    });
    assert.equal(claimed.ok, true);

    const withOtherLease = inspectPreflight({
      cwd: tempRepo,
      main: 'main',
      branch: 'feat/td-003-other',
      self: 'agent-beta',
    });
    assert.equal(withOtherLease.ok, true);
    assert.equal(withOtherLease.mode, 'WORKTREE');
    assert.equal(withOtherLease.activeLeases.length, 1);

    const released = releaseLease({ cwd: tempRepo, agentId: 'agent-alpha' });
    assert.equal(released.ok, true);
    assert.equal(released.removed, true);

    writeFileSync(join(tempRepo, 'dirty.txt'), 'uncommitted\n', 'utf8');
    const dirtyRes = inspectPreflight({ cwd: tempRepo, main: 'main', branch: 'feat/td-003-other' });
    assert.equal(dirtyRes.ok, true);
    assert.equal(dirtyRes.mode, 'WORKTREE');
    assert.equal(dirtyRes.dirtyFilesCount, 1);
  } finally {
    rmSync(tempRepo, { recursive: true, force: true });
  }
});

test('all repository markdown files contain zero unreplaced project placeholders', () => {
  const forbiddenPlaceholders = [
    'PROJECT_NAME',
    'MAIN_BRANCH',
    'PROJECT_ROOT',
    'TYPECHECK_CMD',
    'LINT_CMD',
    'BUILD_CMD',
    'TEST_CMD',
    'HEALTH_CHECK_CMD',
  ].map((token) => `<${token}>`);

  const mdFiles = collectMarkdownFiles(REPO_ROOT);
  assert.ok(mdFiles.length >= 10, `Expected at least 10 markdown files, found ${mdFiles.length}`);

  const violations = [];
  for (const filePath of mdFiles) {
    const content = readFileSync(filePath, 'utf8');
    for (const placeholder of forbiddenPlaceholders) {
      if (content.includes(placeholder)) {
        violations.push(`${filePath} still contains ${placeholder}`);
      }
    }
  }

  assert.deepEqual(violations, []);
});
