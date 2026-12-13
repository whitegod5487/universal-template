/**
 * 文件版本、治理檔案、漸進式披露與防腐化一致性檢查腳本（零依賴）
 *
 * 用法：
 *   node scripts/verify-docs.mjs
 *   node scripts/verify-docs.mjs --root <repoRoot> [--version-doc <relpath>] [--max-stale-days 90] [--strict]
 *
 * 檢查項目：
 *  1) 核心治理檔案存在且非空白：AGENTS.md、SECURITY.md、DECISIONS.md、changelog.md、To Do List.md。
 *  2) 漸進式披露行數預算：AGENTS.md <= 120 行；PROJECT_CONTEXT.md <= 100 行；INDEX.md <= 80 行；主題筆記 <= 150 行且 <= 10 條。
 *  3) PROJECT_CONTEXT.md 防漂移結構完整性檢查。
 *  4) Agent Notes 雙向索引、Scope Paths 存在性與 Last Verified 新鮮度檢查。
 *  5) 全庫 Markdown 相對檔案連結防死鏈與防越界檢查。
 *  6) README.md 檔案導覽同步檢查（防止無主幽靈檔案）。
 *  7) To Do List.md 編號唯一性、下一個可用編號、優先級 A→E 單調性及 plans/ 無孤兒計劃書檢查。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(HERE, '..');

const REQUIRED_GOVERNANCE_FILES = [
  'AGENTS.md',
  'SECURITY.md',
  'DECISIONS.md',
  'changelog.md',
  'To Do List.md',
];

export const LINE_BUDGETS = {
  AGENTS_MD: 120,
  PROJECT_CONTEXT_MD: 100,
  AGENT_NOTES_INDEX_MD: 80,
  AGENT_NOTE_TOPIC_MD: 150,
  AGENT_NOTE_MAX_ENTRIES: 10,
};

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', '.agent-locks']);
const PRIORITY_ORDER = { A: 1, B: 2, C: 3, D: 4, E: 5 };

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/');
}

function countLines(text) {
  const norm = text.replace(/\r\n/g, '\n').replace(/\n$/, '');
  if (!norm) return 0;
  return norm.split('\n').length;
}

function isInsideRepo(repoRoot, targetPath) {
  const rel = relative(resolve(repoRoot), resolve(targetPath));
  return !rel.startsWith('..') && !isAbsolute(rel);
}

function collectFiles(dir, predicate, results = []) {
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const fullPath = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(fullPath, predicate, results);
    } else if (entry.isFile() && predicate(fullPath, entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * 從 `changelog.md` 擷取最新（最頂端）版本號，支援 `vX.Y.Z` 與 `AlphaX.Y.Z`。
 */
export function extractChangelogVersion(markdown) {
  const match = markdown.match(/^##\s+(v\d+\.\d+\.\d+|Alpha\s*\d+\.\d+\.\d+)\b/m);
  if (!match?.[1]) return null;
  return match[1].replace(/\s+/g, '');
}

/**
 * 從指定說明文件前 15 行擷取版本號與 1-based 行號。
 */
export function extractDocVersion(markdown) {
  const lines = markdown.split(/\r?\n/).slice(0, 15);
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i]?.match(/\b(v\d+\.\d+\.\d+|Alpha\s*\d+\.\d+(?:\.\d+)?)\b/);
    if (match?.[1]) {
      return {
        version: match[1].replace(/\s+/g, ''),
        line: i + 1,
      };
    }
  }
  return null;
}

/**
 * 檢查 `To Do List.md` 的 `TD-XXX` 編號唯一性、`下一個可用編號`、優先級 A→E 單調性及 `plans/*.md` 連結存在性。
 */
export function validateTodoList(markdown, repoRoot) {
  const errors = [];
  const seen = new Map();
  const headingRe = /^###\s+\[([A-E])\]\s+(TD-(\d{3,}))\b/gm;
  let maxNum = 0;

  for (const match of markdown.matchAll(headingRe)) {
    const id = match[2];
    const num = Number.parseInt(match[3] ?? '0', 10);
    if (num > maxNum) maxNum = num;
    const count = (seen.get(id) ?? 0) + 1;
    seen.set(id, count);
    if (count === 2) {
      errors.push(`To Do List.md 出現重複項目編號：${id}`);
    }
  }

  const nextMatch = markdown.match(/\*\*下一個可用編號\*\*[：:]\s*`?(TD-(\d{3,}))`?/);
  if (!nextMatch?.[1]) {
    errors.push('To Do List.md 找不到「下一個可用編號」（TD-XXX）');
  } else {
    const nextNum = Number.parseInt(nextMatch[2] ?? '0', 10);
    if (nextNum <= maxNum) {
      errors.push(
        `To Do List.md「下一個可用編號」(${nextMatch[1]}) 必須大於現存最大編號 (TD-${String(maxNum).padStart(3, '0')})`,
      );
    }
  }

  // 檢查「待辦項目」區塊優先級單調性（A -> B -> C -> D -> E）
  const todoSectionMatch = markdown.match(/##\s+待辦項目[^\n]*\n([\s\S]*?)(?:\n##\s+已完成項目|\s*$)/);
  if (todoSectionMatch?.[1]) {
    const activeBody = todoSectionMatch[1].replace(/<!--[\s\S]*?-->/g, '');
    let prevRank = 0;
    let prevLabel = '';
    for (const m of activeBody.matchAll(/^###\s+\[([A-E])\]\s+(TD-\d{3,})\b/gm)) {
      const level = m[1];
      const id = m[2];
      const rank = PRIORITY_ORDER[level] ?? 99;
      if (rank < prevRank) {
        errors.push(
          `To Do List.md「待辦項目」優先級排序錯誤：${id} [${level}] 不可排在 [${prevLabel}] 之後（必須嚴格依 A → B → C → D → E 排列）`,
        );
      }
      prevRank = rank;
      prevLabel = level;
    }
  }

  const resolvedRoot = resolve(repoRoot);
  const linkRe = /\[[^\]]+\]\((plans\/[^)#\s]+\.md)(?:#[^)]*)?\)/g;
  for (const match of markdown.matchAll(linkRe)) {
    const relPath = match[1];
    if (!relPath) continue;
    const targetPath = resolve(resolvedRoot, relPath);
    if (!isInsideRepo(resolvedRoot, targetPath) || !existsSync(targetPath)) {
      errors.push(`To Do List.md 指向不存在或越界之計劃書：${relPath}`);
    }
  }

  return errors;
}

function stripMarkdownCode(markdown) {
  return markdown
    .replace(/````[\s\S]*?````/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/~~~[\s\S]*?~~~/g, '')
    .replace(/``[^\n]*?``/g, '')
    .replace(/`[^`\n]+`/g, '');
}

// 歷史封存檔（changelog 與已完成待辦）不可改寫；其連結允許指向已移除的檔案。
const ARCHIVAL_LINK_EXEMPT = new Set(['changelog.md', 'To Do List.md']);

export function validateMarkdownLinks(repoRoot) {
  const errors = [];
  const mdFiles = collectFiles(repoRoot, (_full, name) => name.endsWith('.md'));
  const linkRe = /(?<!!)\[[^\]]*\]\(([^)]+)\)/g;

  for (const mdPath of mdFiles) {
    const relFromRoot = toPosix(relative(repoRoot, mdPath));
    const isArchival = ARCHIVAL_LINK_EXEMPT.has(relFromRoot);
    const cleaned = stripMarkdownCode(readFileSync(mdPath, 'utf8'));
    const mdDir = dirname(mdPath);

    for (const match of cleaned.matchAll(linkRe)) {
      let rawTarget = (match[1] || '').trim();
      if (!rawTarget) continue;
      if (rawTarget.startsWith('<') && rawTarget.endsWith('>')) {
        rawTarget = rawTarget.slice(1, -1).trim();
      }
      // 去除可選連結標題 [text](path "title")
      rawTarget = rawTarget.split(/\s+["']/, 1)[0].trim();
      if (
        !rawTarget ||
        rawTarget.startsWith('#') ||
        /^(https?:|mailto:|tel:|file:)/i.test(rawTarget)
      ) {
        continue;
      }

      const pathOnly = rawTarget.split('#', 1)[0];
      if (!pathOnly) continue;
      let decoded;
      try {
        decoded = decodeURIComponent(pathOnly);
      } catch {
        decoded = pathOnly;
      }

      const resolvedTarget = resolve(mdDir, decoded);
      if (!isInsideRepo(repoRoot, resolvedTarget)) {
        errors.push(`${relFromRoot} 包含越界相對連結：${rawTarget}`);
        continue;
      }
      if (!existsSync(resolvedTarget) && !isArchival) {
        errors.push(`${relFromRoot} 包含斷裂相對連結（目標不存在）：${rawTarget}`);
      }
    }
  }

  return errors;
}

export function validateAgentNotes(repoRoot, options = {}) {
  const errors = [];
  const notesDir = resolve(repoRoot, 'docs', 'agent-notes');
  const strict = Boolean(options.strict);
  if (!existsSync(notesDir)) {
    if (strict) {
      errors.push('缺少專案記憶目錄：docs/agent-notes/');
    }
    return errors;
  }

  const projectCtxPath = resolve(notesDir, 'PROJECT_CONTEXT.md');
  if (!existsSync(projectCtxPath)) {
    errors.push('缺少全局防漂移記憶檔：docs/agent-notes/PROJECT_CONTEXT.md');
  } else {
    const ctxText = readFileSync(projectCtxPath, 'utf8');
    const ctxLines = countLines(ctxText);
    if (ctxLines === 0) {
      errors.push('docs/agent-notes/PROJECT_CONTEXT.md 不可為空');
    } else if (ctxLines > LINE_BUDGETS.PROJECT_CONTEXT_MD) {
      errors.push(
        `docs/agent-notes/PROJECT_CONTEXT.md 超出行數上限（${ctxLines} > ${LINE_BUDGETS.PROJECT_CONTEXT_MD} 行）`,
      );
    }
    const requiredSections = [
      { label: '專案定位與當前基線', regex: /^##\s+.*專案定位/m },
      { label: '明確非目標與禁止漂移邊界（Non-Goals）', regex: /^##\s+.*(?:非目標|Non-Goals)/m },
      { label: '核心架構與領域不變量（Core Invariants）', regex: /^##\s+.*(?:不變量|Invariants)/m },
      { label: '新 Agent 冷啟動接手動線', regex: /^##\s+.*冷啟動/m },
    ];
    for (const sec of requiredSections) {
      if (!sec.regex.test(ctxText)) {
        errors.push(`docs/agent-notes/PROJECT_CONTEXT.md 缺少必要章節：${sec.label}`);
      }
    }
  }

  const indexPath = resolve(notesDir, 'INDEX.md');
  if (!existsSync(indexPath)) {
    errors.push('缺少記憶索引檔：docs/agent-notes/INDEX.md');
    return errors;
  }

  const indexText = readFileSync(indexPath, 'utf8');
  const indexLines = countLines(indexText);
  if (indexLines > LINE_BUDGETS.AGENT_NOTES_INDEX_MD) {
    errors.push(
      `docs/agent-notes/INDEX.md 超出行數上限（${indexLines} > ${LINE_BUDGETS.AGENT_NOTES_INDEX_MD} 行）`,
    );
  }

  const topicFiles = readdirSync(notesDir, { withFileTypes: true })
    .filter(
      (e) =>
        e.isFile() &&
        e.name.endsWith('.md') &&
        e.name !== 'INDEX.md' &&
        e.name !== 'PROJECT_CONTEXT.md' &&
        e.name !== '_template-note.md',
    )
    .map((e) => e.name);

  // 雙向索引檢查
  for (const fileName of topicFiles) {
    if (!indexText.includes(fileName)) {
      errors.push(`docs/agent-notes/${fileName} 尚未登記於 docs/agent-notes/INDEX.md（孤兒筆記）`);
    }
  }

  const indexedNoteLinks = new Set();
  for (const m of indexText.matchAll(/\(([A-Za-z0-9._-]+\.md)(?:#[^)]*)?\)/g)) {
    const name = m[1];
    if (name && name !== 'PROJECT_CONTEXT.md' && name !== '_template-note.md' && name !== 'INDEX.md') {
      indexedNoteLinks.add(name);
    }
  }
  for (const linkedName of indexedNoteLinks) {
    if (!existsSync(resolve(notesDir, linkedName))) {
      errors.push(`docs/agent-notes/INDEX.md 指向不存在的筆記檔案：${linkedName}`);
    }
  }

  const maxStaleDays = Number.isFinite(options.maxStaleDays) ? options.maxStaleDays : 90;
  const nowDate = options.now ? new Date(`${options.now}T00:00:00Z`) : new Date();

  for (const fileName of topicFiles) {
    const notePath = resolve(notesDir, fileName);
    const noteText = readFileSync(notePath, 'utf8');
    const lines = countLines(noteText);
    if (lines > LINE_BUDGETS.AGENT_NOTE_TOPIC_MD) {
      errors.push(
        `docs/agent-notes/${fileName} 超出行數上限（${lines} > ${LINE_BUDGETS.AGENT_NOTE_TOPIC_MD} 行）`,
      );
    }

    const entries = noteText.match(/^###\s+\[NOTE-\d+\]/gm) || [];
    if (entries.length > LINE_BUDGETS.AGENT_NOTE_MAX_ENTRIES) {
      errors.push(
        `docs/agent-notes/${fileName} 條目數量超過上限（${entries.length} > ${LINE_BUDGETS.AGENT_NOTE_MAX_ENTRIES} 條）`,
      );
    }

    const scopeMatch = noteText.match(/^>\s*\*\*Scope Paths\*\*[：:]\s*(.+)$/im);
    if (!scopeMatch?.[1]) {
      errors.push(`docs/agent-notes/${fileName} 缺少「Scope Paths」元資料標頭`);
    } else {
      const scopePaths = [...scopeMatch[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      if (scopePaths.length === 0) {
        errors.push(`docs/agent-notes/${fileName} 的「Scope Paths」必須至少綁定一個反引號路徑`);
      }
      for (const sp of scopePaths) {
        const target = resolve(repoRoot, sp);
        if (!isInsideRepo(repoRoot, target) || !existsSync(target)) {
          errors.push(`docs/agent-notes/${fileName} 綁定的程式碼路徑不存在或越界：${sp}`);
        }
      }
    }

    const verifiedMatch = noteText.match(/^>\s*\*\*Last Verified\*\*[：:]\s*(\d{4}-\d{2}-\d{2})\b/im);
    if (!verifiedMatch?.[1]) {
      errors.push(`docs/agent-notes/${fileName} 缺少有效「Last Verified: YYYY-MM-DD」日期`);
    } else {
      const verifiedDate = new Date(`${verifiedMatch[1]}T00:00:00Z`);
      if (Number.isNaN(verifiedDate.getTime())) {
        errors.push(`docs/agent-notes/${fileName} 的 Last Verified 日期格式無效：${verifiedMatch[1]}`);
      } else {
        const ageDays = Math.floor((nowDate.getTime() - verifiedDate.getTime()) / 86400000);
        if (ageDays > maxStaleDays) {
          errors.push(
            `docs/agent-notes/${fileName} 已過期（Last Verified: ${verifiedMatch[1]}，距今 ${ageDays} 天 > 上限 ${maxStaleDays} 天）`,
          );
        }
      }
    }
  }

  return errors;
}

export function validateReadmeSync(repoRoot) {
  const errors = [];
  const readmePath = resolve(repoRoot, 'README.md');
  if (!existsSync(readmePath)) return errors;
  const readmeText = readFileSync(readmePath, 'utf8');

  const expectedCataloged = [];
  for (const dirName of ['scripts', 'docs', 'tests']) {
    const absDir = resolve(repoRoot, dirName);
    if (!existsSync(absDir)) continue;
    for (const entry of readdirSync(absDir, { withFileTypes: true })) {
      if (entry.isFile() && (entry.name.endsWith('.mjs') || entry.name.endsWith('.md'))) {
        expectedCataloged.push(`${dirName}/${entry.name}`);
      }
    }
  }

  for (const fixed of ['docs/agent-notes/INDEX.md', 'docs/agent-notes/PROJECT_CONTEXT.md']) {
    if (existsSync(resolve(repoRoot, fixed))) {
      expectedCataloged.push(fixed);
    }
  }

  const wfDir = resolve(repoRoot, '.github', 'workflows');
  if (existsSync(wfDir)) {
    for (const entry of readdirSync(wfDir, { withFileTypes: true })) {
      if (entry.isFile() && (entry.name.endsWith('.yml') || entry.name.endsWith('.yaml'))) {
        expectedCataloged.push(`.github/workflows/${entry.name}`);
      }
    }
  }

  for (const relPath of expectedCataloged) {
    const encoded = relPath.replace(/ /g, '%20');
    if (!readmeText.includes(relPath) && !readmeText.includes(encoded)) {
      errors.push(`README.md 檔案導覽尚未收錄：${relPath}`);
    }
  }

  return errors;
}

export function validatePlansIndex(repoRoot) {
  const errors = [];
  const plansDir = resolve(repoRoot, 'plans');
  const indexPath = resolve(plansDir, '00-handoff-index.md');
  if (!existsSync(plansDir) || !existsSync(indexPath)) return errors;

  const indexText = readFileSync(indexPath, 'utf8');
  for (const entry of readdirSync(plansDir, { withFileTypes: true })) {
    if (
      !entry.isFile() ||
      !entry.name.endsWith('.md') ||
      entry.name === '00-handoff-index.md' ||
      entry.name === '_template-plan.md'
    ) {
      continue;
    }
    if (!indexText.includes(entry.name)) {
      errors.push(`plans/${entry.name} 尚未登記於 plans/00-handoff-index.md（孤兒計劃書）`);
    }
  }
  return errors;
}

/**
 * 驗證指定 repo 根目錄下的治理檔案完整性、版本一致性、漸進式披露上限與防腐規則。
 */
export function verifyDocs(options = {}) {
  const repoRoot = resolve(options.repoRoot ?? DEFAULT_REPO_ROOT);
  const errors = [];

  for (const relFile of REQUIRED_GOVERNANCE_FILES) {
    const absPath = resolve(repoRoot, relFile);
    if (!existsSync(absPath)) {
      errors.push(`缺少核心治理檔案：${relFile}`);
      continue;
    }
    const content = readFileSync(absPath, 'utf8');
    if (content.trim().length === 0) {
      errors.push(`核心治理檔案內容不可為空：${relFile}`);
    }
  }

  const agentsPath = resolve(repoRoot, 'AGENTS.md');
  if (existsSync(agentsPath)) {
    const maxAgentsLines = Number.isFinite(options.maxAgentsLines)
      ? options.maxAgentsLines
      : LINE_BUDGETS.AGENTS_MD;
    const agentsLines = countLines(readFileSync(agentsPath, 'utf8'));
    if (agentsLines > maxAgentsLines) {
      errors.push(
        `AGENTS.md 超過漸進式披露行數上限（${agentsLines} > ${maxAgentsLines} 行），請將細節移至 docs/ Tier 1 手冊`,
      );
    }
  }

  const changelogPath = resolve(repoRoot, 'changelog.md');
  const todoPath = resolve(repoRoot, 'To Do List.md');
  let changelogVersion = null;
  let versionDocVersion = null;

  if (existsSync(changelogPath)) {
    changelogVersion = extractChangelogVersion(readFileSync(changelogPath, 'utf8'));
    if (!changelogVersion) {
      errors.push('changelog.md 找不到 ## vX.Y.Z（或 ## AlphaX.Y.Z）版本標題');
    }
  }

  if (options.versionDoc) {
    const docRel = String(options.versionDoc);
    const docPath = resolve(repoRoot, docRel);
    if (!isInsideRepo(repoRoot, docPath)) {
      errors.push(`--version-doc 路徑不可超出 repo 根目錄：${docRel}`);
    } else if (!existsSync(docPath)) {
      errors.push(`找不到指定版本比對文件：${docRel}`);
    } else {
      const docVer = extractDocVersion(readFileSync(docPath, 'utf8'));
      if (!docVer) {
        errors.push(`${docRel} 前 15 行找不到版本號（vX.Y.Z / AlphaX.Y.Z）`);
      } else {
        versionDocVersion = docVer.version;
        if (changelogVersion && versionDocVersion !== changelogVersion) {
          errors.push(
            `版本不一致：${docRel}（第 ${docVer.line} 行）為 ${versionDocVersion}，但 changelog.md 最新為 ${changelogVersion}`,
          );
        }
      }
    }
  }

  if (existsSync(todoPath)) {
    errors.push(...validateTodoList(readFileSync(todoPath, 'utf8'), repoRoot));
  }

  errors.push(...validatePlansIndex(repoRoot));
  errors.push(...validateAgentNotes(repoRoot, options));
  errors.push(...validateMarkdownLinks(repoRoot));
  if (!options.skipReadmeSync) {
    errors.push(...validateReadmeSync(repoRoot));
  }

  return {
    ok: errors.length === 0,
    changelogVersion,
    versionDocVersion,
    errors,
  };
}

function parseCliArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--strict') options.strict = true;
    else if (arg === '--skip-readme-sync') options.skipReadmeSync = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--root' && argv[i + 1]) {
      options.repoRoot = argv[i + 1];
      i += 1;
    } else if (arg === '--version-doc' && argv[i + 1]) {
      options.versionDoc = argv[i + 1];
      i += 1;
    } else if (arg === '--max-stale-days' && argv[i + 1]) {
      options.maxStaleDays = Number.parseInt(argv[i + 1], 10);
      i += 1;
    } else if (arg === '--now' && argv[i + 1]) {
      options.now = argv[i + 1];
      i += 1;
    }
  }
  return options;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const cliOptions = parseCliArgs(process.argv.slice(2));
  const result = verifyDocs(cliOptions);
  if (cliOptions.json) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }
  if (result.ok) {
    console.log(`[docs] DOCS_VERIFY_OK (${result.changelogVersion})`);
    process.exit(0);
  }
  for (const err of result.errors) {
    console.error(`[docs] ERROR: ${err}`);
  }
  process.exit(1);
}
