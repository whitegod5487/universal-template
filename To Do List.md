# To Do List（開發者待辦清單 — `universal-template`）

> 本清單採用**獨立且永不重複的編號（`TD-001`、`TD-002`…）**，編號與優先級完全脫鉤（項目改級、完成或取消均不改號、不重用）。
> 「待辦項目」先按輕重緩急分級（**A → B → C → D → E**）排列，同一級別內再按重要／關鍵程度由高至低排列（**不按 `TD-XXX` 編號大小排序**）。
> 每完成一項並寫入 [`changelog.md`](changelog.md) 及通過四方 Merge Gate 後，**不可刪除**，改為移至本檔下方「已完成項目」最前並註明完成日期與版本號。
>
> **下一個可用編號**：`TD-016`

### 輕重緩急分級說明（A → B → C → D → E）

> 同級別內按重要、關鍵程度由高至低排列，不按 `TD-XXX` 編號大小排序。

| 級別 | 代表意義 | 例子 |
| :--- | :--- | :--- |
| **A** | **關鍵性、牽涉到安全或資料完整的機能** | 權限越權／IDOR 修補、密鑰洩漏防護、注入漏洞修正、認證／Session 安全加固、防資料損毀交易鎖 |
| **B** | **極為關鍵的核心功能與測試覆蓋** | 核心業務流程修復、關鍵端對端回歸測試、重要整合契約與故障恢復 |
| **C** | **一般功能與日常操作優化** | 報表匯出增強、輔助設定介面、工作流便利性優化 |
| **D** | **細微功能與視覺體驗微調** | 介面文案微調、排版／對齊細節、匯出檔名格式優化 |
| **E** | **代碼層面細微整理** | 移除未用 import／死碼、註解與型別標註整潔（不影響外部行為） |

---

## 待辦項目（按優先次序排列）

### [B] TD-012 — Gate 3 核准後合併前防漂移與衝突複檢機制（Post-Gate-3 Pre-Merge Conflict Guard）
- **原因**：在 Gate 2 審查通過後至 Gate 3 實際執行 Merge 之間，若有其他並發 PR 先行合併至 `main`，直接合併可能導致文字衝突、編號重複或未經重測的語意回歸。
- **擬做方向**：
  1. 於 Gate 3 取得 Developer 明確批准後、實際執行 `gh pr merge`／`git merge` 之前，強制執行 `git fetch origin --prune` 並比對當前 `origin/main` SHA 與 Gate 2 審查時鎖定之 `baseSha`。
  2. 若 `origin/main` 已推進，立即暫停合併並自動執行非破壞性 `git merge-tree --write-tree origin/main origin/<branch>` 及共享檔案語意重疊檢查（`To Do List.md`、`changelog.md`、`TD-XXX` 編號與資料庫 migration）；同步／rebase 最新 `origin/main`、重跑全套驗證（`verify-docs`、`ci-guard`、`verify-scope`、`node --test`）並重驗 Gate 2（至少 Agent 2；若解衝突涉及安全敏感檔須同步重驗 Agent 1）後方可合併。
  3. 於 [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs) 新增零依賴 `pre-merge-check` 子指令（支援 `--agent <id> --expected-base <sha>`），並同步更新 [`AGENTS.md`](AGENTS.md)、[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) 與 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [C] TD-010 — Worktree／租約生命週期修正
- **原因**：Worktree 內 `.worktree-env.json` 仍記舊租約 `architect-td006`（單一路徑），與 `.agent-locks/worker-td006.json`（11 路徑）不同步，`brief` 可能顯示過期 slot／scope；且 `--release`（[`scripts/preflight-git.mjs`](scripts/preflight-git.mjs)）與 `worktree-manager cleanup` 共用之 `releaseLease` 均未保留租約歷史（TD-006 過程曾釋放 `architect-td006`）。
- **擬做方向**：租約 re-lease 時同步 `.worktree-env.json`；補 release 審計軌跡；cleanup 流程文件化。上述檔案仍屬 gitignore 紅線，禁止提交。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)
- **加註**：（對映 O-01）

---

## 已完成項目

> 已完成項目由上方「待辦項目」移至此區（最新完成排最前，保留原編號與優先級，並補註完成日期與版本號，不刪除亦不重用編號）。

### [B] TD-015 — 移除 `TD-014` 全部模組與文件（反向 PR）
- **完成**：2026-12-14（v0.4.1）
- **原因**：Developer 要求移除 `TD-014` 全部內容；因 `main` 受 Branch Protection 保護且 `changelog`／已完成紀錄不可改寫，改以新 TD 反向 PR 執行。
- **實際內容**：
  1. 刪除 [`scripts/leader-ui.mjs`](scripts/leader-ui.mjs)、[`scripts/leader-ui-web.mjs`](scripts/leader-ui-web.mjs)、[`tests/leader-ui.test.mjs`](tests/leader-ui.test.mjs)、[`tests/leader-ui-web.test.mjs`](tests/leader-ui-web.test.mjs)。
  2. 新增 [`scripts/redact.mjs`](scripts/redact.mjs)（由原 `leader-ui` 抽出 `redactSecret`），更新 [`scripts/gate2-packet.mjs`](scripts/gate2-packet.mjs) 與 [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 匯入。
  3. 移除 CI 中 `leader-ui`／`leader-ui-web` 的 `node --check` 與測試；[`README.md`](README.md) 導覽與 Quick Start 同步移除。
  4. [`plans/08-td-014-leader-ui-plan.md`](plans/08-td-014-leader-ui-plan.md) 標記廢止；`ADR-006`／`ADR-007` 與 `SECURITY.md` 相關段落保留並註記「已於 `v0.4.1` 移除」。
- **已完成紀錄保留**：`TD-014` 條目與 `changelog` `v0.3.7`～`v0.3.9` 歷史未刪除、未改寫。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [B] TD-007 — Gate 2 派工包 CLI（`gate2-packet`）與測試
- **完成**：2026-12-14（v0.4.0）
- **原因**：Gate 2 Review Packet 僅有文件層規範，無機器強制檢核；需升級為可驗證 CLI 以阻擋缺欄位、虛構證據、密鑰與外部連結。
- **實際內容**：
  1. 新增 [`scripts/gate2-packet.mjs`](scripts/gate2-packet.mjs)：`generate` 由租約＋git 產生標準派工包（缺證據標 `PENDING`）；`validate` 檢核 packet／report、重複標頭、40 碼 SHA、原始 patch、密鑰、外部連結（解碼後全域掃描並綁定本 repo）與 SECURITY 縮減重審。
  2. [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 新增 `--gate2-packet`／`--gate2-kind`（fail-closed、錯誤脫敏）；[`.github/workflows/ci.yml`](.github/workflows/ci.yml) 納入 `node --check` 與 `node --test`。
  3. 同步 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) §2、[`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)、[`README.md`](README.md) 與 [`plans/00-handoff-index.md`](plans/00-handoff-index.md)。
  4. [`tests/gate2-packet.test.mjs`](tests/gate2-packet.test.mjs) 18 項測試（含連結繞過、`--out` 範圍、ci-guard 整合）。
- **Gate 2**：三份獨立 `APPROVE`（安全／衝突與回歸／目標與防漂移），`reviewed_sha = 317b829`；0 個 A／B 級。
- **Gate 3 接受之 C/D/E 殘項**：`--no-strict` 對 report 分支無效、CI 未直接執行 `--gate2-packet`、fence 內裸 URL 豁免、全形標點假陽性、`plan: none` 可通過、`ci-guard` 靜態依賴 `redactSecret`。
- **Plan**：[`plans/07-td-007-gate2-packet-plan.md`](plans/07-td-007-gate2-packet-plan.md)

### [A] TD-014 — Leader UI（零依賴本機 TUI：Developer 輸入／Leader 輸出／API Key 安全輸入）
- **完成**：2026-12-14（v0.3.7）
- **原因**：Developer 需要可直接輸入需求、檢視 Leader 高信噪比輸出，並以安全方式提供 API Key；不得引入 Web Server、常駐程序或第三方依賴。
- **實際內容**：
  1. 新增 [`scripts/leader-ui.mjs`](scripts/leader-ui.mjs)：REPL、`--once`、`--status`、`--report`、`--dry-run`、`--help`；Leader 固定六欄位輸出。
  2. API Key 僅接受 `LEADER_UI_API_KEY`／`--key-env`／`--key-stdin`；`--api-key`（含藏在其他選項值後）一律 exit 2；`redactSecret`／`SafeWriter` 覆蓋所有輸出；不落檔、不連網、不開埠。
  3. [`tests/leader-ui.test.mjs`](tests/leader-ui.test.mjs) 27/27 測試；[`SECURITY.md`](SECURITY.md) 補密鑰政策；[`DECISIONS.md`](DECISIONS.md) 新增 `ADR-006`；README／CI 同步。
- **Gate 2**：三份獨立 `APPROVE`（安全／衝突與回歸／目標與防漂移），`reviewed_sha = 5dccdf0`；0 個 A／B 級；C/D/E 由 Gate 3 接受。
- **v0.3.8 polish**：新增 `--prompt-key` 隱藏輸入、REPL shell 指令提示、缺檔錯誤保留 `ENOENT`；32/32 測試；Gate 2 `reviewed_sha = b4f71c2`。
- **v0.3.9 web variant**：新增 [`scripts/leader-ui-web.mjs`](scripts/leader-ui-web.mjs)（僅綁 `127.0.0.1`、一次性 session token、Host/Origin、CSP、64KB body 上限、子程序環境過濾）與 [`tests/leader-ui-web.test.mjs`](tests/leader-ui-web.test.mjs) 12 項測試；全套 44/44；Gate 2 三份 `APPROVE`、`reviewed_sha = e083fd0`；Gate 3 批准並追認 `ADR-007` 例外。
- **v0.4.1 移除**：依 `TD-015` 反向 PR 刪除 TUI／Web UI 全部模組與測試；`redactSecret` 抽至 [`scripts/redact.mjs`](scripts/redact.mjs) 供 `gate2-packet`／`ci-guard` 使用。本條目與歷史版本保留，僅註記已移除。
- **Plan**：[`plans/08-td-014-leader-ui-plan.md`](plans/08-td-014-leader-ui-plan.md)

### [B] TD-008 — 審查協議條文加固（R-01～R-04）
- **完成**：2026-12-14（v0.3.5）
- **原因**：Gate 2 A 審查終態判定要求加固審查協議（R-03 因涉及 Tier 0 紅線表述衝突與安全類 finding 例外，Leader 提升為 `[B]`）。
- **實際內容**：
  1. `R-01`：`docs/REVIEW_AGENTS.md` §5.2 明訂工件欄位（批准人／時間／受影響角色／理由／`reviewed_sha`）、審查前建立、禁事後補記。
  2. `R-02`：`plans/04...` D5 摘要（`:206`／`:460`）與 `REVIEW_AGENTS.md` §5、`DECISIONS.md` D5 對齊。
  3. `R-03`：`AGENTS.md` 紅線 5 與 D5 例外對齊（維持 ≤120 行），並明訂 SECURITY 類 finding 三方全量重審、不得縮減；同步 `docs/MULTI_AGENT_ORCHESTRATION.md` §6.6。
  4. `R-04`：批准連結限定 repo 內 PR／Issue／commit，禁外部 URL。
  5. `tests/governance-scripts.test.mjs` 新增跨文件一致性測試（舊版必然失敗，現行 12/12 通過）。
- **Gate 2**：三份獨立 `APPROVE`（安全／衝突與回歸／目標與防漂移），`reviewed_sha = 9f86fe9`；0 個 A／B 級；C/D 級由 Gate 3 接受。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [B] TD-011 — TD-006 post-merge 治理缺口結案（Post-Merge Gate 2 Audit Closure）
- **完成**：2026-12-14（v0.3.4）
- **原因**：PR #6（TD-006）已合併（`126db5e`）但本地無三份填值 `reviewed_sha`／`APPROVE` 報告；post-merge 稽核結果為 2 `APPROVE` ＋ 1 `BLOCK`（2 個 B 級文件條文衝突）。
- **實際內容**：
  1. 移除 `To Do List.md` 的「臨時歸檔」例外，恢復「Gate 3 批准且 Merge 後方可移入已完成」單一規則。
  2. 更新 [`plans/00-handoff-index.md`](plans/00-handoff-index.md) 的 TD-006 狀態為「已合併 `126db5e`；post-merge Gate 2 稽核中」。
  3. 於 [`changelog.md`](changelog.md) `v0.3.4` 記錄三份 post-merge 稽核摘要、`CI-TD006-01`／`GA-TD006-01`／`GA-TD006-02` finding 定義與修復對映，以及 `O-03` 對映；未改寫 `v0.3.0`。
  4. B#2（臨時歸檔例外）由本 TD 關閉；B#1（`AGENTS.md:23` 紅線 5 與 Tier 1 縮減重審衝突）由 `TD-008` R-03 修復後，重審 TD-006 並呈交 Gate 3 追認。
- **Gate 2**：三份獨立 `APPROVE`（安全／衝突與回歸／目標與防漂移），`reviewed_sha = 7d27652`；0 個 A／B 級；D 級殘項已由 Gate 3 接受並於 changelog 補記。
- **Plan**：[`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)

### [C] TD-009 — TD-006 文件清整（C 級殘項）
- **完成**：2026-12-14（v0.3.3）
- **原因**：Gate 2 審查遺留之文件潤飾殘項（對映 Gate 2-A O-02／O-04）。
- **實際內容**：
  1. 修正 [`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md) 的 D6 死條件句、死條件句群（`:368`／`:424`／`:445`／`:470`）、2.1.G 提示詞編號（改為 `7.1／7.3／7.4／7.5`）與 2.5 節章節編號（改為 §7）。
  2. D1 替代欄改為「無（`03` 已佔用）」；三處「下一編號維持 TD-007」改為「當時為 `TD-012`（現況以檔頭為準）」；D5 補上 Gate 3／`DECISIONS.md` 記錄、`SECURITY` 全量重審與 finding ID 追蹤。
  3. `v0.3.0` 的 4/4 錨點漏列以 `v0.3.3` 條目補記為 5/5（含 `ADR-005`），未改寫歷史。
- **Gate 2**：三份獨立 `APPROVE`（安全／衝突與回歸／目標與防漂移），`reviewed_sha = 646f303`；0 個 A／B 級；C 級殘項 2 項由 Developer Gate 3 接受。
- **Plan**：[`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)

### [D] TD-004 — `preflight-git.mjs` 補齊 `main`／`branch` 參數白名單驗證（`SEC-2`）
- **完成**：2026-12-14（v0.3.2）
- **原因**：Gate 2 Agent 1 安全審查建議（`scripts/preflight-git.mjs:273-287, 423-455`）：`inspectPreflight` 之 `options.main` 及 `claimLease` 之 `branch` 尚未比照 `worktree-manager.mjs` 實施 `SAFE_REF_RE` 及禁前導 `-` 檢查。
- **實際內容**：
  1. 於 [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs) 新增 `validateGitRef()`，並於 `inspectPreflight()`／`claimLease()` 進入 Git 操作前 fail-closed 驗證 `main`／`branch`；所有 `rev-parse --verify` 加上 `--end-of-options`，Git 呼叫維持 `shell: false`。
  2. 於 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs) 補齊合法／非法 ref、選項與 shell 注入、換行／NUL、CLI exit code 與錯誤訊息脫敏測試（11/11 通過）。
- **Gate 2**：三份獨立 `APPROVE`（安全／衝突與回歸／目標與防漂移），`reviewed_sha = 09c5204`；0 個 A／B 級。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [C] TD-013 — GitHub 社群標準檔案齊備、MIT 授權、無障礙聲明與 Public 主幹保護
- **完成**：2026-12-14（v0.3.1）
- **原因**：專案改為 Public 公開倉庫後，補齊 GitHub Community Standards 檢查表全部缺失項目、無障礙聲明，並正式啟用 `main` Branch Protection。
- **實際內容**：
  1. 設定 GitHub Repository 簡介（Description），並透過 `gh api` 對 `main` 正式啟用 Branch Protection（要求兩項 GitHub Actions 檢查通過、強制 `strict`、禁止 force-push 與刪分支、`enforce_admins=true`、`required_conversation_resolution=true`）。
  2. 新增 [`LICENSE`](LICENSE)（MIT）、[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)（Contributor Covenant v2.1）、[`CONTRIBUTING.md`](CONTRIBUTING.md)、[`ACCESSIBILITY.md`](ACCESSIBILITY.md) 及 [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE/config.yml)（`bug_report.yml`、`feature_request.yml`、`config.yml`）。
  3. 同步更新 [`README.md`](README.md) 檔案導覽、[`docs/agent-notes/worktree-and-platform.md`](docs/agent-notes/worktree-and-platform.md)（`NOTE-003`）與 [`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md)。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [B] TD-006 — Leader Agent 作為 Developer 統一互動介面（純編排不寫碼、多工拆解派工與 Agent 自主協作／調度 Gate 2）
- **完成**：2026-12-13（v0.3.0；post-merge Gate 2 三份 `APPROVE`、`reviewed_sha = be559b5`；B#1 由 TD-008、B#2 由 TD-011 關閉；Gate 3 追認 `v0.3.6`）
- **原因**：讓 Developer 只需與單一 Leader 互動即可同時推進多項任務，降低人工追蹤多個並發 Agent 的認知負擔，並確保實作與獨立審查能自動銜接。
- **實際內容**：
  1. 於 [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md) 建立 Leader 單一互動介面與純協調鐵律、Cut & Dispatch 契約、高信噪比彙報、Relay Request 接力協議與 Gate 2 自動調度流程。
  2. 於 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) 新增 Gate 2 派工包規格、審查員獨立性檢核、統一回報 schema、`BLOCK` 重審／三次升級與反提示注入證據衛生。
  3. 同步更新 [`AGENTS.md`](AGENTS.md)、[`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)、[`plans/_template-plan.md`](plans/_template-plan.md)、[`DECISIONS.md`](DECISIONS.md)（`ADR-005` 與 D1–D8）、[`README.md`](README.md) 與 [`plans/00-handoff-index.md`](plans/00-handoff-index.md)。
- **Plan**：[`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)

### [D] TD-003 — `worktree-manager.mjs` 清理主工作區防護路徑大小寫正規化（`SEC-1`）
- **完成**：2026-12-14（v0.2.2）
- **原因**：Gate 2 Agent 1 安全審查建議（`scripts/worktree-manager.mjs:500`）：`cleanupManagedWorktree` 比對 `targetWt === primaryRoot` 尚未套用 `pathKey()` 大小寫正規化，Windows 上若磁碟機代號或路徑大小寫不同可能略過早期防護。
- **實際內容**：
  1. 於 [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs) 匯出 `pathKey(p, platform)` 並於 `cleanupManagedWorktree` 改以 `pathKey(targetWt) === pathKey(primaryRoot)` 與 `pathKey(w.path) === pathKey(targetWt)` 統一比對主工作區與納管 Worktree。
  2. 於 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs) 新增跨平台大小寫正規化與主工作區防護單元／整合測試。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)

### [C] TD-005 — Pull Request 標題強制以 `TD-XXX` 命名規範與 CI 自動檢核
- **完成**：2026-12-13（v0.2.1）
- **原因**：將 Pull Request 名稱與待辦編號（`TD-XXX`）建立一致的強關聯，便於追蹤歷史變更、稽核與自動化檢索。
- **實際內容**：
  1. 升級 [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 新增 `PR_TITLE_RE`、`checkPrTitle`、`--pr-title` 與 `--pr-title-env` 檢查，並於 [`.github/workflows/ci.yml`](.github/workflows/ci.yml) 加入 `pull_request.types`（含 `edited`）及透過 `env: PR_TITLE` 強制驗證 PR 標題。
  2. 同步更新 [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`.github/pull_request_template.md`](.github/pull_request_template.md) 與 [`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)。
  3. 於 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs) 補齊正反面規則與 `--pr-title-env` CLI 整合測試。
- **Plan**：[`plans/03-td-005-pr-title-convention-plan.md`](plans/03-td-005-pr-title-convention-plan.md)

### [B] TD-002 — 升級六大 Harness 治理機制（多 Worktree 並行、Leader 多 Agent 編排、AGENTS.md 漸進式披露、防漂移專案記憶、CI 流程、文檔防腐化）與標準書面繁體中文統一
- **完成**：2026-12-13（v0.2.0）
- **原因**：建立完整多 Worktree 並行協調、Leader-Worker 主從編排控制、三層漸進式披露、60 秒冷啟動與防功能漂移專案記憶、最小權限 CI 守衛與自動化文檔防腐檢查。
- **實際內容**：
  1. 升級 [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs) 並新增 [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs)（`create`/`brief`/`checkpoint`/`verify-scope`/`status`/`heartbeat`/`cleanup`/`gc`、Slot/Port 隔離與 `N×N` `git merge-tree` 衝突矩陣）及 [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)。
  2. 將 [`AGENTS.md`](AGENTS.md) 重構為 `<= 120` 行 Tier 0 路由憲章，單一真相化各階段手冊並同步更新 [`README.md`](README.md)、[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)、[`plans/_template-plan.md`](plans/_template-plan.md) 與 [`DECISIONS.md`](DECISIONS.md)。
  3. 建立 [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)（`<= 100` 行 Non-Goals 與 Core Invariants）、[`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md) 與實務筆記 [`docs/agent-notes/worktree-and-platform.md`](docs/agent-notes/worktree-and-platform.md)。
  4. 新增 [`.github/workflows/ci.yml`](.github/workflows/ci.yml)、[`scripts/ci-guard.mjs`](scripts/ci-guard.mjs)、[`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)、[`docs/DOC_GOVERNANCE.md`](docs/DOC_GOVERNANCE.md)，升級 [`scripts/verify-docs.mjs`](scripts/verify-docs.mjs) 並新增 [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)。
- **Plan**：[`plans/02-td-002-harness-governance-v2-plan.md`](plans/02-td-002-harness-governance-v2-plan.md)

### [A] TD-001 — 專案初始化、佔位符落地、GitHub Branch Protection 指南與安全測試基線設定
- **完成**：2026-12-13（v0.1.1）
- **原因**：建立 `universal-template` 的實際開發治理、GitHub Branch 保護指南、紅線檔案防護（`.gitignore`）、零依賴基線測試與 Gate 1／Gate 2 安全審查基準。
- **實際內容**：
  1. 新增 [`.gitignore`](.gitignore) 並更新 [`.gitignore.template`](.gitignore.template)，納入 `.agent-locks/` 與 `.worktree-env.json` 等全部紅線檔案。
  2. 實體化全庫專案設定佔位符（`universal-template`、`main`、`node --check`／`node --test`／`preflight-git` 指令），於 [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md) 補齊 `gh` CLI 遠端建倉與 Branch Protection 設定指令，並統一全庫為標準書面繁體中文。
  3. 新增零依賴自動化基線測試 [`tests/baseline.test.mjs`](tests/baseline.test.mjs) 並同步更新 [`DECISIONS.md`](DECISIONS.md) 與 [`plans/01-td-001-project-init-plan.md`](plans/01-td-001-project-init-plan.md)。
- **Plan**：[`plans/01-td-001-project-init-plan.md`](plans/01-td-001-project-init-plan.md)

<!-- 範例格式：
### [B] TD-000 — 範例已完成項目標題
- **完成**：YYYY-MM-DD（v0.1.0）
- **原因**：原需求或問題背景。
- **實際內容**：實際落地之檔案改動、測試與驗證摘要。
- **Plan**：[`plans/_template-plan.md`](plans/_template-plan.md)
-->
