## 任務資訊（Task Metadata）

> **PR 標題規範（CI 強制檢查）**：Pull Request 標題必須以 `TD-XXX` 開頭，例如 `TD-005: <簡要摘要>`（多任務為 `TD-005 / TD-006: <摘要>`）。

- **對應待辦**：`TD-XXX`（優先級：`A / B / C / D / E`）
- **對應計劃書**：`plans/<plan-file>.md`（或 `無`）
- **來源分支**：`<type>/td-XXX-<slug>` → 目標分支：`main`
- **工作區模式**：
  - [ ] 一般 Task Branch（主工作區乾淨且無並發租約）
  - [ ] 獨立 Git Worktree（偵測到其他 Agent 正在修改檔案或採用 Leader 多 Worktree 編排）

---

## 變更摘要（Summary of Changes）

- `<條列本次核心改動與影響範圍>`

---

## 實測驗證證據（Verification Evidence）

> 請貼上**親自執行**後的實際指令與真實輸出摘要（禁止未跑先勾）：

- [ ] `node scripts/verify-docs.mjs --max-stale-days 90`：`<結果>`
- [ ] `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-XXX: <摘要>"`：`<結果>`
- [ ] `node scripts/worktree-manager.mjs verify-scope --agent <agent-id> --main main`：`<結果>`
- [ ] `node --check`（全部 `.mjs` 腳本與測試）：`<結果>`
- [ ] `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：`<結果（實測檔案數與通過數）>`
- [ ] `node scripts/worktree-manager.mjs status --main main`：`<結果>`

---

## 治理與文件閉環（Documentation & Governance）

- [ ] Pull Request 標題已以 `TD-XXX` 開頭（符合 CI 命名規範）
- [ ] `AGENTS.md` 維持 `<= 120` 行（漸進式披露結構未被破壞）
- [ ] `docs/agent-notes/*` 已視需要更新 `Scope Paths` 與 `Last Verified`（無過期筆記或已淘汰無用筆記）
- [ ] `changelog.md` 已僅於最頂部新增版本條目（未改寫任何歷史條目）
- [ ] `To Do List.md` 已將本項移至「已完成項目」最前（保留編號、級別、完成日期與版本號）
- [ ] `DECISIONS.md` 已同步更新架構決定／預設／安全例外（如適用）
- [ ] 已執行 `git status --short` 與 `git diff --cached --name-only`，確認無 `.env`、`*.key`、`*.db*`、`*.log`、`data/`、`dist/`、`.agent-locks/`、`.worktree-env.json` 等紅線檔案

---

## Gate 1 — 完成任務前安全自審（依 `SECURITY.md`）

- [ ] 領域 1：密鑰、憑證與紅線檔案檢查通過
- [ ] 領域 2：認證（AuthN）、Session 與授權（AuthZ / IDOR）檢查通過
- [ ] 領域 3：輸入驗證與注入防護（SQLi / Shell / Path / XSS / SSRF）檢查通過
- [ ] 領域 4：資料完整性、併發交易與私隱保護檢查通過
- [ ] 領域 5：傳輸安全、Web 防護（CORS / CSRF / Cookie / Rate Limit）檢查通過
- [ ] 領域 6：新增／變更依賴與供應鏈檢查通過（無依賴變更填 N/A）
- [ ] 領域 7：GitHub Actions / CI / 部署腳本安全檢查通過（無 CI 變更填 N/A）
- **Gate 1 結論**：`APPROVE`（所有 A 級及未豁免 B 級問題已修正）

---

## Gate 2 — 三個獨立 Agent 審查記錄（必須由全新獨立上下文執行）

| 獨立審查角色 | 審查 Agent ID / 對話連結 | 結論 (`APPROVE`/`BLOCK`) | 核心發現與實測依據 |
| :--- | :--- | :---: | :--- |
| **Agent 1：安全審查員**（`SECURITY.md`） | `<agent-id>` | `PENDING` | `<摘要與無 A/B 級問題確認>` |
| **Agent 2：衝突與回歸測試員**（`git merge-tree` + 全套測試） | `<agent-id>` | `PENDING` | `<merge-tree 零衝突 + 實跑測試結果>` |
| **Agent 3：目標達成與防漂移驗證員**（需求、Non-Goals 與文件閉環） | `<agent-id>` | `PENDING` | `<逐條驗收對照、無越界與 verify-docs 結果>` |

---

## Gate 3 — Developer 最終確認（人類開發者）

> **規則**：必須先集齊 Gate 1 + Gate 2 三個獨立 Agent 全部 `APPROVE`，再交由 Developer 確認。

- [ ] **Developer 已確認無衝突且方案可行，正式批准 Merge 至 `main`**
