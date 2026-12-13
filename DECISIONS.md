# DECISIONS —— 架構決定、開發預設與安全例外記錄（`universal-template`）

> 本文件追蹤三類關鍵記錄：
> 1. **未確認預設（`Dxx`）**：開發期間暫定但上線／正式發佈前須由產品負責人或 Developer 拍板的行為。
> 2. **已確認架構決定（`ADR-xxx`）**：技術選型、安全邊界、資料模型與可回滾策略。
> 3. **安全審查例外（`SEC-WAIVER-xxx`）**：僅適用於經 Developer 明確批准暫緩處理之 **B 級** 安全項目（**A 級安全問題嚴禁豁免**）。

---

## 1. 未確認預設（D = 開發預設，上線前須確認）

| 編號 | 主題 | 本版預設做法 | 上線前需確認項目／現況 |
| :--- | :--- | :--- | :--- |
| D01 | Agent 工作租約預設逾期時間（TTL） | `scripts/preflight-git.mjs` 預設 TTL 為 `4` 小時，逾時租約標記為過期提示（`staleLeases`），可由 `worktree-manager.mjs gc` 清理失效租約。 | 已於 `TD-001` 確認為暫定預設，後續可依多 Agent 任務平均時長調整。 |
| D02 | Agent Note 主題筆記驗證有效期 | `scripts/verify-docs.mjs` 預設 `--max-stale-days` 為 `90` 天，超過即視為陳舊待複驗並於 CI 阻斷。 | 已於 `TD-002` 設為預設 `90` 天，可依團隊節奏調整 CI 參數。 |

---

## 2. 已確認架構與產品決定（ADR）

| 編號 | 日期 | 主題 | 決定與理由 | 替代方案／已知風險／回滾方式 |
| :--- | :--- | :--- | :--- | :--- |
| ADR-001 | 2026-12-13 | 多 Agent 協作與四方 Merge Gate | 強制於任務前開 Branch，遇並發改動自動開 Worktree；完成前後設雙重安全審查，並須經 3 個獨立 Agent ＋ Developer 確認後方可 Merge。 | 雖增加審查步驟，但可根絕主幹污染、並發覆寫與未經審查合併。 |
| ADR-002 | 2026-12-13 | `TD-001` 專案實體化與零依賴 Node.js 跨平台驗證基線 | 將 `universal-template` 全庫佔位符實體化（主分支 `main`），並採用 Node.js 內建 `node --check` 與 `node --test` 建立零第三方依賴基線測試，規避 Windows PowerShell ExecutionPolicy 對 `npm.ps1` 之限制。 | 零供應鏈依賴且於 Windows／Linux 均可直接執行；若日後引入 TypeScript 或外部工具，可再擴充對應檢查指令。 |
| ADR-003 | 2026-12-13 | `AGENTS.md` 三層漸進式披露與防漂移專案記憶架構 | 將 `AGENTS.md` 精簡為 `<= 120` 行 Tier 0 路由憲章，詳細規範下放至 Tier 1 手冊；並建立 `docs/agent-notes/PROJECT_CONTEXT.md`（Non-Goals 與 Core Invariants）及綁定 `Scope Paths`／`Last Verified` 的主題記憶，以 `verify-docs.mjs` 自動守護容量與新鮮度。 | 若過期天數設太短會增加維護成本，故預設 90 天；回滾僅需調整 `verify-docs.mjs` 檢查上限或回復單一檔案架構。 |
| ADR-004 | 2026-12-13 | Leader-Worker 多 Worktree 編排、`ownedPaths` 範圍守衛與 CI 防腐自動化 | 主工作區固定由 Leader 保持乾淨 `main` 控制平面，Worker 全數於獨立 Worktree（具專屬 Slot 與連接埠偏移 `.worktree-env.json`）並行開發；透過 `worktree-manager.mjs` 實作 `brief`/`checkpoint`/`verify-scope`/`status`（含 `N×N` `git merge-tree` 衝突矩陣），並以最小權限＋SHA 釘選的 `.github/workflows/ci.yml` 與 `ci-guard.mjs` 強制把關。 | 全套為零依賴 CLI，不引入守護程序風險；若需暫停範圍強制卡控可不傳 `--paths`，回滾可直接移除 CI workflow 與新腳本。 |
| ADR-005 | 2026-12-13 | Leader 作為 Developer 單一互動介面與 Gate 2 自動調度協議（`TD-006`） | Developer 只與 Leader 互動；Leader 禁止撰寫業務碼；所有任務以 Cut & Dispatch 契約派工；Worker 完成 Gate 1＋`verify-scope` 後由 Leader／Review Dispatcher 自動派三個全新上下文獨立審查員；三份 `APPROVE` 後才呈交 Gate 3，Developer 保留最終 Merge 權。 | 降低 Developer 認知負擔、避免多 Agent 範圍重疊並確保實作與審查自動銜接；風險為 Leader 成為瓶頸、彙報過度壓縮與 Dispatcher 界線模糊，以固定模板、三份獨立報告與 Gate 3 人類批准緩解。回滾僅需反轉本 ADR 與相關手冊段落，無資料遷移。 |
| ADR-006 | 2026-12-14 | Leader UI 採零依賴本機 TUI 與 session-only API Key（`TD-014`） | 以 Node 內建 `readline`／`child_process` 實作本機 TUI；Developer 輸入、Leader 以固定六欄位模板輸出；API Key 僅接受環境變數或 `--key-stdin`，禁止命令列參數、禁止落檔、輸出全程脫敏；預設不連網、不開 TCP 埠、不常駐。 | 符合零依賴與無守護程序不變量；避免 Web UI 的 CSRF／XSS／埠掃描面；限制為無持久化 Key、無外部 LLM 呼叫、無隱藏 TTY 輸入。若未來需 Web UI 或外部 API，須另立 ADR 並重新安全審查。 |
| ADR-007 | 2026-12-14 | Leader Web UI 採 opt-in 本機 localhost 服務（`TD-014` web variant） | 以 Node 內建 `http` 提供僅綁 `127.0.0.1` 的瀏覽器介面；啟動時產生一次性 session token，所有 API 需 `X-Session-Token`；檢查 Host/Origin、CSP、body 上限、無 CORS；API Key 僅存在瀏覽器記憶體與單次請求，不落檔、不記日誌；預設不呼叫外部 API。 | 這是對 ADR-006「不開 TCP 埠」的**明示例外**，僅在手動啟動 `leader-ui-web.mjs` 時生效；風險為 localhost 服務、CSRF／埠掃描與瀏覽器 XSS，以 token、Host/Origin、CSP、`textContent`、body 上限與預設不連外緩解。回滾：移除 web script／測試與本 ADR，不影響 CLI TUI。並更正 ADR-006 限制欄：`v0.3.8` 已補 `--prompt-key` 隱藏 TTY 輸入。 |

> `TD-014` 已於 `v0.4.1` 移除（`TD-015`）；`ADR-006`／`ADR-007` 保留作為歷史決策紀錄，相關模組與本機 UI 不再提供。

### ADR-005 決策明細（`TD-006` / D1–D8）

| 編號 | 決策點 | 最終選項 |
| :--- | :--- | :--- |
| D1 | 計畫序號 | 使用 [`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)；`03` 為 TD-005 計畫檔（`plans/03-td-005-pr-title-convention-plan.md`，已隨 `v0.2.1` 合併）。 |
| D2 | 是否新增 CLI 產生派工包 | 本計畫維持 docs-only；以標準模板＋`status --json`＋既有 `verify-scope` 落地，不新增 `scripts/` 或測試。 |
| D3 | 是否由腳本直接 spawn 三個審查 Agent | 否；定義為 Leader／Dispatcher 依標準派工包自動調度，由 Agent 平台建立三個全新上下文。 |
| D4 | Agent-to-Agent 接力由誰建立子租約 | 只有 Leader 可建立；Worker 僅能提出 `Relay Request`。 |
| D5 | Gate 2 `BLOCK` 重審範圍與上限 | `BLOCK` 後三位審查員對最終狀態全部重審，最多三次；縮減重審僅限 Developer 書面批准，工件須含批准人／時間／受影響角色／理由／`reviewed_sha`，於審查前建立且禁事後補記，並記錄於 Gate 3 報告與本檔，附 repo 內 PR／Issue／commit 連結（禁外部 URL）；`SECURITY` 類 finding 一律三方全量重審，不得縮減。 |
| D6 | 版本與合併順序 | 假設 TD-005 先合併（`v0.2.1`），TD-006 使用 `v0.3.0`；若 TD-006 先合併，TD-005 需改為 `v0.3.1` 並重編計畫序號（已落實：TD-005 於 `1c706c9`／`v0.2.1` 先合併）。 |
| D7 | 是否同步修改 `docs/GITHUB_WORKFLOW.md` 與 PR 範本 | TD-005 已合併，Leader 可另開 docs 任務處理（維持本任務不改 `docs/GITHUB_WORKFLOW.md`）。 |
| D8 | 是否新增 `docs/agent-notes/leader-orchestration.md` | 不新增；Tier 1 手冊為單一真相，避免重複與記憶漂移。 |

> 上述決策已同步至 [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)、[`AGENTS.md`](AGENTS.md) 與 [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)。

---

## 3. 安全審查例外與風險接受記錄（Security Waivers）

> 僅可記錄經 Developer 審閱並明確接受短期風險之 **B 級** 問題；**A 級（嚴重／高危）安全漏洞一律不可列入此表，必須即時修正**。

| 例外編號 | 對應 `TD-XXX` | 風險描述與範圍 | 緩解措施 | 批准人（Developer） | 到期／複檢日期 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| （暫無） | - | - | - | - | - |
