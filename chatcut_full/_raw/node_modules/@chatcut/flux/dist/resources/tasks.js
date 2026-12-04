import { throwIfAborted } from "../abort.js";
import { readThumbnail } from "../thumbnail/read.js";
import { startTask } from "../task.js";
let nextRead = 0;
/** C++ owns individual reads and drain; this layer groups their returned results. */
export function resourceCapabilities(resources, invoke, track) {
    return {
        thumbnail: {
            retireAssets(ids) {
                const snapshot = [...ids];
                return invoke(() => resources.thumbnail.retireAssets(snapshot));
            },
            readFrame({ signal, onProgress, ...request }) {
                const snapshot = JSON.parse(JSON.stringify(request));
                return track(startTask((signal) => invoke(() => readThumbnail(resources.thumbnail, snapshot, {
                    signal,
                    onProgress,
                })), signal)).result;
            },
            start(request, options = {}) {
                const snapshot = JSON.parse(JSON.stringify(request));
                snapshot.timestamps = [...new Set(snapshot.timestamps)];
                return track(startTask(async (signal) => {
                    const results = await Promise.allSettled(snapshot.timestamps.map(async (timestamp) => {
                        const bytes = await invoke(() => readThumbnail(resources.thumbnail, { ...snapshot, timestamps: [timestamp] }, { signal, onProgress: options.onProgress }));
                        throwIfAborted(signal);
                        const frame = { bytes, timestamp };
                        try {
                            options.onFrame?.(frame);
                        }
                        catch (error) {
                            console.warn("[flux] Thumbnail observer failed", error);
                        }
                        return frame;
                    }));
                    const failure = results.find((result) => result.status === "rejected");
                    if (failure?.status === "rejected")
                        throw failure.reason;
                    return results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
                }, options.signal));
            },
        },
        waveform: {
            retireAssets(ids) {
                const snapshot = [...ids];
                return invoke(() => resources.waveform.retireAssets(snapshot));
            },
            start(request, options = {}) {
                const snapshot = {
                    ...request,
                    requestId: `waveform-read-${++nextRead}`,
                };
                return track(startTask((signal) => invoke(async () => {
                    throwIfAborted(signal);
                    const release = options.onProgress
                        ? resources.waveform.onEvent((event) => {
                            if (event.requestId === snapshot.requestId) {
                                const { resourceId: _resourceId, ...progress } = event;
                                try {
                                    options.onProgress?.(progress);
                                }
                                catch (error) {
                                    console.warn("[flux] Waveform observer failed", error);
                                }
                            }
                        })
                        : undefined;
                    const cancel = () => {
                        void resources.waveform
                            .cancelRequest(snapshot.requestId)
                            .catch((error) => console.warn("[flux] Waveform cancellation delivery failed", error));
                    };
                    try {
                        const pending = resources.waveform.readWaveform(snapshot);
                        signal.addEventListener("abort", cancel, { once: true });
                        if (signal.aborted)
                            cancel();
                        return await pending;
                    }
                    finally {
                        signal.removeEventListener("abort", cancel);
                        release?.();
                    }
                }), options.signal));
            },
        },
    };
}
