/**
 * user/custom.js — 在系统设置「外观界面」提供轻量级独立开关：
 * 1) 轻量配色：[ 原生 | Claude 暖白 ]（仅注入 :root 纯 CSS 变量，零重型选择器）
 * 2) 英文字体：[ 原生 | Anthropic ]
 * 3) 中文字体：[ 原生 | 霞鹜文楷 ]
 */
(function () {
  const KEY_COLOR = "ag_user_light_color";
  const KEY_EN = "ag_user_font_en";
  const KEY_ZH = "ag_user_font_zh";
  const COLOR_STYLE_ID = "ag-user-claude-colors-style";
  const FONT_STYLE_ID = "ag-user-anthropic-font-style";
  const ROW_ATTR = "data-ag-anthropic-font-row";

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

  function getPrefs() {
    return {
      color: readStore(KEY_COLOR) || "claude",
      en: readStore(KEY_EN) || "anthropic",
      zh: readStore(KEY_ZH) || "wenkai"
    };
  }

  function setPref(kind, val) {
    const keyMap = { color: KEY_COLOR, en: KEY_EN, zh: KEY_ZH };
    writeStore(keyMap[kind], val);
    if (kind === "color") {
      applyColorStyle();
    } else {
      applyFontStyle();
    }
    syncRowState();
  }

  function applyColorStyle() {
    const { color } = getPrefs();
    let styleEl = document.getElementById(COLOR_STYLE_ID);
    if (color === "native") {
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
      "  --sidebar-border: rgba(0, 0, 0, 0.22) !important;",
      "  --border: rgba(0, 0, 0, 0.22) !important;",
      "  --vscode-sideBar-background: #F7F5F0 !important;",
      "  --card: #FFFFFF !important;",
      "  --card-border: rgba(0, 0, 0, 0.22) !important;",
      "  --card-edge: rgba(0, 0, 0, 0.22) !important;",
      "  --sash-line: rgba(0, 0, 0, 0.22) !important;",
      "  --secondary-foreground: #0A0A0A !important;",
      "  --muted-foreground: #5C5852 !important;",
      "  --onyx-frame: #ECE9E1 !important;",
      "  --onyx-well: #F7F5F0 !important;",
      "  --onyx-raised: #FFFFFF !important;",
      "  --onyx-selected: #ECE9E1 !important;",
      "  --onyx-key: #FFFFFF !important;",
      "  --glass: #F9F7F2 !important;",
      "  --glass-border: rgba(0, 0, 0, 0.22) !important;",
      "  --glass-highlight: transparent !important;",
      "  --home-glow: transparent !important;",
      "  --code-foreground: #262422 !important;",
      "}",
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is(#antigravity\\.agentSidePanelInputBox, .surface-composer) {",
      "  border: 2px solid #DFAC98 !important;",
      "  background-color: #FFFFFF !important;",
      "  box-shadow: 0 2px 8px -2px rgba(60, 20, 15, 0.05) !important;",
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
      "html:not([data-ag-theme-mode=\"dark\"]):not(.dark) :is([data-markdown-root], .prose, .markdown) :is(a, a span, [data-uri^=\"file:\"], [data-uri^=\"file:\"] span, [data-uri^=\"vscode-\"], [data-uri^=\"vscode-\"] span) {",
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
    const { en, zh } = getPrefs();
    let styleEl = document.getElementById(FONT_STYLE_ID);
    if (en === "native" && zh === "native") {
      if (styleEl) styleEl.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = FONT_STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }

    const parts = [];
    if (zh === "wenkai") {
      parts.push(
        "@font-face {",
        "  font-family: \"AgUserCJK\";",
        "  src: local(\"LXGW WenKai GB\"), local(\"LXGWWenKaiGB-Regular\");",
        "  font-weight: 100 499;",
        "  unicode-range: U+2E80-2EFF, U+3000-303F, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FF00-FFEF;",
        "}",
        "@font-face {",
        "  font-family: \"AgUserCJK\";",
        "  src: local(\"LXGW WenKai GB Medium\"), local(\"LXGWWenKaiGB-Medium\"), local(\"LXGW WenKai GB\");",
        "  font-weight: 500 900;",
        "  unicode-range: U+2E80-2EFF, U+3000-303F, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FF00-FFEF;",
        "}",
        "@font-face {",
        "  font-family: \"AgUserCJKMono\";",
        "  src: local(\"LXGW WenKai Mono GB\"), local(\"LXGWWenKaiMonoGB-Regular\");",
        "  font-weight: 100 900;",
        "  unicode-range: U+2E80-2EFF, U+3000-303F, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FF00-FFEF;",
        "}"
      );
    }

    const proseStack = [];
    if (en === "anthropic") proseStack.push("\"Anthropic Serif\"");
    if (zh === "wenkai") proseStack.push("\"AgUserCJK\"");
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
      "html, body, body[data-agy-font], button, select, nav, header, aside, input, textarea {",
      "  font-family: var(--font-sans) !important;",
      "}",
      "[data-markdown-root], [data-testid=\"user-message-content\"], .agy-user-bubble {",
      "  font-family: var(--font-sans) !important;",
      "}",
      "code, pre, kbd, samp, .font-mono, :is([data-markdown-root], .select-text) :is(code, pre, kbd, samp, .font-mono) {",
      "  font-family: var(--font-mono) !important;",
      "}"
    );

    styleEl.textContent = parts.join("\n");
  }

  function syncRowState() {
    const prefs = getPrefs();
    document.querySelectorAll("[" + ROW_ATTR + "]").forEach((row) => {
      const kind = row.getAttribute("data-ag-font-kind");
      const current = prefs[kind];
      row.querySelectorAll("[data-ag-af-val]").forEach((btn) => {
        const active = btn.getAttribute("data-ag-af-val") === current;
        btn.setAttribute("aria-pressed", String(active));
        btn.style.background = active ? "var(--background, #fff)" : "transparent";
        btn.style.color = active ? "var(--foreground, #111)" : "var(--muted-foreground, #666)";
        btn.style.boxShadow = active ? "0 1px 2px rgba(0,0,0,0.08)" : "none";
      });
    });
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
    descSpan.style.fontSize = "12px";
    descSpan.style.opacity = "0.72";
    descSpan.textContent = desc;
    leftCol.appendChild(titleSpan);
    leftCol.appendChild(descSpan);

    const rightCol = document.createElement("div");
    rightCol.className = "shrink-0";
    const grp = document.createElement("div");
    grp.setAttribute("role", "group");
    grp.style.display = "inline-flex";
    grp.style.alignItems = "center";
    grp.style.gap = "2px";
    grp.style.padding = "2px";
    grp.style.borderRadius = "8px";
    grp.style.background = "var(--muted, rgba(128,128,128,0.12))";

    options.forEach(([val, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-ag-af-val", val);
      b.textContent = label;
      b.style.padding = "4px 10px";
      b.style.fontSize = "12px";
      b.style.borderRadius = "6px";
      b.style.border = "none";
      b.style.cursor = "pointer";
      b.style.transition = "all 120ms ease";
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

  function ensureSettingsRows() {
    let anchorRow =
      document.querySelector("[data-ag-lang-row=\"1\"]") ||
      document.querySelector("[data-ag-sys-follow-row=\"1\"]");
    if (!anchorRow) {
      const tg = document.querySelector(".agy-card [data-ag-theme-toggle-group=\"1\"]") ||
                 document.querySelector(".agy-card [data-slot=\"toggle-group\"]");
      if (tg) anchorRow = tg.closest(".agy-card > div");
    }
    if (!anchorRow || !anchorRow.parentElement) return;
    const card = anchorRow.parentElement;
    if (card.querySelector("[" + ROW_ATTR + "=\"color\"]")) return;

    const updateAnchor = card.querySelector("[data-ag-patch-update-row=\"1\"], [data-ag-patch-update-drawer=\"1\"]");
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
      [["native", "原生"], ["wenkai", "霞鹜文楷"]]
    );

    if (updateAnchor && updateAnchor.parentElement === card) {
      card.insertBefore(colorRow, updateAnchor);
      card.insertBefore(enRow, updateAnchor);
      card.insertBefore(zhRow, updateAnchor);
    } else {
      card.appendChild(colorRow);
      card.appendChild(enRow);
      card.appendChild(zhRow);
    }
    syncRowState();
  }

  applyColorStyle();
  applyFontStyle();
  ensureSettingsRows();

  let rafId = 0;
  const obs = new MutationObserver(() => {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      ensureSettingsRows();
    });
  });
  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }

  if (typeof ctx !== "undefined" && typeof ctx.onCleanup === "function") {
    ctx.onCleanup(() => {
      try { obs.disconnect(); } catch (e) {}
      if (rafId) cancelAnimationFrame(rafId);
      document.querySelectorAll("[" + ROW_ATTR + "]").forEach((el) => el.remove());
      [COLOR_STYLE_ID, FONT_STYLE_ID].forEach((id) => {
        const st = document.getElementById(id);
        if (st) st.remove();
      });
    });
  }
})();
