const key = Symbol.for("chatcut.flux.runtime");
export function installedRuntime() {
    return globalThis[key];
}
export function installRuntime(runtime) {
    if (installedRuntime())
        throw new Error("Flux runtime is already installed in this context");
    globalThis[key] = runtime;
    return runtime;
}
