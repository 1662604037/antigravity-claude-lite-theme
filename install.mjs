import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO_SLUG = "1662604037/antigravity-claude-lite-theme";
const REPO_BRANCH = "main";
const EXT_MARKER = "__AG_CLAUDE_LITE_EXT__";

const scriptPath = process.argv[1] && process.argv[1] !== "-" ? fileURLToPath(import.meta.url) : "";
const __dirname = scriptPath ? path.dirname(scriptPath) : process.cwd();
const args = new Set(process.argv.slice(2));

const PATCH_DIR = path.join(os.homedir(), ".gemini", "antigravity", "theme-patch");
const USER_DIR = path.join(PATCH_DIR, "user");
const CONFIG_PATH = path.join(USER_DIR, "config.json");
const CUSTOM_JS_PATH = path.join(USER_DIR, "custom.js");
const CUSTOM_CSS_PATH = path.join(USER_DIR, "custom.css");
const UPDATER_PATH = path.join(USER_DIR, "claude-lite-update.mjs");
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

function detectSystemProxy() {
  const envProxy =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.ALL_PROXY ||
    process.env.all_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    "";
  if (envProxy.trim()) {
    return { url: envProxy.trim(), fromEnv: true };
  }
  try {
    if (process.platform === "darwin") {
      const out = execFileSync("scutil", ["--proxy"], { encoding: "utf8", timeout: 2000 });
      const getVal = (k) => {
        const m = out.match(new RegExp(`^\\s*${k}\\s*:\\s*(.+)$`, "m"));
        return m ? m[1].trim() : "";
      };
      if (getVal("HTTPSEnable") === "1" && getVal("HTTPSProxy") && getVal("HTTPSPort")) {
        return { url: `http://${getVal("HTTPSProxy")}:${getVal("HTTPSPort")}`, fromEnv: false };
      }
      if (getVal("HTTPEnable") === "1" && getVal("HTTPProxy") && getVal("HTTPPort")) {
        return { url: `http://${getVal("HTTPProxy")}:${getVal("HTTPPort")}`, fromEnv: false };
      }
      if (getVal("SOCKSEnable") === "1" && getVal("SOCKSProxy") && getVal("SOCKSPort")) {
        return { url: `socks5h://${getVal("SOCKSProxy")}:${getVal("SOCKSPort")}`, fromEnv: false };
      }
    } else if (process.platform === "win32") {
      const enableOut = execFileSync(
        "reg",
        ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings", "/v", "ProxyEnable"],
        { encoding: "utf8", timeout: 2000 }
      );
      if (/0x1\b/i.test(enableOut)) {
        const serverOut = execFileSync(
          "reg",
          ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings", "/v", "ProxyServer"],
          { encoding: "utf8", timeout: 2000 }
        );
        const m = serverOut.match(/ProxyServer\s+REG_SZ\s+(.+)/i);
        if (m && m[1].trim()) {
          const raw = m[1].trim();
          const httpsPart = raw.split(";").find((s) => /^https=/i.test(s));
          const picked = httpsPart ? httpsPart.replace(/^https=/i, "") : raw.split(";")[0].replace(/^http=/i, "");
          if (picked) {
            return { url: /^[a-z]+:\/\//i.test(picked) ? picked : `http://${picked}`, fromEnv: false };
          }
        }
      }
    }
  } catch (_) {}
  return { url: "", fromEnv: false };
}

function fetchViaCurl(url, proxyInfo) {
  const curlBin = process.platform === "win32" ? "curl.exe" : "curl";
  const curlArgs = ["-fsSL", "--connect-timeout", "5", "--max-time", "10", "-H", "Cache-Control: no-cache"];
  if (proxyInfo && proxyInfo.url && !proxyInfo.fromEnv) {
    curlArgs.push("--proxy", proxyInfo.url);
  }
  curlArgs.push(url);
  const res = spawnSync(curlBin, curlArgs, { encoding: "utf8", timeout: 12000, maxBuffer: 4 * 1024 * 1024 });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    const detail = (res.stderr || "").trim().split("\n")[0] || `exit ${res.status}`;
    throw new Error(`curl 失败: ${detail}`);
  }
  return res.stdout;
}

async function fetchTextWithFallback(relPath) {
  const bust = `t=${Date.now()}`;
  const urls = [
    `https://raw.githubusercontent.com/${REPO_SLUG}/${REPO_BRANCH}/${relPath}?${bust}`,
    `https://fastly.jsdelivr.net/gh/${REPO_SLUG}@${REPO_BRANCH}/${relPath}?${bust}`,
    `https://cdn.jsdelivr.net/gh/${REPO_SLUG}@${REPO_BRANCH}/${relPath}?${bust}`
  ];
  const proxyInfo = detectSystemProxy();
  if (proxyInfo.url) {
    console.log(`[Network] 检测到代理: ${proxyInfo.url} (${proxyInfo.fromEnv ? "环境变量" : "系统代理"})`);
  }
  const errors = [];
  for (const url of urls) {
    const host = new URL(url).host;
    try {
      const text = fetchViaCurl(url, proxyInfo);
      if (text && text.trim()) return text;
      throw new Error("返回内容为空");
    } catch (curlErr) {
      try {
        const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.text();
      } catch (fetchErr) {
        const msg = curlErr && curlErr.message ? curlErr.message : String(fetchErr);
        errors.push(`${host}: ${msg}`);
      }
    }
  }
  throw new Error(`全部源拉取失败 -> ${errors.join(" | ")}`);
}

function parseExtVersion(code) {
  const m = String(code || "").match(/@ag-claude-lite-version\s+([0-9]+\.[0-9]+\.[0-9]+[^\s]*)/);
  return m ? m[1] : "unknown";
}

function writeExtensionToCustomJs(extBody) {
  const trimmed = extBody.trim();
  const wrapped = `${EXT_BEGIN}\n${trimmed}\n${EXT_END}\n`;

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
  console.log(`[CustomJS] 已写入 ${CUSTOM_JS_PATH} (v${parseExtVersion(trimmed)})`);
}

function ensureConfigEnabled() {
  let cfg = {};
  if (fs.existsSync(CONFIG_PATH)) {
    cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  }
  cfg.enabled = true;
  cfg.modules = cfg.modules || {};
  cfg.modules.customJs = true;
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + "\n", "utf8");
  console.log(`[Config] 已确保 ${CONFIG_PATH} 中 customJs 已启用（保留原有 preset 与模块配置）`);
}

function writeStandaloneUpdater() {
  if (!scriptPath || !fs.existsSync(scriptPath)) return;
  try {
    fs.copyFileSync(scriptPath, UPDATER_PATH);
    console.log(`[Updater] 已同步独立热更新脚本至 ${UPDATER_PATH}`);
  } catch (err) {
    console.warn("[Updater] 写入独立更新脚本失败:", err.message);
  }
}

async function install(fromRemote = false) {
  ensurePatchInstalled();
  ensureConfigEnabled();

  let extBody = "";
  if (fromRemote || !fs.existsSync(SRC_EXT_PATH)) {
    console.log(`[Update] 正在从 GitHub/jsDelivr 拉取最新 extension.js (${REPO_SLUG}@${REPO_BRANCH})...`);
    extBody = await fetchTextWithFallback("extension.js");
    if (!extBody.includes(EXT_MARKER)) {
      throw new Error("拉取的 extension.js 未通过标识校验，已中止写入。");
    }
  } else {
    extBody = fs.readFileSync(SRC_EXT_PATH, "utf8");
  }

  writeExtensionToCustomJs(extBody);

  if (fromRemote && scriptPath && path.resolve(scriptPath) === path.resolve(UPDATER_PATH)) {
    try {
      const latestInstaller = await fetchTextWithFallback("install.mjs");
      if (latestInstaller.includes(EXT_MARKER)) {
        fs.writeFileSync(UPDATER_PATH, latestInstaller, "utf8");
      }
    } catch (_) {}
  } else {
    writeStandaloneUpdater();
  }

  if (fs.existsSync(CUSTOM_CSS_PATH)) {
    const css = fs.readFileSync(CUSTOM_CSS_PATH, "utf8");
    if (css.includes("__AG_PDF_ISOLATION__")) {
      console.log(`[CustomCSS] 保留现有 ${CUSTOM_CSS_PATH}`);
    }
  }

  runVerifyIfPresent();
  console.log("\n[Done] 完成！已触发基座热重载（无需重启 Antigravity），设置面板新增：");
  console.log("  - 轻量配色：[ 原生 | Claude 暖白 ]");
  console.log("  - 英文字体：自由选择列表（原生 / Anthropic Serif / 系统字体）");
  console.log("  - 中文字体：自由选择列表（原生 / 跟随英文字体 / 霞鹜文楷 / 宋体 / 系统字体）");
  console.log("  - 扩展热更新：支持界面内「检查更新 / 立即热更新」及 CLI `--update`");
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
  if (fs.existsSync(UPDATER_PATH)) {
    fs.unlinkSync(UPDATER_PATH);
    console.log(`[Uninstall] 已移除 ${UPDATER_PATH}`);
  }
  runVerifyIfPresent();
}

const isStandaloneUpdater = scriptPath && path.basename(scriptPath) === "claude-lite-update.mjs";

if (args.has("--fonts")) {
  installFonts();
} else if (args.has("--uninstall")) {
  uninstall();
} else if (args.has("--update") || isStandaloneUpdater) {
  await install(true);
} else {
  await install(false);
}
