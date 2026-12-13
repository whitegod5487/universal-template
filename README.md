# Universal AI-Agent Project Governance Template（通用型 AI 開發專案範本）

> 適用於任何軟件／全端／工具專案嘅 **GitHub 多 Agent 協作、安全審查與人機雙重把關治理範本**。
> 將分散嘅開發紀律、待辦管理、版本日誌、安全審查、GitHub Branch／Worktree 隔離與四方 Merge Gate 蒸餾為一套開箱即用嘅標準結構。

---

## 核心能力（Why This Template）

1. **GitHub Branch 強制隔離**：禁止任何 Agent 直接喺 `<MAIN_BRANCH>`（預設 `main`）開發或 commit，每次任務必先開新分支或 PR。
2. **並發 Agent 偵測與 Worktree 自動隔離**：開始工作前透過 `scripts/preflight-git.mjs` 檢查是否有其他 Agent 正在修改檔案或持有工作租約；如有並發活動，自動切換至獨立 **Git Worktree**，徹底避免互相覆蓋未提交修改或搶切換分支。
3. **雙重安全審查閘口（`SECURITY.md`）**：
   - **Gate 1（完成任務前）**：實作 Agent 必須先按 `SECURITY.md` 七大安全領域完成自我安全審查並修正任何 A 級風險。
   - **Gate 2（完成任務後）**：由獨立安全審查員（Agent 1）重頭對實際 diff 執行無盲點審查。
4. **三個獨立 Agent 驗證 ＋ Developer 最終 Merge Gate**：
   - 任務完成後必須派出 **3 個彼此獨立嘅審查 Agent**（不可沿用實作 Agent 上下文），分別驗證：**安全審查**、**衝突與回歸測試**、**任務目標達成度**。
   - 必須集齊 **3 個獨立 Agent 全部 `APPROVE` ＋ Developer（人類開發者）親口確認無衝突及可行**，先可以執行 Merge。
5. **可稽核嘅文件與待辦閉環**：`To Do List.md`（全域唯一遞增編號 `TD-XXX` 與 A–E 分級）、`changelog.md`（只頂部追加、不可改寫歷史）、`DECISIONS.md`（架構與風險決定）及 `plans/*.md`（規劃與實作交接）。

---

## 完整開發與審查生命週期（Workflow）

```mermaid
flowchart TD
    A["1. 接收任務：To Do List.md (TD-XXX) / plans/*.md"] --> B["2. 任務前檢查：執行 scripts/preflight-git.mjs"]
    B --> C{"是否有其他 Agent 正在修改檔案或持有租約？"}
    C -- "否（主工作區乾淨且無其他活躍租約）" --> D["開新 Task Branch：git checkout -b <type>/td-XXX-<slug> origin/<MAIN_BRANCH>"]
    C -- "是（有未提交改動／活躍租約／git lock／其他分支）" --> E["開啟獨立 Git Worktree：git worktree add -b <type>/td-XXX-<slug> ../<repo>-wt-td-XXX origin/<MAIN_BRANCH>"]
    D --> F["3. 登記 Agent 租約、實作功能、補齊測試、更新 changelog / To Do List / DECISIONS"]
    E --> F
    F --> G["4. Gate 1：完成任務前自我安全審查（依 SECURITY.md 七大領域）"]
    G --> H{"Gate 1 是否發現 A 級安全問題？"}
    H -- "是" --> F
    H -- "否" --> I["5. Push Branch 並建立 GitHub PR（套用 .github/pull_request_template.md）"]
    I --> J["6. Gate 2：平行啟動三個獨立審查 Agent（全新隔離上下文）"]
    J --> J1["Agent 1：安全審查員（SECURITY.md）"]
    J --> J2["Agent 2：衝突與回歸測試員（git merge-tree + 全套測試）"]
    J --> J3["Agent 3：目標達成驗證員（需求／計劃／文件逐項核對）"]
    J1 --> K{"三個獨立 Agent 是否全部 APPROVE？"}
    J2 --> K
    J3 --> K
    K -- "任一 BLOCK（發現 A/B 級問題或衝突）" --> F
    K -- "全部 APPROVE" --> L["7. 彙整四方報告呈交 Developer（人類開發者）"]
    L --> M{"8. Gate 3：Developer 明確確認無衝突且方案可行？"}
    M -- "要求修改" --> F
    M -- "明確批准 Merge" --> N["9. Merge 至 <MAIN_BRANCH>、驗證主幹健康、刪除分支／移除 Worktree／釋放租約"]
```

---

## 範本檔案導覽（File Map）

| 檔案路徑 | 用途說明 |
| :--- | :--- |
| [`AGENTS.md`](AGENTS.md) | AI Agent 常駐憲章：必讀紀律、開工前 Branch／Worktree 檢查、Gate 1 安全審查、文件閉環與四方 Merge Gate 規則 |
| [`SECURITY.md`](SECURITY.md) | 獨立安全政策與七大安全審查清單、紅線檔案清單、嚴重度分級與標準審查報告範本 |
| [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md) | GitHub Branch Protection 建議、分支命名、Worktree 並發隔離手冊、無破壞性衝突測試與 PR Merge 流程 |
| [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) | Gate 1 自審提示詞、三個獨立審查 Agent（安全／衝突／目標）專用提示詞及四方 Merge 彙整報告範本 |
| [`To Do List.md`](To%20Do%20List.md) | 開發者待辦清單範本（全域不重複遞增編號 `TD-XXX`、A–E 分級、已完成項目歸檔區） |
| [`changelog.md`](changelog.md) | 版本變更日誌範本（三段式語意版本 `vX.Y.Z`、只頂部追加、不可改寫歷史） |
| [`DECISIONS.md`](DECISIONS.md) | 未確認預設（D）、已確認架構決定（ADR）與安全例外記錄（Security Waivers）範本 |
| [`plans/00-handoff-index.md`](plans/00-handoff-index.md) | 計劃書總覽索引與規劃→實作交接紅線 |
| [`plans/_template-plan.md`](plans/_template-plan.md) | 單一任務詳細計劃書藍圖（含安全觸點、衝突風險與驗收指令） |
| [`.github/pull_request_template.md`](.github/pull_request_template.md) | GitHub Pull Request 範本（內建 Gate 1 自審、3-Agent 審查結果表與 Developer 確認勾選欄） |
| [`.gitignore.template`](.gitignore.template) | 紅線檔案忽略範本（`.env`、金鑰、憑證、資料庫、日誌、build 產物與 `.agent-locks/`） |
| [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs) | 零依賴跨平台開工前檢查腳本：偵測並發修改／活躍租約並決定開 Branch 或 Worktree |
| [`scripts/verify-docs.mjs`](scripts/verify-docs.mjs) | 零依賴文件一致性檢查腳本：核對必要治理檔案、`changelog.md` 版本格式與 `To Do List.md` 完整性 |

---

## 快速套用指南（Quick Start）

1. **複製範本至目標專案根目錄**：
   - 複製本資料夾內全部檔案至 `<PROJECT_ROOT>`。
   - 將 [`.gitignore.template`](.gitignore.template) 重新命名為 `.gitignore`（或將內容合併至現有 `.gitignore`）。
2. **替換佔位符**：
   - 全域搜尋並按專案實況替換：`<PROJECT_NAME>`、`<MAIN_BRANCH>`（通常為 `main`）、`<BUILD_CMD>`、`<TEST_CMD>`、`<TYPECHECK_CMD>`、`<LINT_CMD>`、`<HEALTH_CHECK_CMD>`。
3. **設定 GitHub Repository 保護規則（Branch Protection / Rulesets）**：
   - 保護 `<MAIN_BRANCH>`：禁止直接 push（Require a pull request before merging）。
   - 啟用 Require status checks to pass before merging（加入 `verify-docs`、build、tests）。
   - 禁止 force push 與刪除 `<MAIN_BRANCH>`；開啟自動刪除已合併分支（Automatically delete head branches）。
4. **執行基線驗證**：
   ```bash
   node scripts/verify-docs.mjs
   node scripts/preflight-git.mjs --branch chore/td-001-init
   ```
5. **開始第一個任務**：
   - 於 [`To Do List.md`](To%20Do%20List.md) 登記 `TD-XXX` 並按 [`plans/_template-plan.md`](plans/_template-plan.md) 建立計劃書；
   - 每次啟動實作 Agent 前，確保其先閱讀 [`AGENTS.md`](AGENTS.md) 與 [`SECURITY.md`](SECURITY.md)。
