import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { win32 } from "node:path";
import { setTimeout } from "node:timers/promises";
const GRACE_MS = 1500;
const KILL_WAIT_MS = 500;
const POLL_MS = 25;
const stops = /* @__PURE__ */ new WeakMap();
function exited(child) {
  return child.exitCode !== null || child.signalCode !== null;
}
const execute = promisify(execFile);
async function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    const code = error.code;
    if (code === "ESRCH") return false;
    if (process.platform !== "darwin" || code !== "EPERM") throw error;
    try {
      await execute("/usr/bin/pgrep", ["-g", String(pid)], { timeout: 500 });
    } catch (queryError) {
      if (queryError.code === 1) return false;
      throw new AggregateError(
        [error, queryError],
        "Could not inspect the child process group"
      );
    }
    if (signal === 0) return true;
    throw error;
  }
}
async function waitUntilGone(alive, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (await alive()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return false;
    await setTimeout(Math.min(POLL_MS, remaining));
  }
  return true;
}
function stopChildProcess(child) {
  const pending = stops.get(child);
  if (pending) return pending;
  const stopped = stopTree(child).catch((error) => {
    stops.delete(child);
    throw error;
  });
  stops.set(child, stopped);
  return stopped;
}
async function stopTree(child) {
  const pid = child.pid;
  if (pid === void 0) return;
  if (!Number.isSafeInteger(pid) || pid <= 1 || pid === process.pid)
    throw new Error("Refusing to stop an unsafe child process id.");
  if (process.platform === "win32") {
    if (exited(child)) return;
    await new Promise((resolve, reject) => {
      const killer = spawn(
        win32.join(
          process.env.SystemRoot ?? "C:\\Windows",
          "System32",
          "taskkill.exe"
        ),
        ["/pid", String(pid), "/t", "/f"],
        {
          stdio: "ignore",
          windowsHide: true,
          timeout: GRACE_MS + KILL_WAIT_MS
        }
      );
      killer.once("error", reject);
      killer.once("close", (code) => {
        if (code === 0 || code === 128 && exited(child)) resolve();
        else reject(new Error(`Child taskkill exited with code ${code}.`));
      });
    });
    if (!await waitUntilGone(() => !exited(child), KILL_WAIT_MS))
      throw new Error("The child process did not exit after taskkill.");
    return;
  }
  if (!await signalGroup(pid, "SIGTERM")) return;
  const groupExists = () => signalGroup(pid, 0);
  if (await waitUntilGone(groupExists, GRACE_MS)) return;
  if (!await signalGroup(pid, "SIGKILL")) return;
  if (!await waitUntilGone(groupExists, KILL_WAIT_MS))
    throw new Error("The child process group did not exit after SIGKILL.");
}
export {
  stopChildProcess as s
};
