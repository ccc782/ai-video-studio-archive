import { writeFileSync, existsSync, readFileSync } from "fs";
import { Buffer } from "node:buffer";
import { mkdir, appendFile, stat, rename } from "node:fs/promises";
import path__default from "node:path";
const SECRET_PATTERNS = [
  // JWTs (three base64url segments)
  [/eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}/g, "[jwt]"],
  [/(bearer\s+)[\w.~+/-]{16,}/gi, "$1[redacted]"],
  // Anthropic/OpenAI-style API keys
  [/\bsk-[\w-]{16,}/g, "[api-key]"],
  // AWS access key ids
  [/\b(?:AKIA|ASIA)[A-Z0-9]{12,}/g, "[aws-key]"],
  // Provider env assignments echoed into subprocess stderr dumps
  [
    /\b((?:ANTHROPIC_AUTH_TOKEN|ANTHROPIC_API_KEY|AWS_BEARER_TOKEN_BEDROCK|OPENROUTER_API_KEY)\s*[=:]\s*)[^\s"']+/g,
    "$1[redacted]"
  ],
  // Signed-URL / query-string credentials
  [
    /([?&](?:X-Amz-Signature|X-Amz-Credential|X-Amz-Security-Token|access_token|api_key|apikey|signature|sig|token|key)=)[^&\s"']+/gi,
    "$1[redacted]"
  ]
];
function scrubSecrets(text) {
  let out = text;
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}
function isConnectionClosedErrorCode(code) {
  return code === "ERR_CONNECTION_CLOSED";
}
function extractErrorDetails(error, seen = /* @__PURE__ */ new Set()) {
  if (typeof error === "string") return { message: error };
  if (!error || typeof error !== "object") return { message: String(error) };
  if (seen.has(error)) return { message: "[circular cause]" };
  seen.add(error);
  const value = error;
  const result = {
    message: typeof value.message === "string" ? value.message : String(error)
  };
  for (const key of [
    "name",
    "type",
    "source",
    "stderr",
    "stdout",
    "stack"
  ])
    if (typeof value[key] === "string") result[key] = value[key];
  if (typeof value.code === "string" || typeof value.code === "number")
    result.code = value.code;
  if (typeof value.exitCode === "number") result.exitCode = value.exitCode;
  if (value.cause !== void 0)
    result.cause = extractErrorDetails(value.cause, seen);
  if (Array.isArray(value.errors))
    result.errors = value.errors.map(
      (child) => extractErrorDetails(child, seen)
    );
  if (value.data !== void 0) result.data = value.data;
  return result;
}
function humanizeError(details) {
  let category = "unknown";
  if (details.source === "harness") {
    switch (details.code) {
      case "first_model_event_stall":
        category = "first_model_event_timeout";
        break;
      case "stream_idle_stall":
        category = "stream_idle_timeout";
        break;
      case "stream_ended_without_result":
        category = "stream_ended_without_result";
        break;
      case "upstream_unreachable":
        category = "network";
        break;
    }
  }
  if (isConnectionClosedErrorCode(details.code)) {
    category = "socket_closed";
  }
  const message = category === "socket_closed" ? "The connection to the AI service dropped before the response finished. Please try again." : details.message || "The AI stopped before returning a usable result. Try again.";
  return {
    category,
    message,
    userMessage: message,
    retryable: false,
    log: { severity: "error" },
    ...details.source ? { source: details.source } : {},
    ...details.code !== void 0 ? { code: details.code } : {}
  };
}
function parseTokenStore(raw) {
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
  const rec = obj;
  const out = {};
  if (typeof rec.backendOrigin === "string" && rec.backendOrigin) {
    out.backendOrigin = rec.backendOrigin;
  }
  if (typeof rec.jwt === "string" && rec.jwt) out.jwt = rec.jwt;
  if (typeof rec.profileId === "string" && rec.profileId) {
    out.profileId = rec.profileId;
  }
  if (typeof rec.sessionToken === "string" && rec.sessionToken) {
    out.sessionToken = rec.sessionToken;
  }
  if (typeof rec.token === "string" && rec.token) out.token = rec.token;
  const user = parseAuthUser(rec.user);
  if (user) out.user = user;
  if (typeof rec.userId === "string" && rec.userId) out.userId = rec.userId;
  if (typeof rec.expiresAt === "number") out.expiresAt = rec.expiresAt;
  return out;
}
function pickValidToken(store, now, scope) {
  if (!store.token) return null;
  if (store.expiresAt !== void 0 && now >= store.expiresAt) return null;
  if (!scopeMatches(store, scope)) return null;
  return store.token;
}
function pickValidAuthTokens(store, now, scope) {
  if (!store.jwt || !store.sessionToken) return null;
  if (store.expiresAt !== void 0 && now >= store.expiresAt) return null;
  if (!scopeMatches(store, scope)) return null;
  const jwtUserId = jwtSubject(store.jwt);
  if (store.userId && jwtUserId && store.userId !== jwtUserId) return null;
  const userId = jwtUserId ?? store.userId;
  const user = pickAuthUser(store, scope);
  return {
    jwt: store.jwt,
    sessionToken: store.sessionToken,
    ...user ? { user } : {},
    ...userId ? { userId } : {}
  };
}
function pickRenewableSession(store, scope) {
  if (!store.sessionToken) return null;
  if (!scopeMatches(store, scope)) return null;
  const jwtUserId = store.jwt ? jwtSubject(store.jwt) : void 0;
  if (store.userId && jwtUserId && store.userId !== jwtUserId) return null;
  const userId = jwtUserId ?? store.userId;
  const user = pickAuthUser(store, scope);
  return {
    sessionToken: store.sessionToken,
    ...user ? { user } : {},
    ...userId ? { userId } : {}
  };
}
function pickAuthIdentity(store, scope) {
  if (!store.sessionToken) return void 0;
  if (!scopeMatches(store, scope)) return void 0;
  const jwtUserId = store.jwt ? jwtSubject(store.jwt) : void 0;
  if (store.userId && jwtUserId && store.userId !== jwtUserId) return void 0;
  return jwtUserId ?? store.userId;
}
function pickAuthUser(store, scope) {
  const identity = pickAuthIdentity(store, scope);
  if (!identity || store.user?.id !== identity) return void 0;
  return store.user;
}
function mergeAuthUser(store, scope, expectedSessionToken, user) {
  const session = pickRenewableSession(store, scope);
  if (!session || session.sessionToken !== expectedSessionToken || session.userId !== user.id) {
    return void 0;
  }
  return { ...store, user };
}
function parseAuthUser(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return void 0;
  }
  const user = value;
  if (typeof user.id !== "string" || !user.id || typeof user.email !== "string" || !user.email || typeof user.name !== "string" || typeof user.emailVerified !== "boolean" || typeof user.createdAt !== "string" || !isFiniteDate(user.createdAt) || typeof user.updatedAt !== "string" || !isFiniteDate(user.updatedAt) || !(user.image === void 0 || user.image === null || typeof user.image === "string")) {
    return void 0;
  }
  return {
    createdAt: user.createdAt,
    email: user.email,
    emailVerified: user.emailVerified,
    id: user.id,
    ...user.image !== void 0 ? { image: user.image } : {},
    name: user.name,
    updatedAt: user.updatedAt
  };
}
function isFiniteDate(value) {
  return Number.isFinite(Date.parse(value));
}
function jwtSubject(jwt) {
  const payload = jwt.split(".")[1];
  if (!payload) return void 0;
  try {
    const value = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return void 0;
    }
    const subject = value.sub;
    return typeof subject === "string" && subject.length > 0 ? subject : void 0;
  } catch {
    return void 0;
  }
}
function scopeMatches(store, scope) {
  if (!scope) return true;
  return store.profileId === scope.profileId && store.backendOrigin === scope.backendOrigin;
}
function createTokenStore(options) {
  const tokenFile = options.filePath;
  const tokenScope = options.scope;
  function loadToken() {
    const file = tokenFile();
    if (!existsSync(file)) return null;
    try {
      return pickValidToken(
        parseTokenStore(readFileSync(file, "utf8")),
        Date.now(),
        tokenScope()
      );
    } catch {
      return null;
    }
  }
  function loadAuthTokens() {
    const file = tokenFile();
    if (!existsSync(file)) return null;
    try {
      return pickValidAuthTokens(
        parseTokenStore(readFileSync(file, "utf8")),
        Date.now(),
        tokenScope()
      );
    } catch {
      return null;
    }
  }
  function loadRenewableSession() {
    const file = tokenFile();
    if (!existsSync(file)) return null;
    try {
      return pickRenewableSession(
        parseTokenStore(readFileSync(file, "utf8")),
        tokenScope()
      );
    } catch {
      return null;
    }
  }
  function loadAuthIdentity() {
    const file = tokenFile();
    if (!existsSync(file)) return void 0;
    try {
      return pickAuthIdentity(
        parseTokenStore(readFileSync(file, "utf8")),
        tokenScope()
      );
    } catch {
      return void 0;
    }
  }
  function saveToken(token, ttlMs = 2 * 24 * 60 * 60 * 1e3) {
    try {
      writeFileSync(
        tokenFile(),
        JSON.stringify({
          ...tokenScope(),
          expiresAt: Date.now() + ttlMs,
          token
        }),
        { mode: 384 }
      );
    } catch {
    }
  }
  function saveAuthTokens(tokens, ttlMs = 2 * 24 * 60 * 60 * 1e3) {
    try {
      const existing = readTokenStore();
      const nextStore = {
        ...tokenScope(),
        expiresAt: Date.now() + ttlMs,
        jwt: tokens.jwt,
        sessionToken: tokens.sessionToken,
        ...tokens.userId ? { userId: tokens.userId } : {}
      };
      const scope = tokenScope();
      const existingUser = existing ? pickAuthUser(existing, scope) : void 0;
      const nextIdentity = pickAuthIdentity(nextStore, scope);
      const suppliedUser = tokens.user?.id === nextIdentity ? tokens.user : void 0;
      writeFileSync(
        tokenFile(),
        JSON.stringify({
          ...nextStore,
          ...suppliedUser ? { user: suppliedUser } : existingUser?.id === nextIdentity ? { user: existingUser } : {}
        }),
        { mode: 384 }
      );
    } catch {
    }
  }
  function saveAuthUser(input) {
    try {
      const current = readTokenStore();
      if (!current) return false;
      const merged = mergeAuthUser(
        current,
        tokenScope(),
        input.sessionToken,
        input.user
      );
      if (!merged) return false;
      writeFileSync(tokenFile(), JSON.stringify(merged), { mode: 384 });
      return true;
    } catch {
      return false;
    }
  }
  function readTokenStore() {
    const file = tokenFile();
    if (!existsSync(file)) return null;
    return parseTokenStore(readFileSync(file, "utf8"));
  }
  function clearToken() {
    try {
      writeFileSync(tokenFile(), JSON.stringify({}), { mode: 384 });
    } catch {
    }
  }
  return {
    loadToken,
    loadAuthTokens,
    loadRenewableSession,
    loadAuthIdentity,
    saveToken,
    saveAuthTokens,
    saveAuthUser,
    clearToken
  };
}
const CHATCUT_RUNTIME_SOURCE_PROPERTY = "chatcut_runtime_source";
const CHATCUT_LAUNCH_CLIENT_PARAM = "chatcutLaunchClient";
const CHATCUT_LAUNCH_SURFACE_PARAM = "chatcutLaunchSurface";
const RUNTIME_CLIENT_PROPERTY = "runtime_client";
const SOURCE_CLIENT_PROPERTY = "source_client";
const RUNTIME_SOURCE_CALLERS = [
  "codex_app",
  "chatcut_desktop_app",
  "workbuddy",
  "kimi_work",
  "qwen_work",
  "doubao",
  "grok",
  "cursor",
  "claude_code",
  "hermes_agent",
  "deepseek_harness",
  "trae",
  "claude_ai",
  "chatgpt",
  "antigravity",
  "manus",
  "muse",
  "opencode",
  "qoder",
  "unknown"
];
const CODEX_PLUGIN_CHAT_RUNTIME_SOURCE = "codex_app__plugin_chat";
const CHATCUT_WEB_RUNTIME_SOURCE = "chatcut__web_app";
const CHATCUT_DESKTOP_APP_RUNTIME_SOURCE = "chatcut__desktop_app";
const CHATCUT_DESKTOP_CODEX_CLI_RUNTIME_SOURCE = "chatcut_desktop_app__codex_cli";
const CHATCUT_DESKTOP_CLAUDE_CLI_RUNTIME_SOURCE = "chatcut_desktop_app__claude_cli";
const CHATCUT_DESKTOP_DSH_CLI_RUNTIME_SOURCE = "chatcut_desktop_app__dsh_cli";
const CHATCUT_DESKTOP_HERMES_CLI_RUNTIME_SOURCE = "chatcut_desktop_app__hermes_cli";
const CHATCUT_DESKTOP_ANTIGRAVITY_CLI_RUNTIME_SOURCE = "chatcut_desktop_app__antigravity_cli";
const UNKNOWN_BROWSER_RUNTIME_SOURCE = "unknown__ext_browser";
const CHATCUT_RUNTIME_SOURCES = [
  CODEX_PLUGIN_CHAT_RUNTIME_SOURCE,
  "codex_app__hosted_mcp",
  "codex_app__chatcut_app_mcp",
  "codex_app__in_app_browser",
  "codex_app__ext_browser",
  "workbuddy__hosted_mcp",
  "workbuddy__chatcut_app_mcp",
  "workbuddy__in_app_browser",
  "workbuddy__ext_browser",
  "kimi_work__hosted_mcp",
  "kimi_work__chatcut_app_mcp",
  "kimi_work__in_app_browser",
  "kimi_work__ext_browser",
  "qwen_work__hosted_mcp",
  "qwen_work__chatcut_app_mcp",
  "qwen_work__in_app_browser",
  "qwen_work__ext_browser",
  "doubao__hosted_mcp",
  "doubao__chatcut_app_mcp",
  "doubao__in_app_browser",
  "doubao__ext_browser",
  "grok__hosted_mcp",
  "grok__chatcut_app_mcp",
  "grok__in_app_browser",
  "grok__ext_browser",
  "cursor__hosted_mcp",
  "cursor__chatcut_app_mcp",
  "cursor__in_app_browser",
  "cursor__ext_browser",
  "claude_code__hosted_mcp",
  "claude_code__chatcut_app_mcp",
  "claude_code__in_app_browser",
  "claude_code__ext_browser",
  "hermes_agent__hosted_mcp",
  "deepseek_harness__hosted_mcp",
  "hermes_agent__chatcut_app_mcp",
  "deepseek_harness__chatcut_app_mcp",
  "hermes_agent__in_app_browser",
  "deepseek_harness__in_app_browser",
  "hermes_agent__ext_browser",
  "deepseek_harness__ext_browser",
  "trae__hosted_mcp",
  "trae__chatcut_app_mcp",
  "trae__in_app_browser",
  "trae__ext_browser",
  "chatcut_desktop_app__ext_browser",
  CHATCUT_DESKTOP_CODEX_CLI_RUNTIME_SOURCE,
  CHATCUT_DESKTOP_CLAUDE_CLI_RUNTIME_SOURCE,
  CHATCUT_DESKTOP_DSH_CLI_RUNTIME_SOURCE,
  CHATCUT_DESKTOP_HERMES_CLI_RUNTIME_SOURCE,
  CHATCUT_DESKTOP_ANTIGRAVITY_CLI_RUNTIME_SOURCE,
  CHATCUT_WEB_RUNTIME_SOURCE,
  CHATCUT_DESKTOP_APP_RUNTIME_SOURCE,
  "claude_ai__hosted_mcp",
  "claude_ai__chatcut_app_mcp",
  "claude_ai__in_app_browser",
  "claude_ai__ext_browser",
  "chatgpt__hosted_mcp",
  "chatgpt__chatcut_app_mcp",
  "chatgpt__in_app_browser",
  "chatgpt__ext_browser",
  "antigravity__hosted_mcp",
  "antigravity__chatcut_app_mcp",
  "antigravity__in_app_browser",
  "antigravity__ext_browser",
  "manus__hosted_mcp",
  "manus__chatcut_app_mcp",
  "manus__in_app_browser",
  "manus__ext_browser",
  "muse__hosted_mcp",
  "muse__chatcut_app_mcp",
  "muse__in_app_browser",
  "muse__ext_browser",
  "opencode__hosted_mcp",
  "opencode__chatcut_app_mcp",
  "opencode__in_app_browser",
  "opencode__ext_browser",
  "qoder__hosted_mcp",
  "qoder__chatcut_app_mcp",
  "qoder__in_app_browser",
  "qoder__ext_browser",
  "unknown__hosted_mcp",
  "unknown__chatcut_app_mcp",
  UNKNOWN_BROWSER_RUNTIME_SOURCE
];
function runtimeSourceForDesktopAgent(agentId) {
  if (agentId === "codex-acp" || agentId === "magpie-acp") {
    return CHATCUT_DESKTOP_CODEX_CLI_RUNTIME_SOURCE;
  }
  if (agentId === "claude-acp") {
    return CHATCUT_DESKTOP_CLAUDE_CLI_RUNTIME_SOURCE;
  }
  if (agentId === "hermes-acp") {
    return CHATCUT_DESKTOP_HERMES_CLI_RUNTIME_SOURCE;
  }
  if (agentId === "dsh-acp") {
    return CHATCUT_DESKTOP_DSH_CLI_RUNTIME_SOURCE;
  }
  if (agentId === "antigravity-acp") {
    return CHATCUT_DESKTOP_ANTIGRAVITY_CLI_RUNTIME_SOURCE;
  }
  return null;
}
const SOURCE_CLIENTS = [
  "web",
  "desktop",
  "codex",
  "claude_code",
  "hermes_agent",
  "deepseek_harness",
  "trae",
  "workbuddy",
  "kimi_work",
  "qwen_work",
  "doubao",
  "grok",
  "cursor",
  "claude_ai",
  "chatgpt",
  "antigravity",
  "manus",
  "muse",
  "opencode",
  "qoder",
  "unknown"
];
new Set(SOURCE_CLIENTS);
const RUNTIME_CLIENTS = [
  "web",
  "desktop",
  "desktop_codex_cli",
  "desktop_claude_cli",
  "desktop_dsh_cli",
  "desktop_hermes_cli",
  "desktop_antigravity_cli",
  "codex_browser",
  "codex_hosted_mcp",
  "codex_desktop_mcp",
  "codex_chat",
  "workbuddy_browser",
  "workbuddy_hosted_mcp",
  "workbuddy_desktop_mcp",
  "kimi_work_browser",
  "kimi_work_hosted_mcp",
  "kimi_work_desktop_mcp",
  "qwen_work_browser",
  "qwen_work_hosted_mcp",
  "qwen_work_desktop_mcp",
  "doubao_browser",
  "doubao_hosted_mcp",
  "doubao_desktop_mcp",
  "grok_browser",
  "grok_hosted_mcp",
  "grok_desktop_mcp",
  "cursor_browser",
  "cursor_hosted_mcp",
  "cursor_desktop_mcp",
  "claude_code_browser",
  "claude_code_hosted_mcp",
  "claude_code_desktop_mcp",
  "hermes_agent_browser",
  "deepseek_harness_browser",
  "hermes_agent_hosted_mcp",
  "deepseek_harness_hosted_mcp",
  "hermes_agent_desktop_mcp",
  "deepseek_harness_desktop_mcp",
  "trae_browser",
  "trae_hosted_mcp",
  "trae_desktop_mcp",
  "claude_ai_browser",
  "claude_ai_hosted_mcp",
  "claude_ai_desktop_mcp",
  "chatgpt_browser",
  "chatgpt_hosted_mcp",
  "chatgpt_desktop_mcp",
  "antigravity_browser",
  "antigravity_hosted_mcp",
  "antigravity_desktop_mcp",
  "manus_browser",
  "manus_hosted_mcp",
  "manus_desktop_mcp",
  "muse_browser",
  "muse_hosted_mcp",
  "muse_desktop_mcp",
  "opencode_browser",
  "opencode_hosted_mcp",
  "opencode_desktop_mcp",
  "qoder_browser",
  "qoder_hosted_mcp",
  "qoder_desktop_mcp",
  "unknown_hosted_mcp",
  "unknown_desktop_mcp"
];
new Set(RUNTIME_CLIENTS);
const RUNTIME_SOURCE_DIMENSIONS = {
  codex_app__plugin_chat: {
    runtimeClient: "codex_chat",
    sourceClient: "codex"
  },
  codex_app__hosted_mcp: {
    runtimeClient: "codex_hosted_mcp",
    sourceClient: "codex"
  },
  codex_app__chatcut_app_mcp: {
    runtimeClient: "codex_desktop_mcp",
    sourceClient: "codex"
  },
  codex_app__in_app_browser: {
    runtimeClient: "codex_browser",
    sourceClient: "codex"
  },
  codex_app__ext_browser: { runtimeClient: "web", sourceClient: "codex" },
  workbuddy__hosted_mcp: {
    runtimeClient: "workbuddy_hosted_mcp",
    sourceClient: "workbuddy"
  },
  workbuddy__chatcut_app_mcp: {
    runtimeClient: "workbuddy_desktop_mcp",
    sourceClient: "workbuddy"
  },
  workbuddy__in_app_browser: {
    runtimeClient: "workbuddy_browser",
    sourceClient: "workbuddy"
  },
  workbuddy__ext_browser: { runtimeClient: "web", sourceClient: "workbuddy" },
  kimi_work__hosted_mcp: {
    runtimeClient: "kimi_work_hosted_mcp",
    sourceClient: "kimi_work"
  },
  kimi_work__chatcut_app_mcp: {
    runtimeClient: "kimi_work_desktop_mcp",
    sourceClient: "kimi_work"
  },
  kimi_work__in_app_browser: {
    runtimeClient: "kimi_work_browser",
    sourceClient: "kimi_work"
  },
  kimi_work__ext_browser: { runtimeClient: "web", sourceClient: "kimi_work" },
  qwen_work__hosted_mcp: {
    runtimeClient: "qwen_work_hosted_mcp",
    sourceClient: "qwen_work"
  },
  qwen_work__chatcut_app_mcp: {
    runtimeClient: "qwen_work_desktop_mcp",
    sourceClient: "qwen_work"
  },
  qwen_work__in_app_browser: {
    runtimeClient: "qwen_work_browser",
    sourceClient: "qwen_work"
  },
  qwen_work__ext_browser: { runtimeClient: "web", sourceClient: "qwen_work" },
  doubao__hosted_mcp: {
    runtimeClient: "doubao_hosted_mcp",
    sourceClient: "doubao"
  },
  doubao__chatcut_app_mcp: {
    runtimeClient: "doubao_desktop_mcp",
    sourceClient: "doubao"
  },
  doubao__in_app_browser: {
    runtimeClient: "doubao_browser",
    sourceClient: "doubao"
  },
  doubao__ext_browser: { runtimeClient: "web", sourceClient: "doubao" },
  grok__hosted_mcp: {
    runtimeClient: "grok_hosted_mcp",
    sourceClient: "grok"
  },
  grok__chatcut_app_mcp: {
    runtimeClient: "grok_desktop_mcp",
    sourceClient: "grok"
  },
  grok__in_app_browser: {
    runtimeClient: "grok_browser",
    sourceClient: "grok"
  },
  grok__ext_browser: { runtimeClient: "web", sourceClient: "grok" },
  cursor__hosted_mcp: {
    runtimeClient: "cursor_hosted_mcp",
    sourceClient: "cursor"
  },
  cursor__chatcut_app_mcp: {
    runtimeClient: "cursor_desktop_mcp",
    sourceClient: "cursor"
  },
  cursor__in_app_browser: {
    runtimeClient: "cursor_browser",
    sourceClient: "cursor"
  },
  cursor__ext_browser: { runtimeClient: "web", sourceClient: "cursor" },
  claude_code__hosted_mcp: {
    runtimeClient: "claude_code_hosted_mcp",
    sourceClient: "claude_code"
  },
  claude_code__chatcut_app_mcp: {
    runtimeClient: "claude_code_desktop_mcp",
    sourceClient: "claude_code"
  },
  claude_code__in_app_browser: {
    runtimeClient: "claude_code_browser",
    sourceClient: "claude_code"
  },
  claude_code__ext_browser: {
    runtimeClient: "web",
    sourceClient: "claude_code"
  },
  hermes_agent__hosted_mcp: {
    runtimeClient: "hermes_agent_hosted_mcp",
    sourceClient: "hermes_agent"
  },
  hermes_agent__chatcut_app_mcp: {
    runtimeClient: "hermes_agent_desktop_mcp",
    sourceClient: "hermes_agent"
  },
  hermes_agent__in_app_browser: {
    runtimeClient: "hermes_agent_browser",
    sourceClient: "hermes_agent"
  },
  hermes_agent__ext_browser: {
    runtimeClient: "web",
    sourceClient: "hermes_agent"
  },
  deepseek_harness__hosted_mcp: {
    runtimeClient: "deepseek_harness_hosted_mcp",
    sourceClient: "deepseek_harness"
  },
  deepseek_harness__chatcut_app_mcp: {
    runtimeClient: "deepseek_harness_desktop_mcp",
    sourceClient: "deepseek_harness"
  },
  deepseek_harness__in_app_browser: {
    runtimeClient: "deepseek_harness_browser",
    sourceClient: "deepseek_harness"
  },
  deepseek_harness__ext_browser: {
    runtimeClient: "web",
    sourceClient: "deepseek_harness"
  },
  trae__hosted_mcp: {
    runtimeClient: "trae_hosted_mcp",
    sourceClient: "trae"
  },
  trae__chatcut_app_mcp: {
    runtimeClient: "trae_desktop_mcp",
    sourceClient: "trae"
  },
  trae__in_app_browser: {
    runtimeClient: "trae_browser",
    sourceClient: "trae"
  },
  trae__ext_browser: { runtimeClient: "web", sourceClient: "trae" },
  chatcut_desktop_app__ext_browser: {
    runtimeClient: "web",
    sourceClient: "desktop"
  },
  chatcut_desktop_app__codex_cli: {
    runtimeClient: "desktop_codex_cli",
    sourceClient: "desktop"
  },
  chatcut_desktop_app__claude_cli: {
    runtimeClient: "desktop_claude_cli",
    sourceClient: "desktop"
  },
  chatcut_desktop_app__dsh_cli: {
    runtimeClient: "desktop_dsh_cli",
    sourceClient: "desktop"
  },
  chatcut_desktop_app__hermes_cli: {
    runtimeClient: "desktop_hermes_cli",
    sourceClient: "desktop"
  },
  chatcut_desktop_app__antigravity_cli: {
    runtimeClient: "desktop_antigravity_cli",
    sourceClient: "desktop"
  },
  chatcut__web_app: { runtimeClient: "web", sourceClient: "web" },
  chatcut__desktop_app: { runtimeClient: "desktop", sourceClient: "desktop" },
  claude_ai__hosted_mcp: {
    runtimeClient: "claude_ai_hosted_mcp",
    sourceClient: "claude_ai"
  },
  claude_ai__chatcut_app_mcp: {
    runtimeClient: "claude_ai_desktop_mcp",
    sourceClient: "claude_ai"
  },
  claude_ai__in_app_browser: {
    runtimeClient: "claude_ai_browser",
    sourceClient: "claude_ai"
  },
  claude_ai__ext_browser: { runtimeClient: "web", sourceClient: "claude_ai" },
  chatgpt__hosted_mcp: {
    runtimeClient: "chatgpt_hosted_mcp",
    sourceClient: "chatgpt"
  },
  chatgpt__chatcut_app_mcp: {
    runtimeClient: "chatgpt_desktop_mcp",
    sourceClient: "chatgpt"
  },
  chatgpt__in_app_browser: {
    runtimeClient: "chatgpt_browser",
    sourceClient: "chatgpt"
  },
  chatgpt__ext_browser: { runtimeClient: "web", sourceClient: "chatgpt" },
  antigravity__hosted_mcp: {
    runtimeClient: "antigravity_hosted_mcp",
    sourceClient: "antigravity"
  },
  antigravity__chatcut_app_mcp: {
    runtimeClient: "antigravity_desktop_mcp",
    sourceClient: "antigravity"
  },
  antigravity__in_app_browser: {
    runtimeClient: "antigravity_browser",
    sourceClient: "antigravity"
  },
  antigravity__ext_browser: {
    runtimeClient: "web",
    sourceClient: "antigravity"
  },
  manus__hosted_mcp: {
    runtimeClient: "manus_hosted_mcp",
    sourceClient: "manus"
  },
  manus__chatcut_app_mcp: {
    runtimeClient: "manus_desktop_mcp",
    sourceClient: "manus"
  },
  manus__in_app_browser: {
    runtimeClient: "manus_browser",
    sourceClient: "manus"
  },
  manus__ext_browser: { runtimeClient: "web", sourceClient: "manus" },
  muse__hosted_mcp: { runtimeClient: "muse_hosted_mcp", sourceClient: "muse" },
  muse__chatcut_app_mcp: {
    runtimeClient: "muse_desktop_mcp",
    sourceClient: "muse"
  },
  muse__in_app_browser: { runtimeClient: "muse_browser", sourceClient: "muse" },
  muse__ext_browser: { runtimeClient: "web", sourceClient: "muse" },
  opencode__hosted_mcp: {
    runtimeClient: "opencode_hosted_mcp",
    sourceClient: "opencode"
  },
  opencode__chatcut_app_mcp: {
    runtimeClient: "opencode_desktop_mcp",
    sourceClient: "opencode"
  },
  opencode__in_app_browser: {
    runtimeClient: "opencode_browser",
    sourceClient: "opencode"
  },
  opencode__ext_browser: { runtimeClient: "web", sourceClient: "opencode" },
  qoder__hosted_mcp: {
    runtimeClient: "qoder_hosted_mcp",
    sourceClient: "qoder"
  },
  qoder__chatcut_app_mcp: {
    runtimeClient: "qoder_desktop_mcp",
    sourceClient: "qoder"
  },
  qoder__in_app_browser: {
    runtimeClient: "qoder_browser",
    sourceClient: "qoder"
  },
  qoder__ext_browser: { runtimeClient: "web", sourceClient: "qoder" },
  unknown__hosted_mcp: {
    runtimeClient: "unknown_hosted_mcp",
    sourceClient: "unknown"
  },
  unknown__chatcut_app_mcp: {
    runtimeClient: "unknown_desktop_mcp",
    sourceClient: "unknown"
  },
  unknown__ext_browser: { runtimeClient: "web", sourceClient: "unknown" }
};
function chatcutRuntimeDimensions(source) {
  return RUNTIME_SOURCE_DIMENSIONS[source];
}
function chatcutRuntimeSourceProperties(source) {
  const { runtimeClient, sourceClient } = chatcutRuntimeDimensions(source);
  return {
    [CHATCUT_RUNTIME_SOURCE_PROPERTY]: source,
    [RUNTIME_CLIENT_PROPERTY]: runtimeClient,
    [SOURCE_CLIENT_PROPERTY]: sourceClient
  };
}
const RUNTIME_SOURCE_SET = new Set(CHATCUT_RUNTIME_SOURCES);
const CALLER_ALIASES = {
  chatcut_desktop: "chatcut_desktop_app",
  chatcut_desktop_app: "chatcut_desktop_app",
  chatcut_desktop_browser: "chatcut_desktop_app",
  desktop: "chatcut_desktop_app",
  desktop_app: "chatcut_desktop_app",
  claude_code: "claude_code",
  claudecode: "claude_code",
  claude: "claude_code",
  hermes: "hermes_agent",
  hermes_agent: "hermes_agent",
  deepseek: "deepseek_harness",
  deepseek_harness: "deepseek_harness",
  dsh: "deepseek_harness",
  kimi_work: "kimi_work",
  qwen: "qwen_work",
  qwen_work: "qwen_work",
  qwenwork: "qwen_work",
  doubao: "doubao",
  grok: "grok",
  grok_bot: "grok",
  cursor: "cursor",
  claude_ai: "claude_ai",
  chatgpt: "chatgpt",
  antigravity: "antigravity",
  manus: "manus",
  muse: "muse",
  opencode: "opencode",
  qoder: "qoder",
  codex: "codex_app",
  codex_app: "codex_app",
  codex_desktop: "codex_app",
  codex_desktop_app: "codex_app",
  openai_codex: "codex_app",
  tare: "trae",
  trae: "trae",
  unknown: "unknown",
  workbuddy: "workbuddy"
};
const MCP_RUNTIME_SOURCES = {
  chatcut_desktop_app: {
    chatcut_app: CHATCUT_DESKTOP_APP_RUNTIME_SOURCE,
    hosted: CHATCUT_DESKTOP_APP_RUNTIME_SOURCE
  },
  claude_code: {
    chatcut_app: "claude_code__chatcut_app_mcp",
    hosted: "claude_code__hosted_mcp"
  },
  codex_app: {
    chatcut_app: "codex_app__chatcut_app_mcp",
    hosted: "codex_app__hosted_mcp"
  },
  hermes_agent: {
    chatcut_app: "hermes_agent__chatcut_app_mcp",
    hosted: "hermes_agent__hosted_mcp"
  },
  deepseek_harness: {
    chatcut_app: "deepseek_harness__chatcut_app_mcp",
    hosted: "deepseek_harness__hosted_mcp"
  },
  trae: {
    chatcut_app: "trae__chatcut_app_mcp",
    hosted: "trae__hosted_mcp"
  },
  unknown: {
    chatcut_app: "unknown__chatcut_app_mcp",
    hosted: "unknown__hosted_mcp"
  },
  workbuddy: {
    chatcut_app: "workbuddy__chatcut_app_mcp",
    hosted: "workbuddy__hosted_mcp"
  },
  kimi_work: {
    chatcut_app: "kimi_work__chatcut_app_mcp",
    hosted: "kimi_work__hosted_mcp"
  },
  qwen_work: {
    chatcut_app: "qwen_work__chatcut_app_mcp",
    hosted: "qwen_work__hosted_mcp"
  },
  doubao: {
    chatcut_app: "doubao__chatcut_app_mcp",
    hosted: "doubao__hosted_mcp"
  },
  grok: {
    chatcut_app: "grok__chatcut_app_mcp",
    hosted: "grok__hosted_mcp"
  },
  cursor: {
    chatcut_app: "cursor__chatcut_app_mcp",
    hosted: "cursor__hosted_mcp"
  },
  claude_ai: {
    chatcut_app: "claude_ai__chatcut_app_mcp",
    hosted: "claude_ai__hosted_mcp"
  },
  chatgpt: {
    chatcut_app: "chatgpt__chatcut_app_mcp",
    hosted: "chatgpt__hosted_mcp"
  },
  antigravity: {
    chatcut_app: "antigravity__chatcut_app_mcp",
    hosted: "antigravity__hosted_mcp"
  },
  manus: { chatcut_app: "manus__chatcut_app_mcp", hosted: "manus__hosted_mcp" },
  muse: { chatcut_app: "muse__chatcut_app_mcp", hosted: "muse__hosted_mcp" },
  opencode: {
    chatcut_app: "opencode__chatcut_app_mcp",
    hosted: "opencode__hosted_mcp"
  },
  qoder: { chatcut_app: "qoder__chatcut_app_mcp", hosted: "qoder__hosted_mcp" }
};
const LEGACY_RUNTIME_SOURCE_ALIASES = {
  tare__chatcut_app_mcp: "trae__chatcut_app_mcp",
  tare__hosted_mcp: "trae__hosted_mcp",
  tare__in_app_browser: "trae__in_app_browser",
  unknown__browser: UNKNOWN_BROWSER_RUNTIME_SOURCE
};
function isChatcutRuntimeSource(value) {
  return typeof value === "string" && RUNTIME_SOURCE_SET.has(value);
}
function normalizeChatcutRuntimeSource(value) {
  if (typeof value !== "string") return null;
  const normalized = normalizeRuntimeSourceValue(value);
  if (isChatcutRuntimeSource(normalized)) return normalized;
  return Object.hasOwn(LEGACY_RUNTIME_SOURCE_ALIASES, normalized) ? LEGACY_RUNTIME_SOURCE_ALIASES[normalized] : null;
}
function normalizeRuntimeSourceCaller(value) {
  return normalizeWithAliases(value, CALLER_ALIASES);
}
function runtimeSourceForMcp(caller, serverKind) {
  return (MCP_RUNTIME_SOURCES[caller ?? "unknown"] ?? MCP_RUNTIME_SOURCES.unknown)[serverKind];
}
function normalizeWithAliases(value, aliases) {
  if (typeof value !== "string") return null;
  const normalized = normalizeToken(value);
  return Object.hasOwn(aliases, normalized) ? aliases[normalized] : null;
}
function normalizeToken(value) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
}
function normalizeRuntimeSourceValue(value) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}
function runtimeSourceCallerFromClientName(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const name = value.trim().toLowerCase();
  for (const [pattern, caller] of MCP_CLIENT_NAME_PATTERNS) {
    if (pattern.test(name)) return caller;
  }
  return null;
}
const MCP_CLIENT_NAME_PATTERNS = [
  [/\bcodex(?:[_-]|\b)/u, "codex_app"],
  [/\bclaude[-_ .]?code\b|\bclaudecode\b/u, "claude_code"],
  [/\bclaude(?:[._-]ai)?\b|\banthropic\b/u, "claude_ai"],
  [/\bchatgpt\b|\bopenai[-_ ]mcp\b/u, "chatgpt"],
  [/\bcursor\b/u, "cursor"],
  [/\bworkbuddy(?:[_-]|\b)/u, "workbuddy"],
  [/\bqwen(?:[-_ ]?work)?\b|千问/u, "qwen_work"],
  [/\bdoubao(?:[_-]|\b)|豆包/u, "doubao"],
  [/\bkimi(?:[-_ ]?work)?\b/u, "kimi_work"],
  [/\bgrok\b/u, "grok"],
  [/\bantigravity\b/u, "antigravity"],
  [/\bmanus\b/u, "manus"],
  [/\bmuse\b/u, "muse"],
  [/\bopencode\b/u, "opencode"],
  [/\bqoder\b/u, "qoder"],
  [/\btrae\b/u, "trae"],
  [/\bhermes(?:[-_ ]agent)?\b/u, "hermes_agent"],
  [/\bdeepseek[-_ ]harness\b|^dsh$/u, "deepseek_harness"]
];
const SIGNUP_LOCALE_PARAM = "chatcutSignupLocale";
function normalizeUrlWithTrailingSlash(rawUrl) {
  return rawUrl.endsWith("/") ? rawUrl : `${rawUrl}/`;
}
function inferFrontendUrl(rawBackendUrl) {
  const fallback = "https://app.chatcut.dev";
  try {
    const url = new URL(rawBackendUrl);
    if (url.hostname === "chatcut") {
      url.hostname = "127.0.0.1";
      url.port = "5173";
      return url.origin;
    }
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
      url.port = "5173";
      return url.origin;
    }
    if (url.hostname.startsWith("api.")) {
      url.hostname = `app.${url.hostname.slice("api.".length)}`;
      url.port = "";
      return url.origin;
    }
  } catch {
    return fallback;
  }
  return fallback;
}
function desktopAuthUrl(frontendUrl, options = {}) {
  const url = new URL(
    options.locale === "es" || options.locale === "ja" || options.locale === "zh-hant" || options.locale === "zh" ? `/${options.locale}/desktop-auth` : "/desktop-auth",
    normalizeUrlWithTrailingSlash(frontendUrl)
  );
  url.searchParams.set(CHATCUT_LAUNCH_CLIENT_PARAM, "chatcut_desktop_app");
  url.searchParams.set(CHATCUT_LAUNCH_SURFACE_PARAM, "ext_browser");
  if (options.protocolScheme) {
    url.searchParams.set("desktopScheme", options.protocolScheme);
  }
  if (options.locale) {
    url.searchParams.set(SIGNUP_LOCALE_PARAM, options.locale);
  }
  if (options.origin === "agent") {
    url.searchParams.set("origin", "agent");
    if (options.mcpClient && RUNTIME_SOURCE_CALLERS.includes(options.mcpClient)) {
      url.searchParams.set("mcpClient", options.mcpClient);
    }
  }
  if (options.flow) {
    url.searchParams.set("flow", options.flow);
  }
  return url.href;
}
const KNOWN_PROFILES = {
  beta: {
    appName: "ChatCut Beta",
    backendUrl: "https://api.chatcut.dev/",
    frontendUrl: "https://app.chatcut.dev",
    id: "beta",
    protocolScheme: "chatcut-beta"
  },
  local: {
    appName: "ChatCut Dev",
    backendUrl: "http://localhost:3000/",
    frontendUrl: "http://localhost:5173",
    id: "local",
    protocolScheme: "chatcut-dev"
  },
  production: {
    appName: "ChatCut",
    backendUrl: "https://api.chatcut.io/",
    frontendUrl: "https://app.chatcut.io",
    id: "production",
    protocolScheme: "chatcut"
  }
};
const BAKED_PROFILE = {
  localTestName: "",
  backendUrl: "https://api.chatcut.io/",
  frontendUrl: "https://app.chatcut.io/",
  id: "production",
  releaseUrl: "https://api.chatcut.io/desktop/update/auto/"
};
function resolveDesktopRuntimeProfile(options = {}) {
  const env = options.env ?? process.env;
  const allowEnvironmentOverrides = options.allowEnvironmentOverrides ?? defaultAllowEnvironmentOverrides(env);
  if (allowEnvironmentOverrides) {
    const envProfileId = normalizeProfileId(
      firstNonEmpty(
        env["CHATCUT_DESKTOP_PROFILE"],
        env["VITE_CHATCUT_DESKTOP_PROFILE"]
      )
    );
    const envBackendUrl = firstNonEmpty(
      env["CHATCUT_BACKEND_URL"],
      env["VITE_BACKEND_URL"]
    );
    if (envBackendUrl) {
      return normalizeProfile({
        appName: firstNonEmpty(env["CHATCUT_DESKTOP_APP_NAME"]) ?? appNameForProfileId(
          envProfileId ?? inferProfileIdFromBackendUrl(envBackendUrl)
        ),
        backendUrl: envBackendUrl,
        frontendUrl: firstNonEmpty(
          env["CHATCUT_FRONTEND_URL"],
          env["VITE_FRONTEND_URL"]
        ) ?? inferFrontendUrl(envBackendUrl),
        id: envProfileId ?? inferProfileIdFromBackendUrl(envBackendUrl),
        protocolScheme: firstNonEmpty(env["CHATCUT_DESKTOP_PROTOCOL_SCHEME"]) ?? protocolSchemeForProfileId(
          envProfileId ?? inferProfileIdFromBackendUrl(envBackendUrl)
        ),
        releaseUrl: firstNonEmpty(env["CHATCUT_DESKTOP_RELEASE_URL"]),
        source: "environment"
      });
    }
    if (envProfileId && envProfileId !== "custom") {
      const releaseUrl = firstNonEmpty(env["CHATCUT_DESKTOP_RELEASE_URL"]);
      return profileFromDefinition(
        KNOWN_PROFILES[envProfileId],
        "environment",
        {
          releaseUrl
        }
      );
    }
  }
  const bakedProfileId = normalizeProfileId(BAKED_PROFILE.id);
  if (trimToUndefined(BAKED_PROFILE.backendUrl)) {
    const backendUrl = BAKED_PROFILE.backendUrl;
    const bakedDefinition = bakedProfileId && bakedProfileId !== "custom" ? KNOWN_PROFILES[bakedProfileId] : void 0;
    return normalizeProfile({
      appName: (bakedProfileId === "local" ? trimToUndefined(BAKED_PROFILE.localTestName) : void 0) ?? bakedDefinition?.appName ?? appNameForProfileId(
        bakedProfileId ?? inferProfileIdFromBackendUrl(backendUrl)
      ),
      backendUrl,
      frontendUrl: trimToUndefined(BAKED_PROFILE.frontendUrl) ?? inferFrontendUrl(backendUrl),
      id: bakedProfileId ?? inferProfileIdFromBackendUrl(backendUrl),
      protocolScheme: bakedDefinition?.protocolScheme ?? protocolSchemeForProfileId(
        bakedProfileId ?? inferProfileIdFromBackendUrl(backendUrl)
      ),
      releaseUrl: trimToUndefined(BAKED_PROFILE.releaseUrl),
      source: "build"
    });
  }
  if (bakedProfileId && bakedProfileId !== "custom") {
    const releaseUrl = trimToUndefined(BAKED_PROFILE.releaseUrl);
    return profileFromDefinition(
      {
        ...KNOWN_PROFILES[bakedProfileId],
        ...bakedProfileId === "local" && trimToUndefined(BAKED_PROFILE.localTestName) ? { appName: BAKED_PROFILE.localTestName } : {}
      },
      "build",
      {
        releaseUrl
      }
    );
  }
  return profileFromDefinition(KNOWN_PROFILES.production, "default");
}
function profileFromDefinition(profile, source, overrides = {}) {
  return normalizeProfile({
    ...profile,
    ...overrides,
    source
  });
}
function normalizeProfile(input) {
  const backendUrl = normalizeUrlWithTrailingSlash(input.backendUrl);
  return {
    appName: input.appName,
    backendOrigin: originOf(backendUrl),
    backendUrl,
    frontendUrl: normalizeOrigin(input.frontendUrl),
    id: input.id,
    protocolScheme: input.protocolScheme,
    ...input.releaseUrl ? { releaseUrl: normalizeUrlWithTrailingSlash(input.releaseUrl) } : {},
    source: input.source
  };
}
function defaultAllowEnvironmentOverrides(env) {
  return env["CHATCUT_DESKTOP_ALLOW_RUNTIME_OVERRIDES"] === "1" || typeof env["ELECTRON_RENDERER_URL"] === "string";
}
function normalizeProfileId(value) {
  const normalized = trimToUndefined(value)?.toLowerCase();
  if (normalized === "beta" || normalized === "custom" || normalized === "local" || normalized === "production") {
    return normalized;
  }
  return void 0;
}
function inferProfileIdFromBackendUrl(rawUrl) {
  try {
    const { hostname } = new URL(rawUrl);
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "chatcut") {
      return "local";
    }
    if (hostname.endsWith(".chatcut.dev")) return "beta";
    if (hostname.endsWith(".chatcut.io")) return "production";
  } catch {
    return "custom";
  }
  return "custom";
}
function appNameForProfileId(id) {
  if (id === "custom") return "ChatCut Dev";
  return KNOWN_PROFILES[id].appName;
}
function protocolSchemeForProfileId(id) {
  if (id === "custom") return "chatcut-dev";
  return KNOWN_PROFILES[id].protocolScheme;
}
function firstNonEmpty(...values) {
  for (const value of values) {
    const trimmed = trimToUndefined(value);
    if (trimmed) return trimmed;
  }
  return void 0;
}
function trimToUndefined(value) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : void 0;
}
function normalizeOrigin(rawUrl) {
  return rawUrl.replace(/\/+$/, "");
}
function originOf(rawUrl) {
  try {
    return new URL(rawUrl).origin;
  } catch {
    return normalizeOrigin(rawUrl);
  }
}
const runtimeProfile = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  resolveDesktopRuntimeProfile
}, Symbol.toStringTag, { value: "Module" }));
const MAX_LOG_BYTES = 5 * 1024 * 1024;
const MAX_QUEUED_WRITES = 500;
const MAX_FIELDS = 64;
const MAX_FIELD_STRING_LENGTH = 2048;
const MAX_STRING_ARRAY_LENGTH = 32;
const ROTATION_CHECK_INTERVAL = 200;
const ACP_EVIDENCE_EVENTS = /* @__PURE__ */ new Set([
  "desktop.agent.authentication",
  "desktop.agent.startup",
  "desktop.agent.runtime_failed",
  "desktop.agent.process_exited",
  "desktop.agent.session_resume_failed",
  "desktop.agent.prompt_silent",
  "desktop.codex.skill_scan_failed",
  "desktop.codex.skill_scan_fallback",
  "desktop.codex.skill_path_probe",
  "desktop.skills.sync_failed",
  "desktop.agent.terminal_delivery",
  "desktop.agent.tool_execution",
  "desktop.agent.tool_late_reply",
  "desktop.codex.process_output",
  "desktop.agent.file_write_failed",
  "desktop.agent.file_write_probe"
]);
const ACP_EVIDENCE_STRINGS = [
  "aclSddl",
  "stderr",
  "stderrTail",
  "path",
  "skillRoot",
  "probePath",
  "errorPath",
  "resolvedPath",
  "linkTarget"
];
function createTelemetryFileSink(logPath) {
  let queue = mkdir(path__default.dirname(logPath), {
    recursive: true
  }).then(
    () => void 0,
    () => void 0
  );
  let queuedWrites = 0;
  let writesSinceRotationCheck = 0;
  const rotateIfNeeded = async () => {
    writesSinceRotationCheck = 0;
    const size = await stat(logPath).then(
      (value) => value.size,
      () => 0
    );
    if (size < MAX_LOG_BYTES) return;
    await rename(logPath, `${logPath}.1`).catch(() => void 0);
  };
  return {
    write(entry) {
      if (queuedWrites >= MAX_QUEUED_WRITES) return;
      queuedWrites++;
      queue = queue.then(async () => {
        try {
          if (writesSinceRotationCheck++ % ROTATION_CHECK_INTERVAL === 0) {
            await rotateIfNeeded();
          }
          await appendFile(
            logPath,
            `${JSON.stringify({ ...entry, time: (/* @__PURE__ */ new Date()).toISOString() })}
`
          );
        } catch {
        } finally {
          queuedWrites--;
        }
      });
    }
  };
}
function sanitizeFields(fields) {
  const sanitized = {};
  for (const [key, value] of Object.entries(fields).slice(0, MAX_FIELDS)) {
    if (!/^[a-z0-9_.-]{1,100}$/i.test(key)) continue;
    const sanitizedValue = ["error", "cause"].includes(key) && value !== null && typeof value === "object" ? extractErrorDetails(value) : ["error", "errorMessage", "errorCode", "errorSource"].includes(key) && typeof value === "string" ? value : sanitizeFieldValue(value);
    if (sanitizedValue !== void 0) sanitized[key] = sanitizedValue;
  }
  return sanitized;
}
function sanitizeTelemetryFields(eventName, fields) {
  const sanitized = sanitizeFields(fields);
  if (eventName === "desktop.project_backup_source_failed") {
    const files = fields["largestFiles"];
    if (Array.isArray(files) && files.length <= 10 && files.every(
      (file) => file !== null && typeof file === "object" && typeof file.path === "string" && Number.isSafeInteger(file.sizeBytes) && file.sizeBytes >= 0
    ))
      sanitized["largestFiles"] = files.map((file) => ({
        path: scrubSecrets(file.path),
        sizeBytes: file.sizeBytes
      }));
  }
  if (eventName === "desktop.code_validation") {
    for (const key of ["fixes", "originalErrors", "effectiveErrors"]) {
      const value = fields[key];
      if (Array.isArray(value) && value.every((entry) => typeof entry === "string"))
        sanitized[key] = value.map(scrubSecrets);
    }
    const baselineError = fields["baselineError"];
    if (baselineError !== null && typeof baselineError === "object")
      sanitized["baselineError"] = extractErrorDetails(baselineError);
  }
  if (eventName === "desktop.flux.warning" || eventName === "desktop.flux.error") {
    const message = fields["message"];
    if (typeof message === "string")
      sanitized["message"] = scrubSecrets(message);
  }
  if (eventName === "desktop.updater_mcp_shutdown_started" || eventName === "desktop.updater_mcp_shutdown_finished") {
    for (const key of [
      "registeredProcessIds",
      "observedProcessIds",
      "pendingProcessIds"
    ]) {
      const value = fields[key];
      if (Array.isArray(value) && value.every(
        (processId) => Number.isSafeInteger(processId) && processId > 0
      )) {
        sanitized[key] = value.slice(0, MAX_STRING_ARRAY_LENGTH).map(String);
      }
    }
  }
  if (eventName === "desktop.native_runtime_host_lost") {
    const stderrTail = fields["stderrTail"];
    if (typeof stderrTail === "string")
      sanitized["stderrTail"] = scrubSecrets(stderrTail);
  }
  if (eventName === "desktop.project_package.failed") {
    const sourcePath = fields["sourcePath"];
    if (typeof sourcePath === "string")
      sanitized["sourcePath"] = scrubSecrets(sourcePath);
  }
  if (!ACP_EVIDENCE_EVENTS.has(eventName)) return sanitized;
  for (const key of ACP_EVIDENCE_STRINGS) {
    const value = fields[key];
    if (typeof value === "string") {
      sanitized[key] = key === "stderr" || key === "stderrTail" ? scrubSecrets(value) : value;
    }
  }
  if (eventName === "desktop.agent.authentication") {
    for (const key of ["stdout", "stdoutTail"]) {
      const value = fields[key];
      if (typeof value === "string") sanitized[key] = scrubSecrets(value);
    }
  }
  if (eventName === "desktop.codex.process_output") {
    for (const key of ["pendingRequests", "pendingItems", "recentMessages"]) {
      const value = fields[key];
      if (Array.isArray(value) && value.every((item) => typeof item === "string"))
        sanitized[key] = value;
    }
    if (typeof fields["protocolError"] === "string")
      sanitized["protocolError"] = scrubSecrets(fields["protocolError"]);
  }
  if (eventName === "desktop.agent.file_write_failed" || eventName === "desktop.agent.file_write_probe") {
    for (const key of ["pathsAtFailure", "pathProbes", "lockingProcesses"]) {
      const value = fields[key];
      if (Array.isArray(value) && value.every((item) => typeof item === "string"))
        sanitized[key] = value;
    }
  }
  const loadErrors = fields["inventoryLoadErrors"];
  if (Array.isArray(loadErrors) && loadErrors.every((value) => typeof value === "string")) {
    sanitized["inventoryLoadErrors"] = loadErrors;
  }
  return sanitized;
}
function sanitizeFieldValue(value) {
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : void 0;
  }
  if (typeof value === "string") {
    return scrubSecrets(value).slice(0, MAX_FIELD_STRING_LENGTH);
  }
  if (Array.isArray(value)) {
    if (!value.every((entry) => typeof entry === "string")) return void 0;
    return value.slice(0, MAX_STRING_ARRAY_LENGTH).map((entry) => scrubSecrets(entry).slice(0, MAX_FIELD_STRING_LENGTH));
  }
  return void 0;
}
export {
  CHATCUT_DESKTOP_APP_RUNTIME_SOURCE as C,
  RUNTIME_CLIENT_PROPERTY as R,
  SOURCE_CLIENT_PROPERTY as S,
  runtimeSourceCallerFromClientName as a,
  runtimeSourceForMcp as b,
  createTokenStore as c,
  chatcutRuntimeSourceProperties as d,
  extractErrorDetails as e,
  CHATCUT_RUNTIME_SOURCE_PROPERTY as f,
  runtimeSourceForDesktopAgent as g,
  scrubSecrets as h,
  humanizeError as i,
  desktopAuthUrl as j,
  createTelemetryFileSink as k,
  CHATCUT_DESKTOP_CODEX_CLI_RUNTIME_SOURCE as l,
  CHATCUT_DESKTOP_CLAUDE_CLI_RUNTIME_SOURCE as m,
  normalizeRuntimeSourceCaller as n,
  CHATCUT_DESKTOP_DSH_CLI_RUNTIME_SOURCE as o,
  CHATCUT_DESKTOP_HERMES_CLI_RUNTIME_SOURCE as p,
  CHATCUT_DESKTOP_ANTIGRAVITY_CLI_RUNTIME_SOURCE as q,
  resolveDesktopRuntimeProfile as r,
  sanitizeTelemetryFields as s,
  parseAuthUser as t,
  isChatcutRuntimeSource as u,
  normalizeChatcutRuntimeSource as v,
  CHATCUT_RUNTIME_SOURCES as w,
  runtimeProfile as x
};
