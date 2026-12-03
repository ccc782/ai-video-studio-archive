import { startTask } from "../task.js";
import { installModelFiles } from "../models/install.js";
import { throwIfAborted } from "../abort.js";
/** Binding delivery and model-file installation. Execution belongs to C++. */
export class ProcessingClient {
    options;
    #binding;
    get ready() {
        return this.#owner.then(() => { });
    }
    get signal() {
        return this.#lifetime.signal;
    }
    #owner;
    #nextOperation = 0;
    #lifetime = new AbortController();
    #closing;
    constructor(options) {
        this.options = options;
        this.#binding = options.binding;
        this.#owner = this.#binding.createOwner();
        void this.#owner.catch(() => { });
    }
    installModels(event, signal, onDownload) {
        installModelFiles(this.options.files, this.#binding.completeModels, event, signal, ({ downloadedBytes, totalBytes }) => onDownload?.({
            phase: "model-download",
            downloadProgress: totalBytes > 0 ? downloadedBytes / totalBytes : 0,
        }));
    }
    async #perform(id, invoke, signal, onEvent, onDownload, discard) {
        const sources = [...new Set([signal, this.#lifetime.signal])];
        const joined = sources.length > 1 ? new AbortController() : undefined;
        const forward = () => joined?.abort(sources.find((source) => source.aborted)?.reason);
        if (joined)
            for (const source of sources)
                source.addEventListener("abort", forward, { once: true });
        if (sources.some((source) => source.aborted))
            forward();
        signal = joined?.signal ?? signal;
        try {
            throwIfAborted(signal);
            const cancel = () => {
                void this.#binding
                    .cancelOperation(id)
                    .catch((error) => console.warn("[flux] Processing cancellation delivery failed", error));
            };
            const result = invoke((event) => {
                if (event.kind === "model-files-required") {
                    this.installModels(event, signal, onDownload);
                    return;
                }
                if (!signal.aborted) {
                    try {
                        onEvent?.(event);
                    }
                    catch (error) {
                        console.warn("[flux] Processing observer failed", error);
                    }
                }
            });
            signal.addEventListener("abort", cancel, { once: true });
            if (signal.aborted)
                cancel();
            try {
                const value = await result;
                if (signal.aborted)
                    await discard?.(value);
                throwIfAborted(signal);
                return value;
            }
            catch (error) {
                throwIfAborted(signal);
                throw error;
            }
            finally {
                signal.removeEventListener("abort", cancel);
            }
        }
        finally {
            for (const source of sources)
                source.removeEventListener("abort", forward);
        }
    }
    prepare(model, options = {}) {
        const snapshot = JSON.parse(JSON.stringify(model));
        return startTask(async (signal) => {
            const owner = await this.#owner;
            const id = `${owner}:${++this.#nextOperation}`;
            return this.#perform(id, (event) => this.#binding.prepare({
                id,
                owner,
                model: snapshot,
                preview: true,
            }, event), signal, (event) => {
                if (event.kind === "task-progress")
                    options.onProgress?.({ phase: "processing", ...event });
            }, options.onProgress);
        }, options.signal, this.#lifetime.signal);
    }
    start(request, options = {}) {
        const snapshot = JSON.parse(JSON.stringify(request));
        return startTask((signal) => this.run(snapshot, { ...options, signal }), options.signal, this.#lifetime.signal);
    }
    async run(request, options = {}) {
        const signal = options.signal ?? this.#lifetime.signal;
        const owner = await this.#owner;
        const id = `${owner}:${++this.#nextOperation}`;
        const result = await this.#perform(id, (onEvent) => this.#binding.run({
            id,
            owner,
            request,
            options: {
                ranges: options.ranges,
                regenerate: options.regenerate,
                priority: options.priority,
            },
        }, onEvent), signal, (event) => {
            if (event.kind === "task-progress" || event.kind === "task-completed")
                options.onProgress?.({
                    phase: "processing",
                    completed: event.kind === "task-completed",
                    inferencePerformed: event.inferencePerformed,
                    taskId: event.taskId,
                    sourceTimestamp: event.sourceTimestamp,
                    processedFrames: event.processedFrames,
                    totalFrames: event.totalFrames,
                });
        }, options.onProgress);
        throwIfAborted(signal);
        return result;
    }
    async readResult(request, options = {}) {
        const signal = options.signal ?? this.#lifetime.signal;
        const owner = await this.#owner;
        const id = `${owner}:${++this.#nextOperation}`;
        const result = await this.#perform(id, (onEvent) => this.#binding.acquireResult({
            id,
            owner,
            request: request,
        }, onEvent), signal, (event) => {
            if (event.kind === "task-progress")
                options.onProgress?.({ phase: "processing", ...event });
        }, options.onProgress);
        throwIfAborted(signal);
        return result;
    }
    async syncModel(model, onScope = () => { }) {
        const owner = await this.#owner;
        const id = `${owner}:${++this.#nextOperation}`;
        return this.#perform(id, (onEvent) => this.#binding.syncModel({
            id,
            owner,
            model,
        }, onEvent), this.#lifetime.signal, (event) => {
            if (event.kind === "scope-state")
                onScope(event.scope);
        });
    }
    async clearProject() {
        return this.#binding.clearProject(await this.#owner);
    }
    async cancelConsumer(consumerItemId) {
        return this.#binding.cancelConsumer({
            owner: await this.#owner,
            consumerItemId,
        });
    }
    async retryConsumer(consumerItemId) {
        return this.#binding.retryConsumer({
            owner: await this.#owner,
            consumerItemId,
        });
    }
    async readAppearance(projectId, consumerItemId, timestamp, preparationKey) {
        return this.#binding.readAppearance({
            owner: await this.#owner,
            projectId,
            consumerItemId,
            timestamp,
            preparationKey,
        });
    }
    resolveProcessingRequirements(...args) {
        return this.#binding.resolveProcessingRequirements(...args);
    }
    readCachedResult(...args) {
        return this.#binding.readResult(...args);
    }
    retainResult(...args) {
        return this.#binding.retainResult(...args);
    }
    discardResult(...args) {
        return this.#binding.discardResult(...args);
    }
    dispose() {
        const reason = new Error("Processing client closed");
        reason.name = "AbortError";
        this.#lifetime.abort(reason);
        return (this.#closing ??= this.#owner.then((owner) => this.#binding.closeOwner(owner)));
    }
}
