/** Chromium injects this capability namespace into each eligible context. */
export function getRendererBindings() {
    const flux = globalThis
        .flux;
    if (!flux || typeof flux.runtime?.initialize !== "function")
        throw new Error("Chromium Flux capability API is missing");
    return flux;
}
