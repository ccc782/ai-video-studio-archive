import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  link,
  lstat,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual, promisify } from "node:util";

import { DiagnosticError } from "./rpc.mjs";

const CLIENT_NAMES = {
  "kimi-code": "Kimi Code",
  "minimax-code": "MiniMax Code",
  zcode: "ZCode",
};
const SERVER = "chatcut_desktop";
const execute = promisify(execFile);
const EXECUTABLES = {
  "kimi-code": "kimi",
  "minimax-code": "mcode",
  zcode: "zcode",
};
export const TERMINAL_CLIENTS = Object.keys(CLIENT_NAMES);

export async function configureTerminalAgent(
  client,
  descriptor,
  {
    env = process.env,
    homeDir = homedir(),
    probe = probeTerminalAgent,
    repair = true,
  } = {},
) {
  const name = CLIENT_NAMES[client];
  if (!name)
    throw setupError(
      "agent_client_invalid",
      `Unsupported terminal agent: ${client}.`,
    );
  const installed = await probe(client, { env });
  const zcode = client === "zcode";
  const root = path.resolve(
    client === "kimi-code"
      ? env.KIMI_CODE_HOME?.trim() || path.join(homeDir, ".kimi-code")
      : client === "minimax-code"
        ? env.MINIMAX_DATA_DIR?.trim() ||
          env.MAVIS_DATA_DIR?.trim() ||
          path.join(homeDir, ".minimax")
        : path.join(homeDir, ".zcode"),
  );
  const profile = await stat(root).catch(missing);
  if (!profile?.isDirectory())
    throw setupError(
      "agent_profile_missing",
      `Open ${name} once to create its profile at ${root}.`,
    );

  const configPath = zcode
    ? path.join(root, "cli", "config.json")
    : path.join(root, "mcp.json");
  const original = await readConfig(configPath);
  let document;
  try {
    document = record(original ? JSON.parse(original.text) : {});
  } catch {
    throw setupError(
      "agent_config_invalid",
      `Expected a JSON object in ${configPath}.`,
    );
  }
  if (zcode && document.features?.mcp === false)
    throw setupError(
      "agent_mcp_disabled",
      `MCP is disabled in ${configPath}. Enable it in ZCode to connect ChatCut.`,
    );

  const key = zcode ? "servers" : "mcpServers";
  let scope;
  let servers;
  try {
    scope = zcode
      ? record(document.mcp === undefined ? {} : document.mcp)
      : document;
    servers = record(scope[key] === undefined ? {} : scope[key]);
  } catch {
    throw setupError(
      "agent_config_invalid",
      `Expected an MCP server object in ${configPath}.`,
    );
  }
  const matchingNames = Object.keys(servers).filter(
    (entry) => entry.trim().toLowerCase() === SERVER,
  );
  const connection = { client, configPath, installed, name };
  let entry = {
    ...descriptor,
    ...(client === "kimi-code" ? {} : { type: "stdio" }),
  };
  if (matchingNames.length) {
    const existing = servers[SERVER];
    if (existing?.enabled === false || existing?.disabled === true)
      throw setupError(
        "agent_mcp_disabled",
        `ChatCut MCP is disabled in ${configPath}. Enable it in ${name} before reconnecting.`,
      );
    const launcher = descriptor.env?.CHATCUT_CLI_MCP_LAUNCHER;
    const owned = launcher
      ? (typeof existing?.command === "string" &&
          path.win32.basename(existing.command).toLowerCase() === "cmd.exe" &&
          existing?.env?.CHATCUT_CLI_MCP_LAUNCHER === launcher) ||
        existing?.command === launcher.slice(1, -1)
      : existing?.command === descriptor.command;
    if (
      matchingNames.length !== 1 ||
      matchingNames[0] !== SERVER ||
      !owned ||
      (existing.type !== undefined && existing.type !== "stdio") ||
      (existing.env !== undefined &&
        (existing.env === null ||
          typeof existing.env !== "object" ||
          Array.isArray(existing.env) ||
          Object.values(existing.env).some(
            (value) => typeof value !== "string",
          ))) ||
      existing.environment_id !== undefined ||
      existing.enabledTools !== undefined ||
      (existing.disabledTools !== undefined &&
        (!Array.isArray(existing.disabledTools) ||
          existing.disabledTools.length > 0))
    )
      throw setupError(
        "agent_mcp_conflict",
        `Verify the existing ChatCut MCP entry in ${name}; its foreign or restricted settings were preserved at ${configPath}.`,
      );
    entry = {
      ...existing,
      ...entry,
      ...(existing.env || descriptor.env
        ? { env: { ...existing.env, ...descriptor.env } }
        : {}),
    };
    if (isDeepStrictEqual(existing, entry))
      return { ...connection, status: "already-configured" };
  }
  if (!repair)
    return {
      ...connection,
      status: matchingNames.length ? "repair-required" : "not-connected",
    };

  scope[key] = { ...servers, [SERVER]: entry };
  if (zcode) document.mcp = scope;
  await mkdir(path.dirname(configPath), { mode: 0o700, recursive: true });
  const temporary = `${configPath}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(document, null, 2)}\n`, {
      flag: "wx",
      mode: original?.mode ?? 0o600,
    });
    if (!original) {
      // Publish a complete new file without overwriting a concurrently created config.
      await link(temporary, configPath);
    } else {
      if ((await readConfig(configPath))?.text !== original.text)
        throw setupError(
          "agent_config_changed",
          `${configPath} changed during setup. Run connect again.`,
        );
      await rename(temporary, configPath);
    }
  } catch (error) {
    if (error.code === "EEXIST")
      throw setupError(
        "agent_config_changed",
        `${configPath} changed during setup. Run connect again.`,
      );
    throw error;
  } finally {
    await rm(temporary, { force: true });
  }
  return { ...connection, status: "configured" };
}

/** Probe the CLI from this terminal's PATH, without installing or starting a model. */
export async function probeTerminalAgent(
  client,
  { env = process.env, platform = process.platform } = {},
) {
  const binary = EXECUTABLES[client];
  if (!binary)
    throw setupError(
      "agent_client_invalid",
      `Unsupported terminal agent: ${client}.`,
    );
  const extensions = platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  let executable;
  for (const directory of (env.PATH ?? env.Path ?? "")
    .split(path.delimiter)
    .filter(Boolean)) {
    for (const suffix of extensions) {
      const candidate = path.resolve(directory, binary + suffix);
      if ((await stat(candidate).catch(missing))?.isFile()) {
        executable = candidate;
        break;
      }
    }
    if (executable) break;
  }
  if (!executable)
    throw setupError(
      "agent_cli_missing",
      `${CLIENT_NAMES[client]} CLI was not found on PATH. Open a terminal where ${binary} is installed and retry.`,
    );
  let stdout;
  try {
    const script = platform === "win32" && /\.(cmd|bat)$/i.test(executable);
    if (script && /[\r\n\0"]/u.test(executable))
      throw new Error("Invalid terminal CLI path.");
    ({ stdout } = await execute(
      script ? env.ComSpec || env.COMSPEC || "cmd.exe" : executable,
      script
        ? ["/d", "/v:off", "/s", "/c", '""%CHATCUT_TERMINAL_CLI%" --version"']
        : ["--version"],
      {
        encoding: "utf8",
        env: script ? { ...env, CHATCUT_TERMINAL_CLI: executable } : env,
        maxBuffer: 64 * 1024,
        timeout: 3_000,
        windowsHide: true,
        ...(script ? { windowsVerbatimArguments: true } : {}),
      },
    ));
  } catch (cause) {
    throw new DiagnosticError(
      "agent_cli_probe_failed",
      "terminal-setup",
      `Could not verify ${CLIENT_NAMES[client]} CLI.`,
      { cause },
    );
  }
  // Match the current vendor protocol lines, as Desktop ACP discovery does.
  const match = stdout.trim().match(/^(\d+)\.(\d+)\.(\d+)$/);
  const [, major, minor, patch] = match?.map(Number) ?? [];
  const supported =
    client === "kimi-code"
      ? major === 2 && (minor > 5 || (minor === 5 && patch >= 2))
      : client === "minimax-code"
        ? major === 0 && minor === 7 && patch >= 6
        : major === 0 && minor === 17 && patch >= 1;
  if (!supported)
    throw setupError(
      "agent_cli_unsupported",
      `Unsupported ${CLIENT_NAMES[client]} CLI version ${JSON.stringify(stdout.trim())}. Supported: Kimi Code 2.5.2+ (2.x), MiniMax Code 0.7.6+ (0.7.x), ZCode 0.17.1+ (0.17.x).`,
    );
  return { executable, version: stdout.trim() };
}

function missing(error) {
  if (error.code !== "ENOENT") throw error;
}

async function readConfig(file) {
  const metadata = await lstat(file).catch(missing);
  if (!metadata) return undefined;
  if (!metadata.isFile())
    throw setupError(
      "agent_config_unsafe",
      `Expected a regular file at ${file}.`,
    );
  return { mode: metadata.mode & 0o777, text: await readFile(file, "utf8") };
}

function record(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected a JSON object.");
  return value;
}

function setupError(code, message) {
  return new DiagnosticError(code, "terminal-setup", message);
}
