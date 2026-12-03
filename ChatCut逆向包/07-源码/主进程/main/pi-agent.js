import { RequestError, agent, methods, PROTOCOL_VERSION, ndJsonStream } from "@agentclientprotocol/sdk";
import { i as isRecord, w as writeAtomicFile } from "./chunks/is-record-De4unD35.js";
import { randomUUID } from "node:crypto";
import { mkdir, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { Writable, Readable } from "node:stream";
import { A as ACP_MODEL_IMAGE_INPUT } from "./chunks/acp-agent-ClvGTpNx.js";
import { r as resolveCliProcessInvocation, D as DESKTOP_MCP_SERVER_NAME } from "./chunks/mcp-policy-BplqF5iP.js";
import { spawn } from "node:child_process";
import { StringDecoder } from "node:string_decoder";
import "node:fs";
import "node:os";
import "smol-toml";
const extension = 'import { createMcpExtension } from "@earendil-works/pi-coding-agent";\nimport { realpathSync } from "node:fs";\nimport { relative } from "node:path";\nimport { performance } from "node:perf_hooks";\nimport { setTimeout as delay } from "node:timers/promises";\n\n// Desktop 允许工具清单请求耗时 15 秒；另留 5 秒给 MCP 握手和工具注册。\n// 总等待仍低于 Pi get_commands 的 30 秒 RPC 超时。\nconst PROJECT_TOOLS_READY_TIMEOUT_MS = 20_000;\n\nexport default function (pi) {\n  const { config, logPath, name, workspace } = JSON.parse(\n    process.env.CHATCUT_PI_PROJECT_MCP,\n  );\n  delete process.env.CHATCUT_PI_PROJECT_MCP;\n\n  // The installed Pi owns MCP transport and tools. Supply the single server\n  // for this run so its terminal and project MCP files are never loaded.\n  const projectWorkspace = realpathSync(workspace);\n  const ownsWorkspace = (cwd) =>\n    relative(projectWorkspace, realpathSync(cwd)) === "";\n  createMcpExtension({\n    loadConfig: ({ cwd }) =>\n      ownsWorkspace(cwd)\n        ? {\n            autoEnableCodemode: false,\n            errors: [],\n            servers: [\n              { config, name, scope: "extension", source: "ChatCut Desktop" },\n            ],\n          }\n        : {\n            errors: [\n              "The saved Pi session belongs to a different ChatCut workspace.",\n            ],\n            servers: [],\n          },\n    logPath,\n  })(pi);\n\n  // Register a capability only after Pi has completed MCP tools/list. A\n  // session without the project tools must not accept an editing prompt.\n  pi.on("session_start", async (_event, { cwd }) => {\n    if (!ownsWorkspace(cwd)) return;\n    const prefix = `mcp__${name.replaceAll("-", "_")}__`;\n    const deadline = performance.now() + PROJECT_TOOLS_READY_TIMEOUT_MS;\n    while (performance.now() < deadline) {\n      if (pi.getAllTools().some((tool) => tool.name.startsWith(prefix))) {\n        pi.registerCommand("chatcut-project-tools-ready", {\n          description: "ChatCut project tools connected",\n          handler: async () => {},\n        });\n        return;\n      }\n      await delay(100);\n    }\n  });\n}\n';
const RESPONSE_TIMEOUT_MS = 3e4;
const MAX_FRAME_CHARS = 32 * 1024 * 1024;
const MAX_STDERR_BYTES = 64 * 1024;
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, reject, resolve };
}
function startPiRpc({
  args,
  cwd,
  env,
  executable,
  onEvent,
  stderr: stderrSink
}) {
  const invocation = resolveCliProcessInvocation(executable, args, { env });
  const child = spawn(invocation.executable, invocation.args, {
    cwd,
    env,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
    windowsVerbatimArguments: invocation.options.windowsVerbatimArguments
  });
  if (stderrSink) child.stderr.pipe(stderrSink, { end: false });
  const pending = /* @__PURE__ */ new Map();
  const exited = deferred();
  const decoder = new StringDecoder("utf8");
  let buffer = "";
  let sequence = 0;
  let failure;
  let closing = false;
  const stderr = Buffer.alloc(MAX_STDERR_BYTES);
  let stderrBytes = 0;
  function diagnosticError(message, evidence) {
    const stderrTruncated = stderrBytes > MAX_STDERR_BYTES;
    const captured = stderr.subarray(
      0,
      Math.min(stderrBytes, MAX_STDERR_BYTES)
    );
    const text = new StringDecoder("utf8");
    return RequestError.internalError(
      {
        ...evidence,
        stderr: text.write(captured) + (stderrTruncated ? "" : text.end()),
        stderrBytes,
        stderrTruncated
      },
      message
    );
  }
  const fail = (error) => {
    if (failure) return;
    failure = error;
    exited.resolve(error);
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  };
  child.stderr.on("data", (chunk) => {
    if (stderrBytes < MAX_STDERR_BYTES) chunk.copy(stderr, stderrBytes);
    stderrBytes += chunk.length;
  });
  child.on("error", fail);
  child.on("close", (exitCode, signal) => {
    fail(
      diagnosticError(`Pi exited (${signal ?? exitCode}).`, {
        exitCode,
        signal
      })
    );
  });
  child.stdin.on("error", fail);
  child.stdout.on("data", (chunk) => {
    buffer += decoder.write(chunk);
    let lf;
    try {
      while ((lf = buffer.indexOf("\n")) !== -1) {
        if (lf > MAX_FRAME_CHARS)
          throw new Error("Pi RPC frame exceeds the limit.");
        const line = buffer.slice(0, lf).trim();
        buffer = buffer.slice(lf + 1);
        if (!line) continue;
        const frame = JSON.parse(line);
        if (!isRecord(frame)) continue;
        if (frame.type === "response" && typeof frame.id === "string") {
          pending.get(frame.id)?.resolve(frame);
        } else {
          onEvent(frame);
        }
      }
      if (buffer.length > MAX_FRAME_CHARS)
        throw new Error("Pi RPC frame exceeds the limit.");
    } catch (error) {
      fail(new Error("Pi sent an invalid RPC frame.", { cause: error }));
      child.kill();
    }
  });
  return {
    diagnosticError,
    exited: exited.promise,
    async call(type, fields = {}) {
      if (failure) throw failure;
      const id = String(++sequence);
      const reply = deferred();
      pending.set(id, reply);
      const timer = type === "prompt" || type === "abort" ? void 0 : setTimeout(() => {
        reply.reject(diagnosticError(`Pi did not respond to ${type}.`));
      }, RESPONSE_TIMEOUT_MS);
      try {
        child.stdin.write(JSON.stringify({ ...fields, id, type }) + "\n");
        const frame = await reply.promise;
        if (frame.success !== true)
          throw new Error(
            typeof frame.error === "string" ? frame.error : `Pi rejected ${type}.`
          );
        return isRecord(frame.data) ? frame.data : {};
      } finally {
        clearTimeout(timer);
        pending.delete(id);
      }
    },
    close() {
      if (closing) return;
      closing = true;
      child.stdin.end();
      const forceClose = setTimeout(() => child.kill(), 1e3);
      forceClose.unref();
      child.once("close", () => clearTimeout(forceClose));
    }
  };
}
const MODEL_OPTION = "model";
const READY_COMMAND = "chatcut-project-tools-ready";
const pi = process.env.CHATCUT_PI_EXECUTABLE;
const cache = process.env.CHATCUT_PI_CACHE;
if (!pi || !cache)
  throw new Error("ChatCut did not provide an installed Pi launcher.");
let session;
let turn;
let starting = false;
const connection = agent({ name: "ChatCut Pi" }).onRequest(methods.agent.initialize, () => ({
  agentCapabilities: {
    promptCapabilities: { image: true },
    sessionCapabilities: { resume: {} }
  },
  agentInfo: { name: "chatcut-pi", title: "Pi", version: "1" },
  authMethods: [],
  protocolVersion: PROTOCOL_VERSION
})).onRequest(methods.agent.session.new, async ({ params, signal }) => {
  const id = randomUUID();
  return {
    sessionId: id,
    configOptions: await open(params, id, false, signal)
  };
}).onRequest(methods.agent.session.resume, async ({ params, signal }) => ({
  configOptions: await open(params, params.sessionId, true, signal)
})).onRequest(methods.agent.session.setConfigOption, async ({ params }) => {
  const { rpc } = currentSession(params.sessionId);
  if (params.configId !== MODEL_OPTION || typeof params.value !== "string")
    throw RequestError.invalidParams();
  if (turn) throw RequestError.invalidRequest(void 0, "Pi is running.");
  const model = (await models(rpc)).find(
    (item) => modelKey(item) === params.value
  );
  if (!model)
    throw RequestError.invalidParams(
      void 0,
      "Pi no longer offers this model."
    );
  await rpc.call("set_model", {
    provider: model.provider,
    modelId: model.id
  });
  return { configOptions: await modelConfig(rpc) };
}).onRequest(
  methods.agent.session.prompt,
  async ({ client, params, signal }) => {
    const { rpc } = currentSession(params.sessionId);
    if (turn) throw RequestError.invalidRequest(void 0, "Pi is running.");
    const prompt = piPrompt(params.prompt);
    const done = deferred();
    let cancelled = false;
    const abortPi = () => {
      void rpc.call("abort").catch(() => void 0);
    };
    const accepted = rpc.call("prompt", prompt);
    const active = {
      cancel() {
        if (cancelled) return;
        cancelled = true;
        abortPi();
      },
      client,
      done,
      updates: Promise.resolve()
    };
    turn = active;
    signal.addEventListener("abort", active.cancel, { once: true });
    if (signal.aborted) active.cancel();
    try {
      const completion = accepted.then((result) => {
        if (result.disposition !== "started") {
          if (cancelled) return "cancelled";
          throw new Error("Pi did not start the chat turn.");
        }
        if (cancelled && turn === active) abortPi();
        return done.promise;
      });
      const stopReason = await Promise.race([completion, done.promise]);
      await active.updates;
      return { stopReason };
    } catch (error) {
      await active.updates;
      throw error;
    } finally {
      signal.removeEventListener("abort", active.cancel);
      turn = void 0;
    }
  }
).onNotification(methods.agent.session.cancel, ({ params }) => {
  if (session?.id === params.sessionId) turn?.cancel();
}).connect(
  ndJsonStream(
    Writable.toWeb(process.stdout),
    Readable.toWeb(process.stdin)
  )
);
void connection.closed.then(() => session?.rpc.close());
async function open(params, id, resume, signal) {
  signal.throwIfAborted();
  if (starting || session) throw RequestError.invalidRequest();
  if (!pi || !cache || !isAbsolute(params.cwd) || !/^[0-9a-f-]{36}$/.test(id))
    throw RequestError.invalidParams();
  const [server] = params.mcpServers ?? [];
  if (params.mcpServers?.length !== 1 || !server || "type" in server || server.name !== DESKTOP_MCP_SERVER_NAME) {
    throw RequestError.invalidParams(
      void 0,
      "Pi requires the project-scoped ChatCut MCP server."
    );
  }
  starting = true;
  let rpc;
  let mcpDiagnostic;
  const cancelStartup = () => rpc?.close();
  signal.addEventListener("abort", cancelStartup, { once: true });
  try {
    const sessions = join(cache, "sessions");
    const path = join(sessions, id + ".jsonl");
    const extensionPath = join(cache, "project-tools.mjs");
    await mkdir(sessions, { mode: 448, recursive: true });
    if (resume && !(await stat(path).catch(() => null))?.isFile())
      throw new Error("Pi's saved session is missing.");
    await writeAtomicFile(extensionPath, extension);
    const skills = join(params.cwd, ".agents", "skills");
    const args = [
      "--mode",
      "rpc",
      "--offline",
      "-na",
      "-ne",
      "-e",
      extensionPath,
      "-e",
      "builtin:tool-search",
      "-ns",
      "-np",
      "-nc",
      "--no-themes",
      "--system-prompt",
      join(params.cwd, "AGENTS.md"),
      "--session-dir",
      sessions,
      "--session",
      path
    ];
    if ((await stat(skills).catch(() => null))?.isDirectory())
      args.push("--skill", skills);
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    env.CHATCUT_PI_PROJECT_MCP = JSON.stringify({
      name: server.name,
      config: {
        args: server.args,
        command: server.command,
        env: Object.fromEntries(
          server.env.map(({ name, value }) => [
            name,
            value.replaceAll("$", "$$$$").replace(/^!/, "$!")
          ])
        ),
        exposure: "deferred"
      },
      logPath: join(cache, "mcp.log"),
      workspace: params.cwd
    });
    signal.throwIfAborted();
    rpc = startPiRpc({
      args,
      cwd: params.cwd,
      env,
      executable: pi,
      stderr: process.stderr,
      onEvent(event) {
        if (event.type === "extension_ui_request" && event.method === "notify" && typeof event.message === "string")
          mcpDiagnostic = event.message;
        onPiEvent(event);
      }
    });
    const commands = await rpc.call("get_commands");
    if (!Array.isArray(commands.commands) || !commands.commands.some(
      (item) => isRecord(item) && item.name === READY_COMMAND
    ))
      throw rpc.diagnosticError(
        "Pi could not connect to ChatCut's project tools.",
        {
          details: mcpDiagnostic
        }
      );
    const state = await rpc.call("get_state");
    if (state.sessionFile !== path || resume && !Number(state.messageCount))
      throw new Error("Pi could not open the saved session.");
    const config = await modelConfig(rpc, state);
    signal.throwIfAborted();
    const opened = { id, rpc };
    session = opened;
    void rpc.exited.then((error) => {
      if (session !== opened) return;
      if (turn) turn.done.reject(error);
      else {
        const data = error instanceof RequestError ? error.data : void 0;
        process.stderr.write(
          JSON.stringify({ message: error.message, data }) + "\n"
        );
        connection.close(error);
      }
    });
    return config;
  } catch (error) {
    rpc?.close();
    throw error;
  } finally {
    signal.removeEventListener("abort", cancelStartup);
    starting = false;
  }
}
function currentSession(id) {
  if (session?.id !== id) throw RequestError.invalidParams();
  return session;
}
function isModel(value) {
  return isRecord(value) && typeof value.provider === "string" && typeof value.id === "string" && (value.name === void 0 || typeof value.name === "string");
}
function modelKey(model) {
  return `${model.provider}/${model.id}`;
}
async function models(rpc) {
  const { models: values } = await rpc.call("get_available_models");
  return Array.isArray(values) ? values.filter(isModel) : [];
}
async function modelConfig(rpc, state) {
  const available = await models(rpc);
  const selected = (state ?? await rpc.call("get_state")).model;
  if (!isModel(selected) || !available.some((model) => modelKey(model) === modelKey(selected)))
    throw new Error(
      "Pi has no active model. Configure a model in Pi, then reconnect."
    );
  const nameCounts = /* @__PURE__ */ new Map();
  for (const model of available) {
    const name = model.name || model.id;
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  return [
    {
      category: MODEL_OPTION,
      currentValue: modelKey(selected),
      id: MODEL_OPTION,
      name: "Model",
      options: available.map((model) => {
        const name = model.name || model.id;
        const value = modelKey(model);
        return {
          description: model.provider,
          name: nameCounts.get(name) === 1 ? name : value,
          value,
          ...Array.isArray(model.input) ? {
            _meta: {
              [ACP_MODEL_IMAGE_INPUT]: model.input.includes("image")
            }
          } : {}
        };
      }),
      type: "select"
    }
  ];
}
function piPrompt(blocks) {
  const text = [];
  const images = [];
  for (const block of blocks) {
    if (block.type === "text") text.push(block.text);
    else if (block.type === "image")
      images.push({
        type: "image",
        data: block.data,
        mimeType: block.mimeType
      });
    else
      throw RequestError.invalidParams(
        void 0,
        `Pi cannot read a ${block.type} chat attachment.`
      );
  }
  return { message: text.join("\n\n"), ...images.length ? { images } : {} };
}
function onPiEvent(event) {
  const active = turn;
  const sessionId = session?.id;
  if (!active || !sessionId) return;
  let update;
  if (event.type === "message_update" && isRecord(event.assistantMessageEvent)) {
    const { type, delta } = event.assistantMessageEvent;
    if (typeof delta === "string" && (type === "text_delta" || type === "thinking_delta"))
      update = {
        sessionUpdate: type === "text_delta" ? "agent_message_chunk" : "agent_thought_chunk",
        content: { type: "text", text: delta }
      };
  } else if (event.type === "tool_execution_start" && typeof event.toolCallId === "string" && typeof event.toolName === "string") {
    update = {
      rawInput: event.args,
      sessionUpdate: "tool_call",
      status: "in_progress",
      title: event.toolName,
      toolCallId: event.toolCallId
    };
  } else if (event.type === "tool_execution_end" && typeof event.toolCallId === "string") {
    update = {
      rawOutput: event.result,
      sessionUpdate: "tool_call_update",
      status: event.isError === true ? "failed" : "completed",
      toolCallId: event.toolCallId
    };
  } else if (event.type === "agent_end" && Array.isArray(event.messages)) {
    active.lastAssistant = event.messages.findLast(
      (item) => isRecord(item) && item.role === "assistant"
    );
  } else if (event.type === "agent_settled") {
    const message = active.lastAssistant;
    if (event.aborted === true || message?.stopReason === "aborted")
      active.done.resolve("cancelled");
    else if (message?.stopReason === "error")
      active.done.reject(
        new RequestError(
          -32603,
          typeof message.errorMessage === "string" ? message.errorMessage : "Pi's provider failed."
        )
      );
    else
      active.done.resolve(
        message?.stopReason === "length" ? "max_tokens" : "end_turn"
      );
  }
  if (update) {
    const payload = { sessionId, update };
    active.updates = active.updates.then(() => active.client.notify(methods.client.session.update, payload)).catch(active.done.reject);
  }
}
