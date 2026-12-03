import { d as decodeNativeBrowserMessage, e as encodeNativeBrowserMessage } from "./native-browser-message-ibtqZIWU.js";
import { spawn } from "node:child_process";
import { s as stopChildProcess } from "./process-tree-iS9DVpPM.js";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, isAbsolute, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { HostClientError } from "@chatcut/flux/bindings/client-error";
import { r as restoreRendererFluxError } from "./renderer-native-client-N3H_2Dii.js";
import "node:util";
import "node:timers/promises";
import "@chatcut/flux/project";
import "@chatcut/flux/converters/memory-to-render-converter";
import "node:crypto";
import "@chatcut/flux";
async function desktopDirectory() {
  let directory = dirname(fileURLToPath(import.meta.url));
  for (; ; ) {
    const manifest = await readFile(
      join(directory, "package.json"),
      "utf8"
    ).catch(() => void 0);
    if (manifest && (JSON.parse(manifest).name === "@chatcut/desktop" || JSON.parse(manifest).main === "./out/main/index.js"))
      return directory;
    const parent = dirname(directory);
    if (parent === directory)
      throw new Error("ChatCut Desktop package directory is missing");
    directory = parent;
  }
}
async function connectHeadlessNativeBrowser(options, ...[emit, signal, disconnected]) {
  signal.throwIfAborted();
  const directory = await desktopDirectory();
  const manifest = JSON.parse(
    await readFile(join(options.artifactsDir, "browser-host.json"), "utf8")
  );
  let executable = join(options.artifactsDir, manifest.executable);
  if (manifest.host === "application") {
    const root = resolve(
      directory,
      process.platform === "darwin" ? "../../.." : "../.."
    );
    const entry = manifest.applicationExecutable;
    if (!entry || isAbsolute(entry) || entry.includes("\\") || entry.split("/").includes(".."))
      throw new Error("Packaged Flux application executable is invalid");
    executable = resolve(root, entry);
    if (relative(root, executable).startsWith(".."))
      throw new Error("Packaged Flux application executable escapes its app");
  }
  const profile = await mkdtemp(join(tmpdir(), "chatcut-native-browser-"));
  let profileInUse = false;
  try {
    await writeFile(
      join(profile, "package.json"),
      JSON.stringify({
        type: "module",
        main: join(directory, "out/main/native-browser.js")
      })
    );
    signal.throwIfAborted();
    const env = {
      ...process.env,
      CHATCUT_NATIVE_BROWSER_CONFIGURATION: JSON.stringify({
        ...options,
        profile,
        preloadPath: join(directory, "out/preload/native-host.mjs")
      })
    };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(
      executable,
      manifest.host === "application" ? ["--chatcut-native-browser"] : [profile],
      {
        env,
        stdio: ["ignore", "ignore", "pipe", "ipc"],
        windowsHide: true,
        detached: process.platform !== "win32"
      }
    );
    profileInUse = true;
    let stderrTail = "";
    let stderrTailTruncated = false;
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      if (process.env.ELECTRON_ENABLE_LOGGING === "1")
        process.stderr.write(chunk);
      const output = stderrTail + chunk;
      stderrTailTruncated ||= output.length > 64 * 1024;
      stderrTail = output.slice(-64 * 1024);
      if (stderrTail.charCodeAt(0) >= 56320 && stderrTail.charCodeAt(0) <= 57343)
        stderrTail = stderrTail.slice(1);
    });
    child.stderr.pipe(process.stderr, { end: false });
    let resolveReady;
    let rejectReady;
    const ready = new Promise((resolve2, reject) => {
      resolveReady = resolve2;
      rejectReady = reject;
    });
    let resolveExit;
    const exited = new Promise((resolve2) => {
      resolveExit = resolve2;
    });
    const pending = /* @__PURE__ */ new Map();
    const active = /* @__PURE__ */ new Set();
    let nextId = 0;
    let closing;
    let failure;
    let closeError;
    const lost = (error) => {
      if (failure) return;
      failure = error;
      rejectReady(error);
      for (const request of pending.values()) request.reject(error);
      pending.clear();
      if (!closing) disconnected(error);
    };
    child.on("message", (payload) => {
      const message = decodeNativeBrowserMessage(
        payload
      );
      switch (message.kind) {
        case "ready":
          resolveReady();
          break;
        case "callback":
          emit(message.value);
          break;
        case "failed":
        case "lost":
          lost(
            Object.assign(
              new HostClientError("host-exited", message.error.message),
              restoreRendererFluxError(message.error)
            )
          );
          break;
        case "close-failed":
          closeError = restoreRendererFluxError(message.error);
          break;
        case "response": {
          const request = pending.get(message.id);
          if (!request) return;
          pending.delete(message.id);
          if (message.ok) request.resolve(message.value);
          else request.reject(restoreRendererFluxError(message.error));
          break;
        }
      }
    });
    child.once(
      "error",
      (cause) => lost(
        new HostClientError("host-exited", cause.message, {
          error: cause
        })
      )
    );
    child.once("close", (exitCode, exitSignal) => {
      profileInUse = false;
      if (!closing || pending.size || exitCode !== 0)
        lost(
          new HostClientError("host-exited", "Native browser exited", {
            exitCode,
            signal: exitSignal,
            stderrTail,
            stderrTailTruncated
          })
        );
      resolveExit();
    });
    const abort = () => {
      rejectReady(signal.reason);
      void stopChildProcess(child).catch((error) => {
        console.error("Native browser cancellation failed", error);
      });
    };
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
    try {
      await ready;
    } catch (error) {
      try {
        await stopChildProcess(child);
      } catch (stopError) {
        throw new AggregateError(
          [error, stopError],
          "Native browser startup and cleanup failed"
        );
      }
      throw error;
    } finally {
      signal.removeEventListener("abort", abort);
    }
    return {
      invoke(request) {
        if (failure) return Promise.reject(failure);
        if (closing)
          return Promise.reject(
            new HostClientError("host-disposed", "Native browser is closing")
          );
        const id = ++nextId;
        const work = new Promise((resolve2, reject) => {
          pending.set(id, { resolve: resolve2, reject });
          child.send(
            encodeNativeBrowserMessage({
              kind: "request",
              request: { ...request, id }
            }),
            (error) => {
              if (error) {
                pending.delete(id);
                reject(error);
              }
            }
          );
        });
        active.add(work);
        void work.then(
          () => active.delete(work),
          () => active.delete(work)
        );
        return work;
      },
      async drain() {
        await Promise.allSettled(active);
      },
      dispose() {
        return closing ??= (async () => {
          let stopping;
          const stopChild = () => {
            stopping ??= stopChildProcess(child).catch((error) => {
              closeError = error;
              resolveExit();
            });
          };
          const stop = setTimeout(stopChild, 500);
          try {
            if (child.connected)
              child.send(
                encodeNativeBrowserMessage({ kind: "close" }),
                (error) => {
                  if (error) {
                    closeError = error;
                    stopChild();
                  }
                }
              );
            await exited;
            await stopping;
            if (closeError) throw closeError;
          } finally {
            clearTimeout(stop);
            if (child.exitCode !== null || child.signalCode !== null)
              await rm(profile, { recursive: true, force: true });
          }
        })();
      }
    };
  } catch (error) {
    if (!profileInUse) await rm(profile, { recursive: true, force: true });
    throw error;
  }
}
export {
  connectHeadlessNativeBrowser
};
