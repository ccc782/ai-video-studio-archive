import { unwatchFile, watchFile } from "node:fs";
import { readSourceFileState } from "./source-file.js";
const nodeWatchAdapter = {
    unwatch: (path, listener) => unwatchFile(path, listener),
    watch: (path, intervalMs, listener) => watchFile(path, { interval: intervalMs, persistent: false }, listener),
};
export class SourceFileWatcher {
    #adapter;
    #getPath;
    #getState;
    #intervalMs;
    #onChange;
    #sourceIds = new Set();
    #paths = new Map();
    #watched = new Map();
    constructor(options) {
        this.#adapter = options.adapter ?? nodeWatchAdapter;
        this.#getPath = options.getPath;
        this.#getState = options.getState ?? readSourceFileState;
        this.#intervalMs = options.intervalMs ?? 5_000;
        this.#onChange = options.onChange;
    }
    setSourceIds(sourceIds) {
        this.#sourceIds = new Set(sourceIds.filter((id) => id.length > 0));
        for (const id of this.#paths.keys()) {
            if (!this.#sourceIds.has(id))
                this.#stop(id);
        }
        for (const id of this.#sourceIds)
            this.refresh(id);
    }
    refresh(sourceId) {
        const path = this.#sourceIds.has(sourceId)
            ? this.#getPath(sourceId)
            : undefined;
        if (!path) {
            this.#stop(sourceId);
            return;
        }
        if (this.#paths.get(sourceId) === path)
            return;
        this.#stop(sourceId);
        this.#paths.set(sourceId, path);
        let watched = this.#watched.get(path);
        if (!watched) {
            const entry = {
                listener: () => this.#handleChange(path, entry),
                sourceIds: new Set([sourceId]),
                state: this.#getState(path),
            };
            this.#watched.set(path, entry);
            this.#adapter.watch(path, this.#intervalMs, entry.listener);
            watched = entry;
        }
        watched.sourceIds.add(sourceId);
    }
    remove(sourceId) {
        this.#stop(sourceId);
    }
    dispose() {
        this.#sourceIds.clear();
        for (const id of this.#paths.keys())
            this.#stop(id);
    }
    #handleChange(path, watched) {
        if (this.#watched.get(path) !== watched)
            return;
        const state = this.#getState(path);
        const previous = watched.state;
        if (state.kind === previous.kind &&
            (state.kind !== "ready" ||
                (previous.kind === "ready" && state.version === previous.version))) {
            return;
        }
        watched.state = state;
        for (const sourceId of [...watched.sourceIds]) {
            if (this.#watched.get(path) !== watched)
                return;
            if (this.#paths.get(sourceId) === path) {
                this.#onChange({ sourceId, path, previous, state });
            }
        }
    }
    #stop(sourceId) {
        const path = this.#paths.get(sourceId);
        if (path === undefined)
            return;
        this.#paths.delete(sourceId);
        const watched = this.#watched.get(path);
        if (!watched)
            return;
        watched.sourceIds.delete(sourceId);
        if (watched.sourceIds.size)
            return;
        this.#watched.delete(path);
        this.#adapter.unwatch(path, watched.listener);
    }
}
