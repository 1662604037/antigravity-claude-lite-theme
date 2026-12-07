// @ag-claude-lite-version 1.1.5
// __AG_CLAUDE_LITE_EXT__
/**
 * user/custom.js — 在系统设置「外观界面」提供轻量级独立开关与远程热更新：
 * 0) 总开关：[ 关闭 | 开启 ]（关闭后完全停用本扩展，恢复原生外观）
 * 1) 轻量配色：[ 原生 | Claude 暖白 ]（仅注入 :root 纯 CSS 变量，零重型选择器）
 * 2) 英文字体：[ 原生 | Anthropic ]
 * 3) 中文字体：[ 原生 | 霞鹜文楷 | 宋体 ]
 * 4) 扩展热更新：支持界面内一键检查并热更新（免覆盖文件、免重启），以及 CLI --update
 */
(function () {
  const EXT_VERSION = "1.1.5";
  const EXT_MARKER = "__AG_CLAUDE_LITE_EXT__";
  const REPO_SLUG = "1662604037/antigravity-claude-lite-theme";
  const REPO_BRANCH = "main";

  const KEY_ENABLED = "ag_claude_lite_enabled";
  const KEY_COLOR = "ag_user_light_color";
  const KEY_EN = "ag_user_font_en";
  const KEY_ZH = "ag_user_font_zh";
  const KEY_HOT_VER = "ag_claude_lite_hot_ver";
  const KEY_HOT_CODE = "ag_claude_lite_hot_code";
  const KEY_UPD_META = "ag_claude_lite_upd_meta";

  const COLOR_STYLE_ID = "ag-user-claude-colors-style";
  const FONT_STYLE_ID = "ag-user-anthropic-font-style";
  const ROW_ATTR = "data-ag-anthropic-font-row";
  const UPDATE_ROW_ATTR = "data-ag-claude-lite-update-row";
  const UPDATE_DRAWER_ATTR = "data-ag-cl-upd-drawer";
  const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

  const rawCtx = typeof ctx !== "undefined" ? ctx : null;
  const rawBoot = typeof boot !== "undefined" ? boot : rawCtx;
  const IS_HOT_EXEC = Boolean(rawCtx && rawCtx.__agClaudeLiteHotExec);
  const IS_SUBFRAME = typeof window !== "undefined" && window.top !== window;

  function readStore(key) {
    try {
      return Storage.prototype.getItem.call(localStorage, key);
    } catch (e) {
      return null;
    }
  }

  function writeStore(key, val) {
    try {
      Storage.prototype.setItem.call(localStorage, key, val);
    } catch (e) {}
  }

  function removeStore(key) {
    try {
      Storage.prototype.removeItem.call(localStorage, key);
    } catch (e) {}
  }

  function compareVersions(a, b) {
    const pa = String(a || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
      const va = pa[i] || 0;
      const vb = pb[i] || 0;
      if (va > vb) return 1;
      if (va < vb) return -1;
    }
    return 0;
  }

  // 统一管理当前活跃实例的清理回调，保证热更新和基座热重载都能干净卸载
  const rootRegistry =
    !IS_HOT_EXEC
      ? {
          cleanups: [],
          runCleanups() {
            const list = rootRegistry.cleanups.splice(0, rootRegistry.cleanups.length);
            for (let i = list.length - 1; i >= 0; i--) {
              try {
                list[i]();
              } catch (e) {}
            }
          }
        }
      : null;

  if (rootRegistry && rawCtx && typeof rawCtx.onCleanup === "function") {
    rawCtx.onCleanup(() => rootRegistry.runCleanups());
  }

  function makeScopedCtx(registry) {
    const base = rawCtx && typeof rawCtx === "object" ? rawCtx : {};
    return Object.assign({}, base, {
      __agClaudeLiteHotExec: true,
      __agClaudeLiteRegistry: registry,
      onCleanup(fn) {
        if (typeof fn === "function") {
          registry.cleanups.push(fn);
        }
      }
    });
  }

  // 引导层：仅在顶层执行时检查 localStorage 中是否有更高版本的热更新代码
  if (!IS_HOT_EXEC) {
    const cachedVer = readStore(KEY_HOT_VER);
    const cachedCode = readStore(KEY_HOT_CODE);
    if (cachedVer && cachedCode) {
      if (compareVersions(EXT_VERSION, cachedVer) >= 0) {
        // 本地文件已更新到 >= 缓存版本，自动清理旧缓存
        removeStore(KEY_HOT_VER);
        removeStore(KEY_HOT_CODE);
      } else if (cachedCode.includes(EXT_MARKER)) {
        try {
          const hotFn = new Function("ctx", "boot", cachedCode);
          hotFn(makeScopedCtx(rootRegistry), rawBoot);
          return;
        } catch (err) {
          console.warn("[Claude Lite] 热更新缓存执行失败，已自动回退到内置版本:", err);
          rootRegistry.runCleanups();
          removeStore(KEY_HOT_VER);
          removeStore(KEY_HOT_CODE);
        }
      }
    }
  }

  const activeRegistry =
    (rawCtx && rawCtx.__agClaudeLiteRegistry) ||
    rootRegistry || {
      cleanups: [],
      runCleanups() {
        const list = this.cleanups.splice(0, this.cleanups.length);
        for (let i = list.length - 1; i >= 0; i--) {
          try {
            list[i]();
          } catch (e) {}
        }
      }
    };

  function registerCleanup(fn) {
    if (typeof fn === "function") {
      activeRegistry.cleanups.push(fn);
    }
  }

  function isEnabled() {
    return readStore(KEY_ENABLED) !== "off";
  }

  function getPrefs() {
    const color = readStore(KEY_COLOR);
    const en = readStore(KEY_EN);
    const zh = readStore(KEY_ZH);
    return {
      enabled: isEnabled() ? "on" : "off",
      color: color === "native" || color === "claude" ? color : "claude",
      en: en === "native" || en === "anthropic" ? en : "anthropic",
      zh: zh === "native" || zh === "wenkai" || zh === "songti" ? zh : "wenkai"
    };
  }

  function setPref(kind, val) {
    const keyMap = { enabled: KEY_ENABLED, color: KEY_COLOR, en: KEY_EN, zh: KEY_ZH };
    writeStore(keyMap[kind], val);
    if (kind === "enabled") {
      applyColorStyle();
      applyFontStyle();
      if (val === "on") {
        const meta = readUpdateMeta();
        if (!meta.checkedAt || Date.now() - meta.checkedAt > CHECK_INTERVAL_MS) {
          setTimeout(() => {
            if (isEnabled()) checkRemoteUpdate(true);
          }, 3000);
        }
      }
    } else if (kind === "color") {
      applyColorStyle();
    } else {
      applyFontStyle();
    }
    syncRowState();
  }

  function applyColorStyle() {
    const { enabled, color } = getPrefs();
    let styleEl = document.getElementById(COLOR_STYLE_ID);
    if (enabled === "off" || color === "native") {
      if (styleEl) styleEl.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = COLOR_STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = [
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark),",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) body:not(.dark):not(.theme-dark) {",
      "  --primary: #D97757 !important;",
      "  --primary-foreground: #FFFFFF !important;",
      "  --nux-focus-ring: rgba(217, 119, 87, 0.24) !important;",
      "  --focus-ring-color: rgba(217, 119, 87, 0.18) !important;",
      "  --editor-selection-background: rgba(217, 119, 87, 0.34) !important;",
      "  --background: #FCFCFB !important;",
      "  --content: #FCFCFB !important;",
      "  --foreground: #1F1E1D !important;",
      "  --sidebar: #F7F5F0 !important;",
      "  --shell: #F7F5F0 !important;",
      "  --sidebar-secondary: #ECE9E1 !important;",
      "  --sidebar-muted: #F2EFE7 !important;",
      "  --sidebar-border: rgba(31, 30, 29, 0.12) !important;",
      "  --border: rgba(31, 30, 29, 0.12) !important;",
      "  --vscode-sideBar-background: #F7F5F0 !important;",
      "  --card: #FFFFFF !important;",
      "  --card-border: rgba(31, 30, 29, 0.12) !important;",
      "  --card-edge: rgba(31, 30, 29, 0.12) !important;",
      "  --sash-line: rgba(31, 30, 29, 0.12) !important;",
      "  --secondary-foreground: #0A0A0A !important;",
      "  --muted-foreground: #5C5852 !important;",
      "  --onyx-frame: #ECE9E1 !important;",
      "  --onyx-well: #F7F5F0 !important;",
      "  --onyx-raised: #FFFFFF !important;",
      "  --onyx-selected: #ECE9E1 !important;",
      "  --onyx-key: #FFFFFF !important;",
      "  --glass: #F9F7F2 !important;",
      "  --glass-border: rgba(31, 30, 29, 0.12) !important;",
      "  --glass-highlight: transparent !important;",
      "  --home-glow: transparent !important;",
      "  --code-foreground: #262422 !important;",
      "  --link: #B85E43 !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) .agy-card[data-ag-appearance-card=\"1\"] {",
      "  --ag-plugin-box-border: rgba(31, 30, 29, 0.13) !important;",
      "  --ag-plugin-box-divider: rgba(31, 30, 29, 0.07) !important;",
      "  --ag-plugin-box-bg: rgba(247, 245, 240, 0.42) !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) .agy-card[data-ag-appearance-card=\"1\"] .ag-patch-ver-badge.is-ok {",
      "  border-color: rgba(217, 119, 87, 0.28) !important;",
      "  background: rgba(217, 119, 87, 0.10) !important;",
      "  color: #B85E43 !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is(#antigravity\\.agentSidePanelInputBox, .surface-composer) {",
      "  border: 2px solid #DFAC98 !important;",
      "  background-color: #FFFFFF !important;",
      "  box-shadow: 0 2px 8px -2px rgba(60, 20, 15, 0.05) !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is(#antigravity\\.agentSidePanelInputBox, .surface-composer:not(.agy-floating-composer-pill)) {",
      "  padding: 0 !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is(#antigravity\\.agentSidePanelInputBox, .surface-composer):hover:not(:focus-within) {",
      "  border-color: #CC876E !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is(#antigravity\\.agentSidePanelInputBox, .surface-composer):focus-within {",
      "  border: 2px solid #A64229 !important;",
      "  box-shadow: 0 6px 20px -4px rgba(166, 66, 41, 0.15) !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) .surface-composer-card {",
      "  background-color: #FFFFFF !important;",
      "  border: 0 solid transparent !important;",
      "  box-shadow: none !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is([data-testid=\"voice-live-pill\"], button[data-testid=\"send-button\"], .agy-send-button) {",
      "  background-color: #D97757 !important;",
      "  color: #FFFFFF !important;",
      "  border: 1px solid #C45F40 !important;",
      "  box-shadow: 0 1px 2px rgba(217, 119, 87, 0.25) !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is([data-testid=\"voice-live-pill\"], button[data-testid=\"send-button\"], .agy-send-button):hover {",
      "  background-color: #C86646 !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) .agy-sidebar-row[data-selected=\"true\"] {",
      "  background-color: #ECE9E1 !important;",
      "  --row-bg: #ECE9E1 !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) .agy-user-bubble {",
      "  background-color: #F2EFE7 !important;",
      "  border: 1px solid rgba(217, 119, 87, 0.18) !important;",
      "  color: #1F1E1D !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is([data-markdown-root], .select-text, .prose, .markdown) :not(pre) > code {",
      "  background-color: #F2F1EE !important;",
      "  border: 1px solid #C6C5C0 !important;",
      "  border-radius: 5px !important;",
      "  padding: 0.06em 0.35em !important;",
      "  color: #1F1E1D !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is([data-markdown-root], .prose, .markdown) :is(a, a span, [data-uri^=\"file:\"], [data-uri^=\"file:\"] span, [data-uri^=\"vscode-\"], [data-uri^=\"vscode-\"] span, a.inline-pill[href^=\"file:\"], a.inline-pill[href^=\"file:\"] span, a.inline-pill[href^=\"vscode-\"], a.inline-pill[href^=\"vscode-\"] span) {",
      "  color: #B85E43 !important;",
      "  text-decoration-color: rgba(184, 94, 67, 0.45) !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) [data-markdown-root] blockquote {",
      "  border-left: 3px solid #D97757 !important;",
      "  background-color: rgba(217, 119, 87, 0.05);",
      "  border-radius: 0 6px 6px 0;",
      "}"
    ].join("\n");
  }

  function applyFontStyle() {
    const { enabled, en, zh } = getPrefs();
    let styleEl = document.getElementById(FONT_STYLE_ID);
    if (enabled === "off" || (en === "native" && zh === "native")) {
      if (styleEl) styleEl.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = FONT_STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }

    const CJK_RANGE = "U+2E80-2EFF, U+3000-303F, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FF00-FFEF";
    const parts = [];
    if (zh === "wenkai") {
      parts.push(
        "@font-face {",
        "  font-family: \"AgUserCJK\";",
        "  src: local(\"LXGW WenKai GB\"), local(\"LXGWWenKaiGB-Regular\");",
        "  font-weight: 100 499;",
        "  unicode-range: " + CJK_RANGE + ";",
        "}",
        "@font-face {",
        "  font-family: \"AgUserCJK\";",
        "  src: local(\"LXGW WenKai GB Medium\"), local(\"LXGWWenKaiGB-Medium\"), local(\"LXGW WenKai GB\");",
        "  font-weight: 500 900;",
        "  unicode-range: " + CJK_RANGE + ";",
        "}",
        "@font-face {",
        "  font-family: \"AgUserCJKMono\";",
        "  src: local(\"LXGW WenKai Mono GB\"), local(\"LXGWWenKaiMonoGB-Regular\");",
        "  font-weight: 100 900;",
        "  unicode-range: " + CJK_RANGE + ";",
        "}"
      );
    } else if (zh === "songti") {
      parts.push(
        "@font-face {",
        "  font-family: \"AgUserCJK\";",
        "  src: local(\"STSongti-SC-Regular\"), local(\"Songti SC Regular\"), local(\"STSong\"), local(\"SimSun\"), local(\"Noto Serif CJK SC\");",
        "  font-weight: 100 599;",
        "  unicode-range: " + CJK_RANGE + ";",
        "}",
        "@font-face {",
        "  font-family: \"AgUserCJK\";",
        "  src: local(\"STSongti-SC-Bold\"), local(\"Songti SC Bold\"), local(\"STSongti-SC-Regular\"), local(\"Songti SC Regular\"), local(\"STSong\"), local(\"SimSun-ExtB\"), local(\"SimSun\"), local(\"Noto Serif CJK SC Bold\"), local(\"Noto Serif CJK SC\");",
        "  font-weight: 600 900;",
        "  unicode-range: " + CJK_RANGE + ";",
        "}"
      );
    }

    const proseStack = [];
    if (en === "anthropic") proseStack.push("\"Anthropic Serif\"");
    if (zh === "wenkai" || zh === "songti") proseStack.push("\"AgUserCJK\"");
    if (en === "native") proseStack.push("\"Google Sans Flex\"", "\"Inter\"");
    proseStack.push("\"PingFang SC\"", "\"Hiragino Sans GB\"");
    proseStack.push(en === "anthropic" ? "Georgia, serif" : "-apple-system, BlinkMacSystemFont, sans-serif");

    const monoStack = [];
    if (en === "anthropic") monoStack.push("\"Anthropic Mono\"");
    if (zh === "wenkai") monoStack.push("\"AgUserCJKMono\"");
    monoStack.push("\"SF Mono\"", "ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace");

    const uiFontStr = proseStack.join(", ");
    const monoFontStr = monoStack.join(", ");

    parts.push(
      ":root, html, body, body[data-agy-theme], body[data-agy-font], body[data-agy-font] :where(.font-sans) {",
      "  --font-sans: " + uiFontStr + " !important;",
      "  --vscode-font-family: var(--font-sans) !important;",
      "  --default-font-family: var(--font-sans) !important;",
      "  --font-family: var(--font-sans) !important;",
      "  --font-mono: " + monoFontStr + " !important;",
      "  --editor-font-family: var(--font-mono) !important;",
      "  --default-mono-font-family: var(--font-mono) !important;",
      "}",
      "html, body, body[data-agy-font], button, select, nav, header, aside, input:not(.font-mono), textarea:not(.font-mono) {",
      "  font-family: var(--font-sans) !important;",
      "}",
      "[data-markdown-root], [data-testid=\"user-message-content\"], .agy-user-bubble {",
      "  font-family: var(--font-sans) !important;",
      "}",
      "#ag-sidebar-quota-wrap #ag-sidebar-quota-btn,",
      "#ag-sidebar-quota-wrap #ag-sidebar-quota-btn .ag-qb-label,",
      "#ag-sidebar-quota-wrap #ag-sidebar-quota-btn .ag-qb-sub-reset,",
      "#ag-sidebar-quota-wrap #ag-sidebar-quota-btn .ag-qb-pct,",
      "#ag-sidebar-quota-wrap #ag-sidebar-quota-btn .ag-qb-pct-text,",
      "#ag-sidebar-quota-wrap #ag-sidebar-quota-btn .ag-qb-compact-val,",
      "#ag-quota-tooltip,",
      "#ag-quota-tooltip .ag-qb-pool-card .ag-qb-detail-k,",
      "#ag-quota-tooltip .ag-qb-pool-card .ag-qb-detail-v,",
      "#ag-quota-tooltip .ag-qb-pool-card .ag-qb-detail-reset,",
      "#ag-quota-tooltip .ag-qb-pool-card .ag-qb-tt-ring-pct,",
      "#ag-quota-tooltip .ag-qb-pool-card .ag-qb-tt-ring-label,",
      "#ag-quota-tooltip .ag-qb-pool-card .ag-qb-tt-ring-reset,",
      "#ag-titlebar-quota-pill {",
      "  font-family: var(--font-sans) !important;",
      "}",
      "code, pre, kbd, samp, .font-mono, .monaco-editor input, .monaco-editor textarea, :is([data-markdown-root], .select-text) :is(code, pre, kbd, samp, .font-mono) {",
      "  font-family: var(--font-mono) !important;",
      "}"
    );

    styleEl.textContent = parts.join("\n");
  }

  // ── 远程热更新逻辑 ────────────────────────────────────────────────────────────
  function readUpdateMeta() {
    try {
      const raw = readStore(KEY_UPD_META);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function writeUpdateMeta(patch) {
    const next = Object.assign(readUpdateMeta(), patch);
    writeStore(KEY_UPD_META, JSON.stringify(next));
    return next;
  }

  async function fetchWithFallback(relPath) {
    const bust = "t=" + Date.now();
    const urls = [
      `https://raw.githubusercontent.com/${REPO_SLUG}/${REPO_BRANCH}/${relPath}?${bust}`,
      `https://cdn.jsdelivr.net/gh/${REPO_SLUG}@${REPO_BRANCH}/${relPath}?${bust}`
    ];
    let lastErr = null;
    for (const url of urls) {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : 0;
      try {
        const res = await fetch(url, {
          cache: "no-store",
          signal: ctrl ? ctrl.signal : undefined
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.text();
      } catch (e) {
        lastErr = e;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    throw lastErr || new Error("网络请求失败");
  }

  let updateBusy = false;
  let updateStatusNote = "";
  let updateChangelogOpen = false;

  async function checkRemoteUpdate(silent = false) {
    if (updateBusy) return;
    updateBusy = true;
    if (!silent) {
      updateStatusNote = "正在检查更新…";
      syncUpdateRow();
    }
    try {
      const pkgText = await fetchWithFallback("package.json");
      const pkg = JSON.parse(pkgText);
      const latestVersion = String(pkg.version || "").trim();
      if (!latestVersion) throw new Error("未解析到远端版本号");
      const changelog = Array.isArray(pkg.changelog)
        ? pkg.changelog.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 8)
        : typeof pkg.changelog === "string" && pkg.changelog.trim()
          ? [pkg.changelog.trim()]
          : [];
      writeUpdateMeta({
        checkedAt: Date.now(),
        latestVersion,
        changelog,
        error: ""
      });
      if (compareVersions(latestVersion, EXT_VERSION) > 0) {
        updateStatusNote = `发现新版本 v${latestVersion}（当前 v${EXT_VERSION}）`;
      } else {
        updateStatusNote = `已是最新版本 (v${EXT_VERSION})`;
      }
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      writeUpdateMeta({ checkedAt: Date.now(), error: msg });
      if (!silent) {
        updateStatusNote = "直连检查受限，可使用终端命令一键热更新";
      }
    } finally {
      updateBusy = false;
      syncUpdateRow();
    }
  }

  async function applyRemoteHotUpdate() {
    if (updateBusy) return;
    updateBusy = true;
    updateStatusNote = "正在拉取并应用热更新…";
    syncUpdateRow();
    try {
      const code = await fetchWithFallback("extension.js");
      if (!code.includes(EXT_MARKER)) {
        throw new Error("远端文件校验失败（缺少扩展标识）");
      }
      const verMatch = code.match(/@ag-claude-lite-version\s+([0-9]+\.[0-9]+\.[0-9]+[^\s]*)/);
      const remoteVer = verMatch ? verMatch[1] : (readUpdateMeta().latestVersion || EXT_VERSION);

      // 预编译验证语法无误
      const compiled = new Function("ctx", "boot", code);

      writeStore(KEY_HOT_VER, remoteVer);
      writeStore(KEY_HOT_CODE, code);
      writeUpdateMeta({ checkedAt: Date.now(), latestVersion: remoteVer, error: "" });

      // 清理当前实例并立即热挂载新版本
      activeRegistry.runCleanups();
      compiled(makeScopedCtx(activeRegistry), rawBoot);
      return;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      updateStatusNote = `热更新失败: ${msg}`;
    } finally {
      updateBusy = false;
      syncUpdateRow();
    }
  }

  function syncRowState() {
    const prefs = getPrefs();
    const off = prefs.enabled === "off";
    document.querySelectorAll("[" + ROW_ATTR + "]").forEach((row) => {
      const kind = row.getAttribute("data-ag-font-kind");
      if (kind !== "enabled") {
        row.hidden = off;
      } else {
        const desc = row.querySelector("[data-ag-cl-desc]");
        if (desc) {
          desc.textContent = off
            ? "已停用：已移除全部样式与字体注入，当前为完全原生外观"
            : "开启后按下方配置生效；关闭后相当于未安装本扩展，完全原生";
        }
      }
      const current = prefs[kind];
      row.querySelectorAll("[data-ag-af-val]").forEach((btn) => {
        const active = btn.getAttribute("data-ag-af-val") === current;
        btn.setAttribute("aria-pressed", String(active));
        btn.setAttribute("data-state", active ? "on" : "off");
        btn.style.backgroundColor = active ? "var(--onyx-raised, var(--card, #FFFFFF))" : "transparent";
        btn.style.color = active ? "var(--link, var(--primary, #1F1E1D))" : "var(--secondary-foreground, var(--muted-foreground, #5C5852))";
        btn.style.boxShadow = active
          ? "0 1px 2px rgba(0, 0, 0, 0.08), 0 0 0 0.5px var(--border, rgba(31, 30, 29, 0.14))"
          : "none";
      });
    });
    document.querySelectorAll("[" + UPDATE_ROW_ATTR + "]").forEach((row) => {
      row.hidden = off;
    });
    if (off) {
      document.querySelectorAll("[" + UPDATE_DRAWER_ATTR + "]").forEach((drawer) => {
        drawer.hidden = true;
      });
    } else {
      syncUpdateRow();
    }
  }

  function getNativeToggleClasses() {
    const nativeGroup =
      document.querySelector(".agy-card [data-ag-lang-toggle-group=\"1\"]") ||
      document.querySelector(".agy-card [data-ag-theme-toggle-group=\"1\"]") ||
      document.querySelector(".agy-card [data-slot=\"toggle-group\"]");
    const nativeBtn = nativeGroup ? nativeGroup.querySelector("button") : null;
    return {
      groupClass: nativeGroup ? nativeGroup.className : "",
      btnClass: nativeBtn ? nativeBtn.className : ""
    };
  }

  function buildOptionRow(anchorRow, kind, title, desc, options) {
    const row = document.createElement("div");
    row.setAttribute(ROW_ATTR, kind);
    row.setAttribute("data-ag-font-kind", kind);
    row.setAttribute("data-ag-no-i18n", "1");
    row.className = anchorRow.className || "py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center";

    const leftCol = document.createElement("div");
    leftCol.className = "flex-1 flex flex-col gap-0.5";
    const titleSpan = document.createElement("span");
    titleSpan.textContent = title;
    const descSpan = document.createElement("span");
    descSpan.setAttribute("data-ag-cl-desc", "1");
    descSpan.style.fontSize = "11.5px";
    descSpan.style.lineHeight = "1.4";
    descSpan.style.color = "var(--muted-foreground, var(--secondary-foreground))";
    descSpan.textContent = desc;
    leftCol.appendChild(titleSpan);
    leftCol.appendChild(descSpan);

    const { groupClass, btnClass } = getNativeToggleClasses();
    const rightCol = document.createElement("div");
    rightCol.className = "shrink-0";
    const grp = document.createElement("div");
    grp.setAttribute("role", "group");
    grp.setAttribute("data-slot", "toggle-group");
    grp.setAttribute("data-orientation", "horizontal");
    grp.setAttribute("aria-orientation", "horizontal");
    if (groupClass) {
      grp.className = groupClass;
    } else {
      grp.style.display = "inline-flex";
      grp.style.alignItems = "center";
      grp.style.gap = "2px";
      grp.style.padding = "2px";
      grp.style.borderRadius = "9999px";
      grp.style.border = "1px solid var(--border, rgba(31, 30, 29, 0.12))";
      grp.style.background = "var(--onyx-well, rgba(128, 128, 128, 0.08))";
    }

    options.forEach(([val, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-ag-af-val", val);
      if (btnClass) {
        b.className = btnClass;
      } else {
        b.style.border = "none";
        b.style.cursor = "pointer";
      }
      b.style.fontSize = "12px";
      b.style.fontWeight = "560";
      b.style.letterSpacing = "0.01em";
      b.style.padding = "0 10px";
      b.style.minWidth = "40px";
      b.style.height = "24px";
      b.style.borderRadius = "9999px";
      b.style.whiteSpace = "nowrap";
      b.style.transition = "all 120ms ease";
      b.textContent = label;
      b.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        setPref(kind, val);
      });
      grp.appendChild(b);
    });

    rightCol.appendChild(grp);
    row.appendChild(leftCol);
    row.appendChild(rightCol);
    return row;
  }

  function makeActionBtn(label, primary, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = primary ? "ag-patch-update-btn ag-patch-update-btn--primary" : "ag-patch-update-btn";
    b.textContent = label;
    b.disabled = updateBusy;
    b.style.cursor = updateBusy ? "default" : "pointer";
    b.style.opacity = updateBusy ? "0.6" : "1";
    b.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onClick();
    });
    return b;
  }

  function formatCheckTime(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function syncUpdateRow() {
    document.querySelectorAll("[" + UPDATE_ROW_ATTR + "]").forEach((row) => {
      const badge = row.querySelector("[data-ag-cl-upd-badge]");
      const desc = row.querySelector("[data-ag-cl-upd-desc]");
      const actions = row.querySelector("[data-ag-cl-upd-actions]");
      if (!desc || !actions) return;

      const meta = readUpdateMeta();
      const hasNew = meta.latestVersion && compareVersions(meta.latestVersion, EXT_VERSION) > 0;
      const checkedStr = formatCheckTime(meta.checkedAt);
      const clItems = Array.isArray(meta.changelog) ? meta.changelog.filter(Boolean) : [];
      const hasChangelog = clItems.length > 0;

      if (badge) {
        if (hasNew) {
          badge.className = "ag-patch-ver-badge is-available";
          badge.textContent = `v${EXT_VERSION} → v${meta.latestVersion}`;
        } else if (meta.latestVersion && !meta.error) {
          badge.className = "ag-patch-ver-badge is-ok";
          badge.textContent = IS_HOT_EXEC ? `v${EXT_VERSION} · 热更新已激活` : `v${EXT_VERSION} · 已是最新`;
        } else {
          badge.className = "ag-patch-ver-badge is-ok";
          badge.textContent = IS_HOT_EXEC ? `v${EXT_VERSION} · 热更新` : `v${EXT_VERSION}`;
        }
      }

      if (updateStatusNote) {
        desc.textContent = updateStatusNote;
      } else if (hasNew) {
        desc.textContent = `发现新版本 v${meta.latestVersion} · 支持免重启一键热更新`;
      } else if (checkedStr) {
        desc.textContent = `上次检查：${checkedStr}`;
      } else {
        desc.textContent = "支持界面一键热更新或 CLI --update";
      }

      actions.textContent = "";
      if (hasNew) {
        actions.appendChild(makeActionBtn(updateBusy ? "更新中…" : "立即热更新", true, () => applyRemoteHotUpdate()));
      }
      if (hasChangelog) {
        actions.appendChild(
          makeActionBtn(updateChangelogOpen ? "收起说明" : "更新说明", false, () => {
            updateChangelogOpen = !updateChangelogOpen;
            syncUpdateRow();
          })
        );
      }
      actions.appendChild(makeActionBtn(updateBusy ? "检查中…" : "检查更新", false, () => checkRemoteUpdate(false)));
      if (meta.error) {
        actions.appendChild(
          makeActionBtn("复制 CLI 命令", false, () => {
            const cmd = "node ~/.gemini/antigravity/theme-patch/user/claude-lite-update.mjs";
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(cmd).then(() => {
                updateStatusNote = "已复制命令，在终端执行即可 2.5s 热更新";
                syncUpdateRow();
              }).catch(() => {});
            }
          })
        );
      }

      const nextEl = row.nextElementSibling;
      const drawer = nextEl && nextEl.hasAttribute(UPDATE_DRAWER_ATTR) ? nextEl : null;
      if (drawer) {
        drawer.textContent = "";
        drawer.hidden = !(hasChangelog && updateChangelogOpen);
        if (!drawer.hidden) {
          const ul = document.createElement("ul");
          ul.className = "ag-patch-update-cl-list";
          ul.style.margin = "0";
          ul.style.padding = "8px 12px 8px 26px";
          ul.style.fontSize = "12px";
          ul.style.lineHeight = "1.55";
          ul.style.borderRadius = "8px";
          ul.style.background = "var(--muted, rgba(128,128,128,0.08))";
          ul.style.color = "var(--foreground, inherit)";
          ul.style.listStyle = "disc";
          for (const item of clItems) {
            const li = document.createElement("li");
            li.textContent = item;
            ul.appendChild(li);
          }
          drawer.appendChild(ul);
        }
      }
    });
  }

  function buildUpdateRow(anchorRow) {
    const row = document.createElement("div");
    row.setAttribute(UPDATE_ROW_ATTR, "1");
    row.setAttribute("data-ag-no-i18n", "1");
    row.className = anchorRow.className || "py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center";

    const leftCol = document.createElement("div");
    leftCol.className = "flex-1 flex flex-col gap-0.5";

    const titleWrap = document.createElement("div");
    titleWrap.className = "ag-patch-update-title-wrap";
    titleWrap.style.display = "flex";
    titleWrap.style.alignItems = "center";
    titleWrap.style.flexWrap = "wrap";
    titleWrap.style.gap = "7px";

    const titleSpan = document.createElement("span");
    titleSpan.textContent = "Claude 扩展版本";

    const badge = document.createElement("span");
    badge.setAttribute("data-ag-cl-upd-badge", "1");
    badge.className = "ag-patch-ver-badge is-ok";
    badge.textContent = `v${EXT_VERSION}`;

    titleWrap.appendChild(titleSpan);
    titleWrap.appendChild(badge);

    const descSpan = document.createElement("span");
    descSpan.setAttribute("data-ag-cl-upd-desc", "1");
    descSpan.className = "ag-patch-update-desc";
    leftCol.appendChild(titleWrap);
    leftCol.appendChild(descSpan);

    const rightCol = document.createElement("div");
    rightCol.setAttribute("data-ag-cl-upd-actions", "1");
    rightCol.className = "shrink-0 flex items-center gap-2";

    row.appendChild(leftCol);
    row.appendChild(rightCol);
    return row;
  }

  function ensureSettingsRows() {
    let anchorRow =
      document.querySelector("[data-ag-lang-row=\"1\"]") ||
      document.querySelector("[data-ag-sys-follow-row=\"1\"]");
    if (!anchorRow) {
      const tg =
        document.querySelector(".agy-card [data-ag-theme-toggle-group=\"1\"]") ||
        document.querySelector(".agy-card [data-slot=\"toggle-group\"]");
      if (tg) anchorRow = tg.closest(".agy-card > div");
    }
    if (!anchorRow || !anchorRow.parentElement) return;
    const container = anchorRow.closest("[data-ag-plugin-settings-box=\"1\"]") || anchorRow.parentElement;
    if (container.querySelector("[" + ROW_ATTR + "=\"enabled\"]")) return;

    const updateAnchor = container.querySelector("[data-ag-patch-update-row=\"1\"], [data-ag-patch-update-drawer=\"1\"]");
    const masterRow = buildOptionRow(
      anchorRow,
      "enabled",
      "Claude 轻量扩展",
      "",
      [["off", "关闭"], ["on", "开启"]]
    );
    const colorRow = buildOptionRow(
      anchorRow,
      "color",
      "轻量配色",
      "仅注入纯变量换肤，在原版 (A) 模式下零卡顿实现 Claude 暖白",
      [["native", "原生"], ["claude", "Claude 暖白"]]
    );
    const enRow = buildOptionRow(
      anchorRow,
      "en",
      "英文字体",
      "切换全局英文与代码字体（不影响中文）",
      [["native", "原生"], ["anthropic", "Anthropic"]]
    );
    const zhRow = buildOptionRow(
      anchorRow,
      "zh",
      "中文字体",
      "切换全局中文字体（不影响英文）",
      [["native", "原生"], ["wenkai", "霞鹜文楷"], ["songti", "宋体"]]
    );
    const updRow = buildUpdateRow(anchorRow);
    const updDrawer = document.createElement("div");
    updDrawer.setAttribute(UPDATE_DRAWER_ATTR, "1");
    updDrawer.setAttribute("data-ag-no-i18n", "1");
    updDrawer.style.padding = "0 12px 8px";
    updDrawer.hidden = true;

    if (updateAnchor && updateAnchor.parentElement === container) {
      container.insertBefore(masterRow, updateAnchor);
      container.insertBefore(colorRow, updateAnchor);
      container.insertBefore(enRow, updateAnchor);
      container.insertBefore(zhRow, updateAnchor);
      container.insertBefore(updRow, updateAnchor);
      container.insertBefore(updDrawer, updateAnchor);
    } else {
      container.appendChild(masterRow);
      container.appendChild(colorRow);
      container.appendChild(enRow);
      container.appendChild(zhRow);
      container.appendChild(updRow);
      container.appendChild(updDrawer);
    }
    syncRowState();
    syncUpdateRow();
  }

  applyColorStyle();
  applyFontStyle();

  if (IS_SUBFRAME) {
    registerCleanup(() => {
      [COLOR_STYLE_ID, FONT_STYLE_ID].forEach((id) => {
        const st = document.getElementById(id);
        if (st) st.remove();
      });
    });
    return;
  }

  ensureSettingsRows();

  // 每 24 小时后台静默检查一次（不阻塞渲染）
  if (isEnabled()) {
    const meta = readUpdateMeta();
    if (!meta.checkedAt || Date.now() - meta.checkedAt > CHECK_INTERVAL_MS) {
      setTimeout(() => {
        if (isEnabled()) checkRemoteUpdate(true);
      }, 3000);
    }
  }

  let rafId = 0;
  const agyCards = document.getElementsByClassName("agy-card");
  const obs = new MutationObserver(() => {
    if (agyCards.length === 0 || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      ensureSettingsRows();
    });
  });
  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }

  registerCleanup(() => {
    try {
      obs.disconnect();
    } catch (e) {}
    if (rafId) cancelAnimationFrame(rafId);
    document.querySelectorAll("[" + ROW_ATTR + "], [" + UPDATE_ROW_ATTR + "], [" + UPDATE_DRAWER_ATTR + "]").forEach((el) => el.remove());
    [COLOR_STYLE_ID, FONT_STYLE_ID].forEach((id) => {
      const st = document.getElementById(id);
      if (st) st.remove();
    });
  });
})();
