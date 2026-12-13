# Changelog — `universal-template`

版本規則：
- 採用三段式語意版本（`vX.Y.Z`：大更新升 X、小功能升 Y、修 Bug／細微修正升 Z）。
- 每個完成／交付的階段必須於本檔**最頂部**新增條目（日期、版本、變更摘要、安全審查註記與實測證據）。
- **嚴禁修改或重寫任何過往歷史版本條目**；無內容之小節請省略。

## v0.1.1 — 2026-12-13（專案初始化、佔位符實體化與零依賴基線測試 — TD-001）

完成 `TD-001` 專案初始化，建立 `.gitignore` 紅線防護、實體化全庫專案設定與指令佔位符、補充 `gh` CLI 遠端與 Branch Protection 設定指南、新增零依賴基線自動化測試並統一為標準書面繁體中文。

### 新增（Added）

- [`.gitignore`](.gitignore)、[`plans/01-td-001-project-init-plan.md`](plans/01-td-001-project-init-plan.md)：建立根目錄紅線排除規則（含 `.worktree-env.json`）與 `TD-001` 任務計劃書。
- [`tests/baseline.test.mjs`](tests/baseline.test.mjs)：新增零第三方依賴基線測試套件，涵蓋 `verifyDocs`、`preflight-git.mjs` 分支／Worktree 隔離與全庫零殘留專案佔位符檢查。

### 變更（Changed）

- [`AGENTS.md`](AGENTS.md)、[`SECURITY.md`](SECURITY.md)、[`README.md`](README.md)、[`DECISIONS.md`](DECISIONS.md)、[`To Do List.md`](To%20Do%20List.md)、[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)、[`plans/00-handoff-index.md`](plans/00-handoff-index.md)、[`plans/_template-plan.md`](plans/_template-plan.md)、[`.github/pull_request_template.md`](.github/pull_request_template.md)、[`.gitignore.template`](.gitignore.template)：實體化專案設定與檢查指令佔位符，補充 `gh` CLI 初始化與 Branch Protection 指令，並統一為標準書面繁體中文。

### 安全（Security）

- 啟用根目錄 [`.gitignore`](.gitignore) 封鎖 `.env`、金鑰、憑證、資料庫、日誌、`.agent-locks/` 與 `.worktree-env.json`；全套腳本與測試維持零第三方 npm 依賴。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs`：通過（`[docs] DOCS_VERIFY_OK (v0.1.1)`）。
- `node --check`（`scripts/preflight-git.mjs`、`scripts/verify-docs.mjs`、`tests/baseline.test.mjs`）：通過。
- `node --test tests/baseline.test.mjs`：4 項測試全數通過。
- `node scripts/preflight-git.mjs --main main`：通過（`MODE=WORKTREE`）。

## v0.1.0 — YYYY-MM-DD（專案治理與安全基線初始化）

導入通用型 AI-Agent 專案治理範本，建立 GitHub Branch／Worktree 隔離機制、[`SECURITY.md`](SECURITY.md) 雙階段安全審查、三個獨立 Agent 驗證與 Developer Merge Gate 流程。

### 新增（Added）

- [`AGENTS.md`](AGENTS.md)、[`SECURITY.md`](SECURITY.md)：建立 AI 開發憲章、七大安全審查清單與四方 Merge Gate 規範。
- [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)：建立 GitHub 分支保護、並發 Worktree 隔離、無破壞性衝突檢測與獨立審查 Agent 提示詞庫。
- [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs)、[`scripts/verify-docs.mjs`](scripts/verify-docs.mjs)：新增開工前並發檢查與文件版本一致性驗證腳本。

### 安全（Security）

- Gate 1／Gate 2 安全審查標準啟用，[`.gitignore.template`](.gitignore.template) 預設封鎖所有紅線檔案（`.env`、金鑰、資料庫、日誌與 `.agent-locks/`）。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs`：通過（`[docs] DOCS_VERIFY_OK (v0.1.0)`）。
