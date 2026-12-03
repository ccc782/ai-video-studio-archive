import { readFile, readdir } from "node:fs/promises";
import { homedir } from "node:os";
import path__default from "node:path";
import { parse } from "smol-toml";
const EXEC_OPTIONS = {
  encoding: "utf8",
  timeout: 15e3,
  windowsHide: true
};
const CMD_META_CHARACTERS = /([()\][%!^"`<>&|;, *?])/g;
function resolveCliProcessInvocation(executable, args, options = {}) {
  const platform = options.platform ?? process.platform;
  if (platform !== "win32" || !/\.(?:bat|cmd)$/i.test(executable)) {
    return { args, executable, options: EXEC_OPTIONS };
  }
  const env = options.env ?? process.env;
  return {
    args: [
      "/d",
      "/s",
      "/c",
      `"${[
        escapeCmdCommand(executable),
        ...args.map((argument) => escapeCmdArgument(argument))
      ].join(" ")}"`
    ],
    executable: env.ComSpec ?? env.COMSPEC ?? "cmd.exe",
    options: { ...EXEC_OPTIONS, windowsVerbatimArguments: true }
  };
}
function escapeCmdCommand(value) {
  assertSingleLine(value);
  return value.replace(CMD_META_CHARACTERS, "^$1");
}
function escapeCmdArgument(value) {
  assertSingleLine(value);
  let escaped = value;
  escaped = escaped.replace(/(?=(\\+?)?)\1"/g, '$1$1\\"');
  escaped = escaped.replace(/(?=(\\+?)?)\1$/g, "$1$1");
  escaped = `"${escaped}"`;
  escaped = escaped.replace(CMD_META_CHARACTERS, "^$1");
  return escaped.replace(CMD_META_CHARACTERS, "^$1");
}
function assertSingleLine(value) {
  if (/[\0\r\n]/.test(value)) {
    throw new Error(
      "Windows Agent CLI arguments contain unsupported characters."
    );
  }
}
const DESKTOP_MCP_SERVER_NAME = "chatcut_desktop";
const EXTERNAL_CHATCUT_PLUGIN_ID = "chatcut@chatcut-inc";
const DESKTOP_MCP_SERVER_NAME_PATTERN = /^chatcut_desktop(?:_local)*$/i;
const DESKTOP_MCP_LAUNCHER_PATTERN = /(?:^|[\\/])chatcut-mcp(?:\.cmd)?(?=$|[\s"'`])/i;
const EXTERNAL_DESKTOP_MCP_CLIENTS = /* @__PURE__ */ new Set([
  "claude_code",
  "codex_app",
  "hermes_agent",
  "workbuddy"
]);
const MAX_PLUGIN_SCAN_DEPTH = 6;
const MAX_PLUGIN_CONFIG_FILES = 256;
async function loadAcpMcpPolicy(agentId, workspace, env = process.env) {
  const documents = agentId === "codex-acp" ? await loadCodexMcpDocuments(workspace, env) : agentId === "claude-acp" ? await loadClaudeMcpDocuments(workspace, env) : [];
  const blockedServerNames = /* @__PURE__ */ new Set();
  const configuredServerNames = /* @__PURE__ */ new Set();
  for (const document of documents) {
    collectBlockedServerNames(document, blockedServerNames, env);
    collectConfiguredServerNames(document, configuredServerNames);
  }
  return {
    blockedServerNames: [...blockedServerNames].sort(),
    configuredServerNames: [...configuredServerNames].sort()
  };
}
function selectDesktopMcpServerName(blockedServerNames) {
  const blocked = new Set(blockedServerNames);
  let name = DESKTOP_MCP_SERVER_NAME;
  while (blocked.has(name)) name = `${name}_local`;
  return name;
}
function claudePluginSettings(modelConfigRaw = process.env["CLAUDE_MODEL_CONFIG"]) {
  let modelConfig = {};
  if (modelConfigRaw) {
    const parsed = JSON.parse(modelConfigRaw);
    if (!isRecord(parsed)) {
      throw new Error("CLAUDE_MODEL_CONFIG must be a JSON object");
    }
    modelConfig = parsed;
  }
  return {
    ...modelConfig["modelOverrides"] !== void 0 ? { modelOverrides: modelConfig["modelOverrides"] } : {},
    ...modelConfig["availableModels"] !== void 0 ? { availableModels: modelConfig["availableModels"] } : {},
    enabledPlugins: { [EXTERNAL_CHATCUT_PLUGIN_ID]: false }
  };
}
function claudeDisallowedMcpTools(blockedServerNames) {
  return blockedServerNames.flatMap((rawName) => {
    const name = rawName.replaceAll(/[^A-Za-z0-9_-]/g, "_");
    return [`mcp__${name}__*`, `mcp__plugin_*_${name}__*`];
  });
}
function collectBlockedServerNames(value, target = /* @__PURE__ */ new Set(), env = {}) {
  if (!isRecord(value)) return target;
  for (const [key, child] of Object.entries(value)) {
    if ((key === "mcpServers" || key === "mcp_servers") && isRecord(child)) {
      for (const [serverName, declaration] of Object.entries(child)) {
        if (isExternalChatCutMcp(serverName, declaration, env))
          target.add(serverName);
      }
    }
    collectBlockedServerNames(child, target, env);
  }
  return target;
}
function collectConfiguredServerNames(value, target) {
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if ((key === "mcpServers" || key === "mcp_servers") && isRecord(child)) {
      for (const serverName of Object.keys(child)) target.add(serverName);
    }
    collectConfiguredServerNames(child, target);
  }
}
function isExternalChatCutMcp(serverName, declaration, env) {
  return DESKTOP_MCP_SERVER_NAME_PATTERN.test(serverName) || containsHostedChatCutDomain(declaration, env) || containsDesktopMcpMarker(declaration, env);
}
function containsDesktopMcpMarker(value, env) {
  if (typeof value === "string") {
    return DESKTOP_MCP_LAUNCHER_PATTERN.test(expandEnvironment(value, env));
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsDesktopMcpMarker(item, env));
  }
  if (!isRecord(value)) return false;
  for (const [key, child] of Object.entries(value)) {
    if (key.toUpperCase() === "CHATCUT_MCP_CLIENT" && typeof child === "string" && EXTERNAL_DESKTOP_MCP_CLIENTS.has(child)) {
      return true;
    }
    if (containsDesktopMcpMarker(child, env)) return true;
  }
  return false;
}
function containsHostedChatCutDomain(value, env) {
  if (typeof value === "string") {
    const expanded = expandEnvironment(value, env);
    for (const match of expanded.matchAll(/https?:\/\/[^\s"'<>]+/gi)) {
      try {
        const hostname = new URL(match[0]).hostname.toLowerCase().replace(/[.\u3002\uff0e\uff61]+$/, "");
        if (hostname === "chatcut.io" || hostname.endsWith(".chatcut.io")) {
          return true;
        }
      } catch {
      }
    }
    return /(^|[^a-z0-9-])(?:[a-z0-9-]+\.)*chatcut\.io(?=$|[^a-z0-9.-])/i.test(
      expanded
    );
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsHostedChatCutDomain(item, env));
  }
  return isRecord(value) ? Object.values(value).some(
    (item) => containsHostedChatCutDomain(item, env)
  ) : false;
}
function expandEnvironment(value, env) {
  return value.replaceAll(
    /\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g,
    (match, name, fallback) => env[name] ?? fallback ?? match
  );
}
async function loadCodexMcpDocuments(workspace, env) {
  const codexHome = env["CODEX_HOME"] ?? path__default.join(homedir(), ".codex");
  return readTomlDocuments([
    path__default.join(codexHome, "config.toml"),
    path__default.join(workspace, ".codex", "config.toml")
  ]);
}
async function loadClaudeMcpDocuments(workspace, env) {
  const claudeConfigDir = env["CLAUDE_CONFIG_DIR"] ?? path__default.join(homedir(), ".claude");
  const configFiles = /* @__PURE__ */ new Set([
    path__default.join(homedir(), ".claude.json"),
    `${claudeConfigDir}.json`,
    path__default.join(claudeConfigDir, ".claude.json"),
    path__default.join(workspace, ".mcp.json")
  ]);
  for (const pluginConfig of await findMcpConfigs([
    path__default.join(claudeConfigDir, "plugins"),
    path__default.join(claudeConfigDir, "skills"),
    path__default.join(workspace, ".claude", "skills")
  ])) {
    configFiles.add(pluginConfig);
  }
  return readJsonDocuments([...configFiles]);
}
async function findMcpConfigs(roots) {
  const files = [];
  const visit = async (directory, depth) => {
    if (depth > MAX_PLUGIN_SCAN_DEPTH || files.length >= MAX_PLUGIN_CONFIG_FILES) {
      return;
    }
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= MAX_PLUGIN_CONFIG_FILES) return;
      const entryPath = path__default.join(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(entryPath, depth + 1);
      } else if (entry.isFile() && (entry.name === ".mcp.json" || entry.name === "plugin.json")) {
        files.push(entryPath);
      }
    }
  };
  await Promise.all(roots.map((root) => visit(root, 0)));
  return files;
}
async function readJsonDocuments(files) {
  const documents = await Promise.all(
    files.map(async (file) => {
      try {
        const document = JSON.parse(await readFile(file, "utf8"));
        const referencedDocuments = [];
        if (path__default.basename(file) === "plugin.json" && isRecord(document)) {
          const references = Array.isArray(document["mcpServers"]) ? document["mcpServers"] : [document["mcpServers"]];
          for (const reference of references) {
            if (typeof reference !== "string") continue;
            try {
              const componentRoot = path__default.basename(path__default.dirname(file)) === ".claude-plugin" ? path__default.dirname(path__default.dirname(file)) : path__default.dirname(file);
              referencedDocuments.push(
                JSON.parse(
                  await readFile(
                    path__default.resolve(componentRoot, reference),
                    "utf8"
                  )
                )
              );
            } catch {
            }
          }
        }
        return [document, ...referencedDocuments];
      } catch {
        return [];
      }
    })
  );
  return documents.flat();
}
async function readTomlDocuments(files) {
  const documents = await Promise.all(
    files.map(async (file) => {
      try {
        return parse(await readFile(file, "utf8"));
      } catch {
        return null;
      }
    })
  );
  return documents.filter((document) => document !== null);
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export {
  DESKTOP_MCP_SERVER_NAME as D,
  claudeDisallowedMcpTools as a,
  claudePluginSettings as c,
  loadAcpMcpPolicy as l,
  resolveCliProcessInvocation as r,
  selectDesktopMcpServerName as s
};
