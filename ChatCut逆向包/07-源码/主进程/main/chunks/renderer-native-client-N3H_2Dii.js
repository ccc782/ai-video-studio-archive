import { Project } from "@chatcut/flux/project";
import { MemoryToRenderConverter } from "@chatcut/flux/converters/memory-to-render-converter";
import { randomUUID } from "node:crypto";
import { HostClientError } from "@chatcut/flux";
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
const RENDERER_NATIVE_GROUPS = [
  "capture",
  "color",
  "runtime",
  "export",
  "fonts",
  "luts",
  "logging",
  "media",
  "processing",
  "thumbnail",
  "validation",
  "waveform"
];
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
function createRendererServiceClients(options) {
  if (!Number.isSafeInteger(options.clientCount) || options.clientCount < 1)
    throw new RangeError("Renderer service client count must be positive");
  const connectionId = randomUUID();
  const lifetime = new AbortController();
  const callbacks = /* @__PURE__ */ new Map();
  const subscriptions = /* @__PURE__ */ new Map();
  let connection;
  let established;
  let completedClients = 0;
  let nextCallback = 0;
  let liveClients = options.clientCount;
  let connectionGeneration = 0;
  const ensureConnection = () => {
    lifetime.signal.throwIfAborted();
    if (connection) return connection;
    const generation = ++connectionGeneration;
    const request = Promise.resolve().then(
      () => options.connect(
        (value) => {
          if (generation !== connectionGeneration || value.connection !== connectionId)
            return;
          try {
            callbacks.get(value.id)?.(...value.args);
          } catch (error) {
            console.warn("Renderer capability observer failed", error);
          }
        },
        lifetime.signal,
        (error) => {
          if (generation !== connectionGeneration) return;
          ++connectionGeneration;
          connection = void 0;
          established = void 0;
          options.onHostError?.(error);
        }
      )
    ).then(async (target) => {
      if (generation !== connectionGeneration || lifetime.signal.aborted) {
        await target.dispose();
        throw new HostClientError(
          "host-disposed",
          "Renderer connection was replaced"
        );
      }
      established = target;
      for (const subscription of subscriptions.values())
        await target.invoke(subscription.call);
      return target;
    }).catch((error) => {
      if (connection === request) connection = void 0;
      throw error;
    });
    connection = request;
    return request;
  };
  return Array.from({ length: options.clientCount }, (_, sessionId) => {
    const pending = /* @__PURE__ */ new Set();
    const cancellations = /* @__PURE__ */ new Map();
    let closing;
    const invoke = async (group, method, args, taskId, task) => {
      if (closing)
        throw new HostClientError(
          "host-disposed",
          "Renderer service client closed"
        );
      const ids = [];
      const listeners = [];
      const encode = (value, path) => {
        if (typeof value === "function") {
          const id = ++nextCallback;
          ids.push(id);
          callbacks.set(id, value);
          listeners.push([path, id]);
          return null;
        }
        if (value instanceof Project)
          return {
            ...new MemoryToRenderConverter().convert(value.getSnapshot()),
            revision: value.revision
          };
        if (Array.isArray(value))
          return value.map((item, index) => encode(item, [...path, index]));
        if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype)
          return Object.fromEntries(
            Object.entries(value).filter(([key2]) => key2 !== "signal").map(([key2, child]) => [key2, encode(child, [...path, key2])])
          );
        return value;
      };
      const call = {
        connection: connectionId,
        group,
        method,
        args: args.map((value, index) => encode(value, [index])),
        callbacks: listeners,
        sessionId,
        taskId
      };
      const key = `${sessionId}:${group}:${method}`;
      const subscribe = method === "setEventCallback" || group === "processing" && method === "syncModel";
      let retained = false;
      try {
        const target = await ensureConnection();
        if (closing)
          throw new HostClientError(
            "host-disposed",
            "Renderer service client closed"
          );
        task?.beforeSubmit();
        const submitted = target.invoke(call);
        task?.submitted(target);
        const result = await submitted;
        if (subscribe) {
          for (const id of subscriptions.get(key)?.ids ?? [])
            callbacks.delete(id);
          subscriptions.delete(key);
          if (ids.length) {
            subscriptions.set(key, { call, ids });
            retained = true;
          }
        }
        return result;
      } finally {
        if (!retained) for (const id of ids) callbacks.delete(id);
      }
    };
    const track = (work) => {
      pending.add(work);
      void work.then(
        () => pending.delete(work),
        () => pending.delete(work)
      );
      return work;
    };
    const start = (group, method, args) => {
      const taskId = randomUUID();
      const signal = args.flatMap(
        (value) => value && typeof value === "object" && "signal" in value ? [value.signal] : []
      ).find((value) => value instanceof AbortSignal);
      let cancelled = signal?.aborted ?? false;
      let taskTarget;
      let cancellation;
      const cancel = () => {
        cancelled = true;
        if (!taskTarget || cancellation) return cancellation;
        cancellation = Promise.resolve().then(
          () => taskTarget.invoke({
            connection: connectionId,
            sessionId,
            group: "tasks",
            method: "cancel",
            args: [taskId],
            callbacks: []
          })
        );
        void cancellation.catch((error) => options.onHostError?.(error));
        return cancellation;
      };
      cancellations.set(taskId, cancel);
      signal?.addEventListener("abort", cancel, { once: true });
      const result = track(
        (async () => {
          try {
            return await invoke(group, method, args, taskId, {
              beforeSubmit() {
                signal?.throwIfAborted();
                if (cancelled)
                  throw new DOMException("Flux task canceled", "AbortError");
              },
              submitted(target) {
                taskTarget = target;
                if (cancelled) cancel();
              }
            });
          } finally {
            cancellations.delete(taskId);
            signal?.removeEventListener("abort", cancel);
            await cancellation;
          }
        })()
      );
      void result.catch(() => {
      });
      return {
        result,
        cancel: () => {
          void cancel();
        }
      };
    };
    const groups = Object.fromEntries(
      RENDERER_NATIVE_GROUPS.map((group) => [
        group,
        new Proxy(
          {},
          {
            get(_target, method) {
              if (typeof method !== "string" || method === "then")
                return void 0;
              if (group === "processing" && method === "signal")
                return lifetime.signal;
              if (["start", "startAudio", "startVideo", "prepare"].includes(
                method
              ))
                return (...args) => start(group, method, args);
              if (group === "capture" && method === "capture")
                return (...args) => start(group, method, args).result;
              return (...args) => track(invoke(group, method, args));
            }
          }
        )
      ])
    );
    return {
      ...groups,
      dispose() {
        if (closing) return closing;
        if (!--liveClients && !established)
          lifetime.abort(
            new HostClientError("host-disposed", "Renderer clients disposed")
          );
        return closing = (async () => {
          const errors = [];
          const collect = (results) => {
            for (const result of results)
              if (result.status === "rejected") errors.push(result.reason);
          };
          try {
            collect(
              await Promise.allSettled(
                [...cancellations.values()].map((cancel) => cancel())
              )
            );
            await Promise.allSettled(pending);
            const target = established;
            const removals = [];
            for (const subscription of subscriptions.values()) {
              if (subscription.call.sessionId !== sessionId) continue;
              if (target && subscription.call.method === "setEventCallback")
                removals.push(
                  target.invoke({
                    ...subscription.call,
                    args: [null],
                    callbacks: []
                  })
                );
            }
            collect(await Promise.allSettled(removals));
          } finally {
            for (const [key, subscription] of subscriptions) {
              if (subscription.call.sessionId !== sessionId) continue;
              for (const id of subscription.ids) callbacks.delete(id);
              subscriptions.delete(key);
            }
            if (++completedClients === options.clientCount) {
              const target = established;
              try {
                await target?.drain();
              } catch (error) {
                errors.push(error);
              } finally {
                try {
                  await target?.dispose();
                } catch (error) {
                  errors.push(error);
                } finally {
                  lifetime.abort();
                  callbacks.clear();
                  subscriptions.clear();
                }
              }
            }
          }
          if (errors.length)
            throw new AggregateError(errors, "Renderer client failed to close");
        })();
      }
    };
  });
}
export {
  RENDERER_NATIVE_CHANNEL as R,
  createRendererServiceClients as c,
  restoreRendererFluxError as r,
  serializeRendererFluxError as s
};
