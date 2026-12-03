import { ipcRenderer, crashReporter } from "electron";
import { randomUUID } from "node:crypto";
import __cjs_mod__ from "node:module";
const __filename = import.meta.filename;
const __dirname = import.meta.dirname;
const require2 = __cjs_mod__.createRequire(import.meta.url);
const RENDERER_NATIVE_CHANNEL = {
  initialization: "chatcut:renderer-native:initialization",
  closeServices: "chatcut:renderer-native:close-services",
  ready: "chatcut:renderer-native:ready",
  requestReady: "chatcut:renderer-native:request-ready",
  request: "chatcut:renderer-native:request",
  response: "chatcut:renderer-native:response",
  callback: "chatcut:renderer-native:callback",
  shutdown: "chatcut:renderer-native:shutdown",
  shutdownComplete: "chatcut:renderer-native:shutdown-complete"
};
function serializeRendererFluxError(value) {
  if (!(value instanceof Error)) return { message: String(value) };
  const source = value;
  return {
    message: source.message,
    name: source.name,
    stack: source.stack,
    code: source.code,
    path: source.path,
    line: source.line,
    exitCode: source.exitCode,
    hostProcess: source.hostProcess,
    operation: source.operation,
    signal: source.signal,
    stderrTail: source.stderrTail,
    stderrTailTruncated: source.stderrTailTruncated,
    ...source instanceof AggregateError ? { errors: source.errors.map(serializeRendererFluxError) } : {},
    ...source.cause === void 0 ? {} : { cause: serializeRendererFluxError(source.cause) }
  };
}
function restoreRendererFluxError(value) {
  return Object.assign(
    value.errors ? new AggregateError(
      value.errors.map(restoreRendererFluxError),
      value.message
    ) : new Error(value.message),
    value,
    value.cause ? { cause: restoreRendererFluxError(value.cause) } : {},
    value.errors ? { errors: value.errors.map(restoreRendererFluxError) } : {}
  );
}
function createNativeSubscriptions(install) {
  const listeners = /* @__PURE__ */ new Map();
  let installed = false;
  let pending = Promise.resolve();
  const publish = (event) => {
    for (const listener of listeners.values()) {
      try {
        listener.callback(event);
      } catch (error) {
        console.error("Native subscription callback failed", error);
      }
    }
  };
  return {
    set(owner, callback) {
      const previous = listeners.get(owner);
      const next = callback ? { callback } : void 0;
      if (next) listeners.set(owner, next);
      else listeners.delete(owner);
      const result = pending.then(async () => {
        const enabled = listeners.size > 0;
        if (enabled === installed) return true;
        const accepted = await install(enabled ? publish : null);
        if (accepted) installed = enabled;
        return accepted;
      });
      const restore = () => {
        if (listeners.get(owner) !== next) return;
        if (previous) listeners.set(owner, previous);
        else listeners.delete(owner);
      };
      const completed = result.then(
        (accepted) => {
          if (!accepted) restore();
          return accepted;
        },
        (error) => {
          restore();
          throw error;
        }
      );
      pending = completed.catch(() => void 0);
      return completed;
    },
    clear() {
      listeners.clear();
    }
  };
}
const headless = process.argv.includes("--chatcut-headless");
const fluxRendererInitId = randomUUID();
function reportInitialization(initialization) {
  if (process.platform !== "win32" || headless) return;
  const { stage, outcome, error } = initialization;
  try {
    crashReporter.addExtraParameter("fluxRendererInitId", fluxRendererInitId);
    crashReporter.addExtraParameter("fluxRendererPhase", `${stage}:${outcome}`);
  } catch {
  }
  ipcRenderer.send(RENDERER_NATIVE_CHANNEL.initialization, {
    fluxRendererInitId,
    stage,
    outcome,
    ...outcome === "error" ? { error: serializeRendererFluxError(error) } : {}
  });
}
function loadRuntime() {
  reportInitialization({ stage: "binding", outcome: "started" });
  try {
    const { flux: flux2 } = require2("@chatcut/flux/runtime");
    reportInitialization({ stage: "binding", outcome: "success" });
    return flux2;
  } catch (error) {
    reportInitialization({ stage: "binding", outcome: "error", error });
    throw error;
  }
}
const flux = loadRuntime();
reportInitialization({ stage: "initialize", outcome: "started" });
const rendererNativeReady = flux.ready.then(
  () => {
    reportInitialization({ stage: "initialize", outcome: "success" });
  },
  (error) => {
    reportInitialization({ stage: "initialize", outcome: "error", error });
    throw error;
  }
);
const subscriptions = {
  logging: createNativeSubscriptions(flux.logging.setEventCallback)
};
function services(owner) {
  return {
    ...flux,
    logging: {
      ...flux.logging,
      setEventCallback: (callback) => subscriptions.logging.set(owner, callback)
    }
  };
}
function createRendererServices() {
  return services(/* @__PURE__ */ Symbol());
}
const playbackClear = /* @__PURE__ */ new Map();
function registerPlaybackClear(sessionId, clear) {
  playbackClear.set(sessionId, clear);
}
async function clearRendererPlayback() {
  const results = await Promise.allSettled(
    Array.from(playbackClear.values(), (clear) => clear())
  );
  const failures = results.flatMap(
    (result) => result.status === "rejected" ? [result.reason] : []
  );
  if (failures.length)
    throw new AggregateError(failures, "Playback resources failed to clear");
}
let renderSessions;
function registerRenderSessions(api) {
  renderSessions = api;
}
const requests = /* @__PURE__ */ new Set();
const tasks = /* @__PURE__ */ new Map();
ipcRenderer.on(
  RENDERER_NATIVE_CHANNEL.request,
  (_event, request) => {
    const work = Promise.resolve().then(async () => {
      let response;
      try {
        await rendererNativeReady;
        const owner = `${request.connection}:${request.sessionId}`;
        const taskKey = `${owner}:${request.taskId}`;
        if (request.group === "tasks") {
          if (request.method !== "cancel")
            throw new Error("Unknown task operation");
          tasks.get(`${owner}:${request.args[0]}`)?.();
          ipcRenderer.send(RENDERER_NATIVE_CHANNEL.response, {
            id: request.id,
            ok: true,
            value: true
          });
          return;
        }
        const api = request.group === "render" ? { render: renderSessions } : services(owner);
        const group = Object.hasOwn(api, request.group) ? Reflect.get(api, request.group) : void 0;
        if (!group || !Object.hasOwn(group, request.method))
          throw new Error("Unknown Renderer native method");
        const method = Reflect.get(group, request.method);
        if (typeof method !== "function")
          throw new Error("Renderer native member is not callable");
        const args = [...request.args];
        for (const [path, id] of request.callbacks) {
          let target = args;
          for (const key2 of path.slice(0, -1)) {
            if (!Object.hasOwn(target, key2))
              throw new Error("Invalid callback path");
            target = target[key2];
          }
          const key = path.at(-1);
          if (!Object.hasOwn(target, key))
            throw new Error("Invalid callback path");
          target[key] = (...values) => ipcRenderer.send(RENDERER_NATIVE_CHANNEL.callback, {
            connection: request.connection,
            id,
            args: values
          });
        }
        const controller = new AbortController();
        if (request.taskId && request.group === "capture")
          args[0] = { ...args[0], signal: controller.signal };
        const submitted = Reflect.apply(method, group, args);
        let value;
        if (request.taskId) {
          const task = submitted && typeof submitted.cancel === "function" && submitted.result ? submitted : {
            result: Promise.resolve(submitted),
            cancel: () => controller.abort()
          };
          tasks.set(taskKey, () => task.cancel());
          try {
            value = await task.result;
          } finally {
            tasks.delete(taskKey);
          }
        } else value = await submitted;
        response = { id: request.id, ok: true, value };
      } catch (error) {
        response = {
          id: request.id,
          ok: false,
          error: serializeRendererFluxError(error)
        };
      }
      ipcRenderer.send(RENDERER_NATIVE_CHANNEL.response, response);
    });
    requests.add(work);
    void work.finally(() => requests.delete(work)).catch((error) => console.error("Renderer native reply failed", error));
  }
);
ipcRenderer.on(
  RENDERER_NATIVE_CHANNEL.requestReady,
  (_event, request) => {
    void rendererNativeReady.then(
      () => ipcRenderer.send(RENDERER_NATIVE_CHANNEL.ready, request),
      (error) => ipcRenderer.send(
        RENDERER_NATIVE_CHANNEL.ready,
        request,
        serializeRendererFluxError(error)
      )
    );
  }
);
void rendererNativeReady.then(
  () => ipcRenderer.send(RENDERER_NATIVE_CHANNEL.ready),
  (error) => console.error("Renderer Flux initialization failed", error)
);
let closing;
function closeRendererRuntime() {
  return closing ??= (async () => {
    const results = await Promise.allSettled(
      headless ? [] : [ipcRenderer.invoke(RENDERER_NATIVE_CHANNEL.closeServices)]
    );
    for (const cancel of tasks.values()) cancel();
    await Promise.allSettled(requests);
    for (const source of Object.values(subscriptions)) source.clear();
    try {
      await flux.dispose();
    } catch (reason) {
      results.push({ status: "rejected", reason });
    }
    const errors = results.flatMap(
      (result) => result.status === "rejected" ? [result.reason] : []
    );
    if (errors.length)
      throw new AggregateError(
        errors,
        "Renderer native runtime failed to close"
      );
  })();
}
let shutdownRenderer = closeRendererRuntime;
function registerRendererShutdown(shutdown) {
  shutdownRenderer = shutdown;
}
ipcRenderer.on(RENDERER_NATIVE_CHANNEL.shutdown, (_event, id) => {
  void shutdownRenderer().then(
    () => ipcRenderer.send(RENDERER_NATIVE_CHANNEL.shutdownComplete, id, null),
    (error) => ipcRenderer.send(
      RENDERER_NATIVE_CHANNEL.shutdownComplete,
      id,
      serializeRendererFluxError(error)
    )
  );
});
export {
  clearRendererPlayback as a,
  registerRenderSessions as b,
  createRendererServices as c,
  registerPlaybackClear as d,
  registerRendererShutdown as e,
  flux as f,
  closeRendererRuntime as g,
  rendererNativeReady as h,
  restoreRendererFluxError as r,
  serializeRendererFluxError as s
};
