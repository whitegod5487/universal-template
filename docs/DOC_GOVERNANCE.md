# DOC_GOVERNANCE.md —— 文檔漸進式披露與防腐化治理手冊

> 本手冊定義 `universal-template` 的**單一真相邊界（Single Source of Truth）**、文件容量預算與自動化防腐化檢查規則（由 [`../scripts/verify-docs.mjs`](../scripts/verify-docs.mjs) 與 CI 強制執行）。

---

## 1. 三層漸進式披露與單一真相邊界

| 層級 | 檔案 | 行數上限 | 職責定位（不可重複展開其他層級細節） |
| :--- | :--- | :---: | :--- |
| **Tier 0：常駐憲章** | [`AGENTS.md`](../AGENTS.md) | `<= 120` 行 | 核心誠實原則、紅線清單、情境觸發路由表與最小指令速查 |
| **Tier 1：階段手冊** | [`SECURITY.md`](../SECURITY.md)、[`GITHUB_WORKFLOW.md`](GITHUB_WORKFLOW.md)、[`MULTI_AGENT_ORCHESTRATION.md`](MULTI_AGENT_ORCHESTRATION.md)、[`REVIEW_AGENTS.md`](REVIEW_AGENTS.md)、[`CI_PIPELINE.md`](CI_PIPELINE.md)、`DOC_GOVERNANCE.md` | 依手冊完整性為準 | 各專業領域的唯一定義來源（修改規則只改對應手冊，不在 `AGENTS.md` 複製貼上） |
| **Tier 2：記憶與任務狀態** | [`PROJECT_CONTEXT.md`](agent-notes/PROJECT_CONTEXT.md)（`<= 100` 行）、[`INDEX.md`](agent-notes/INDEX.md)（`<= 80` 行）、`docs/agent-notes/*.md`（`<= 150` 行／`<= 10` 條）、`plans/*.md`、`DECISIONS.md`、`To Do List.md`、`changelog.md` | 依上表受控 | 專案防漂移基準、模組陷阱記憶、單任務規劃與歷史／決策歸檔 |

---

## 2. 六大自動化防腐規則（`verify-docs.mjs` 檢查清單）

每次任務收尾與 PR 建置均須通過 `node scripts/verify-docs.mjs --max-stale-days 90`：

1. **核心治理檔案存在性**：`AGENTS.md`、`SECURITY.md`、`DECISIONS.md`、`changelog.md`、`To Do List.md` 皆須存在且非空，且頂部版本符合 `## vX.Y.Z`。
2. **漸進式披露容量守衛**：自動計算行數與筆記條目數，超限立即阻斷，防止憲章或記憶膨脹。
3. **`PROJECT_CONTEXT.md` 結構完整性**：強制存在「專案定位」、「非目標 / Non-Goals」、「不變量 / Invariants」與「冷啟動」四個章節，防範基準遭掏空。
4. **全庫 Markdown 相對連結檢核**：掃描所有 `.md` 檔案（自動略過程式碼區塊與行內反引號範例），確保所有本地相對連結均未越界且目標檔案真實存在。
5. **`README.md` 檔案導覽同步**：確保 `scripts/*.mjs`、`docs/*.md`、`docs/agent-notes/INDEX.md`、`docs/agent-notes/PROJECT_CONTEXT.md`、`.github/workflows/*.yml` 與 `tests/*.test.mjs` 均登錄於 [`README.md`](../README.md)，消滅幽靈檔案。
6. **待辦優先級與記憶錨點一致性**：
   - `To Do List.md` 編號唯一、`下一個可用編號` 遞增、待辦項目嚴格按 `A → B → C → D → E` 排序；
   - `plans/*.md` 均須登記於 [`plans/00-handoff-index.md`](../plans/00-handoff-index.md)；
   - 每份主題筆記均須登記於 `docs/agent-notes/INDEX.md`，其 `Scope Paths` 全部路徑真實存在，且 `Last Verified` 距今未超過 `--max-stale-days`（預設 `90` 天）。

---

## 3. 任務完成時文件閉環順序

1. 更新受影響之 [`docs/agent-notes/*.md`](agent-notes/INDEX.md)（新增陷阱、更新驗證日期、或淘汰已根治條目）。
2. 如涉及架構選型、預設值或 B 級安全例外，同步更新 [`DECISIONS.md`](../DECISIONS.md)。
3. 僅於 [`changelog.md`](../changelog.md) **最頂部**新增版本條目（附實測證據與安全註記），絕不改寫歷史。
4. 將完成之 `TD-XXX` 由 [`To Do List.md`](../To%20Do%20List.md)「待辦項目」移至「已完成項目」最前。
5. 執行 `node scripts/verify-docs.mjs --max-stale-days 90` 與 `node scripts/ci-guard.mjs --base origin/main` 雙重驗證通過。
