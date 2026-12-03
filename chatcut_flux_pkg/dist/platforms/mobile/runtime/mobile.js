import { createMobileClient, } from "../bindings/mobile-client.js";
import { installedRuntime, installRuntime } from "../../../runtime/context.js";
import { createRuntime } from "../../../runtime/services.js";
import { throwIfAborted } from "../../../abort.js";
const { NativeModules, NativeEventEmitter } = require("react-native");
const encoding = require("text-encoding");
globalThis.TextEncoder = encoding.TextEncoder;
globalThis.TextDecoder = encoding.TextDecoder;
function startRuntime() {
    const binding = NativeModules.FluxEngine;
    if (!binding)
        throw new Error("Flux native module is missing");
    const modelFiles = {
        ensure: async (files, options) => {
            throwIfAborted(options?.signal);
            await Promise.all(files.map((file) => binding.ensureModel(file)));
            throwIfAborted(options?.signal);
        },
    };
    const bindings = createMobileClient({
        binding,
        events: new NativeEventEmitter(binding),
        modelFiles,
    });
    return installRuntime(createRuntime({
        bindings,
        modelFiles,
        resources: bindings.resources,
        ready: Promise.resolve(),
    }));
}
export const flux = installedRuntime() ??
    startRuntime();
