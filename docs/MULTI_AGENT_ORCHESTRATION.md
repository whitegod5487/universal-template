# MULTI_AGENT_ORCHESTRATION.md —— Leader-Worker 多 Agent 並行編排手冊

> 本手冊定義 `universal-template` 的**多 Agent 分波次編排、主從平面分離、範圍守衛（`ownedPaths`）與無衝突收斂協議**。
> **TD-006 增補**：Developer 只與 Leader 互動；Leader 作為 Developer 單一互動介面、純協調不寫業務碼；所有需求以 Cut & Dispatch 契約派工；Worker 完成 Gate 1 與 `verify-scope` 後，由 Leader／Review Dispatcher 自動調度 Gate 2 三獨立審查。

---

## 1. 主從平面分離原則（Control Plane vs Execution Plane）

| 角色 | 駐留位置 | 權限與職責邊界 | Developer 互動邊界 |
| :--- | :--- | :--- | :--- |
| **Leader Agent（總控編排者）** | 主工作區（固定停留於乾淨 `main`） | **唯讀／控制平面**：拆解任務 DAG、劃定互斥 `ownedPaths`、呼叫 `scripts/worktree-manager.mjs` 派發與監控 Worktree、核驗 `verify-scope`、調度 Gate 2 三獨立審查、呈交 Gate 3 並按序收斂合併。**嚴禁在主工作區直接修改業務程式碼或切換任務分支。** | **Developer 唯一對外窗口**：負責需求澄清、拆解、派工、進度彙報、風險升級與 Gate 3 呈交；不得把 Worker 原始日誌直接轉給 Developer。 |
| **Worker Agents 1..N（並行執行者）** | 各自獨立 Git Worktree（`../universal-template-wt-<slug>`） | **執行平面**：冷啟動讀取 `brief` 與 `PROJECT_CONTEXT.md`；僅在核准的 `ownedPaths` 內實作與測試；定期執行 `checkpoint`；遇跨界需求必須設為 `blocked` 回報 Leader，嚴禁擅自越界修改。 | 只與 Leader 或其授權的 Gate 2 Dispatcher 溝通；不得繞過 Leader 直接向 Developer 要求變更範圍。 |
| **Independent Agents 1..3（獨立審查者）** | 全新隔離上下文（唯讀查驗目標分支） | 依 [`REVIEW_AGENTS.md`](REVIEW_AGENTS.md) 獨立驗證安全、衝突與回歸測試、目標達成度與防漂移合規性。 | 只向 Leader／Dispatcher 回傳獨立審查報告；不得與實作者或彼此交換結論。 |
| **Developer（人類開發者）** | Gate 決策端 | 核定跨波次規劃與執行 **Gate 3 最終 Merge 批准**。 | 只與 Leader 對話；僅有三個互動點：需求輸入、決策裁決、Gate 3 批准。 |

### 1.1 Leader 作為 Developer 單一互動介面（Leader 純協調鐵律）

- **單一窗口**：Developer 只需面對 Leader；不直接對 Worker 下指令、不直接管理 Worktree、不直接閱讀原始 Agent 日誌。
- **Leader 純協調**：Leader 只做需求澄清、任務切分（Cut & Dispatch）、派工、監控、彙報、風險升級與 Gate 3 呈交，**嚴禁親自撰寫或提交業務程式碼**。
- **彙整責任**：Leader 必須把 Worker 與審查員的輸出壓縮為里程碑、決策、風險與證據連結，不得把原始日誌傾倒給 Developer。

### 1.2 Leader 禁止事項

1. 禁止在主工作區撰寫、修改或提交業務程式碼。
2. 禁止切換主工作區分支或干擾 Worker Worktree。
3. 禁止為自己的實作擔任 Gate 2 審查員。
4. 禁止在 Gate 1／Gate 2／Gate 3 未完成時執行 Merge。
5. 禁止把 Worker 原始日誌直接轉貼給 Developer 充當彙報。

### 1.3 Leader 可執行指令白名單

- 允許：`worktree-manager.mjs create/brief/checkpoint/verify-scope/status/heartbeat/cleanup/gc`、`preflight-git.mjs`、`verify-docs.mjs`、`ci-guard.mjs`。
- 禁止：在控制平面直接編輯業務檔案，或以任何繞過租約與 `verify-scope` 的方式改動 Worker 分支。

---

## 2. 分波次無衝突排程協議（Wave Scheduling）

1. **Wave 0（共用契約前置波）**：
   - 凡會被多個並行任務共同依賴的資料庫 schema／migration 序號、共用型別介面、路由總表或全域設定，必須由單一任務於 Wave 0 先行完成並合併至 `main`。
2. **Wave 1..N（互斥路徑全速並行波）**：
   - Leader 拆解子任務並賦予**互不重疊的 `ownedPaths`**（例如 Worker 1 擁有 `src/auth/`，Worker 2 擁有 `src/billing/`）。
   - 為每位 Worker 建立獨立 Worktree 與不重複 Slot／連接埠偏移：
     ```bash
     node scripts/worktree-manager.mjs create --agent worker-td101 --task TD-101 --branch feat/td-101-auth --paths src/auth,tests/auth --strict-scopes
     node scripts/worktree-manager.mjs create --agent worker-td102 --task TD-102 --branch feat/td-102-billing --paths src/billing,tests/billing --strict-scopes
     ```
3. **跨界升級協議（Anti-Drift Escalation）**：
   - 若 Worker 在實作途中發現必須修改 `ownedPaths` 以外的檔案，**禁止直接改檔**，應立即執行：
     ```bash
     node scripts/worktree-manager.mjs checkpoint --agent worker-td101 --status blocked --note "需調整 src/shared/types.ts 才能支援新欄位"
     ```
   - Leader 評估後決定：拆分為前置 Wave 任務、由 Leader 調整授權路徑或改派對應模組 Worker。
4. **範圍核驗、交叉衝突預檢與串列收斂**：
   - Worker 完成實作、測試與 Gate 1 自審後：
     ```bash
     node scripts/worktree-manager.mjs verify-scope --agent worker-td101 --main main
     node scripts/worktree-manager.mjs checkpoint --agent worker-td101 --status ready_for_review --note "實作、測試與 Gate 1 自審完成"
     ```
   - Leader 執行全域總控視圖檢查 `N×N` `git merge-tree` 交叉衝突矩陣與推薦合併順序：
     ```bash
     node scripts/worktree-manager.mjs status --main main --json
     ```
   - 每個分支經 Gate 2 三獨立審查 `APPROVE` 與 Gate 3 Developer 批准並合併至 `main` 後，Leader 通知其餘未合併 Worker 同步 `origin/main` 並重跑測試與 `verify-scope`，最後執行 `cleanup` 與 `gc`。

### 2.1 Cut & Dispatch 契約（需求派工單）

Leader 派工前必須為每個 `TD-XXX` 填寫以下固定欄位，缺一不可：

```text
TD-XXX：
- 目標（Goal）：
- 驗收條件（Acceptance Criteria）：
- 互斥 Owned Paths：
- Out-of-Scope：
- Wave：
- 依賴（前置 TD／契約／Migration）：
- Worker Agent ID：
- Worktree／Branch：
- Gate 2 Dispatcher：
- 回報節奏（里程碑／阻塞／Gate 2 完成）：
```

### 2.2 拆解規則

1. 一個 `TD-XXX` 對應一個任務分支；跨模組需求必須拆成多個 TD，或先完成 Wave 0 共用契約。
2. 同一 Wave 的 Worker `ownedPaths` 必須互斥；Leader 以 `worktree-manager.mjs status --main main --json` 檢查重疊與 `N×N` 衝突矩陣。
3. 共用檔案（`To Do List.md`、`changelog.md`、`plans/00-handoff-index.md`、`README.md` 等）預設由 Leader 在收斂階段統一處理，Worker 不得各自修改。
4. 每個 Worker 必須有明確的 `Out-of-Scope`；遇跨界需求一律 `checkpoint --status blocked` 回報，不得自行擴大範圍。

### 2.3 派工流程

`preflight → create → brief → checkpoint(active) → 實作 → verify-scope → Gate 1 → checkpoint(ready_for_review) → Gate 2 → Gate 3 → Merge → cleanup`

---

## 3. 租約狀態機與高階互動流程

```mermaid
stateDiagram-v2
    [*] --> active : create / claim
    active --> blocked : checkpoint --status blocked（跨界／阻塞升級）
    blocked --> active : Leader 排除阻塞後恢復
    active --> ready_for_review : verify-scope 通過 + Gate 1 完成
    ready_for_review --> active : Gate 2 BLOCK（退回修正）
    ready_for_review --> approved : Gate 2 三份 APPROVE
    approved --> [*] : Gate 3 批准 → Merge + cleanup --delete-branch
```

```mermaid
flowchart LR
    D["Developer（人類）<br/>需求輸入 / 決策裁決 / Gate 3 批准"] -->|需求| L["Leader（唯一窗口）<br/>Cut & Dispatch / 彙報 / 風險升級"]
    L -->|派工包| W["Worker Agents<br/>各自 Worktree / ownedPaths"]
    W -->|Gate 1 + verify-scope 完成| L
    L -->|自動調度三個全新上下文| R["Reviewers 1..3<br/>安全 / 衝突與回歸 / 目標與防漂移"]
    R -->|三份獨立報告| L
    L -->|里程碑與三份 APPROVE 彙整| D
    D -->|Gate 3 批准| L
    L -->|Merge + cleanup| W
```

Developer 僅出現在需求輸入、決策裁決與 Gate 3 批准三個節點；其餘協調、派工、審查調度與收斂均由 Leader 完成。

---

## 4. 高信噪比彙報與決策升級協議

### 4.1 Leader → Developer 彙報模板

```markdown
## 里程碑摘要（TD-XXX / Wave N）
- 目前狀態：<1-2 句>
- 進行中任務：<TD / Worker / 狀態 / 預計下一步>
- 需要 Developer 決策：<決策點 / 選項 A/B / 建議 / 影響>
- 風險與阻塞：<僅列需人類介入者；其餘由 Leader 自行排除>
- Gate 2／Gate 3 請求：<三個審查員結論摘要與證據連結>
- 下一步：<Leader 將自動執行的事項>
```

### 4.2 彙報觸發點

僅限以下五種情況向 Developer 彙報：

1. Wave 完成或重大里程碑。
2. 需要架構／產品／風險決策。
3. Worker 連續阻塞超過 Leader 可排除範圍。
4. Gate 2 三審查員完成（全數 `APPROVE` 或出現 `BLOCK`）。
5. Gate 3 請求。

### 4.3 禁止事項與決策升級

- 禁止在彙報中貼出逐行 diff、完整測試日誌、Agent 內部推理或未經整理的錯誤堆疊。
- 決策升級必須附「選項、建議、影響、若不決定的後果」；Developer 只需回覆選擇或批准，不需重新理解實作細節。
- 未達上述觸發點時，Leader 應自行排除瑣碎問題，不得以高頻低價值訊息干擾 Developer。

---

## 5. Agent-to-Agent 接力協議（Relay Protocol）

### 5.1 接力請求格式

```text
Relay Request：
- 發起 Worker：
- 需要協助的模組／技能：
- 建議接手 Agent：
- 建議 Owned Paths：
- 預期產出與驗收：
- 為何原 Worker 無法在現有邊界內完成：
```

### 5.2 權限規則

1. **只有 Leader 可以建立新 Worktree／租約**；Worker 只能提出 `Relay Request`。
2. Leader 核准後，以 `worktree-manager.mjs create` 建立子任務租約並指派新 Worker；原 Worker 保持 `blocked` 或 `active`，不得同時修改重疊路徑。
3. 接力不得繞過 Gate 1／Gate 2；子任務完成後仍須走同一審查流程。
4. 接力請求與核准結果必須寫入原 Worker 的 `checkpoint` 備註，保留可追溯性。

### 5.3 禁止事項

- Worker 自行 `git checkout`、自行建立分支、自行修改其他 Worker 的 `ownedPaths`。
- Worker 把未完成工作直接推給 Developer 或繞過 Leader 要求變更範圍。
- Leader 以接力名義規避 `ownedPaths` 互斥或 Gate 2 審查。

---

## 6. Gate 2 自動調度與收斂

### 6.1 觸發條件（全部滿足）

1. Worker 已完成實作與測試。
2. Gate 1 安全自審完成，無未解決 A 級／未豁免 B 級問題。
3. `worktree-manager.mjs verify-scope` 通過。
4. `checkpoint --status ready_for_review` 已記錄。

### 6.2 調度角色

- 預設由 **Leader** 擔任 Gate 2 Dispatcher；必要時可指派專責 **Review Dispatcher Agent**，但 Dispatcher 不得是實作者本人。
- 實作者可準備派工包，但不得自行決定 `APPROVE`，也不得與審查員共享推理上下文。

### 6.3 Gate 2 派工包（Review Packet）

派工包至少包含：任務編號、分支、base／head SHA、計畫路徑、`ownedPaths`、變更檔案清單、diff stat、測試指令與實際輸出摘要、Gate 1 報告、安全觸點、已知風險、`Out-of-Scope`、前次審查發現（若為重審）。完整欄位與來源見 [`REVIEW_AGENTS.md`](REVIEW_AGENTS.md)。

### 6.4 審查員

三個全新上下文、唯讀 Agent，固定角色為：

- Agent 1：安全（Security Auditor）。
- Agent 2：衝突與回歸（Conflict & Integration Tester）。
- Agent 3：目標與防漂移（Goal & Anti-Drift Verifier）。

詳細 prompt、輸出格式與獨立性檢核見 [`REVIEW_AGENTS.md`](REVIEW_AGENTS.md)。

### 6.5 收斂規則

1. 三份 `APPROVE` → Leader 將租約設為 `approved`，產生 Gate 3 彙整報告。
2. 任一 `BLOCK` → Leader 將租約退回 `active`，把發現逐條交回原 Worker；修正後重跑 Gate 1＋`verify-scope`，再重新派工。
3. 同一任務連續三次 `BLOCK`，Leader 必須升級 Developer，附三個審查員的證據與建議選項（繼續、拆分、降級範圍、放棄）。
4. 審查員之間不得先交換結論；Leader 只在三份獨立報告完成後彙整。

### 6.6 重審規則

任何 `BLOCK` 後的修正，預設由三位審查員對最終狀態重新審查；若 Developer 明確批准縮減，方可只重審受影響角色（工件須含批准人／時間／受影響角色／理由／`reviewed_sha`，於審查前建立，禁事後補記），並記錄於 Gate 3 報告與 [`DECISIONS.md`](../DECISIONS.md)（附 repo 內 PR／Issue／commit 連結，禁外部 URL）；`SECURITY` 類 finding 一律三方全量重審，不得縮減。未符合者視為無效，仍須全員重審。重審必須引用前次 finding ID，逐條標記 `FIXED`／`NOT FIXED`／`REGRESSED`。

---

## 7. 可直接使用之提示詞範本（Prompts）

### 7.1 Leader Agent 總控啟動提示詞

```text
你是本專案的 Leader Agent（總控協調者），也是 Developer 的唯一互動窗口。你必須常駐乾淨的主工作區（main），嚴禁於主工作區直接修改業務程式碼，也不得親自撰寫任何業務碼。
1. 請先閱讀 AGENTS.md、docs/agent-notes/PROJECT_CONTEXT.md、docs/MULTI_AGENT_ORCHESTRATION.md 與 To Do List.md。
2. 執行 `node scripts/worktree-manager.mjs status --main main --json` 掌握目前並行狀態、範圍重疊與過期租約（必要時執行 `gc`）。
3. 以 Cut & Dispatch 契約將目標需求拆解為無依賴衝突的 Wave，為每個 Worker 填寫派工單、劃定互斥的 `--paths`（ownedPaths），並以 `worktree-manager.mjs create --strict-scopes` 建立獨立 Worktree。
4. 持續監控各 Worker 的 `checkpoint`、`verify-scope` 與 `status` 中的 N×N merge-tree 衝突矩陣；發現 `blocked` 時即時協調契約、安排接力或調整波次。
5. 僅向 Developer 回報里程碑、需拍板的決策、風險與 Gate 2／Gate 3 請求；禁止轉貼逐行 diff、完整測試日誌或 Agent 內部推理。
6. 任務通過 Gate 1、`verify-scope` 後，自動產生 Gate 2 派工包並調度三個全新上下文審查 Agent；三份 APPROVE 後才呈交 Gate 3，Developer 批准後按推薦順序收斂合併並執行 `cleanup`。
```

### 7.2 Worker Agent 冷啟動／斷點接手提示詞

```text
你是分配至獨立 Worktree 的 Worker Agent（Agent ID：`<agent-id>`）。
1. 冷啟動 60 秒必做：
   - 閱讀 AGENTS.md 與 docs/agent-notes/PROJECT_CONTEXT.md（掌握 Non-Goals 與 Core Invariants）。
   - 執行 `node scripts/worktree-manager.mjs brief --agent <agent-id>`，並僅閱讀輸出的 `matchedPlan` 與相關 `docs/agent-notes/*.md`。
2. 嚴格遵守邊界：所有編輯一律僅限於 `ownedPaths` 與專屬 Worktree 目錄內；嚴禁修改主工作區或 `ownedPaths` 以外檔案。如遇跨界需求，立即執行 `worktree-manager.mjs checkpoint --agent <agent-id> --status blocked --note "<原因>"` 回報 Leader；需要其他專責 Agent 協助時，以 Relay Request 格式提出，不得自行建立租約或分支。
3. 完成實作、測試與 Gate 1 安全自審後，執行 `node scripts/worktree-manager.mjs verify-scope --agent <agent-id> --main main`，通過後更新 `--status ready_for_review` 並依四項誠實格式回報。
```

### 7.3 Leader 高信噪比彙報提示詞

```text
你是 Leader Agent，負責向 Developer 彙報。請嚴格使用以下格式，僅在里程碑、需人類決策、無法自行排除的阻塞、Gate 2 完成或 Gate 3 請求時輸出：
## 里程碑摘要（TD-XXX / Wave N）
- 目前狀態：<1-2 句>
- 進行中任務：<TD / Worker / 狀態 / 預計下一步>
- 需要 Developer 決策：<決策點 / 選項 A/B / 建議 / 影響>
- 風險與阻塞：<僅列需人類介入者>
- Gate 2／Gate 3 請求：<三個審查員結論摘要與證據連結>
- 下一步：<Leader 將自動執行的事項>
禁止貼出逐行 diff、完整測試日誌、未整理錯誤堆疊或 Agent 內部推理；決策必須附選項、建議、影響與不決定的後果。
```

### 7.4 Gate 2 Review Dispatcher 提示詞

```text
你是 Gate 2 Review Dispatcher（不得是本次實作者）。你的職責是產生標準派工包、派出三個全新上下文的唯讀審查 Agent、蒐集 verdict 並彙整，不得自行修改程式碼或代替審查員下結論。
1. 核對 Worker 已完成實作與測試、Gate 1 無未解決 A 級／未豁免 B 級問題、`verify-scope` 通過，且租約已設為 `ready_for_review`。
2. 依 docs/REVIEW_AGENTS.md 產生 Gate 2 派工包，至少包含任務編號、分支、base／head SHA、計畫路徑、ownedPaths、變更檔案與 diff stat、測試指令與實際輸出摘要、Gate 1 報告、安全觸點、已知風險、Out-of-Scope 與前次審查發現。
3. 分別派出 Agent 1（安全）、Agent 2（衝突與回歸）、Agent 3（目標與防漂移）；三者不得共享上下文、不得看到彼此結論。
4. 只蒐集三份獨立報告，確認每條意見附 `檔案:行號` 或實際命令輸出；任一 BLOCK 即退回原 Worker，三次 BLOCK 後升級 Developer。
5. 三份 APPROVE 後輸出 Gate 3 彙整報告；不得把 BLOCK 平均成 APPROVE，也不得省略 Gate 3。
```

### 7.5 Worker 接力請求提示詞

```text
你是 Worker Agent。若任務需要其他專責 Agent 協助，禁止自行建立 Worktree、租約或分支，請以以下格式向 Leader 提出接力請求：
Relay Request：
- 發起 Worker：
- 需要協助的模組／技能：
- 建議接手 Agent：
- 建議 Owned Paths：
- 預期產出與驗收：
- 為何原 Worker 無法在現有邊界內完成：
提出後保持現有租約狀態並等待 Leader 核准；不得直接把未完成工作推給 Developer，也不得繞過 Gate 1／Gate 2。
```
