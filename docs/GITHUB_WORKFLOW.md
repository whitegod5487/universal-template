# GITHUB_WORKFLOW.md —— GitHub 分支、Worktree 並發隔離與 Merge 流程

> 本手冊規範 `universal-template` 於 GitHub 上的標準協作流程：
> **任務前強制開 Branch／Worktree → Slot／Port 隔離與租約控管 → 雙重安全審查 ＋ 三獨立 Agent 驗證 → Developer 確認後 Merge。**
> 若需由 Leader Agent 協調多個並發 Worker 平行開發，請同步參閱 [`MULTI_AGENT_ORCHESTRATION.md`](MULTI_AGENT_ORCHESTRATION.md)。

---

## 1. GitHub Repository 保護設定與初始化（`gh` CLI / Branch Protection）

### 1.1 初次綁定 GitHub 遠端倉庫（當尚未設定 `origin` 時）

1. 確認已安裝並登入 GitHub CLI：
   ```bash
   gh --version
   gh auth login
   ```
2. 建立遠端倉庫並推送已核准的 `main` 分支（`--private` 或 `--public` 依專案需求擇一）：
   ```bash
   gh repo create universal-template --private --source . --remote origin --push
   ```

### 1.2 為 `main` 分支啟用 Branch Protection

於 GitHub Repository `Settings → Branches / Rulesets` 為 `main` 啟用以下規則（註：GitHub 個人 Free 方案之 Private 倉庫可能不支援 API 設定保護規則，需 Public 倉庫或 GitHub Pro／Team 方案）：

1. **Require a pull request before merging**：嚴禁任何人或 Agent 直接 push 至 `main`。
2. **Require status checks to pass before merging**：勾選 `verify-docs`、`project-checks`（見 [`CI_PIPELINE.md`](CI_PIPELINE.md)）。
3. **Require conversation resolution before merging**：所有審查留言必須解決後方可合併。
4. **Restrict deletions & Block force pushes**：防止主幹歷史被改寫或誤刪。
5. **Automatically delete head branches**：PR 合併後自動清理遠端任務分支。

```bash
gh api -X PUT "repos/$(gh repo view --json nameWithOwner -q .nameWithOwner)/branches/main/protection" \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["verify-docs", "project-checks"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "required_approving_review_count": 1
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
EOF
```

---

## 2. 分支、PR 標題與 Commit 規範

### Pull Request 標題格式（CI 強制檢查）

所有 Pull Request 標題必須以待辦編號 `TD-XXX` 開頭（由 `.github/workflows/ci.yml` 呼叫 `scripts/ci-guard.mjs --pr-title-env PR_TITLE` 自動檢核）：

- 單一任務：`TD-XXX` 或 `TD-XXX: <簡要摘要>`（亦支援 `—`、`-` 或空白分隔，例如 `TD-005: Enforce PR TD-XXX naming convention`）
- 多任務合併：`TD-XXX / TD-YYY: <簡要摘要>`
- 錯誤範例：`feat(ci): add check (TD-005)`、`td-005: lowercase`、`Update docs`（CI 將直接阻斷）

### 分支命名格式

`<type>/td-XXX-<short-kebab-slug>`（無 `TD` 編號時改為 `<type>/<short-kebab-slug>`）

| `<type>` | 用途 | 範例 |
| :--- | :--- | :--- |
| `feat` | 新功能 | `feat/td-012-export-csv` |
| `fix` | 修復 Bug | `fix/td-015-session-expiry` |
| `sec` | 安全加固／漏洞修復 | `sec/td-004-csrf-origin-check` |
| `refactor` | 重構（不改外部行為） | `refactor/td-018-fee-calculator` |
| `docs` | 文件與說明更新 | `docs/td-020-api-reference` |
| `test` | 測試補強 | `test/td-021-auth-e2e` |
| `chore` | 工具鏈／CI／依賴調整 | `chore/td-022-upgrade-eslint` |

### Conventional Commits 格式

`<type>(<scope>): <concise imperative summary> (TD-XXX)`

- 提交前強制檢查：`git status --short` 與 `git diff --cached --name-only`，確認無 `.env`、`*.key`、`*.db*`、`*.log`、`data/`、`dist/`、`.agent-locks/`、`.worktree-env.json` 等紅線檔案。

---

## 3. 開工前流程：Branch 與多 Worktree 並發隔離

### Step 1 — 同步遠端並執行 Pre-Flight 檢查

```bash
git fetch origin --prune
node scripts/preflight-git.mjs --branch <type>/td-XXX-<slug> --main main
```

### Step 2 — 建議使用 `worktree-manager.mjs` 統一管理並發生命週期（推薦）

於多 Agent 並發或需要 Slot／連接埠隔離時，直接於主工作區執行：
```bash
# 1. 建立隔離 Worktree、寫入 .worktree-env.json 並登記租約與 ownedPaths
node scripts/worktree-manager.mjs create --agent <agent-id> --task TD-XXX --branch <type>/td-XXX-<slug> --paths <csv> --strict-scopes

# 2. 新開或接手 Agent 取得冷啟動接手包
node scripts/worktree-manager.mjs brief --agent <agent-id>

# 3. 實作期間更新進度與續租
node scripts/worktree-manager.mjs heartbeat --agent <agent-id>
node scripts/worktree-manager.mjs checkpoint --agent <agent-id> --status active --note "<進度摘要>"

# 4. 送審前強制驗證未越界修改 ownedPaths
node scripts/worktree-manager.mjs verify-scope --agent <agent-id> --main main
```

> **手動後備流程（單一任務 Branch）**：僅於確認主工作區乾淨、無其他活躍租約且為單一開發任務時，方可使用 `git checkout -b <type>/td-XXX-<slug> origin/main` 並搭配 `node scripts/preflight-git.mjs --claim <agent-id> --task TD-XXX --branch <type>/td-XXX-<slug>`。
> **嚴禁干擾他人工區**：只要主工作區有未提交變更、非 `main` 分支或活躍租約，絕對不可執行 `git checkout`、`git stash` 或 `git reset`。

---

## 4. 衝突測試與整合驗證協議（供 Independent Agent 2 使用）

1. **自動化預檢**：執行 `node scripts/worktree-manager.mjs status --main main --json`，檢視與 `origin/main` 及所有活躍分支間的 `N×N` `git merge-tree --write-tree` 交叉衝突矩陣。
2. **手動驗證**：
   ```bash
   git fetch origin --prune
   git merge-tree --write-tree origin/main origin/<type>/td-XXX-<slug>
   ```
   - Exit code `0` 代表零文本衝突；非 `0` 代表衝突，必須回報 `BLOCK`。
3. **語意衝突與防腐檢查**：
   - 檢查 `To Do List.md` `TD-XXX` 編號、`plans/<序號>-*` 檔名與 `docs/agent-notes/*` 是否撞號或過期。
   - 執行 `node scripts/verify-docs.mjs --max-stale-days 90`、`node scripts/ci-guard.mjs --base origin/main` 與全套 `node --test` 測試。

---

## 5. GitHub PR 建立、Merge Gate 與 Worktree 安全回收

1. **建立 Pull Request**（套用 [`.github/pull_request_template.md`](../.github/pull_request_template.md)，標題必須以 `TD-XXX` 開頭）：
   ```bash
   gh pr create --base main --head <type>/td-XXX-<slug> --title "TD-XXX: <summary>" --body-file <pr-body.md>
   ```
2. **Gate 2 ＋ Gate 3**：依 [`REVIEW_AGENTS.md`](REVIEW_AGENTS.md) 取得 3 位獨立審查 Agent 全部 `APPROVE`、確認 CI 綠燈，並等待 Developer 明確批准 Merge。
3. **Merge 與安全清理**（僅於 Developer 批准後執行）：
   ```bash
   gh pr merge <PR_NUMBER> --merge --delete-branch
   git checkout main
   git pull --ff-only origin main
   node scripts/worktree-manager.mjs cleanup --agent <agent-id> --delete-branch
   node scripts/worktree-manager.mjs gc
   ```
