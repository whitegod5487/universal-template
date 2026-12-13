# `TD-001` Plan — 專案初始化、佔位符落地、GitHub Branch Protection 指南與安全測試基線設定

> **對應待辦**：[`To Do List.md`](../To%20Do%20List.md) — **`TD-001`**（優先級：`A`）
> **目標分支**：`chore/td-001-init`（基於 `main`；採獨立 Worktree `../universal-template-wt-td-001` 隔離開發）
> **接手前必讀**：[`AGENTS.md`](../AGENTS.md)、[`SECURITY.md`](../SECURITY.md)、[`docs/GITHUB_WORKFLOW.md`](../docs/GITHUB_WORKFLOW.md) 與 [`changelog.md`](../changelog.md) 最新條目。
> **紅線提醒**：
> - 嚴禁直接於 `main` 修改或提交；開工前必須先執行 `node scripts/preflight-git.mjs`。
> - 嚴禁提交 `.env`、`*.key`、`*.db*`、`*.log`、`data/`、`dist/`、`.agent-locks/`、`.worktree-env.json`。
> - 嚴禁修改或重寫 `changelog.md` 既有歷史版本（`## v0.1.0`），僅可於頂部新增 `## v0.1.1` 條目。
> - 完成前必須完成 Gate 1 安全自審；完成後必須經三個獨立 Agent 與 Developer 四方確認方可 Merge。

---

## 1. 背景與任務目標（Goal & Acceptance Criteria）

- **問題／需求背景**：目前 `universal-template`（`v0.1.0`）尚未建立 `.gitignore`、無自動化測試套件，且全庫仍保留未實體化之專案名稱、主分支與建置／測試指令佔位符與部分粵語口語用詞；同時需補齊 GitHub CLI 建立遠端倉庫與設定 `main` Branch Protection 的標準化指令。
- **明確驗收準則（供 Independent Agent 3 逐條核對）**：
  1. 根目錄建立 `.gitignore`（與 `.gitignore.template` 同步），納入 `.agent-locks/` 與 `.worktree-env.json` 等全部紅線檔案。
  2. 全庫專案設定佔位符實體化為：`universal-template`、`main`、`node --check scripts/preflight-git.mjs`、`node --check scripts/verify-docs.mjs`、`node --check tests/baseline.test.mjs`、`node --test tests/baseline.test.mjs`、`node scripts/preflight-git.mjs --main main`（保留任務動態佔位符如 `<type>`、`<slug>`、`<agent-id>`、`<branch-name>`）。
  3. 補齊 `docs/GITHUB_WORKFLOW.md` 中使用 `gh` CLI 建立遠端倉庫與設定 `main` Branch Protection 的具體指令。
  4. 新增零依賴測試套件 `tests/baseline.test.mjs`，實測 `verifyDocs` 正反面案例、`preflight-git.mjs` 分支／Worktree 隔離邏輯與零殘留專案佔位符檢查並全部通過。
  5. 全庫統一為標準書面繁體中文（**例外**：`changelog.md` 既有 `## v0.1.0` 歷史條目原文不動）。
  6. 完成文件閉環（`changelog.md` 頂部新增 `v0.1.1`、`To Do List.md` 將 `TD-001` 移至已完成最前、`DECISIONS.md` 同步更新）與全部 6 項驗證指令、Gate 1 自審及 Gate 2 三獨立審查。

---

## 2. 具體修改規格（Exact Changes）

### 2.1 紅線防護與 GitHub 工作流程補強
- `.gitignore` / `.gitignore.template`：補入 `.worktree-env.json` 並建立根目錄 `.gitignore`。
- `docs/GITHUB_WORKFLOW.md`：補齊 `gh repo create`、`git push -u origin main` 與 `gh api` 設定 `main` Branch Protection 之明確指令範例。

### 2.2 全庫佔位符實體化與標準書面繁體中文統一
- `AGENTS.md`、`SECURITY.md`、`README.md`、`DECISIONS.md`、`To Do List.md`、`docs/GITHUB_WORKFLOW.md`、`docs/REVIEW_AGENTS.md`、`plans/00-handoff-index.md`、`plans/_template-plan.md`、`.github/pull_request_template.md`、`scripts/preflight-git.mjs`、`scripts/verify-docs.mjs`：替換全部專案級佔位符並統一為標準書面繁體中文。
- `changelog.md`：更新標題行與頂部規則說明，保留 `## v0.1.0` 歷史段落逐字不變，於頂部新增 `## v0.1.1` 條目。

### 2.3 零依賴自動化基線測試
- `tests/baseline.test.mjs`：使用 `node:test` 與 `node:assert/strict` 驗證 `verifyDocs`、`preflight-git.mjs` 隔離與鎖檔生命週期，以及全庫 Markdown 檔案零殘留專案佔位符。

---

## 3. 檔案改動清單（File Change Matrix）

| 檔案路徑 | 動作（新增／修改／刪除） | 具體改動摘要 |
| :--- | :---: | :--- |
| `.gitignore.template` / `.gitignore` | 修改 / 新增 | 納入 `.worktree-env.json` 並建立根目錄 `.gitignore` |
| `AGENTS.md` / `SECURITY.md` / `README.md` | 修改 | 替換專案佔位符、更新 File Map 與驗證指令、統一標準書面繁體中文 |
| `DECISIONS.md` | 修改 | 實體化 `D01` 與 `ADR-001` 日期，新增 `ADR-002`（`TD-001` 基線） |
| `docs/GITHUB_WORKFLOW.md` / `docs/REVIEW_AGENTS.md` | 修改 | 替換佔位符、新增 `gh` 設定 Branch Protection 指南、統一標準書面繁體中文 |
| `plans/00-handoff-index.md` / `plans/_template-plan.md` | 修改 | 替換佔位符、登記 `01` (`TD-001`) 計劃狀態、統一標準書面繁體中文 |
| `plans/01-td-001-project-init-plan.md` | 新增 | `TD-001` 任務實作計劃書 |
| `.github/pull_request_template.md` | 修改 | 替換目標主分支（`main`）與 5 項檢查指令佔位符 |
| `scripts/preflight-git.mjs` / `scripts/verify-docs.mjs` | 修改 | 確認註解與訊息為標準書面繁體中文（保持介面完全相容） |
| `tests/baseline.test.mjs` | 新增 | 零依賴基線單元與整合測試 |
| `changelog.md` / `To Do List.md` | 修改 | 頂部新增 `v0.1.1` 條目（保留 `v0.1.0` 原文）並將 `TD-001` 移至已完成項目最前 |

---

## 4. 安全觸點與風險評估（Security Touchpoints — Gate 1 & Agent 1 必查）

- **認證與授權影響**：不涉及執行期端點；GitHub 權限設定將以最小權限與 Branch Protection 強制 PR 審查為主，不儲存任何 GitHub PAT 或密鑰於倉庫內。
- **輸入驗證與注入面**：`tests/baseline.test.mjs` 僅使用 `node:fs`（`mkdtempSync` 於系統暫存目錄建立隔離測試環境）與既有的 `preflight-git.mjs`（`execFileSync` + `shell: false`）。
- **敏感資料與私隱**：透過 `.gitignore` 封鎖 `.env`、`*.key`、`*.pem`、`*.db*`、`*.log`、`.agent-locks/` 與 `.worktree-env.json`；提交前核對 `git diff --cached --name-only`。
- **依賴與 CI/CD 影響**：零第三方 npm 依賴，僅使用 Node.js 內建模組。

---

## 5. 邊界條件與衝突風險（Edge Cases & Conflict Surface — Agent 2 必查）

- **與主工作區並發 `TD-002` 草案的語意重疊**：主工作區目前有未提交的 `TD-002` 計劃草案（`plans/01-td-002-harness-governance-v2-plan.md`、`To Do List.md`、`plans/00-handoff-index.md`）。`TD-001` 佔用計劃書序號 `01` 並先合併至 `main` 後，`TD-002` 分支應基於新 `main` rebase 並順延計劃書檔名為 `02-td-002-*` 解決重疊。
- **回滾策略**：所有變更均位於獨立分支 `chore/td-001-init`，若合併後異常可直接 `git revert` 單一合併提交。

---

## 6. 驗收指令清單（Verification Commands）

```bash
node scripts/verify-docs.mjs
node --check scripts/preflight-git.mjs
node --check scripts/verify-docs.mjs
node --check tests/baseline.test.mjs
node --test tests/baseline.test.mjs
node scripts/preflight-git.mjs --main main
```

---

## 7. 結案與四方 Merge Gate 檢查表

- [x] 開工前已執行 `scripts/preflight-git.mjs` 並正確於獨立 Worktree（`../universal-template-wt-td-001`）開發
- [x] **Gate 1**：已完成任務前自我安全審查（[`SECURITY.md`](../SECURITY.md)），無未解決 A/B 級問題
- [ ] **Gate 2 — Agent 1（獨立安全審查員）**：`APPROVE`
- [ ] **Gate 2 — Agent 2（獨立衝突與回歸測試員）**：`APPROVE`（`git merge-tree` 零衝突 ＋ 全套測試實跑通過）
- [ ] **Gate 2 — Agent 3（獨立目標達成驗證員）**：`APPROVE`（目標與文件閉環全部達標）
- [ ] **Gate 3 — Developer（人類開發者）**：已明確確認無衝突且方案可行，批准 Merge
