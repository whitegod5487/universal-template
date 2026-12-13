# Agent Notes Index —— 專案記憶索引（`universal-template`）

> **容量上限**：嚴格維持 `<= 80` 行；僅作為專案隱性陷阱與模組實務經驗之輕量索引（Tier 2）。

---

## 1. 記憶邊界與寫入／淘汰規則（Memory Hygiene）

| 文件位置 | 應該記錄什麼 | 不該記錄什麼 |
| :--- | :--- | :--- |
| [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) | 專案定位、明確 Non-Goals、Core Invariants、冷啟動動線 | 單一模組細節或暫時性 Bug |
| `docs/agent-notes/<topic>.md` | 跨會話易重複踩坑的環境限制、工具怪癖、隱性耦合 | 密鑰／Token／PII、正式 ADR、待辦清單 |
| [`DECISIONS.md`](../../DECISIONS.md) | 已拍板的架構決策（`ADR-xxx`）、暫定預設（`Dxx`）、安全豁免 | 臨時除錯過程或作業系統小技巧 |
| [`To Do List.md`](../../To%20Do%20List.md) / [`changelog.md`](../../changelog.md) | 待辦與已完成任務（`TD-XXX`）／已交付版本變更 | 尚未驗證的推測 |

- **每份主題筆記限制**：必須包含 `Scope Paths`（綁定 repo 內真實路徑）、`Last Verified`（`YYYY-MM-DD`，超過 90 天將由 `verify-docs.mjs` 報錯）與 `Capacity`（`<= 10` 條／`<= 150` 行）。
- **淘汰與晉升**：當問題已在程式碼／腳本內徹底根治時，應**立即刪除**該 Note；當經驗上升為全專案強制規格時，應晉升寫入 [`DECISIONS.md`](../../DECISIONS.md) 並移除原 Note。

---

## 2. 主題筆記索引表（按綁定路徑按需載入）

| 主題檔案 | 綁定路徑（`Scope Paths`） | 核心摘要 | 條目數 | 最後驗證 |
| :--- | :--- | :--- | :---: | :---: |
| [`worktree-and-platform.md`](worktree-and-platform.md) | `scripts/preflight-git.mjs`, `scripts/worktree-manager.mjs`, `docs/GITHUB_WORKFLOW.md` | Windows PowerShell 5.1 語法限制、`npm.ps1` 權限阻擋、Worktree 共用 `.git` 租約機制與 GitHub Branch Protection 平台差異 | 3 | `2026-12-14` |

---

## 3. 新增主題筆記流程

1. 複製 [`_template-note.md`](_template-note.md) 建立 `docs/agent-notes/<kebab-topic>.md`。
2. 設定真實存在的 `Scope Paths` 與當日 `Last Verified` 日期。
3. 於上方索引表登記新主題，並執行 `node scripts/verify-docs.mjs --max-stale-days 90` 確認通過。
