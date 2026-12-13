# `universal-template` —— Universal AI-Agent Project Governance Template（通用型 AI 開發專案範本）

> 適用於軟體與工程專案的 **Multi-Worktree 並行開發、Leader-Worker 多 Agent 編排、漸進式披露、防漂移專案記憶與 CI 自動防腐治理範本**。

---

## 六大核心治理能力（Harness Architecture）

1. **多 Worktree 並行與資源隔離**：開工前透過 [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs) 檢查並發狀態；使用 [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs) 自動建立獨立 Worktree、阻斷重複任務／分支碰撞、分配專屬 Slot 與連接埠偏移（`.worktree-env.json`），並提供未提交變更清理保護。
2. **Leader-Worker 多 Agent 編排與 Developer 單一互動介面**：Developer 只與 Leader 互動；Leader 純協調不寫業務碼，以 Cut & Dispatch 契約拆派多任務並劃分互斥 `ownedPaths`；Worker 於各自 Worktree 並行開發並透過 `brief`、`checkpoint` 與 `verify-scope` 受控交付；Gate 1 完成後 Leader 自動調度三個全新上下文審查 Agent 完成 Gate 2，彙整三份獨立報告後呈交 Gate 3（見 [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md) 與 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)）。
3. **`AGENTS.md` 三層漸進式披露**：根目錄 [`AGENTS.md`](AGENTS.md) 精簡為 `<= 120` 行之 Tier 0 路由憲章，僅於觸發對應情境時按需載入 Tier 1 階段手冊與 Tier 2 記憶，避免上下文膨脹與規則重複。
4. **防漂移專案記憶與 60 秒冷啟動**：透過 [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md) 鎖定專案 Non-Goals 與核心不變量，搭配 [`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md) 與綁定 `Scope Paths`／`Last Verified` 的主題筆記，確保新開 Agent 快速接手且不偏移設計目標。
5. **CI 自動化安全與歷史守衛**：[`.github/workflows/ci.yml`](.github/workflows/ci.yml)（最小權限 ＋ 40 字元 SHA 釘選）結合 [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 自動攔截紅線檔案、高風險密鑰特徵與 `changelog.md` 歷史竄改。
6. **文檔防腐化自動檢查與四方 Merge Gate**：[`scripts/verify-docs.mjs`](scripts/verify-docs.mjs) 自動查驗行數預算、全庫 Markdown 死鏈、檔案導覽同步、記憶新鮮度與待辦排序；所有變更仍須通過 Gate 1 自審、Gate 2 三獨立審查 Agent 與 Developer Gate 3 確認方可合併。

---

## 編排與開發審查生命週期（Workflow）

```mermaid
flowchart TD
    D["Developer（人類）<br/>需求輸入 / 決策裁決 / Gate 3 批准"] -->|需求| L["Leader Agent（主工作區 main 控制平面）<br/>唯一互動窗口 / 純協調不寫碼"]
    L -->|Cut & Dispatch 派工包| W["worktree-manager create --paths ...<br/>建立獨立 Worktree + Slot/Port + 租約"]
    W --> WK["Worker Agent 冷啟動 (brief)<br/>僅於 ownedPaths 內實作與測試"]
    WK --> G1["verify-scope + Gate 1 安全自審<br/>checkpoint --status ready_for_review"]
    G1 -->|自動調度| G2["Gate 2：三個全新上下文獨立審查 Agent<br/>(安全 / 衝突與測試 / 目標與防漂移)"]
    G2 -- "任一 BLOCK" --> WK
    G2 -- "全數 APPROVE" --> SUM["Leader 彙整三份獨立報告"]
    SUM --> G3["Gate 3：Developer 明確批准 Merge"]
    G3 --> CL["合併至 main、cleanup --delete-branch、gc"]
    CL --> D
```

---

## 專案檔案導覽（File Map）

| 檔案路徑 | 用途說明 |
| :--- | :--- |
| [`AGENTS.md`](AGENTS.md) | Tier 0 常駐路由憲章（`<= 120` 行）：誠實原則、紅線清單、情境觸發路由表與指令速查 |
| [`SECURITY.md`](SECURITY.md) | 獨立安全政策、七大安全審查清單、紅線檔案清單、嚴重度分級與標準審查報告範本 |
| [`LICENSE`](LICENSE) | MIT 開源授權條款（`Copyright (c) 2026 whitegod5487`） |
| [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) | 社群行為準則（Contributor Covenant v2.1）與違規通報窗口 |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 貢獻指南：分支與 Worktree 隔離、`TD-XXX` PR 標題規範、本機驗證清單與四方 Merge Gate |
| [`ACCESSIBILITY.md`](ACCESSIBILITY.md) | 無障礙使用聲明：純文字與非色盲依賴 CLI 規範、支援環境、已知限制與障礙回報管道 |
| [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md) | Leader 單一互動介面、Cut & Dispatch 契約、Wave 排程、高信噪比彙報、接力協議、Gate 2 自動調度與提示詞範本 |
| [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md) | GitHub Branch Protection、分支命名、Worktree 隔離操作與 PR Merge 流程 |
| [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) | Gate 1 自審、Gate 2 派工包、三獨立審查 Agent（安全／衝突／目標防漂移）、`BLOCK` 重審與反提示注入指引 |
| [`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md) | GitHub Actions CI 雙關卡架構、Branch Protection 設定與失敗排錯手冊 |
| [`docs/DOC_GOVERNANCE.md`](docs/DOC_GOVERNANCE.md) | 漸進式披露行數預算、單一真相邊界與文檔防腐化規則 |
| [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md) | 全局防漂移錨點（`<= 100` 行）：專案定位、Non-Goals、Core Invariants 與 60 秒冷啟動動線 |
| [`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md) | Agent Note 專案記憶索引（`<= 80` 行）與主題筆記淘汰／晉升規則 |
| [`docs/agent-notes/worktree-and-platform.md`](docs/agent-notes/worktree-and-platform.md) | Worktree 共用鎖、Windows PowerShell 5.1 與 GitHub 平台實務記憶筆記 |
| [`To Do List.md`](To%20Do%20List.md) | 開發者待辦與歸檔清單（全域唯一 `TD-XXX`、A–E 單調優先級） |
| [`changelog.md`](changelog.md) | 版本變更日誌（三段式語意版本、僅頂部追加、歷史不可變） |
| [`DECISIONS.md`](DECISIONS.md) | 未確認預設（D）、已確認架構決定（ADR）與安全例外記錄 |
| [`plans/00-handoff-index.md`](plans/00-handoff-index.md) | 計劃書總覽索引與規劃→實作交接紅線 |
| [`plans/_template-plan.md`](plans/_template-plan.md) | 單一任務詳細計劃書藍圖（含 `Owned Paths`、`Out-of-Scope`、安全觸點與驗收指令） |
| [`plans/08-td-014-leader-ui-plan.md`](plans/08-td-014-leader-ui-plan.md) | `TD-014` Leader UI 計畫：零依賴 TUI、session-only API Key、威脅模型與驗收 |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | GitHub Actions CI 工作流程（最小權限、SHA 釘選、`verify-docs` + `project-checks`） |
| [`.github/pull_request_template.md`](.github/pull_request_template.md) | GitHub Pull Request 範本（含範圍驗證、CI 守衛、Gate 1/2/3 核對欄） |
| [`.github/ISSUE_TEMPLATE/bug_report.yml`](.github/ISSUE_TEMPLATE/bug_report.yml) | GitHub Issue 表單範本：缺陷／無障礙障礙回報（含無密鑰／PII 衛生檢核）、[功能提案](.github/ISSUE_TEMPLATE/feature_request.yml)與[通報設定](.github/ISSUE_TEMPLATE/config.yml) |
| [`.gitignore`](.gitignore) | 本倉庫紅線檔案忽略規則（`.env`、金鑰、資料庫、日誌、`.agent-locks/`、`.worktree-env.json`） |
| [`.gitignore.template`](.gitignore.template) | 供下游專案複製套用之紅線檔案忽略範本 |
| [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs) | 零依賴開工前檢查與租約管理（支援任務／分支防撞、`--paths` 範圍重疊檢查與續租） |
| [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs) | 零依賴多 Worktree 並行與 Leader 編排協調器（8 大子指令與 `N×N` 衝突矩陣） |
| [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) | 零依賴 CI 安全紅線、高風險密鑰特徵與 `changelog.md` 歷史不可變守衛（含 `--gate2-packet` 派工包檢核） |
| [`scripts/gate2-packet.mjs`](scripts/gate2-packet.mjs) | 零依賴 Gate 2 派工包 CLI：`generate` 產生標準 Review Packet、`validate` 檢核欄位／SHA／密鑰／外部連結／SECURITY 縮減重審 |
| [`scripts/verify-docs.mjs`](scripts/verify-docs.mjs) | 零依賴全庫文檔防腐化驗證器（行數預算、防漂移結構、死鏈、導覽同步、記憶新鮮度） |
| [`scripts/leader-ui.mjs`](scripts/leader-ui.mjs) | 零依賴本機 Leader TUI：Developer 輸入、Leader 模板輸出、session-only API Key 與輸出脫敏（不連網、不開埠） |
| [`scripts/leader-ui-web.mjs`](scripts/leader-ui-web.mjs) | 零依賴本機 Leader Web UI：僅綁 `127.0.0.1`、一次性 session token、CSP、Developer 輸入／Leader 輸出／可選 API Key（不落檔、不連外） |
| [`tests/baseline.test.mjs`](tests/baseline.test.mjs) | 零依賴基線驗證與零殘留佔位符測試 |
| [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs) | 零依賴治理腳本與多 Worktree 編排整合測試套件 |
| [`tests/leader-ui.test.mjs`](tests/leader-ui.test.mjs) | Leader UI 單元與 CLI 測試（密鑰不洩漏、報告驗證、dry-run 無副作用） |
| [`tests/leader-ui-web.test.mjs`](tests/leader-ui-web.test.mjs) | Leader Web UI 測試（token 閘門、Host/Origin、CSP、Key 脫敏、body 上限、靜態資源） |
| [`tests/gate2-packet.test.mjs`](tests/gate2-packet.test.mjs) | Gate 2 派工包 CLI 測試（欄位／SHA／PENDING／密鑰／外部連結／SECURITY 縮減重審／CLI exit code） |

---

## 快速使用與驗證指南（Quick Start）

```bash
node scripts/verify-docs.mjs --max-stale-days 90
node scripts/ci-guard.mjs --base origin/main
node scripts/ci-guard.mjs --base origin/main --gate2-packet <packet.md>
node scripts/gate2-packet.mjs --help
node scripts/leader-ui.mjs --help
node scripts/leader-ui.mjs --prompt-key
node scripts/leader-ui-web.mjs --open
node scripts/leader-ui-web.mjs --port 4317
node --check scripts/preflight-git.mjs
node --check scripts/worktree-manager.mjs
node --check scripts/ci-guard.mjs
node --check scripts/verify-docs.mjs
node --check scripts/leader-ui.mjs
node --check scripts/leader-ui-web.mjs
node --check scripts/gate2-packet.mjs
node --check tests/baseline.test.mjs
node --check tests/governance-scripts.test.mjs
node --check tests/leader-ui.test.mjs
node --check tests/leader-ui-web.test.mjs
node --check tests/gate2-packet.test.mjs
node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/leader-ui.test.mjs tests/leader-ui-web.test.mjs tests/gate2-packet.test.mjs
node scripts/worktree-manager.mjs status --main main
```

> Leader UI 的 API Key 為可選（MVP 不連網）。TUI 建議用 `--prompt-key`（隱藏輸入）或環境變數；`cmd.exe` 的 `set /p` 會回顯字元，請避免在共用終端貼上真實 Key。
>
> Web UI（`node scripts/leader-ui-web.mjs`）僅綁 `127.0.0.1`，啟動時會印出含**一次性 session token** 的 URL；該 URL 等同授權憑證，請勿分享或貼入任何紀錄，重啟即自動輪替。Web UI 的 Key 只隨單次請求送到本機伺服器作輸出脫敏，不落檔、不寫日誌；`--open`（Windows `cmd /c start`）尚未納入自動測試，請以人工確認開窗結果。
