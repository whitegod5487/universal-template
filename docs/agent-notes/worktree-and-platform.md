# Worktree、跨平台與 GitHub 環境實務記憶

> **Scope Paths**: `scripts/preflight-git.mjs`, `scripts/worktree-manager.mjs`, `docs/GITHUB_WORKFLOW.md`
> **Last Verified**: 2026-12-13
> **Capacity**: Max 10 entries / 150 lines

---

### [NOTE-001] Windows PowerShell 5.1 指令串接與 `npm.ps1` 執行原則限制

- **現象／陷阱**：在本機 Windows PowerShell 5.1 環境執行 `&&`、`||` 會直接語法報錯；執行 `npm` 指令會因系統 ExecutionPolicy 停用 `.ps1` 而回報 `UnauthorizedAccess`；此外在剛開啟且尚未執行任何原生指令的新 PowerShell 會話中，PowerShell cmdlet（如 `Move-Item`）不會設定 `$LASTEXITCODE`（初始為 `$null`，而 `$null -ne 0` 為 `True`）。
- **根因**：PowerShell 5.1 原生不支援 Bash 的 `&&`/`||` 運算子，且 Windows 預設封鎖未簽署 `.ps1` 腳本。
- **標準解法**：
  1. 指令串接一律使用 `;` 分隔，且**僅於原生外部指令（如 `git`、`node`、`gh`）之後**檢查 `if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }`。
  2. 直接呼叫原生 `node.exe`（如 `node --check`、`node --test`、`node scripts/...`），完全不依賴 `npm.ps1`。
- **晉升／淘汰條件**：若專案全面轉移至 Linux/macOS 或 PowerShell 7+ 執行環境且無 Windows 5.1 開發者時淘汰；基本原則已於 `DECISIONS.md` (`ADR-002`) 固化。

---

### [NOTE-002] Git Worktree 共用 `.git` common-dir 與 `.agent-locks/` 解析機制

- **現象／陷阱**：在連結的 Worktree（例如 `../universal-template-wt-td-XXX`）內，`git rev-parse --show-toplevel` 回傳的是該 Worktree 目錄而非主工作區根目錄；若直接將 `.agent-locks/` 寫在 `show-toplevel` 下，不同 Worktree 的 Agent 將互相看不見對方的租約。
- **根因**：Git 所有關聯 Worktree 共用主工作區之 `--git-common-dir` 與 `git worktree list --porcelain` 首筆路徑。
- **標準解法**：`scripts/preflight-git.mjs` 與 `scripts/worktree-manager.mjs` 統一透過 `resolvePrimaryRoot` 解析主工作區根目錄，將 `.agent-locks/<agent-id>.json` 集中寫入主工作區根目錄下（已受 `.gitignore` 排除），而將各 Worktree 獨立的連線／環境偏移寫入該 Worktree 根目錄的 `.worktree-env.json`。
- **晉升／淘汰條件**：此不變量為多 Worktree 隔離基礎架構，只要維持 `preflight-git.mjs` 運作即應保留本筆記供後續維護人員對照。

---

### [NOTE-003] 新建倉庫本機 Git 身份與 GitHub Private Free 方案 Branch Protection API 限制

- **現象／陷阱**：在未設定全域 `git config --global user.name/email` 的環境中，`git commit` 會失敗；另外對 GitHub 個人 Free 方案建立的 **Private** 倉庫呼叫 `PUT /repos/.../branches/main/protection` 會回傳 `HTTP 403`（`Upgrade to GitHub Pro or make this repository public to enable this feature`）。
- **根因**：本機環境未預設全域 Git 使用者資訊；GitHub 帳號方案限制私人倉庫無法透過 API 啟用 Branch Protection。
- **標準解法**：
  1. 僅於目標倉庫執行本機設定（`git config --local user.name` / `user.email`），不擅自修改使用者 `--global` 設定。
  2. 若為私人倉庫且無 Pro 方案，於記錄 `403` 實測限制後，改以嚴格遵守本機 `AGENTS.md`、CI 檢查與 PR 流程作為防線（若升級 Pro 或改為 Public 倉庫再執行 `docs/GITHUB_WORKFLOW.md` 之 `gh api` 保護指令）。
- **晉升／淘汰條件**：當倉庫轉為 Public 或升級為 GitHub Pro／Team 並成功啟用遠端 Branch Protection 後，更新或移除對應條目。
