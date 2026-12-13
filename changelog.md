# Changelog — `universal-template`

版本規則：
- 採用三段式語意版本（`vX.Y.Z`：大更新升 X、小功能升 Y、修 Bug／細微修正升 Z）。
- 每個完成／交付的階段必須於本檔**最頂部**新增條目（日期、版本、變更摘要、安全審查註記與實測證據）。
- **嚴禁修改或重寫任何過往歷史版本條目**；無內容之小節請省略。

## v0.4.1 — 2026-12-14（移除 `TD-014` 全部模組與文件 — TD-015）

依 Developer 指示，以反向 PR 移除 `TD-014` 的本機 Leader UI（TUI 與 Web）。`changelog` 歷史與 `To Do List` 完成紀錄依紅線保留，未刪除或改寫。

### 移除（Removed）

- [`scripts/leader-ui.mjs`](scripts/leader-ui.mjs)、[`scripts/leader-ui-web.mjs`](scripts/leader-ui-web.mjs)：TUI 與 Web UI 實作。
- [`tests/leader-ui.test.mjs`](tests/leader-ui.test.mjs)、[`tests/leader-ui-web.test.mjs`](tests/leader-ui-web.test.mjs)：對應測試。
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) 中 `leader-ui`／`leader-ui-web` 的 `node --check` 與測試項目。
- [`README.md`](README.md) 的 UI 導覽、Quick Start 與 API Key 說明。

### 新增（Added）

- [`scripts/redact.mjs`](scripts/redact.mjs)：由原 `leader-ui.mjs` 抽出的 `redactSecret`／`SECRET_PATTERNS`，供 [`scripts/gate2-packet.mjs`](scripts/gate2-packet.mjs) 與 [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 使用。

### 變更（Changed）

- [`plans/08-td-014-leader-ui-plan.md`](plans/08-td-014-leader-ui-plan.md) 標記「已廢止」；[`plans/00-handoff-index.md`](plans/00-handoff-index.md) `08` 狀態改為已廢止。
- [`DECISIONS.md`](DECISIONS.md)：`ADR-006`／`ADR-007` 保留，加註「`v0.4.1` 已移除 `TD-014`」。
- [`SECURITY.md`](SECURITY.md)：原 Leader UI／Web UI 補充段落保留，加註「已於 `v0.4.1` 移除，僅供歷史稽核」。
- [`To Do List.md`](To%20Do%20List.md)：新增 `TD-015` 完成條目；`TD-014` 條目加註「v0.4.1 移除」。
- [`scripts/verify-docs.mjs`](scripts/verify-docs.mjs)：`changelog.md` 與 `To Do List.md`（不可改寫之歷史封存檔）豁免死鏈檢核，使已移除模組的歷史連結不再阻擋驗證。

### 測試與驗證（Tests / Evidence）

- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/gate2-packet.test.mjs`：PASS。
- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS。
- `node scripts/ci-guard.mjs --base origin/main`：PASS。
- `git diff --check`：PASS。

## v0.4.0 — 2026-12-14（Gate 2 派工包 CLI：`gate2-packet` 與 CI 整合 — TD-007）

將 [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) §2 的 Review Packet 規範升級為可機器檢核的零依賴 CLI，並接入 [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs) 與 CI。不改寫 Gate 1／2／3，也不產生審查結論。

### 新增（Added）

- [`scripts/gate2-packet.mjs`](scripts/gate2-packet.mjs)：
  - `generate`：由 `.agent-locks` 租約、`git rev-parse` 與 `git diff` 產生標準派工包；未提供的測試／Gate 1 證據標記 `PENDING`，`validate` 必定失敗，禁止虛構。
  - `validate`：自動辨識 packet／report；檢核必填欄位（含 `plan`、`## Changed Files`）、重複標頭、40 碼 SHA（`--no-strict` 放寬 packet）、`PENDING`、原始 `diff --git`、密鑰特徵、外部連結（HTML 實體與反斜線解碼後全域掃描，僅允許本 repo 相對路徑或本 repo GitHub PR／Issue／Commit）、`round > 1` 前次 finding，以及「SECURITY finding ＋縮減重審」。
  - `--out` 僅允許 repo 內 `.md`，拒 `.git/`、`.agent-locks/`、`node_modules/`、`data/`、`backups/`、`dist/`、`build/`、`coverage/`、symlink 與非派工包覆寫。
- [`tests/gate2-packet.test.mjs`](tests/gate2-packet.test.mjs)：18 項單元與 CLI 整合測試（連結繞過、`--out` 範圍、ci-guard `--gate2-packet` 與缺值 fail-closed）。
- [`plans/07-td-007-gate2-packet-plan.md`](plans/07-td-007-gate2-packet-plan.md)：計畫、威脅模型與驗收。

### 變更（Changed）

- [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs)：新增 `--gate2-packet <path>`／`--gate2-kind`（fail-closed、錯誤經 `redactSecret`）；未知或缺少值的參數改為 exit 2。
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)：`node --check` 與 `node --test` 納入 `gate2-packet` 與其測試。
- [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md) §2、[`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)、[`README.md`](README.md)、[`plans/00-handoff-index.md`](plans/00-handoff-index.md) 同步。

### Gate 2（三份獨立審查，`reviewed_sha = 317b829`）

- Agent 1（安全）：`0bb2643` → `BLOCK`（`SEC-01` 連結 allowlist 繞過、`SEC-02 --out` 範圍）；`ba1ba47` → `BLOCK`（`<>`／autolink、未綁本 repo）；`b0bd8c4` → `BLOCK`（`[x]:url`／無引號 `href`／緊鄰標點）；依治理 §5.4 升級 Developer 並獲批准繼續後，`317b829` 改為解碼後全域掃描，delta3 `APPROVE`。
- Agent 2（衝突與回歸）：`APPROVE`（Owned Paths 9 檔、`changelog`／`To Do List` 未提前改、ci-guard 既有行為無回歸）。
- Agent 3（目標與防漂移）：`APPROVE`（generate／validate、schema、ci-guard／CI、測試、未越界）。
- 最終 0 個 A／B 級；Gate 3 批准並接受 C/D/E 殘項。

### 接受之殘項（Gate 3）

- `C`：`ci-guard` 靜態依賴 `leader-ui.mjs` 的 `redactSecret`；`--no-strict` 對 report 分支無效；CI 未直接執行 `--gate2-packet`；fence 內裸 URL 豁免；`&#x110000;` 可能 RangeError；全形標點可能造成合法連結假陽性；`PENDING` 檢核在解碼前。
- `D/E`：`plan: none` 可通過；測試引用 `plans/07` 檔案內容；未知參數行為改為 exit 2；round 由作者自宣告。

### 測試與驗證（Tests / Evidence）

- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/leader-ui.test.mjs tests/leader-ui-web.test.mjs tests/gate2-packet.test.mjs`：PASS（62/62；gate2-packet 18/18）。
- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK trackedFiles=46`）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td007 --main main`：PASS（`SCOPE_OK`，9 檔）。
- `git diff --check`：PASS；`generate → validate → ci-guard --gate2-packet` 煙霧通過。

## v0.3.9 — 2026-12-14（Leader Web UI：零依賴本機瀏覽器介面 — TD-014 web variant）

新增可選的瀏覽器前端：Developer 在網頁輸入需求、Leader 以固定六欄位模板輸出、可於頁面輸入 API Key（僅單次請求作輸出脫敏）。TUI 契約不變；未手動啟動時不存在任何監聽埠。

### 新增（Added）

- [`scripts/leader-ui-web.mjs`](scripts/leader-ui-web.mjs)：零依賴 `node:http` 伺服器，僅綁 `127.0.0.1`；一次性 session token（`crypto.randomBytes(24)`、timing-safe）、`Host`／`Origin` 白名單、CSP／`nosniff`／`no-referrer`／`no-store`、64KB body 上限（`413`）、`/api/status`、`/api/leader`、`/api/report`；`--port`（0–65535 驗證）、`--open`、`--help`。
- [`tests/leader-ui-web.test.mjs`](tests/leader-ui-web.test.mjs)：12 項測試（token 閘門、非本機 Host/Origin `403`、CSP、`413`、JSON 錯誤脫敏、輸入密鑰脫敏、子程序 env 過濾、token HTML 轉義、埠與空 token 驗證、靜態資源不含 token）。

### 變更（Changed）

- [`plans/08-td-014-leader-ui-plan.md`](plans/08-td-014-leader-ui-plan.md)：新增 §8 Web 變體（端點契約、安全控制、驗收條件），並標註 `--open` 與瀏覽器端到端互動待人工確認。
- [`README.md`](README.md)：檔案導覽與 Quick Start 納入 web 指令、token URL 警語與 `--port`。
- [`SECURITY.md`](SECURITY.md)：新增 Web 變體檢核（localhost、token、Host/Origin、CSP、body 上限、子程序環境過濾、啟動 URL 例外）。
- [`DECISIONS.md`](DECISIONS.md)：新增 `ADR-007`（opt-in 本機 localhost 服務，對 `ADR-006`「不開 TCP 埠」的明示例外），並註記 `ADR-006` 限制欄之 `--prompt-key` 更正。
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)：`node --check` 與 `node --test` 納入 web script 與測試。

### Gate 2（三份獨立審查，`reviewed_sha = e083fd0`）

- Agent 1（安全）：初審 `BLOCK`（`SEC-1` 子程序 env 未脫敏、`SEC-2` Host/Origin 無測試）→ 修正於 `daa7ab8` → delta `APPROVE` → 第二輪 delta `APPROVE`。
- Agent 2（衝突與回歸）：`APPROVE`（Owned Paths、無越界、`changelog` 未動、無共享檔衝突、TUI 無回歸）→ delta2 `APPROVE`。
- Agent 3（目標與防漂移）：初審 `BLOCK`（`B1` UI 文案與實作不符）→ 修正於 `e083fd0`（加防回歸斷言）→ delta2 `APPROVE`。
- 最終 0 個 A／B 級。Gate 3：Developer 於 2026-12-14 明確批准合併，並追認 `ADR-007` 為 Non-Goal 2 之明示例外。

### 接受之殘項（Gate 3）

- `C`：chunked body 未提前斷線（仍受 64KB 上限與 Node `requestTimeout`）；`sanitizeChildEnv` 未涵蓋 `*_KEY`／`CREDENTIALS`／`*_PAT`；CSP 未套用於靜態資源（已套用 `nosniff`）。
- `D`：`/api/report` 前端未提供入口；`>512` 字元 key 尾段不參與脫敏；loopback 任意埠之 `Origin` 寬鬆；`--open` 與瀏覽器端到端未自動化。
- `E`：README 對 plan 08 描述未含 §8；`PROJECT_CONTEXT` Non-Goal 2 未加註例外（不在 Owned Paths）。

### 測試與驗證（Tests / Evidence）

- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/leader-ui.test.mjs tests/leader-ui-web.test.mjs`：PASS（44/44；web 12/12）。
- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK trackedFiles=43`）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td014web --main main`：PASS（`SCOPE_OK`，7 檔）。
- `git diff --check`：PASS（無空白錯誤）。
- CLI 煙霧：`GET /`→`401`；`?token=`→`200`＋CSP；`/api/status` 無 token→`401`、有 token→`200` 且摘要正確。

## v0.3.8 — 2026-12-14（Leader UI UX 潤飾：`--prompt-key`、REPL shell 提示、錯誤碼 — TD-014）

在不改變安全邊界的前提下，補強 Leader UI 的互動體驗：啟動時可隱藏輸入 API Key、REPL 不再把 shell 設定指令當成需求、缺檔錯誤保留錯誤碼但不輸出堆疊。

### 新增（Added）

- [`scripts/leader-ui.mjs`](scripts/leader-ui.mjs)：`--prompt-key` 以 TTY 隱藏輸入讀取 Key（需 TTY；非 TTY exit 2）；與 `--status`／`--report`／`--dry-run`／`--key-stdin`／`--input -` 互斥；REPL 對 `$env:`／`set X=`／`set /p X=`／`export X=` 只提示「請先在終端設定環境變數」，不執行任何指令。
- [`tests/leader-ui.test.mjs`](tests/leader-ui.test.mjs)：新增 `--prompt-key` 互斥、`isShellCommand` 邊界（含英文自然語言反例）、`promptHidden` 正向不回顯、缺檔 `ENOENT` 等測試（32/32）。

### 變更（Changed）

- [`scripts/leader-ui.mjs`](scripts/leader-ui.mjs)：`--report`／`--once --input` 缺檔錯誤保留 `error.code`（如 `ENOENT`）但不輸出 node 堆疊；help 的 API Key 段補列 `--prompt-key`。
- [`plans/08-td-014-leader-ui-plan.md`](plans/08-td-014-leader-ui-plan.md)：§1.1、§4、§5、§7 同步 `--prompt-key` 與互斥條件。
- [`README.md`](README.md)：Quick Start 補 `--prompt-key`，並提醒 `cmd.exe` 的 `set /p` 會回顯字元。

### Gate 2（三份獨立審查，`reviewed_sha = b4f71c2`）

- Agent 1（安全）：`APPROVE`（隱藏輸入、全程互斥、無網路／落檔）。
- Agent 2（衝突與回歸）：`APPROVE`（32/32 測試、merge-tree 對 base 零衝突、plan／README／help 一致）。
- Agent 3（目標與防漂移）：`APPROVE`（前輪 B 級文件漂移已修）。
- 0 個 A／B 級；C/D/E 為可用性與文件註記。

### 測試與驗證（Tests / Evidence）

- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/leader-ui.test.mjs`：PASS（32/32）。
- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK`）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td014b --main main`：PASS（`SCOPE_OK`，4 檔）。
- `git merge-tree --write-tree 86e5d8a feat/td-014-leader-ui-polish`：exit 0（零衝突）。
- Gate 3：Developer 於 2026-12-14 明確批准合併。

## v0.3.7 — 2026-12-14（Leader UI：零依賴本機 TUI 與 session-only API Key — TD-014）

新增 Developer 可直接使用的本機 Leader UI：輸入需求／指令、取得固定六欄位 Leader 輸出，並以安全方式注入 API Key；維持零第三方依賴、不開 TCP 埠、不常駐、預設不連網。

### 新增（Added）

- [`scripts/leader-ui.mjs`](scripts/leader-ui.mjs)：零依賴 TUI（REPL、`--once`、`--status`、`--report`、`--dry-run`、`--help`）；API Key 僅接受 `LEADER_UI_API_KEY`／`--key-env`／`--key-stdin`，`--api-key` 與藏在其他選項值後的形式一律 exit 2；`redactSecret`／`SafeWriter` 覆蓋 stdout／stderr／REPL；`--dry-run` 只印命令、不建租約。
- [`tests/leader-ui.test.mjs`](tests/leader-ui.test.mjs)：密鑰不洩漏、argv 繞過、REPL 脫敏、報告格式、缺檔受控錯誤、dry-run 無副作用等 14 個測試。
- [`plans/08-td-014-leader-ui-plan.md`](plans/08-td-014-leader-ui-plan.md)：目標、威脅模型、互動契約與驗收。

### 變更（Changed）

- [`README.md`](README.md)：檔案導覽與 Quick Start 加入 Leader UI 與測試。
- [`SECURITY.md`](SECURITY.md)：新增本機 UI API Key 政策（來源、禁止落檔、redaction、截圖／history、網路例外）。
- [`DECISIONS.md`](DECISIONS.md)：新增 `ADR-006`（零依賴 TUI、session-only Key、不連網）。
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)：納入 `leader-ui` 的 `node --check` 與測試。
- [`plans/00-handoff-index.md`](plans/00-handoff-index.md)、[`To Do List.md`](To%20Do%20List.md)：登記並歸檔 `TD-014`。

### Gate 2（三份獨立審查，`reviewed_sha = 5dccdf0`）

- Agent 1（安全）：`APPROVE`（delta 重審；B 級「`--input --api-key=` 繞過／ENOENT 堆疊」已修復）。
- Agent 2（衝突與回歸）：`APPROVE`（27/27 測試、`merge-tree` 對 base 零衝突）。
- Agent 3（目標與防漂移）：`APPROVE`（AC 全數成立、無越界）。
- 0 個 A／B 級；C/D/E 級為可用性與文件註記（錯誤碼保留、通道一致性、fixture 命名）。

### 測試與驗證（Tests / Evidence）

- `node --check scripts/leader-ui.mjs`、`node --check tests/leader-ui.test.mjs`：PASS。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/leader-ui.test.mjs`：PASS（27/27）。
- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK`）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td014 --main main`：PASS（`SCOPE_OK`，9 檔）。
- `git merge-tree --write-tree 608bc15 feat/td-014-leader-ui`：exit 0（零衝突）。
- Gate 3：Developer 於 2026-12-14 明確批准合併。

## v0.3.6 — 2026-12-14（TD-006 post-merge Gate 2 重審通過與 Gate 3 追認）

完成 `TD-006` 的 post-merge 治理閉環：兩個 B 級 finding 已由 TD-011／TD-008 關閉，對目前 `main`（`be559b5`）重跑三份獨立審查，全數 `APPROVE`，並由 Developer 明確批准 Gate 3 追認。

### 重審結果（三份獨立審查，`reviewed_sha = be559b5`）

| 角色 | Verdict | 前次 finding | 結論 |
| :--- | :--- | :--- | :--- |
| Agent 1（安全） | `APPROVE` | `CI-TD006-01`／`GA-TD006-01` → `FIXED`；`GA-TD006-02` → `FIXED` | 五份治理文件條文一致；無臨時歸檔例外 |
| Agent 2（衝突與回歸） | `APPROVE` | 同上 → `FIXED` | 12/12 測試、`merge-tree` 零衝突、11 檔 docs-only、歷史 changelog 未改寫 |
| Agent 3（目標與防漂移） | `APPROVE` | 同上 → `FIXED` | `plans/04...` §1.7 十項驗收全數達標 |

### 變更（Changed）

- [`To Do List.md`](To%20Do%20List.md)：`TD-006` 完成行更新為「Gate 3 追認完成（`v0.3.6`）、三份 `APPROVE`、`reviewed_sha = be559b5`、B#1／B#2 已關閉」。
- [`plans/00-handoff-index.md`](plans/00-handoff-index.md)：`04`／`TD-006` 狀態更新為「已完成；post-merge Gate 2 三份 `APPROVE`、Gate 3 追認（`v0.3.6`）」。

### 殘留 C/D/E 級（非阻斷，已記錄）

- `plans/04...:429` 章節殘句、`docs/REVIEW_AGENTS.md:28` 硬編 `plans/04` 路徑、`v0.3.0` 錨點 4/4 歷史註記、`REVIEW_AGENTS.md:87` 章節號引用等，留待後續文件潤飾 TD。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base 79cf10a`：PASS（`CI_GUARD_OK`，`changelogChecked=true`）。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：PASS（12/12）。
- `git diff --check 79cf10a..126db5e`：PASS（無空白錯誤）。
- `git merge-tree --write-tree 126db5e be559b5`：exit 0（零衝突）。
- Gate 3：Developer 於 2026-12-14 明確批准 TD-006 追認。

## v0.3.5 — 2026-12-14（審查協議條文加固 R-01～R-04 與 TD-006 B#1 關閉 — TD-008）

統一 Tier 0／Tier 1／ADR 的縮減重審條文，補齊工件欄位、審查前建立、禁事後補記、repo 內連結與 SECURITY 全量重審 carve-out，並以測試守住跨文件一致性；同時關閉 TD-006 post-merge 稽核的 B#1。

### 變更（Changed）

- [`AGENTS.md`](AGENTS.md)：紅線 5 保留原有 Merge 三門檻，追加縮減重審工件規範（批准人／時間／受影響角色／理由／`reviewed_sha`、審查前建立、禁事後補記、Gate 3 與 `DECISIONS.md` 留痕、repo 內連結、SECURITY 不得縮減），行數維持 ≤120。
- [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)：§5.2 補齊工件欄位與禁止事後補記；新增 §5.5「SECURITY 類 finding 一律三方全量重審，不得以任何理由縮減；涉及安全敏感檔之縮減工件自動失效」。
- [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)：§6.6 同步為強化版條文，補齊工件、事前建立、內鏈與 SECURITY carve-out。
- [`DECISIONS.md`](DECISIONS.md)：D5 對齊上述工件與 SECURITY 規則。
- [`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)：D5 摘要（`:206`／`:460`）同步，避免援引較寬鬆版本。
- [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)：新增跨文件一致性測試，涵蓋 AGENTS／REVIEW_AGENTS／MULTI／DECISIONS／plans 的工件欄位、事後補記、外部 URL 與 SECURITY carve-out；舊版內容必然失敗。

### TD-006 B#1 關閉

- `CI-TD006-01`／`GA-TD006-01`（B）：`AGENTS.md:23` 紅線 5 與 Tier 1／D5 縮減重審例外不一致 → 已由本 TD R-03 對齊，並同步 `MULTI_AGENT_ORCHESTRATION.md` §6.6。
- `GA-TD006-02`（B）：`To Do List.md` 臨時歸檔例外 → 已由 TD-011 關閉。
- 兩個 B 級關閉後，TD-006 進入三份重審；通過後再呈交 Gate 3 追認。

### Gate 2（三份獨立審查，`reviewed_sha = 9f86fe9`）

- Agent 1（安全）：`APPROVE`（初版 B 級已修復後重審通過）。
- Agent 2（衝突與回歸）：`APPROVE`。
- Agent 3（目標與防漂移）：`APPROVE`（R-01～R-04 全數達標）。
- 0 個 A／B 級；C/D 級殘項（「核驗人」用語、commit 連結範圍、測試粒度、文件閉環）由 Gate 3 接受並留待後續文件潤飾。

### 測試與驗證（Tests / Evidence）

- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：PASS（12/12，含新一致性測試）。
- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK`，`changelogChecked=true`）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td008b --main main`：PASS（`SCOPE_OK`，6 檔）。
- `git merge-tree --write-tree 738d81b feat/td-008-review-protocol-hardening-v2`：exit 0（零衝突）。
- Gate 3：Developer 於 2026-12-14 明確批准合併，並接受 C/D 級殘項。

## v0.3.4 — 2026-12-14（TD-006 post-merge 治理缺口結案 — TD-011）

處理 `TD-006` 在缺少本地 Gate 2 證據下已合併（`126db5e`）的治理缺口：補做 post-merge 三獨立審查、移除 `To Do List.md` 的「臨時歸檔」例外、更新交接索引狀態，並把 2 個 B 級 finding 對映到後續修復 TD。`v0.3.0` 歷史完全不動。

### 變更（Changed）

- [`To Do List.md`](To%20Do%20List.md)：移除「臨時歸檔」例外，恢復「Gate 3 批准且 Merge 後方可移入已完成」單一規則；`TD-011` 條目改寫為 post-merge 治理缺口結案；`TD-006` 狀態如實標為「稽核中：B#2 已由 TD-011 關閉，B#1 待 TD-008」。
- [`plans/00-handoff-index.md`](plans/00-handoff-index.md)：`04`／`TD-006` 狀態更新為「已合併 `126db5e`（`v0.3.0`）；post-merge Gate 2 稽核中」。

### Post-Merge Gate 2 稽核結果（`reviewed_sha = 126db5e`）

| 角色 | Verdict | 主要發現 |
| :--- | :--- | :--- |
| Agent 1（安全） | `APPROVE` | 0 A／0 未豁免 B；C：重審例外需留痕、`To Do List` 臨時歸檔治理縫隙、v0.3.0 錨點 4/4 漏列 |
| Agent 2（衝突與回歸） | `APPROVE` | 11 檔 docs-only、merge-tree 零衝突、測試與守衛通過；B：`AGENTS.md:23` 紅線 5 與 Tier 1／D5 縮減重審例外不一致（`CI-TD006-01`） |
| Agent 3（目標與防漂移） | `BLOCK` | B#1：`AGENTS.md:23` 同上（`GA-TD006-01`）；B#2：`To Do List.md:45` 臨時歸檔例外（`GA-TD006-02`）；另有 C/D 級文件殘項 |

### Finding 定義與修復對映

- `CI-TD006-01`／`GA-TD006-01`（B）：`AGENTS.md:23` 紅線 5 的絕對「三份 APPROVE」表述與 `docs/MULTI_AGENT_ORCHESTRATION.md:225`、`docs/REVIEW_AGENTS.md:88`、`DECISIONS.md` D5 的「縮減重審」例外互相矛盾；由 `TD-008` R-03 修復（同步補「SECURITY 類 finding 一律三方全量重審」）。
- `GA-TD006-02`（B）：`To Do List.md:45` 允許 Gate 3／Merge 前移入已完成並自我授權「臨時歸檔」例外；由 `TD-011` 修復（已移除）。
- `O-03` 對映：Gate 3 追認報告必須附前輪 A／B／C 報告；重審必須引用前次 finding ID 並標記 `FIXED`／`NOT FIXED`／`REGRESSED`（已保留於 `plans/04...` D5 與 `docs/REVIEW_AGENTS.md` §5）。
- 殘留 C/D/E 級：`plans/04...:429` 章節殘句、`plans/_template-plan.md` 派工欄位合併、`REVIEW_AGENTS.md:28` 硬編 `plans/04` 路徑等，已記錄供後續文件潤飾。

### Gate 2（TD-011 本身，三份獨立審查，`reviewed_sha = 7d27652`）

- Agent 1（安全）：`APPROVE`。
- Agent 2（衝突與回歸）：`APPROVE`。
- Agent 3（目標與防漂移）：`APPROVE`。
- 0 個 A／B 級；D 級殘項（finding ID 定義、`O-03` 對映、TD-006 區位）已於本條目與 To Do List 補記。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK`，`changelogChecked=true`）。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：PASS（11/11）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td011 --main main`：PASS（`SCOPE_OK`，2 檔）。
- `git merge-tree --write-tree afbe5c9 7d27652`：exit 0（零衝突）。
- Gate 3：Developer 於 2026-12-14 明確批准合併，並接受 D 級殘項。

## v0.3.3 — 2026-12-14（TD-006 計畫文件 C 級清整 — TD-009）

清整 `TD-006` 計畫書的失效敘述、章節編號與決策條文語氣，並補上可驗證的檢查指令；不改寫任何歷史版本，也不改變核心決策語意（D5 僅收緊並補 finding 追蹤）。

### 變更（Changed）

- [`plans/04-td-006-leader-single-interface-plan.md`](plans/04-td-006-leader-single-interface-plan.md)：D6 由假設語氣改為「已落實」；清理 `:368`／`:424`／`:445`／`:470` 的死條件句；2.1.G 提示詞編號由 `4.1／4.3／4.4／4.5` 改為實際的 `7.1／7.3／7.4／7.5`；2.5 節改為「新增 §7」並與範本對齊；D1 替代欄改為「無（`03` 已佔用）」；三處「下一編號維持 TD-007」改為「當時為 `TD-012`（TD-007～TD-011 已由 Developer 另立；現況以檔頭為準）」；D5 補上 Gate 3 報告／`DECISIONS.md` 記錄、`SECURITY` 全量重審與 finding ID 追蹤；結案檢查改為可用 `git merge-base --is-ancestor` 驗證。

### 證據註記

- `v0.3.0` 的內容錨點實測為 **5/5**（含 `ADR-005`）；原條目列舉 4/4 屬漏列。依「歷史版本 byte 級凍結」規則，**不修改 `v0.3.0` 任何字元**，僅於本條目補記。

### Gate 2（三份獨立審查，`reviewed_sha = 646f303`）

- Agent 1（安全，重審）：`APPROVE`。
- Agent 2（衝突與回歸）：`APPROVE`。
- Agent 3（目標與防漂移）：`APPROVE`。
- 0 個 A／B 級；C 級殘項 2 項（`:429` 章節殘句、D5 `SECURITY` 條款待 `TD-008` 補齊 SoT）已由 Developer 於 Gate 3 接受並留待後續 TD。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK`，`changelogChecked=true`）。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：PASS（11/11）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td009 --main main`：PASS（`SCOPE_OK`，1 檔）。
- `git diff --check`：PASS（無空白錯誤）。
- Gate 3：Developer 於 2026-12-14 明確批准合併，並接受上述 C 級殘項。

## v0.3.2 — 2026-12-14（`preflight-git.mjs` Git ref 白名單與 fail-closed 脫敏 — TD-004 / `SEC-2`）

補齊 Gate 2 Agent 1 於 TD-006 安全審查提出之 `SEC-2`：`inspectPreflight` 的 `main` 與 `claimLease` 的 `branch` 參數在進入任何 Git 操作前，必須通過與 `worktree-manager.mjs` 對齊的 ref 白名單，並以 fail-closed 與脫敏錯誤訊息回報。

### 變更（Changed）

- [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs)：新增並匯出 `validateGitRef()`（`SAFE_REF_RE`、禁前導 `-`、禁 `..`、空字串拒絕）；`detectBaseRef()` 的 `rev-parse --verify` 加上 `--end-of-options`；`inspectPreflight()` 於任何 Git 動作前驗證 `main`／`branch`，非法即回傳 `{ ok: false, error }`（CLI exit 2）；`claimLease()` 於碰撞檢查與租約寫入前驗證 `branch`，非法即拋錯且不落租約檔。
- [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)：新增合法／非法 ref、選項注入、shell 注入、換行／NUL、`inspectPreflight`／`claimLease` fail-closed、CLI exit code 與錯誤訊息脫敏測試。

### 安全（Security）

- 對所有使用者可控 ref 採白名單＋`execFileSync(..., { shell: false })`＋`--end-of-options` 參數邊界，關閉 `--upload-pack` 類選項注入與命令注入路徑。
- 驗證錯誤僅輸出欄位名稱與輸入長度，不回顯原始輸入，降低終端 escape／log injection 風險。
- 未新增依賴、未新增網路或常駐程序；未修改 `.github/`、`SECURITY.md` 或任何紅線檔案。

### Gate 2（三份獨立審查，`reviewed_sha = 09c5204`）

- Agent 1（安全）：`APPROVE`（0 個 A 級、0 個未豁免 B 級）。
- Agent 2（衝突與回歸）：`APPROVE`（11/11 測試、`merge-tree` 零衝突、無既有分支名回歸）。
- Agent 3（目標與防漂移）：`APPROVE`（`SEC-2` 逐條達標、`verify-scope` 零越界）。
- Gate 3：Developer 於 2026-12-14 明確批准合併。

### 測試與驗證（Tests / Evidence）

- `node --check scripts/preflight-git.mjs`、`node --check tests/governance-scripts.test.mjs`：PASS（exit 0）。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：PASS（11/11）。
- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK`）。
- `node scripts/ci-guard.mjs --base origin/main`：PASS（`CI_GUARD_OK`）。
- `node scripts/worktree-manager.mjs verify-scope`：PASS（`SCOPE_OK`）。
- `git merge-tree --write-tree origin/main sec/td-004-preflight-ref-whitelist`：exit 0（零衝突）。
- `git diff --check`：PASS（無空白錯誤）。

## v0.3.1 — 2026-12-14（GitHub 社群標準、MIT 授權、無障礙聲明與 Public 主幹保護 — TD-013）

配合倉庫正式轉為 Public，補齊 GitHub Community Standards 檢查表所有文件、MIT 授權與無障礙聲明，並正式啟用 `main` 分支保護規則。

### 新增（Added）

- [`LICENSE`](LICENSE)：新增 MIT 開源授權條款（`Copyright (c) 2026 whitegod5487`）。
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)：採用 Contributor Covenant v2.1 社群行為準則並指向 Repository 私密回報窗口（無個人電子郵件外洩）。
- [`CONTRIBUTING.md`](CONTRIBUTING.md)：補充貢獻前必讀清單、Worktree 隔離、`TD-XXX` PR 標題規範、提交前本機必測指令與四方 Merge Gate 說明。
- [`ACCESSIBILITY.md`](ACCESSIBILITY.md)：新增無障礙使用聲明、純文字／非色盲依賴 CLI 規範、支援環境、已知限制與障礙回報方式。
- [`.github/ISSUE_TEMPLATE/bug_report.yml`](.github/ISSUE_TEMPLATE/bug_report.yml)、[`.github/ISSUE_TEMPLATE/feature_request.yml`](.github/ISSUE_TEMPLATE/feature_request.yml)、[`.github/ISSUE_TEMPLATE/config.yml`](.github/ISSUE_TEMPLATE/config.yml)：建立結構化 Defect／Feature Issue 表單與安全漏洞私密通報導引（停用空白 Issue）。

### 變更（Changed）

- [`README.md`](README.md)：於檔案導覽表同步登錄上述社群標準與 Issue 範本檔案。
- [`docs/agent-notes/worktree-and-platform.md`](docs/agent-notes/worktree-and-platform.md) 與 [`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md)：更新 `Last Verified` 為 `2026-12-14`，並於 `NOTE-003` 補註倉庫轉為 Public 後已正式透過 `gh api` 啟用 `main` Branch Protection。
- [`To Do List.md`](To%20Do%20List.md)：登錄已完成項目 `[C] TD-013`（`v0.3.1`）並將 `下一個可用編號` 更新為 `TD-014`。

### 安全（Security）

- `.github/ISSUE_TEMPLATE/config.yml` 設定 `blank_issues_enabled: false`，引導安全漏洞改走 GitHub Security Advisories 私密通報；公開文件零個人電子郵件／PII 外洩。
- GitHub `main` Branch Protection 已啟用：`enforce_admins=true`、`required_status_checks.strict=true`（綁定 `Governance, Anti-Rot & Security Guard` 與 `Downstream Project Build & Test Checks`）、禁止 force-push 與刪分支、要求對話解決。

### 測試與驗證（Tests / Evidence）

- 執行 `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：PASS（`DOCS_VERIFY_OK (v0.3.1)`）。
- 執行 `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-013: Add GitHub community standards, MIT license, and accessibility policy"`：PASS（`CI_GUARD_OK`）。
- 執行 `node scripts/worktree-manager.mjs verify-scope --agent worker-td013 --main main`：PASS（`SCOPE_OK`）。
- 執行 `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：PASS（10/10）。

## v0.3.0 — 2026-12-13（Leader 單一互動介面與 Gate 2 自動調度協議 — TD-006）

建立 Developer → Leader → Worker／Reviewer 的單一互動模型：Developer 只與 Leader 對話；Leader 純協調不寫業務碼，以 Cut & Dispatch 契約多工派工；Worker 完成 Gate 1 與 `verify-scope` 後，由 Leader／Review Dispatcher 自動調度三個全新上下文審查 Agent 完成 Gate 2，最終由 Leader 彙整呈交 Gate 3。

### 新增（Added）

- [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)：新增 Leader 作為 Developer 單一互動介面與純協調鐵律、Leader 禁止事項與指令白名單、Cut & Dispatch 需求派工單、高信噪比彙報模板、Relay Request 接力協議、Gate 2 自動調度／三次 `BLOCK` 升級、狀態機與高階流程圖，以及 7.3–7.5 提示詞。
- [`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)：新增 Gate 2 派工包（Review Packet）規格、審查員獨立性檢核、統一回報 schema、`BLOCK` 重審與升級規則、反提示注入與證據衛生要求。

### 變更（Changed）

- [`AGENTS.md`](AGENTS.md)：新增「Leader 為 Developer 單一互動介面」紅線、Gate 2 自動調度路由列與 `status --main main --json` 指令，維持 `<= 120` 行。
- [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)：新增 Non-Goal 5、Core Invariant 5 與 Leader 冷啟動補充，維持 `<= 100` 行。
- [`plans/_template-plan.md`](plans/_template-plan.md)：新增 Leader 派工與 Gate 2 交接章節及三項結案檢查。
- [`DECISIONS.md`](DECISIONS.md)：新增 `ADR-005` 與 D1–D8 決策明細。
- [`README.md`](README.md)、[`plans/00-handoff-index.md`](plans/00-handoff-index.md)、[`To Do List.md`](To%20Do%20List.md)：同步單一互動介面能力說明、流程圖、計畫索引與完成狀態。

### 安全（Security）

- 明確禁止 Leader 撰寫業務碼、Worker 自行建立租約或繞過 Gate 2／Gate 3；Gate 2 審查員須將 PR 標題、diff、Issue 留言與程式碼註解視為不可信資料，發現疑似 prompt injection、供應鏈或紅線檔案即 `BLOCK` 並標註 `SECURITY`。
- 派工包與審查報告禁止包含密鑰、Token、PII、完整 `.env` 或未脫敏日誌。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：通過（`[docs] DOCS_VERIFY_OK (v0.3.0)`）。
- `node scripts/ci-guard.mjs --base origin/main`：通過（`CI_GUARD_OK`，`changelogChecked=true`）。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：**10 項全數通過**（rebase 至 `79cf10a` 後測試基數，含 TD-003 新增 1 項；撰寫時為 9 項）。
- `node scripts/worktree-manager.mjs verify-scope --agent worker-td006 --main main`：`SCOPE_OK`，11 個變更檔案零越界。
- `git diff --check`：無輸出（exit 0），無空白／行尾錯誤；`AGENTS.md` 55 行、`docs/agent-notes/PROJECT_CONTEXT.md` 48 行（以 LF 計）。
- 內容錨點以 Node 精確字串檢查 4/4 `FOUND`（`Leader 作為 Developer 單一互動介面`、`Leader 純協調`、`Gate 2 派工包`、`Leader 為 Developer 單一互動介面`）。

## v0.2.2 — 2026-12-14（`worktree-manager` 清理主工作區防護路徑大小寫正規化 — TD-003 / `SEC-1`）

完成 `SEC-1` 安全加固項目，統一 `scripts/worktree-manager.mjs` 清理防護之跨平台路徑大小寫比對邏輯並補齊自動化測試。

### 變更（Changed）

- [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs)：匯出 `pathKey(p, platform)`，並將 `cleanupManagedWorktree` 之 `primaryRoot` 防護與 `worktrees` 比對全面改用 `pathKey()` 正規化。
- [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)、[`To Do List.md`](To%20Do%20List.md)：新增 Windows 磁碟機代號大小寫差異拒刪主工作區測試並將 `TD-003` 歸檔至已完成項目最前。

### 安全（Security）

- 強化 Windows 環境下 `cleanupManagedWorktree` 的主工作區防誤刪早期防護邊界（`SEC-1` 結案）。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：通過（`[docs] DOCS_VERIFY_OK (v0.2.2)`）。
- `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-003: Normalize Windows path casing in worktree cleanup primary-root guard (SEC-1)"`：通過（`CI_GUARD_OK`）。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：10 項測試全數通過。

## v0.2.1 — 2026-12-13（Pull Request `TD-XXX` 標題命名規範與 CI 自動檢核 — TD-005）

導入 Pull Request 標題強制以 `TD-XXX` 命名之規範與 CI 自動化檢核，讓所有 PR 標題與待辦編號保持可追溯的一致關聯。

### 新增（Added）

- [`scripts/ci-guard.mjs`](scripts/ci-guard.mjs)、[`plans/03-td-005-pr-title-convention-plan.md`](plans/03-td-005-pr-title-convention-plan.md)：新增 `PR_TITLE_RE`、`checkPrTitle`、`--pr-title` 與 `--pr-title-env` 檢查與實作計劃書。

### 變更（Changed）

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)：`pull_request` 加入 `types: [opened, synchronize, reopened, edited]`，並透過 `env: PR_TITLE` 傳入 `ci-guard.mjs --pr-title-env PR_TITLE` 自動檢核 PR 標題。
- [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`.github/pull_request_template.md`](.github/pull_request_template.md)、[`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)、[`To Do List.md`](To%20Do%20List.md)、[`plans/00-handoff-index.md`](plans/00-handoff-index.md)、[`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)：補齊 PR 標題 `TD-XXX` 規範、範本提示、CI 排錯指南及 9 項測試覆蓋。

### 安全（Security）

- 嚴格遵守 [`SECURITY.md`](SECURITY.md) 領域 7：`github.event.pull_request.title` 僅經 `env: PR_TITLE` 傳遞並由 `--pr-title-env` 讀取，完全禁止直接拼接進 `run:` Shell 指令。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs --max-stale-days 90 --strict`：通過（`[docs] DOCS_VERIFY_OK (v0.2.1)`）。
- `node scripts/ci-guard.mjs --base origin/main --pr-title "TD-005: Enforce Pull Request TD-XXX naming convention and CI check"`：通過（`CI_GUARD_OK`）。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：9 項測試全數通過。

## v0.2.0 — 2026-12-13（六大 Harness 治理機制升級 — TD-002）

全面升級 `universal-template` 多 Agent 協作與防漂移架構，落地多 Worktree 並行與資源隔離、Leader-Worker 主從編排控制、[`AGENTS.md`](AGENTS.md) 漸進式披露、防漂移專案記憶、CI 安全守衛與自動化文檔防腐機制。

### 新增（Added）

- [`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs)、[`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md)：新增 8 大並行編排子指令（`create`/`brief`/`checkpoint`/`verify-scope`/`status`/`heartbeat`/`cleanup`/`gc`）、Slot/Port 隔離（`.worktree-env.json`）、`ownedPaths` 範圍硬檢查與 `N×N` `git merge-tree` 交叉衝突矩陣。
- [`docs/agent-notes/PROJECT_CONTEXT.md`](docs/agent-notes/PROJECT_CONTEXT.md)、[`docs/agent-notes/INDEX.md`](docs/agent-notes/INDEX.md)、[`docs/agent-notes/_template-note.md`](docs/agent-notes/_template-note.md)、[`docs/agent-notes/worktree-and-platform.md`](docs/agent-notes/worktree-and-platform.md)：建立 60 秒冷啟動與防漂移專案記憶架構（鎖定 Non-Goals、Core Invariants、`Scope Paths` 與 `Last Verified`）。
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml)、[`scripts/ci-guard.mjs`](scripts/ci-guard.mjs)、[`docs/CI_PIPELINE.md`](docs/CI_PIPELINE.md)、[`docs/DOC_GOVERNANCE.md`](docs/DOC_GOVERNANCE.md)：新增最小權限＋40 字元 SHA 釘選之 CI 自動化流程、紅線追蹤／密鑰特徵／`changelog.md` 歷史不可變守衛與文檔防腐手冊。
- [`tests/governance-scripts.test.mjs`](tests/governance-scripts.test.mjs)：新增涵蓋並發衝突、Worktree 編排、防漂移記憶、文檔防腐與 CI 守衛之零依賴整合測試套件。

### 變更（Changed）

- [`AGENTS.md`](AGENTS.md)：重構為 `<= 120` 行 Tier 0 漸進式披露路由憲章，移除重複細節並單一真相化至 `docs/` Tier 1 手冊。
- [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs)、[`scripts/verify-docs.mjs`](scripts/verify-docs.mjs)：新增任務／分支防撞、`--paths` 範圍重疊與 `--heartbeat` 續租；擴充行數預算、`PROJECT_CONTEXT.md` 結構、全庫 Markdown 死鏈、`README.md` 導覽同步、記憶錨點與優先級單調性驗證。
- [`README.md`](README.md)、[`DECISIONS.md`](DECISIONS.md)、[`To Do List.md`](To%20Do%20List.md)、[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)、[`plans/00-handoff-index.md`](plans/00-handoff-index.md)、[`plans/_template-plan.md`](plans/_template-plan.md)、[`.github/pull_request_template.md`](.github/pull_request_template.md)、[`tests/baseline.test.mjs`](tests/baseline.test.mjs)：同步更新六大機制架構文件、待辦歸檔與設計決策（`ADR-003`、`ADR-004`）。

### 安全（Security）

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) 強制 `permissions: contents: read`、40 字元 Commit SHA 釘選與 `env:` 參數傳遞（無 `pull_request_target` 與 Script Injection）；[`scripts/worktree-manager.mjs`](scripts/worktree-manager.mjs) 全程採用 `execFileSync`（`shell: false`）、輸入白名單與路徑穿越防禦。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs --max-stale-days 90`：通過（`[docs] DOCS_VERIFY_OK (v0.2.0)`）。
- `node scripts/ci-guard.mjs --base origin/main`：通過（`CI_GUARD_OK`）。
- `node --check`（全部 4 支腳本與 2 支測試檔）：通過。
- `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs`：8 項測試全數通過。

## v0.1.1 — 2026-12-13（專案初始化、佔位符實體化與零依賴基線測試 — TD-001）

完成 `TD-001` 專案初始化，建立 `.gitignore` 紅線防護、實體化全庫專案設定與指令佔位符、補充 `gh` CLI 遠端與 Branch Protection 設定指南、新增零依賴基線自動化測試並統一為標準書面繁體中文。

### 新增（Added）

- [`.gitignore`](.gitignore)、[`plans/01-td-001-project-init-plan.md`](plans/01-td-001-project-init-plan.md)：建立根目錄紅線排除規則（含 `.worktree-env.json`）與 `TD-001` 任務計劃書。
- [`tests/baseline.test.mjs`](tests/baseline.test.mjs)：新增零第三方依賴基線測試套件，涵蓋 `verifyDocs`、`preflight-git.mjs` 分支／Worktree 隔離與全庫零殘留專案佔位符檢查。

### 變更（Changed）

- [`AGENTS.md`](AGENTS.md)、[`SECURITY.md`](SECURITY.md)、[`README.md`](README.md)、[`DECISIONS.md`](DECISIONS.md)、[`To Do List.md`](To%20Do%20List.md)、[`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)、[`plans/00-handoff-index.md`](plans/00-handoff-index.md)、[`plans/_template-plan.md`](plans/_template-plan.md)、[`.github/pull_request_template.md`](.github/pull_request_template.md)、[`.gitignore.template`](.gitignore.template)：實體化專案設定與檢查指令佔位符，補充 `gh` CLI 初始化與 Branch Protection 指令，並統一為標準書面繁體中文。

### 安全（Security）

- 啟用根目錄 [`.gitignore`](.gitignore) 封鎖 `.env`、金鑰、憑證、資料庫、日誌、`.agent-locks/` 與 `.worktree-env.json`；全套腳本與測試維持零第三方 npm 依賴。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs`：通過（`[docs] DOCS_VERIFY_OK (v0.1.1)`）。
- `node --check`（`scripts/preflight-git.mjs`、`scripts/verify-docs.mjs`、`tests/baseline.test.mjs`）：通過。
- `node --test tests/baseline.test.mjs`：4 項測試全數通過。
- `node scripts/preflight-git.mjs --main main`：通過（`MODE=WORKTREE`）。

## v0.1.0 — YYYY-MM-DD（專案治理與安全基線初始化）

導入通用型 AI-Agent 專案治理範本，建立 GitHub Branch／Worktree 隔離機制、[`SECURITY.md`](SECURITY.md) 雙階段安全審查、三個獨立 Agent 驗證與 Developer Merge Gate 流程。

### 新增（Added）

- [`AGENTS.md`](AGENTS.md)、[`SECURITY.md`](SECURITY.md)：建立 AI 開發憲章、七大安全審查清單與四方 Merge Gate 規範。
- [`docs/GITHUB_WORKFLOW.md`](docs/GITHUB_WORKFLOW.md)、[`docs/REVIEW_AGENTS.md`](docs/REVIEW_AGENTS.md)：建立 GitHub 分支保護、並發 Worktree 隔離、無破壞性衝突檢測與獨立審查 Agent 提示詞庫。
- [`scripts/preflight-git.mjs`](scripts/preflight-git.mjs)、[`scripts/verify-docs.mjs`](scripts/verify-docs.mjs)：新增開工前並發檢查與文件版本一致性驗證腳本。

### 安全（Security）

- Gate 1／Gate 2 安全審查標準啟用，[`.gitignore.template`](.gitignore.template) 預設封鎖所有紅線檔案（`.env`、金鑰、資料庫、日誌與 `.agent-locks/`）。

### 測試與驗證（Tests / Evidence）

- `node scripts/verify-docs.mjs`：通過（`[docs] DOCS_VERIFY_OK (v0.1.0)`）。
