# 實作計劃交接總覽（Plans Index — `universal-template`）

> 本目錄存放由規劃階段產出之任務計劃書（`plans/<序號>-td-XXX-<slug>-plan.md`），作為**規劃 → 獨立分支實作 → 雙重安全審查 → 三獨立 Agent 審查 → Developer Merge Gate** 的唯一交接依據。

---

## 執行順序與計劃狀態

| 序號 | 對應待辦 | 計劃檔案 | 目標分支 | 狀態 |
| :--- | :--- | :--- | :--- | :--- |
| `00` | — | [`_template-plan.md`](_template-plan.md) | — | 範本藍圖 |
| `01` | `TD-001` | [`01-td-001-project-init-plan.md`](01-td-001-project-init-plan.md) | `chore/td-001-init` | 已完成（已合併至 `main`） |
| `02` | `TD-002` | [`02-td-002-harness-governance-v2-plan.md`](02-td-002-harness-governance-v2-plan.md) | `feat/td-002-harness-governance-v2` | 已完成（已合併至 `main`） |
| `03` | `TD-005` | [`03-td-005-pr-title-convention-plan.md`](03-td-005-pr-title-convention-plan.md) | `feat/td-005-pr-title-convention` | 已完成（已合併至 `main`，`v0.2.1`） |
| `04` | `TD-006` | [`04-td-006-leader-single-interface-plan.md`](04-td-006-leader-single-interface-plan.md) | `docs/td-006-leader-single-interface` | 已完成（已合併 `126db5e`，`v0.3.0`；post-merge Gate 2 三份 `APPROVE`、Gate 3 追認 `v0.3.6`） |
| `07` | `TD-007` | [`07-td-007-gate2-packet-plan.md`](07-td-007-gate2-packet-plan.md) | `feat/td-007-gate2-packet-cli` | 已完成（`v0.4.0`；Gate 2 三份 `APPROVE`、`reviewed_sha = 317b829`、Gate 3 批准） |
| `08` | `TD-014` | [`08-td-014-leader-ui-plan.md`](08-td-014-leader-ui-plan.md) | `feat/td-014-leader-ui`／`feat/td-014-leader-web-ui` | 已完成（`v0.3.9`；TUI `v0.3.7`／`v0.3.8`、Web variant `v0.3.9`；Gate 2 三份 `APPROVE`、`reviewed_sha = e083fd0`、Gate 3 批准並追認 `ADR-007`） |

---

## 共同紅線（所有計劃必須遵守）

1. **開工前必做 Branch／Worktree 檢查**：先執行 `node scripts/preflight-git.mjs --branch <type>/td-XXX-<slug>`；若偵測到其他 Agent 正在修改檔案或持有活躍租約，**必須開啟獨立 Git Worktree**，嚴禁干擾主工作區。
2. **禁止直接操作 `main`**：任何程式碼或文件改動一律先於任務分支進行。
3. **紅線檔案永不提交**：永遠不可提交 `.env`（`.env.example` 除外）、`*.key`、`*.pem`、`*.db*`、`*.log`、`data/`、`dist/`、`node_modules/`、`.agent-locks/`、`.worktree-env.json`。
4. **嚴禁改寫歷史 `changelog.md`**：僅可於頂部新增版本條目。
5. **完成任務前必須通過 Gate 1 安全自審**：依 [`../SECURITY.md`](../SECURITY.md) 自審並修正所有 A 級問題。
6. **完成任務後必須通過三獨立 Agent ＋ Developer 四方 Merge Gate**：依 [`../docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md) 執行，未獲 Developer 明確確認前嚴禁 Merge。

---

## 啟動實作 Agent 提示詞範本

```text
請先閱讀 AGENTS.md、SECURITY.md、docs/GITHUB_WORKFLOW.md 及 plans/<計畫檔名>.md：
1. 開始修改任何檔案前，先執行 `git fetch origin --prune` 與 `node scripts/preflight-git.mjs --branch <type>/td-XXX-<slug>`，依檢查結果開新 Branch 或獨立 Worktree 並登記租約。
2. 嚴格按計劃書逐步實作並補齊測試；如遇規格衝突或阻塞先停下回報，不可擅自偏離。
3. 完成後執行全部驗證指令、執行 `node scripts/verify-docs.mjs`、更新 changelog.md（僅於頂部新增）、To Do List.md（移至已完成項目最前）與 DECISIONS.md（如有）。
4. 完成任務前依 SECURITY.md 與 docs/REVIEW_AGENTS.md（Prompt 0）執行 Gate 1 安全自審並修正全部 A/B 級問題，然後 push 分支並建立 PR，等待 Gate 2 三個獨立審查 Agent 與 Developer 確認後方可 Merge。
```
