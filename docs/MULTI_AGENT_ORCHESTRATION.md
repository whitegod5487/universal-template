# MULTI_AGENT_ORCHESTRATION.md —— Leader-Worker 多 Agent 並行編排手冊

> 本手冊定義 `universal-template` 的**多 Agent 分波次編排、主從平面分離、範圍守衛（`ownedPaths`）與無衝突收斂協議**。

---

## 1. 主從平面分離原則（Control Plane vs Execution Plane）

| 角色 | 駐留位置 | 權限與職責邊界 |
| :--- | :--- | :--- |
| **Leader Agent（總控編排者）** | 主工作區（固定停留於乾淨 `main`） | **唯讀／控制平面**：拆解任務 DAG、劃定互斥 `ownedPaths`、呼叫 `scripts/worktree-manager.mjs` 派發與監控 Worktree、核驗 `verify-scope`、調度 Gate 2 三獨立審查、呈交 Gate 3 並按序收斂合併。**嚴禁在主工作區直接修改業務程式碼或切換任務分支。** |
| **Worker Agents 1..N（並行執行者）** | 各自獨立 Git Worktree（`../universal-template-wt-<slug>`） | **執行平面**：冷啟動讀取 `brief` 與 `PROJECT_CONTEXT.md`；僅在核准的 `ownedPaths` 內實作與測試；定期執行 `checkpoint`；遇跨界需求必須設為 `blocked` 回報 Leader，嚴禁擅自越界修改。 |
| **Independent Agents 1..3（獨立審查者）** | 全新隔離上下文（唯讀查驗目標分支） | 依 [`REVIEW_AGENTS.md`](REVIEW_AGENTS.md) 獨立驗證安全、衝突與回歸測試、目標達成度與防漂移合規性。 |
| **Developer（人類開發者）** | Gate 決策端 | 核定跨波次規劃與執行 **Gate 3 最終 Merge 批准**。 |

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

---

## 3. 租約狀態機（Lease State Machine）

```mermaid
stateDiagram-v2
    [*] --> active : create / claim
    active --> blocked : checkpoint --status blocked（跨界／阻塞升級）
    blocked --> active : Leader 排除阻塞後恢復
    active --> ready_for_review : verify-scope 通過 + Gate 1 完成
    ready_for_review --> active : Gate 2 審查退回修正
    ready_for_review --> approved : Gate 2 全數 APPROVE + Gate 3 批准
    approved --> [*] : Merge + cleanup --delete-branch
```

---

## 4. 可直接使用之提示詞範本（Prompts）

### 4.1 Leader Agent 總控啟動提示詞

```text
你是本專案的 Leader Agent（總控協調者）。你必須常駐乾淨的主工作區（main），嚴禁於主工作區直接修改業務程式碼。
1. 請先閱讀 AGENTS.md、docs/agent-notes/PROJECT_CONTEXT.md 與 To Do List.md。
2. 執行 `node scripts/worktree-manager.mjs status --main main` 掌握目前並行狀態與過期租約（必要時執行 `gc`）。
3. 將目標需求拆解為無依賴衝突的 Wave，為每個 Worker 劃定互斥的 `--paths`（ownedPaths），並以 `worktree-manager.mjs create --strict-scopes` 建立獨立 Worktree。
4. 持續監控各 Worker 的 `checkpoint`、`verify-scope` 與 `status` 中的 N×N merge-tree 衝突矩陣；發現 `blocked` 時即時協調契約或調整波次。
5. 僅在每個任務通過 Gate 1、`verify-scope`、Gate 2 三獨立審查 `APPROVE` 及 Developer Gate 3 批准後，按推薦順序收斂合併並執行 `cleanup`。
```

### 4.2 Worker Agent 冷啟動／斷點接手提示詞

```text
你是分配至獨立 Worktree 的 Worker Agent（Agent ID：`<agent-id>`）。
1. 冷啟動 60 秒必做：
   - 閱讀 AGENTS.md 與 docs/agent-notes/PROJECT_CONTEXT.md（掌握 Non-Goals 與 Core Invariants）。
   - 執行 `node scripts/worktree-manager.mjs brief --agent <agent-id>`，並僅閱讀輸出的 `matchedPlan` 與相關 `docs/agent-notes/*.md`。
2. 嚴格遵守邊界：所有編輯一律僅限於 `ownedPaths` 與專屬 Worktree 目錄內；嚴禁修改主工作區或 `ownedPaths` 以外檔案。如遇跨界需求，立即執行 `worktree-manager.mjs checkpoint --agent <agent-id> --status blocked --note "<原因>"` 回報 Leader。
3. 完成實作、測試與 Gate 1 安全自審後，執行 `node scripts/worktree-manager.mjs verify-scope --agent <agent-id> --main main`，通過後更新 `--status ready_for_review` 並依四項誠實格式回報。
```
