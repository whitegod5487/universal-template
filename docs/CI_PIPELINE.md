# CI_PIPELINE.md —— GitHub Actions CI 與自動化守衛手冊

> 本手冊說明 [`../.github/workflows/ci.yml`](../.github/workflows/ci.yml) 與 [`../scripts/ci-guard.mjs`](../scripts/ci-guard.mjs) 的設計規範、安全準則與失敗排錯方式。

---

## 1. CI 雙關卡架構（Jobs Overview）

| Job ID | 執行條件 | 核心職責 | 對應檢查指令 |
| :--- | :--- | :--- | :--- |
| **`verify-docs`** | 所有 `main` PR（含標題 `edited`）與 Push 必跑 | 檢查紅線檔案追蹤、高風險密鑰特徵、PR 標題 `TD-XXX` 命名、`changelog.md` 歷史不可變、漸進式披露行數預算、Markdown 死鏈、記憶新鮮度、待辦排序與全套治理腳本單元／整合測試（含 `gate2-packet` 測試；派工包 schema 可於 PR 以 `--gate2-packet` 選擇性啟用） | `node scripts/ci-guard.mjs --pr-title-env PR_TITLE`、`node scripts/ci-guard.mjs --base origin/main --gate2-packet <packet>`（選用）、`node scripts/verify-docs.mjs --max-stale-days 90`、`node --check`、`node --test` |
| **`project-checks`** | 所有 `main` PR 與 Push 必跑 | 偵測專案是否已建立 `package.json`；若無則安全略過並提示，若存在則自動依序執行 `typecheck`、`lint`、`build`、`test` npm scripts | 依目標專案 `package.json` 定義執行 |

---

## 2. 安全合規設計（符合 `SECURITY.md` 領域 7）

1. **最小權限**：Workflow 僅宣告 `permissions: { contents: read }`，不授予任何寫入或部署權限。
2. **第三方 Action SHA 釘選**：`actions/checkout` 與 `actions/setup-node` 一律固定至完整 40 字元 Commit SHA，防範 tag 遭竄改之供應鏈攻擊。
3. **防 Script Injection**：僅使用 `pull_request`（含 `types: [opened, synchronize, reopened, edited]`，不使用 `pull_request_target`），且所有動態欄位（如 `github.base_ref` 與 `github.event.pull_request.title`）一律經 `env:`（`PR_BASE_REF`、`PR_TITLE`）傳入並以 `--pr-title-env` 讀取，嚴禁直接將 `${{ github.event.* }}` 拼接於 `run:` shell 指令內。

---

## 3. GitHub Branch Protection 建議勾選項目

當倉庫方案允許設定 Branch Protection / Rulesets（Public 倉庫或 GitHub Pro／Team）時，建議於 `Settings → Branches` 為 `main` 勾選：
- **Require status checks to pass before merging**
- **Require branches to be up to date before merging** (`strict: true`)
- 必要檢查（Status checks）：`verify-docs`、`project-checks`

---

## 4. 常見 CI 失敗與修復指引

| 失敗訊息關鍵字 | 原因 | 標準修正方式 |
| :--- | :--- | :--- |
| `[ci-guard] PR 標題不符合 TD-XXX 命名規範` | PR 標題未以 `TD-XXX`（至少 3 位數字）開頭，或包含多行字元 | 編輯 GitHub PR 標題為 `TD-XXX: <摘要>` 格式（修改標題會自動觸發 `edited` 重跑 CI） |
| `[ci-guard] 偵測到已追蹤紅線檔案` | 誤將 `.env`、`*.key`、`*.log`、`.agent-locks/` 或 `.worktree-env.json` 納入 Git | 執行 `git rm --cached <file>` 移除追蹤、確認 `.gitignore` 規則並依 `SECURITY.md` 第 2 節評估密鑰輪替 |
| `[ci-guard] changelog.md 違反歷史不可變原則` | 修改或刪除了既成版本（如 `v0.1.0` / `v0.1.1`）的文字 | 還原舊版本段落至與 `origin/main` 完全一致，僅於頂部新增新版本段落 |
| `[docs] AGENTS.md 超過漸進式披露行數上限` | `AGENTS.md` 超過 `120` 行 | 將細節移至 `docs/` 對應 Tier 1 手冊，僅在 `AGENTS.md` 保留觸發路由 |
| `[docs] ... 已過期（Last Verified ...）` | `docs/agent-notes/*.md` 超過 90 天未複驗 | 核實筆記內容是否仍適用（仍適用則更新 `Last Verified`；已根治則刪除；已固化則晉升至 `DECISIONS.md`） |
| `[docs] ... 綁定的程式碼路徑不存在` | 重構或刪除了 `Scope Paths` 指向的檔案 | 更新該筆記的 `Scope Paths` 或淘汰過時筆記 |
