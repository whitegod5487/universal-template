/**
 * 文件版本、治理檔案與待辦清單一致性檢查腳本（零依賴）
 *
 * 用法：
 *   node scripts/verify-docs.mjs
 *   node scripts/verify-docs.mjs --root <repoRoot> --version-doc docs/manual.md
 *
 * 檢查項目：
 *  1) 核心治理檔案存在且非空白：AGENTS.md、SECURITY.md、DECISIONS.md、changelog.md、To Do List.md。
 *  2) `changelog.md` 頂部包含有效三段式版本標題（`## vX.Y.Z` 或 `## AlphaX.Y.Z`）。
 *  3) `To Do List.md` 所有 `TD-XXX` 編號唯一、`下一個可用編號` 大於現存最大編號、
 *     且所有指向 `plans/*.md` 之連結皆位於 repo 內且目標存在。
 *  4) （選用 `--version-doc <relpath>`）該文件前 15 行版本號與 `changelog.md` 最新版本一致。
 */
import { existsSync, readFileSync } from 'node:fs';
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
 * 檢查 `To Do List.md` 的 `TD-XXX` 編號唯一性、`下一個可用編號` 及 `plans/*.md` 連結存在性。
 */
export function validateTodoList(markdown, repoRoot) {
  const errors = [];
  const seen = new Map();
  const headingRe = /^###\s+\[[A-E]\]\s+(TD-(\d{3,}))\b/gm;
  let maxNum = 0;

  for (const match of markdown.matchAll(headingRe)) {
    const id = match[1];
    const num = Number.parseInt(match[2] ?? '0', 10);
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

  const resolvedRoot = resolve(repoRoot);
  const linkRe = /\[[^\]]+\]\((plans\/[^)#\s]+\.md)(?:#[^)]*)?\)/g;
  for (const match of markdown.matchAll(linkRe)) {
    const relPath = match[1];
    if (!relPath) continue;
    const targetPath = resolve(resolvedRoot, relPath);
    const relCheck = relative(resolvedRoot, targetPath);
    if (relCheck.startsWith('..') || isAbsolute(relCheck) || !existsSync(targetPath)) {
      errors.push(`To Do List.md 指向不存在或越界之計劃書：${relPath}`);
    }
  }

  return errors;
}

/**
 * 驗證指定 repo 根目錄下的治理檔案完整性、版本一致性與待辦清單。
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
    const relCheck = relative(repoRoot, docPath);
    if (relCheck.startsWith('..') || isAbsolute(relCheck)) {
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
    if (arg === '--root' && argv[i + 1]) {
      options.repoRoot = argv[i + 1];
      i += 1;
    } else if (arg === '--version-doc' && argv[i + 1]) {
      options.versionDoc = argv[i + 1];
      i += 1;
    }
  }
  return options;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const cliOptions = parseCliArgs(process.argv.slice(2));
  const result = verifyDocs(cliOptions);
  if (result.ok) {
    // eslint-disable-next-line no-console
    console.log(`[docs] DOCS_VERIFY_OK (${result.changelogVersion})`);
    process.exit(0);
  }
  for (const err of result.errors) {
    // eslint-disable-next-line no-console
    console.error(`[docs] ERROR: ${err}`);
  }
  process.exit(1);
}
