import { prepareThumbnailRequest } from "../bindings/capability-inputs.js";
import { throwIfAborted } from "../abort.js";
let nextRead = 0;
/** Only AbortSignal delivery lives here; C++ owns reading, cancellation and settlement. */
export async function readThumbnail(renderer, request, options = {}) {
    const signal = options.signal;
    throwIfAborted(signal);
    const requestId = `thumbnail-read-${++nextRead}`;
    const release = options.onProgress
        ? renderer.onEvent((event) => {
            if (event.requestId === requestId) {
                const { resourceId: _resourceId, ...progress } = event;
                try {
                    options.onProgress?.(progress);
                }
                catch (error) {
                    console.warn("[flux] Thumbnail observer failed", error);
                }
            }
        })
        : undefined;
    const cancel = () => {
        void renderer
            .cancelRequest(requestId)
            .catch((error) => console.warn("[flux] Thumbnail cancellation delivery failed", error));
    };
    try {
        const pending = renderer.readFrame(prepareThumbnailRequest({ ...request, requestId }));
        signal?.addEventListener("abort", cancel, { once: true });
        if (signal?.aborted)
            cancel();
        const bytes = await pending;
        throwIfAborted(signal);
        return bytes;
    }
    catch (error) {
        throwIfAborted(signal);
        throw error;
    }
    finally {
        signal?.removeEventListener("abort", cancel);
        release?.();
    }
}
