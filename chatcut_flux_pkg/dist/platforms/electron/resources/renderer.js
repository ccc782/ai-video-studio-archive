import { getRendererBindings } from "../bindings/renderer.js";
/** Resource execution and lifetime belong to the current Chromium context. */
export function getResourceServices() {
    const services = getRendererBindings().resources;
    if (!services)
        throw new Error("Chromium Flux resource services are missing");
    return services;
}
