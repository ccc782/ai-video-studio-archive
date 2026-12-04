import path from "node:path";
import { createManagedModelFile, notifyModelDownloadProgress, } from "./model-file.js";
/** Installs immutable files; it owns no inference sessions or source history. */
export class ModelFiles {
    options;
    #files = new Map();
    constructor(options) {
        this.options = options;
    }
    async ensure(definitions, options = {}) {
        options.signal?.throwIfAborted();
        const files = new Set();
        for (const definition of definitions) {
            const address = path.resolve(path.join(this.options.root, definition.id, definition.version, definition.name));
            let entry = this.#files.get(address);
            if (entry &&
                ["id", "version", "name", "bytes", "sha256"].some((field) => entry.definition[field] !==
                    definition[field]))
                throw new Error(`Conflicting model definitions at ${address}`);
            if (!entry) {
                entry = {
                    definition: { ...definition },
                    file: createManagedModelFile(definition, this.options),
                };
                this.#files.set(address, entry);
            }
            files.add(entry.file);
        }
        await ensureModelFiles([...files], options.onProgress, options.signal);
    }
}
async function ensureModelFiles(files, onProgress, signal) {
    const totalBytes = files.reduce((sum, file) => sum + file.bytes, 0);
    let completedBytes = 0;
    let downloadedBytes = 0;
    let downloading = false;
    const emit = (progress) => {
        if (signal?.aborted)
            return;
        downloadedBytes = Math.max(downloadedBytes, progress.downloadedBytes);
        notifyModelDownloadProgress(onProgress, { downloadedBytes, totalBytes });
    };
    for (const file of files) {
        signal?.throwIfAborted();
        await file.ensure((progress) => {
            downloading = true;
            emit({
                downloadedBytes: completedBytes + progress.downloadedBytes,
                totalBytes,
            });
        }, signal);
        completedBytes += file.bytes;
        if (downloading)
            emit({ downloadedBytes: completedBytes, totalBytes });
    }
}
