import { ipcMain } from "electron";
import { HostClientError } from "@chatcut/flux/bindings/client-error";
import { R as RENDERER_NATIVE_CHANNEL, r as restoreRendererFluxError, c as createRendererServiceClients } from "./renderer-native-client-N3H_2Dii.js";
const ERR_ABORTED = -3;
function onMainFrameDocumentReplaced(contents, listener) {
  const navigated = (_event, url) => listener(url);
  const failed = (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (isMainFrame && errorCode !== ERR_ABORTED) listener(validatedURL);
  };
  contents.on("did-navigate", navigated);
  contents.on("did-fail-load", failed);
  return () => {
    contents.removeListener("did-navigate", navigated);
    contents.removeListener("did-fail-load", failed);
  };
}
function isCurrentMainFrame(event) {
  if (event.sender.isDestroyed()) return false;
  const frame = event.senderFrame;
  return frame !== null && (!frame || frame === event.sender.mainFrame && !frame.isDestroyed() && frame.processId === event.processId && frame.routingId === event.frameId);
}
const observedRenderers = /* @__PURE__ */ new WeakSet();
const readyRenderers = /* @__PURE__ */ new Map();
const readyRequests = /* @__PURE__ */ new Map();
const failedRenderers = /* @__PURE__ */ new Map();
const waiting = /* @__PURE__ */ new Set();
let installed = false;
let nextId = 0;
let nextReadyRequest = 0;
function requestRendererReady(renderer) {
  if (renderer.isDestroyed() || !renderer.getURL()) return;
  const request = ++nextReadyRequest;
  readyRequests.set(renderer.id, request);
  renderer.send(RENDERER_NATIVE_CHANNEL.requestReady, request);
}
function observeRenderers() {
  if (installed) return;
  installed = true;
  ipcMain.on(
    RENDERER_NATIVE_CHANNEL.ready,
    (event, request, error) => {
      const renderer = event.sender;
      if (event.senderFrame !== renderer.mainFrame) return;
      if (!observedRenderers.has(renderer)) {
        observedRenderers.add(renderer);
        onMainFrameDocumentReplaced(renderer, () => {
          readyRenderers.delete(renderer.id);
          readyRequests.delete(renderer.id);
          failedRenderers.delete(renderer.id);
          requestRendererReady(renderer);
        });
        renderer.on("did-finish-load", () => requestRendererReady(renderer));
        renderer.on("render-process-gone", () => {
          readyRenderers.delete(renderer.id);
          readyRequests.delete(renderer.id);
          failedRenderers.delete(renderer.id);
        });
        renderer.once("destroyed", () => {
          readyRenderers.delete(renderer.id);
          readyRequests.delete(renderer.id);
          failedRenderers.delete(renderer.id);
        });
      }
      if (request === void 0) {
        if (!renderer.isLoadingMainFrame()) requestRendererReady(renderer);
        return;
      }
      if (readyRequests.get(renderer.id) !== request) return;
      readyRequests.delete(renderer.id);
      if (error) {
        const failure = restoreRendererFluxError(error);
        failedRenderers.set(renderer.id, failure);
        for (const waiter of waiting) {
          if (waiter.renderer && waiter.renderer !== renderer) continue;
          waiting.delete(waiter);
          waiter.reject(failure);
        }
        return;
      }
      failedRenderers.delete(renderer.id);
      readyRenderers.set(renderer.id, renderer);
      for (const waiter of waiting) {
        if (waiter.renderer && waiter.renderer !== renderer) continue;
        waiting.delete(waiter);
        waiter.resolve(renderer);
      }
    }
  );
}
function waitForRenderer(renderer, signal) {
  signal.throwIfAborted();
  const current = renderer ? readyRenderers.get(renderer.id) : readyRenderers.values().next().value;
  if (current) return Promise.resolve(current);
  const failed = renderer && failedRenderers.get(renderer.id);
  if (failed) return Promise.reject(failed);
  if (renderer?.isDestroyed())
    return Promise.reject(
      new HostClientError("host-exited", "Native renderer closed")
    );
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      waiting.delete(request);
      signal.removeEventListener("abort", abort);
      renderer?.off("destroyed", closed);
      renderer?.off("render-process-gone", closed);
    };
    const request = {
      renderer,
      resolve: (value) => {
        cleanup();
        resolve(value);
      },
      reject: (error) => {
        cleanup();
        reject(error);
      }
    };
    const abort = () => {
      cleanup();
      reject(signal.reason);
    };
    const closed = () => request.reject(
      new HostClientError(
        "host-exited",
        "Native renderer closed before initialization"
      )
    );
    waiting.add(request);
    signal.addEventListener("abort", abort, { once: true });
    renderer?.once("destroyed", closed);
    renderer?.once("render-process-gone", closed);
  });
}
async function connectNativeRenderer(renderer, emit, signal, disconnected) {
  observeRenderers();
  if (renderer) requestRendererReady(renderer);
  const target = await waitForRenderer(renderer, signal);
  const lifetime = new AbortController();
  const connected = AbortSignal.any([signal, lifetime.signal]);
  const pending = /* @__PURE__ */ new Map();
  const active = /* @__PURE__ */ new Set();
  const response = (event, result) => {
    if (event.sender !== target || event.senderFrame !== target.mainFrame)
      return;
    const request = pending.get(result.id);
    if (!request) return;
    pending.delete(result.id);
    if (result.ok) request.resolve(result.value);
    else request.reject(restoreRendererFluxError(result.error));
  };
  const nativeEvent = (event, value) => {
    if (event.sender === target && event.senderFrame === target.mainFrame)
      emit(value);
  };
  const lost = (error) => {
    readyRenderers.delete(target.id);
    for (const request of pending.values()) request.reject(error);
    pending.clear();
    disconnected(error);
  };
  const documentClosed = () => lost(
    new HostClientError("host-disposed", "Native renderer document closed")
  );
  const processGone = (_event, details) => lost(
    new HostClientError("host-exited", "Native renderer process exited", {
      exitCode: details.exitCode
    })
  );
  const stopWatchingDocument = onMainFrameDocumentReplaced(
    target,
    documentClosed
  );
  ipcMain.on(RENDERER_NATIVE_CHANNEL.response, response);
  ipcMain.on(RENDERER_NATIVE_CHANNEL.callback, nativeEvent);
  target.on("destroyed", documentClosed);
  target.on("render-process-gone", processGone);
  const invoke = async (request) => {
    await waitForRenderer(target, connected);
    const id = ++nextId;
    const work = new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      try {
        target.send(RENDERER_NATIVE_CHANNEL.request, {
          ...request,
          id
        });
      } catch (error) {
        pending.delete(id);
        reject(error);
      }
    });
    active.add(work);
    void work.then(
      () => active.delete(work),
      () => active.delete(work)
    );
    return work;
  };
  return {
    invoke,
    drain: async () => {
      await Promise.allSettled(active);
    },
    dispose: async () => {
      lifetime.abort(
        new HostClientError("host-disposed", "Native connection disposed")
      );
      ipcMain.off(RENDERER_NATIVE_CHANNEL.response, response);
      ipcMain.off(RENDERER_NATIVE_CHANNEL.callback, nativeEvent);
      target.off("destroyed", documentClosed);
      target.off("render-process-gone", processGone);
      stopWatchingDocument();
    }
  };
}
function createRendererNativeClients(renderer, onLost) {
  observeRenderers();
  return createRendererServiceClients({
    clientCount: 2,
    onHostError: onLost,
    connect: async (...args) => connectNativeRenderer(await renderer, ...args)
  });
}
function shutdownNativeRenderer(renderer, options = {}) {
  if (renderer.isDestroyed() || renderer.isCrashed()) return Promise.resolve();
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      ipcMain.off(RENDERER_NATIVE_CHANNEL.shutdownComplete, completed);
      renderer.off("destroyed", lost);
      renderer.off("render-process-gone", lost);
    };
    const lost = () => {
      cleanup();
      reject(
        new HostClientError(
          "host-exited",
          "Native renderer exited during shutdown"
        )
      );
    };
    const completed = (event, request, error) => {
      if (event.sender !== renderer || event.senderFrame !== renderer.mainFrame || request !== id)
        return;
      cleanup();
      if (error) reject(restoreRendererFluxError(error));
      else resolve();
    };
    const timer = options.timeoutMs === void 0 ? void 0 : setTimeout(() => {
      cleanup();
      reject(
        Object.assign(new Error("Native renderer shutdown timed out"), {
          code: "renderer-shutdown-timeout"
        })
      );
    }, options.timeoutMs);
    ipcMain.on(RENDERER_NATIVE_CHANNEL.shutdownComplete, completed);
    renderer.once("destroyed", lost);
    renderer.once("render-process-gone", lost);
    try {
      renderer.send(RENDERER_NATIVE_CHANNEL.shutdown, id);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
export {
  createRendererNativeClients as a,
  connectNativeRenderer as c,
  isCurrentMainFrame as i,
  onMainFrameDocumentReplaced as o,
  shutdownNativeRenderer as s
};
