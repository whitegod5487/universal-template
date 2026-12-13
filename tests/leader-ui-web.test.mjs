import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createLeaderWebServer, normalizePort } from '../scripts/leader-ui-web.mjs';

const TOKEN = 'test-token-abcdef123456';
let server;
let base;

before(async () => {
  ({ server } = createLeaderWebServer({
    token: TOKEN,
    statusProvider: () => ({
      mainBranch: 'main',
      baseRef: 'origin/main',
      activeLeases: [
        {
          agentId: 'worker-a',
          status: 'active',
          task: 'TD-999',
          branch: 'feat/x',
          ownedPaths: ['a'],
        },
      ],
      scopeOverlaps: [],
      pairwiseConflicts: [],
    }),
  }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('leader-web serves HTML only with the session token', async () => {
  const unauth = await fetch(`${base}/`);
  assert.equal(unauth.status, 401);

  const wrong = await fetch(`${base}/?token=wrong`);
  assert.equal(wrong.status, 401);

  const ok = await fetch(`${base}/?token=${TOKEN}`);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('content-security-policy') || '', /default-src 'none'/);
  const html = await ok.text();
  assert.match(html, /Leader UI/);
  assert.match(html, /<meta name="leader-token"/);
});

test('leader-web status endpoint requires token and returns summary', async () => {
  const unauth = await fetch(`${base}/api/status`);
  assert.equal(unauth.status, 401);

  const res = await fetch(`${base}/api/status`, { headers: { 'x-session-token': TOKEN } });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.match(data.summary, /活躍租約：1/);
  assert.match(data.summary, /worker-a/);
});

test('leader-web leader endpoint renders six-field reply and redacts key', async () => {
  const secret = 'sk-web-secret-123456';
  const res = await fetch(`${base}/api/leader`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-session-token': TOKEN },
    body: JSON.stringify({ input: `please include ${secret}`, key: secret }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.match(data.reply, /## 里程碑摘要/);
  assert.match(data.reply, /\[REDACTED\]/);
  assert.ok(!data.reply.includes(secret));
});

test('leader-web report endpoint validates leader reports', async () => {
  const res = await fetch(`${base}/api/report`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-session-token': TOKEN },
    body: JSON.stringify({ report: 'not a leader report' }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, false);
  assert.ok(data.errors.length > 0);
});

test('leader-web rejects wrong token, unknown paths and oversized bodies', async () => {
  const wrong = await fetch(`${base}/api/status`, { headers: { 'x-session-token': 'wrong' } });
  assert.equal(wrong.status, 401);

  const unknown = await fetch(`${base}/api/nope`, { headers: { 'x-session-token': TOKEN } });
  assert.equal(unknown.status, 404);

  const traversal = await fetch(`${base}/..%2Fpackage.json`);
  assert.equal(traversal.status, 404);

  const oversized = await fetch(`${base}/api/leader`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-session-token': TOKEN },
    body: JSON.stringify({ input: 'x'.repeat(70 * 1024) }),
  });
  assert.equal(oversized.status, 413);
});

test('leader-web returns a generic error for malformed JSON without echoing the body', async () => {
  const secret = 'sk-leak-check-987654';
  const res = await fetch(`${base}/api/leader`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-session-token': TOKEN },
    body: `{"input": "${secret}"`,
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.error, 'invalid json');
  assert.ok(!JSON.stringify(data).includes(secret));
});

test('leader-web serves static assets without exposing the token', async () => {
  const js = await fetch(`${base}/app.js`);
  assert.equal(js.status, 200);
  const text = await js.text();
  assert.ok(!text.includes(TOKEN));
  assert.equal(js.headers.get('x-content-type-options'), 'nosniff');

  const css = await fetch(`${base}/style.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type') || '', /text\/css/);
  assert.equal(css.headers.get('x-content-type-options'), 'nosniff');
});

test('leader-web escapes the session token embedded in HTML', async () => {
  const raw = 'a"b<c>&d';
  const { server: escapedServer, token } = createLeaderWebServer({
    token: raw,
    statusProvider: () => ({ activeLeases: [], scopeOverlaps: [], pairwiseConflicts: [] }),
  });
  await new Promise((resolve) => escapedServer.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${escapedServer.address().port}`;
  try {
    const res = await fetch(`${origin}/?token=${encodeURIComponent(token)}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(!html.includes('content="a"b<c>&d"'));
    const expected =
      'content="a' + '&' + 'quot;' + 'b' + '&' + 'lt;' + 'c' + '&' + 'gt;' + '&' + 'amp;' + 'd"';
    assert.ok(html.includes(expected), 'token must be HTML-escaped in the meta tag');
  } finally {
    await new Promise((resolve) => escapedServer.close(resolve));
  }
});

test('leader-web rejects an empty session token and validates ports', () => {
  assert.throws(() => createLeaderWebServer({ token: '' }), /non-empty string/);
  assert.equal(normalizePort('0'), 0);
  assert.equal(normalizePort('4317'), 4317);
  assert.equal(normalizePort('65535'), 65535);
  assert.throws(() => normalizePort('65536'), /無效的 --port/);
  assert.throws(() => normalizePort('-1'), /無效的 --port/);
  assert.throws(() => normalizePort('abc'), /無效的 --port/);
});
