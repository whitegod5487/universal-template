# AGENTS.md —— AI 開發代理常駐憲章（`universal-template`）

> **漸進式披露原則（Tier 0 常駐路由）**：本檔上限 `120` 行，僅定義核心紅線與載入路由。
> **禁止開局全量預載所有 `docs/` 文件**；請僅於進入對應階段或任務路徑時，依下表按需讀取對應手冊（Single Source of Truth）。

---

## 0. 核心誠實與品質原則

1. **嚴禁虛構驗證**：未親自執行過的指令、測試或安全檢查，一律不可標示為通過；禁止以單一 HTTP `200` 或檔案存在冒充完整渲染／執行驗收。
2. **四項誠實回報格式**：每次交付／回報必須明確列出：`已實作`、`已測試（含實際指令與結果）`、`未完成`、`已知風險`。
3. **資料與環境隔離**：測試／示範資料必須與正式環境嚴格分離，禁止將測試帳密或內部設定寫死於正式初始化流程。
4. **設計變更同步**：涉及資料庫 schema、API 契約、權限或安全政策變更時，必須同步更新測試與 [`DECISIONS.md`](DECISIONS.md)。

---

## 1. 不可逾越的硬性紅線（Hard Red Lines）

1. **禁止直改 `main`**：嚴禁在主分支 `main` 直接開發或 commit；Leader 固定駐留乾淨 `main` 作為控制平面，所有並行開發一律於獨立分支或 Git Worktree 執行。
2. **嚴守 `ownedPaths` 範圍邊界**：Worker 僅得修改核准路徑內的檔案；遇跨界需求須以 `worktree-manager.mjs checkpoint --status blocked` 回報 Leader，不可擅自越界重構。
3. **紅線檔案永不提交**：嚴禁提交 `.env`（`.env.example` 除外）、`*.key`、`*.pem`、`*.crt`、`*.p12`、`*.db*`、`*.log`、`data/`、`backups/`、`dist/`、`build/`、`node_modules/`、`.agent-locks/`、`.worktree-env.json` 與 `$null`。
4. **嚴禁改寫歷史 `changelog.md`**：只可於最頂部新增版本條目，既有歷史版本必須一字不動。
5. **嚴禁未授權 Merge**：未集齊 Gate 1 自審 ＋ Gate 2 三獨立審查 Agent `APPROVE` ＋ Gate 3 Developer 明確批准前，禁止執行 `gh pr merge` 或 `git merge`。縮減重審僅限 Developer 書面批准，工件須含批准人／時間／受影響角色／理由／`reviewed_sha`，於審查前建立且禁事後補記，並記錄於 Gate 3 報告與 [`DECISIONS.md`](DECISIONS.md)，附 repo 內 PR／Issue／commit 連結（禁外部 URL）；`SECURITY` 類 finding 一律三方全量重審，不得縮減。
6. **Leader 為 Developer 單一互動介面**：Leader 只做協調、拆解、派工、監控、彙報與 Gate 3 呈交，**嚴禁親自撰寫業務程式碼**；Worker 不得繞過 Leader 直接向 Developer 要求變更。

---

## 2. 情境觸發路由表（Progressive Disclosure Routing）

| 觸發情境（When） | 按需載入文件（Read Only When Triggered） | 強制動作（Mandatory Action） |
| :--- | :--- | :--- |
| **新 Agent 冷啟動／接手任務** | [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md) | 60 秒內對齊 Non-Goals 與 Core Invariants；接手 Worktree 時跑 `worktree-manager.mjs brief` |
| **檢索特定模組隱性陷阱** | [`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md) | 依修改路徑查表，**僅讀取路徑重疊之主題筆記** |
| **Leader 多 Agent 分波次編排** | [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md) | 拆解 Wave、劃定互斥 `--paths`、監控 `status` 與 `N×N` 衝突矩陣 |
| **Leader 多工派工、Developer 彙報與 Gate 2 自動調度** | [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) | 以 Cut & Dispatch 契約派工、只回報里程碑／決策／風險、Gate 1 後自動派三個獨立審查員 |
| **開工分支與 Worktree 隔離** | [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md) | 先跑 `preflight-git.mjs` 或 `worktree-manager.mjs create`，登記租約後方可改檔 |
| **重大任務規劃與交接** | [`plans/00-handoff-index.md`](plans/00-handoff-index.md) | 參照 [`plans/_template-plan.md`](plans/_template-plan.md) 鎖定 `Owned Paths` 與 `Out-of-Scope` |
| **安全審查（Gate 1 前哨自審）** | [`SECURITY.md`](SECURITY.md) | 提交 PR 前逐項核對七大安全領域，修正全部 A 級及未豁免 B 級問題 |
| **CI 守衛失敗或流程查驗** | [`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md) | 確認 `ci-guard.mjs`、`.github/workflows/ci.yml` 與 Branch Protection 規則 |
| **任務收尾與文件閉環** | [`docs/DOC_GOVERNANCE.md`](docs/DOC_GOVERNANCE.md) | 更新 `changelog.md`、`To Do List.md`、`DECISIONS.md` 並通過 `verify-docs.mjs` |
| **Gate 2 獨立審查與 Gate 3** | [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) | 派出 3 個全新上下文唯讀 Agent（安全／衝突／目標）並呈交四方彙整報告 |

---

## 3. 核心指令速查表（Quick Commands）

```bash
node scripts/preflight-git.mjs --branch <type>/td-XXX-<slug> --main main
node scripts/worktree-manager.mjs create --agent <id> --task TD-XXX --branch <type>/td-XXX-<slug> --paths <csv>
node scripts/worktree-manager.mjs verify-scope --agent <id> --main main
node scripts/worktree-manager.mjs status --main main --json
node scripts/verify-docs.mjs --max-stale-days 90
node scripts/ci-guard.mjs --base origin/main
node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs
```
