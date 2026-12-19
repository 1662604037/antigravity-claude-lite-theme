// @ag-claude-lite-version 1.1.14
// __AG_CLAUDE_LITE_EXT__
/**
 * user/custom.js — 在系统设置「外观界面」提供轻量级独立开关与远程热更新：
 * 0) 总开关：[ 关闭 | 开启 ]（关闭后完全停用本扩展，恢复原生外观）
 * 1) 轻量配色：[ 原生 | Claude 暖白 ]（仅注入 :root 纯 CSS 变量，零重型选择器）
 * 2) 英文字体：自由选择列表（原生、Anthropic Serif、系统全部字体 / 自定义）
 * 3) 中文字体：自由选择列表（原生、跟随英文字体、霞鹜文楷、宋体、系统全部字体 / 自定义）
 * 4) 扩展热更新：支持界面内一键检查并热更新（免覆盖文件、免重启），以及 CLI --update
 */
(function () {
  const EXT_VERSION = "1.1.14";
  const EXT_MARKER = "__AG_CLAUDE_LITE_EXT__";
  const REPO_SLUG = "1662604037/antigravity-claude-lite-theme";
  const REPO_BRANCH = "main";

  const KEY_ENABLED = "ag_claude_lite_enabled";
  const KEY_COLOR = "ag_user_light_color";
  const KEY_EN = "ag_user_font_en";
  const KEY_ZH = "ag_user_font_zh";
  const PREFS_COOKIE_KEY = "ag_cl_prefs";
  const PREFS_COOKIE_MAX_AGE = 31536000;
  const IDB_NAME = "ag_claude_lite_db";
  const IDB_STORE = "prefs";
  const IDB_KEY = "user_prefs";
  const KEY_HOT_VER = "ag_claude_lite_hot_ver";
  const KEY_HOT_CODE = "ag_claude_lite_hot_code";
  const KEY_UPD_META = "ag_claude_lite_upd_meta";

  const COLOR_STYLE_ID = "ag-user-claude-colors-style";
  const FONT_STYLE_ID = "ag-user-anthropic-font-style";
  const UI_STYLE_ID = "ag-claude-lite-ui-style";
  const ROW_ATTR = "data-ag-anthropic-font-row";
  const FONT_DRAWER_ATTR = "data-ag-font-drawer";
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

  let disposed = false;
  let updateCheckTimer = 0;

  function registerCleanup(fn) {
    if (typeof fn === "function") {
      activeRegistry.cleanups.push(fn);
    }
  }

  function scheduleSilentUpdateCheck() {
    if (disposed || IS_SUBFRAME || !isEnabled()) return;
    const meta = readUpdateMeta();
    if (meta.checkedAt && Date.now() - meta.checkedAt <= CHECK_INTERVAL_MS) return;
    if (updateCheckTimer) clearTimeout(updateCheckTimer);
    updateCheckTimer = setTimeout(() => {
      updateCheckTimer = 0;
      if (!disposed && isEnabled()) checkRemoteUpdate(true);
    }, 3000);
  }

  const KEY_PREFS_TS = "ag_cl_prefs_ts";

  function normalizePrefs(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const en = String(r.en || "").trim();
    const zh = String(r.zh || "").trim();
    return {
      enabled: r.enabled === "off" ? "off" : "on",
      color: r.color === "native" || r.color === "claude" ? r.color : "claude",
      en: en || "anthropic",
      zh: zh || "wenkai"
    };
  }

  function readPrefsFromLocal() {
    const enabled = readStore(KEY_ENABLED);
    const color = readStore(KEY_COLOR);
    const en = readStore(KEY_EN);
    const zh = readStore(KEY_ZH);
    if (enabled === null && color === null && en === null && zh === null) return null;
    const ts = parseInt(readStore(KEY_PREFS_TS) || "0", 10) || 0;
    return {
      prefs: normalizePrefs({ enabled, color, en, zh }),
      ts
    };
  }

  function writePrefsToLocal(p, ts) {
    writeStore(KEY_ENABLED, p.enabled);
    writeStore(KEY_COLOR, p.color);
    writeStore(KEY_EN, p.en);
    writeStore(KEY_ZH, p.zh);
    if (ts) writeStore(KEY_PREFS_TS, String(ts));
  }

  function readPrefsFromCookie() {
    try {
      if (typeof document === "undefined" || typeof document.cookie !== "string") return null;
      const prefix = PREFS_COOKIE_KEY + "=";
      const parts = document.cookie.split(";");
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i].trim();
        if (part.startsWith(prefix)) {
          const raw = decodeURIComponent(part.slice(prefix.length));
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            return {
              prefs: normalizePrefs(parsed),
              ts: Number(parsed.ts) || 0
            };
          }
        }
      }
    } catch (e) {}
    return null;
  }

  function writePrefsToCookie(p, ts) {
    try {
      if (typeof document === "undefined" || typeof document.cookie !== "string") return;
      const payload = JSON.stringify({
        enabled: p.enabled,
        color: p.color,
        en: p.en,
        zh: p.zh,
        ts: ts || Date.now()
      });
      const isHttps = typeof window !== "undefined" && window.location && window.location.protocol === "https:";
      const secureAttr = isHttps ? "; Secure" : "";
      document.cookie = `${PREFS_COOKIE_KEY}=${encodeURIComponent(payload)}; Path=/; Max-Age=${PREFS_COOKIE_MAX_AGE}; SameSite=Lax${secureAttr}`;
    } catch (e) {}
  }

  function openPrefsIdb() {
    return new Promise((resolve) => {
      try {
        if (typeof indexedDB === "undefined") return resolve(null);
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function writePrefsToIdb(p, ts) {
    const db = await openPrefsIdb();
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({ prefs: p, ts: ts || Date.now() }, IDB_KEY);
      tx.oncomplete = () => { try { db.close(); } catch (e) {} };
      tx.onerror = () => { try { db.close(); } catch (e) {} };
    } catch (e) {
      try { db.close(); } catch (_) {}
    }
  }

  async function readPrefsFromIdb() {
    const db = await openPrefsIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => {
          const val = req.result;
          try { db.close(); } catch (e) {}
          if (val && val.prefs && typeof val.prefs === "object") {
            resolve({ prefs: normalizePrefs(val.prefs), ts: Number(val.ts) || 0 });
          } else {
            resolve(null);
          }
        };
        req.onerror = () => {
          try { db.close(); } catch (e) {}
          resolve(null);
        };
      } catch (e) {
        try { db.close(); } catch (_) {}
        resolve(null);
      }
    });
  }

  let cachedPrefs = null;

  function initPrefsSync() {
    const local = readPrefsFromLocal();
    const cookie = readPrefsFromCookie();
    if (local && cookie) {
      if (cookie.ts > local.ts) {
        cachedPrefs = cookie.prefs;
        writePrefsToLocal(cookie.prefs, cookie.ts);
      } else {
        cachedPrefs = local.prefs;
        if (local.ts > cookie.ts || JSON.stringify(local.prefs) !== JSON.stringify(cookie.prefs)) {
          writePrefsToCookie(local.prefs, local.ts || Date.now());
        }
      }
    } else if (local) {
      cachedPrefs = local.prefs;
      const ts = local.ts || Date.now();
      writePrefsToLocal(local.prefs, ts);
      writePrefsToCookie(local.prefs, ts);
    } else if (cookie) {
      cachedPrefs = cookie.prefs;
      const ts = cookie.ts || Date.now();
      writePrefsToLocal(cookie.prefs, ts);
    } else {
      cachedPrefs = normalizePrefs({});
      if (!IS_SUBFRAME) {
        readPrefsFromIdb().then((idbRes) => {
          if (disposed || !idbRes) return;
          // 仅在仍无本地/Cookie记录时从 IndexedDB 恢复
          if (!readPrefsFromLocal() && !readPrefsFromCookie()) {
            cachedPrefs = idbRes.prefs;
            const ts = idbRes.ts || Date.now();
            writePrefsToLocal(idbRes.prefs, ts);
            writePrefsToCookie(idbRes.prefs, ts);
            applyColorStyle();
            applyFontStyle();
            syncRowState();
          }
        });
      }
    }
  }

  initPrefsSync();

  function isEnabled() {
    return (cachedPrefs ? cachedPrefs.enabled : readStore(KEY_ENABLED)) !== "off";
  }

  function getPrefs() {
    if (!cachedPrefs) initPrefsSync();
    return Object.assign({}, cachedPrefs);
  }

  function setPref(kind, val) {
    const next = getPrefs();
    next[kind] = val;
    const normalized = normalizePrefs(next);
    const ts = Date.now();
    cachedPrefs = normalized;
    writePrefsToLocal(normalized, ts);
    writePrefsToCookie(normalized, ts);
    writePrefsToIdb(normalized, ts);
    if (kind === "enabled") {
      applyColorStyle();
      applyFontStyle();
      if (val === "on") {
        scheduleSilentUpdateCheck();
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
    const lightPrefix = "html:not([data-ag-theme-mode=\"dark\"]):not(.dark)";
    const inlineCodeSelectors = ["[data-markdown-root]", ".select-text", ".prose", ".markdown"]
      .map((c) => `${lightPrefix} ${c} :not(pre) > code`)
      .join(",\n");
    const linkTargets = [
      "a",
      "a span",
      "[data-uri^=\"file:\"]",
      "[data-uri^=\"file:\"] span",
      "[data-uri^=\"vscode-\"]",
      "[data-uri^=\"vscode-\"] span"
    ];
    const linkSelectors = ["[data-markdown-root]", ".prose", ".markdown"]
      .flatMap((c) => linkTargets.map((t) => `${lightPrefix} ${c} ${t}`))
      .join(",\n");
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
      "  --color-link: #B85E43 !important;",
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
      inlineCodeSelectors + " {",
      "  background-color: #F2F1EE !important;",
      "  border: 1px solid #C6C5C0 !important;",
      "  border-radius: 5px !important;",
      "  padding: 0.06em 0.35em !important;",
      "  color: #1F1E1D !important;",
      "}",
      linkSelectors + " {",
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

  function escapeCssStr(str) {
    return String(str || "").replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
  }

  function quoteCssFont(name) {
    return "\"" + escapeCssStr(name) + "\"";
  }

  function isUnifiedFontMode(en, zh) {
    if (zh === "follow-en") return true;
    if (zh !== "native" && en !== "native" && zh === en) return true;
    return false;
  }

  function applyFontStyle() {
    const { enabled, en, zh } = getPrefs();
    let styleEl = document.getElementById(FONT_STYLE_ID);
    const unified = isUnifiedFontMode(en, zh);
    if (enabled === "off" || (en === "native" && (zh === "native" || unified))) {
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
    if (!unified) {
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
      } else if (zh !== "native") {
        const qZh = quoteCssFont(zh);
        parts.push(
          "@font-face {",
          "  font-family: \"AgUserCJK\";",
          "  src: local(" + qZh + ");",
          "  font-weight: 100 900;",
          "  unicode-range: " + CJK_RANGE + ";",
          "}"
        );
      }
    }

    const proseStack = [];
    // 分体模式：先放带 CJK unicode-range 的 AgUserCJK，保证中文严格走中文字体、英文跳过后走英文字体
    // 单字体模式：跳过 unicode-range 切片，原生直出单一字体族以保留完整多字重与标点一致性
    if (!unified && zh !== "native") proseStack.push("\"AgUserCJK\"");
    if (en === "anthropic") {
      proseStack.push("\"Anthropic Serif\"");
    } else if (en === "native") {
      proseStack.push("\"Google Sans Flex\"", "\"Inter\"");
    } else {
      proseStack.push(quoteCssFont(en));
    }
    if (!unified && zh !== "native" && zh !== "wenkai" && zh !== "songti") {
      proseStack.push(quoteCssFont(zh));
    }
    proseStack.push("\"PingFang SC\"", "\"Hiragino Sans GB\"");
    proseStack.push(en === "anthropic" ? "Georgia, serif" : "-apple-system, BlinkMacSystemFont, sans-serif");

    const monoStack = [];
    if (en === "anthropic") {
      monoStack.push("\"Anthropic Mono\"");
    } else if (en !== "native" && /mono|code|courier|menlo|consolas|fira|jetbrains|cascadia|hack|inconsolata|iosevka|sarasa|等宽/i.test(en)) {
      monoStack.push(quoteCssFont(en));
    }
    if (!unified) {
      if (zh === "wenkai") {
        monoStack.push("\"AgUserCJKMono\"");
      } else if (zh !== "native") {
        monoStack.push("\"AgUserCJK\"");
      }
    }
    monoStack.push("\"SF Mono\"", "ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas");
    if (unified && en !== "native" && en !== "anthropic") {
      if (/wenkai|文楷/i.test(en)) {
        monoStack.push("\"LXGW WenKai Mono GB\"", "\"LXGWWenKaiMonoGB-Regular\"");
      } else if (isCjkFontName(en)) {
        monoStack.push(quoteCssFont(en));
      }
    }
    monoStack.push("monospace");

    const uiFontStr = proseStack.join(", ");
    const monoFontStr = monoStack.join(", ");

    const monoTargets = ["code", "pre", "kbd", "samp", ".font-mono"];
    const monoScopedSelectors = ["[data-markdown-root]", ".select-text"]
      .flatMap((c) => monoTargets.map((t) => c + " " + t));
    const monoSelectors = [
      "code", "pre", "kbd", "samp", ".font-mono",
      ".monaco-editor input", ".monaco-editor textarea"
    ].concat(monoScopedSelectors).join(", ");

    parts.push(
      ":root, html, body, body[data-agy-theme], body[data-agy-font], body[data-agy-font] :where(.font-sans) {",
      "  --font-sans: " + uiFontStr + " !important;",
      "  --vscode-font-family: var(--font-sans) !important;",
      "  --default-font-family: var(--font-sans) !important;",
      "  --font-family: var(--font-sans) !important;",
      "  --font-mono: " + monoFontStr + " !important;",
      "  --editor-font-family: var(--font-mono) !important;",
      "  --default-mono-font-family: var(--font-mono) !important;",
      "  --sdk-font-family: var(--font-sans) !important;",
      "  --sdk-font-family-mono: var(--font-mono) !important;",
      "  --sdk-comment-font-family: var(--font-sans) !important;",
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
      "#ag-quota-tooltip .ag-qb-pool-card .ag-qb-tt-ring-reset {",
      "  font-family: var(--font-sans) !important;",
      "}",
      monoSelectors + " {",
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

  function fetchWithFallback(relPath, validator) {
    const bust = "t=" + Date.now();
    const sources = [
      { url: `https://raw.githubusercontent.com/${REPO_SLUG}/${REPO_BRANCH}/${relPath}?${bust}`, primary: true },
      { url: `https://fastly.jsdelivr.net/gh/${REPO_SLUG}@${REPO_BRANCH}/${relPath}?${bust}`, primary: false },
      { url: `https://cdn.jsdelivr.net/gh/${REPO_SLUG}@${REPO_BRANCH}/${relPath}?${bust}`, primary: false }
    ];

    return new Promise((resolve, reject) => {
      const ctrls = [];
      const timers = [];
      let settled = false;
      let primaryDone = false;
      let mirrorWinner = null;
      let mirrorWaitTimer = 0;
      let failCount = 0;
      const errors = [];

      const finish = (ok, val) => {
        if (settled) return;
        settled = true;
        if (mirrorWaitTimer) clearTimeout(mirrorWaitTimer);
        for (const t of timers) clearTimeout(t);
        for (const c of ctrls) {
          try { c.abort(); } catch (_) {}
        }
        if (ok) resolve(val);
        else reject(val);
      };

      sources.forEach((src) => {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        if (ctrl) ctrls.push(ctrl);
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : 0;
        if (timer) timers.push(timer);

        fetch(src.url, {
          cache: "no-store",
          signal: ctrl ? ctrl.signal : undefined
        })
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.text();
          })
          .then((text) => {
            if (typeof validator === "function" && !validator(text)) {
              throw new Error("内容校验未通过");
            }
            if (settled) return;
            if (src.primary) {
              primaryDone = true;
              finish(true, text);
            } else {
              if (!mirrorWinner) mirrorWinner = text;
              if (primaryDone) {
                finish(true, mirrorWinner);
              } else if (!mirrorWaitTimer) {
                // 给 GitHub 原源最多 1.5s 优先窗口，避免 jsDelivr 12h 旧缓存抢答
                mirrorWaitTimer = setTimeout(() => {
                  if (!settled && mirrorWinner !== null) finish(true, mirrorWinner);
                }, 1500);
              }
            }
          })
          .catch((err) => {
            if (settled) return;
            if (src.primary) {
              primaryDone = true;
              if (mirrorWinner !== null) {
                finish(true, mirrorWinner);
                return;
              }
            }
            errors.push(err);
            failCount++;
            if (failCount >= sources.length) {
              if (mirrorWinner !== null) {
                finish(true, mirrorWinner);
              } else {
                const isAbort = errors.every((e) => e && (e.name === "AbortError" || /abort|timeout/i.test(String(e.message || e))));
                const firstMsg = errors[0] && errors[0].message ? errors[0].message : String(errors[0] || "网络请求失败");
                const errObj = new Error(isAbort ? "TIMEOUT" : firstMsg);
                errObj.isTimeout = isAbort;
                finish(false, errObj);
              }
            }
          })
          .finally(() => {
            if (timer) clearTimeout(timer);
          });
      });
    });
  }

  function copyTextSafe(text) {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => copyTextExecCommand(text));
    }
    return Promise.resolve(copyTextExecCommand(text));
  }

  function copyTextExecCommand(text) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "true");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.pointerEvents = "none";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return Boolean(ok);
    } catch (_) {
      return false;
    }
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
      const pkgText = await fetchWithFallback("package.json", (t) => {
        try {
          const p = JSON.parse(t);
          return Boolean(p && p.version);
        } catch (_) {
          return false;
        }
      });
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
        if (err && err.isTimeout) {
          updateStatusNote = "检查超时（网络受限），请点右侧「复制 CLI 命令」在终端更新";
        } else {
          updateStatusNote = "页面直连受限（网络或安全策略），请点右侧「复制 CLI 命令」在终端更新";
        }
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
      const code = await fetchWithFallback("extension.js", (t) => typeof t === "string" && t.includes(EXT_MARKER));
      if (!code.includes(EXT_MARKER)) {
        throw new Error("远端文件校验失败（缺少扩展标识）");
      }
      const verMatch = code.match(/@ag-claude-lite-version\s+([0-9]+\.[0-9]+\.[0-9]+[^\s]*)/);
      const remoteVer = verMatch ? verMatch[1] : (readUpdateMeta().latestVersion || EXT_VERSION);

      // 预编译验证语法无误
      let compiled;
      try {
        compiled = new Function("ctx", "boot", code);
      } catch (evalErr) {
        const evalMsg = evalErr && evalErr.message ? evalErr.message : String(evalErr);
        if (/unsafe-eval|content security policy|csp/i.test(evalMsg)) {
          throw new Error("页面策略禁止前端热挂载，请点右侧「复制 CLI 命令」更新");
        }
        throw evalErr;
      }

      writeStore(KEY_HOT_VER, remoteVer);
      writeStore(KEY_HOT_CODE, code);
      writeUpdateMeta({ checkedAt: Date.now(), latestVersion: remoteVer, error: "" });

      // 清理当前实例并立即热挂载新版本
      activeRegistry.runCleanups();
      compiled(makeScopedCtx(activeRegistry), rawBoot);
      return;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      updateStatusNote = msg.includes("复制 CLI 命令")
        ? msg
        : `热更新失败 (${msg})，请点右侧「复制 CLI 命令」在终端更新`;
    } finally {
      updateBusy = false;
      syncUpdateRow();
    }
  }

  const FONT_PRESETS = {
    en: [
      { value: "native", label: "原生默认", preview: "Google Sans / Inter", stack: "\"Google Sans Flex\", \"Inter\", -apple-system, sans-serif" },
      { value: "anthropic", label: "Anthropic Serif", preview: "Claude 官方衬线", stack: "\"Anthropic Serif\", Georgia, serif" }
    ],
    zh: [
      { value: "native", label: "原生默认", preview: "系统默认黑体", stack: "\"PingFang SC\", \"Hiragino Sans GB\", sans-serif" },
      { value: "follow-en", label: "跟随英文字体", preview: "适合中英合体字体", stack: "inherit" },
      { value: "wenkai", label: "霞鹜文楷", preview: "LXGW WenKai GB", stack: "\"LXGW WenKai GB\", \"LXGWWenKaiGB-Regular\", sans-serif" },
      { value: "songti", label: "宋体", preview: "Songti SC / STSong", stack: "\"STSongti-SC-Regular\", \"Songti SC\", \"STSong\", \"SimSun\", serif" }
    ]
  };

  const FALLBACK_SYSTEM_FONTS = [
    // macOS / Windows / Linux 常见中文字体
    "PingFang SC", "PingFang TC", "Hiragino Sans GB", "Songti SC", "STSong", "STKaiti", "Kaiti SC",
    "STHeiti", "Heiti SC", "STFangsong", "Baoli SC", "Hannotate SC", "HanziPen SC", "Lantinghei SC",
    "Libian SC", "Wawati SC", "Weibei SC", "Xingkai SC", "Yuanti SC", "Yuppy SC",
    "LXGW WenKai GB", "LXGW WenKai", "LXGW WenKai Mono GB", "LXGW WenKai Mono",
    "Sarasa UI SC", "Sarasa Gothic SC", "Sarasa Term SC",
    "Noto Sans SC", "Noto Serif SC", "Noto Sans CJK SC", "Noto Serif CJK SC",
    "Source Han Sans SC", "Source Han Serif SC", "Source Han Sans CN", "Source Han Serif CN",
    "Microsoft YaHei", "Microsoft JhengHei", "SimSun", "SimHei", "KaiTi", "FangSong", "DengXian", "NSimSun",
    "WenQuanYi Micro Hei", "WenQuanYi Zen Hei", "Smiley Sans",
    // 常见英文字体（衬线 / 无衬线 / 等宽）
    "Anthropic Serif", "Anthropic Mono",
    "SF Pro Text", "SF Pro Display", "SF Pro Rounded", "SF Mono", "New York",
    "Helvetica Neue", "Helvetica", "Arial", "Avenir Next", "Avenir", "Optima", "Futura", "Gill Sans",
    "Georgia", "Palatino", "Baskerville", "Times New Roman", "Didot", "Charter", "Hoefler Text", "Iowan Old Style",
    "Inter", "Google Sans Flex", "Roboto", "Segoe UI", "Ubuntu", "Cantarell", "Noto Sans", "Noto Serif",
    "JetBrains Mono", "Fira Code", "Cascadia Code", "Cascadia Mono", "Menlo", "Monaco", "Consolas",
    "Courier New", "Source Code Pro", "IBM Plex Sans", "IBM Plex Serif", "IBM Plex Mono", "Hack"
  ];

  const CJK_FONT_RE = /[\u4e00-\u9fff]|pingfang|hiragino|songti|kaiti|heiti|fangsong|yahei|jhenghei|simsun|simhei|dengxian|nsimsun|stsong|stkaiti|stheiti|stfangsong|baoli|hannotate|hanzipen|lantinghei|libian|wawati|weibei|xingkai|yuanti|yuppy|lxgw|wenkai|noto\s*(sans|serif)\s*(sc|tc|cjk)|source\s*han|sarasa|wenquanyi|smiley|apple\s*(li|sd)|biaukai|lihei|lisong|microsoft\s*(yahei|jhenghei)/i;

  let cachedSystemFonts = null;
  let systemFontsSource = "";
  let systemFontsLoading = false;
  const openFontDrawers = { en: false, zh: false };
  const fontSearchTerms = { en: "", zh: "" };
  const fontSearchTimers = { en: 0, zh: 0 };
  const drawerRenderKeys = { en: "", zh: "" };

  function isCjkFontName(name) {
    return CJK_FONT_RE.test(String(name || ""));
  }

  function probeInstalledFontsViaCanvas(candidates) {
    try {
      const canvas = document.createElement("canvas");
      const ctx2d = canvas.getContext("2d");
      if (!ctx2d) return [];
      const testStr = "mmmmmmmmmmlliWWWW中文测试";
      const baseFonts = ["monospace", "sans-serif", "serif"];
      const baseWidths = {};
      for (const base of baseFonts) {
        ctx2d.font = "72px " + base;
        baseWidths[base] = ctx2d.measureText(testStr).width;
      }
      const installed = [];
      for (const family of candidates) {
        let detected = false;
        for (const base of baseFonts) {
          ctx2d.font = "72px " + quoteCssFont(family) + ", " + base;
          if (ctx2d.measureText(testStr).width !== baseWidths[base]) {
            detected = true;
            break;
          }
        }
        if (detected) installed.push(family);
      }
      return installed;
    } catch (e) {
      return [];
    }
  }

  async function loadSystemFonts(forceRefresh) {
    if (cachedSystemFonts && !forceRefresh) {
      return { fonts: cachedSystemFonts, source: systemFontsSource };
    }
    if (systemFontsLoading && !forceRefresh) {
      return { fonts: cachedSystemFonts || [], source: systemFontsSource };
    }
    systemFontsLoading = true;
    try {
      let names = [];
      if (typeof window !== "undefined" && typeof window.queryLocalFonts === "function") {
        try {
          const localList = await window.queryLocalFonts();
          if (Array.isArray(localList) && localList.length > 0) {
            const seen = new Set();
            for (const item of localList) {
              const fam = item && item.family ? String(item.family).trim() : "";
              if (!fam || fam.startsWith(".") || seen.has(fam)) continue;
              seen.add(fam);
              names.push(fam);
            }
            systemFontsSource = "system";
          }
        } catch (e) {}
      }

      if (names.length === 0) {
        names = probeInstalledFontsViaCanvas(FALLBACK_SYSTEM_FONTS);
        systemFontsSource = "probe";
      }

      const unique = Array.from(new Set(names));
      unique.sort((a, b) => a.localeCompare(b, "zh-CN"));
      cachedSystemFonts = unique.map((family) => ({
        family,
        isCjk: isCjkFontName(family)
      }));
      return { fonts: cachedSystemFonts, source: systemFontsSource };
    } finally {
      systemFontsLoading = false;
    }
  }

  function getFontDisplayLabel(kind, val) {
    const presets = FONT_PRESETS[kind] || [];
    const hit = presets.find((p) => p.value === val);
    return hit ? hit.label : val;
  }

  function ensureUiStyle() {
    if (document.getElementById(UI_STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = UI_STYLE_ID;
    st.textContent = [
      ".ag-cl-font-trigger {",
      "  display: inline-flex;",
      "  align-items: center;",
      "  justify-content: space-between;",
      "  gap: 8px;",
      "  min-width: 148px;",
      "  max-width: 220px;",
      "  height: 28px;",
      "  padding: 0 10px;",
      "  border-radius: 8px;",
      "  border: 1px solid var(--border, rgba(31, 30, 29, 0.14));",
      "  background: var(--onyx-raised, var(--card, #FFFFFF));",
      "  color: var(--foreground, #1F1E1D);",
      "  font-size: 12px;",
      "  font-weight: 520;",
      "  cursor: pointer;",
      "  transition: border-color 120ms ease, background-color 120ms ease;",
      "}",
      ".ag-cl-font-trigger:hover {",
      "  border-color: var(--primary, #D97757);",
      "}",
      ".ag-cl-font-trigger-text {",
      "  overflow: hidden;",
      "  text-overflow: ellipsis;",
      "  white-space: nowrap;",
      "}",
      ".ag-cl-font-drawer {",
      "  margin: 2px 12px 10px;",
      "  padding: 8px;",
      "  border-radius: 10px;",
      "  border: 1px solid var(--border, rgba(31, 30, 29, 0.13));",
      "  background: var(--onyx-well, var(--muted, rgba(128, 128, 128, 0.06)));",
      "}",
      ".ag-cl-font-search-row {",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 6px;",
      "  margin-bottom: 6px;",
      "}",
      ".ag-cl-font-search {",
      "  flex: 1;",
      "  height: 28px;",
      "  padding: 0 9px;",
      "  border-radius: 7px;",
      "  border: 1px solid var(--border, rgba(31, 30, 29, 0.14));",
      "  background: var(--onyx-raised, var(--card, #FFFFFF));",
      "  color: var(--foreground, inherit);",
      "  font-size: 12px;",
      "  outline: none;",
      "}",
      ".ag-cl-font-search:focus {",
      "  border-color: var(--primary, #D97757);",
      "}",
      ".ag-cl-font-list {",
      "  max-height: 224px;",
      "  overflow-y: auto;",
      "  display: flex;",
      "  flex-direction: column;",
      "  gap: 2px;",
      "  padding-right: 2px;",
      "}",
      ".ag-cl-font-group-title {",
      "  padding: 5px 8px 3px;",
      "  font-size: 10.5px;",
      "  font-weight: 600;",
      "  color: var(--muted-foreground, #5C5852);",
      "  letter-spacing: 0.03em;",
      "}",
      ".ag-cl-font-item {",
      "  display: flex;",
      "  align-items: center;",
      "  justify-content: space-between;",
      "  gap: 10px;",
      "  width: 100%;",
      "  padding: 6px 8px;",
      "  border: 1px solid transparent;",
      "  border-radius: 7px;",
      "  background: transparent;",
      "  color: var(--foreground, inherit);",
      "  text-align: left;",
      "  cursor: pointer;",
      "  transition: background-color 100ms ease, border-color 100ms ease;",
      "}",
      ".ag-cl-font-item:hover {",
      "  background: var(--onyx-raised, var(--card, rgba(255, 255, 255, 0.7)));",
      "}",
      ".ag-cl-font-item.is-active {",
      "  background: var(--onyx-raised, var(--card, #FFFFFF));",
      "  border-color: var(--primary, #D97757);",
      "}",
      ".ag-cl-font-item-name {",
      "  font-size: 12.5px;",
      "  font-weight: 520;",
      "  overflow: hidden;",
      "  text-overflow: ellipsis;",
      "  white-space: nowrap;",
      "}",
      ".ag-cl-font-item-right {",
      "  display: inline-flex;",
      "  align-items: center;",
      "  gap: 8px;",
      "  flex-shrink: 0;",
      "}",
      ".ag-cl-font-item-preview {",
      "  font-size: 11.5px;",
      "  color: var(--muted-foreground, #5C5852);",
      "  white-space: nowrap;",
      "}",
      ".ag-cl-font-item-check {",
      "  width: 14px;",
      "  font-size: 12px;",
      "  font-weight: 700;",
      "  color: var(--primary, #D97757);",
      "  text-align: center;",
      "}"
    ].join("\n");
    (document.head || document.documentElement).appendChild(st);
  }

  function renderFontDrawer(kind) {
    const drawer = document.querySelector("[" + FONT_DRAWER_ATTR + "=\"" + kind + "\"]");
    if (!drawer) return;
    const { enabled, en, zh } = getPrefs();
    const isOpen = enabled !== "off" && openFontDrawers[kind];
    drawer.hidden = !isOpen;
    if (!isOpen) return;

    const currentVal = kind === "en" ? en : zh;
    const listEl = drawer.querySelector("[data-ag-font-list]");
    const statusEl = drawer.querySelector("[data-ag-font-status]");
    if (!listEl) return;

    const query = (fontSearchTerms[kind] || "").trim();
    const qLower = query.toLowerCase();
    const presets = FONT_PRESETS[kind] || [];
    const presetValues = new Set(presets.map((p) => p.value));
    const sysFonts = cachedSystemFonts || [];
    const inSys = sysFonts.some((f) => f.family === currentVal);
    const customCurrent = !presetValues.has(currentVal) && !inSys ? currentVal : "";
    const renderKey = [
      qLower,
      systemFontsSource,
      sysFonts.length,
      systemFontsLoading ? "1" : "0",
      customCurrent
    ].join("\0");

    if (drawerRenderKeys[kind] === renderKey && listEl.childElementCount > 0) {
      listEl.querySelectorAll("[data-ag-font-val]").forEach((btn) => {
        const active = btn.getAttribute("data-ag-font-val") === currentVal;
        btn.classList.toggle("is-active", active);
        const check = btn.querySelector(".ag-cl-font-item-check");
        if (check) check.textContent = active ? "✓" : "";
      });
      return;
    }
    drawerRenderKeys[kind] = renderKey;

    const makeItemBtn = (value, label, previewText, fontCss) => {
      const active = currentVal === value;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("data-ag-font-val", value);
      btn.className = active ? "ag-cl-font-item is-active" : "ag-cl-font-item";

      const nameSpan = document.createElement("span");
      nameSpan.className = "ag-cl-font-item-name";
      nameSpan.style.fontFamily = fontCss;
      nameSpan.textContent = label;

      const rightWrap = document.createElement("span");
      rightWrap.className = "ag-cl-font-item-right";

      const previewSpan = document.createElement("span");
      previewSpan.className = "ag-cl-font-item-preview";
      previewSpan.style.fontFamily = fontCss;
      previewSpan.textContent = previewText;

      const checkSpan = document.createElement("span");
      checkSpan.className = "ag-cl-font-item-check";
      checkSpan.textContent = active ? "✓" : "";

      rightWrap.appendChild(previewSpan);
      rightWrap.appendChild(checkSpan);
      btn.appendChild(nameSpan);
      btn.appendChild(rightWrap);

      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        setPref(kind, value);
      });
      return btn;
    };

    const addGroupTitle = (text) => {
      const div = document.createElement("div");
      div.className = "ag-cl-font-group-title";
      div.textContent = text;
      listEl.appendChild(div);
    };

    listEl.textContent = "";

    // 1. 推荐预设
    const filteredPresets = presets.filter((p) => {
      if (!qLower) return true;
      return p.label.toLowerCase().includes(qLower) || p.value.toLowerCase().includes(qLower) || p.preview.toLowerCase().includes(qLower);
    });
    if (filteredPresets.length > 0) {
      addGroupTitle("推荐预设");
      for (const p of filteredPresets) {
        listEl.appendChild(makeItemBtn(p.value, p.label, p.preview, p.stack));
      }
    }

    // 2. 当前已选的自定义字体（若不在预设与系统列表中）
    if (customCurrent && (!qLower || currentVal.toLowerCase().includes(qLower))) {
      addGroupTitle("当前自定义字体");
      listEl.appendChild(
        makeItemBtn(
          currentVal,
          currentVal,
          kind === "zh" ? "永字八法 汉字" : "AaBbCc 123",
          quoteCssFont(currentVal) + ", sans-serif"
        )
      );
    }

    // 3. 系统字体列表
    const matchingSys = sysFonts.filter((f) => !qLower || f.family.toLowerCase().includes(qLower));
    // 中文列表优先把 CJK 字体排前面；英文列表优先把非 CJK 字体排前面
    const primarySys = [];
    const secondarySys = [];
    for (const f of matchingSys) {
      if ((kind === "zh" && f.isCjk) || (kind === "en" && !f.isCjk)) {
        primarySys.push(f);
      } else {
        secondarySys.push(f);
      }
    }

    if (primarySys.length > 0) {
      addGroupTitle(kind === "zh" ? "系统中文字体" : "系统英文字体");
      for (const f of primarySys) {
        listEl.appendChild(
          makeItemBtn(
            f.family,
            f.family,
            kind === "zh" ? "永字八法" : "AaBbCc",
            quoteCssFont(f.family) + ", sans-serif"
          )
        );
      }
    }
    if (secondarySys.length > 0) {
      addGroupTitle(kind === "zh" ? "其他系统字体" : "其他系统字体（含中文）");
      for (const f of secondarySys) {
        listEl.appendChild(
          makeItemBtn(
            f.family,
            f.family,
            f.isCjk ? "永字八法" : "AaBbCc",
            quoteCssFont(f.family) + ", sans-serif"
          )
        );
      }
    }

    // 4. 搜索关键词未精确命中时提供直接应用自定义字体名
    if (query && !presetValues.has(query) && !sysFonts.some((f) => f.family.toLowerCase() === qLower)) {
      addGroupTitle("自定义字体");
      listEl.appendChild(
        makeItemBtn(
          query,
          "使用「" + query + "」",
          kind === "zh" ? "永字八法" : "AaBbCc",
          quoteCssFont(query) + ", sans-serif"
        )
      );
    }

    if (statusEl) {
      if (systemFontsLoading) {
        statusEl.textContent = "正在读取系统字体…";
      } else if (systemFontsSource === "system") {
        statusEl.textContent = `已加载系统字体 (${sysFonts.length})`;
      } else if (sysFonts.length > 0) {
        statusEl.textContent = `已探测本机常用字体 (${sysFonts.length})`;
      } else {
        statusEl.textContent = "可输入任意系统字体名回车应用";
      }
    }
  }

  function buildFontDrawer(kind) {
    const drawer = document.createElement("div");
    drawer.setAttribute(FONT_DRAWER_ATTR, kind);
    drawer.setAttribute("data-ag-no-i18n", "1");
    drawer.className = "ag-cl-font-drawer";
    drawer.hidden = true;

    const searchRow = document.createElement("div");
    searchRow.className = "ag-cl-font-search-row";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "ag-cl-font-search";
    input.placeholder = kind === "zh" ? "搜索系统字体或输入字体名（如 PingFang SC）..." : "搜索系统字体或输入字体名（如 Georgia）...";
    input.addEventListener("input", () => {
      fontSearchTerms[kind] = input.value;
      if (fontSearchTimers[kind]) clearTimeout(fontSearchTimers[kind]);
      fontSearchTimers[kind] = setTimeout(() => {
        fontSearchTimers[kind] = 0;
        if (!disposed) renderFontDrawer(kind);
      }, 100);
    });
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        const val = input.value.trim();
        if (val) {
          ev.preventDefault();
          setPref(kind, val);
        }
      }
    });

    const statusSpan = document.createElement("span");
    statusSpan.setAttribute("data-ag-font-status", "1");
    statusSpan.style.fontSize = "11px";
    statusSpan.style.color = "var(--muted-foreground, #5C5852)";
    statusSpan.style.whiteSpace = "nowrap";

    const closeBtn = makeActionBtn("收起", false, () => {
      openFontDrawers[kind] = false;
      syncRowState();
    });

    searchRow.appendChild(input);
    searchRow.appendChild(statusSpan);
    searchRow.appendChild(closeBtn);

    const listEl = document.createElement("div");
    listEl.setAttribute("data-ag-font-list", "1");
    listEl.className = "ag-cl-font-list";

    drawer.appendChild(searchRow);
    drawer.appendChild(listEl);
    return drawer;
  }

  function buildFontPickerRow(anchorRow, kind, title, desc) {
    const row = document.createElement("div");
    row.setAttribute(ROW_ATTR, kind);
    row.setAttribute("data-ag-font-kind", kind);
    row.setAttribute("data-ag-font-picker", "1");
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

    const rightCol = document.createElement("div");
    rightCol.className = "shrink-0";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "ag-cl-font-trigger";
    trigger.setAttribute("data-ag-font-trigger", kind);

    const labelSpan = document.createElement("span");
    labelSpan.className = "ag-cl-font-trigger-text";
    labelSpan.setAttribute("data-ag-font-trigger-label", "1");

    const arrowSpan = document.createElement("span");
    arrowSpan.setAttribute("data-ag-font-trigger-arrow", "1");
    arrowSpan.style.fontSize = "10px";
    arrowSpan.style.opacity = "0.7";
    arrowSpan.textContent = "▾";

    trigger.appendChild(labelSpan);
    trigger.appendChild(arrowSpan);
    trigger.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const nextOpen = !openFontDrawers[kind];
      openFontDrawers.en = false;
      openFontDrawers.zh = false;
      openFontDrawers[kind] = nextOpen;
      let loadPromise = null;
      if (nextOpen && !cachedSystemFonts) {
        loadPromise = loadSystemFonts(false);
      }
      syncRowState();
      if (loadPromise) {
        loadPromise.then(() => {
          if (!disposed) renderFontDrawer(kind);
        });
      }
    });

    rightCol.appendChild(trigger);
    row.appendChild(leftCol);
    row.appendChild(rightCol);
    return row;
  }

  function syncRowState() {
    const prefs = getPrefs();
    const off = prefs.enabled === "off";
    if (off) {
      openFontDrawers.en = false;
      openFontDrawers.zh = false;
    }
    const unified = isUnifiedFontMode(prefs.en, prefs.zh);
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
      if (kind === "en" || kind === "zh") {
        const desc = row.querySelector("[data-ag-cl-desc]");
        if (desc) {
          if (kind === "en") {
            desc.textContent =
              unified && prefs.en !== "native"
                ? "单字体模式：中英文共同使用此字体（保留完整字重）"
                : "作用于英文与数字（中文由下方单独控制）";
          } else {
            if (unified && prefs.en === "native") {
              desc.textContent = "已跟随英文字体（当前均为原生默认，零额外样式注入）";
            } else if (unified) {
              desc.textContent = "已跟随「" + getFontDisplayLabel("en", prefs.en) + "」，不做中英拆分，直接按原字体完整渲染";
            } else {
              desc.textContent = "仅作用于中文字符；若用中英合体字体，请选「跟随英文字体」";
            }
          }
        }
      }
      const current = prefs[kind];
      const trigger = row.querySelector("[data-ag-font-trigger]");
      if (trigger) {
        const labelEl = trigger.querySelector("[data-ag-font-trigger-label]");
        const arrowEl = trigger.querySelector("[data-ag-font-trigger-arrow]");
        if (labelEl) {
          labelEl.textContent = getFontDisplayLabel(kind, current);
        }
        if (arrowEl) {
          arrowEl.textContent = openFontDrawers[kind] ? "▴" : "▾";
        }
        trigger.style.borderColor = openFontDrawers[kind] ? "var(--primary, #D97757)" : "";
      } else {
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
      }
    });
    renderFontDrawer("en");
    renderFontDrawer("zh");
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
      actions.appendChild(
        makeActionBtn("复制 CLI 命令", false, () => {
          const cmd = "node ~/.gemini/antigravity/theme-patch/user/claude-lite-update.mjs";
          copyTextSafe(cmd).then((ok) => {
            updateStatusNote = ok
              ? "已复制命令，在终端执行即可 2.5s 自动热更新"
              : `请手动运行：${cmd}`;
            syncUpdateRow();
          });
        })
      );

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

    ensureUiStyle();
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
    const enRow = buildFontPickerRow(
      anchorRow,
      "en",
      "英文字体",
      "作用于英文与数字（中文由下方单独控制）"
    );
    const enDrawer = buildFontDrawer("en");
    const zhRow = buildFontPickerRow(
      anchorRow,
      "zh",
      "中文字体",
      "仅作用于中文字符；若用中英合体字体，请选「跟随英文字体」"
    );
    const zhDrawer = buildFontDrawer("zh");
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
      container.insertBefore(enDrawer, updateAnchor);
      container.insertBefore(zhRow, updateAnchor);
      container.insertBefore(zhDrawer, updateAnchor);
      container.insertBefore(updRow, updateAnchor);
      container.insertBefore(updDrawer, updateAnchor);
    } else {
      container.appendChild(masterRow);
      container.appendChild(colorRow);
      container.appendChild(enRow);
      container.appendChild(enDrawer);
      container.appendChild(zhRow);
      container.appendChild(zhDrawer);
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
  scheduleSilentUpdateCheck();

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

  function onStorageSync(ev) {
    if (!ev || !ev.key || [KEY_ENABLED, KEY_COLOR, KEY_EN, KEY_ZH, KEY_PREFS_TS].includes(ev.key)) {
      initPrefsSync();
      applyColorStyle();
      applyFontStyle();
      syncRowState();
    }
  }
  window.addEventListener("storage", onStorageSync);

  registerCleanup(() => {
    disposed = true;
    if (updateCheckTimer) {
      clearTimeout(updateCheckTimer);
      updateCheckTimer = 0;
    }
    if (fontSearchTimers.en) {
      clearTimeout(fontSearchTimers.en);
      fontSearchTimers.en = 0;
    }
    if (fontSearchTimers.zh) {
      clearTimeout(fontSearchTimers.zh);
      fontSearchTimers.zh = 0;
    }
    drawerRenderKeys.en = "";
    drawerRenderKeys.zh = "";
    try {
      window.removeEventListener("storage", onStorageSync);
    } catch (e) {}
    try {
      obs.disconnect();
    } catch (e) {}
    if (rafId) cancelAnimationFrame(rafId);
    document.querySelectorAll("[" + ROW_ATTR + "], [" + FONT_DRAWER_ATTR + "], [" + UPDATE_ROW_ATTR + "], [" + UPDATE_DRAWER_ATTR + "]").forEach((el) => el.remove());
    [COLOR_STYLE_ID, FONT_STYLE_ID, UI_STYLE_ID].forEach((id) => {
      const st = document.getElementById(id);
      if (st) st.remove();
    });
  });
})();
