const FRAME_PRESENTED_EVENT = "chatcut:frame-presented";
export function dispatchFramePresented(detail) {
    window.dispatchEvent(new CustomEvent(FRAME_PRESENTED_EVENT, { detail }));
}
export function onFramePresented(listener) {
    const eventListener = listener;
    window.addEventListener(FRAME_PRESENTED_EVENT, eventListener);
    return () => window.removeEventListener(FRAME_PRESENTED_EVENT, eventListener);
}
let observedWindow = null;
const presentedWatermarks = new Map();
const presentationWaiters = new Set();
export function clearPresentedFrame(target) {
    presentedWatermarks.delete(target);
    for (const waiter of presentationWaiters) {
        if (waiter.target === target)
            waiter.finish("aborted");
    }
}
function observePresentationWatermarks() {
    if (typeof window === "undefined" || observedWindow === window)
        return;
    observedWindow = window;
    onFramePresented((event) => {
        const { target, watermark } = event.detail ?? {};
        if (!target || typeof watermark !== "number" || !Number.isFinite(watermark))
            return;
        const latest = Math.max(presentedWatermarks.get(target) ?? 0, watermark);
        presentedWatermarks.set(target, latest);
        for (const waiter of presentationWaiters) {
            if (waiter.target === target && waiter.watermark <= latest)
                waiter.finish("presented");
        }
    });
}
observePresentationWatermarks();
export function waitForPresentationWatermark(target, watermark, options) {
    observePresentationWatermarks();
    if (options.signal?.aborted)
        return Promise.resolve("aborted");
    const presented = presentedWatermarks.get(target);
    if (presented !== undefined && watermark <= presented)
        return Promise.resolve("presented");
    return new Promise((resolve) => {
        const onAbort = () => waiter.finish("aborted");
        const timer = setTimeout(() => waiter.finish("timed-out"), options.timeoutMs);
        const waiter = {
            target,
            watermark,
            finish: (result) => {
                if (!presentationWaiters.delete(waiter))
                    return;
                clearTimeout(timer);
                options.signal?.removeEventListener("abort", onAbort);
                resolve(result);
            },
        };
        presentationWaiters.add(waiter);
        options.signal?.addEventListener("abort", onAbort, { once: true });
    });
}
export function beginPresentationPreview(present, restore) {
    const controller = new AbortController();
    let restoration = null;
    return {
        ready: present(controller.signal),
        restore() {
            if (!restoration) {
                controller.abort();
                restoration = restore();
            }
            return restoration;
        },
    };
}
export function createPresentationStateSender(send) {
    const queues = new Map();
    async function drain(key, queue) {
        while (queue.pending) {
            const pending = queue.pending;
            queue.pending = null;
            try {
                await send(pending.state);
                pending.resolve();
            }
            catch (error) {
                pending.reject(error);
            }
        }
        if (queues.get(key) === queue)
            queues.delete(key);
    }
    const enqueue = (key, state) => {
        let queue = queues.get(key);
        if (queue?.pending) {
            queue.pending.state = state;
            return queue.pending.promise;
        }
        let resolve;
        let reject;
        const promise = new Promise((accept, decline) => {
            resolve = accept;
            reject = decline;
        });
        const pending = { state, promise, resolve, reject };
        if (queue)
            queue.pending = pending;
        else {
            queue = { pending };
            queues.set(key, queue);
            void drain(key, queue);
        }
        return promise;
    };
    return {
        clear() {
            for (const queue of queues.values()) {
                queue.pending?.resolve();
                queue.pending = null;
            }
            queues.clear();
        },
        flush(key) {
            const queue = queues.get(key);
            if (!queue?.pending)
                return;
            const pending = queue.pending;
            queue.pending = null;
            try {
                void Promise.resolve(send(pending.state)).then(pending.resolve, pending.reject);
            }
            catch (error) {
                pending.reject(error);
            }
        },
        send: enqueue,
    };
}
