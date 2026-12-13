# `TD-005` Plan — Pull Request 標題強制以 `TD-XXX` 命名規範與 CI 自動檢核

> **對應待辦**：[`To Do List.md`](../To%20Do%20List.md) — **`TD-005`**（優先級：`C`）
> **目標分支**：`feat/td-005-pr-title-convention`（基於 `origin/main`）
> **接手前必讀**：[`AGENTS.md`](../AGENTS.md)、[`docs/agent-notes/PROJECT_CONTEXT.md`](../docs/agent-notes/PROJECT_CONTEXT.md)、[`SECURITY.md`](../SECURITY.md)、[`docs/GITHUB_WORKFLOW.md`](../docs/GITHUB_WORKFLOW.md) 與 [`changelog.md`](../changelog.md) 最新條目。
> **紅線提醒**：
> - 嚴禁直接於 `main` 修改或提交；嚴禁越出 `Owned Paths` 範圍。
> - 嚴禁改寫 `changelog.md` 既有歷史版本（`v0.2.0`、`v0.1.1`、`v0.1.0`），僅可於頂部新增 `v0.2.1`。
> - GitHub Actions CI 嚴守 `SECURITY.md` 領域 7：禁止於 `run:` 內直接拼接 `${{ github.event.pull_request.title }}`，必須透過 `env:` 安全傳遞。

---

## 1. 背景、任務目標與防漂移邊界（Goal, Scope & Anti-Drift）

- **問題／需求背景**：目前本專案雖已規範分支命名與 Commit 附上 `TD-XXX`，但 Pull Request 標題尚未強制以 `TD-XXX` 命名並納入 CI 自動檢核，導致跨 PR 稽核與歷史追查不夠一致。
- **允許修改路徑（`Owned Paths` — 嚴禁越界修改）**：`scripts/ci-guard.mjs`, `.github/workflows/ci.yml`, `.github/pull_request_template.md`, `docs/GITHUB_WORKFLOW.md`, `docs/CI_PIPELINE.md`, `tests/governance-scripts.test.mjs`, `plans/03-td-005-pr-title-convention-plan.md`, `plans/00-handoff-index.md`, `To Do List.md`, `changelog.md`
- **禁止漂移邊界（`Out-of-Scope` — 明確不做事項）**：不新增第三方 npm 依賴、不改動 `scripts/worktree-manager.mjs`／`scripts/preflight-git.mjs`／`scripts/verify-docs.mjs`、不修改 `AGENTS.md`（無需擴大 Tier 0 行數）。
- **明確驗收準則（供 Independent Agent 3 逐條核對）**：
  1. `scripts/ci-guard.mjs` 匯出 `PR_TITLE_RE` 與 `checkPrTitle(prTitle)`，並支援 CLI `--pr-title <title>` 及 `--pr-title-env <ENV_NAME>`（僅允許 `/^[A-Z0-9_]+$/` 環境變數名稱），驗證 PR 標題必須以 `TD-XXX`（至少 3 位數字）開頭，支援多任務（`TD-XXX / TD-YYY`）與冒號／破折號／空白後接摘要，拒絕換行、小寫 `td-`、無編號或前綴不符之標題。
  2. `.github/workflows/ci.yml` 的 `on.pull_request` 加入 `types: [opened, synchronize, reopened, edited]`，透過 `env: PR_TITLE: ${{ github.event.pull_request.title }}` 傳遞給 `node scripts/ci-guard.mjs --base "origin/${PR_BASE_REF}" --pr-title-env PR_TITLE`，全程零 `${{ github.event.* }}` 直接拼接 Shell。
  3. `docs/GITHUB_WORKFLOW.md`、`.github/pull_request_template.md` 與 `docs/CI_PIPELINE.md` 同步更新 PR 標題 `TD-XXX` 命名規範與 CI 失敗修復指引。
  4. `tests/governance-scripts.test.mjs` 新增正反面單元與 CLI `--pr-title-env` 整合測試且全部通過；`To Do List.md` 與 `changelog.md`（頂部新增 `v0.2.1`）完成閉環。

---

## 2. 具體修改規格（Exact Changes）

### 2.1 `scripts/ci-guard.mjs` 與 `.github/workflows/ci.yml`
- `scripts/ci-guard.mjs`：新增 `PR_TITLE_RE`、`checkPrTitle`、`--pr-title` 與 `--pr-title-env` 參數，於 `runCiGuard` 回傳 `prTitleCheck` 結果。
- `.github/workflows/ci.yml`：`pull_request` 加上 `types: [opened, synchronize, reopened, edited]` 並以 `env: PR_TITLE` 傳遞至 `ci-guard.mjs --pr-title-env PR_TITLE`。

### 2.2 文件與 PR 範本同步
- `docs/GITHUB_WORKFLOW.md`、`docs/CI_PIPELINE.md`、`.github/pull_request_template.md`：補齊 `TD-XXX` PR 標題格式、範例、CI 觸發時機與排錯指南。

---

## 3. 檔案改動清單（File Change Matrix）

| 檔案路徑 | 動作 | 具體改動摘要 |
| :--- | :---: | :--- |
| `scripts/ci-guard.mjs` | 修改 | 新增 `PR_TITLE_RE`、`checkPrTitle`、`--pr-title` 與 `--pr-title-env` |
| `.github/workflows/ci.yml` | 修改 | 加入 `pull_request.types`（含 `edited`）並透過 `env: PR_TITLE` 檢查 PR 標題 |
| `docs/GITHUB_WORKFLOW.md` | 修改 | 新增 Pull Request 標題 `TD-XXX` 格式規範與更新 `gh pr create` 範例 |
| `.github/pull_request_template.md` | 修改 | 補充 PR 標題 `TD-XXX` 提醒與檢查勾選欄 |
| `docs/CI_PIPELINE.md` | 修改 | 更新 `verify-docs` 職責、領域 7 `PR_TITLE` 防護與失敗修復表格 |
| `tests/governance-scripts.test.mjs` | 修改 | 新增 PR 標題正反面規則與 `--pr-title-env` CLI 測試 |
| `plans/03-td-005-pr-title-convention-plan.md` | 新增 | 本任務實作計劃書 |
| `plans/00-handoff-index.md` | 修改 | 登記 `03` (`TD-005`) 計劃狀態 |
| `To Do List.md` / `changelog.md` | 修改 | 將 `TD-005` 移至已完成最前並於頂部新增 `v0.2.1` |

---

## 4. 安全觸點與風險評估（Security Touchpoints — Gate 1 & Agent 1 必查）

- **GitHub Actions Script Injection 防護（`SECURITY.md` 領域 7）**：`github.event.pull_request.title` 屬於外部可控輸入，絕對不可寫入 `run:` 指令字串中；透過 `env: PR_TITLE` 搭配 `ci-guard.mjs` 的 `--pr-title-env PR_TITLE`（僅接受 `/^[A-Z0-9_]+$/` 環境變數名）讀取，徹底阻斷任何命令注入（例如 `$(...)` 或反引號）。
- **輸入驗證**：`checkPrTitle` 明確拒絕含 `\r`／`\n` 之多行字串與任何非 `TD-\d{3,}` 開頭的標題。

---

## 5. 邊界條件與衝突風險（Edge Cases & Conflict Surface — Agent 2 必查）

- **`push` 事件相容性**：在 `push` 至 `main` 觸發時，不存在 `github.event.pull_request.title`，故 `PR_BASE_REF` 為空，`ci.yml` 走 `else` 分支不傳 `--pr-title-env`，避免誤阻斷 `main` push。
- **PR 標題編輯重驗**：加入 `edited` 至 `pull_request.types` 後，開發者修正 PR 標題即可自動重跑 CI 轉綠。

---

## 6. 驗收指令清單（Verification Commands）

```bash
node scripts/verify-docs.mjs --max-stale-days 90 --strict
node scripts/ci-guard.mjs --base origin/main --pr-title "TD-005: Enforce Pull Request TD-XXX naming convention and CI check"
node scripts/worktree-manager.mjs verify-scope --agent worker-td005 --main main
node --check scripts/ci-guard.mjs
node --check tests/governance-scripts.test.mjs
node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs
```

---

## 7. 結案與四方 Merge Gate 檢查表

- [x] 開工前已執行 `scripts/preflight-git.mjs` 並正確於獨立 Branch 開發
- [x] 已執行 `worktree-manager.mjs verify-scope`，確認零越界修改 `Owned Paths` 外檔案
- [x] **Gate 1**：已完成任務前自我安全審查（[`SECURITY.md`](../SECURITY.md)），無未解決 A/B 級問題
- [ ] **Gate 2 — Agent 1（獨立安全審查員）**：`APPROVE`
- [ ] **Gate 2 — Agent 2（獨立衝突與回歸測試員）**：`APPROVE`（`git merge-tree` 零衝突 ＋ 全套測試實跑通過）
- [ ] **Gate 2 — Agent 3（獨立目標達成與防漂移驗證員）**：`APPROVE`（目標、防漂移邊界與文件閉環全部達標）
- [ ] **Gate 3 — Developer（人類開發者）**：已明確確認無衝突且方案可行，批准 Merge
