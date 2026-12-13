# AGENTS.md —— AI 開發代理常駐憲章（`universal-template`）

> 本檔案為所有參與 `universal-template` 規劃、實作與審查之 AI Agent 必須遵守的最高操作規範。
> **每次開始任何任務前，必須先完整閱讀本檔與 [`SECURITY.md`](SECURITY.md)。**

---

## 0. 核心誠實與品質原則

1. **嚴禁假成功／嚴禁虛構驗證**：
   - 未實際執行過的指令、測試或安全檢查，一律**不可**標示為通過。
   - 禁止以靜態檔案存在或單一 HTTP `200` 狀態碼冒充完整執行環境／UI 渲染驗收。
2. **誠實匯報格式**：每次交付／回報必須明確列出四項：`已實作`、`已測試（含實際指令與結果）`、`未完成`、`已知風險`。
3. **資料與環境隔離**：測試／示範資料必須與正式環境嚴格分離；不可將測試帳密、示範 seed 或內部設定寫死於正式初始化流程。
4. **架構與資料結構同步**：若改動資料庫 schema、API 契約、權限政策或安全設定，必須同步更新 migration、測試及 [`DECISIONS.md`](DECISIONS.md)。

---

## 1. 開始工作前強制流程（GitHub Branch + 並發檢查與 Worktree 隔離）

**硬性紅線：嚴禁直接於預設主分支（`main`）上開發、修改或 commit。**

### Step 1 — 同步遠端與檢查並發狀態

於開始任何檔案編輯前，必須先同步遠端（若尚未綁定遠端 `origin` 則跳過 `fetch`）並檢查目前工作區是否有其他 Agent 或開發者正在修改檔案：

```bash
git fetch origin --prune
node scripts/preflight-git.mjs --branch <type>/td-XXX-<slug> --main main
```

> 若無法執行 Node 腳本，必須手動執行以下全部唯讀檢查：
> - `git status --porcelain`（檢查主工作區是否有未提交改動或 untracked 檔案）
> - `git branch --show-current`（檢查主工作區是否停留在其他任務分支）
> - `git worktree list`（檢查是否已有其他活躍 worktree）
> - 檢查 `.git/index.lock`（或其他 `.git/*.lock`）及 `.agent-locks/*.json`

### Step 2 — 依檢查結果決定隔離方式

| 檢查結果 | 執行動作 |
| :--- | :--- |
| **情況 A：無其他 Agent 修改檔案**<br>（主工作區乾淨、`HEAD` 位於 `main`、無 `.git/*.lock`、無其他活躍 `.agent-locks/*.json`） | 1. 基於最新主幹（`origin/main`，若尚未綁定遠端 `origin` 則以本地 `main` 為基準）開新分支：<br>`git checkout -b <type>/td-XXX-<slug> origin/main`<br>2. 登記租約：<br>`node scripts/preflight-git.mjs --claim <agent-id> --task TD-XXX --branch <type>/td-XXX-<slug>` |
| **情況 B：偵測到其他 Agent 正在修改檔案**<br>（`git status --porcelain` 非空、已有其他活躍 `.agent-locks/*.json`、主工作區正位於其他任務分支、存在 `.git/*.lock` 或已啟動並發工作） | 1. **嚴禁**觸碰、stash、reset 或切換主工作區分支。<br>2. 於 repo 外層建立獨立 **Git Worktree**：<br>`git worktree add -b <type>/td-XXX-<slug> ../universal-template-wt-td-XXX origin/main`<br>3. 進入該 worktree 目錄，登記租約並完成所有修改、安裝、建置、測試與 commit：<br>`cd ../universal-template-wt-td-XXX`<br>`node scripts/preflight-git.mjs --claim <agent-id> --task TD-XXX --branch <type>/td-XXX-<slug>` |

### 分支與 Commit 規範

- **分支命名**：`<type>/td-XXX-<short-kebab-slug>`，其中 `<type>` 為 `feat`、`fix`、`sec`、`refactor`、`docs`、`chore`、`test`。
- **Commit 規範**：建議採用 Conventional Commits（例：`feat(auth): enforce session rotation on password change (TD-012)`），每次 commit 前必須執行 `git status --short` 及 `git diff --cached --name-only` 核對無紅線檔案。

---

## 2. 紅線檔案與開發邊界

1. **紅線檔案永不提交**：
   - 切勿提交 `.env`（`.env.example` 除外）、`*.key`、`*.pem`、`*.crt`、`*.csr`、`*.p12`、`*.pfx`、`data/`、`backups/`、`dist/`、`build/`、`node_modules/`、`*.db*`、`*.log`、`.agent-locks/`、`.worktree-env.json`，以及終端誤產生的暫存檔（如 `$null`）。
2. **嚴守計劃範圍（`plans/*.md`）**：
   - 如按計劃書執行時發現計劃假設與程式碼實況出現重大分歧、環境阻塞或需求未決，應立即停下回報並先釐清，不可自行猜測重構或略過檢查。
3. **保護歷史文件**：
   - **嚴禁**改寫 [`changelog.md`](changelog.md) 過往已完成版本之條目；每次僅可於頂部新增新版本段落。

---

## 3. 完成任務前：強制安全審查（Gate 1 — Pre-Completion Security Audit）

實作 Agent 於宣告完成實作或提交 PR 前，**必須**先以 [`SECURITY.md`](SECURITY.md) 為準則，對本次所有改動（`git diff origin/main...HEAD`，若尚未綁定遠端 `origin` 則以本地 `main` 為基準，與 `git status --short`）執行一次完整安全自審：

1. 逐項核對 [`SECURITY.md`](SECURITY.md) 的 **七大安全審查領域**（密鑰與紅線檔案、認證與授權、輸入驗證與注入防護、資料完整性與私隱、傳輸與 Web/API 安全、依賴與供應鏈、GitHub/CI/CD 部署安全）。
2. 產出 **Gate 1 安全審查摘要**（見 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) Prompt 0）。
3. 若發現任何 **A 級（關鍵／高危安全問題）** 或未獲豁免之 **B 級（中危安全風險）**：**必須即時於當前分支修正並重跑測試與自審**，通過後方可進入下一步。

---

## 4. 任務完成前之測試與文件閉環

1. **驗證與實測**：
   - 執行專案規定的檢查指令：`node --check scripts/preflight-git.mjs`、`node --check scripts/verify-docs.mjs`、`node --check tests/baseline.test.mjs`、`node --test tests/baseline.test.mjs` 及實際啟動／健康檢查（`node scripts/preflight-git.mjs --main main`）。
   - 執行文件檢查：`node scripts/verify-docs.mjs`。
2. **更新 [`changelog.md`](changelog.md)**：
   - 於檔案最頂部新增版本條目，採用三段式語意版本（`vX.Y.Z`）：
     - **大更新／破壞性變更／重大新功能**：升第一位（`vX.0.0`）
     - **小更新／一般新功能或調整**：升第二位（`vX.Y.0`）
     - **細微修正／修 Bug／安全補強**：升第三位（`vX.Y.Z`）
   - 必須包含實測證據（`### 測試與驗證（Tests / Evidence）`）與安全審查註記（`### 安全（Security）`），無內容之小節可省略。
3. **更新 [`To Do List.md`](To%20Do%20List.md)**：
   - 所有項目使用全域唯一且永不重用之遞增編號 `TD-001`、`TD-002`…，新增項目時同步更新頂部「下一個可用編號」。
   - 「待辦項目」永遠按優先級 **A → B → C → D → E** 排列，同級內按重要程度由高至低排列（**不可按 `TD-XXX` 編號大小排序**）。
   - 任務完成後**不可刪除**項目，必須將該 `TD-XXX` 由上方「待辦項目」移至下方「已完成項目」最前，保留原編號與級別並補註 `- **完成**：YYYY-MM-DD（vX.Y.Z）`。
4. **同步 [`DECISIONS.md`](DECISIONS.md)**（如涉及架構決定、預設行為變更或安全例外）。

---

## 5. 完成任務後：三個獨立 Agent 審查與四方 Merge Gate（Gate 2 & Gate 3）

當實作、測試、文件閉環與 Gate 1 自審均完成並 push 分支建立 GitHub PR（套用 [`.github/pull_request_template.md`](.github/pull_request_template.md)）後，**必須**執行以下程序：

### Step 1 — 派出三個獨立審查 Agent（Gate 2）

三個審查 Agent **必須**：
- 使用**全新獨立對話上下文**（嚴禁由實作 Agent 自導自演或繼承實作記憶）；
- 以唯讀檢查方式核對實際 `git diff`、受影響檔案、測試輸出與 git 狀態；
- 嚴格按照 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) 內的專用提示詞執行並輸出結構化報告：

| 獨立 Agent | 角色名稱 | 核心職責 | 判定輸出 |
| :--- | :--- | :--- | :--- |
| **Independent Agent 1** | **安全審查員（Security Auditor）** | 依據 [`SECURITY.md`](SECURITY.md) 對全部改動與設定執行獨立安全審查，核對紅線檔案、權限邊界、注入風險、依賴與 CI/CD 安全 | `APPROVE` / `BLOCK` |
| **Independent Agent 2** | **衝突與回歸測試員（Conflict & Integration Tester）** | 檢查與 `origin/main`（或本地 `main`）及其他活躍分支／worktree 是否有 Git merge 衝突（`git merge-tree --write-tree`）或語意衝突（重複 migration 編號、路由／設定／`TD-XXX` 碰撞），並實跑全套建置與回歸測試 | `APPROVE` / `BLOCK` |
| **Independent Agent 3** | **目標達成驗證員（Goal & Acceptance Verifier）** | 逐條核對使用者需求、`TD-XXX` 與 `plans/*.md` 驗收準則是否真正完成，核實測試證據、`changelog.md`、`To Do List.md` 與 `verify-docs.mjs` 並檢查有無遺漏或偷步 | `APPROVE` / `BLOCK` |

### Step 2 — 審查結果處理

- **任一 Agent 回報 `BLOCK`**（例如發現 **A 級安全漏洞**、**B 級功能缺陷**、**Git 或語意衝突**、**測試未通過**、**未達成任務目標**）：
  1. **嚴禁 Merge**。
  2. 將全部 `BLOCK` 原因退回實作 Agent 於原任務分支／worktree 修復。
  3. 修復後必須重新執行 **Gate 1 安全自審**，並重派受影響（或全數）獨立 Agent 複審直至全部 `APPROVE`。
- **僅發現 C／D／E 級細微優化建議**（不影響安全、不影響核心目標、無衝突）：
  - 按 `TD-XXX` 規則寫入 [`To Do List.md`](To%20Do%20List.md) 對應級別，由獨立 Agent 與 Developer 決定於本 PR 順手處理或留待後續任務。

### Step 3 — 四方確認 Merge Gate（Gate 3）

**只有在以下四方全部明確確認無衝突且可行後，方可 Merge 至 `main`：**

1. **Independent Agent 1（安全審查員）**：`APPROVE`
2. **Independent Agent 2（衝突與回歸測試員）**：`APPROVE`
3. **Independent Agent 3（目標達成驗證員）**：`APPROVE`
4. **Developer（人類開發者）**：親眼審視四方彙整報告（見 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)）並**明確回覆確認無衝突、方案可行及批准 Merge**。

> **硬性禁令**：任何 AI Agent **嚴禁**在未獲 Developer 明確批准前，擅自執行 `gh pr merge`、`git merge` 或任何合併至 `main` 之操作。

---

## 6. Merge 後清理流程

獲四方確認並完成 Merge 至 `main` 後，必須完成以下收尾：

1. 切回主工作區並更新主幹：`git checkout main && git pull --ff-only origin main`
2. 確認合併後主幹基線健康（`node scripts/verify-docs.mjs` 及必要 smoke check）。
3. 刪除已合併的功能分支（本地與遠端）：
   `git branch -d <type>/td-XXX-<slug>`
   `git push origin --delete <type>/td-XXX-<slug>`
4. 若本次曾開啟獨立 Worktree，移除並清理：
   `git worktree remove ../universal-template-wt-td-XXX`
   `git worktree prune`
5. 釋放 Agent 工作租約：
   `node scripts/preflight-git.mjs --release <agent-id>`

---

## 7. `plans/*.md` 規劃與交接規格

1. **規劃階段**：重大或跨檔案任務先由規劃 Agent 參照 [`plans/_template-plan.md`](plans/_template-plan.md) 撰寫 `plans/<序號>-td-XXX-<slug>-plan.md`，列明目標、修改檔案、安全觸點、邊界衝突風險及驗收指令，並於 [`To Do List.md`](To%20Do%20List.md) 附上 Plan 連結。
2. **實作階段**：實作 Agent 嚴格依本檔第 1 至 4 節於獨立分支／worktree 實作並完成 Gate 1 安全自審。
3. **審查與 Merge 階段**：依本檔第 5 至 6 節完成三個獨立 Agent 審查、Developer 確認及 Merge 收尾。
