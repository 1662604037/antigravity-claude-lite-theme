# Antigravity Claude Lite Theme

基于 [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) 的**极简高性能 Claude 暖白主题与中英分体字体扩展包**。

## 为什么做这个扩展？

原版主题补丁为了兼容多皮肤与三端系统，`core/theme.css` 包含近 6,000 行复杂选择器和文字模糊阴影（`text-shadow`），在打开百轮以上长会话时容易引起 Chromium 样式重算卡顿。

本扩展不修改船板补丁原有的 `config.json` 预设与 `custom.css`（保留原补丁全部主题、汉化与热更新能力），仅通过 `user/custom.js` 注入约 70 行轻量 CSS 变量与核心组件样式；当你在顶部切回原版配色 `A` 时，可无卡顿地独立启用 Claude 暖白界面与分体字体。

## 功能特性

安装后，在 Antigravity **「系统设置 → 外观界面」** 中会新增三个独立开关（状态通过原生 `Storage.prototype` 持久化，重启不丢失）：

1. **轻量配色**：`[ 原生 | Claude 暖白 ]`
   - 复刻 `absolutely` 暖白画布（`#FCFCFB`）、暖燕麦侧栏（`#F7F5F0`）、陶土橙主按钮（`#D97757`）、输入框暖陶土描边、用户气泡、行内代码与引用块，剔除所有高开销 `text-shadow` 与深层选择器。
2. **英文字体**：支持预设（`原生默认` / `Anthropic Serif`）与本机全部系统字体
   - 分体模式下作用于英文与数字（选 `Anthropic Serif` 时代码/等宽同步使用 `Anthropic Mono`），不干扰中文。
3. **中文字体**：支持预设（`原生默认` / `跟随英文字体` / `霞鹜文楷` / `宋体`）与本机全部系统字体
   - **分体渲染**：中文字体通过 CSS `unicode-range` 仅接管 CJK 字符与中文标点，其余字符自然落到英文字体（例如 `Anthropic Serif` + `LXGW WenKai GB`）。
   - **单字体 / 合体字体**：若你使用中英合并字体，将中文字体设为「跟随英文字体」（或中英选同一字体），扩展会自动跳过 `unicode-range` 切片，原生直出单一字体族以保留完整的 Regular / Medium / Bold 多字重映射与标点一致性。
4. **远程热更新（免覆盖、免重启）**：
   - **界面内热更新**：设置面板新增「Claude 轻量扩展」版本行，支持点击「检查更新 → 立即热更新」，直接从 GitHub / jsDelivr 拉取最新 `extension.js` 并就地卸载旧版、热挂载新版（24 小时后台静默检查一次）。
   - **命令行一键热更新**：若受网络环境或页面策略限制无法前端直连，运行 `node install.mjs --update` 或独立脚本 `node ~/.gemini/antigravity/theme-patch/user/claude-lite-update.mjs`，写入 `user/custom.js` 后由船板基座在 2.5 秒内自动热重载。

## 前置条件

1. 已安装 [chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)（`>= 6.0.0`，默认目录 `~/.gemini/antigravity/theme-patch`）。
2. 已安装配套字体（本仓库不包含受版权保护的 `.ttf` 字体文件）：
   - **Anthropic Serif / Mono**：随船板补丁 `node install.mjs install-fonts --auto-download` 自动安装。
   - **霞鹜文楷 GB（macOS）**：运行 `node install.mjs --fonts` 或：
     ```bash
     brew install --cask font-lxgw-wenkai-gb
     ```

## 安装与卸载

```bash
# 1. 安装（自动配置 customJs 并写入 user/custom.js，触发热重载）
node install.mjs

# 2. 远程热更新（免下载覆盖、免重启 Antigravity）
node install.mjs --update
# 或者在任意目录运行安装时同步生成的独立更新脚本：
node ~/.gemini/antigravity/theme-patch/user/claude-lite-update.mjs

# 3. 安装霞鹜文楷字体（macOS）
node install.mjs --fonts

# 4. 卸载（干净移除扩展代码并热重载）
node install.mjs --uninstall
```

## 致谢

- 配色灵感与底层 CDP 注入底座来自 [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)
- 中文字体采用开源字体 [LXGW WenKai (霞鹜文楷)](https://github.com/lxgw/LxgwWenKai)
