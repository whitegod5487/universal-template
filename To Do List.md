# To Do List（開發者待辦清單 — `universal-template`）

> 本清單採用**獨立且永不重複的編號（`TD-001`、`TD-002`…）**，編號與優先級完全脫鉤（項目改級、完成或取消均不改號、不重用）。
> 「待辦項目」先按輕重緩急分級（**A → B → C → D → E**）排列，同一級別內再按重要／關鍵程度由高至低排列（**不按 `TD-XXX` 編號大小排序**）。
> 每完成一項並寫入 [`changelog.md`](changelog.md) 及通過四方 Merge Gate 後，**不可刪除**，改為移至本檔下方「已完成項目」最前並註明完成日期與版本號。
>
> **下一個可用編號**：`TD-007`

### 輕重緩急分級說明（A → B → C → D → E）

> 同級別內按重要、關鍵程度由高至低排列，不按 `TD-XXX` 編號大小排序。

| 級別 | 代表意義 | 例子 |
| :--- | :--- | :--- |
| **A** | **關鍵性、牽涉到安全或資料完整的機能** | 權限越權／IDOR 修補、密鑰洩漏防護、注入漏洞修正、認證／Session 安全加固、防資料損毀交易鎖 |
| **B** | **極為關鍵的核心功能與測試覆蓋** | 核心業務流程修復、關鍵端對端回歸測試、重要整合契約與故障恢復 |
| **C** | **一般功能與日常操作優化** | 報表匯出增強、輔助設定介面、工作流便利性優化 |
| **D** | **細微功能與視覺體驗微調** | 介面文案微調、排版／對齊細節、匯出檔名格式優化 |
| **E** | **代碼層面細微整理** | 移除未用 import／死碼、註解與型別標註整潔（不影響外部行為） |

---

## 待辦項目（按優先次序排列）

### [D] TD-004 — `preflight-git.mjs` 補齊 `main`／`branch` 參數白名單驗證（`SEC-2`）
- **原因**：Gate 2 Agent 1 安全審查建議（`scripts/preflight-git.mjs:273-287, 423-455`）：`inspectPreflight` 之 `options.main` 及 `claimLease` 之 `branch` 尚未比照 `worktree-manager.mjs` 實施 `SAFE_REF_RE` 及禁前導 `-` 檢查。
- **擬做方向**：對齊 `validateGitRef` 白名單檢核並對傳入 ref 的 Git 子指令加上參數安全邊界。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

---

## 已完成項目

> 已完成項目由上方「待辦項目」移至此區（最新完成排最前，保留原編號與優先級，並補註完成日期與版本號，不刪除亦不重用編號）。

### [B] TD-006 — Leader Agent 作為 Developer 統一互動介面（純編排不寫碼、多工拆解派工與 Agent 自主協作／調度 Gate 2）
- **完成**：2026-12-13（v0.3.0，待 Gate 2／Gate 3 批准）
- **原因**：讓 Developer 只需與單一 Leader 互動即可同時推進多項任務，降低人工追蹤多個並發 Agent 的認知負擔，並確保實作與獨立審查能自動銜接。
- **實際內容**：
  1. 於 [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md) 建立 Leader 單一互動介面與純協調鐵律、Cut & Dispatch 契約、高信噪比彙報、Relay Request 接力協議與 Gate 2 自動調度流程。
  2. 於 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) 新增 Gate 2 派工包規格、審查員獨立性檢核、統一回報 schema、`BLOCK` 重審／三次升級與反提示注入證據衛生。
  3. 同步更新 [`AGENTS.md`](AGENTS.md)、[`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)、[`plans/_template-plan.md`](plans/_template-plan.md)、[`DECISIONS.md`](DECISIONS.md)（`ADR-005` 與 D1–D8）、[`README.md`](README.md) 與 [`plans/00-handoff-index.md`](plans/00-handoff-index.md)。
- **Plan**：[`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)

### [D] TD-003 — `worktree-manager.mjs` 清理主工作區防護路徑大小寫正規化（`SEC-1`）
- **完成**：2026-12-14（v0.2.2）
- **原因**：Gate 2 Agent 1 安全審查建議（`scripts/worktree-manager.mjs:500`）：`cleanupManagedWorktree` 比對 `targetWt === primaryRoot` 尚未套用 `pathKey()` 大小寫正規化，Windows 上若磁碟機代號或路徑大小寫不同可能略過早期防護。
- **實際內容**：
  1. 於 [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs) 匯出 `pathKey(p, platform)` 並於 `cleanupManagedWorktree` 改以 `pathKey(targetWt) === pathKey(primaryRoot)` 與 `pathKey(w.path) === pathKey(targetWt)` 統一比對主工作區與納管 Worktree。
  2. 於 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs) 新增跨平台大小寫正規化與主工作區防護單元／整合測試。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [C] TD-005 — Pull Request 標題強制以 `TD-XXX` 命名規範與 CI 自動檢核
- **完成**：2026-12-13（v0.2.1）
- **原因**：將 Pull Request 名稱與待辦編號（`TD-XXX`）建立一致的強關聯，便於追蹤歷史變更、稽核與自動化檢索。
- **實際內容**：
  1. 升級 [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 新增 `PR_TITLE_RE`、`checkPrTitle`、`--pr-title` 與 `--pr-title-env` 檢查，並於 [`.github/workflows/ci.yml`](.github/workflows/ci.yml) 加入 `pull_request.types`（含 `edited`）及透過 `env: PR_TITLE` 強制驗證 PR 標題。
  2. 同步更新 [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`.github/pull_request_template.md`](.github/pull_request_template.md) 與 [`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)。
  3. 於 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs) 補齊正反面規則與 `--pr-title-env` CLI 整合測試。
- **Plan**：[`plans/03-td-005-pr-title-convention-plan.md`](plans/03-td-005-pr-title-convention-plan.md)

### [B] TD-002 — 升級六大 Harness 治理機制（多 Worktree 並行、Leader 多 Agent 編排、AGENTS.md 漸進式披露、防漂移專案記憶、CI 流程、文檔防腐化）與標準書面繁體中文統一
- **完成**：2026-12-13（v0.2.0）
- **原因**：建立完整多 Worktree 並行協調、Leader-Worker 主從編排控制、三層漸進式披露、60 秒冷啟動與防功能漂移專案記憶、最小權限 CI 守衛與自動化文檔防腐檢查。
- **實際內容**：
  1. 升級 [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs) 並新增 [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs)（`create`/`brief`/`checkpoint`/`verify-scope`/`status`/`heartbeat`/`cleanup`/`gc`、Slot/Port 隔離與 `N×N` `git merge-tree` 衝突矩陣）及 [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)。
  2. 將 [`AGENTS.md`](AGENTS.md) 重構為 `<= 120` 行 Tier 0 路由憲章，單一真相化各階段手冊並同步更新 [`README.md`](README.md)、[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)、[`plans/_template-plan.md`](plans/_template-plan.md) 與 [`DECISIONS.md`](DECISIONS.md)。
  3. 建立 [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)（`<= 100` 行 Non-Goals 與 Core Invariants）、[`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md) 與實務筆記 [`docs/agent-notes/worktree-and-platform.md`](docs/agent-notes/worktree-and-platform.md)。
  4. 新增 [`.github/workflows/ci.yml`](.github/workflows/ci.yml)、[`scripts/ci-guard.mjs`](scripts/ci-guard.mjs)、[`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)、[`docs/DOC_GOVERNANCE.md`](docs/DOC_GOVERNANCE.md)，升級 [`scripts/verify-docs.mjs`](scripts/verify-docs.mjs) 並新增 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)。
- **Plan**：[`plans/02-td-002-harness-governance-v2-plan.md`](plans/02-td-002-harness-governance-v2-plan.md)

### [A] TD-001 — 專案初始化、佔位符落地、GitHub Branch Protection 指南與安全測試基線設定
- **完成**：2026-12-13（v0.1.1）
- **原因**：建立 `universal-template` 的實際開發治理、GitHub Branch 保護指南、紅線檔案防護（`.gitignore`）、零依賴基線測試與 Gate 1／Gate 2 安全審查基準。
- **實際內容**：
  1. 新增 [`.gitignore`](.gitignore) 並更新 [`.gitignore.template`](.gitignore.template)，納入 `.agent-locks/` 與 `.worktree-env.json` 等全部紅線檔案。
  2. 實體化全庫專案設定佔位符（`universal-template`、`main`、`node --check`／`node --test`／`preflight-git` 指令），於 [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md) 補齊 `gh` CLI 遠端建倉與 Branch Protection 設定指令，並統一全庫為標準書面繁體中文。
  3. 新增零依賴自動化基線測試 [`tests/baseline.test.mjs`](tests/baseline.test.mjs) 並同步更新 [`DECISIONS.md`](DECISIONS.md) 與 [`plans/01-td-001-project-init-plan.md`](plans/01-td-001-project-init-plan.md)。
- **Plan**：[`plans/01-td-001-project-init-plan.md`](plans/01-td-001-project-init-plan.md)

<!-- 範例格式：
### [B] TD-000 — 範例已完成項目標題
- **完成**：YYYY-MM-DD（v0.1.0）
- **原因**：原需求或問題背景。
- **實際內容**：實際落地之檔案改動、測試與驗證摘要。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)
-->
