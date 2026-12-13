# SECURITY.md —— 安全審查政策與基準準則（`universal-template`）

> 本檔案定義 `universal-template` 之強制安全標準。所有程式碼、設定檔、相依套件、基礎設施與 CI/CD 變更，於**完成任務前（Gate 1 自審）**及**完成任務後（Gate 2 獨立安全審查員）**，均須逐項通過本檔規範。

---

## 1. 核心安全原則

1. **最小權限（Least Privilege）**：所有帳號、API token、CI workflow、資料庫連線與檔案權限一律僅授予完成職責所需之最低權限。
2. **預設拒絕（Default Deny）**：未驗證身份或未明確授權之請求一律拒絕（`401` / `403`）；功能停用或權限不足不可依賴前端隱藏按鈕作為唯一防線，必須以後端／服務端守衛為最終依據。
3. **縱深防禦（Defense in Depth）**：同時於邊界驗證、認證授權、商業邏輯、資料存取與輸出編碼設防。
4. **密鑰零信任（Zero-Trust Secrets）**：任何密碼、Token、私鑰、API Key、Webhook Secret 或真實個人資料，嚴禁硬編碼於程式碼、文件或測試 fixture，亦嚴禁進入 Git 歷史。
5. **證據可重現（Verifiable Evidence）**：安全審查不可憑記憶或猜測放行；每項結論必須對應實際檔案行號（`file:line`）或實際執行命令輸出。

---

## 2. 紅線檔案清單與洩漏應急機制

### 紅線檔案（永遠不可提交至 Git / GitHub）

| 類別 | 禁止提交項目 | 例外 / 正確做法 |
| :--- | :--- | :--- |
| 環境變數 | `.env`、`.env.local`、`.env.production`、`.env.*` | 僅可提交不含真實密鑰之 `.env.example` |
| 私鑰與憑證 | `*.key`、`*.pem`、`*.crt`、`*.csr`、`*.p12`、`*.pfx`、`id_rsa*` | 僅存放於受控密鑰庫或本機排除目錄 |
| 資料庫與運行資料 | `data/`、`backups/`、`*.db`、`*.db-wal`、`*.db-shm`、`*.sqlite*` | 僅保留匿名化／假資料 fixture 與 schema migration |
| 日誌與建置產物 | `*.log`、`dist/`、`build/`、`coverage/`、`node_modules/` | 透過 CI/CD 產出或本機生成 |
| 並發鎖與暫存檔 | `.agent-locks/`、`.worktree-env.json`、`$null`、IDE 個人設定 | 已由 `.gitignore` 排除 |

### 若誤將密鑰暫存或提交至 Git（應急處置）

1. **立即停止 Push**；若已 push 至遠端分支，**立刻視同該密鑰已經外洩**。
2. **先輪替／撤銷（Rotate & Revoke）** 所有受影響之密碼、API Key、憑證或 Token（不可只靠刪除 commit 充當未發生）。
3. 若僅存在於未 push 的本機 commit，於隔離分支重新修正歷史並核對 `git diff`；若已進入共用歷史，即時通知 Developer 處理歷史清理與密鑰輪替。

---

## 3. 雙階段安全審查架構

| 階段 | 執行時機 | 執行者 | 審查範圍 | 失敗處置 |
| :--- | :--- | :--- | :--- | :--- |
| **Gate 1：任務前哨自審** | 實作完成、準備開 PR / 送交審查前 | **實作 Agent 本人** | 本次分支所有 `git diff origin/main...HEAD`（若尚未綁定遠端 `origin` 則以本地 `main` 為基準）與未提交狀態 | 發現任何 **A 級**（或未豁免 **B 級**）問題必須即時修正，不得送審 |
| **Gate 2：獨立安全審查** | 任務完成並建立 PR 後 | **Independent Agent 1**（全新隔離上下文，不可為實作 Agent） | 完整 diff、受影響模組之呼叫鏈、設定檔、相依套件與 CI 變更 | 任何 A 級或無豁免 B 級問題一律回報 `BLOCK` 並退回修正 |

---

## 4. 七大安全審查領域檢查清單（Checklist）

審查時必須逐項核對以下七個領域（如某領域確實不涉及本次改動，須標註 `N/A — 說明原因`，不可略過不查）：

### 領域 1：密鑰、憑證與紅線檔案（Secrets & Red-Line Files）
- [ ] `git status --short` 與 `git diff` 內**零**紅線檔案（`.env`、`*.key`、`*.pem`、`*.db`、`*.log`、`data/`、`.agent-locks/`、`.worktree-env.json` 等）。
- [ ] 新增／修改程式碼內**零**硬編碼 API Key、JWT Secret、Session Secret、密碼、資料庫連線字串或 Bearer Token。
- [ ] 日誌輸出、錯誤堆疊（stack trace）、API 回應或文件範例中，已移除或脫敏真實憑證、Token、Cookie 與個人敏感資料（PII）。

#### 本機 Leader UI API Key 補充（`TD-014`）

> **`v0.4.1` 起 `TD-014` 模組已移除**；以下條目保留供歷史稽核，不再適用於現行倉庫。

- [ ] 僅接受環境變數（`LEADER_UI_API_KEY`／`--key-env`）或 `--key-stdin`；**禁止** `--api-key` 等命令列參數，避免 shell history 洩漏。
- [ ] API Key 不得寫入任何 repo 檔案、`.env`、`.worktree-env.json`、日誌、報告或 `changelog`；本 UI 不提供持久化。
- [ ] 所有 stdout／stderr／錯誤訊息必須經 `redactSecret` 與 `SafeWriter`，將 Key 與常見 Token 特徵替換為 `[REDACTED]`。
- [ ] 本機 UI 預設不連網、不開 TCP 埠；若未來引入外部 API，須另立 ADR、固定 HTTPS allowlist、`--allow-network` 明確啟用、測試禁用真實網路。
- [ ] 文件必須提醒截圖、終端 scrollback 與 shell history 仍屬人類操作風險，建議以密碼管理器注入環境變數。

#### 本機 Leader Web UI 補充（`TD-014` web variant）

> **`v0.4.1` 起 `TD-014` 模組已移除**；以下條目保留供歷史稽核，不再適用於現行倉庫。

- [ ] 僅綁定 `127.0.0.1`（禁止 `0.0.0.0`），啟動時產生一次性 session token；所有 `/api/*` 必須帶 `X-Session-Token`，且以 timing-safe 比較驗證。
- [ ] 僅接受 `Host`／`Origin` 為 `127.0.0.1`／`localhost`／`[::1]` 的請求；不送出 CORS 標頭；`GET /` 需 URL token。
- [ ] 回應須含 `Content-Security-Policy`（`default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'`）、`X-Content-Type-Options: nosniff`、`Referrer-Policy: no-referrer`、`Cache-Control: no-store`。
- [ ] 請求 body 上限 64KB；超過回 `413`；靜態資源不得包含 token；瀏覽器以 `textContent` 渲染，禁用 `innerHTML`。
- [ ] API Key 僅存在瀏覽器記憶體與單次請求 body；伺服器不落檔、不寫日誌、不回顯；回應一律經 `redactSecret`（含使用者貼進輸入框的密鑰）。
- [ ] 子程序（`worktree-manager status --json`）環境須經 `sanitizeChildEnv` 過濾 `_API_KEY`／`_TOKEN`／`_SECRET`／`PASSWORD`，禁止把 Key 傳入子程序。
- [ ] 啟動時輸出含一次性 session token 的 URL 屬必要 bootstrap 例外；僅限 stdout，不得寫入任何日誌檔；終端 scrollback 風險由文件提醒並於重啟時輪替 token。
- [ ] 預設不呼叫任何外部 API；若未來引入，須另立 ADR、HTTPS allowlist、`--allow-network` 明確啟用、測試禁用真實網路。

### 領域 2：身份驗證、工作階段與權限控制（AuthN / Session / AuthZ）
- [ ] 所有新增或修改之端點／指令／操作均明確套用認證檢查（未登入一律回 `401`，不洩漏內部狀態）。
- [ ] 明確實施角色與資源擁有權檢查（RBAC / ABAC / **IDOR 防護**：不可僅憑傳入 `id` 讀取或修改他人資源）。
- [ ] 不存在權限提升漏洞（例如低權限角色透過欄位注入如 `role`、`isAdmin`、mass assignment 提升權限）。
- [ ] 登入失敗鎖定／節流、密碼雜湊演算法（Argon2 / bcrypt / scrypt）及密碼／角色變更後之舊 Session 撤銷機制未被削弱。

### 領域 3：輸入驗證、注入防護與輸出編碼（Input Validation & Injection）
- [ ] 所有外部輸入（HTTP body / query / params、CLI 參數、環境變數、Webhook、上傳檔案）均經嚴格型別與邊界驗證（schema validation + 白名單）。
- [ ] **SQL 注入防護**：全部查詢使用參數化／prepared statements，禁止字串拼接 SQL 或未經白名單驗證之動態欄位／排序拼接。
- [ ] **命令注入防護**：禁止將未淨化外部輸入傳入 `exec` / `shell: true` / `PowerShell -Command` 字串拼接；改用參數陣列（`execFile` / `spawn` with `shell: false`）。
- [ ] **路徑穿越防護**：檔案讀寫／下載路徑使用 `path.resolve` 並驗證 `relative(baseDir, target)` 不含 `..` 且不逃逸至允許目錄之外，同時拒絕 null byte 與危險 symlink。
- [ ] **XSS / 模板注入防護**：嚴禁將未淨化使用者輸入放入 `dangerouslySetInnerHTML`、`innerHTML`、`eval`、`new Function` 或動態 HTML／SVG 拼接。
- [ ] **SSRF 防護**：若伺服器會依輸入 URL 發起外部連線，必須限制協議（僅 `https:`）、封鎖內網／loopback／link-local／metadata IP（如 `127.0.0.1`、`169.254.169.254`、`10.0.0.0/8`）及未受控重導向。

### 領域 4：資料完整性、併發安全與私隱（Data Integrity & Privacy）
- [ ] 多步驟狀態變更或金錢／庫存／額度扣減均包裹於資料庫交易（transaction）與必要鎖／樂觀併發控制內，防止 race condition 與重複執行（idempotency）。
- [ ] 資料庫 migration 具備向後相容與防誤刪機制，不於正式啟動流程植入預設弱密碼或測試資料。
- [ ] 對外錯誤訊息經過收斂，不向未授權使用者暴露 SQL 錯誤、檔案絕對路徑、內部網路拓撲或 stack trace。
- [ ] 敏感欄位（密碼雜湊、Token、身份證／聯絡／財務明細）不於未授權列表或公開匯出中曝光。

### 領域 5：傳輸安全、Web 防護與 API 邊界（Transport, Web & API Security）
- [ ] 正式環境強制 HTTPS / TLS，且禁用不安全弱加密或忽略憑證驗證（禁止 `NODE_TLS_REJECT_UNAUTHORIZED=0` 或 `rejectUnauthorized: false`）。
- [ ] Cookie 屬性正確設定：`HttpOnly`、`SameSite`（`Lax` / `Strict`）及正式環境 `Secure`。
- [ ] CORS 白名單收斂（禁止生產環境同時 `origin: *` 搭配 `credentials: true`），並具備 CSRF / `Origin` 驗證防護。
- [ ] 敏感操作（登入、重設密碼、匯出、大量寫入）設有 Rate Limiting 與 payload 大小上限。

### 領域 6：依賴套件與供應鏈安全（Dependencies & Supply Chain）
- [ ] 如有新增或升級第三方套件：已確認必要性、維護狀態與正確套件名稱（防 typosquatting），且 lockfile 一致。
- [ ] 已執行套件漏洞檢查（如 `npm audit` / `pip-audit` / `cargo audit` 或對應生態系工具），無未處理之 Critical/High 漏洞。
- [ ] 不引入未鎖定版本之外部 CDN script（或欠缺 SRI `integrity` 雜湊之第三方資源），亦不忽略 lockfile 驗證。

### 領域 7：GitHub、CI/CD 與部署安全（GitHub & Deployment Security）
- [ ] GitHub Actions workflow 使用最小權限 `permissions:`（避免寬鬆 `write-all`），第三方 Action 建議固定至完整 commit SHA。
- [ ] 嚴禁於 `pull_request_target` 觸發流程中 checkout 並執行來自 fork PR 的未受信任程式碼。
- [ ] Secrets 僅透過 GitHub Secrets／環境變數注入，嚴禁直接將 `${{ github.event... }}`（如 PR title、comment body）直接拼接進 `run:` shell 指令（防 GitHub Actions Script Injection）。
- [ ] 未停用或繞過 Branch Protection、安全掃描或測試檢查。

---

## 5. 問題嚴重度分級與 Merge 阻斷政策

嚴重度直接對應 [`To Do List.md`](To%20Do%20List.md) 之優先級分級（**A → B → C → D → E**）：

| 安全嚴重度 | 對應待辦級別 | 定義與範例 | Merge 政策 |
| :--- | :---: | :--- | :--- |
| **Critical / High（嚴重／高危）** | **A 級** | 密鑰外洩、認證繞過、越權存取（IDOR/RBAC 漏洞）、SQL／命令／XSS 注入、路徑穿越、RCE、嚴重資料損毀風險 | **硬性阻斷（HARD BLOCK）**：無論 Gate 1 或 Gate 2 發現，必須修正並通過複審後方可繼續，不可豁免 |
| **Medium（中危）** | **B 級** | 缺少 Rate Limit、弱 Cookie／CORS 設定、過度暴露內部錯誤細節、中危依賴漏洞、缺少重要稽核記錄 | **預設阻斷（BLOCK）**：原則上於本 PR 修復；僅當 Developer 親自評估確認風險可控並於 [`DECISIONS.md`](DECISIONS.md) 簽核 Waiver 且於 [`To Do List.md`](To%20Do%20List.md) 建 `TD-XXX` 追蹤時方可放行 |
| **Low / Hardening（低危／加固建議）** | **C / D / E 級** | 安全標頭微調、額外防禦性斷言、過期依賴整理、代碼可讀性加固 | **不阻斷 Merge（可追蹤放行）**：記錄為 `TD-XXX` 寫入 [`To Do List.md`](To%20Do%20List.md) 對應級別，由審查與 Developer 決定即場修或排期處理 |

---

## 6. 標準安全審查報告範本（Standard Security Review Report）

```markdown
### 安全審查報告（Gate 1 自審 / Gate 2 Independent Agent 1）
- **審查階段**：[Gate 1 任務前哨自審 | Gate 2 獨立安全審查]
- **目標分支 / Commit**：`<branch-name>` @ `<short-sha>`
- **比對基準**：`origin/main...HEAD`（若尚未綁定遠端 `origin` 則以本地 `main` 為基準）
- **已核對領域**：
  - [x] 領域 1：密鑰與紅線檔案
  - [x] 領域 2：認證、工作階段與授權
  - [x] 領域 3：輸入驗證與注入防護
  - [x] 領域 4：資料完整性與私隱
  - [x] 領域 5：傳輸、Web 與 API 安全
  - [x] 領域 6：依賴與供應鏈安全（若無依賴變更寫 N/A）
  - [x] 領域 7：GitHub、CI/CD 與部署安全（若無 CI/部署變更寫 N/A）
- **實測安全檢查指令與結果**：
  - `<指令與真實輸出，如無可執行項目請註明原因>`
- **發現問題清單**：
  | 編號 | 級別 (A-E) | 檔案位置 (`file:line`) | 問題描述與影響 | 處置狀態 |
  | :--- | :---: | :--- | :--- | :--- |
  | (無 / SEC-1) | - | - | - | - |
- **審查結論**：`APPROVE` / `BLOCK`
- **結論依據**：<簡述為何安全放行或阻斷原因>
```
