import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path__default from "node:path";
import { S as SCREENPLAY_PDF_TIMEOUT_MS } from "./screenplay-pdf-U1rtoYAW.js";
import { a as MAX_DOCUMENT_PDF_REQUEST_BYTES, M as MAX_SCREENPLAY_PDF_REQUEST_BYTES } from "./print-pdf-worker-DrQC_b1g.js";
function printDocumentPdfWithDesktop(launcher, markdown, title, signal) {
  return printPdfWithDesktop(
    launcher,
    { markdown, title },
    MAX_DOCUMENT_PDF_REQUEST_BYTES,
    35e3,
    signal
  );
}
function printScreenplayPdfWithDesktop(launcher, screenplay, signal) {
  return printPdfWithDesktop(
    launcher,
    { screenplay },
    MAX_SCREENPLAY_PDF_REQUEST_BYTES,
    SCREENPLAY_PDF_TIMEOUT_MS + 5e3,
    signal
  );
}
async function printPdfWithDesktop(launcher, input, maxBytes, timeoutMs, signal) {
  signal?.throwIfAborted();
  const request = JSON.stringify(input);
  if (Buffer.byteLength(request) > maxBytes)
    throw new Error("The Desktop PDF worker received too much input.");
  const directory = await mkdtemp(path__default.join(tmpdir(), "chatcut-document-pdf-"));
  try {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(timeoutMs);
    const cancelled = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const env = {
      CHATCUT_DOCUMENT_PDF_DIRECTORY: directory,
      // Keep platform runtime and font environment. Project and MCP credentials
      // never cross into Chromium.
      HOME: process.env.HOME,
      USERPROFILE: process.env.USERPROFILE,
      APPDATA: process.env.APPDATA,
      LOCALAPPDATA: process.env.LOCALAPPDATA,
      ProgramData: process.env.ProgramData,
      SystemRoot: process.env.SystemRoot ?? process.env.SYSTEMROOT,
      windir: process.env.windir,
      PATH: process.env.PATH,
      LANG: process.env.LANG,
      LC_ALL: process.env.LC_ALL,
      TMPDIR: process.env.TMPDIR,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      DISPLAY: process.env.DISPLAY,
      WAYLAND_DISPLAY: process.env.WAYLAND_DISPLAY,
      XAUTHORITY: process.env.XAUTHORITY,
      DBUS_SESSION_BUS_ADDRESS: process.env.DBUS_SESSION_BUS_ADDRESS,
      XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR,
      XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
      XDG_DATA_HOME: process.env.XDG_DATA_HOME,
      XDG_DATA_DIRS: process.env.XDG_DATA_DIRS,
      XDG_CACHE_HOME: process.env.XDG_CACHE_HOME,
      FONTCONFIG_FILE: process.env.FONTCONFIG_FILE,
      FONTCONFIG_PATH: process.env.FONTCONFIG_PATH
    };
    await writeFile(path__default.join(directory, "request.json"), request, {
      signal: cancelled,
      flag: "wx",
      mode: 384
    });
    const worker = spawn(
      launcher.command,
      launcher.appDirectory ? [launcher.appDirectory] : [],
      {
        env,
        killSignal: "SIGKILL",
        signal: cancelled,
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: true
      }
    );
    let stderr = "";
    let failure;
    worker.stderr.setEncoding("utf8").on("data", (chunk) => {
      if (stderr.length < 16384)
        stderr += chunk.slice(0, 16384 - stderr.length);
    });
    const code = await new Promise((resolve) => {
      worker.once("exit", resolve);
      worker.on("error", (error) => {
        failure = error;
        if (worker.pid === void 0) resolve(null);
      });
    });
    worker.stderr.destroy();
    signal?.throwIfAborted();
    if (timeout.aborted)
      throw new Error("Desktop PDF printing timed out.", {
        cause: timeout.reason
      });
    if (failure) throw failure;
    if (code !== 0) {
      const message = await readFile(
        path__default.join(directory, "error.json"),
        "utf8"
      ).then(JSON.parse).catch(() => void 0);
      throw new Error(
        typeof message === "string" ? message : stderr.trim() || "Desktop PDF worker exited before printing."
      );
    }
    return await readFile(path__default.join(directory, "document.pdf"), {
      signal: cancelled
    });
  } finally {
    await rm(directory, { force: true, recursive: true, maxRetries: 3 }).catch(
      (error) => console.warn(
        "Could not clean up the temporary Desktop PDF directory",
        error
      )
    );
  }
}
export {
  printDocumentPdfWithDesktop,
  printScreenplayPdfWithDesktop
};
