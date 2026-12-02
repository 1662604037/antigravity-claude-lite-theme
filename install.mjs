import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));

const PATCH_DIR = path.join(os.homedir(), ".gemini", "antigravity", "theme-patch");
const USER_DIR = path.join(PATCH_DIR, "user");
const CONFIG_PATH = path.join(USER_DIR, "config.json");
const CUSTOM_JS_PATH = path.join(USER_DIR, "custom.js");
const CUSTOM_CSS_PATH = path.join(USER_DIR, "custom.css");
const SRC_EXT_PATH = path.join(__dirname, "extension.js");

const EXT_BEGIN = "// __AG_CLAUDE_LITE_BEGIN__";
const EXT_END = "// __AG_CLAUDE_LITE_END__";

function ensurePatchInstalled() {
  if (!fs.existsSync(USER_DIR)) {
    console.error(`[Error] 未找到船板补丁用户目录: ${USER_DIR}`);
    console.error("请先安装 Anarcadia/chuanban-antigravity-theme-patch (>= 6.0.0) 后再运行本扩展安装脚本。");
    process.exit(1);
  }
}

function installFonts() {
  if (process.platform === "darwin") {
    console.log("[Fonts] 正在通过 Homebrew 安装霞鹜文楷 (font-lxgw-wenkai-gb)...");
    const res = spawnSync("brew", ["install", "--cask", "font-lxgw-wenkai-gb"], { stdio: "inherit" });
    if (res.status !== 0) {
      console.warn("[Fonts] Homebrew 安装未成功，请手动运行: brew install --cask font-lxgw-wenkai-gb");
    }
  } else {
    console.log("[Fonts] 非 macOS 系统，请手动下载并安装 LXGW WenKai GB: https://github.com/lxgw/LxgwWenKai/releases");
  }
  console.log("[Fonts] Anthropic Serif / Mono 可随船板补丁 `node install.mjs install-fonts --auto-download` 自动安装。");
}

function runVerifyIfPresent() {
  const installer = path.join(PATCH_DIR, "install.mjs");
  if (!fs.existsSync(installer)) return;
  try {
    console.log("[Verify] 正在触发补丁热重载与验收...");
    execFileSync(process.execPath, [installer, "verify"], { stdio: "inherit" });
  } catch (err) {
    console.warn("[Verify] 热重载调用失败，请手动重启或刷新 Antigravity:", err.message);
  }
}

function install() {
  ensurePatchInstalled();

  // 1. Update user/config.json: set preset = "native" to bypass heavy 5900-line theme.css
  let cfg = {};
  if (fs.existsSync(CONFIG_PATH)) {
    cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  }
  cfg.enabled = true;
  cfg.preset = "native";
  cfg.modules = cfg.modules || {};
  cfg.modules.customJs = true;
  cfg.modules.perfShield = true;
  cfg.modules.perfShieldContain = true;
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + "\n", "utf8");
  console.log(`[Config] 已更新 ${CONFIG_PATH} (preset: "native", customJs: true)`);

  // 2. Write extension.js into user/custom.js (preserving outside blocks if any)
  const extBody = fs.readFileSync(SRC_EXT_PATH, "utf8").trim();
  const wrapped = `${EXT_BEGIN}\n${extBody}\n${EXT_END}\n`;

  if (fs.existsSync(CUSTOM_JS_PATH)) {
    const existing = fs.readFileSync(CUSTOM_JS_PATH, "utf8");
    const beginIdx = existing.indexOf(EXT_BEGIN);
    const endIdx = existing.indexOf(EXT_END);
    if (beginIdx !== -1 && endIdx !== -1 && endIdx > beginIdx) {
      const updated =
        existing.slice(0, beginIdx).trimEnd() +
        "\n\n" +
        wrapped +
        existing.slice(endIdx + EXT_END.length).trimStart();
      fs.writeFileSync(CUSTOM_JS_PATH, updated.trimStart(), "utf8");
    } else {
      fs.copyFileSync(CUSTOM_JS_PATH, CUSTOM_JS_PATH + ".bak");
      fs.writeFileSync(CUSTOM_JS_PATH, wrapped, "utf8");
    }
  } else {
    fs.writeFileSync(CUSTOM_JS_PATH, wrapped, "utf8");
  }
  console.log(`[CustomJS] 已写入 ${CUSTOM_JS_PATH}`);

  // 3. Ensure user/custom.css doesn't hold stale heavy overrides
  if (fs.existsSync(CUSTOM_CSS_PATH)) {
    const css = fs.readFileSync(CUSTOM_CSS_PATH, "utf8");
    if (css.includes("__AG_PDF_ISOLATION__")) {
      console.log(`[CustomCSS] 保留现有 ${CUSTOM_CSS_PATH}`);
    }
  }

  runVerifyIfPresent();
  console.log("\n[Done] 安装完成！请在 Antigravity「系统设置 → 外观界面」查看三个独立开关：");
  console.log("  - 轻量配色：[ 原生 | Claude 暖白 ]");
  console.log("  - 英文字体：[ 原生 | Anthropic ]");
  console.log("  - 中文字体：[ 原生 | 霞鹜文楷 ]");
}

function uninstall() {
  ensurePatchInstalled();
  if (fs.existsSync(CUSTOM_JS_PATH)) {
    const existing = fs.readFileSync(CUSTOM_JS_PATH, "utf8");
    const beginIdx = existing.indexOf(EXT_BEGIN);
    const endIdx = existing.indexOf(EXT_END);
    if (beginIdx !== -1 && endIdx !== -1 && endIdx > beginIdx) {
      const cleaned = (existing.slice(0, beginIdx) + existing.slice(endIdx + EXT_END.length)).trim();
      fs.writeFileSync(CUSTOM_JS_PATH, cleaned ? cleaned + "\n" : "", "utf8");
      console.log(`[Uninstall] 已从 ${CUSTOM_JS_PATH} 移除扩展代码块`);
    } else if (fs.existsSync(CUSTOM_JS_PATH + ".bak")) {
      fs.copyFileSync(CUSTOM_JS_PATH + ".bak", CUSTOM_JS_PATH);
      console.log(`[Uninstall] 已从备份恢复 ${CUSTOM_JS_PATH}`);
    } else {
      fs.writeFileSync(CUSTOM_JS_PATH, "", "utf8");
      console.log(`[Uninstall] 已清空 ${CUSTOM_JS_PATH}`);
    }
  }
  runVerifyIfPresent();
}

if (args.has("--fonts")) {
  installFonts();
} else if (args.has("--uninstall")) {
  uninstall();
} else {
  install();
}
