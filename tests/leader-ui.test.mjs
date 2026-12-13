import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  buildDryRunCommand,
  isShellCommand,
  parseArgs,
  promptHidden,
  redactSecret,
  resolveApiKey,
  runRepl,
  summarizeStatus,
  validateKeyEnvName,
  validateReport,
} from '../scripts/leader-ui.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/leader-ui.mjs', import.meta.url));

function run(args, options = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8',
    shell: false,
    timeout: 20000,
    ...options,
  });
}

test('leader-ui redacts session key and common secret patterns', () => {
  const secret = 'sk-super-secret-value-123456';
  const text = `key=${secret} Authorization: Bearer abcdefgh12345678 ghp_${'a'.repeat(20)}`;
  const output = redactSecret(text, secret);
  assert.ok(!output.includes(secret));
  assert.ok(!output.includes('abcdefgh12345678'));
  assert.ok(!output.includes(`ghp_${'a'.repeat(20)}`));
  assert.ok(output.includes('[REDACTED]'));
});

test('leader-ui validates key env names and resolution priority', () => {
  assert.equal(validateKeyEnvName('LEADER_UI_API_KEY'), 'LEADER_UI_API_KEY');
  assert.throws(() => validateKeyEnvName('bad-name'), /無效/);
  assert.throws(() => validateKeyEnvName('lowercase'), /無效/);
  assert.equal(
    resolveApiKey({ env: { LEADER_UI_API_KEY: 'from-env' }, keyEnv: 'LEADER_UI_API_KEY' }),
    'from-env',
  );
  assert.equal(
    resolveApiKey({
      env: { LEADER_UI_API_KEY: 'from-env' },
      keyEnv: 'LEADER_UI_API_KEY',
      keyStdin: 'from-stdin\n',
    }),
    'from-stdin',
  );
});

test('leader-ui report validator accepts template and rejects raw diff or long logs', () => {
  const valid = [
    '## 里程碑摘要（TD-014 / Wave 1）',
    '- 目前狀態：測試中',
    '- 進行中任務：TD-014 / worker-td014 / active',
    '- 需要 Developer 決策：無',
    '- 風險與阻塞：無',
    '- Gate 2／Gate 3 請求：尚未進入 Gate 2',
    '- 下一步：產生派工單',
  ].join('\n');
  assert.equal(validateReport(valid).ok, true);
  assert.equal(validateReport(`${valid}\ndiff --git a/x b/x`).ok, false);
  assert.equal(validateReport(`${valid}\n${'x'.repeat(4001)}`).ok, false);
});

test('leader-ui status summary exposes leases and conflicts without secrets', () => {
  const summary = summarizeStatus({
    mainBranch: 'main',
    baseRef: 'origin/main',
    activeLeases: [
      { agentId: 'worker-a', status: 'active', task: 'TD-999', branch: 'feat/x', ownedPaths: ['a'] },
    ],
    scopeOverlaps: [],
    pairwiseConflicts: [{ conflict: true, branches: ['a', 'b'] }],
  });
  assert.match(summary.text, /活躍租約：1/);
  assert.match(summary.text, /worker-a/);
  assert.equal(summary.conflicts.length, 1);
  assert.ok(!summary.text.includes('sk-'));
});

test('leader-ui only allows whitelisted dry-run actions', () => {
  assert.equal(
    buildDryRunCommand({ action: 'create', agent: 'worker-x', task: 'TD-999', branch: 'feat/x' }),
    'node scripts/worktree-manager.mjs create --agent worker-x --task TD-999 --branch feat/x',
  );
  assert.throws(() => buildDryRunCommand({ action: 'merge' }), /不允許/);
  assert.throws(() => parseArgs(['--merge']), /未知參數/);
});

test('leader-ui CLI help works', () => {
  const result = run(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Leader UI/);
  assert.match(result.stdout, /--key-stdin/);
});

test('leader-ui CLI rejects --api-key and does not echo the value', () => {
  const secret = 'sk-cli-secret-should-not-print';
  for (const args of [['--api-key', secret], [`--api-key=${secret}`]]) {
    const result = run(args);
    assert.equal(result.status, 2);
    const combined = `${result.stdout}${result.stderr}`;
    assert.ok(!combined.includes(secret));
    assert.match(result.stderr, /禁止以命令列傳入 API Key/);
  }
});

test('leader-ui rejects --key-stdin combined with --input -', () => {
  const result = run(['--once', '--input', '-', '--key-stdin'], { input: 'sk-test-key\n' });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /不可與 --input - 併用/);
});

test('leader-ui rejects --prompt-key combined with --input -', () => {
  const result = run(['--once', '--input', '-', '--prompt-key'], { input: 'sk-test-key\n' });
  assert.equal(result.status, 2);
  assert.match(result.stdout, /--prompt-key 不可與 --input - 併用/);
});

test('leader-ui detects shell commands instead of treating them as requests', () => {
  assert.equal(isShellCommand('$env:LEADER_UI_API_KEY="x"'), true);
  assert.equal(isShellCommand('set LEADER_UI_API_KEY=x'), true);
  assert.equal(isShellCommand('set /p LEADER_UI_API_KEY='), true);
  assert.equal(isShellCommand('set VAR = x'), true);
  assert.equal(isShellCommand('export LEADER_UI_API_KEY=x'), true);
  assert.equal(isShellCommand('export X = 1'), true);
  assert.equal(isShellCommand('setx LEADER_UI_API_KEY x'), true);
  assert.equal(isShellCommand('請拆解 TD-014'), false);
  assert.equal(isShellCommand('set up Wave 2 dispatch'), false);
  assert.equal(isShellCommand('export the plan'), false);
});

test('leader-ui REPL prints a hint for shell commands', async () => {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  let output = '';
  stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  const done = runRepl({
    stdin,
    stdout,
    secret: '',
    statusProvider: () => ({ activeLeases: [], scopeOverlaps: [], pairwiseConflicts: [] }),
  });
  stdin.write('$env:LEADER_UI_API_KEY="sk-x"\n');
  stdin.write('/quit\n');
  stdin.end();
  await done;
  assert.match(output, /請先在終端設定環境變數/);
});

test('leader-ui promptHidden rejects non-TTY input', async () => {
  await assert.rejects(() => promptHidden({ stdin: new PassThrough(), stdout: new PassThrough() }), /需要 TTY/);
});

test('leader-ui promptHidden reads value without echoing it', async () => {
  const stdin = new PassThrough();
  stdin.isTTY = true;
  const stdout = new PassThrough();
  let output = '';
  stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  const answerPromise = promptHidden({ stdin, stdout });
  stdin.write('  sk-hidden-123456  \n');
  const answer = await answerPromise;
  assert.equal(answer, 'sk-hidden-123456');
  assert.ok(!output.includes('sk-hidden-123456'));
});

test('leader-ui REPL redacts the session key', async () => {
  const secret = 'sk-repl-secret-value-123456';
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  let output = '';
  stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  const done = runRepl({
    stdin,
    stdout,
    secret,
    statusProvider: () => ({ activeLeases: [], scopeOverlaps: [], pairwiseConflicts: [] }),
  });
  stdin.write(`hello ${secret}\n`);
  stdin.write('/quit\n');
  stdin.end();
  await done;
  assert.ok(!output.includes(secret));
  assert.ok(output.includes('[REDACTED]'));
});

test('leader-ui --once renders leader template and redacts env key from input', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'leader-ui-'));
  try {
    const inputPath = join(sandbox, 'input.txt');
    const secret = 'sk-env-secret-1234567890';
    writeFileSync(inputPath, `請拆解需求，附帶 ${secret}`, 'utf8');
    const result = run(['--once', '--input', inputPath], {
      env: { ...process.env, LEADER_UI_API_KEY: secret },
    });
    assert.equal(result.status, 0);
    assert.match(result.stdout, /## 里程碑摘要/);
    assert.ok(!result.stdout.includes(secret));
    assert.ok(result.stdout.includes('[REDACTED]'));
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('leader-ui rejects --api-key hidden behind option values', () => {
  for (const args of [
    ['--once', '--input', '--api-key=sk-hidden-secret-123456'],
    ['--report', '--api-key=sk-hidden-secret-123456'],
    ['--dry-run', 'create', '--branch', '--api-key=sk-hidden-secret-123456'],
  ]) {
    const result = run(args);
    assert.equal(result.status, 2);
    assert.ok(!`${result.stdout}${result.stderr}`.includes('sk-hidden-secret-123456'));
  }
});

test('leader-ui reports controlled errors for missing files', () => {
  const report = run(['--report', 'missing-report-td014.md']);
  assert.equal(report.status, 1);
  assert.match(report.stdout, /REPORT_UNREADABLE/);
  assert.match(report.stdout, /ENOENT/);
  assert.ok(!report.stderr.includes('node:fs'));

  const once = run(['--once', '--input', 'missing-input-td014.txt']);
  assert.equal(once.status, 2);
  assert.match(once.stdout, /ONCE_ERROR/);
  assert.match(once.stdout, /ENOENT/);
  assert.ok(!once.stderr.includes('node:fs'));
});

test('leader-ui CLI validates report files', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'leader-ui-report-'));
  try {
    const badPath = join(sandbox, 'bad.md');
    writeFileSync(badPath, 'not a leader report', 'utf8');
    const bad = run(['--report', badPath]);
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /REPORT_INVALID/);

    const secretPath = join(sandbox, 'secret.md');
    writeFileSync(
      secretPath,
      ['## 里程碑摘要', '- 目前狀態：sk-report-secret-123456', '- 進行中任務：x', '- 需要 Developer 決策：x', '- 風險與阻塞：x', '- Gate 2／Gate 3 請求：x', '- 下一步：x'].join('\n'),
      'utf8',
    );
    const secret = run(['--report', secretPath]);
    assert.equal(secret.status, 1);
    assert.match(secret.stdout, /疑似密鑰/);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('leader-ui --dry-run prints command and creates no lease', () => {
  const result = run(['--dry-run', 'create', '--agent', 'worker-probe', '--task', 'TD-999', '--branch', 'feat/probe']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /\[dry-run\] node scripts\/worktree-manager\.mjs create/);
  assert.equal(existsSync('.agent-locks/worker-probe.json'), false);
});

test('leader-ui --dry-run rejects shell metacharacters', () => {
  const result = run(['--dry-run', 'create', '--agent', 'worker-x; echo PWNED']);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /不合法/);
});
