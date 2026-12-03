import { installedRuntime } from "./context.js";
const runtime = installedRuntime();
if (!runtime)
    throw new Error("Flux runtime was not installed by this context's host");
export const flux = runtime;
