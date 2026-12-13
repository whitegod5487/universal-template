# To Do List（開發者待辦清單 — `universal-template`）

> 本清單採用**獨立且永不重複的編號（`TD-001`、`TD-002`…）**，編號與優先級完全脫鉤（項目改級、完成或取消均不改號、不重用）。
> 「待辦項目」先按輕重緩急分級（**A → B → C → D → E**）排列，同一級別內再按重要／關鍵程度由高至低排列（**不按 `TD-XXX` 編號大小排序**）。
> 每完成一項並寫入 [`changelog.md`](changelog.md) 及通過四方 Merge Gate 後，**不可刪除**，改為移至本檔下方「已完成項目」最前並註明完成日期與版本號。
>
> **下一個可用編號**：`TD-014`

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

### [B] TD-007 — Gate 2 派工包 CLI 與測試
- **原因**：TD-006 D2 明定本次為 docs-only；Gate 2 A／B 審查均指出 Gate 2 Review Packet 目前僅有文件層規範，尚無機器強制檢核。
- **擬做方向**：將 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) 之 Gate 2 Review Packet 從文件規範升級為可機器檢核的 CLI（例如 `gate2-packet`），並於 `tests/` 補齊對應覆蓋。
- **風險註記**：與 TD-005 已合併的 [`.github/workflows/ci.yml`](.github/workflows/ci.yml)、[`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 路徑重疊，需重新劃定 Owned Paths。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [B] TD-008 — 審查協議條文加固（R-01～R-04）
- **原因**：Gate 2 A 審查終態判定要求加固審查協議（註記升級理由：「R-03 原為 C 級，因涉及 Tier 0 紅線表述衝突與安全類 finding 例外，Leader 提升為 `[B]` 追蹤。」）：
  1. `R-01`（A 二輪）：縮減重審工件格式、核驗人、**禁止事後補記**明文。
  2. `R-02`：計畫書 D5 摘要（`plan:206`／`:460`）與 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) §5／[`DECISIONS.md`](DECISIONS.md) D5 對齊，避免援引較寬鬆版本。
  3. `R-03`：[`AGENTS.md`](AGENTS.md) 紅線 5 與 D5 縮減重審例外表述對齊（維持 ≤120 行）；並明訂「**SECURITY 類 finding 一律三方全量重審**」。
  4. `R-04`：批准連結限定 repo 內 PR／Issue／`DECISIONS.md` commit，禁外部 URL。
- **擬做方向**：同步修訂 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)、[`DECISIONS.md`](DECISIONS.md)、[`AGENTS.md`](AGENTS.md) 與計畫書 D5 條文，並補相應機器檢核或測試。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [B] TD-011 — TD-006 Gate 3 與合併前置
- **原因**：TD-006 尚待 Developer 明確批准 Gate 3，且合併與 rebase 順序、五項驗證重跑及 merge 後 worktree cleanup 尚須依序執行。
- **擬做方向**：
  - **先處置在飛分支**：`docs/td-007-add-post-gate3-check-todo`（租約 `worker-td007-todo`）目前也佔用 `TD-007`（Post-Gate-3 Pre-Merge Guard），與本清單衝突；Leader 裁決本清單 TD-007 歸 gate2-packet CLI，該分支須改號（使用其時點之下一可用編號）或關閉後，TD-006 方可 rebase／合併。
  - **臨時歸檔回退**：Gate 3 批准與合併完成前，TD-006 屬**臨時歸檔**；若條目最終未合併，須回退至待辦區並更新 `changelog` 註記；或於檔頭第 5 行新增『經 Developer 明示可臨時歸檔』例外並留存批准連結。
  1. Developer 明確批准 Gate 3。
  2. 合併順序：先合併 TD-003（`worker-td003`），TD-006 再 rebase 至新 `origin/main`；預期衝突僅 `To Do List.md` 與 [`changelog.md`](changelog.md)（頂部條目），[`changelog.md`](changelog.md) 只可新增、歷史 byte 級凍結。
  3. rebase 後重跑五項：`verify-docs --max-stale-days 90 --strict`、`ci-guard --base origin/main`、`node --test`、`verify-scope`、`merge-tree`，並補 `node --check`×6 與 `git diff --check`。
  4. merge 後執行 worktree cleanup，清除 `.worktree-env.json` 舊租約殘留（狀態：待 Developer 批准／未開始）。
- **Plan**：[`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)
- **加註**：（對映 O-03：Gate 3 報告須附前輪 A／B／C 報告）

### [B] TD-012 — Gate 3 核准後合併前防漂移與衝突複檢機制（Post-Gate-3 Pre-Merge Conflict Guard）
- **原因**：在 Gate 2 審查通過後至 Gate 3 實際執行 Merge 之間，若有其他並發 PR 先行合併至 `main`，直接合併可能導致文字衝突、編號重複或未經重測的語意回歸。
- **擬做方向**：
  1. 於 Gate 3 取得 Developer 明確批准後、實際執行 `gh pr merge`／`git merge` 之前，強制執行 `git fetch origin --prune` 並比對當前 `origin/main` SHA 與 Gate 2 審查時鎖定之 `baseSha`。
  2. 若 `origin/main` 已推進，立即暫停合併並自動執行非破壞性 `git merge-tree --write-tree origin/main origin/<branch>` 及共享檔案語意重疊檢查（`To Do List.md`、`changelog.md`、`TD-XXX` 編號與資料庫 migration）；同步／rebase 最新 `origin/main`、重跑全套驗證（`verify-docs`、`ci-guard`、`verify-scope`、`node --test`）並重驗 Gate 2（至少 Agent 2；若解衝突涉及安全敏感檔須同步重驗 Agent 1）後方可合併。
  3. 於 [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs) 新增零依賴 `pre-merge-check` 子指令（支援 `--agent <id> --expected-base <sha>`），並同步更新 [`AGENTS.md`](AGENTS.md)、[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) 與 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [C] TD-010 — Worktree／租約生命週期修正
- **原因**：Worktree 內 `.worktree-env.json` 仍記舊租約 `architect-td006`（單一路徑），與 `.agent-locks/worker-td006.json`（11 路徑）不同步，`brief` 可能顯示過期 slot／scope；且 `--release`（[`scripts/preflight-git.mjs`](scripts/preflight-git.mjs)）與 `worktree-manager cleanup` 共用之 `releaseLease` 均未保留租約歷史（TD-006 過程曾釋放 `architect-td006`）。
- **擬做方向**：租約 re-lease 時同步 `.worktree-env.json`；補 release 審計軌跡；cleanup 流程文件化。上述檔案仍屬 gitignore 紅線，禁止提交。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)
- **加註**：（對映 O-01）

### [C] TD-009 — TD-006 文件清整（C 級殘項）
- **原因**：Gate 2 審查遺留之文件潤飾殘項：
  1. [`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)：第 461 行 D6 死條件句（改「已落實」語氣）、死條件句群（約 :368／:424／:445／:470）、2.1.G 節「4.3–4.5」與 2.5 節「新增第 8 節」之章節編號不一致。
  2. [`changelog.md`](changelog.md)：v0.3.0 證據列舉 4/4 錨點，未含 `ADR-005`（建議 5/5）。
  3. `plans/04...:456`：D1 替代欄 `—` 可改「無（03 已佔用）」以提升可讀性。
  4. 修正 [`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md) 第 95／327／442 行「下一編號維持 TD-007」之敘述（現已被 TD-007～TD-011 取代），改為 TD-012 或加註「Developer 另立 TD-007～TD-011」。
- **擬做方向**：僅文件潤飾，不改變任何決策語意；[`changelog.md`](changelog.md) 僅可新增、不得改寫歷史。
- **Plan**：[`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)
- **加註**：（對映 Gate 2-A O-02／O-04）

---

## 已完成項目

> 已完成項目由上方「待辦項目」移至此區（最新完成排最前，保留原編號與優先級，並補註完成日期與版本號，不刪除亦不重用編號）。

### [D] TD-004 — `preflight-git.mjs` 補齊 `main`／`branch` 參數白名單驗證（`SEC-2`）
- **完成**：2026-12-14（v0.3.2）
- **原因**：Gate 2 Agent 1 安全審查建議（`scripts/preflight-git.mjs:273-287, 423-455`）：`inspectPreflight` 之 `options.main` 及 `claimLease` 之 `branch` 尚未比照 `worktree-manager.mjs` 實施 `SAFE_REF_RE` 及禁前導 `-` 檢查。
- **實際內容**：
  1. 於 [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs) 新增 `validateGitRef()`，並於 `inspectPreflight()`／`claimLease()` 進入 Git 操作前 fail-closed 驗證 `main`／`branch`；所有 `rev-parse --verify` 加上 `--end-of-options`，Git 呼叫維持 `shell: false`。
  2. 於 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs) 補齊合法／非法 ref、選項與 shell 注入、換行／NUL、CLI exit code 與錯誤訊息脫敏測試（11/11 通過）。
- **Gate 2**：三份獨立 `APPROVE`（安全／衝突與回歸／目標與防漂移），`reviewed_sha = 09c5204`；0 個 A／B 級。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [C] TD-013 — GitHub 社群標準檔案齊備、MIT 授權、無障礙聲明與 Public 主幹保護
- **完成**：2026-12-14（v0.3.1）
- **原因**：專案改為 Public 公開倉庫後，補齊 GitHub Community Standards 檢查表全部缺失項目、無障礙聲明，並正式啟用 `main` Branch Protection。
- **實際內容**：
  1. 設定 GitHub Repository 簡介（Description），並透過 `gh api` 對 `main` 正式啟用 Branch Protection（要求兩項 GitHub Actions 檢查通過、強制 `strict`、禁止 force-push 與刪分支、`enforce_admins=true`、`required_conversation_resolution=true`）。
  2. 新增 [`LICENSE`](LICENSE)（MIT）、[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)（Contributor Covenant v2.1）、[`CONTRIBUTING.md`](CONTRIBUTING.md)、[`ACCESSIBILITY.md`](ACCESSIBILITY.md) 及 [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE/config.yml)（`bug_report.yml`、`feature_request.yml`、`config.yml`）。
  3. 同步更新 [`README.md`](README.md) 檔案導覽、[`docs/agent-notes/worktree-and-platform.md`](docs/agent-notes/worktree-and-platform.md)（`NOTE-003`）與 [`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md)。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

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
