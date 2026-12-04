function abortReason(signal) {
    if (signal.reason !== undefined)
        return signal.reason;
    const error = new Error("Operation aborted");
    error.name = "AbortError";
    return error;
}
export function throwIfAborted(signal) {
    if (signal?.aborted)
        throw abortReason(signal);
}
export function withAbortSignal(ready, signal) {
    if (!signal)
        return ready;
    return new Promise((resolve, reject) => {
        const abort = () => {
            signal.removeEventListener("abort", abort);
            reject(abortReason(signal));
        };
        if (signal.aborted)
            abort();
        else
            signal.addEventListener("abort", abort, { once: true });
        void ready.then((value) => {
            signal.removeEventListener("abort", abort);
            resolve(value);
        }, (error) => {
            signal.removeEventListener("abort", abort);
            reject(error);
        });
    });
}
