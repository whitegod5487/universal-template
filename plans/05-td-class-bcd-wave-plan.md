# 實作計劃交接書：`TD` B／C／D 級全數待辦分波次多 Worktree 開發計劃（Wave 0 → Wave 3）

- **涵蓋待辦編號**：`TD-011`、`TD-009`、`TD-008`、`TD-004`、`TD-012`、`TD-007`、`TD-010`（共 B 級 4 項、C 級 2 項、D 級 1 項）
- **基線版本與環境**：`universal-template`（GitHub Public 倉庫、`main` 分支保護已啟用、`v0.3.1` @ `756d95f`、下一個可用編號 `TD-014`）
- **適用對象**：接手執行的 Leader Agent 與各 Wave Worker／Reviewer Agent
- **前置必讀（按需載入）**：[`AGENTS.md`](../AGENTS.md)、[`SECURITY.md`](../SECURITY.md)、[`docs/agent-notes/PROJECT_CONTEXT.md`](../docs/agent-notes/PROJECT_CONTEXT.md)、[`docs/MULTI_AGENT_ORCHESTRATION.md`](../docs/MULTI_AGENT_ORCHESTRATION.md)、[`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md)、[`docs/agent-notes/worktree-and-platform.md`](../docs/agent-notes/worktree-and-platform.md)

---

## 1. 全域硬性紅線與跨環境陷阱（開工前必讀）

1. **禁止直改 `main`**：Leader 固定駐留乾淨 `main` 僅做拆解、派工、監控與呈交 Gate 3；所有修改一律於獨立 Git Worktree 進行。
2. **零第三方依賴（Non-Goal）**：全專案僅使用 Node.js 24+ 內建模組，禁止建立 `package.json` 或安裝任何 npm 套件。
3. **嚴格維護 [`changelog.md`](../changelog.md) 歷史不可變性**：`v0.3.0` 與 `v0.3.1`（及更早版本）已合併上線並受 [`scripts/ci-guard.mjs`](../scripts/ci-guard.mjs) 歷史鎖定保護，**任何一個字元皆不可改寫**，僅可於最頂部新增版本條目（`v0.3.2` 起）。
4. **文檔預算上限**：[`AGENTS.md`](../AGENTS.md) 嚴格 `<= 120` 行（目前 55 行）、[`docs/agent-notes/PROJECT_CONTEXT.md`](../docs/agent-notes/PROJECT_CONTEXT.md) `<= 100` 行、[`docs/agent-notes/INDEX.md`](../docs/agent-notes/INDEX.md) `<= 80` 行、主題筆記 `<= 150` 行與 `<= 10` 條目；全部中文敘述統一使用標準書面繁體中文。
5. **Windows PowerShell 5.1 相容規範**：
   - 指令串接一律使用 `;`，禁止使用 `&&` 或 `||`；**僅於原生外部指令**（`git`、`node`、`gh`）之後檢查 `if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`，禁止於 `Set-Location` 等 cmdlet 後檢查。
   - 執行測試與檢查一律直接呼叫原生 `node`（`node --check`、`node --test`、`node scripts/...`），不可依賴被原則停用的 `npm.ps1`。
   - 透過 GitHub CLI 建立或編輯 PR 時，使用 `"C:\Program Files\GitHub CLI\gh.exe"`（或先確認 `gh` 路徑）並以 `--body-file -` 從標準輸入傳入多行內文。
6. **PR 標題與四方 Merge Gate**：所有 PR 標題必須以 `TD-XXX` 開頭，並依序通過 Gate 1 安全自審、Gate 2 三獨立唯讀審查員全數 `APPROVE`、Live GitHub Actions CI 雙檢查通過，以及 Developer Gate 3 明確授權後始可合併。

---

## 2. 現況盤點與關鍵陷阱

| 級別 | 編號 | 項目名稱 | 現況與重要設計提醒 |
| :---: | :--- | :--- | :--- |
| **[B]** | `TD-011` | TD-006 Gate 3 與合併前置 | **實務前置動作已完成**：PR #4 (`TD-003`)、PR #6 (`TD-006`)、PR #5 (`TD-012`) 皆已合併並清理所有 Worktree；僅剩將 [`To Do List.md`](../To%20Do%20List.md) 與 [`00-handoff-index.md`](00-handoff-index.md) 殘留之待審狀態歸檔結案。 |
| **[C]** | `TD-009` | TD-006 文件清整（C 級殘項） | 須修正 [`04-td-006-leader-single-interface-plan.md`](04-td-006-leader-single-interface-plan.md) 之死條件句與章節編號；原第 2 點要求 `changelog.md` 補記 `ADR-005` 錨點時，**嚴禁修改歷史 `v0.3.0`**，須改於頂部新版本 `v0.3.2` 補註追溯。 |
| **[B]** | `TD-008` | 審查協議條文加固（R-01～R-04） | 鎖定 [`AGENTS.md`](../AGENTS.md)、[`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md) 與 [`DECISIONS.md`](../DECISIONS.md) 之重審工件格式、安全類 finding 全量重審及 repo 內連結規則；應先於 `TD-007` 與 `TD-012` 落地，避免 CLI 實作依賴舊規格。 |
| **[D]** | `TD-004` | `preflight-git.mjs` 參數白名單驗證（`SEC-2`） | 獨立補強 [`scripts/preflight-git.mjs`](../scripts/preflight-git.mjs) 之 `validateGitRef` 與 `--` 參數邊界，與 `TD-008` 程式碼／測試完全互斥，可於 Wave 1 並行並為 `TD-012`／`TD-010` 奠基。 |
| **[B]** | `TD-012` | Gate 3 後合併前防漂移與衝突複檢 | 於 [`scripts/worktree-manager.mjs`](../scripts/worktree-manager.mjs) 新增零依賴 `pre-merge-check` 子指令並更新流程手冊，與 `TD-007` 採完全互斥檔案邊界並行開發。 |
| **[B]** | `TD-007` | Gate 2 派工包 CLI 與測試 | 新建零依賴 `scripts/gate2-packet.mjs` 與專屬測試 `tests/gate2-packet.test.mjs`，並接入 [`scripts/ci-guard.mjs`](../scripts/ci-guard.mjs) 與 [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)。 |
| **[C]** | `TD-010` | Worktree／租約生命週期修正 | 橫跨 [`scripts/preflight-git.mjs`](../scripts/preflight-git.mjs) 與 [`scripts/worktree-manager.mjs`](../scripts/worktree-manager.mjs)，排在 `TD-004` 與 `TD-012` 皆合併後零衝突收官。 |

---

## 3. 分波次依賴拓撲圖（Wave 0 → Wave 3）

```mermaid
flowchart LR
    W0["Wave 0: TD-011 + TD-009 (docs-only v0.3.2)"]
    W1A["Wave 1A: TD-008 (審查協議 R-01~R-04, v0.3.4)"]
    W1B["Wave 1B: TD-004 (SEC-2 參數白名單, v0.3.3)"]
    W2A["Wave 2A: TD-012 (pre-merge-check CLI, v0.4.0)"]
    W2B["Wave 2B: TD-007 (gate2-packet CLI + CI, v0.5.0)"]
    W3["Wave 3: TD-010 (Worktree 與租約生命週期, v0.5.1)"]

    W0 --> W1A
    W0 --> W1B
    W1A --> W2A
    W1A --> W2B
    W1B --> W3
    W2A --> W3
```

---

## 4. 各波次詳細執行規格（Cut & Dispatch Ready）

### Wave 0 — 既有交接清尾（單一 Worktree，docs-only → `v0.3.2`）

- **涵蓋項目**：`[B] TD-011` ＋ `[C] TD-009`
- **建立 Worktree 指令**：
  ```bash
  node scripts/worktree-manager.mjs create --agent worker-wave0 --task TD-011 --branch docs/td-009-td-011-closure-polish --main main --paths "plans/04-td-006-leader-single-interface-plan.md,plans/00-handoff-index.md,To Do List.md,changelog.md" --strict-scopes
  ```
- **PR 標題**：`TD-011 / TD-009: Close TD-006 merge prerequisites and polish TD-006 docs`
- **Out-of-Scope**：不修改任何 `scripts/`、`tests/`、`.github/` 或 `changelog.md` 歷史版本（`v0.3.1` 以下不可異動）。
- **實作清單**：
  1. 於 [`To Do List.md`](../To%20Do%20List.md) 將 `TD-011` 與 `TD-009` 移至「已完成項目」最頂部（註明完成版本 `v0.3.2`），同步清除 `TD-006` 已完成條目殘留之「待 Gate 2／Gate 3 批准」過時標記與 [`00-handoff-index.md`](00-handoff-index.md) 第 15 列過時狀態。
  2. 依 `TD-009` 條目修正 [`04-td-006-leader-single-interface-plan.md`](04-td-006-leader-single-interface-plan.md) 之死條件句（約 `:368`／`:424`／`:445`／`:461`／`:470`）、`2.1.G` 與 `2.5` 章節編號一致化、D1 替代欄可讀性，以及過時之「下一編號維持 TD-007」敘述（改註已被 TD-007～TD-013 取代）。
  3. 於 [`changelog.md`](../changelog.md) 最頂部新增 `## v0.3.2 — ...`，補記 `v0.3.0` 之 `ADR-005` 追溯錨點與本次清尾紀錄（**禁止觸碰既有 `v0.3.0` 文字**）。
- **安全觸點**：純文件變更，零紅線檔案，維持 `changelog.md` 歷史不可變。
- **驗收指令**：
  - `node scripts/verify-docs.mjs --max-stale-days 90 --strict`
  - `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-011 / TD-009: Close TD-006 merge prerequisites and polish TD-006 docs"`
  - `node scripts/worktree-manager.mjs verify-scope --agent worker-wave0 --main main`
  - `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`

---

### Wave 1 — 審查協議加固 ＋ 安全參數白名單（雙 Worktree 並行）

> **並行策略**：Worker 1A 與 Worker 1B 的程式與主要文件 100% 互斥（`--strict-scopes` 不含共享清單檔，或僅於最終合併序處理 `To Do List.md`／`changelog.md`）。建議依序合併：**先合併 1B（`TD-004`，`v0.3.3`）→ 1A rebase 後合併（`TD-008`，`v0.3.4`）**，兩者皆可先在各自 Worktree 完成全部實作與測試。

#### Worker 1A：`[B] TD-008` — 審查協議條文加固（R-01～R-04 → `v0.3.4`）

- **建立 Worktree 指令**：
  ```bash
  node scripts/worktree-manager.mjs create --agent worker-td008 --task TD-008 --branch feat/td-008-review-protocol-hardening --main main --paths "AGENTS.md,docs/REVIEW_AGENTS.md,DECISIONS.md,plans/04-td-006-leader-single-interface-plan.md,scripts/verify-docs.mjs,tests/review-protocol.test.mjs,To Do List.md,changelog.md" --strict-scopes
  ```
- **PR 標題**：`TD-008: Harden review protocol rules R-01 through R-04`
- **Out-of-Scope**：不修改 `scripts/preflight-git.mjs`、`scripts/worktree-manager.mjs` 或 `tests/governance-scripts.test.mjs`。
- **實作清單**：
  1. `R-01`（[`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md) §5）：明文定義縮減重審工件格式（Markdown/JSON 欄位）、指定核驗人，以及**嚴禁事後補記**之強硬規定。
  2. `R-02`：將 [`04-td-006-leader-single-interface-plan.md`](04-td-006-leader-single-interface-plan.md)（`:206`／`:460`）D5 摘要與 [`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md) §5／[`DECISIONS.md`](../DECISIONS.md) D5 條文完全對齊。
  3. `R-03`：對齊 [`AGENTS.md`](../AGENTS.md) 紅線 5 與 D5 縮減重審例外表述（確保 [`AGENTS.md`](../AGENTS.md) 維持 `<= 120` 行），並明文規定「**SECURITY 類 finding 一律強制三方全量重審，不得縮減**」。
  4. `R-04`：明確規範批准連結僅限同一倉庫內 PR／Issue／`DECISIONS.md` commit（禁止外部 URL），於 [`scripts/verify-docs.mjs`](../scripts/verify-docs.mjs) 補上輕量檢核（如結構／連結規則）並於新建之 `tests/review-protocol.test.mjs` 撰寫正反面測試。
- **安全觸點**：防範安全審查遭寬鬆例外繞過與外部不受信任審批連結注入。
- **驗收指令**：
  - `node scripts/verify-docs.mjs --max-stale-days 90 --strict`
  - `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-008: Harden review protocol rules R-01 through R-04"`
  - `node --check scripts/verify-docs.mjs` 與 `node --check tests/review-protocol.test.mjs`
  - `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/review-protocol.test.mjs`

#### Worker 1B：`[D] TD-004` — `preflight-git.mjs` 補齊 `main`／`branch` 參數白名單驗證（`SEC-2` → `v0.3.3`）

- **建立 Worktree 指令**：
  ```bash
  node scripts/worktree-manager.mjs create --agent worker-td004 --task TD-004 --branch sec/td-004-preflight-ref-whitelist --main main --paths "scripts/preflight-git.mjs,tests/governance-scripts.test.mjs,To Do List.md,changelog.md"
  ```
- **PR 標題**：`TD-004: Enforce git ref whitelist validation in preflight-git (SEC-2)`
- **Out-of-Scope**：不修改 `scripts/worktree-manager.mjs`、`AGENTS.md` 或 `docs/`（待 Wave 2／3 視需要共用）。
- **實作清單**：
  1. 於 [`scripts/preflight-git.mjs`](../scripts/preflight-git.mjs) 比照 `worktree-manager.mjs` 新增並匯出 `validateGitRef(refName)`（`SAFE_REF_RE = /^[a-zA-Z0-9._/-]+$/`、禁止前導 `-`、禁止 `..`、禁止控制字元與 `.lock` 結尾）。
  2. 套用於 `detectBaseRef`、`inspectPreflight` 之 `options.main`／`options.branch`，以及 `claimLease` 之 `branch`（仍允許既有相容預設 `'unspecified'`，但對真實 ref 值嚴格白名單檢核）。
  3. 檢查並強化所有接收外部 ref 參數之 `git` 子指令（例如 `rev-parse`、`merge-base`、`diff`）參數邊界，並在 [`tests/governance-scripts.test.mjs`](../tests/governance-scripts.test.mjs) 補齊惡意旗標注入（如 `--upload-pack=`、`-f`、`../main`）拒絕測試與合法分支放行測試。
- **安全觸點**：防禦 Git CLI option injection 與惡意 ref 路徑遍歷。
- **驗收指令**：
  - `node --check scripts/preflight-git.mjs` 與 `node --check tests/governance-scripts.test.mjs`
  - `node scripts/verify-docs.mjs --max-stale-days 90 --strict`
  - `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-004: Enforce git ref whitelist validation in preflight-git (SEC-2)"`
  - `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`

---

### Wave 2 — 兩大核心治理 CLI（雙 Worktree 並行）

> **前置條件**：Wave 1A (`TD-008`) 與 Wave 1B (`TD-004`) 皆已合併至 `main`。
> **並行策略**：Worker 2A 與 Worker 2B 使用完全互斥的 `scripts/`、`docs/`、`tests/` 檔案邊界；合併時**先合併 2A（`TD-012`，`v0.4.0`）**，接著 Worker 2B（`TD-007`，`v0.5.0`）直接實戰使用新上線的 `pre-merge-check` 完成rebase 與 Gate 3 合併。

#### Worker 2A：`[B] TD-012` — Gate 3 核准後合併前防漂移與衝突複檢機制（`v0.4.0`）

- **建立 Worktree 指令**：
  ```bash
  node scripts/worktree-manager.mjs create --agent worker-td012 --task TD-012 --branch feat/td-012-pre-merge-conflict-guard --main main --paths "scripts/worktree-manager.mjs,AGENTS.md,docs/GITHUB_WORKFLOW.md,docs/MULTI_AGENT_ORCHESTRATION.md,tests/governance-scripts.test.mjs,plans/06-td-012-pre-merge-guard-plan.md,plans/00-handoff-index.md,To Do List.md,changelog.md" --strict-scopes
  ```
- **PR 標題**：`TD-012: Add post-Gate-3 pre-merge conflict guard CLI and workflow`
- **Out-of-Scope**：不修改 `docs/REVIEW_AGENTS.md`（若需補 `pre-merge-check` 條文交由 Worker 2B 順帶或另開極小修補，避免兩邊同時碰觸 `REVIEW_AGENTS.md`）、不修改 `scripts/ci-guard.mjs` 或 `.github/workflows/ci.yml`。
- **實作清單**：
  1. 於 [`scripts/worktree-manager.mjs`](../scripts/worktree-manager.mjs) 復用 `TD-004` 匯出之 `validateGitRef`，並新增零依賴 `pre-merge-check` 子指令：
     `node scripts/worktree-manager.mjs pre-merge-check --agent <id> --expected-base <sha> [--main main] [--no-fetch] [--json]`
  2. 子指令行為：
     - 預設執行 `git fetch origin --prune`（本機沙盒測試支援 `--no-fetch`）。
     - 驗證 `--expected-base` 為合法 40 碼或短 SHA（`/^[0-9a-f]{7,40}$/i`，嚴防參數注入），並取得當前遠端基準分支最新 SHA（`currentBaseSha`）。
     - 比對 `currentBaseSha === expectedBaseSha` 且執行非破壞性 `git merge-tree --write-tree <baseRef> <branch>`；僅在零漂移且零衝突時回傳 `PRE_MERGE_OK`（exit 0）。
     - 若 `origin/main` 已推進（`baseDrifted: true`），回傳非零 exit code（預設阻斷合併），並結構化列出推進區間變更檔案清單、語意高風險重疊（`To Do List.md`、`changelog.md`、migration、`TD-XXX` 編號與 `SECURITY.md`／`scripts/`／`.github/` 等安全敏感檔），標示必須重跑之 Gate 2 審查員角色（依 `TD-008` `R-03` 規定：涉安全檔須三方全量重審）。
  3. 更新 [`AGENTS.md`](../AGENTS.md)（指令速查表，維持 `<= 120` 行）、[`docs/GITHUB_WORKFLOW.md`](../docs/GITHUB_WORKFLOW.md) 與 [`docs/MULTI_AGENT_ORCHESTRATION.md`](../docs/MULTI_AGENT_ORCHESTRATION.md)，建立計畫書 `plans/06-td-012-pre-merge-guard-plan.md` 並於 [`00-handoff-index.md`](00-handoff-index.md) 登記。
  4. 於 [`tests/governance-scripts.test.mjs`](../tests/governance-scripts.test.mjs) 新增完整臨時 Git 沙盒整合測試（含同基準放行、遠端推進阻斷、文字衝突阻斷、安全敏感檔重審提示與惡意 `--expected-base` 拒絕）。
- **驗收指令**：
  - `node --check scripts/worktree-manager.mjs` 與 `node --check tests/governance-scripts.test.mjs`
  - `node scripts/verify-docs.mjs --max-stale-days 90 --strict`
  - `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-012: Add post-Gate-3 pre-merge conflict guard CLI and workflow"`
  - `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`

#### Worker 2B：`[B] TD-007` — Gate 2 派工包 CLI 與測試（`v0.5.0`）

- **建立 Worktree 指令**：
  ```bash
  node scripts/worktree-manager.mjs create --agent worker-td007 --task TD-007 --branch feat/td-007-gate2-packet-cli --main main --paths "scripts/gate2-packet.mjs,scripts/ci-guard.mjs,.github/workflows/ci.yml,docs/REVIEW_AGENTS.md,docs/CI_PIPELINE.md,tests/gate2-packet.test.mjs,plans/07-td-007-gate2-packet-plan.md"
  ```
  > （註：`plans/00-handoff-index.md`、`To Do List.md`、`changelog.md` 與 Worker 2A 重疊；建議 Worker 2B 於 Worker 2A 合併後再更新上述收尾文件與 rebase，以免 `N×N` 衝突。）
- **PR 標題**：`TD-007: Add Gate 2 review packet CLI validator and CI integration`
- **Out-of-Scope**：不修改 `scripts/worktree-manager.mjs`、`scripts/preflight-git.mjs` 或 `AGENTS.md`。
- **實作清單**：
  1. 新建零依賴 `scripts/gate2-packet.mjs`，支援兩子指令：
     - `generate --agent <id> --main main [--round <n>] [--out <path>] [--json]`：讀取租約 `ownedPaths`、`git rev-parse`、`git diff --stat` 與最近檢查結果，產生符合 [`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md) §2 規格的標準派工包（預設 Markdown／JSON）。
     - `validate --file <path> [--strict] [--json]`：機器驗證派工包／審查報告必備欄位、`40` 碼 SHA、三角色統一回報 schema（§4.1）、禁止出現常見密鑰／Token／PII 特徵、重審必須追蹤前次 finding ID、`R-04` 核准連結僅限 repo 內相對或本 repo GitHub PR／Issue／Commit URL，以及依 `TD-008` `R-03` 檢核 `SECURITY` 類 finding 不可適用縮減重審。
  2. 視整合需要於 [`scripts/ci-guard.mjs`](../scripts/ci-guard.mjs) 新增可選參數 `--gate2-packet <path>`（於存在派工包檔案時驗證），並於 [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) 將 `node --check scripts/gate2-packet.mjs` 及 `tests/gate2-packet.test.mjs` 納入自動化測試（嚴守最小權限 `permissions: contents: read`、40 碼 SHA 釘選、環境變數安全傳遞）。
  3. 同步更新 [`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md)（補記 `gate2-packet` CLI 與 `pre-merge-check` 對接）、[`docs/CI_PIPELINE.md`](../docs/CI_PIPELINE.md) 與新建 `plans/07-td-007-gate2-packet-plan.md`。
  4. 於新建 `tests/gate2-packet.test.mjs` 補齊 `generate`／`validate` 正反面單元與 CLI 整合測試。
- **驗收指令**：
  - `node --check scripts/gate2-packet.mjs`、`node --check scripts/ci-guard.mjs`、`node --check tests/gate2-packet.test.mjs`
  - `node scripts/verify-docs.mjs --max-stale-days 90 --strict`
  - `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-007: Add Gate 2 review packet CLI validator and CI integration"`
  - `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/gate2-packet.test.mjs`

---

### Wave 3 — Worktree／租約生命週期修正（單一 Worktree 收官 → `v0.5.1`）

> **前置條件**：Wave 1B (`TD-004`) 與 Wave 2A (`TD-012`) 皆已合併至 `main`。

- **涵蓋項目**：`[C] TD-010`
- **建立 Worktree 指令**：
  ```bash
  node scripts/worktree-manager.mjs create --agent worker-td010 --task TD-010 --branch fix/td-010-worktree-lease-lifecycle --main main --paths "scripts/preflight-git.mjs,scripts/worktree-manager.mjs,docs/GITHUB_WORKFLOW.md,docs/agent-notes/worktree-and-platform.md,docs/agent-notes/INDEX.md,tests/governance-scripts.test.mjs,To Do List.md,changelog.md" --strict-scopes
  ```
- **PR 標題**：`TD-010: Sync worktree-env on re-lease and add lease release audit trail`
- **實作清單**：
  1. 在 `claimLease`／`updateLeaseState`（[`scripts/preflight-git.mjs`](../scripts/preflight-git.mjs)）與 [`scripts/worktree-manager.mjs`](../scripts/worktree-manager.mjs) re-lease 路徑中，當存在 `.worktree-env.json` 時原子性同步其 `agentId`、`task`、`branch`、`slot`、`portOffset`、`ownedPaths` 與 `updatedAt`，防止 `brief` 讀取到舊租約快取。
  2. 於 `releaseLease` 移除 `.agent-locks/<agent>.json` 前，將釋放審計紀錄（`releasedAt`、`reason`、`agentId`、`task`、`branch`、`worktreePath`）以 JSON Lines 格式附加寫入 `.agent-locks/_release-audit.jsonl`（受 `.gitignore` 保護，嚴禁納入 Git 追蹤）。
  3. 更新 [`docs/GITHUB_WORKFLOW.md`](../docs/GITHUB_WORKFLOW.md) 清理流程文件，並更新 [`docs/agent-notes/worktree-and-platform.md`](../docs/agent-notes/worktree-and-platform.md)（維持 `<= 150` 行／`<= 10` 條）與 [`docs/agent-notes/INDEX.md`](../docs/agent-notes/INDEX.md) 最後驗證日期。
  4. 於 [`tests/governance-scripts.test.mjs`](../tests/governance-scripts.test.mjs) 新增測試驗證 re-lease 同步 `.worktree-env.json`、`brief` 回傳最新資料、release 留下 `_release-audit.jsonl`，且 `ci-guard.mjs` 仍禁止追蹤 `.agent-locks/` 與 `.worktree-env.json`。
- **驗收指令**：
  - `node --check scripts/preflight-git.mjs`、`node --check scripts/worktree-manager.mjs`
  - `node scripts/verify-docs.mjs --max-stale-days 90 --strict`
  - `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-010: Sync worktree-env on re-lease and add lease release audit trail"`
  - `node scripts/worktree-manager.mjs verify-scope --agent worker-td010 --main main`
  - `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`（以及如 Wave 2B 已合併則包含 `tests/gate2-packet.test.mjs`）

---

## 5. 可直接貼給下一位 Leader Agent 的交接提示詞

```text
請擔任 Leader Agent（嚴格遵守 AGENTS.md：駐留乾淨 main 控制平面、絕不直接修改業務程式碼），依循 `plans/05-td-class-bcd-wave-plan.md` 執行 Wave 0 → Wave 3：
1. 開工前先閱讀 AGENTS.md、SECURITY.md、docs/agent-notes/PROJECT_CONTEXT.md 與 plans/05-td-class-bcd-wave-plan.md。
2. 確認環境為 Windows PowerShell 5.1：指令以 `;` 串接、僅於原生指令（git/node/gh）後檢查 `$LASTEXITCODE`、全程使用原生 `node` 與 `"C:\Program Files\GitHub CLI\gh.exe"`（PR 內文走 `--body-file -`）。
3. 嚴守歷史 `changelog.md` 不可變性（v0.3.0 與 v0.3.1 絕對不可動），僅於頂部新增版本條目。
4. 逐波以獨立 Git Worktree 派工（先從 Wave 0：TD-011 + TD-009 開始），每筆 PR 完成 Gate 1、Gate 2 三獨立唯讀審查員（全數 APPROVE）與 Live CI 通過後，停止於 Gate 3 並以「已實作／已測試／未完成／已知風險」四項格式向 Developer 請示合併批准。
```
