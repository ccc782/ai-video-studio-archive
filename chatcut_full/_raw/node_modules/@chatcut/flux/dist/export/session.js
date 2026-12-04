import { renderProject } from "../project/render.js";
import { startTask } from "../task.js";
import { throwIfAborted } from "../abort.js";
/** Transport and callbacks only; C++ owns execution and resource lifetimes. */
export function createExportSession(options) {
    const ready = options.binding.execute({ command: "create" }, () => { });
    void ready.catch(() => { });
    let nextRequest = 0;
    const lifetime = new AbortController();
    let closing;
    function start(command, model, exportOptions, onProgress, onSlowExport, signal) {
        const outputFile = exportOptions.outputFile;
        const projectId = model.projectId;
        const snapshot = JSON.stringify({ model, options: exportOptions });
        const request = ++nextRequest;
        return startTask(async (signal) => {
            let slowEmitted = false;
            let cancel;
            try {
                throwIfAborted(signal);
                const owner = await ready;
                if (typeof owner !== "string")
                    throw new Error("Export owner could not be created");
                throwIfAborted(signal);
                const input = {
                    command,
                    owner,
                    id: `${owner}:${request}`,
                    ...JSON.parse(snapshot),
                };
                const work = options.binding.execute(input, (event) => {
                    if (event.kind === "model-files-required")
                        options.processing.installModels(event, signal);
                    if (event.kind !== "progress" || signal.aborted)
                        return;
                    try {
                        onProgress?.({ ...event, outputFile });
                    }
                    catch (error) {
                        console.warn("[flux] Export progress callback threw", error);
                    }
                    if (event.slowExport && !slowEmitted && command === "video") {
                        slowEmitted = true;
                        try {
                            onSlowExport?.({
                                attempt: 1,
                                exportKind: "video",
                                projectId,
                                expectedFrames: event.totalFrames,
                                exportedFrames: event.exportedFrames,
                                exportDurationSeconds: event.exportDurationSeconds,
                                slowThresholdSeconds: event.slowThresholdSeconds,
                                timeoutThresholdSeconds: event.timeoutThresholdSeconds,
                            });
                        }
                        catch (error) {
                            console.warn("[flux] Slow export callback threw", error);
                        }
                    }
                });
                cancel = () => {
                    void options.binding
                        .execute({ command: "cancel", owner, id: `${owner}:${request}` }, () => { })
                        .catch((error) => console.warn("[flux] Export cancellation delivery failed", error));
                };
                signal.addEventListener("abort", cancel, { once: true });
                if (signal.aborted)
                    cancel();
                const exported = await work;
                throwIfAborted(signal);
                return exported;
            }
            finally {
                if (cancel)
                    signal.removeEventListener("abort", cancel);
            }
        }, signal, lifetime.signal, options.processing.signal);
    }
    return {
        startAudio: ({ model, exportOptions, onProgress, onSlowExport, signal }) => start("audio", renderProject(model), exportOptions, onProgress, onSlowExport, signal),
        startVideo: ({ model, exportOptions, onProgress, onSlowExport, signal }) => start("video", renderProject(model), exportOptions, onProgress, onSlowExport, signal),
        dispose() {
            const reason = new Error("Export session is closed");
            reason.name = "AbortError";
            lifetime.abort(reason);
            return (closing ??= ready.then(async (owner) => {
                if (typeof owner !== "string")
                    throw new Error("Export owner could not be created");
                await options.binding.execute({ command: "close", owner }, () => { });
            }));
        },
    };
}
