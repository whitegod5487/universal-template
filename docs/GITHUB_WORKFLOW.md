# GITHUB_WORKFLOW.md —— GitHub 分支、Worktree 並發隔離與 Merge 流程

> 本手冊規範 `universal-template` 於 GitHub 上的標準協作流程：
> **任務前強制開 Branch → 並發偵測與 Worktree 自動隔離 → 雙重安全審查 ＋ 三獨立 Agent 驗證 → Developer 確認後 Merge。**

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

於 GitHub Repository `Settings → Branches / Rulesets` 為 `main` 啟用以下規則：

1. **Require a pull request before merging**：嚴禁任何人或 Agent 直接 push 至 `main`。
2. **Require status checks to pass before merging**：勾選 `verify-docs`、型別檢查、建置與測試 workflow。
3. **Require conversation resolution before merging**：所有審查留言必須解決後方可合併。
4. **Do not allow bypassing the above settings**（或嚴格限制僅維護人緊急使用）。
5. **Restrict deletions & Block force pushes**：防止主幹歷史被改寫或誤刪。
6. **Automatically delete head branches**：PR 合併後自動清理遠端任務分支。

亦可於推送 `main` 後使用 `gh api` 套用標準保護規則（Private 倉庫須確保方案支援 Branch Protection）：
```bash
gh api -X PUT "repos/$(gh repo view --json nameWithOwner -q .nameWithOwner)/branches/main/protection" \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": null,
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

## 2. 分支命名與 Commit 規範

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

- 提交前強制檢查：
  ```bash
  git status --short
  git diff --cached --name-only
  ```
  確認無 `.env`、`*.key`、`*.db*`、`*.log`、`data/`、`dist/`、`.agent-locks/`、`.worktree-env.json` 等紅線檔案。

---

## 3. 開工前流程：Branch 與並發 Agent Worktree 隔離

每次開始任務前，**不可**直接修改檔案，必須依順序執行：

### Step 1 — 同步遠端並執行 Pre-Flight 檢查

```bash
git fetch origin --prune
node scripts/preflight-git.mjs --branch <type>/td-XXX-<slug> --main main
```

`preflight-git.mjs` 會唯讀檢查以下五項並發訊號：
1. 主工作區是否有未提交變更（`git status --porcelain`）
2. 主工作區是否已處於非 `main` 分支（代表另一個任務或 Agent 正在使用該工作區）
3. 是否有其他活躍 Worktree（`git worktree list`）
4. `.git/` 是否存在鎖檔（如 `index.lock`、`HEAD.lock`）
5. `.agent-locks/*.json` 是否存在其他尚未過期的 Agent 工作租約

> **手動後備檢查指令（若不執行腳本）**：
> - PowerShell：`git status --porcelain; git branch --show-current; git worktree list; Get-ChildItem .git\*.lock -ErrorAction SilentlyContinue; Get-ChildItem .agent-locks\*.json -ErrorAction SilentlyContinue`
> - Bash：`git status --porcelain && git branch --show-current && git worktree list && ls -la .git/*.lock .agent-locks/*.json 2>/dev/null || true`

### Step 2 — 依判定開 Branch 或 Worktree

#### 情況 A：無其他 Agent 修改檔案（`MODE: BRANCH`）

```bash
git checkout main
git pull --ff-only origin main
git checkout -b <type>/td-XXX-<slug> origin/main
node scripts/preflight-git.mjs --claim <agent-id> --task TD-XXX --branch <type>/td-XXX-<slug>
```
（若尚未綁定遠端 `origin`，以本地 `main` 取代 `origin/main`。）

#### 情況 B：偵測到其他 Agent 正在修改檔案（`MODE: WORKTREE`）

> **警告**：只要主工作區有未提交變更、有其他活躍 `.agent-locks/*.json` 或主工作區正位於其他分支，**絕對不可**在主工作區執行 `git checkout`、`git stash` 或 `git reset`！

1. 於 repo 外層相鄰目錄建立獨立 Worktree：
   ```bash
   git worktree add -b <type>/td-XXX-<slug> ../universal-template-wt-td-XXX origin/main
   ```
   （若尚未綁定遠端 `origin`，以本地 `main` 取代 `origin/main`。）
2. 切換至新 Worktree 並登記租約：
   ```bash
   cd ../universal-template-wt-td-XXX
   node scripts/preflight-git.mjs --claim <agent-id> --task TD-XXX --branch <type>/td-XXX-<slug>
   ```
3. **本機環境設定提示（若專案需要）**：
   - Worktree 不會自動複製被 `.gitignore` 排除的檔案（如 `.env` 或本機測試依賴）。
   - 如需於 Worktree 執行測試或啟動服務，按需安裝依賴或從 `.env.example` 建立測試用環境檔；**嚴禁**將該等敏感／忽略檔案加入 Git。
4. 於該 Worktree 內完成全部編碼、測試、文件更新、Gate 1 安全審查與 Push：
   ```bash
   git push -u origin <type>/td-XXX-<slug>
   ```

---

## 4. 衝突測試與整合驗證協議（供 Independent Agent 2 使用）

任務完成並 Push 至遠端分支（或本地任務分支就緒）後，Independent Agent 2 必須對目標分支與 `main` 執行**無破壞性衝突檢查**（不可修改主幹，亦不可影響其他 worktree）：

### 4.1 Git 合併衝突無破壞檢測

```bash
git fetch origin --prune
```

- **方法 1（Git 2.38+ 推薦，純記憶體計算、零工作區改動）**：
  ```bash
  git merge-tree --write-tree origin/main origin/<type>/td-XXX-<slug>
  ```
  （若尚未綁定遠端 `origin`，以 `git merge-tree --write-tree main <type>/td-XXX-<slug>` 執行。）
  - Exit code `0`：代表與最新基準分支**無任何文本合併衝突**。
  - Exit code 非 `0`（輸出 `CONFLICT (...)`）：代表存在衝突，必須回報 `BLOCK`。

- **方法 2（舊版 Git 後備：建立一次性隔離測試 Worktree 模擬 Merge）**：
  ```bash
  git worktree add --detach ../_tmp-merge-check origin/main
  cd ../_tmp-merge-check
  git merge --no-commit --no-ff origin/<type>/td-XXX-<slug>
  # 檢查 exit code 與輸出；測試完成後立即還原並移除臨時 worktree：
  git merge --abort 2>/dev/null || true
  cd -
  git worktree remove --force ../_tmp-merge-check
  ```

### 4.2 語意衝突與並發分支檢查（Semantic Conflict Check）

即使 Git 文本無衝突，Agent 2 仍須檢查以下容易於合併後出事的邏輯／資源碰撞：
1. **其他進行中分支重疊**：列出所有未合併遠端／本地分支與活躍 worktree（`git branch -r --no-merged origin/main`、`git branch --no-merged main`、`git worktree list`），比對是否修改同一批核心檔案或 API 契約。
2. **序號／編號碰撞**：檢查資料庫 migration 檔名序號、`TD-XXX` 編號、`下一個可用編號`、`plans/<序號>-*` 檔名是否與主幹或並發 PR 撞號。
3. **版本與檔案一致性**：執行 `node scripts/verify-docs.mjs` 並確認全套 `node --check tests/baseline.test.mjs`、`node --check scripts/preflight-git.mjs`、`node --check scripts/verify-docs.mjs`、`node --test tests/baseline.test.mjs` 於合併預演基準下通過。

---

## 5. GitHub PR 建立與四方 Merge Gate

1. **建立 Pull Request**（套用 [`.github/pull_request_template.md`](../.github/pull_request_template.md)）：
   ```bash
   gh pr create --base main --head <type>/td-XXX-<slug> --title "<type>(<scope>): <summary> (TD-XXX)" --body-file <pr-body.md>
   ```
2. **執行三個獨立 Agent 審查（Gate 2）**：
   - 使用 [`docs/REVIEW_AGENTS.md`](REVIEW_AGENTS.md) 分別啟動 Agent 1（安全）、Agent 2（衝突與回歸）、Agent 3（目標達成），並將三份結果寫入 PR 內文或審查評論。
3. **呈交 Developer 最終確認（Gate 3）**：
   - 只有當 Gate 1 與 Gate 2 三位獨立 Agent 全部為 `APPROVE`，方可呈交「四方 Merge Gate 彙整報告」予 Developer。
   - **等待 Developer 明確回覆確認無衝突、可行及批准 Merge**。
4. **執行 Merge 與收尾**：
   ```bash
   # 僅於 Developer 明確批准後執行：
   gh pr merge <PR_NUMBER> --merge --delete-branch   # 或依專案政策改用 --squash
   ```
   隨後按 [`AGENTS.md`](../AGENTS.md) 第 6 節更新本地 `main`、移除 Worktree（`git worktree remove` + `git worktree prune`）並釋放 `.agent-locks/<agent-id>.json`。
