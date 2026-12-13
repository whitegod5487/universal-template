# Accessibility Statement —— 無障礙使用聲明（`universal-template`）

`universal-template` 致力於讓不同作業系統、終端機與輔助技術使用者，皆能無障礙地閱讀本專案的治理手冊並執行所有自動化腳本。

---

## 1. 無障礙設計承諾（Accessibility Commitment）

1. **語意化純文字優先**：所有治理手冊（`AGENTS.md`、`SECURITY.md`、`docs/`、`plans/`）均以結構清晰的標準 Markdown 撰寫，具備一致的標題層級，便於螢幕閱讀器（Screen Reader）跳轉瀏覽。
2. **圖表文字等價說明**：文件內含之 Mermaid 流程圖皆搭配對應的純文字章節、表格或條列步驟說明，即使讀屏工具或純文字終端機無法渲染 SVG 圖形，仍可完整取得等同資訊。
3. **非僅依賴顏色的 CLI 輸出**：所有腳本（`scripts/*.mjs`）皆輸出明確文字標籤（例如 `DOCS_VERIFY_OK`、`CI_GUARD_OK`、`SCOPE_OK`、`CREATE_OK`、`ERROR`、`APPROVE`、`BLOCK`），不靠終端機 ANSI 色彩區分成功或失敗。
4. **機器可讀 JSON 介面**：關鍵編排指令（如 `scripts/preflight-git.mjs --json`、`scripts/worktree-manager.mjs status --main main --json`）提供結構化 `--json` 輸出，便於輔助腳本與外部閱讀工具解析。
5. **零強制 GUI 相依**：所有建置與驗證流程皆可直接透過標準鍵盤命令列完成，不要求任何滑鼠操作或特定圖形介面工具。

---

## 2. 支援環境（Supported Environments）

- **執行時期**：Node.js 24+（零第三方依賴，標準 stdout/stderr 輸出）
- **終端機與作業系統**：
  - Windows（Windows PowerShell 5.1+、PowerShell 7+、Windows Terminal）
  - macOS（Terminal.app、iTerm2、zsh/bash）
  - Linux（標準 POSIX shell、TTY 與無頭 CI 環境）
- **網頁介面**：支援 GitHub 標準 Markdown、Issue Forms 鍵盤導覽與高對比佈景主題。

---

## 3. 已知限制（Known Limitations）

1. **Mermaid 視覺流程圖**：[`README.md`](README.md) 與 [`docs/MULTI_AGENT_ORCHESTRATION.md`](docs/MULTI_AGENT_ORCHESTRATION.md) 內的 Mermaid 流程圖依賴瀏覽器或編輯器渲染支援；純文字環境請參閱同文件相鄰章節之文字步驟與指令表。
2. **寬版 Markdown 表格**：部分多欄表格在極窄終端機或高放大倍率視口中可能出現水平捲動；建議搭配編輯器的大綱檢視或折行模式閱讀。

---

## 4. 回報無障礙障礙（Reporting Accessibility Barriers）

若您在使用本專案文件、GitHub Issue 表單或 CLI 輸出時遇到任何無障礙障礙，歡迎透過下列管道回報：

1. 使用專案 [Bug Report Issue 範本](.github/ISSUE_TEMPLATE/bug_report.yml) 提交問題，並標註您使用的作業系統、終端機或輔助工具名稱、障礙重現步驟與期望改善方式。
2. 若涉及未公開敏感環境資訊，請先移除或遮罩敏感內容後再行提交。

專案維運者將於收到回報後檢視並排入 [`To Do List.md`](To%20Do%20List.md) 優先處理改善。
