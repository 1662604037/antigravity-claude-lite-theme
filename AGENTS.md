# Antigravity Claude Lite Theme — 项目维护约定

## 项目定位
- 仓库：`https://github.com/1662604037/antigravity-claude-lite-theme`
- 作用：基于 [chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) 的轻量高性能扩展，通过 `user/custom.js` 注入 Claude 暖白配色、中英分体字体开关及远程热更新能力。
- 本机基座目录：`~/.gemini/antigravity/theme-patch`（`core/` 为基座只读内核，`user/custom.js` 为本扩展注入目标）。

## 核心文件
- `extension.js`：前端扩展主体（配色变量、分体字体、设置面板 UI、远程热更新引导与日志展示）。
- `install.mjs`：安装 / `--update` 远程热更新 / `--fonts` / `--uninstall` 脚本，安装时会同步独立更新脚本至 `~/.gemini/antigravity/theme-patch/user/claude-lite-update.mjs`。
- `package.json`：版本（`version`）与更新说明（`changelog` 数组）单一事实源。

## 发版与维护规范
1. **版本号三处同步**：每次发版需同步更新 `package.json` 的 `version`、`extension.js` 顶部的 `@ag-claude-lite-version` 以及 `EXT_VERSION`，并在 `package.json` 的 `changelog` 数组写 1～3 条简短说明。
2. **性能红线**：
   - 不使用全局通配符 `*`、深层 `:not(... *)` 或高开销 `text-shadow`。
   - `MutationObserver` 保持 `document.getElementsByClassName("agy-card").length === 0` 的 $O(1)$ 短路门控，不在聊天流式输出期间触发 DOM 查询。
   - Swarm 子帧（`window.top !== window`）仅注入样式，不挂载监听器和更新检查。
3. **本机验证流程**：改动后执行 `node --check extension.js && node install.mjs` 部署至本机并触发基座 `verify` 热重载验收，确认 `ok: true` 后再 `git commit` 与 `git push origin main`。
