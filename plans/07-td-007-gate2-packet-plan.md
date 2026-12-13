# `TD-007` Plan — Gate 2 派工包 CLI（`gate2-packet`）與測試

> 對應待辦：[`To Do List.md`](../To%20Do%20List.md) — `TD-007`
> 目標分支：`feat/td-007-gate2-packet-cli`
> 前置：`TD-006`（Leader 單一介面）、`TD-008`（審查協議加固）

## 1. 目標與非目標

### 1.1 目標

1. 將 [`docs/REVIEW_AGENTS.md`](../docs/REVIEW_AGENTS.md) §2 的 Review Packet 規格，升級為可機器檢核的零依賴 CLI。
2. `generate`：由租約與 git 產生標準派工包，未提供之測試／Gate 1 內容標記 `PENDING`，禁止虛構。
3. `validate`：檢核派工包與審查報告的必填欄位、SHA 格式、`PENDING` 佔位、原始 patch、密鑰特徵、外部連結與 SECURITY 縮減重審。
4. 接入 [`scripts/ci-guard.mjs`](../scripts/ci-guard.mjs) 的 `--gate2-packet` 與 GitHub Actions。

### 1.2 非目標

1. 不自動派工或呼叫 LLM；不產生審查結論。
2. 不修改 `scripts/worktree-manager.mjs`／`scripts/preflight-git.mjs`。
3. 不引入第三方依賴、不開網路服務、不寫入 `.agent-locks/`。

## 2. Owned Paths

| 檔案 | 動作 |
| :--- | :--- |
| `scripts/gate2-packet.mjs` | 新增（CLI：`generate`／`validate`） |
| `tests/gate2-packet.test.mjs` | 新增（單元＋CLI 整合） |
| `scripts/ci-guard.mjs` | 修改（`--gate2-packet`） |
| `.github/workflows/ci.yml` | 修改（`node --check` 與 `node --test`） |
| `docs/REVIEW_AGENTS.md` | 修改（§2 CLI 用法） |
| `docs/CI_PIPELINE.md` | 修改（檢核項目與指令） |
| `README.md` | 修改（導覽與 Quick Start） |
| `plans/07-td-007-gate2-packet-plan.md` | 新增（本檔） |
| `plans/00-handoff-index.md` | 修改（登記 `07`） |
| `To Do List.md`／`changelog.md` | Gate 3 後收尾（歸檔與版本條目） |

## 3. 派工包格式（機器可檢核）

```text
# Gate 2 Review Packet — TD-XXX
- task / plan / branch / base_sha / head_sha / reviewed_sha / round / previous_findings
- owned_paths / out_of_scope

## Diff Stat
## Changed Files
## Test Evidence
## Gate 1 Report
## Security Contact Points / Known Risks
```

- SHA 需 40 碼小寫十六進位（`--no-strict` 放寬至 7–40 碼，供舊資料相容）。
- `round > 1` 時 `previous_findings` 不可為 `none`。
- 任何 `PENDING`、`diff --git`、密鑰特徵、外部連結（含 protocol-relative `//`、`www.`、`javascript:`／`data:`／`mailto:`、`<a href>`）皆 `exit 1`。
- 標頭欄位重複、`plan` 缺漏、`round > 1` 缺前次 finding 皆拒絕；`diffStat` 等區塊以 `\\- ` 轉義防止偽造標頭。
- `--out` 僅允許 repo 內 `.md`，拒絕 `.git/`、`.agent-locks/`、`node_modules/`、`data/`、`backups/`、`dist/`、`build/`、`coverage/`、symlink 逃逸，以及覆寫非派工包既有檔案。

## 4. 審查報告 schema（§4.1）

`role`（security／conflict-regression／goal-anti-drift）、`verdict`（APPROVE／BLOCK）、`evidence`、`findings`（`none` 或含 `id`／`severity`／`file`／`line`／`description`）、`unresolved`、`reviewed_sha`。

- `security_finding: yes` 與 `reduced_review: yes` 同時出現即拒絕（對映 `TD-008` `R-03`）。

## 5. 威脅模型與安全觸點

| 風險 | 緩解 |
| :--- | :--- |
| 派工包洩漏密鑰／Token | `redactSecret` 差異比對；含密鑰特徵即拒絕 |
| 外部惡意連結注入審批 | 僅允許 repo 相對路徑或本 repo GitHub PR／Issue／Commit |
| 虛構測試通過 | `PENDING` 標記；validate 必定失敗 |
| CLI 參數注入 | `execFileSync('git', args, { shell: false })`、ref 白名單、禁前導 `-` 與 `..` |
| 越權寫檔 | 僅 `--out` 明確指定時寫入；不碰 `.agent-locks/` |

## 6. 驗收準則

1. `node --check scripts/gate2-packet.mjs`、`node --check scripts/ci-guard.mjs`、`node --check tests/gate2-packet.test.mjs` 通過。
2. `node --test tests/baseline.test.mjs tests/governance-scripts.test.mjs tests/gate2-packet.test.mjs` 全數通過（含既有 44 項與新增項目）。
3. `node scripts/verify-docs.mjs --max-stale-days 90 --strict` 與 `node scripts/ci-guard.mjs --base origin/main` 通過。
4. `node scripts/ci-guard.mjs --base origin/main --gate2-packet <valid.md>` 通過；不合格檔案 `exit 1`。
5. `node scripts/worktree-manager.mjs verify-scope --agent worker-td007 --main main` 通過。

## 7. 已知限制

- 僅做格式與政策檢核，不判斷 finding 的技術正確性。
- 報告 schema 為輕量文字解析，不支援 YAML／JSON 變體。
- `generate` 的 `base_sha` 依 `origin/<main>`；離線或無遠端時退化為本地 `<main>`。

## 8. Gate 2 重點

- Agent 1（安全）：密鑰／外部連結／注入／寫檔面。
- Agent 2（衝突與回歸）：`ci-guard` 既有行為、CI 整合、`node --test` 全綠。
- Agent 3（目標與防漂移）：是否只做 TD-007 範圍、是否把 CLI 誤當成自動核准或自動派工。
