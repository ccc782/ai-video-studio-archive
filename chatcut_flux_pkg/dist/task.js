import { throwIfAborted } from "./abort.js";
/** Shares cancellation delivery, without owning an execution queue. */
export function startTask(execute, ...signals) {
    const cancellation = new AbortController();
    let settled = false;
    const sources = [
        ...new Set(signals.filter((value) => !!value)),
    ];
    const forward = () => cancellation.abort(sources.find((signal) => signal.aborted)?.reason);
    for (const source of sources)
        source.addEventListener("abort", forward, { once: true });
    if (sources.some((source) => source.aborted))
        forward();
    const result = (async () => {
        try {
            throwIfAborted(cancellation.signal);
            const value = await execute(cancellation.signal);
            throwIfAborted(cancellation.signal);
            return value;
        }
        catch (error) {
            throwIfAborted(cancellation.signal);
            throw error;
        }
        finally {
            settled = true;
            for (const source of sources)
                source.removeEventListener("abort", forward);
        }
    })();
    // A task can be canceled before its caller starts observing the result.
    void result.catch(() => { });
    return {
        result,
        cancel() {
            if (settled)
                return;
            const error = new Error("Flux task canceled");
            error.name = "AbortError";
            cancellation.abort(error);
        },
    };
}
