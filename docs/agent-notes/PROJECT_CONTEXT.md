# PROJECT_CONTEXT.md —— 全局防漂移錨點與 60 秒冷啟動基準（`universal-template`）

> **用途**：讓任何新開啟或接手斷點的 AI Agent 在 60 秒內對齊專案邊界，防止跨會話功能漂移與盲目重構。
> **容量上限**：嚴格維持 `<= 100` 行（由 `scripts/verify-docs.mjs` 自動強制檢查）。

---

## 1. 專案定位與當前基線

- **專案性質**：`universal-template` 為**零第三方依賴（Pure Node.js 24+ Built-ins）**之通用型 AI-Agent 專案治理與多 Agent 協作範本。
- **核心能力**：多 Git Worktree 並行與 Slot/Port 隔離、Leader-Worker 主從編排與 `ownedPaths` 範圍守衛、[`AGENTS.md`](../../AGENTS.md) 三層漸進式披露、防漂移專案記憶、CI 安全紅線守衛與文檔防腐化自動檢查。
- **核心指令**：
  - 文檔防腐：`node scripts/verify-docs.mjs --max-stale-days 90`
  - 安全與歷史守衛：`node scripts/ci-guard.mjs --base origin/main`
  - 測試套件：`node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`
  - 編排狀態：`node scripts/worktree-manager.mjs status --main main`

---

## 2. 明確非目標與禁止漂移邊界（Non-Goals）

1. **嚴禁引入第三方 npm 依賴**：不得擅自建立 `package.json` 安裝外部套件或引入建置打包工具（除非 Developer 於 [`DECISIONS.md`](../../DECISIONS.md) 正式批准 ADR）。
2. **嚴禁把治理腳本改成網路服務或常駐守護程序**：所有協調工具一律維持確定性、一次性 CLI（exit code 明確、支援 `--json`）。
3. **嚴禁於主工作區直接開發業務程式碼**：主工作區固定為 Leader 控制平面（維持乾淨 `main`），所有多任務修改一律於獨立 Worktree 執行。
4. **嚴禁越權跨模組「順手重構」**：Worker 僅得修改核准之 `ownedPaths`；遇跨界需求必須以 `checkpoint --status blocked` 回報 Leader，不可私自改動邊界外檔案。
5. **嚴禁 Leader 越界寫碼或省略審查**：Leader 不得親自撰寫業務程式碼；不得以「趕進度」為由省略 Gate 2 或 Gate 3；不得把 Worker 原始日誌直接丟給 Developer。

---

## 3. 核心架構與領域不變量（Core Invariants）

1. **腳本向後相容契約**：[`scripts/preflight-git.mjs`](../../scripts/preflight-git.mjs) 必須持續匯出 `inspectPreflight`、`claimLease`、`releaseLease`；[`scripts/verify-docs.mjs`](../../scripts/verify-docs.mjs) 必須持續匯出 `extractChangelogVersion`、`extractDocVersion`、`validateTodoList`、`verifyDocs`。
2. **命令與路徑安全不變量**：所有 Git 呼叫必須使用 `execFileSync('git', args, { shell: false })` 與參數白名單，路徑必須經 `path.resolve` + `path.relative` 防越界驗證。
3. **歷史與編號不變量**：[`changelog.md`](../../changelog.md) 既成版本條目絕對不可修改（僅能於頂部追加）；[`To Do List.md`](../../To%20Do%20List.md) `TD-XXX` 永不重用且「待辦項目」嚴格按 `A → B → C → D → E` 排序。
4. **審查鐵律**：所有合併至 `main` 的改動必須通過 Gate 1 自審、Gate 2 三個獨立審查 Agent `APPROVE` 及 Gate 3 Developer 明確批准。
5. **單一窗口與自動 Gate 2**：Developer 只與 Leader 互動；Leader 是唯一派工與彙報窗口；Worker 完成 Gate 1＋`verify-scope` 後進入 `ready_for_review`，由 Leader／Dispatcher 自動派三個全新上下文審查員；三份 `APPROVE` 後才可呈交 Gate 3。

---

## 4. 新 Agent 60 秒冷啟動接手動線

1. **步驟 1（憲章定位）**：閱讀根目錄 [`AGENTS.md`](../../AGENTS.md)（掌握紅線與路由表）。
2. **步驟 2（防漂移校準）**：閱讀本檔 `PROJECT_CONTEXT.md`（確認 Non-Goals 與 Core Invariants）。
3. **步驟 3（取得派工／斷點包）**：
   - 若接手現有 Worktree 任務：執行 `node scripts/worktree-manager.mjs brief --agent <agent-id>`，並僅讀取輸出的 `matchedPlan`（鎖定 `Owned Paths` 與 `Out-of-Scope`）。
   - 若領取新任務：依 [`docs/GITHUB_WORKFLOW.md`](../GITHUB_WORKFLOW.md) 執行 `preflight-git.mjs` 或由 Leader 以 `worktree-manager.mjs create` 建立專屬 Worktree。
   - 若為 Leader 且同時接手多任務：先讀 Cut & Dispatch 契約（[`docs/MULTI_AGENT_ORCHESTRATION.md`](../MULTI_AGENT_ORCHESTRATION.md) 第 2.1 節）並執行 `node scripts/worktree-manager.mjs status --main main --json`，再決定 Wave。
4. **步驟 4（按需載入筆記）**：依自己修改的檔案路徑查閱 [`docs/agent-notes/INDEX.md`](INDEX.md)，**僅讀取與任務路徑重疊的主題筆記**，禁止全量預載無關筆記。
