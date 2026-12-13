# `TD-014` Plan — Leader UI（零依賴本機 TUI，Developer 輸入／Leader 輸出／API Key 安全輸入）

> 對應待辦：[`To Do List.md`](../To%20Do%20List.md) — `TD-014`
> 目標分支：`feat/td-014-leader-ui`
> 前置：`TD-006`（Leader 單一互動介面）、`TD-008`（審查協議加固）
> **狀態：已廢止（`v0.4.1` 依 `TD-015` 移除 `TD-014` 模組；本檔保留供歷史稽核）。**

## 1. 目標與非目標

### 1.1 目標

1. 提供 Developer 的本機輸入介面：自然語言需求、`/status`、`/help`、`/quit`。
2. 提供 Leader 的固定輸出：里程碑摘要六欄位（狀態／任務／決策／風險／Gate 2-3／下一步）。
3. API Key 僅接受環境變數、`--prompt-key`（TTY 隱藏輸入）或 `--key-stdin`；禁止命令列參數、禁止落檔、輸出全程脫敏。
4. 維持零第三方依賴；TUI 版不開 TCP 埠、不常駐、預設不連網；Web 變體為 opt-in 本機 localhost 例外（見 §8 與 `ADR-007`）。

### 1.2 非目標

1. 不呼叫任何外部 LLM API（`MVP` 無網路）。
2. 不取代 Gate 1／Gate 2／Gate 3，不自動 Merge。
3. TUI 版不提供 Web UI；Web 變體僅限 §8 的 opt-in 本機模式，且不取代 Gate 1／Gate 2／Gate 3。
4. 不持久化 API Key（無 OS keychain、無 `.env` 寫入）。

## 2. Owned Paths

| 檔案 | 動作 |
| :--- | :--- |
| `scripts/leader-ui.mjs` | 新增（零依賴 TUI） |
| `tests/leader-ui.test.mjs` | 新增（單元＋CLI e2e） |
| `scripts/leader-ui-web.mjs` | 新增（零依賴本機 Web UI，`v0.3.9` 變體） |
| `tests/leader-ui-web.test.mjs` | 新增（Web UI 單元＋整合測試） |
| `plans/08-td-014-leader-ui-plan.md` | 新增（本檔） |
| `plans/00-handoff-index.md` | 修改（登記 `08`／`TD-014`，避免孤兒計畫） |
| `README.md` | 修改（檔案導覽與用法） |
| `DECISIONS.md` | 修改（`ADR-006`） |
| `SECURITY.md` | 修改（本機 UI 密鑰政策） |
| `.github/workflows/ci.yml` | 修改（納入新測試） |
| `changelog.md` | Gate 3 後補（本次不改；僅 Leader 於批准後新增頂部條目） |
| `To Do List.md` | 修改（登錄／歸檔） |

## 3. 威脅模型（API Key）

| 風險 | 緩解 |
| :--- | :--- |
| 命令列參數進入 shell history | 明文禁止 `--api-key`，exit 2；只允許環境變數或 stdin |
| 日誌／錯誤訊息洩漏 | 集中 `redactSecret`＋`SafeWriter`；錯誤訊息不含原值 |
| 寫入 repo／`.env`／`.worktree-env.json` | 不提供持久化 API；不寫任何檔案 |
| `--json` 或報告洩漏 | 輸出全部經過 redaction；報告驗證拒絕超長行與 `diff --git` |
| 截圖／scrollback | 文件警告；不 echo stdin key；建議使用密碼管理器注入 |
| 提示注入 | Leader 輸出與輸入皆視為純文字，不 `eval`、不執行指令 |
| 網路外洩 | TUI 版不連網；Web 變體僅監聽 `127.0.0.1`，不呼叫外部 API |
| localhost 埠掃描／未授權存取 | Web 變體僅綁 `127.0.0.1`、一次性 session token（timing-safe）、`Host`／`Origin` 白名單 |
| CSRF／DNS rebinding | 無 CORS 標頭；`Origin` 檢查；`/api/*` 一律要求 `X-Session-Token` |
| 瀏覽器 XSS／注入 | CSP `default-src 'none'`；`textContent` 渲染；token 於 HTML 轉義；body 上限 64KB |
| Token 經 URL 洩漏 | `Referrer-Policy: no-referrer`、`Cache-Control: no-store`；文件提醒勿分享含 token URL |

## 4. 互動契約

| 指令／參數 | 行為 | 副作用 |
| :--- | :--- | :--- |
| `node scripts/leader-ui.mjs` | TTY REPL；`/help`、`/status`、`/quit` | 無 |
| `--once --input <file\|->` | 單次輸入並輸出 Leader 模板 | 無 |
| `--status` | 讀取 `worktree-manager status --json` 並摘要 | 唯讀 |
| `--report <file>` | 驗證 Leader 報告六欄位與長度 | 唯讀 |
| `--dry-run <action>` | 印出 `worktree-manager` 命令，不執行 | 無 |
| `--key-env <NAME>` | 指定 API Key 環境變數名稱（`A-Z0-9_`） | 無 |
| `--key-stdin` | 從 stdin 讀取一行 Key | 無 |
| `--prompt-key` | 啟動時以隱藏輸入讀取 Key（需 TTY；不與 `--status`／`--report`／`--dry-run`／`--key-stdin`／`--input -` 併用） | 無 |
| `--api-key` | 拒絕（exit 2） | 無 |

## 5. 驗收準則

1. `--help` 顯示用法與 API Key 安全提醒。
2. `--api-key <value>` exit 2，且 stdout／stderr 不含該值。
3. `LEADER_UI_API_KEY`、`--prompt-key`（TTY 隱藏輸入）或 `--key-stdin` 可用；`--key-env` 名稱非法時拒絕；`--prompt-key` 非 TTY 時 exit 2。
4. 輸出中的 Key 與常見 Token 特徵一律 `[REDACTED]`。
5. `--report` 缺欄位／含 `diff --git`／超長行時 exit 1。
6. `--dry-run` 只印命令，不建立租約。
7. 無新增第三方依賴、無外部網路呼叫、無檔案持久化。
8. Web 變體：`GET /` 無 token 回 401；`/api/*` 無 `X-Session-Token` 回 401；`Host`／`Origin` 非本機回 403；body > 64KB 回 413；格式錯誤回固定 `invalid json`。
9. `node --test`、`verify-docs --strict`、`ci-guard`、`verify-scope` 全數通過。

## 6. 安全與 Gate 2 重點

- Agent 1：Key 是否可能經 argv／日誌／檔案洩漏；redaction 是否可被繞過；是否有網路呼叫。
- Agent 2：CLI exit code、跨平台（Windows `cmd.exe`）、測試隔離、無殘留鎖檔。
- Agent 3：是否只做 TD-014 範圍、未改寫 Gate 1-3、未把 UI 當成自動 Merge 工具。
- Web 變體追加：localhost 綁定與 token 是否無法繞過；是否存在未授權端點；CSP／`textContent`／body 上限是否落實；是否錯誤地引入第三方依賴或外部呼叫。

## 7. 已知限制

- 支援 `--prompt-key` 隱藏 TTY 輸入；亦可用環境變數或 `--key-stdin`（後者請注意 cmd.exe 回顯）。
- 無持久化 Key；每次啟動重新注入。
- 無外部 LLM 呼叫；Leader 輸出為規則式模板，待未來 TD 擴充。
- 終端 scrollback 無法清除，文件已提醒。
- Web 變體須手動啟動且終端保持開啟；含 token 的 URL 等同授權憑證，洩漏即需重啟輪替。
- Web 變體未提供多使用者、持久化或遠端存取能力；`/app.js`、`/style.css` 為公開靜態資源（不含 token 或密鑰）。
- `/api/report` 目前僅作為受 token 保護的 API 契約，前端未提供入口，屬 D 級殘項。
- `v0.3.9` changelog、`To Do List.md`（TD-014 v0.3.9 註記）與 `plans/00-handoff-index.md` 狀態更新，於 Gate 3 批准後由 Leader 於收尾 commit 補上；本 PR 不含，避免「文件先寫完成」。

---

## 8. Web UI 變體（`v0.3.9`；對映 `ADR-007`）

> 定位：TUI 的**可選**瀏覽器前端。`scripts/leader-ui.mjs` 契約不變，Web 版僅新增 `scripts/leader-ui-web.mjs`，未手動啟動時不存在任何監聽埠。

### 8.1 啟動與參數

| 指令 | 行為 | 副作用 |
| :--- | :--- | :--- |
| `node scripts/leader-ui-web.mjs` | 綁定 `127.0.0.1:4317`，印出含一次性 token 的 URL | 本機監聽直到 `Ctrl+C`／`SIGTERM` |
| `--port <0-65535>` | 指定埠（`0` 由系統分配）；非法值 exit 2 | 無 |
| `--open` | 以系統預設瀏覽器開啟該 URL | 無 |
| `--help` | 顯示用法與安全提醒 | 無 |

### 8.2 端點契約

| 端點 | 方法 | 驗證 | 說明 |
| :--- | :--- | :--- | :--- |
| `/` | GET | URL `?token=` | 回傳內嵌 UI 的 HTML（含 CSP） |
| `/app.js`、`/style.css` | GET | 無（內容不含 token） | 靜態資源 |
| `/api/status` | GET | `X-Session-Token` | `worktree-manager status --json` 摘要（唯讀） |
| `/api/leader` | POST | `X-Session-Token` | `{input,key}` → 六欄位模板；`key` 僅用於輸出脫敏 |
| `/api/report` | POST | `X-Session-Token` | `{report}` → 報告驗證結果 |

### 8.3 安全控制

1. 僅綁 `127.0.0.1`；`Host`／`Origin` 白名單；不送 CORS 標頭。
2. 一次性 session token（`crypto.randomBytes(24)`），timing-safe 比較；token 於 HTML 經轉義。
3. CSP `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'`，並附 `nosniff`、`no-referrer`、`no-store`。
4. JSON body 上限 64KB，超出回 `413`；格式錯誤回固定 `invalid json`，不回顯請求原文。
5. 瀏覽器以 `textContent` 渲染，禁用 `innerHTML`；API Key 僅存在頁面記憶體與單次請求。
6. 不呼叫外部 API、不落檔、不寫日誌；錯誤訊息與輸入皆經 `redactSecret`。
7. 子程序環境經 `sanitizeChildEnv` 過濾金鑰類變數（與 TUI 版一致）；API Key 不傳入 `worktree-manager` 子程序。

### 8.4 驗收

- `node --test tests/leader-ui-web.test.mjs` 全數通過（token 閘門、非本機 Host/Origin 403、CSP 覆蓋、413、JSON 錯誤脫敏、輸入密鑰脫敏、子程序環境過濾、token 轉義、埠驗證、空 token 拒絕）。
- 驗收條件（尚未自動化）：CLI 啟動後可以瀏覽器完成「Developer 輸入 → Leader 輸出」，`Ctrl+C` 可正常關閉；`--open` 開窗需人工確認。
- `ci-guard`、`verify-docs --strict`、`verify-scope` 通過；`git diff --check` 無空白錯誤。
