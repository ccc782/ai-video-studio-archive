import { lowerBound } from "../lower-bound.js";
import { convertNumberToMicroseconds } from "../time.js";
import { limitThumbnailTimestamps } from "./timestamps.js";
export class ThumbnailCache {
    thumbnail;
    options;
    contentIdentities = new Map();
    contentIdentityBytes = 0;
    listeners = new Set();
    displayedThumbnailKeys = new Map();
    thumbnails = new Map();
    thumbnailDemands = new Map();
    selectedThumbnails = new Map();
    failedThumbnails = new Map();
    indexes = new Map();
    heights = new Map();
    thumbnailUpdateQueued = false;
    thumbnailDispatchQueued = false;
    pendingThumbnails = new Set();
    thumbnailRequests = new Map();
    motionGraphicPreviewing = false;
    tasks = new Map();
    disposed = false;
    notificationQueued = false;
    maxImages;
    maxBytes;
    maxConcurrentRequests;
    maxFramesPerRequest;
    retryDelayMs;
    constructor(thumbnail, options = {}) {
        this.thumbnail = thumbnail;
        this.options = options;
        this.maxImages = options.maxImages ?? 512;
        this.maxBytes = options.maxBytes ?? 64 * 1024 * 1024;
        this.maxConcurrentRequests = options.maxConcurrentRequests ?? 8;
        this.maxFramesPerRequest = options.maxFramesPerRequest ?? 8;
        this.retryDelayMs = options.retryDelayMs ?? 15_000;
        for (const value of [
            this.maxImages,
            this.maxBytes,
            this.maxConcurrentRequests,
            this.maxFramesPerRequest,
            this.retryDelayMs,
        ]) {
            if (!Number.isSafeInteger(value) || value <= 0)
                throw new Error("Thumbnail cache limits must be positive integers");
        }
        if (this.maxBytes < 4)
            throw new Error("Thumbnail cache must fit at least one pixel");
    }
    assertActive() {
        if (this.disposed)
            throw new Error("Thumbnail cache is disposed");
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
    setMotionGraphicPreviewing(active) {
        this.assertActive();
        if (this.motionGraphicPreviewing === active)
            return;
        this.motionGraphicPreviewing = active;
        this.scheduleThumbnailUpdate();
        this.notify();
    }
    subscribe(listener) {
        this.assertActive();
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    dispose() {
        if (this.disposed)
            return;
        this.clear();
        this.disposed = true;
        this.listeners.clear();
    }
    clear() {
        this.contentIdentities.clear();
        this.contentIdentityBytes = 0;
        for (const task of this.tasks.values())
            task.cancel();
        this.tasks.clear();
        this.thumbnailRequests.clear();
        this.thumbnailDemands.clear();
        this.selectedThumbnails.clear();
        this.failedThumbnails.clear();
        this.pendingThumbnails.clear();
        this.displayedThumbnailKeys.clear();
        // Published bitmaps may still be drawn by components during cleanup.
        this.thumbnails.clear();
        this.indexes.clear();
        this.heights.clear();
        this.motionGraphicPreviewing = false;
    }
    refreshScript(path) {
        this.assertActive();
        const matches = (request) => (request.kind === "motion-graphic" ||
            request.kind === "pixel-effect" ||
            request.kind === "pixel-transition") &&
            "path" in request &&
            request.path === path;
        for (const request of this.thumbnailRequests.values()) {
            if (!matches(request))
                continue;
            this.clearThumbnailRequest(request);
            this.tasks.get(request.requestId)?.cancel();
        }
        for (const [key, cached] of this.thumbnails) {
            if (matches(cached.request))
                this.removeThumbnail(key);
        }
        for (const [key, request] of this.selectedThumbnails) {
            if (matches(request))
                this.failedThumbnails.delete(key);
        }
        for (const [key, displayed] of this.displayedThumbnailKeys) {
            if (!this.thumbnails.has(displayed))
                this.displayedThumbnailKeys.delete(key);
        }
        this.scheduleThumbnailUpdate();
    }
    setRequests(owner, requests) {
        this.assertActive();
        const demand = new Map();
        for (const request of requests) {
            for (const timestamp of request.timestamps) {
                const frame = { ...request, timestamps: [timestamp] };
                if (!isValidThumbnailRequest(frame))
                    throw new Error("Invalid thumbnail request");
                demand.set(this.requestThumbnailKey(frame), frame);
            }
        }
        const previous = this.thumbnailDemands.get(owner);
        if (demand.size === (previous?.size ?? 0) &&
            [...demand].every(([key, request]) => {
                const old = previous?.get(key);
                return (old?.assetId === request.assetId &&
                    (!("path" in request) || ("path" in old && old.path === request.path)));
            }))
            return;
        if (demand.size)
            this.thumbnailDemands.set(owner, demand);
        else
            this.thumbnailDemands.delete(owner);
        this.scheduleThumbnailUpdate();
    }
    get(request, options = {}) {
        this.assertActive();
        if (!isValidThumbnailRequest(request))
            return undefined;
        const timestamp = request.timestamps[0];
        const height = Math.round(request.height);
        const assetId = this.getRequestAssetId(request);
        const key = this.thumbnailKey(assetId, height, timestamp);
        const displayKey = this.thumbnailKey(request.assetId, height, timestamp);
        const displayedKey = this.displayedThumbnailKeys.get(displayKey);
        if (request.kind === "motion-graphic" && this.motionGraphicPreviewing) {
            const displayed = displayedKey
                ? this.thumbnails.get(displayedKey)
                : undefined;
            return displayed &&
                inSourceRange(displayed.request.timestamps[0], options)
                ? displayed.bitmap
                : undefined;
        }
        const retryAt = this.failedThumbnails.get(key);
        if (retryAt !== undefined &&
            retryAt > 0 &&
            retryAt <= Date.now() &&
            this.selectedThumbnails.has(key)) {
            this.failedThumbnails.delete(key);
            this.scheduleThumbnailDispatch();
        }
        let foundKey = this.thumbnails.has(key) && inSourceRange(timestamp, options)
            ? key
            : undefined;
        if (!foundKey && !options.exact) {
            foundKey = this.nearestThumbnailKey(assetId, height, timestamp, options);
            if (!foundKey) {
                let distance = Infinity;
                for (const available of this.heights.get(assetId) ?? []) {
                    if (available === height)
                        continue;
                    const next = Math.abs(Math.log(available / height));
                    if (next >= distance)
                        continue;
                    const candidate = this.nearestThumbnailKey(assetId, available, timestamp, options);
                    if (candidate) {
                        foundKey = candidate;
                        distance = next;
                    }
                }
            }
            if (!foundKey && displayedKey) {
                const displayed = this.thumbnails.get(displayedKey);
                if (displayed &&
                    inSourceRange(displayed.request.timestamps[0], options))
                    foundKey = displayedKey;
            }
        }
        const cached = foundKey ? this.thumbnails.get(foundKey) : undefined;
        if (!cached || !foundKey)
            return undefined;
        this.thumbnails.delete(foundKey);
        this.thumbnails.set(foundKey, cached);
        this.displayedThumbnailKeys.set(displayKey, foundKey);
        return cached.bitmap;
    }
    nearestThumbnailKey(assetId, height, timestamp, options) {
        const timestamps = this.indexes.get(`${assetId}:${height}`);
        if (!timestamps?.length)
            return undefined;
        const range = options.sourceRange;
        const first = range ? lowerBound(timestamps, range.start) : 0;
        const end = range ? lowerBound(timestamps, range.end) : timestamps.length;
        if (first >= end)
            return undefined;
        const at = Math.max(first, Math.min(end - 1, lowerBound(timestamps, timestamp)));
        const left = timestamps[Math.max(first, at - 1)];
        const right = timestamps[at];
        const nearest = Math.abs(timestamp - left) <= Math.abs(right - timestamp) ? left : right;
        return this.thumbnailKey(assetId, height, nearest);
    }
    requestThumbnailKey(request) {
        return this.thumbnailKey(this.getRequestAssetId(request), Math.round(request.height), request.timestamps[0]);
    }
    scheduleThumbnailUpdate() {
        if (this.thumbnailUpdateQueued)
            return;
        this.thumbnailUpdateQueued = true;
        queueMicrotask(() => {
            this.thumbnailUpdateQueued = false;
            this.updateThumbnailSelection();
        });
    }
    updateThumbnailSelection() {
        const groups = new Map();
        const selected = new Map();
        let bytes = 0;
        let count = 0;
        const displayKeys = new Set();
        for (const demand of this.thumbnailDemands.values()) {
            for (const request of demand.values()) {
                const height = Math.round(request.height);
                const displayKey = this.thumbnailKey(request.assetId, height, request.timestamps[0]);
                displayKeys.add(displayKey);
                if (request.kind === "motion-graphic" && this.motionGraphicPreviewing) {
                    const key = this.displayedThumbnailKeys.get(displayKey);
                    const cached = key ? this.thumbnails.get(key) : undefined;
                    // Keep the displayed revision within the budget while generation pauses.
                    if (key && cached && !selected.has(key)) {
                        selected.set(key, cached.request);
                        count++;
                        bytes += cached.bitmap.width * cached.bitmap.height * 4;
                    }
                    continue;
                }
                const assetId = this.getRequestAssetId(request);
                const groupKey = `${assetId}:${height}`;
                let group = groups.get(groupKey);
                if (!group)
                    groups.set(groupKey, (group = new Map()));
                group.set(request.timestamps[0], { ...request, assetId, height });
            }
        }
        for (const key of this.displayedThumbnailKeys.keys()) {
            if (!displayKeys.has(key))
                this.displayedThumbnailKeys.delete(key);
        }
        const allocations = [...groups.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, requests]) => ({
            requests,
            count: 0,
            bytes: thumbnailReservationBytes(requests.values().next().value, this.maxBytes),
        }));
        // Give each visible source a frame before assigning additional samples.
        let added = true;
        while (added && count < this.maxImages) {
            added = false;
            for (const group of allocations) {
                if (count >= this.maxImages)
                    break;
                if (group.count >= group.requests.size ||
                    bytes + group.bytes > this.maxBytes)
                    continue;
                group.count++;
                count++;
                bytes += group.bytes;
                added = true;
            }
        }
        for (const group of allocations) {
            const timestamps = limitThumbnailTimestamps([...group.requests.keys()].map(convertNumberToMicroseconds), group.count);
            for (const timestamp of timestamps) {
                const request = group.requests.get(timestamp);
                selected.set(this.thumbnailKey(request.assetId, request.height, timestamp), request);
            }
        }
        this.selectedThumbnails = selected;
        for (const key of this.failedThumbnails.keys()) {
            if (!selected.has(key))
                this.failedThumbnails.delete(key);
        }
        for (const request of this.thumbnailRequests.values()) {
            if (request.timestamps.some((timestamp) => selected.has(this.thumbnailKey(request.assetId, request.height, timestamp))))
                continue;
            this.clearThumbnailRequest(request);
            this.tasks.get(request.requestId)?.cancel();
        }
        // Selected entries include reservations for images that have not arrived yet.
        let retainedCount = count;
        let retainedBytes = bytes;
        for (const [key, cached] of this.thumbnails) {
            if (selected.has(key))
                continue;
            retainedCount++;
            retainedBytes += cached.bitmap.width * cached.bitmap.height * 4;
        }
        for (const [key, cached] of this.thumbnails) {
            if (retainedCount <= this.maxImages && retainedBytes <= this.maxBytes)
                break;
            if (selected.has(key))
                continue;
            this.removeThumbnail(key);
            retainedCount--;
            retainedBytes -= cached.bitmap.width * cached.bitmap.height * 4;
            // Published images may still be used by a component's drawing effect.
        }
        this.scheduleThumbnailDispatch();
        this.notify();
    }
    scheduleThumbnailDispatch() {
        if (this.thumbnailDispatchQueued)
            return;
        this.thumbnailDispatchQueued = true;
        queueMicrotask(() => {
            this.thumbnailDispatchQueued = false;
            if (this.disposed)
                return;
            const batches = new Map();
            for (const [key, request] of this.selectedThumbnails) {
                if (this.thumbnails.has(key) ||
                    this.pendingThumbnails.has(key) ||
                    (this.failedThumbnails.get(key) ?? 0) > Date.now())
                    continue;
                const batchKey = `${request.assetId}:${request.height}`;
                let batch = batches.get(batchKey);
                if (!batch) {
                    if (this.thumbnailRequests.size + batches.size >=
                        this.maxConcurrentRequests)
                        continue;
                    batch = {
                        ...request,
                        requestId: crypto.randomUUID(),
                        timestamps: [],
                    };
                    batches.set(batchKey, batch);
                }
                const singleRetry = this.failedThumbnails.get(key) === 0;
                if (batch.timestamps.length >=
                    (singleRetry ? 1 : this.maxFramesPerRequest))
                    continue;
                if (batch.timestamps.some((timestamp) => this.failedThumbnails.get(this.thumbnailKey(batch.assetId, batch.height, timestamp)) === 0))
                    continue;
                this.pendingThumbnails.add(key);
                batch.timestamps.push(request.timestamps[0]);
            }
            for (const batch of batches.values())
                this.dispatchThumbnailRequest(batch);
        });
    }
    removeThumbnail(key) {
        const entry = this.thumbnails.get(key);
        if (!entry)
            return;
        this.thumbnails.delete(key);
        const groupKey = `${entry.request.assetId}:${entry.request.height}`;
        const timestamps = this.indexes.get(groupKey);
        if (!timestamps)
            return;
        const at = lowerBound(timestamps, entry.request.timestamps[0]);
        timestamps.splice(at, 1);
        if (!timestamps.length) {
            this.indexes.delete(groupKey);
            const heights = this.heights.get(entry.request.assetId);
            heights?.delete(entry.request.height);
            if (!heights?.size)
                this.heights.delete(entry.request.assetId);
        }
    }
    clearThumbnailRequest(request, failed = false) {
        if (this.thumbnailRequests.get(request.requestId) !== request)
            return;
        this.thumbnailRequests.delete(request.requestId);
        this.tasks.get(request.requestId)?.cancel();
        this.tasks.delete(request.requestId);
        for (const timestamp of request.timestamps) {
            const key = this.thumbnailKey(request.assetId, request.height, timestamp);
            this.pendingThumbnails.delete(key);
            if (failed && this.selectedThumbnails.has(key)) {
                this.failedThumbnails.set(key, this.failedThumbnails.get(key) === 0
                    ? Date.now() + this.retryDelayMs
                    : 0);
            }
        }
        this.scheduleThumbnailDispatch();
    }
    async onThumbnailFrame(request, frame) {
        if (this.thumbnailRequests.get(request.requestId) !== request)
            return;
        const { timestamp, bytes } = frame;
        if (!request.timestamps.includes(timestamp))
            return;
        const key = this.thumbnailKey(request.assetId, request.height, timestamp);
        try {
            if (this.selectedThumbnails.has(key)) {
                const blob = new Blob([Uint8Array.from(bytes).buffer], {
                    type: "image/png",
                });
                const maxPixels = thumbnailReservationBytes(request, this.maxBytes) / 4;
                const png = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
                let bitmap = await createImageBitmap(blob, bytes.byteLength >= 24
                    ? thumbnailDecodeSize(png.getUint32(16), png.getUint32(20), maxPixels)
                    : undefined);
                if (bitmap.width * bitmap.height > maxPixels) {
                    const original = bitmap;
                    try {
                        bitmap = await createImageBitmap(original, thumbnailDecodeSize(original.width, original.height, maxPixels));
                    }
                    finally {
                        original.close();
                    }
                }
                if (this.thumbnailRequests.get(request.requestId) !== request ||
                    !this.selectedThumbnails.has(key)) {
                    bitmap.close();
                }
                else {
                    const groupKey = `${request.assetId}:${request.height}`;
                    const timestamps = this.indexes.get(groupKey) ?? [];
                    if (!this.thumbnails.has(key))
                        timestamps.splice(lowerBound(timestamps, timestamp), 0, timestamp);
                    this.indexes.set(groupKey, timestamps);
                    let heights = this.heights.get(request.assetId);
                    if (!heights)
                        this.heights.set(request.assetId, (heights = new Set()));
                    heights.add(request.height);
                    this.failedThumbnails.delete(key);
                    this.thumbnails.set(key, {
                        bitmap,
                        request: { ...request, timestamps: [timestamp] },
                    });
                    this.notify();
                }
            }
            if (this.thumbnailRequests.get(request.requestId) !== request)
                return;
            this.pendingThumbnails.delete(key);
            request.timestamps = request.timestamps.filter((pendingTimestamp) => pendingTimestamp !== timestamp);
            if (request.timestamps.length === 0)
                this.thumbnailRequests.delete(request.requestId);
            this.scheduleThumbnailDispatch();
        }
        catch (error) {
            this.clearThumbnailRequest(request, true);
            this.options.onError?.(error);
        }
    }
    dispatchThumbnailRequest(batch) {
        this.thumbnailRequests.set(batch.requestId, batch);
        const task = this.thumbnail.start(batch, {
            onFrame: (frame) => {
                void this.onThumbnailFrame(batch, frame);
            },
        });
        this.tasks.set(batch.requestId, task);
        void task.result
            .catch((error) => {
            if (this.thumbnailRequests.get(batch.requestId) !== batch)
                return;
            this.clearThumbnailRequest(batch, true);
            this.options.onError?.(error);
        })
            .finally(() => this.tasks.delete(batch.requestId));
    }
    getRequestAssetId(request) {
        if (request.kind === "gif" ||
            request.kind === "image" ||
            request.kind === "video") {
            return `${request.kind}:${request.contentSha256 ?? request.path}`;
        }
        const { assetId, requestId, height, timestamps, ...content } = request;
        const serialized = JSON.stringify(content);
        const key = `${request.kind}:${assetId}`;
        const previous = this.contentIdentities.get(key);
        if (previous?.content === serialized) {
            this.contentIdentities.delete(key);
            this.contentIdentities.set(key, previous);
            return previous.id;
        }
        const id = `${assetId}-${request.kind}-${hashString(serialized)}`;
        if (previous) {
            this.contentIdentityBytes -= previous.content.length * 2;
            this.contentIdentities.delete(key);
        }
        const bytes = serialized.length * 2;
        const limit = 16 * 1024 * 1024;
        if (bytes <= limit) {
            this.contentIdentities.set(key, { content: serialized, id });
            this.contentIdentityBytes += bytes;
            while (this.contentIdentities.size > 32 ||
                this.contentIdentityBytes > limit) {
                const [oldestKey, oldest] = this.contentIdentities
                    .entries()
                    .next().value;
                this.contentIdentities.delete(oldestKey);
                this.contentIdentityBytes -= oldest.content.length * 2;
            }
        }
        return id;
    }
    thumbnailKey(assetId, height, timestamp) {
        return `${assetId}:${height}:${timestamp}`;
    }
}
function hashString(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
        hash ^= value.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}
function isValidThumbnailRequest(request) {
    return (request.timestamps.length === 1 &&
        Number.isFinite(request.timestamps[0]) &&
        request.timestamps[0] >= 0 &&
        Number.isFinite(request.height) &&
        request.height >= 1);
}
function thumbnailReservationBytes(request, maxBytes) {
    // Reserve a 2:1 image at the requested height, capped at 4 MiB per image.
    // Wider images are decoded smaller to fit the same reservation.
    return Math.min(maxBytes, 4 * 1024 * 1024, Math.round(request.height) ** 2 * 8);
}
function thumbnailDecodeSize(width, height, maxPixels) {
    if (width * height <= maxPixels)
        return {};
    const scale = Math.sqrt(maxPixels / (width * height));
    const resizeWidth = Math.min(maxPixels, Math.max(1, Math.floor(width * scale)));
    const resizeHeight = Math.min(Math.floor(maxPixels / resizeWidth), Math.max(1, Math.floor(height * scale)));
    return { resizeWidth, resizeHeight, resizeQuality: "high" };
}
function inSourceRange(timestamp, options) {
    const range = options.sourceRange;
    return !range || (timestamp >= range.start && timestamp < range.end);
}
