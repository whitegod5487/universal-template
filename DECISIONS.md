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

---

## 3. 安全審查例外與風險接受記錄（Security Waivers）

> 僅可記錄經 Developer 審閱並明確接受短期風險之 **B 級** 問題；**A 級（嚴重／高危）安全漏洞一律不可列入此表，必須即時修正**。

| 例外編號 | 對應 `TD-XXX` | 風險描述與範圍 | 緩解措施 | 批准人（Developer） | 到期／複檢日期 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| （暫無） | - | - | - | - | - |
