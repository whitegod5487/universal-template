# `TD-XXX` Plan — `<簡潔任務標題>`

> **對應待辦**：[`To Do List.md`](../To%20Do%20List.md) — **`TD-XXX`**（優先級：`A / B / C / D / E`）
> **目標分支**：`<type>/td-XXX-<short-kebab-slug>`（基於 `origin/main`；如偵測並發修改則改開獨立 Worktree `../universal-template-wt-td-XXX`）
> **接手前必讀**：[`AGENTS.md`](../AGENTS.md)、[`docs/agent-notes/PROJECT_CONTEXT.md`](../docs/agent-notes/PROJECT_CONTEXT.md)、[`SECURITY.md`](../SECURITY.md)、[`docs/GITHUB_WORKFLOW.md`](../docs/GITHUB_WORKFLOW.md) 與 [`changelog.md`](../changelog.md) 最新條目。
> **紅線提醒**：
> - 嚴禁直接於 `main` 修改或提交；開工前先執行 `node scripts/preflight-git.mjs` 或 `worktree-manager.mjs create`。
> - 嚴禁提交 `.env`、`*.key`、`*.db*`、`*.log`、`data/`、`dist/`、`.agent-locks/`、`.worktree-env.json`。
> - 完成前必須完成 `verify-scope`、Gate 1 安全自審；完成後必須經三個獨立 Agent ＋ Developer 四方確認方可 Merge。

---

## 1. 背景、任務目標與防漂移邊界（Goal, Scope & Anti-Drift）

- **問題／需求背景**：`<說明為何需要此改動>`
- **允許修改路徑（`Owned Paths` — 嚴禁越界修改）**：`<例如：scripts/worktree-manager.mjs, tests/worktree.test.mjs>`
- **禁止漂移邊界（`Out-of-Scope` — 明確不做事項）**：`<例如：不改動認證模組、不新增外部 npm 依賴、不重構無關檔案>`
- **明確驗收準則（供 Independent Agent 3 逐條核對）**：
  1. `<驗收條件 1>`
  2. `<驗收條件 2>`
  3. `<驗收條件 3>`

---

## 2. 具體修改規格（Exact Changes）

### 2.1 `<模組／層級 A>`
- `<檔案路徑>`：
  - `<具體邏輯、邊界條件、錯誤處理與回傳格式>`

### 2.2 `<模組／層級 B>`
- `<檔案路徑>`：
  - `<具體改動>`

---

## 3. 檔案改動清單（File Change Matrix）

| 檔案路徑 | 動作（新增／修改／刪除） | 具體改動摘要 |
| :--- | :---: | :--- |
| `<path/to/file-1>` | 修改 | `<摘要>` |
| `<path/to/test-1>` | 新增 | `<摘要>` |
| `docs/agent-notes/*.md` | 修改／無 | `<是否需更新陷阱筆記、Scope Paths 或 Last Verified>` |
| `changelog.md` / `To Do List.md` | 修改 | 頂部新增 `vX.Y.Z` 條目並將 `TD-XXX` 移至已完成項目最前 |

---

## 4. 安全觸點與風險評估（Security Touchpoints — Gate 1 & Agent 1 必查）

- **認證與授權影響**：`<有無新增／修改權限檢查、IDOR 風險、角色隔離？>`
- **輸入驗證與注入面**：`<有無新輸入、SQL、Shell、路徑、XSS、SSRF 觸點？>`
- **敏感資料與私隱**：`<有無處理密鑰、Token、PII 或錯誤日誌曝光風險？>`
- **依賴與 CI/CD 影響**：`<有無新增套件或改動 GitHub Actions / 部署腳本？>`

---

## 5. 邊界條件與衝突風險（Edge Cases & Conflict Surface — Agent 2 必查）

- **並發與重疊檔案**：`<列出可能與其他進行中分支碰撞的共用檔案、schema／migration 序號或設定>`
- **回滾策略**：`<若合併後異常，如何安全回滾而不損毀資料？>`

---

## 6. 驗收指令清單（Verification Commands）

```bash
node scripts/verify-docs.mjs --max-stale-days 90
node scripts/ci-guard.mjs --base origin/main
node scripts/worktree-manager.mjs verify-scope --agent <agent-id> --main main
node --check scripts/preflight-git.mjs
node --check scripts/worktree-manager.mjs
node --check scripts/ci-guard.mjs
node --check scripts/verify-docs.mjs
node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs
```

---

## 7. Leader 派工與 Gate 2 交接

- **Dispatch Owner**：`<Leader Agent ID>`
- **Worker Agent**：`<agent-id>`
- **Wave／依賴**：`<Wave N / 前置 TD>`
- **互斥 Owned Paths**：`<csv>`
- **Gate 2 Dispatcher**：`<Leader 或專責 Dispatcher；不得為實作者>`
- **Review Packet 位置**：`<PR 描述／計畫書附錄／commit SHA>`
- **Developer 里程碑摘要**：`<僅列里程碑、決策、風險、Gate 3>`

---

## 8. 結案與四方 Merge Gate 檢查表

- [ ] 開工前已執行 `scripts/preflight-git.mjs` / `worktree-manager.mjs create` 並正確於獨立 Branch / Worktree 開發
- [ ] 已依 Cut & Dispatch 契約派工（派工單欄位齊備、`ownedPaths` 互斥）
- [ ] 已執行 `worktree-manager.mjs verify-scope`，確認零越界修改 `Owned Paths` 外檔案
- [ ] Gate 2 三份獨立報告已彙整，未把 `BLOCK` 平均成 `APPROVE`
- [ ] Developer 僅接收高信噪比里程碑摘要，未收到原始日誌或逐行 diff
- [ ] **Gate 1**：已完成任務前自我安全審查（[`SECURITY.md`](../SECURITY.md)），無未解決 A/B 級問題
- [ ] **Gate 2 — Agent 1（獨立安全審查員）**：`APPROVE`
- [ ] **Gate 2 — Agent 2（獨立衝突與回歸測試員）**：`APPROVE`（`git merge-tree` 零衝突 ＋ 全套測試實跑通過）
- [ ] **Gate 2 — Agent 3（獨立目標達成與防漂移驗證員）**：`APPROVE`（目標、防漂移邊界與文件閉環全部達標）
- [ ] **Gate 3 — Developer（人類開發者）**：已明確確認無衝突且方案可行，批准 Merge
