# `TD-002` Plan — 升級六大 Harness 治理機制（多 Worktree 並行、Leader 多 Agent 編排、AGENTS.md 漸進式披露、防漂移專案記憶、CI 流程、文檔防腐化）與標準書面繁體中文統一

> **對應待辦**：[`To Do List.md`](../To%20Do%20List.md) — **`TD-002`**（優先級：`B`）
> **目標分支**：`feat/td-002-harness-governance-v2`（基於 `main`；如偵測並發修改則改開獨立 Worktree `../universal-template-wt-td-002`）
> **接手前必讀**：[`AGENTS.md`](../AGENTS.md)、[`SECURITY.md`](../SECURITY.md)、[`docs/GITHUB_WORKFLOW.md`](../docs/GITHUB_WORKFLOW.md) 與 [`changelog.md`](../changelog.md) 最新條目。
> **紅線提醒**：
> - 嚴禁直接於 `main` 修改或提交；開工前必須先執行 `node scripts/preflight-git.mjs`。
> - 嚴禁提交 `.env`、`*.key`、`*.db*`、`*.log`、`data/`、`dist/`、`.agent-locks/`、`.worktree-env.json`。
> - 嚴禁修改或重寫 `changelog.md` 既有歷史版本（`## v0.1.1` 與 `## v0.1.0`），僅可於頂部新增 `## v0.2.0` 條目。
> - 完成前必須完成 Gate 1 安全自審；完成後必須經三個獨立 Agent 與 Developer 四方確認方可 Merge。

---

## 1. 背景與任務目標（Goal & Acceptance Criteria）

### 問題與需求背景
目前 `universal-template`（`v0.1.1`）已具備基本的 Branch／Worktree 檢查腳本、`.gitignore` 紅線規則、基線測試與雙階段審查規格，但在大規模多 Agent 並行開發、總控編排與跨會話防漂移方面仍存在以下關鍵缺口：
1. **多 Worktree 並行與資源隔離不足**：缺乏一鍵建立／狀態預檢／Slot 與連接埠隔離（`.worktree-env.json`）／安全回收的生命週期協調工具，亦未阻斷同一任務（`TD-XXX`）、同一分支或宣告重疊路徑的並發衝突。
2. **缺少 Leader-Worker 多 Agent 編排控制機制**：多個並發 Worker Agent 缺乏統一的 **Leader Agent** 進行分波次任務拆解、互斥路徑劃定（`ownedPaths`）、狀態機控管（`active | blocked | ready_for_review | approved`）、實際 Diff 越界硬檢查與 `N×N` 分支交叉衝突矩陣監控，導致主工作區易受干擾且多分支合併時衝突頻發。
3. **`AGENTS.md` 上下文膨脹**：常駐憲章內含大量重複指令與審查細節，未區分「開局常駐路由」與「按階段按需載入」，浪費代理上下文視窗。
4. **冷啟動接手慢且易發生功能／架構漂移**：缺少讓新開 Agent 在 60 秒內掌握全局邊界的防漂移記憶契約（目標、明確非目標 `Non-Goals`、核心不變量 `Core Invariants`、任務級 `Out-of-Scope` 與斷點交接狀態），跨會話接手容易反覆重寫或偏離原設計。
5. **CI 自動化缺位**：僅有文件規範而無實際可執行的 GitHub Actions Workflow 與零依賴安全守衛腳本。
6. **文檔防腐化不足**：`scripts/verify-docs.mjs` 尚未涵蓋漸進式披露行數預算、防漂移記憶結構驗證、全庫 Markdown 死鏈、`README.md` 導覽同步、待辦優先級單調性及孤兒計劃書檢查。
7. **語言風格不統一**：現有範本夾雜粵語口語用詞，須於不破壞 `changelog.md` 歷史條目的前提下，全面統一為**標準書面繁體中文**。

### 明確驗收準則（供 Independent Agent 3 逐條核對）
1. **Leader-Worker 主從平面分離與多 Worktree 並行**：明確規範 Leader Agent 常駐主工作區（固定於乾淨 `main` 作為唯讀／控制平面，不直接修改業務程式碼），所有並發 Worker Agent 一律於各自獨立 Worktree（`../universal-template-wt-td-XXX`）並行開發；`scripts/preflight-git.mjs` 支援重複 `task`/`branch` 碰撞阻斷、`--paths` 範圍宣告與 `--heartbeat` 續租。
2. **`scripts/worktree-manager.mjs` 八大編排與並行子指令**：完整支援 `create`、`brief`、`checkpoint`、`verify-scope`、`status`、`heartbeat`、`cleanup`、`gc`；`create` 自動分配不重複 `slot`（`1..16`）與 `portOffset = slot * 100` 寫入 `.worktree-env.json`；`verify-scope` 硬性檢查實際 Git diff 是否越出核准的 `ownedPaths` 白名單；`status` 輸出含狀態機、越界告警與 `N×N` `git merge-tree --write-tree` 交叉衝突矩陣；`cleanup` 預設拒絕刪除仍有未提交變更的 Worktree。
3. **多 Agent 編排指南與提示詞閉環**：新增 `docs/MULTI_AGENT_ORCHESTRATION.md`，完整定義分波次排程（Wave 0 契約先行 → Wave 1..N 互斥並行）、狀態流轉規則、跨界升級處理，以及可直接使用的 Leader 總控與 Worker 派工提示詞範本。
4. **`AGENTS.md` 漸進式披露**：根目錄 `AGENTS.md` 行數嚴格 `<= 120` 行（目標 `85–105` 行），僅保留核心紅線、四項誠實回報格式與「情境觸發路由表」，將操作細節單一真相化至 Tier 1 手冊，且由 `verify-docs.mjs` 自動守護行數上限。
5. **防漂移專案記憶與快速冷啟動機制**：建立 `docs/agent-notes/PROJECT_CONTEXT.md`（`<= 100` 行，強制涵蓋「專案定位與當前基線」、「明確非目標與禁止漂移邊界（Non-Goals）」、「核心架構與領域不變量（Core Invariants）」、「新 Agent 60 秒冷啟動接手動線」）、`docs/agent-notes/INDEX.md`（`<= 80` 行）、`_template-note.md` 與 `worktree-and-platform.md`；`plans/_template-plan.md` 強制聲明 `Owned Paths` 與 `Out-of-Scope`。
6. **CI 自動化流程**：建立 `.github/workflows/ci.yml`（`permissions: contents: read`、第三方 Action 固定 40 字元 Commit SHA、無 `pull_request_target`、無 `${{ github.event.* }}` 直接拼接 Shell），與 `scripts/ci-guard.mjs`（攔截紅線追蹤檔案、高風險密鑰特徵、`changelog.md` 歷史竄改）及 `docs/CI_PIPELINE.md`。
7. **文檔防腐化機制**：升級 `scripts/verify-docs.mjs`（保留現有匯出介面相容性），通過 `node scripts/verify-docs.mjs --max-stale-days 90`，涵蓋行數上限、`PROJECT_CONTEXT.md` 結構檢查、全庫 Markdown 相對連結檢查、`README.md` 導覽同步、Agent Note 雙向索引與 `Scope Paths` 存在性、`To Do List.md` 優先級 `A -> B -> C -> D -> E` 單調性及 `plans/` 無孤兒計劃書檢查；新增 `docs/DOC_GOVERNANCE.md`。
8. **自動化測試覆蓋**：新增零依賴測試套件 `tests/governance-scripts.test.mjs`，以 `node --test tests/governance-scripts.test.mjs` 於隔離臨時 Git repository 實測上述所有正反面情境（含 `brief`、`checkpoint`、`verify-scope` 越界阻斷、`N×N` 交叉衝突偵測與 `PROJECT_CONTEXT.md` 防腐）並 100% 通過。
9. **標準書面繁體中文統一與治理閉環**：除 `changelog.md` 既有歷史段落（`## v0.1.1` 與 `## v0.1.0`）原封不動保留外，全庫全面統一為標準書面繁體中文；完成 Gate 1 安全自審、更新 `changelog.md`（頂部新增 `v0.2.0`）、`To Do List.md`（移動 `TD-002` 至已完成最前）與 `DECISIONS.md`，且 `node scripts/ci-guard.mjs --base origin/main` 退出碼為 `0`。

---

## 2. 系統架構與六大機制詳細規格（Architecture & Exact Specifications）

```mermaid
flowchart TD
    L["Leader Agent (Primary Workspace on MAIN_BRANCH)<br/>Read-Only Control Plane: Wave Dispatch, Scope Guard, Merge Queue"]
    T0["Tier 0: AGENTS.md (<= 120 lines)<br/>Core Red-Lines + Trigger Routing Table"]
    MEM["Anti-Drift Memory (Cold-Start < 60s)<br/>PROJECT_CONTEXT.md (<= 100L) + INDEX.md (<= 80L)"]

    L -->|"1. Reads Tier 0 + Memory"| T0
    T0 -->|"2. Loads Non-Goals & Invariants"| MEM
    L -->|"3. worktree-manager create / brief"| W1["Worker Agent 1<br/>Worktree wt-td-101 (Slot 1, Port +100)<br/>Owned: src/auth/**"]
    L -->|"3. worktree-manager create / brief"| W2["Worker Agent 2<br/>Worktree wt-td-102 (Slot 2, Port +200)<br/>Owned: src/billing/**"]
    W1 -->|"4. checkpoint + verify-scope + Gate 1"| ST["Leader Status & NxN merge-tree Matrix"]
    W2 -->|"4. checkpoint + verify-scope + Gate 1"| ST
    ST -->|"5. Gate 2 Fresh Subagents"| R["Independent Review Agents 1..3<br/>(Security / Conflict / Goal & Anti-Drift)"]
    R -->|"6. All APPROVE -> Gate 3"| DEV["Developer Merge Approval -> cleanup & gc"]
    CI["CI Pipeline (.github/workflows/ci.yml)<br/>ci-guard.mjs + verify-docs.mjs + node --test"] -.->|"Enforces on PR & Push"| ST
```

### 2.1 多 Worktree 並行與資源隔離機制

#### A. 升級 [`scripts/preflight-git.mjs`](../scripts/preflight-git.mjs)
保留既有匯出函式 `inspectPreflight`、`claimLease`、`releaseLease` 的參數與回傳結構向後相容，並新增以下能力：
1. **任務／分支防撞檢查（`claimLease`）**：
   - 讀取 `.agent-locks/*.json` 所有未超過 TTL 的其他活躍租約（排除自身 `agentId`）。
   - 若存在相同 `task`（非 `unspecified`）或相同 `branch`（非 `unspecified`）的活躍租約，立即拋出錯誤並退出（Exit Code `1`），防止兩個 Agent 同時重複領取同一 `TD-XXX` 或操作同一分支。
2. **修改範圍宣告與重疊警告（`--paths` / `--strict-scopes`）**：
   - `--claim` 新增選用參數 `--paths <csv>`，將正規化後的前綴路徑陣列寫入租約檔 `scopes: string[]`（同時儲存為 `ownedPaths` 供編排器使用）。
   - 檢查其他活躍租約的 `scopes` 是否存在前綴重疊（如 `scripts/` 與 `scripts/verify-docs.mjs`）；預設輸出警告至 `stderr`，若傳入 `--strict-scopes` 則直接阻斷並退出（Exit Code `1`）。
3. **原子寫入與續租（`--heartbeat`）**：
   - `claimLease` 寫入租約時先寫入同目錄臨時檔再以 `renameSync` 原子替換，避免並發讀取時取得半截 JSON。
   - 新增 `heartbeatLease({ cwd, agentId })` 與 CLI `--heartbeat <agent-id>`，更新現存租約的 `updatedAt` 與 `pid`（若租約不存在則報錯）。

#### B. 資源隔離與連接埠偏移（`scripts/worktree-manager.mjs` 基礎層）
僅使用 Node 內建模組（`node:child_process`、`node:fs`、`node:path`、`node:url`），所有 Git 命令一律以 `execFileSync('git', args, { shell: false })` 執行：
- **輸入白名單驗證**：
  - `agentId`：`/^[a-zA-Z0-9._-]+$/`（且非 `.` 或 `..`）
  - `task`：`/^TD-\d{3,}$/`
  - `branch`：`/^(feat|fix|sec|refactor|docs|test|chore)\/[a-z0-9._-]+$/`
  - Worktree 路徑一律經 `path.resolve` 並以 `path.relative(dirname(primaryRoot), targetPath)` 驗證不越界、不含 `..`。
- **Slot 與連接埠隔離**：
  - `create` 從 `1..16` 中分配最小未被佔用的 `slot`，計算 `portOffset = slot * 100`、`suggestedAppPort = basePort + portOffset`（預設 `basePort = 3000`）。
  - 於新 Worktree 根目錄寫入受 `.gitignore` 保護的 `.worktree-env.json`（含 `agentId`、`task`、`branch`、`slot`、`portOffset`、`suggestedAppPort`、`ownedPaths`、`createdAt`），確保多 Worktree 並行啟動本地測試服務時互不搶佔連接埠。
- **未提交修改保護與回收**：
  - `cleanup --agent <id> [--delete-branch] [--force]`：預設先檢查目標 Worktree `git status --porcelain`；若有未提交或未追蹤檔案且未帶 `--force`，拒絕移除以防誤毀工作成果。`--delete-branch` 僅使用安全刪除 `git branch -d`。
  - `gc [--ttl-hours 4]`：自動清除目標 Worktree 在磁碟與 `git worktree list` 皆已不存在的過期租約，並執行 `git worktree prune`。

---

### 2.2 Leader-Worker 多 Agent 編排機制（`docs/MULTI_AGENT_ORCHESTRATION.md` + `scripts/worktree-manager.mjs`）

#### A. 四層角色拓撲與主從平面分離
1. **Leader Agent（協調控制平面）**：
   - **工作位置**：固定駐留於**主工作區（`main` 乾淨基線）**，嚴禁於主工作區直接修改業務程式碼或切換分支。
   - **職責**：讀取待辦與專案記憶 → 拆解任務依賴 DAG 與分波次排程（Waves）→ 為每個子任務劃定**互斥的 `ownedPaths`** → 執行 `worktree-manager.mjs create` 與 `brief` 派發 Worker → 透過 `status` 監控進度與交叉衝突 → 於交付前強制檢查 `verify-scope` → 調度 Gate 2 三獨立審查 Agent → 彙整呈交 Gate 3 Developer 批准並按序收斂清理。
2. **Worker Agents 1..N（並行執行平面）**：
   - **工作位置**：各自位於獨立 Worktree（`../<repo>-wt-td-XXX`）。
   - **職責**：冷啟動讀取 `brief` 輸出與 `PROJECT_CONTEXT.md` → 嚴格僅在核准的 `ownedPaths` 內開發與測試 → 完成里程碑或中斷交接時執行 `checkpoint` → 若需求被迫修改 `ownedPaths` 以外的檔案，**嚴禁擅自越界修改**，必須立即執行 `checkpoint --status blocked --note "需修改 <path>"` 升級回報 Leader → 完成實作、測試與 Gate 1 後將狀態設為 `ready_for_review`。
3. **Independent Review Agents 1..3（獨立驗證平面）**：
   - 全新上下文唯讀審查安全、衝突與回歸測試、目標達成度與防漂移合規性。
4. **Developer（最終決策者）**：
   - 核定跨波次規劃與執行 Gate 3 最終 Merge 批准。

#### B. 無衝突分波次編排協議（Wave Scheduling）
- **Wave 0（共用契約前置波）**：所有會被多模組依賴的共用型別、資料庫 Migration 序號、核心 API 契約或環境設定，必須先由單一 Worker 完成並合併進 `main`，避免後續平行分支發生語意碰撞。
- **Wave 1..N（互斥路徑全速並行波）**：Leader 依據 `ownedPaths` 互斥原則，同時派出多個 Worker 在各自 Worktree 並行開發。
- **串列收斂合併**：當多個 Worker 進入 `ready_for_review`，Leader 依據 `worktree-manager.mjs status` 輸出的 `N×N` 衝突矩陣決定合併順序；每合併一個 PR 至 `main` 後，通知尚未合併的 Worker rebase 最新 `origin/main` 並重新執行 `verify-scope` 與測試。

#### C. `scripts/worktree-manager.mjs` 編排控制子指令規格
除基礎 `create`、`heartbeat`、`cleanup`、`gc` 外，完整實作以下四個協調控制子指令：
1. **`brief --agent <id> [--json]`**：
   - 為新開或接手 Worker Agent 生成精簡的**冷啟動派工／斷點接手包**：彙整租約中的 `task`、`branch`、`worktreePath`、`slot`/`portOffset`、`ownedPaths`、當前 `status` 與最新 `checkpoint` 摘要、對應 `plans/*.md` 路徑、必讀記憶清單（`PROJECT_CONTEXT.md`、`INDEX.md`），以及 Worktree 內最新的 `git log -n 3 --oneline` 與 `git status --short`。
2. **`checkpoint --agent <id> --status <active|blocked|ready_for_review|approved> --note <summary>`**：
   - 驗證狀態值符合白名單枚舉，原子更新 `.agent-locks/<agentId>.json` 中的 `status`、`lastCheckpointNote`、`lastCheckpointAt` 與 `updatedAt`（同時附加至保留最近 10 筆的 `checkpointHistory`），讓 Leader 與後續接手 Agent 清楚掌握斷點進度與阻塞原因。
3. **`verify-scope --agent <id> [--main <main>] [--strict]`**：
   - 讀取租約中的 `ownedPaths`（支持目錄前綴如 `scripts/` 或精確檔案路徑如 `README.md`）。
   - 計算目標 Worktree 相對於 `baseRef` 的已提交變更（`git diff --name-only <baseRef>...HEAD`）與未提交／未追蹤檔案（`git status --porcelain`）。
   - 逐一比對所有變動檔案是否命中 `ownedPaths`（若 `ownedPaths` 含治理閉環允許檔或使用者明確授權白名單）；**若偵測到任何未授權越界檔案，立即明確列出違規路徑並回傳非零退出碼（Exit Code `1`）**，作為 Leader 送交 Gate 2 前的硬性卡控。
4. **`status [--main <main>] [--json]`（Leader 總控視圖）**：
   - 輸出所有 Worktree 列表、活躍／過期租約、`status` 狀態機、最新 `lastCheckpointNote`、`slot`／連接埠分配表、宣告範圍（`ownedPaths`）重疊警告與自動越界掃描結果。
   - **雙層無破壞性 `git merge-tree` 衝突矩陣**：
     - 檢查每個活躍任務分支與 `<baseRef>`（`origin/<main>` 或 `<main>`）的合併衝突；
     - 對所有活躍任務分支進行 **兩兩交叉（N×N）** `git merge-tree --write-tree <branchA> <branchB>` 檢測，提前標記哪兩個並行分支若同時推進將會衝突，並給出無衝突優先合併建議順序。

#### D. 新增 `docs/MULTI_AGENT_ORCHESTRATION.md`
詳細記錄主從平面分離守則、分波次排程流程、狀態機流轉圖、跨界升級處理規範，以及可直接貼用的 **Leader Agent 總控提示詞** 與 **Worker Agent 冷啟動／斷點接手提示詞**。

---

### 2.3 `AGENTS.md` 漸進式披露架構（Progressive Disclosure）

將 [`AGENTS.md`](../AGENTS.md) 重構為 **Tier 0 常駐路由憲章**，嚴格控制於 **`<= 120` 行**（目標 `85–105` 行）：
- **Tier 0 常駐保留內容**：
  1. 核心誠實原則（嚴禁虛構驗證、嚴禁以單一 HTTP 200 充當完整 UI／執行驗證、四項強制回報欄位：`已實作`／`已測試`／`未完成`／`已知風險`）。
  2. 硬性紅線清單（禁止直改 `main`、禁止提交紅線檔案、禁止改寫 `changelog.md` 歷史條目、嚴禁越過 `ownedPaths` 擅自改檔、未獲四方確認禁止 Merge）。
  3. **漸進式載入觸發路由表（Trigger → Target Document → Mandatory Action）**：
     - 任何新開 Agent 冷啟動防漂移（必讀）→ [`docs/agent-notes/PROJECT_CONTEXT.md`](../docs/agent-notes/PROJECT_CONTEXT.md)
     - Leader 多 Agent 編排與分波次協調 → [`docs/MULTI_AGENT_ORCHESTRATION.md`](../docs/MULTI_AGENT_ORCHESTRATION.md)
     - 開工檢查與多 Worktree 操作 → [`docs/GITHUB_WORKFLOW.md`](../docs/GITHUB_WORKFLOW.md)
     - 安全紅線與 Gate 1 自審 → [`SECURITY.md`](../SECURITY.md)
     - 模組陷阱與實務筆記索引 → [`docs/agent-notes/INDEX.md`](../docs/agent-notes/INDEX.md)
     - 任務規劃與架構決策 → [`plans/00-handoff-index.md`](../plans/00-handoff-index.md)、[`DECISIONS.md`](../DECISIONS.md)
     - CI 檢查與安全守衛 → [`docs/CI_PIPELINE.md`](../docs/CI_PIPELINE.md)
     - 文件閉環與防腐規則 → [`docs/DOC_GOVERNANCE.md`](../docs/DOC_GOVERNANCE.md)
     - Gate 2 三獨立審查與 Gate 3 彙整 → [`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md)
  4. 最小指令速查表（Pre-flight、Worktree Create/Brief/Verify-Scope/Status、Docs Verify、CI Guard）。
- **單一真相原則**：移除 `AGENTS.md` 中與 Tier 1 手冊重複的大段指令步驟與表格，並由 `verify-docs.mjs` 強制驗證 `<= 120` 行上限。

---

### 2.4 防漂移專案記憶與快速冷啟動機制（`docs/agent-notes/` + `plans/_template-plan.md`）

建立**三層防漂移記憶閉環**，讓任何新開 Agent 在 60 秒內對齊現況，杜絕跨會話功能反覆漂移：
1. **第一層：全局防漂移錨點 `docs/agent-notes/PROJECT_CONTEXT.md`（硬性上限 `<= 100` 行）**
   - 強制包含四個標準章節（由 `verify-docs.mjs` 自動驗證存在與非空）：
     - `## 1. 專案定位與當前基線`（專案核心目標、目前版本、關鍵入口與驗收指令）
     - `## 2. 明確非目標與禁止漂移邊界（Non-Goals）`（明確列出「本專案不做什麼／不可擅自引入的模式」，防止新 Agent 憑臆測重構）
     - `## 3. 核心架構與領域不變量（Core Invariants）`（不可破壞的資料契約、介面相容性與安全邊界）
     - `## 4. 新 Agent 60 秒冷啟動接手動線`（明確順序：讀 `AGENTS.md` → 讀 `PROJECT_CONTEXT.md` → 跑 `worktree-manager.mjs brief` / 讀對應 `plans/*.md` → 僅按路徑載入對應 `agent-notes`）
2. **第二層：主題踩坑索引 `docs/agent-notes/INDEX.md`（`<= 80` 行）＋ 主題短筆記**
   - `docs/agent-notes/INDEX.md`：區分 `PROJECT_CONTEXT.md`（全局不變量）、`agent-notes/<topic>.md`（模組陷阱）、`DECISIONS.md`（ADR）、`To Do List.md`（待辦）與 `changelog.md`（歷史）之記憶邊界，並維護主題索引表。
   - `docs/agent-notes/_template-note.md`：供新增主題複製之標準格式範本。
   - `docs/agent-notes/worktree-and-platform.md`：記錄本範本實測確認的環境記憶（Windows PowerShell 5.1 語法限制、Worktree 共享 `.git` common-dir 租約機制、未設全域 Git 身份時的本機設定注意事項）。
   - 每份主題筆記檔頭強制具備機器可解析元資料：
     ```markdown
     > **Scope Paths**: `scripts/preflight-git.mjs`, `scripts/worktree-manager.mjs`
     > **Last Verified**: YYYY-MM-DD
     > **Capacity**: Max 10 entries / 150 lines
     ```
   - 嚴禁於筆記內記錄任何密鑰、Token、密碼或個人隱私資料；陷阱被程式碼根治後應淘汰刪除，長期規範應晉升至 `DECISIONS.md`。
3. **第三層：任務級邊界與斷點交接契約（`plans/_template-plan.md` + `brief` / `checkpoint`）**
   - `plans/_template-plan.md` 第 1 節新增必填欄位：**`允許修改路徑（Owned Paths）`** 與 **`禁止漂移邊界（Out-of-Scope）`**。
   - 新 Agent 接手任何工作前透過 `worktree-manager.mjs brief --agent <id>` 即刻取得上述邊界與最後 `checkpoint`；完成後透過 `verify-scope` 與 Independent Agent 3 雙重核對無機能或範圍漂移。

---

### 2.5 CI 自動化流程

#### A. 新增 `scripts/ci-guard.mjs`（零依賴安全與歷史守衛）
支援 CLI：`node scripts/ci-guard.mjs [--root <dir>] [--base <git-ref>] [--json]`，並匯出核心函式供測試：
1. **紅線檔案納入追蹤檢查（`checkTrackedRedlineFiles`）**：
   - 執行 `git ls-files -z` 掃描已追蹤檔案，攔截 `.env`（排除 `.env.example`）、`*.key`、`*.pem`、`*.crt`、`*.csr`、`*.p12`、`*.pfx`、`id_rsa*`、`id_ed25519*`、`*.db*`、`*.sqlite*`、`*.log`、`.agent-locks/*`、`.worktree-env.json`、`$null`。
2. **高風險密鑰特徵掃描（`scanTrackedSecrets`）**：
   - 掃描受追蹤文本檔案，攔截私鑰標頭（`-----BEGIN ... PRIVATE KEY-----`）、GitHub PAT（`ghp_...`、`github_pat_...`）、AWS Access Key ID（`AKIA...`）、Slack Token（`xox[baprs]-`）等高信度洩漏特徵。
3. **`changelog.md` 歷史不可變檢查（`checkChangelogImmutability`）**：
   - 當提供 `--base <git-ref>` 且基準存在 `changelog.md` 時，擷取基準版自第一個版本標題（`^## (v\d+\.\d+\.\d+|Alpha\s*\d+\.\d+\.\d+)\b`）起至檔尾的全部歷史內容，驗證當前 `changelog.md` 尾部完全保留該歷史內容且一字未改。

#### B. 新增 `.github/workflows/ci.yml`
嚴格遵守 [`SECURITY.md`](../SECURITY.md) 領域 7：
- 僅於 `pull_request`（`branches: [main]`）與 `push`（`branches: [main]`）觸發，**絕不使用 `pull_request_target`**。
- Job 層級設定最小權限 `permissions: { contents: read }`。
- `actions/checkout` 與 `actions/setup-node` 使用完整 40 字元 Commit SHA 釘選（並附註版本 tag）。
- 動態參數僅透過 `env:` 傳遞，零 `${{ github.event.* }}` 直接拼接 Shell。
- 包含 `verify-docs`（執行 `ci-guard.mjs`、`verify-docs.mjs --max-stale-days 90`、`node --test tests/*.test.mjs`）與 `project-checks`（偵測 `package.json` 並自動執行已定義之 `typecheck`、`lint`、`build`、`test`）。

#### C. 新增 `docs/CI_PIPELINE.md`
完整說明 CI Workflow 設計、Branch Protection 必勾選之 Status Checks（`verify-docs`、`project-checks`）、下游專案接入與失敗排錯指南。

---

### 2.6 文檔防腐化機制

#### A. 升級 [`scripts/verify-docs.mjs`](../scripts/verify-docs.mjs)
完全保留既有 `extractChangelogVersion`、`extractDocVersion`、`validateTodoList`、`verifyDocs` 匯出簽名與 `--root` / `--version-doc` CLI 參數，新增以下六項防腐檢核（支援 `--max-stale-days <N>` 預設 `90`、支援 `--now <YYYY-MM-DD>` 供確定性測試）：
1. **漸進式披露行數與容量守衛**：
   - `AGENTS.md` `<= 120` 行。
   - `docs/agent-notes/PROJECT_CONTEXT.md` `<= 100` 行。
   - `docs/agent-notes/INDEX.md` `<= 80` 行。
   - `docs/agent-notes/*.md`（排除 `INDEX.md`、`PROJECT_CONTEXT.md`、`_template-note.md`）每份 `<= 150` 行且 `### [NOTE-` 條目數 `<= 10`。
2. **`PROJECT_CONTEXT.md` 防漂移結構檢查**：
   - 必須存在且非空，且必須包含「專案定位」、「非目標 / Non-Goals」、「不變量 / Invariants」、「冷啟動」四個必要段落標題，防止防漂移基準被誤刪或掏空。
3. **全庫 Markdown 本地連結檢查**：
   - 掃描所有專案 Markdown 檔案（排除 `.git/`、`node_modules/`、`dist/`、`build/`），剝除圍欄程式碼區塊（```` ``` ````）與行內反引號（`` `...` ``）後解析 `[label](target)`。
   - 忽略 `http://`、`https://`、`mailto:` 與 `#...`；對相對檔案路徑（處理 URL decode 如 `%20` 並去掉 `#anchor`），驗證不越出 `repoRoot` 且目標檔案真實存在。
4. **`README.md` 檔案導覽同步檢查**：
   - 確認 `scripts/*.mjs`、`docs/*.md`、`docs/agent-notes/INDEX.md`、`docs/agent-notes/PROJECT_CONTEXT.md`、`.github/workflows/*.yml` 與根目錄核心治理檔皆有列於 `README.md`，消滅無主幽靈檔案。
5. **Agent Notes 雙向索引、程式碼錨點與新鮮度檢查**：
   - 核對 `docs/agent-notes/INDEX.md` 與 `docs/agent-notes/*.md`（排除 `INDEX.md`、`PROJECT_CONTEXT.md`、`_template-note.md`）雙向一致。
   - 解析筆記 `Scope Paths` 內反引號路徑，驗證每個路徑於 `repoRoot` 內真實存在。
   - 解析 `Last Verified: YYYY-MM-DD`，驗證格式合法且距今未超過 `--max-stale-days` 天。
6. **`To Do List.md` 優先級單調性與 `plans/` 孤兒檢查**：
   - 驗證 `## 待辦項目` 至 `## 已完成項目` 之間的 `### [A-E] TD-XXX` 嚴格按 `A -> B -> C -> D -> E` 非遞減排序。
   - 確認 `plans/*.md`（排除 `00-handoff-index.md` 與 `_template-plan.md`）皆已登記於 `plans/00-handoff-index.md`。

#### B. 新增 `docs/DOC_GOVERNANCE.md`
集中規範各類文件的單一真相職責、更新時機、防腐預算與出現防腐告警時的標準修復流程。

---

### 2.7 全庫語言風格統一與自動化測試覆蓋

1. **新增 `.gitignore`**：依據升級後的 `.gitignore.template` 產生根目錄 `.gitignore`，排除 `.env`、金鑰、本地資料庫、建置產物、`.agent-locks/` 與 `.worktree-env.json`。
2. **全庫標準書面繁體中文統一**：全面檢視並潤飾所有範本文件、提示詞與腳本輸出，去除粵語口語用詞（如「嘅」、「喺」、「唔」、「畀」、「係」、「先至」、「停低」、「今次」等），統一為標準書面繁體中文。
   - **歷史紅線例外**：[`changelog.md`](../changelog.md) 的 `## v0.1.1` 與 `## v0.1.0` 既成歷史條目**一字不動**，以完全符合歷史不可變原則與 `ci-guard.mjs` 檢查；僅於最頂部新增 `## v0.2.0` 版本條目。
3. **新增自動化測試 `tests/governance-scripts.test.mjs`**：
   - 使用 Node 內建 `node:test` 與 `node:assert/strict` 建立臨時隔離 Git repository（測試結束後完整清理），實測覆蓋：
     - `preflight-git.mjs`：乾淨分支、髒工作區自動判定 `WORKTREE`、同 `task`/`branch` 碰撞阻斷、`--paths` 範圍重疊、`--heartbeat` 與 `--release`。
     - `worktree-manager.mjs`：`create`（Worktree ＋ `.worktree-env.json` ＋ 不重複 `slot`/`portOffset`）、`brief`（冷啟動接手包）、`checkpoint`（狀態流轉與歷史記錄）、`verify-scope`（合法路徑通過與越界修改阻斷）、`status`（`N×N` `git merge-tree` 交叉衝突矩陣偵測）、`cleanup`（未提交變更保護與安全回收）、`gc`。
     - `verify-docs.mjs`：正常 repo 通過；攔截 `AGENTS.md` 超行、`PROJECT_CONTEXT.md` 缺塊或超行、死鏈、`README.md` 漏列檔案、未索引筆記、失效 `Scope Paths`、過期 `Last Verified`、`To Do List.md` 優先級倒置、孤兒計劃書。
     - `ci-guard.mjs`：正常 repo 通過；攔截已追蹤 `.env`／私鑰／`.agent-locks/`、高風險密鑰字串、以及 `changelog.md` 歷史條目竄改。

---

## 3. 檔案改動清單（File Change Matrix）

| 檔案路徑 | 動作 | 具體改動摘要 |
| :--- | :---: | :--- |
| `AGENTS.md` | 修改 | 重構為 Tier 0 漸進式披露路由憲章（`<= 120` 行），統一為標準書面繁體中文 |
| `SECURITY.md` | 修改 | 補充領域 7 與 `.worktree-env.json` 紅線說明，統一為標準書面繁體中文 |
| `README.md` | 修改 | 更新核心能力、流程圖、File Map（含編排／記憶／CI／防腐文件）與標準書面繁體中文 |
| `DECISIONS.md` | 修改 | 新增 `ADR-003`（漸進式披露與防漂移記憶）、`ADR-004`（Leader-Worker 編排、Slot 隔離與 CI 防腐） |
| `To Do List.md` | 修改 | 登記並結案 `TD-002`（實作收尾階段移至已完成最前），與 `TD-001` 共同保存於已完成區 |
| `changelog.md` | 修改 | **保留 `## v0.1.1` 與 `## v0.1.0` 原文不動**，僅於頂部新增 `## v0.2.0` 完整條目 |
| `.gitignore.template` | 修改 | 確認包含 `.worktree-env.json` 忽略規則並與 `.gitignore` 一致 |
| `.gitignore` | 檢查 | 已於 `TD-001` 建立，確認與 `.gitignore.template` 一致 |
| `.github/pull_request_template.md` | 修改 | 補充 `verify-scope`、`ci-guard.mjs` 與漸進式披露檢查項，統一為標準書面繁體中文 |
| `.github/workflows/ci.yml` | 新增 | 建立最小權限、SHA 釘選之 CI 自動化 Workflow（`verify-docs` + `project-checks`） |
| `docs/GITHUB_WORKFLOW.md` | 修改 | 整合 `worktree-manager.mjs` 生命週期、Slot/Port 隔離與標準書面繁體中文 |
| `docs/MULTI_AGENT_ORCHESTRATION.md` | 新增 | Leader-Worker 主從編排指南、Wave 排程、狀態機、越界升級與提示詞範本 |
| `docs/REVIEW_AGENTS.md` | 修改 | 補充範圍防漂移、文件防腐與 CI 查驗要點，統一為標準書面繁體中文 |
| `docs/CI_PIPELINE.md` | 新增 | CI 流程手冊、Branch Protection 設定指南與排錯說明 |
| `docs/DOC_GOVERNANCE.md` | 新增 | 文檔防腐化規則、行數預算、單一真相邊界與修復規範 |
| `docs/agent-notes/PROJECT_CONTEXT.md` | 新增 | 全局防漂移錨點與 60 秒冷啟動接手基準（`<= 100` 行） |
| `docs/agent-notes/INDEX.md` | 新增 | Agent Note 專案記憶索引總覽（`<= 80` 行）與寫入／淘汰規範 |
| `docs/agent-notes/_template-note.md` | 新增 | Agent Note 主題筆記標準範本 |
| `docs/agent-notes/worktree-and-platform.md` | 新增 | 首份真實專案記憶筆記（PowerShell 5.1、Worktree 共用鎖與 Git 身份限制） |
| `plans/00-handoff-index.md` | 修改 | 保留 `01` (`TD-001`) 並登記 `02` (`TD-002`) 計劃狀態 |
| `plans/_template-plan.md` | 修改 | 新增必填 `Owned Paths`／`Out-of-Scope` 防漂移契約與標準書面繁體中文 |
| `plans/02-td-002-harness-governance-v2-plan.md` | 新增 | 本任務之完整架構設計與實作計劃書 |
| `scripts/preflight-git.mjs` | 修改 | 新增 `task`/`branch` 碰撞阻斷、`--paths` 範圍重疊檢查與 `--heartbeat` 續租 |
| `scripts/worktree-manager.mjs` | 新增 | 多 Worktree 與 Leader 編排協調器（`create`/`brief`/`checkpoint`/`verify-scope`/`status`/`heartbeat`/`cleanup`/`gc`） |
| `scripts/ci-guard.mjs` | 新增 | CI 安全與歷史不可變守衛（紅線追蹤、密鑰特徵、`changelog.md` 歷史鎖定） |
| `scripts/verify-docs.mjs` | 修改 | 擴充為全庫文檔防腐化驗證器（行數上限、防漂移結構、死鏈、導覽同步、記憶錨點、優先級單調性） |
| `tests/governance-scripts.test.mjs` | 新增 | 零依賴自動化單元與整合測試套件（涵蓋全部腳本與編排正反面情境） |

---

## 4. 安全觸點與風險評估（Security Touchpoints — Gate 1 & Agent 1 必查）

- **認證與授權影響**：本專案為開發治理範本，無執行期登入端點；權限控制重點在於 GitHub Actions Workflow 採用最小權限 `permissions: { contents: read }`、Worker 受 `verify-scope` 硬性限制不可越權改動 `ownedPaths` 以外檔案，以及 `AGENTS.md` 嚴禁在未獲 Developer 批准前執行合併。
- **輸入驗證與注入防護（`SECURITY.md` 領域 3）**：
  - `scripts/preflight-git.mjs` 與 `scripts/worktree-manager.mjs` 對所有 CLI 輸入（`agentId`、`task`、`branch`、`status`、`baseRef`）實施嚴格正則／枚舉白名單驗證。
  - 所有外部命令一律透過 `execFileSync('git', args, { shell: false })` 執行，嚴禁任何 shell 字串拼接。
  - Worktree 目錄與鎖檔路徑一律經 `path.resolve` 與 `path.relative` 驗證不發生路徑穿越（Path Traversal）。
- **資料完整性與併發安全（`SECURITY.md` 領域 4）**：
  - 租約檔案採用同目錄臨時檔寫入後原子替換（`renameSync`），防止並發讀寫損毀 JSON。
  - `worktree-manager.mjs cleanup` 預設檢查工作區是否乾淨，拒絕誤刪未提交程式碼；`--delete-branch` 僅允許 `-d`（已合併安全刪除）。
- **依賴與供應鏈安全（`SECURITY.md` 領域 6）**：
  - 全套腳本與測試均為**零第三方 npm 依賴**（僅使用 Node.js 內建標準庫），供應鏈風險為零。
- **GitHub Actions 與 CI/CD 安全（`SECURITY.md` 領域 7）**：
  - 第三方 Actions（`actions/checkout`、`actions/setup-node`）全部釘選完整 40 字元 Commit SHA，避免 tag 被劫持。
  - 禁用 `pull_request_target`；所有動態參數透過 `env:` 注入，杜絕 `${{ github.event.* }}` Script Injection。

---

## 5. 邊界條件與衝突風險（Edge Cases & Conflict Surface — Agent 2 必查）

- **跨平台路徑相容性（Windows vs Linux CI）**：Windows 下 `git worktree list --porcelain` 與 `path.relative` 會產生反斜線 `\` 與磁碟機代號大小寫差異；所有路徑比較、`ownedPaths` 前綴比對與 Markdown 連結檢查必須先統一正規化為 `/`（並正確處理檔名含空白的 URL encode 如 `To%20Do%20List.md`）。
- **`changelog.md` 歷史保護與 `ci-guard.mjs --base origin/main`**：`main` 分支已有 `## v0.1.1` 與 `## v0.1.0`；實作階段必須確保歷史段落逐字不改，僅於頂部新增 `## v0.2.0`，否則 `ci-guard.mjs` 必將阻斷。
- **既成介面相容性**：`scripts/preflight-git.mjs` 與 `scripts/verify-docs.mjs` 必須保留原有匯出函式名稱與既有 CLI 旗標行為，確保下游或現有呼叫方不中斷。
- **Markdown 連結檢查誤報防護**：必須剝除圍欄程式碼區塊（```` ``` ````）與行內反引號（`` `...` ``）內的佔位範例（例如 `plans/<plan-file>.md`），避免文件範例觸發假死鏈誤報。

---

## 6. 驗收指令清單（Verification Commands）

```bash
node scripts/verify-docs.mjs --max-stale-days 90
node scripts/ci-guard.mjs --base main
node --test tests/governance-scripts.test.mjs
node scripts/worktree-manager.mjs status
node scripts/worktree-manager.mjs verify-scope --agent <agent-id>
```

---

## 7. 結案與四方 Merge Gate 檢查表

- [x] 開工前已執行 `scripts/preflight-git.mjs` 並正確於獨立 Branch / Worktree 開發
- [x] **Gate 1**：已完成任務前自我安全審查（[`SECURITY.md`](../SECURITY.md)），無未解決 A/B 級問題
- [x] **Gate 2 — Agent 1（獨立安全審查員）**：`APPROVE`
- [x] **Gate 2 — Agent 2（獨立衝突與回歸測試員）**：`APPROVE`（`git merge-tree` 零衝突 ＋ 全套測試實跑通過）
- [x] **Gate 2 — Agent 3（獨立目標達成驗證員）**：`APPROVE`（目標、防漂移邊界與文件閉環全部達標）
- [x] **Gate 3 — Developer（人類開發者）**：已明確確認無衝突且方案可行，批准 Merge
