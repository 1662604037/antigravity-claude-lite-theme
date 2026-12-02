# Antigravity Claude Lite Theme

基于 [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch) 的**极简高性能 Claude 暖白主题与中英分体字体扩展包**。

## 为什么做这个扩展？

原版主题补丁为了兼容多皮肤与三端系统，`core/theme.css` 包含近 6,000 行复杂选择器和文字模糊阴影（`text-shadow`），在打开百轮以上长会话时容易引起 Chromium 样式重算卡顿。

本扩展不修改船板补丁原有的 `config.json` 预设与 `custom.css`（保留原补丁全部主题、汉化与热更新能力），仅通过 `user/custom.js` 注入约 70 行轻量 CSS 变量与核心组件样式；当你在顶部切回原版配色 `A` 时，可无卡顿地独立启用 Claude 暖白界面与分体字体。

## 功能特性

安装后，在 Antigravity **「系统设置 → 外观界面」** 中会新增三个独立开关（状态通过原生 `Storage.prototype` 持久化，重启不丢失）：

1. **轻量配色**：`[ 原生 | Claude 暖白 ]`
   - 复刻 `absolutely` 暖白画布（`#FCFCFB`）、暖燕麦侧栏（`#F7F5F0`）、陶土橙主按钮（`#D97757`）、输入框暖陶土描边、用户气泡、行内代码与引用块，剔除所有高开销 `text-shadow` 与深层选择器。
2. **英文字体**：`[ 原生 | Anthropic ]`
   - 全局切换为 `Anthropic Serif`（正文/UI）与 `Anthropic Mono`（代码/等宽），不干扰中文。
3. **中文字体**：`[ 原生 | 霞鹜文楷 ]`
   - 通过 CSS `unicode-range` 仅作用于中文字符与中文标点，全局切换为 `LXGW WenKai GB` / `LXGW WenKai Mono GB`，与 `Anthropic Serif` 气质高度契合，不干扰英文。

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
# 1. 安装（自动配置 preset: "native" 并写入 user/custom.js，触发热重载）
node install.mjs

# 2. 安装霞鹜文楷字体（macOS）
node install.mjs --fonts

# 3. 卸载（干净移除扩展代码并热重载）
node install.mjs --uninstall
```

## 致谢

- 配色灵感与底层 CDP 注入底座来自 [Anarcadia/chuanban-antigravity-theme-patch](https://github.com/Anarcadia/chuanban-antigravity-theme-patch)
- 中文字体采用开源字体 [LXGW WenKai (霞鹜文楷)](https://github.com/lxgw/LxgwWenKai)
