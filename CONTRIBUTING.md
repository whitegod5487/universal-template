# Contributing Guide —— 貢獻指南（`universal-template`）

感謝您參與 `universal-template`！本指南說明如何提出 Issue、建立開發分支與獨立 Worktree、執行本機驗證並通過四方 Merge Gate。

---

## 1. 參與前必讀文件

- **行為準則**：[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)（所有社群成員與開發者均須遵守）
- **安全政策**：[`SECURITY.md`](SECURITY.md)（安全漏洞請勿公開開 Issue，請改用 GitHub Security Advisories 私密通報）
- **無障礙承諾**：[`ACCESSIBILITY.md`](ACCESSIBILITY.md)
- **AI 代理憲章與核心原則**：[`AGENTS.md`](AGENTS.md) 與 [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)
- **Git 工作流與審查指南**：[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md) 與 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)

---

## 2. 核心開發原則（Core Principles）

1. **零第三方依賴**：`scripts/` 與 `tests/` 僅使用純 Node.js 內建模組，不引入外部 npm 套件或新增 `package.json`。
2. **嚴守誠實驗證**：禁止虛構未執行的指令或測試結果；所有交付均須檢附實測指令與輸出。
3. **標準書面繁體中文**：文件與註解統一使用標準書面繁體中文（除既定外文標準條文與技術專有名詞外）。
4. **紅線檔案永不提交**：嚴禁提交 `.env`（`.env.example` 除外）、`*.key`、`*.pem`、`*.crt`、`*.p12`、`*.db*`、`*.log`、`data/`、`backups/`、`dist/`、`build/`、`node_modules/`、`.agent-locks/`、`.worktree-env.json` 或 `$null`。
5. **歷史紀錄不可竄改**：[`changelog.md`](changelog.md) 僅可於最頂部新增版本條目，既有歷史版本必須保持原樣。

---

## 3. 開發與 Pull Request 流程

### 3.1 開工與分支隔離

請先向維運者確認或從 [`To Do List.md`](To%20Do%20List.md) 取得待辦編號 `TD-XXX`，並於獨立任務分支或獨立 Git Worktree 開發（**嚴禁直改 `main`**）：

```bash
git fetch origin --prune
node scripts/preflight-git.mjs --branch <type>/td-XXX-<slug> --main main
# 多 Agent 或多工並行時請建立隔離 Worktree：
node scripts/worktree-manager.mjs create --agent <agent-id> --task TD-XXX --branch <type>/td-XXX-<slug> --paths "<comma-separated-paths>"
```

### 3.2 PR 標題與 Commit 規範

- **PR 標題（CI 強制檢查）**：必須以待辦編號開頭，例如 `TD-013: Add GitHub community standards`。
- **Commit 訊息**：採用 Conventional Commits，例如 `docs(community): add contributing guide (TD-013)`。
- 若為非待辦對應的小型社群修復，請先於 Issue 取得對應編號或標註關聯待辦後再送出 PR。

### 3.3 提交前本機必測清單

送出 Pull Request 前，請於您的工作分支執行以下全部指令並確保皆為 PASS：

```bash
node scripts/verify-docs.mjs --max-stale-days 90 --strict
node scripts/ci-guard.mjs --base origin/main --pr-title "TD-XXX: <PR 標題>"
node --check scripts/preflight-git.mjs
node --check scripts/worktree-manager.mjs
node --check scripts/ci-guard.mjs
node --check scripts/verify-docs.mjs
node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs
```

---

## 4. 四方 Merge Gate 審查流程

1. **Gate 1（實作自審）**：依 [`SECURITY.md`](SECURITY.md) 七大安全領域完成自審並清理所有 A／B 級問題。
2. **Gate 2（三獨立審查＋CI）**：由獨立審查視角分別檢核安全性、合併衝突與回歸測試、需求對齊與防漂移，並通過 GitHub Actions 雙關卡 CI。
3. **Gate 3（維運者批准合併）**：經維運者確認無誤後合併至 `main`，並執行 `worktree-manager.mjs cleanup` 清理分支與租約。
