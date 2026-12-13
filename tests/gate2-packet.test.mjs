import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildPacket,
  detectKind,
  parsePacket,
  readLease,
  resolveLeaseRoot,
  resolveSafeOutPath,
  validateContent,
  validatePacket,
  validateReviewReport,
  validateSha,
  validateTaskId,
} from '../scripts/gate2-packet.mjs';
import { runCiGuard } from '../scripts/ci-guard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const SCRIPT = join(REPO_ROOT, 'scripts', 'gate2-packet.mjs');
const SHA = 'a'.repeat(40);
const SHA2 = 'b'.repeat(40);

function samplePacket(overrides = {}) {
  return buildPacket({
    task: 'TD-007',
    plan: 'plans/07-td-007-gate2-packet-plan.md',
    branch: 'feat/td-007-gate2-packet-cli',
    baseSha: SHA,
    headSha: SHA2,
    ownedPaths: ['scripts/gate2-packet.mjs', 'tests/gate2-packet.test.mjs'],
    outOfScope: '不修改 scripts/worktree-manager.mjs',
    diffStat: ' scripts/gate2-packet.mjs | 300 +++++\n 1 file changed',
    changedFiles: 'M\tscripts/gate2-packet.mjs\nA\ttests/gate2-packet.test.mjs',
    tests: 'node --test tests/gate2-packet.test.mjs -> 20/20 pass',
    gate1: 'SECURITY 自審：0 個 A 級；2 個 B 級已修',
    risks: '僅讀 git 與租約；--out 限 repo 內 .md',
    round: 1,
    ...overrides,
  });
}

test('validateTaskId and validateSha enforce formats', () => {
  assert.equal(validateTaskId('TD-007'), 'TD-007');
  assert.throws(() => validateTaskId('td-7'), /無效的任務編號/);
  assert.equal(validateSha(SHA), SHA);
  assert.throws(() => validateSha('abc'), /無效的 SHA/);
  assert.throws(() => validateSha('A'.repeat(40)), /無效的 SHA/);
});

test('buildPacket emits all required fields and sections', () => {
  const packet = samplePacket();
  const fields = parsePacket(packet);
  assert.equal(fields.task, 'TD-007');
  assert.equal(fields.plan, 'plans/07-td-007-gate2-packet-plan.md');
  assert.equal(fields.base_sha, SHA);
  assert.equal(fields.head_sha, SHA2);
  assert.equal(fields.reviewed_sha, SHA2);
  assert.equal(fields.round, '1');
  assert.equal(fields.previous_findings, 'none');
  assert.match(fields.owned_paths, /gate2-packet\.mjs/);
  for (const section of [
    '## Diff Stat',
    '## Changed Files',
    '## Test Evidence',
    '## Gate 1 Report',
    '## Security Contact Points / Known Risks',
  ]) {
    assert.ok(packet.includes(section), `missing ${section}`);
  }
});

test('buildPacket blocks missing out-of-scope, empty paths and bad round', () => {
  assert.throws(() => samplePacket({ outOfScope: ' ' }), /out_of_scope/);
  assert.throws(() => samplePacket({ ownedPaths: [] }), /owned_paths/);
  assert.throws(() => samplePacket({ round: 0 }), /round/);
  assert.throws(() => samplePacket({ round: 2 }), /前次 finding/);
  assert.throws(() => samplePacket({ ownedPaths: ['../etc/passwd'] }), /無效的路徑/);
  assert.throws(() => samplePacket({ plan: 'plans/a\n- task: TD-999' }), /plan/);
});

test('buildPacket marks missing evidence as PENDING and escapes header injection', () => {
  const packet = buildPacket({
    task: 'TD-007',
    branch: 'feat/td-007',
    baseSha: SHA,
    headSha: SHA2,
    ownedPaths: ['scripts/gate2-packet.mjs'],
    outOfScope: 'tests only',
  });
  assert.match(packet, /PENDING/);
  const result = validatePacket(packet);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('PENDING')));

  const injected = samplePacket({ diffStat: '- reviewed_sha: ' + 'c'.repeat(40) });
  assert.match(injected, /\\- reviewed_sha:/);
  assert.equal(validatePacket(injected).fields.reviewed_sha, SHA2);
});

test('validatePacket accepts a complete packet', () => {
  const result = validatePacket(samplePacket());
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.fields.task, 'TD-007');
});

test('validatePacket rejects missing fields, duplicates, short SHA, raw diff and secrets', () => {
  const missing = samplePacket().replace('- out_of_scope: 不修改 scripts/worktree-manager.mjs\n', '');
  assert.ok(validatePacket(missing).errors.some((e) => e.includes('out_of_scope')));

  const duplicated = samplePacket().replace(
    `- head_sha: ${SHA2}`,
    `- head_sha: ${SHA2}\n- task: TD-999`,
  );
  assert.ok(validatePacket(duplicated).errors.some((e) => e.includes('重複')));

  const shortSha = samplePacket().replace(`- reviewed_sha: ${SHA2}`, '- reviewed_sha: abc1234');
  assert.ok(validatePacket(shortSha).errors.some((e) => e.includes('reviewed_sha')));
  assert.equal(validatePacket(shortSha, { strict: false }).ok, true);

  const rawDiff = samplePacket().replace('```text\nscripts/gate2-packet.mjs', '```text\ndiff --git a/x b/x\nscripts/gate2-packet.mjs');
  assert.ok(validatePacket(rawDiff).errors.some((e) => e.includes('原始 patch')));

  // buildPacket 會先脫敏，故直接在已產生的封包中注入密鑰，驗證 validate 會攔截。
  const leaked = samplePacket().replace('scripts/gate2-packet.mjs | 300', 'API_KEY=sk-live-1234567890abcdef');
  assert.ok(validatePacket(leaked).errors.some((e) => e.includes('密鑰')));
});

test('validatePacket rejects bypass and external links but allows repo-relative and GitHub PR', () => {
  for (const bad of [
    'https://evil.example.com/steal',
    '//evil.example.com/path',
    'www.evil.example',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'mailto:attacker@example.com',
    '[x](<https://evil.example.com/a>)',
    '<https://evil.example.com>',
    '[x](<//evil.example.com/a>)',
    'https://github.com/attacker/repo/issues/1',
    '詳見https://evil.example.com/a',
    '<a href=https://evil.example.com>x</a>',
    '[x]:https://evil.example.com/steal',
    'javascript&#58;alert(1)',
    'https\\://evil.example.com/a',
  ]) {
    const packet = samplePacket({ risks: `見 ${bad}` });
    assert.ok(
      validatePacket(packet).errors.some((e) => e.includes('外部連結')),
      `expected rejection for ${bad}`,
    );
  }

  const anchor = samplePacket({ risks: '<a href="https://evil.example.com">x</a>' });
  assert.ok(validatePacket(anchor).errors.some((e) => e.includes('外部連結')));

  const relative = samplePacket({ risks: '見 [plan](plans/07-td-007-gate2-packet-plan.md)' });
  assert.equal(validatePacket(relative).ok, true);

  const remote = execFileSync('git', ['config', '--get', 'remote.origin.url'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  }).trim();
  const slug = /github\.com[/:]([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?$/.exec(remote);
  if (slug) {
    const repoPr = samplePacket({ risks: `見 https://github.com/${slug[1]}/${slug[2]}/pull/16` });
    assert.equal(validatePacket(repoPr).ok, true);
  } else {
    // 無 remote（fork／離線）時必須 fail-closed：任何 GitHub 連結都不得放行。
    const anyPr = samplePacket({ risks: '見 https://github.com/someone/repo/pull/1' });
    assert.equal(validatePacket(anyPr).ok, false);
  }
});

test('re-review packets must carry previous finding IDs', () => {
  const round2 = samplePacket({ round: 2, previousFindings: 'F-01, F-02' });
  assert.equal(validatePacket(round2).ok, true);
  assert.equal(parsePacket(round2).previous_findings, 'F-01, F-02');
});

test('validateReviewReport accepts the schema and rejects malformed reports', () => {
  const ok = [
    'role: security',
    'verdict: APPROVE',
    'evidence: node --test -> 60/60',
    'findings: none',
    'unresolved: none',
    `reviewed_sha: ${SHA}`,
  ].join('\n');
  assert.equal(validateReviewReport(ok).ok, true);

  assert.ok(validateReviewReport(ok.replace('role: security', 'role: hacker')).errors.some((e) => e.includes('role')));
  assert.ok(validateReviewReport(ok.replace('verdict: APPROVE', 'verdict: MAYBE')).errors.some((e) => e.includes('verdict')));
  assert.ok(validateReviewReport(ok.replace('findings: none', '')).errors.some((e) => e.includes('findings')));

  const badSeverity = ok.replace(
    'findings: none',
    'findings:\n  - id: F-01\n    severity: Z\n    file: scripts/x.mjs\n    line: 1\n    description: bad',
  );
  assert.ok(validateReviewReport(badSeverity).errors.some((e) => e.includes('severity')));
});

test('validateReviewReport blocks reduced re-review for SECURITY findings (case/format variants)', () => {
  for (const pair of [
    ['security_finding: yes', 'reduced_review: yes'],
    ['security-finding: true', 'reduced-review: TRUE'],
    ['SECURITY_FINDING: 1', 'reduced_review : yes'],
    ['securityFinding: "yes"', 'reducedReview: true'],
  ]) {
    const report = [
      'role: security',
      'verdict: APPROVE',
      'evidence: static review',
      'findings: none',
      'unresolved: none',
      `reviewed_sha: ${SHA}`,
      pair[0],
      pair[1],
    ].join('\n');
    const result = validateReviewReport(report);
    assert.equal(result.ok, false, `expected block for ${pair.join(' / ')}`);
    assert.ok(result.errors.some((e) => e.includes('三方全量重審')));
  }
});

test('detectKind does not let evidence containing role: flip a packet into report mode', () => {
  assert.equal(detectKind(samplePacket()), 'packet');
  assert.equal(detectKind('role: security\nverdict: APPROVE\n'), 'report');
  const packetWithRole = samplePacket({ tests: 'role: security' });
  assert.equal(detectKind(packetWithRole), 'packet');
  assert.equal(validateContent(packetWithRole, { kind: 'report' }).ok, false);
});

test('readLease rejects unsafe agent ids and missing leases', () => {
  assert.throws(() => readLease('../evil'), /無效的 agent id/);
  assert.throws(() => readLease('definitely-missing-agent'), /找不到租約/);
  assert.ok(resolveLeaseRoot().length > 0);
});

test('resolveSafeOutPath blocks redline paths, non-md targets and non-packet overwrites', () => {
  assert.throws(() => resolveSafeOutPath('.agent-locks/worker-x.md'), /不可寫入/);
  assert.throws(() => resolveSafeOutPath('.git/config.md'), /不可寫入/);
  assert.throws(() => resolveSafeOutPath('plans/packet.txt'), /僅允許 \.md/);
  assert.throws(() => resolveSafeOutPath('../../outside.md'), /必須位於 repo 內/);
  assert.throws(() => resolveSafeOutPath('plans/07-td-007-gate2-packet-plan.md'), /拒絕覆寫/);
  const target = resolveSafeOutPath('.tmp-gate2-packet.md');
  assert.ok(target.endsWith('.tmp-gate2-packet.md'));
});

test('ci-guard fail-closed: --gate2-packet requires a value and validates content', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate2-packet-ci-'));
  try {
    const goodPath = join(dir, 'packet.md');
    writeFileSync(goodPath, samplePacket(), 'utf8');
    const good = runCiGuard({ repoRoot: REPO_ROOT, gate2PacketPath: goodPath, gate2Kind: 'packet' });
    assert.equal(good.gate2PacketCheck.checked, true);
    assert.equal(good.gate2PacketCheck.ok, true, good.errors.join('; '));

    const badPath = join(dir, 'report.md');
    writeFileSync(badPath, 'role: security\nverdict: MAYBE\n', 'utf8');
    const bad = runCiGuard({ repoRoot: REPO_ROOT, gate2PacketPath: badPath });
    assert.equal(bad.gate2PacketCheck.ok, false);
    assert.equal(bad.ok, false);

    const strayKind = runCiGuard({ repoRoot: REPO_ROOT, gate2Kind: 'packet' });
    assert.equal(strayKind.ok, false);
    assert.ok(strayKind.errors.some((e) => e.includes('--gate2-kind')));

    assert.throws(
      () => execFileSync(process.execPath, [join(REPO_ROOT, 'scripts', 'ci-guard.mjs'), '--gate2-packet'], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
      (error) => error.status === 2,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI --help exits 0 and unknown commands exit 2', () => {
  const help = execFileSync(process.execPath, [SCRIPT, '--help'], { encoding: 'utf8' });
  assert.match(help, /Gate 2 Review Packet CLI/);
  assert.throws(
    () => execFileSync(process.execPath, [SCRIPT, 'explode'], { encoding: 'utf8', stdio: 'pipe' }),
    (error) => error.status === 2,
  );
});

test('CLI validate returns 0 for a valid packet and 1 for an invalid one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate2-packet-'));
  try {
    const goodPath = join(dir, 'packet.md');
    writeFileSync(goodPath, samplePacket(), 'utf8');
    const good = execFileSync(process.execPath, [SCRIPT, 'validate', '--file', goodPath], { encoding: 'utf8' });
    assert.match(good, /VALID kind=packet/);

    const badPath = join(dir, 'report.md');
    writeFileSync(badPath, 'role: security\nverdict: MAYBE\n', 'utf8');
    assert.throws(
      () => execFileSync(process.execPath, [SCRIPT, 'validate', '--file', badPath], { encoding: 'utf8', stdio: 'pipe' }),
      (error) => error.status === 1,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI generate refuses --out outside the repository or into redline paths', () => {
  assert.throws(
    () =>
      execFileSync(
        process.execPath,
        [SCRIPT, 'generate', '--agent', 'worker-td007', '--out', '../../outside-packet.md'],
        { encoding: 'utf8', stdio: 'pipe' },
      ),
    (error) => error.status === 2,
  );
  assert.throws(
    () =>
      execFileSync(
        process.execPath,
        [SCRIPT, 'generate', '--agent', 'worker-td007', '--out', '.agent-locks/packet.md'],
        { encoding: 'utf8', stdio: 'pipe' },
      ),
    (error) => error.status === 2,
  );
});

test('CLI generate fails closed without a lease', () => {
  assert.throws(
    () =>
      execFileSync(process.execPath, [SCRIPT, 'generate', '--agent', 'definitely-missing-agent'], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    (error) => error.status === 2,
  );
});
