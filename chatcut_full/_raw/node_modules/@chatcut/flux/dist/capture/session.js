import { renderProject } from "../project/render.js";
import { startTask } from "../task.js";
import { throwIfAborted } from "../abort.js";
/** Binding delivery; C++ owns the queue, snapshots, preparation and drain. */
export function createCaptureSession(options) {
    const ready = options.binding.execute({ command: "create" }, () => { });
    void ready.catch(() => { });
    let nextRequest = 0;
    const lifetime = new AbortController();
    let closing;
    return {
        capture({ model, frames, outputDir, signal }) {
            // Own the transport payload while the binding is becoming available.
            const snapshot = JSON.stringify({
                model: renderProject(model),
                options: { frames, outputDir },
            });
            const request = ++nextRequest;
            return startTask(async (signal) => {
                throwIfAborted(signal);
                const owner = await ready;
                if (typeof owner !== "string")
                    throw new Error("Capture owner could not be created");
                const input = {
                    command: "capture",
                    owner,
                    id: `${owner}:${request}`,
                    ...JSON.parse(snapshot),
                };
                throwIfAborted(signal);
                const cancel = () => {
                    void options.binding
                        .execute({ command: "cancel", owner, id: input.id }, () => { })
                        .catch((error) => console.warn("[flux] Capture cancellation delivery failed", error));
                };
                const result = options.binding.execute(input, (event) => {
                    if (event.kind === "model-files-required")
                        options.processing.installModels(event, signal);
                });
                signal.addEventListener("abort", cancel, { once: true });
                if (signal.aborted)
                    cancel();
                try {
                    const captured = await result;
                    throwIfAborted(signal);
                    return captured;
                }
                finally {
                    signal.removeEventListener("abort", cancel);
                }
            }, signal, lifetime.signal, options.processing.signal).result;
        },
        dispose() {
            const reason = new Error("Capture session is closed");
            reason.name = "AbortError";
            lifetime.abort(reason);
            return (closing ??= ready.then(async (owner) => {
                if (typeof owner !== "string")
                    throw new Error("Capture owner could not be created");
                await options.binding.execute({ command: "close", owner }, () => { });
            }));
        },
    };
}
