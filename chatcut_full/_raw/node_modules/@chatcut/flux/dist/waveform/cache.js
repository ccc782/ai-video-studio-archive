import { parseWaveformPeaks, selectWaveformPeakLevel, } from "./peaks.js";
export class WaveformCache {
    waveform;
    options;
    demands = new Map();
    selected = new Map();
    peaks = new Map();
    pending = new Map();
    failedUntil = new Map();
    listeners = new Set();
    maxSources;
    maxBytes;
    maxConcurrentRequests;
    retryDelayMs;
    updateQueued = false;
    dispatchQueued = false;
    notificationQueued = false;
    disposed = false;
    tasks = new Map();
    constructor(waveform, options = {}) {
        this.waveform = waveform;
        this.options = options;
        this.maxSources = options.maxSources ?? 128;
        this.maxBytes = options.maxBytes ?? 50 * 1024 * 1024;
        this.maxConcurrentRequests = options.maxConcurrentRequests ?? 8;
        this.retryDelayMs = options.retryDelayMs ?? 15_000;
        for (const value of [
            this.maxSources,
            this.maxBytes,
            this.maxConcurrentRequests,
            this.retryDelayMs,
        ]) {
            if (!Number.isSafeInteger(value) || value <= 0)
                throw new Error("Waveform cache limits must be positive integers");
        }
        if (this.maxBytes < this.maxSources * 256)
            throw new Error("Waveform cache budget must fit at least 256 bytes per source");
    }
    assertActive() {
        if (this.disposed)
            throw new Error("Waveform cache is disposed");
    }
    subscribe(listener) {
        this.assertActive();
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    setRequests(owner, requests) {
        this.assertActive();
        const next = new Map();
        for (const request of requests) {
            if (!request.sourcePath)
                throw new Error("Invalid waveform request");
            next.set(waveformKey(request), request);
        }
        const previous = this.demands.get(owner);
        if (next.size === (previous?.size ?? 0) &&
            [...next].every(([key, request]) => previous?.get(key)?.sourcePath === request.sourcePath))
            return;
        if (next.size)
            this.demands.set(owner, next);
        else
            this.demands.delete(owner);
        if (this.updateQueued)
            return;
        this.updateQueued = true;
        queueMicrotask(() => {
            this.updateQueued = false;
            if (this.disposed)
                return;
            const all = new Map();
            for (const demand of this.demands.values())
                for (const entry of demand)
                    all.set(...entry);
            this.selected = new Map([...all]
                .sort(([a], [b]) => a.localeCompare(b))
                .slice(0, this.maxSources));
            for (const [key, request] of this.pending) {
                if (!this.selected.has(key)) {
                    this.pending.delete(key);
                    this.cancel(request);
                }
            }
            for (const key of this.failedUntil.keys())
                if (!this.selected.has(key))
                    this.failedUntil.delete(key);
            let count = this.selected.size;
            for (const key of this.peaks.keys())
                if (!this.selected.has(key))
                    count++;
            for (const key of this.peaks.keys()) {
                if (count <= this.maxSources)
                    break;
                if (this.selected.has(key))
                    continue;
                this.peaks.delete(key);
                count--;
            }
            this.scheduleDispatch();
            this.notify();
        });
    }
    get(request, visualWidth) {
        this.assertActive();
        const key = waveformKey(request);
        const retryAt = this.failedUntil.get(key);
        if (retryAt !== undefined &&
            retryAt <= Date.now() &&
            this.selected.has(key)) {
            this.failedUntil.delete(key);
            this.scheduleDispatch();
        }
        const waveform = this.peaks.get(key);
        if (!waveform)
            return undefined;
        this.peaks.delete(key);
        this.peaks.set(key, waveform);
        return selectWaveformPeakLevel(waveform, visualWidth);
    }
    clear() {
        for (const request of this.pending.values())
            this.cancel(request);
        this.pending.clear();
        this.demands.clear();
        this.selected.clear();
        this.failedUntil.clear();
        this.peaks.clear();
    }
    dispose() {
        if (this.disposed)
            return;
        this.clear();
        this.disposed = true;
        this.listeners.clear();
    }
    cancel(request) {
        this.tasks.get(request)?.cancel();
        this.tasks.delete(request);
    }
    notify() {
        if (this.notificationQueued)
            return;
        this.notificationQueued = true;
        queueMicrotask(() => {
            this.notificationQueued = false;
            if (!this.disposed)
                for (const listener of this.listeners)
                    listener();
        });
    }
    scheduleDispatch() {
        if (this.dispatchQueued)
            return;
        this.dispatchQueued = true;
        queueMicrotask(() => {
            this.dispatchQueued = false;
            if (this.disposed)
                return;
            for (const [key, selected] of this.selected) {
                if (this.pending.size >= this.maxConcurrentRequests)
                    break;
                if (this.peaks.has(key) ||
                    this.pending.has(key) ||
                    (this.failedUntil.get(key) ?? 0) > Date.now())
                    continue;
                const request = {
                    ...selected,
                    assetId: key,
                };
                this.pending.set(key, request);
                const task = this.waveform.start(request);
                this.tasks.set(request, task);
                void task.result
                    .then((bytes) => this.accept(request, bytes))
                    .catch((error) => this.fail(request, error))
                    .finally(() => this.tasks.delete(request));
            }
        });
    }
    trim() {
        let bytes = 0;
        for (const waveform of this.peaks.values())
            for (const level of waveform.levels)
                bytes += level.peaks.byteLength;
        for (const [key, waveform] of this.peaks) {
            if (bytes <= this.maxBytes)
                return;
            if (this.selected.has(key))
                continue;
            this.peaks.delete(key);
            for (const level of waveform.levels)
                bytes -= level.peaks.byteLength;
        }
        // Reduce display resolution only when visible sources exceed the budget.
        while (bytes > this.maxBytes) {
            let largest;
            for (const waveform of this.peaks.values()) {
                if (waveform.levels.length > 1 &&
                    (!largest ||
                        waveform.levels[0].peaks.byteLength >
                            largest.levels[0].peaks.byteLength))
                    largest = waveform;
            }
            if (!largest)
                break;
            bytes -= largest.levels.shift().peaks.byteLength;
        }
    }
    fail(request, error) {
        if (this.pending.get(request.assetId) !== request)
            return;
        this.pending.delete(request.assetId);
        this.failedUntil.set(request.assetId, Date.now() + this.retryDelayMs);
        this.scheduleDispatch();
        this.options.onError?.(error);
    }
    accept(request, bytes) {
        if (this.pending.get(request.assetId) !== request)
            return;
        try {
            const peaks = parseWaveformPeaks(bytes, this.maxBytes);
            this.peaks.set(request.assetId, peaks);
            this.trim();
            this.pending.delete(request.assetId);
            this.failedUntil.delete(request.assetId);
            this.scheduleDispatch();
            this.notify();
        }
        catch (error) {
            this.fail(request, error);
        }
    }
}
function waveformKey(request) {
    // Peaks are always generated at the native default; keep the key stable.
    return JSON.stringify([request.contentSha256 ?? request.sourcePath, 256]);
}
