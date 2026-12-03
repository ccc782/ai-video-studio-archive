import { app, dialog, clipboard, shell } from "electron";
import { isAbsolute } from "node:path";
const guardedOutputs = /* @__PURE__ */ new WeakSet();
function installProcessOutputErrorGuards(outputs = [process.stdout, process.stderr]) {
  for (const output of outputs) {
    if (guardedOutputs.has(output)) continue;
    guardedOutputs.add(output);
    output.on("error", handleProcessOutputError);
  }
}
function handleProcessOutputError(error) {
  if (isDisconnectedProcessOutputError(error)) return;
  throw error;
}
function isDisconnectedProcessOutputError(error) {
  if (!error || typeof error !== "object") return false;
  const code = Reflect.get(error, "code");
  return code === "EIO" || code === "EPIPE";
}
const READY_TIMEOUT_MS = 1e4;
const MAX_DIAGNOSTIC_LENGTH = 16e3;
installProcessOutputErrorGuards();
const printWorkerSwitch = "chatcut-screenplay-print";
const isPrintWorker = app.commandLine.hasSwitch(printWorkerSwitch);
const pdfWorkerDirectory = process.env.CHATCUT_DOCUMENT_PDF_DIRECTORY;
if (app.commandLine.hasSwitch("chatcut-native-browser") && process.connected && process.env.CHATCUT_NATIVE_BROWSER_CONFIGURATION) {
  await import("./native-browser.js");
} else if (pdfWorkerDirectory && isAbsolute(pdfWorkerDirectory)) {
  startDocumentPdfWorker(pdfWorkerDirectory);
} else {
  try {
    if (isPrintWorker) {
      const { startScreenplayPrintWorker } = await import("./chunks/print-worker-CVRQyYE-.js");
      startScreenplayPrintWorker(
        app.commandLine.getSwitchValue(printWorkerSwitch)
      );
    } else {
      await import("./application-Buoe_VPC.js").then((n) => n.a);
    }
  } catch (error) {
    if (isPrintWorker) {
      console.error("[screenplay-print] Worker startup failed", error);
      app.exit(1);
    } else {
      void recoverFromMainLoadFailure(error);
    }
  }
}
function startDocumentPdfWorker(directory) {
  app.setPath("userData", directory);
  app.setPath("sessionData", directory);
  if (process.platform === "darwin") app.setActivationPolicy("prohibited");
  void import("./chunks/pdf-worker-ATuJ9muI.js").then(({ runDocumentPdfWorker }) => runDocumentPdfWorker(directory)).catch((error) => {
    console.error("Desktop PDF worker failed to start", error);
    app.exit(1);
  });
}
async function recoverFromMainLoadFailure(error) {
  const diagnostics = formatDiagnostics(error);
  console.error("[desktop] Main application failed to load", diagnostics);
  try {
    await waitForAppReady();
    await showRecoveryDialog(diagnostics);
  } catch (recoveryError) {
    console.error("[desktop] Startup recovery failed", recoveryError);
    try {
      dialog.showErrorBox(
        "ChatCut couldn't start",
        [
          "ChatCut could not load its application.",
          "Download the latest version from chatcut.io or copy these details for support.",
          "",
          diagnostics.slice(0, 4e3)
        ].join("\n")
      );
    } catch (fallbackError) {
      console.error("[desktop] Startup fallback dialog failed", fallbackError);
    }
    app.exit(1);
  }
}
async function showRecoveryDialog(diagnostics) {
  const downloadUrl = resolveDownloadUrl();
  let notice = "";
  while (true) {
    const actions = [
      ...downloadUrl ? [{ action: "download", label: "Download latest" }] : [],
      { action: "copy", label: "Copy details" },
      { action: "quit", label: "Quit" }
    ];
    const quitIndex = actions.findIndex(({ action: action2 }) => action2 === "quit");
    const { response } = await dialog.showMessageBox({
      buttons: actions.map(({ label }) => label),
      cancelId: quitIndex,
      defaultId: 0,
      detail: [
        "ChatCut could not load its application. You can install the latest version or copy diagnostic details.",
        notice
      ].filter(Boolean).join("\n\n"),
      message: "ChatCut couldn't start",
      noLink: true,
      title: "ChatCut couldn't start",
      type: "error"
    });
    const action = actions[response]?.action ?? "quit";
    if (action === "copy") {
      clipboard.writeText(diagnostics);
      notice = "Diagnostic details copied.";
      continue;
    }
    if (action === "download" && downloadUrl) {
      try {
        await shell.openExternal(downloadUrl);
        app.exit(1);
        return;
      } catch (openError) {
        console.error("[desktop] Failed to open download page", openError);
        clipboard.writeText(downloadUrl);
        notice = "The download page could not be opened. Its URL was copied.";
        continue;
      }
    }
    app.exit(1);
    return;
  }
}
function resolveDownloadUrl() {
  const bakedBackendUrl = "https://api.chatcut.io/".trim();
  const backendUrl = bakedBackendUrl || (!app.isPackaged ? process.env["VITE_BACKEND_URL"] : "");
  const platform = downloadPlatform();
  if (!backendUrl || !platform) return null;
  try {
    const url = new URL(`desktop/download/${platform}`, backendUrl);
    if (url.username || url.password) return null;
    url.searchParams.set("src", "desktop_startup_failed");
    if (app.isPackaged ? url.protocol !== "https:" : url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
function downloadPlatform() {
  if (process.platform === "win32") return "windows";
  if (process.platform !== "darwin") return null;
  if (process.arch === "x64") return "macos-x64";
  return process.arch === "arm64" ? "macos" : null;
}
async function waitForAppReady() {
  let timeout;
  try {
    await Promise.race([
      app.whenReady(),
      new Promise((_resolve, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Electron did not become ready")),
          READY_TIMEOUT_MS
        );
      })
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
function formatDiagnostics(error) {
  let renderedError;
  try {
    renderedError = error instanceof Error ? error.stack || `${error.name}: ${error.message}` : String(error);
  } catch {
    renderedError = "[Unable to render thrown value]";
  }
  const commit = "ebaf11d7026df3a66f8f86c172e58fc931453995".trim() ? "ebaf11d7026df3a66f8f86c172e58fc931453995".trim() : "unknown";
  return [
    "ChatCut main application failed to load.",
    `Version: ${app.getVersion()}`,
    `Commit: ${commit}`,
    `Platform: ${process.platform} ${process.arch}`,
    `Electron: ${process.versions.electron ?? "unknown"}`,
    `Node: ${process.versions.node}`,
    `Time: ${(/* @__PURE__ */ new Date()).toISOString()}`,
    "",
    renderedError
  ].join("\n").slice(0, MAX_DIAGNOSTIC_LENGTH);
}
export {
  formatDiagnostics,
  recoverFromMainLoadFailure
};
