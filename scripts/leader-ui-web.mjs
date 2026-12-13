#!/usr/bin/env node
/**
 * Leader Web UI — zero-dependency localhost web interface (TD-014 web variant).
 *
 * Browser UI for Developer input and Leader output. Binds 127.0.0.1 only,
 * requires a per-session token, never persists the API key, and never calls
 * any external network service.
 */

import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  redactSecret,
  renderLeaderReply,
  sanitizeChildEnv,
  summarizeStatus,
  validateReport,
} from './leader-ui.mjs';

const MAX_BODY = 64 * 1024;
const MAX_KEY_LENGTH = 512;
const TOKEN_HEADER = 'x-session-token';
const DEFAULT_PORT = 4317;
const CONTENT_SECURITY_POLICY =
  "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const APP_CSS = `
:root { color-scheme: dark; --bg:#0f1115; --panel:#171a21; --line:#2a2f3a; --text:#e6e9ef; --muted:#9aa3b2; --accent:#4f8cff; }
* { box-sizing: border-box; }
body { margin:0; font-family: ui-sans-serif, system-ui, "Segoe UI", sans-serif; background:var(--bg); color:var(--text); }
header { padding:16px 22px; border-bottom:1px solid var(--line); display:flex; align-items:center; gap:12px; }
header h1 { font-size:18px; margin:0; }
header .badge { font-size:12px; color:var(--muted); border:1px solid var(--line); padding:2px 8px; border-radius:999px; }
main { display:grid; grid-template-columns: 320px 1fr; gap:16px; padding:16px; height: calc(100vh - 62px); }
.panel { background:var(--panel); border:1px solid var(--line); border-radius:12px; padding:14px; display:flex; flex-direction:column; min-height:0; }
.panel h2 { font-size:14px; margin:0 0 10px; color:var(--muted); font-weight:600; }
pre { flex:1; overflow:auto; white-space:pre-wrap; word-break:break-word; font-size:12px; line-height:1.5; margin:0; }
button { background:var(--accent); color:#fff; border:0; border-radius:8px; padding:8px 14px; font-size:13px; cursor:pointer; }
button.secondary { background:transparent; border:1px solid var(--line); color:var(--text); }
.row { display:flex; gap:8px; margin-top:8px; }
textarea, input[type=password] { width:100%; background:#0d0f13; color:var(--text); border:1px solid var(--line); border-radius:8px; padding:10px; font-size:13px; }
textarea { min-height:90px; resize:vertical; }
#log { flex:1; overflow:auto; display:flex; flex-direction:column; gap:10px; padding-right:4px; }
.msg { border:1px solid var(--line); border-radius:10px; padding:10px 12px; white-space:pre-wrap; word-break:break-word; font-size:13px; line-height:1.55; }
.msg.dev { align-self:flex-end; background:#1b2433; border-color:#2f4260; }
.msg.leader { align-self:flex-start; background:#15181f; }
.msg .who { font-size:11px; color:var(--muted); margin-bottom:4px; }
.hint { color:var(--muted); font-size:11px; margin:8px 0 0; line-height:1.5; }
@media (max-width: 860px) { main { grid-template-columns: 1fr; height:auto; } }
`;

const APP_JS = `
const token = document.querySelector('meta[name="leader-token"]').content;
const headers = { 'Content-Type': 'application/json', 'X-Session-Token': token };
const log = document.getElementById('log');
const input = document.getElementById('input');
const keyInput = document.getElementById('key');
const statusPre = document.getElementById('status');
let sessionKey = '';

keyInput.addEventListener('input', () => { sessionKey = keyInput.value; });

function append(who, text) {
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + (who === 'Developer' ? 'dev' : 'leader');
  const label = document.createElement('div');
  label.className = 'who';
  label.textContent = who;
  const body = document.createElement('div');
  body.textContent = text;
  wrap.appendChild(label);
  wrap.appendChild(body);
  log.appendChild(wrap);
  log.scrollTop = log.scrollHeight;
}

async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({ ok: false, error: 'invalid json' }));
  if (!response.ok || data.ok === false) throw new Error(data.error || ('HTTP ' + response.status));
  return data;
}

async function refreshStatus() {
  try {
    const data = await api('/api/status');
    statusPre.textContent = data.summary;
  } catch (error) {
    statusPre.textContent = 'STATUS_ERROR: ' + error.message;
  }
}

async function send() {
  const text = input.value.trim();
  if (!text) return;
  append('Developer', text);
  input.value = '';
  try {
    const data = await api('/api/leader', {
      method: 'POST',
      body: JSON.stringify({ input: text, key: sessionKey }),
    });
    append('Leader', data.reply);
  } catch (error) {
    append('Leader', 'ERROR: ' + error.message);
  }
}

document.getElementById('send').addEventListener('click', send);
document.getElementById('refresh').addEventListener('click', refreshStatus);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    send();
  }
});
refreshStatus();
`;

function html(token) {
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="leader-token" content="${token}">
<title>Leader UI（TD-014）</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header>
  <h1>Leader UI</h1>
  <span class="badge">本機 127.0.0.1 · 零依賴 · 不連網</span>
</header>
<main>
  <section class="panel">
    <h2>Leader 狀態</h2>
    <pre id="status">載入中…</pre>
    <div class="row"><button id="refresh" class="secondary">重新整理</button></div>
    <p class="hint">資料來源：<code>worktree-manager status --json</code>。唯讀，不會建立租約。</p>
  </section>
  <section class="panel">
    <h2>Developer 輸入 → Leader 輸出</h2>
    <div id="log"></div>
    <textarea id="input" placeholder="輸入需求，例如：請把 TD-012 拆成 Wave 並列出下一步"></textarea>
    <input id="key" type="password" placeholder="API Key（可選；只存在此頁記憶體，不會寫入檔案）" autocomplete="off">
    <div class="row">
      <button id="send">送出（Ctrl+Enter）</button>
    </div>
    <p class="hint">MVP 不呼叫外部 LLM；Leader 輸出為固定六欄位模板。Key 僅隨單次請求送到本機 127.0.0.1 作輸出脫敏，不落檔、不寫日誌。</p>
  </section>
</main>
<script src="/app.js"></script>
</body>
</html>`;
}

function safeErrorMessage(error) {
  if (error instanceof SyntaxError) return 'invalid json';
  return redactSecret(error.message);
}

const HTML_ENTITIES = {
  '&': '&' + 'amp;',
  '<': '&' + 'lt;',
  '>': '&' + 'gt;',
  '"': '&' + 'quot;',
  "'": '&' + '#39;',
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...BASE_HEADERS,
    'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    let chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (tooLarge) return;
      if (size > MAX_BODY) {
        tooLarge = true;
        chunks = [];
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('payload too large'), { status: 413 }));
        return;
      }
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

export function createLeaderWebServer({
  token = randomBytes(24).toString('hex'),
  env = process.env,
  statusProvider = readStatus,
} = {}) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new TypeError('session token must be a non-empty string');
  }
  const server = createServer(async (req, res) => {
    const host = req.headers.host || '';
    const hostOk = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host);
    if (!hostOk) {
      json(res, 403, { ok: false, error: 'forbidden host' });
      return;
    }
    const origin = req.headers.origin;
    if (origin && !/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(origin)) {
      json(res, 403, { ok: false, error: 'forbidden origin' });
      return;
    }
    const url = new URL(req.url || '/', `http://${host}`);
    const headerToken = req.headers[TOKEN_HEADER];

    if (req.method === 'GET' && url.pathname === '/style.css') {
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', ...BASE_HEADERS });
      res.end(APP_CSS);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/app.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', ...BASE_HEADERS });
      res.end(APP_JS);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/') {
      if (!safeEqual(url.searchParams.get('token'), token)) {
        json(res, 401, { ok: false, error: 'unauthorized' });
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        ...BASE_HEADERS,
        'Content-Security-Policy': CONTENT_SECURITY_POLICY,
      });
      res.end(html(escapeHtml(token)));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/favicon.ico') {
      res.writeHead(204, BASE_HEADERS);
      res.end();
      return;
    }
    if (!url.pathname.startsWith('/api/')) {
      json(res, 404, { ok: false, error: 'not found' });
      return;
    }
    if (!safeEqual(headerToken, token)) {
      json(res, 401, { ok: false, error: 'unauthorized' });
      return;
    }
    if (req.method === 'POST' && Number(req.headers['content-length'] || 0) > MAX_BODY) {
      req.resume();
      json(res, 413, { ok: false, error: 'payload too large' });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/status') {
      try {
        const summary = summarizeStatus(statusProvider(sanitizeChildEnv(env)));
        json(res, 200, { ok: true, summary: summary.text });
      } catch (error) {
        json(res, 500, { ok: false, error: `status failed (${error.code || 'UNKNOWN'})` });
      }
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/leader') {
      try {
        const body = JSON.parse(await readBody(req));
        const input = String(body.input || '').slice(0, 4000);
        const key = String(body.key || '').slice(0, MAX_KEY_LENGTH);
        const reply = redactSecret(renderLeaderReply(redactSecret(input)), key);
        json(res, 200, { ok: true, reply });
      } catch (error) {
        json(res, error.status || 400, { ok: false, error: safeErrorMessage(error) });
      }
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/report') {
      try {
        const body = JSON.parse(await readBody(req));
        const result = validateReport(String(body.report || ''));
        json(res, 200, { ok: result.ok, errors: result.errors });
      } catch (error) {
        json(res, error.status || 400, { ok: false, error: safeErrorMessage(error) });
      }
      return;
    }

    json(res, 404, { ok: false, error: 'not found' });
  });
  return { server, token };
}

function readStatus(env) {
  const output = execFileSync(
    process.execPath,
    [fileURLToPath(new URL('./worktree-manager.mjs', import.meta.url)), 'status', '--main', 'main', '--json'],
    { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8', env },
  );
  return JSON.parse(output);
}

export function normalizePort(value) {
  const text = String(value);
  if (!/^\d{1,5}$/.test(text)) throw new Error(`無效的 --port：${text}`);
  const port = Number.parseInt(text, 10);
  if (port < 0 || port > 65535) throw new Error(`無效的 --port：${text}`);
  return port;
}

export function parseArgs(argv) {
  const opts = { port: DEFAULT_PORT, open: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--open') opts.open = true;
    else if (arg === '--port' && argv[i + 1]) {
      opts.port = normalizePort(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('-')) {
      throw new Error(`未知參數：${arg}`);
    }
  }
  return opts;
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
    return;
  }
  if (opts.help) {
    process.stdout.write(
      [
        'Leader Web UI（TD-014）— 零依賴本機瀏覽器介面',
        '',
        '用法：',
        '  node scripts/leader-ui-web.mjs [--port 4317] [--open]',
        '',
        '安全：',
        '  - 僅綁定 127.0.0.1，需一次性 session token（啟動時印出 URL）。',
        '  - API Key 只在瀏覽器記憶體與單次請求中傳遞，不落檔、不記日誌。',
        '  - 預設不呼叫任何外部 API。',
      ].join('\n') + '\n',
    );
    return;
  }
  const { server, token } = createLeaderWebServer();
  server.listen(opts.port, '127.0.0.1', () => {
    const address = server.address();
    const url = `http://127.0.0.1:${address.port}/?token=${token}`;
    process.stdout.write(`[leader-web] listening ${url}\n`);
    process.stdout.write('[leader-web] 只在本機可用；請勿把含 token 的 URL 貼給他人。\n');
    if (opts.open) {
      try {
        // URL is built from the validated port and a hex session token only; never pass user input here.
        if (process.platform === 'win32') {
          execFileSync('cmd', ['/c', 'start', '', url], { stdio: 'ignore' });
        } else if (process.platform === 'darwin') {
          execFileSync('open', [url], { stdio: 'ignore' });
        } else {
          execFileSync('xdg-open', [url], { stdio: 'ignore' });
        }
      } catch {
        process.stdout.write('[leader-web] 無法自動開啟瀏覽器，請手動貼上上述 URL。\n');
      }
    }
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
