import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { HostClientError } from "../../../bindings/client-error.js";
export async function prepareHeadlessApplication() {
    const { app } = await import("electron");
    app.commandLine.appendSwitch("headless");
    app.commandLine.appendSwitch("enable-gpu");
    app.commandLine.appendSwitch("disable-renderer-backgrounding");
    app.commandLine.appendSwitch("disable-background-timer-throttling");
    if (process.platform === "linux" && !process.env.DISPLAY)
        app.commandLine.appendSwitch("ozone-platform", "headless");
    if (process.platform === "darwin")
        app.setActivationPolicy("prohibited");
    const profile = process.env.FLUX_HEADLESS_PROFILE;
    if (!profile)
        throw new Error("FLUX_HEADLESS_PROFILE is required for the headless browser host");
    app.setPath("userData", profile);
    app.on("window-all-closed", () => { });
}
export async function launchHeadlessCli(args, artifactsDir, signal) {
    const manifest = JSON.parse(await readFile(join(artifactsDir, "browser-host.json"), "utf8"));
    const executable = join(artifactsDir, manifest.executable);
    const { mkdtemp, rm } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const profile = await mkdtemp(join(tmpdir(), "flux-headless-"));
    try {
        signal.throwIfAborted();
        const env = {
            ...process.env,
            FLUX_ARTIFACTS_DIR: artifactsDir,
            FLUX_HEADLESS_PROFILE: profile,
        };
        delete env.ELECTRON_RUN_AS_NODE;
        const child = spawn(executable, [fileURLToPath(new URL("./main.js", import.meta.url)), ...args], {
            stdio: ["pipe", "pipe", "inherit"],
            detached: true,
            windowsHide: true,
            env,
        });
        let line = "";
        let replied = false;
        child.stdout.setEncoding("utf8");
        child.stdout.on("data", (chunk) => {
            process.stdout.write(chunk);
            line += chunk;
            let end;
            while ((end = line.indexOf("\n")) >= 0) {
                const completed = line.slice(0, end);
                line = line.slice(end + 1);
                try {
                    const result = JSON.parse(completed);
                    if (typeof result.ok === "boolean")
                        replied = true;
                }
                catch {
                    // Chromium diagnostics can precede the command result.
                }
            }
        });
        const cancel = () => {
            if (child.stdin.writable)
                child.stdin.end("cancel\n");
        };
        child.stdin.on("error", () => {
            // Process failure is reported through the child's close event.
        });
        signal.addEventListener("abort", cancel, { once: true });
        try {
            if (signal.aborted)
                cancel();
            return await new Promise((resolve, reject) => {
                child.once("error", reject);
                child.once("close", (code, exitSignal) => {
                    if (!replied)
                        reject(new HostClientError("host-exited", "Headless browser exited before returning a command result", { exitCode: code, signal: exitSignal }));
                    else
                        resolve(code ?? (exitSignal ? 130 : 1));
                });
            });
        }
        finally {
            signal.removeEventListener("abort", cancel);
        }
    }
    finally {
        await rm(profile, { recursive: true, force: true });
    }
}
