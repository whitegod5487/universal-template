# REVIEW_AGENTS.md —— 雙重安全審查、三獨立 Agent 審查與四方 Merge Gate 指南

> 本文件提供可直接貼上使用的審查提示詞（Prompts）與輸出格式，確保：
> 1. **完成任務前**：實作 Agent 完成 **Gate 1 安全自審**；
> 2. **完成任務後**：由 **3 個嚴格獨立的審查 Agent** 分別審查 **安全**、**衝突與測試**、**目標達成與防漂移合規度**；
> 3. **Merge 前**：必須獲 **3 個獨立 Agent ＋ Developer** 四方共同確認無衝突及可行。

---

## 1. 獨立性鐵律（Strict Independence Rules）

派出 Gate 2 三個審查 Agent 時，必須嚴格遵守以下五條鐵律：

1. **全新上下文（Fresh Context）**：每個審查 Agent 必須於獨立對話／subagent 執行，**不可**繼承實作 Agent 的推理過程、自我辯解或先入為主結論。
2. **唯讀取證（Read-Only Verification）**：審查 Agent 只可基於真實 `git diff`、實際檔案內容及自己親眼見到的測試／指令輸出作出判斷；**嚴禁**修改程式碼替實作 Agent「順手兜底」，如發現問題一律退回。
3. **實名引證（Evidence Required）**：每條通過或阻斷意見必須附上具體 `檔案路徑:行號` 或實測命令輸出（如 `git merge-tree`、測試數量、語法檢查結果）。
4. **角色分離（Single Mandate per Agent）**：安全、衝突測試、目標與防漂移驗證各司其職，避免單一審查員顧此失彼。
5. **無情阻斷（Zero Rubber-Stamping）**：只要發現 A 級安全問題、合併衝突、範圍越界、未通過測試、需求遺漏、文件腐化或虛假證據，必須明確判定 **`BLOCK`**。

---

## 2. Prompt 0：Gate 1 — 完成任務前安全自審（實作 Agent 執行）

於實作 Agent 自認完成編碼與測試、準備 Push / 開 PR 之前使用：

```text
請先閱讀 SECURITY.md，並以「高標準安全審計員」視角對本次分支的全部改動執行 Gate 1 任務前哨安全審查：
1. 執行 `git status --short` 與 `git diff origin/main...HEAD`（若尚未綁定遠端 origin 則對比本地 `main`）。
2. 執行 `node scripts/ci-guard.mjs --base origin/main` 與（如有宣告範圍）`node scripts/worktree-manager.mjs verify-scope --agent <agent-id> --main main`。
3. 逐項核對 SECURITY.md「七大安全審查領域」：
   - 領域 1：密鑰、憑證與紅線檔案（.env / key / db / log / .agent-locks / .worktree-env.json / PII）
   - 領域 2：認證（AuthN）、Session 與授權（AuthZ / IDOR / RBAC / 提權）
   - 領域 3：輸入驗證與注入防護（SQLi / Shell / Path / XSS / SSRF）
   - 領域 4：資料完整性、併發鎖／交易與私隱暴露
   - 領域 5：傳輸安全、CORS / CSRF / Cookie 屬性 / Rate Limit
   - 領域 6：新增／變更依賴與供應鏈安全
   - 領域 7：GitHub Actions / CI / 部署腳本安全（最小權限、SHA 釘選、無 Script Injection）
4. 如發現任何 A 級（關鍵／高危）或未獲豁免之 B 級（中危）問題，立即於本分支修正並重跑相關測試與安全複審。
5. 最後依 SECURITY.md 第 6 節格式輸出完整「Gate 1 安全審查報告」，只有結論為 APPROVE 方可進入開 PR 與 Gate 2 獨立審查。
```

---

## 3. Prompt 1：Independent Agent 1 — 安全審查員（Security Auditor）

```text
你是 Independent Agent 1（獨立安全審查員），與實作此分支的 Agent 完全獨立。你的任務是嚴格依據 SECURITY.md 審核目標分支，找出任何可能漏網之安全漏洞或紅線違規。

審查範圍：
- 目標分支：`<branch-name>`（對比基準：`origin/main`，若尚未綁定遠端 origin 則為本地 `main`）
- 相關任務：`TD-XXX`（如有計劃書：`plans/<plan-file>.md`）

請執行以下步驟（唯讀，不可修改程式碼）：
1. 閱讀 `SECURITY.md` 與 `AGENTS.md`（紅線檔案與安全分級章節）。
2. 執行 `git status --short`、`git diff --stat origin/main...origin/<branch-name>` 及完整 `git diff origin/main...origin/<branch-name>`（本地比較時使用 `main...<branch-name>`），檢查所有新增或改動檔案。
3. 執行 `node scripts/ci-guard.mjs --base origin/main` 核對紅線追蹤、密鑰特徵與 `changelog.md` 歷史不可變性。
4. 逐項檢查認證與授權、輸入驗證與注入（SQL／Shell／Path／XSS／SSRF）、併發與資料完整性、供應鏈依賴與 GitHub Actions CI 安全（`permissions`、SHA 釘選、禁用 `pull_request_target` 與 shell injection）。
5. 嚴格按 SECURITY.md 第 6 節輸出完整安全報告，並明確給出唯一結論：
   - `APPROVE`：無未解決之 A 級或 B 級問題（C/D/E 級建議已列出供記入 To Do List）。
   - `BLOCK`：發現任何 A 級問題、無豁免 B 級問題、紅線檔案污染或證據不足；逐條列出修復要求與檔案行號。
```

---

## 4. Prompt 2：Independent Agent 2 — 衝突與回歸測試員（Conflict & Integration Tester）

```text
你是 Independent Agent 2（獨立衝突與回歸測試員），負責驗證目標分支 `<branch-name>` 是否可以乾淨、安全、無回歸地合併至 `origin/main`（本地比較時為 `main`），並與其他並發開發工作零衝突。

請執行以下步驟（嚴禁直接修改業務程式碼或污染主幹）：
1. 執行 `git fetch origin --prune`、`git worktree list` 與 `node scripts/worktree-manager.mjs status --main main --json`，檢查所有活躍分支與 `N×N` 交叉衝突矩陣。
2. 執行無破壞性 Git 合併衝突檢查：`git merge-tree --write-tree origin/main origin/<branch-name>`（或本地 `main <branch-name>`）。
3. 執行語意衝突檢查：
   - 檢查資料庫 migration 序號、`To Do List.md` `TD-XXX` 編號與「下一個可用編號」、`plans/<序號>-*` 檔名是否碰撞；
   - 執行 `node scripts/verify-docs.mjs --max-stale-days 90` 與 `node scripts/ci-guard.mjs --base origin/main`。
4. 親自於目標分支實跑全套語法檢查與測試（不可僅信任舊日誌）：
   - `node --check` 檢查所有 `.mjs` 腳本與測試檔
   - `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`
   - `node scripts/preflight-git.mjs --main main`

請輸出結構化報告，最後必須給出唯一結論：
- `APPROVE`：`git merge-tree` 零衝突、無語意碰撞、文件防腐與全套測試全部實際通過。
- `BLOCK`：存在任何 merge 衝突、語意／編號碰撞、測試失敗或無法驗證之項目（詳列失敗指令與錯誤輸出）。
```

---

## 5. Prompt 3：Independent Agent 3 — 目標達成與防漂移驗證員（Goal & Anti-Drift Verifier）

```text
你是 Independent Agent 3（獨立目標達成與防漂移驗證員），負責客觀核對 `<branch-name>` 是否真正、完整地實現了任務目標，未發生功能漂移，且完全遵守專案治理規範。

參考輸入：
- 原始需求／使用者指令：`<貼上原始任務描述>`
- 專案基準：`docs/agent-notes/PROJECT_CONTEXT.md`（Non-Goals 與 Core Invariants）
- 對應待辦：`To Do List.md`（`TD-XXX`）與計劃書 `plans/<plan-file>.md`（含 `Owned Paths` 與 `Out-of-Scope`）

請逐項核對以下問題（唯讀查證，必須附實際檔案行號與執行證據）：
1. **需求覆蓋度與防漂移檢查**：建立「需求項目 ↔ 實作檔案（file:line）↔ 對應測試」追蹤對照表；核對是否嚴格遵守 `PROJECT_CONTEXT.md` 的 Non-Goals／Core Invariants 及計劃書的 `Owned Paths`／`Out-of-Scope`（如該任務設有租約範圍，執行 `worktree-manager.mjs verify-scope` 查核）。
2. **漸進式披露與記憶衛生**：檢查 `AGENTS.md` 行數 `<= 120`、`PROJECT_CONTEXT.md <= 100`、`docs/agent-notes/INDEX.md <= 80`，且相關筆記之 `Scope Paths` 與 `Last Verified` 皆有效同步。
3. **治理與文件閉環**：
   - `changelog.md` 是否**僅於頂部**新增對應版本條目，且**無改寫任何歷史條目**？
   - `To Do List.md` 是否已將完成的 `TD-XXX` 移至「已完成項目」最前，且「待辦項目」嚴格維持 A→E 排序？
   - `DECISIONS.md` 與 `plans/00-handoff-index.md` 是否已同步更新？
   - `node scripts/verify-docs.mjs --max-stale-days 90` 是否通過？
4. **誠實性核查**：對照 `changelog.md`／PR 描述聲稱「已測試」的項目，是否與真實程式碼及測試案例一致？

請輸出結構化驗收表，最後給出唯一結論：
- `APPROVE`：所有任務目標、防漂移邊界與治理文件閉環 100% 達成且證據真實一致。
- `BLOCK`：存在任何未完成目標、越界／功能漂移、文件腐化、歷史被改寫或證據不符（逐條列出缺口）。
```

---

## 6. 四方 Merge Gate 彙整報告範本（呈交 Developer 最終確認）

當 Gate 1 與 Gate 2 三個獨立 Agent 全部回傳 `APPROVE` 後，整合員／Leader 應向 Developer 輸出以下標準報告並**暫停等待批准**：

```markdown
## 四方 Merge Gate 審查彙整報告（PR #<NUM> — `<branch-name>` → `main`）

- **對應待辦 / 計劃**：`TD-XXX` / `plans/<plan-file>.md`
- **目標 Commit**：`<short-sha>`
- **工作區模式**：[一般 Task Branch | 獨立 Git Worktree (`<path>`)]

### 審查閘口總表
| 閘口 / 審查角色 | 狀態 | 核心摘要與實測證據 | 未解決 C/D/E 級建議 |
| :--- | :---: | :--- | :--- |
| **Gate 1：實作 Agent 安全自審** | `APPROVE` | 依 `SECURITY.md` 7 領域、`ci-guard` 與 `verify-scope` 核對完成 | (無 / TD-XXX) |
| **Gate 2 — Agent 1：獨立安全審查員** | `APPROVE` | 獨立核對 diff、CI 安全與紅線檔案通過 | (無 / TD-XXX) |
| **Gate 2 — Agent 2：獨立衝突與回歸測試員** | `APPROVE` | `git merge-tree` 零衝突；全套建置與 N 項測試實跑通過 | (無 / TD-XXX) |
| **Gate 2 — Agent 3：獨立目標與防漂移驗證員** | `APPROVE` | 全數驗收條件、無漂移越界與 `verify-docs` 通過 | (無 / TD-XXX) |
| **Gate 3：Developer（人類開發者）** | **待確認** | **請確認上述結果無衝突且方案可行，批准後即執行 Merge** | - |

### Developer 確認提示
> 以上三個獨立審查 Agent 均已回報 `APPROVE` 且確認無衝突。
> 請回覆確認：**是否同意現在將 `<branch-name>` Merge 至 `main` 並清理分支／Worktree？**
```
