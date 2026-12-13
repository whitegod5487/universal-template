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
  validatePacket,
  validateReviewReport,
  validateSha,
  validateTaskId,
} from '../scripts/gate2-packet.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = resolve(HERE, '..', 'scripts', 'gate2-packet.mjs');
const SHA = 'a'.repeat(40);
const SHA2 = 'b'.repeat(40);

function samplePacket(overrides = {}) {
  return buildPacket({
    task: 'TD-007',
    branch: 'feat/td-007-gate2-packet-cli',
    baseSha: SHA,
    headSha: SHA2,
    ownedPaths: ['scripts/gate2-packet.mjs', 'tests/gate2-packet.test.mjs'],
    outOfScope: '不修改 scripts/worktree-manager.mjs',
    diffStat: ' scripts/gate2-packet.mjs | 300 +++++\n 1 file changed',
    tests: 'node --test tests/gate2-packet.test.mjs -> 18/18 pass',
    gate1: 'SECURITY 自審：0 個 A 級；2 個 B 級已修',
    risks: '僅讀 git 與租約；--out 為唯一寫入點',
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
  assert.equal(fields.base_sha, SHA);
  assert.equal(fields.head_sha, SHA2);
  assert.equal(fields.reviewed_sha, SHA2);
  assert.equal(fields.round, '1');
  assert.equal(fields.previous_findings, 'none');
  assert.match(fields.owned_paths, /gate2-packet\.mjs/);
  for (const section of [
    '## Diff Stat',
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
});

test('buildPacket marks missing evidence as PENDING instead of inventing it', () => {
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
});

test('validatePacket accepts a complete packet', () => {
  const result = validatePacket(samplePacket());
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.fields.task, 'TD-007');
});

test('validatePacket rejects missing fields, short SHA, raw diff and secrets', () => {
  const missing = samplePacket().replace('- out_of_scope: 不修改 scripts/worktree-manager.mjs\n', '');
  assert.ok(validatePacket(missing).errors.some((e) => e.includes('out_of_scope')));

  const shortSha = samplePacket().replace(`- reviewed_sha: ${SHA2}`, '- reviewed_sha: abc1234');
  assert.ok(validatePacket(shortSha).errors.some((e) => e.includes('reviewed_sha')));
  assert.equal(validatePacket(shortSha, { strict: false }).ok, true);

  const rawDiff = samplePacket().replace('```text\nscripts/gate2-packet.mjs', '```text\ndiff --git a/x b/x\nscripts/gate2-packet.mjs');
  assert.ok(validatePacket(rawDiff).errors.some((e) => e.includes('原始 patch')));

  // buildPacket 會先脫敏，故直接在已產生的封包中注入密鑰，驗證 validate 會攔截。
  const leaked = samplePacket().replace('scripts/gate2-packet.mjs | 300', 'API_KEY=sk-live-1234567890abcdef');
  assert.ok(validatePacket(leaked).errors.some((e) => e.includes('密鑰')));
});

test('validatePacket rejects external links but allows repo-relative and GitHub PR links', () => {
  const external = samplePacket({ risks: '參考 https://evil.example.com/steal' });
  assert.ok(validatePacket(external).errors.some((e) => e.includes('外部連結')));

  const relative = samplePacket({ risks: '見 [plan](plans/07-td-007-gate2-packet-plan.md)' });
  assert.equal(validatePacket(relative).ok, true);

  const repoPr = samplePacket({ risks: '見 https://github.com/whitegod5487/universal-template/pull/16' });
  assert.equal(validatePacket(repoPr).ok, true);
});

test('re-review packets must carry previous finding IDs', () => {
  const round2 = samplePacket({ round: 2, previousFindings: 'F-01, F-02' });
  assert.equal(validatePacket(round2).ok, true);
  const fields = parsePacket(round2);
  assert.equal(fields.previous_findings, 'F-01, F-02');
});

test('validateReviewReport accepts the schema and rejects malformed reports', () => {
  const ok = [
    'role: security',
    'verdict: APPROVE',
    'evidence: node --test -> 44/44',
    'findings: none',
    'unresolved: none',
    `reviewed_sha: ${SHA}`,
  ].join('\n');
  assert.equal(validateReviewReport(ok).ok, true);

  const badRole = ok.replace('role: security', 'role: hacker');
  assert.ok(validateReviewReport(badRole).errors.some((e) => e.includes('role')));

  const badVerdict = ok.replace('verdict: APPROVE', 'verdict: MAYBE');
  assert.ok(validateReviewReport(badVerdict).errors.some((e) => e.includes('verdict')));

  const noFindings = ok.replace('findings: none', '');
  assert.ok(validateReviewReport(noFindings).errors.some((e) => e.includes('findings')));

  const badSeverity = ok.replace(
    'findings: none',
    'findings:\n  - id: F-01\n    severity: Z\n    file: scripts/x.mjs\n    line: 1\n    description: bad',
  );
  assert.ok(validateReviewReport(badSeverity).errors.some((e) => e.includes('severity')));
});

test('validateReviewReport blocks reduced re-review for SECURITY findings', () => {
  const report = [
    'role: security',
    'verdict: APPROVE',
    'evidence: static review',
    'findings: none',
    'unresolved: none',
    `reviewed_sha: ${SHA}`,
    'security_finding: yes',
    'reduced_review: yes',
  ].join('\n');
  const result = validateReviewReport(report);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('三方全量重審')));
});

test('detectKind distinguishes packet and review report', () => {
  assert.equal(detectKind(samplePacket()), 'packet');
  assert.equal(detectKind('role: security\nverdict: APPROVE\n'), 'report');
});

test('readLease rejects unsafe agent ids and missing leases', () => {
  assert.throws(() => readLease('../evil'), /無效的 agent id/);
  assert.throws(() => readLease('definitely-missing-agent'), /找不到租約/);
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

test('CLI generate refuses --out outside the repository', () => {
  assert.throws(
    () =>
      execFileSync(
        process.execPath,
        [SCRIPT, 'generate', '--agent', 'worker-td007', '--out', '../../outside-packet.md'],
        { encoding: 'utf8', stdio: 'pipe' },
      ),
    (error) => error.status === 2,
  );
});

test('CLI generate fails closed without a lease or out-of-scope text', () => {
  assert.throws(
    () =>
      execFileSync(process.execPath, [SCRIPT, 'generate', '--agent', 'definitely-missing-agent'], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    (error) => error.status === 2,
  );
});
