import { fluxRuntimeArgument } from "@chatcut/flux/runtime/configuration";
import { app, BrowserWindow } from "electron";
import { join } from "node:path";
import { c as connectNativeRenderer, s as shutdownNativeRenderer } from "./renderer-native-jbprYZoa.js";
import "@chatcut/flux/bindings/client-error";
import "./renderer-native-client-N3H_2Dii.js";
import "@chatcut/flux/project";
import "@chatcut/flux/converters/memory-to-render-converter";
import "node:crypto";
import "@chatcut/flux";
async function connectHeadlessNativeRenderer(options, ...[emit, signal, disconnected]) {
  signal.throwIfAborted();
  await app.whenReady();
  signal.throwIfAborted();
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: options.preloadPath ?? join(app.getAppPath(), "out/preload/native-host.mjs"),
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false,
      backgroundThrottling: false,
      additionalArguments: [
        fluxRuntimeArgument({
          resourceDirectory: options.artifactsDir,
          storageRoot: options.storageRoot
        }),
        "--chatcut-headless"
      ]
    }
  });
  const abort = () => window.destroy();
  signal.addEventListener("abort", abort, { once: true });
  let preloadError;
  window.webContents.once("preload-error", (_event, _path, error) => {
    preloadError = error;
  });
  try {
    await window.loadURL("data:text/html,<html><body></body></html>");
    if (preloadError) throw preloadError;
    const connection = await connectNativeRenderer(
      window.webContents,
      emit,
      signal,
      disconnected
    );
    signal.removeEventListener("abort", abort);
    return {
      invoke: connection.invoke,
      drain: connection.drain,
      async dispose() {
        signal.removeEventListener("abort", abort);
        try {
          await connection.dispose();
          await shutdownNativeRenderer(window.webContents);
        } finally {
          if (!window.isDestroyed()) window.destroy();
        }
      }
    };
  } catch (error) {
    signal.removeEventListener("abort", abort);
    if (!window.isDestroyed()) window.destroy();
    throw error;
  }
}
export {
  connectHeadlessNativeRenderer
};
