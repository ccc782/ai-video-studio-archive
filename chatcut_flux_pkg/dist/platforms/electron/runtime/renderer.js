import { installedRuntime, installRuntime } from "../../../runtime/context.js";
import { getRendererBindings } from "../bindings/renderer.js";
import { createRendererClient } from "../bindings/renderer-client.js";
import { getResourceServices } from "../resources/renderer.js";
import { ModelFiles } from "../models/model-files.js";
import { localModelSources } from "../models/local-model-sources.js";
import { FluxStorage } from "../storage.js";
import { createRuntime } from "../../../runtime/services.js";
import { RUNTIME_ARGUMENT, } from "./configuration.js";
function startRuntime() {
    const argument = process.argv.find((value) => value.startsWith(RUNTIME_ARGUMENT));
    if (!argument)
        throw new Error("Flux runtime launch configuration is missing");
    const configuration = JSON.parse(decodeURIComponent(argument.slice(RUNTIME_ARGUMENT.length)));
    if (typeof configuration.resourceDirectory !== "string" ||
        typeof configuration.storageRoot !== "string")
        throw new Error("Flux resourceDirectory and storageRoot are required");
    const binding = getRendererBindings();
    const initialized = binding.runtime.initialize({
        resourceDirectory: configuration.resourceDirectory,
        storageRoot: configuration.storageRoot,
    });
    const storage = new FluxStorage(configuration.storageRoot);
    const ready = initialized.then(async () => {
        if (configuration.legacyModelDirectory)
            await storage
                .migrateModels(configuration.legacyModelDirectory)
                .catch((error) => console.warn("Flux model migration failed", error));
    });
    const modelFiles = new ModelFiles({
        root: storage.modelsRoot,
        localPath: localModelSources(process.env.FLUX_APPEARANCE_MODELS_MANIFEST),
    });
    const bindings = createRendererClient({
        binding,
        ready,
        modelFiles,
    });
    const resources = getResourceServices();
    return installRuntime(Object.assign(createRuntime({ bindings, ready, resources, modelFiles }), {
        storage,
    }));
}
// Preload and UI bundles share one document runtime, even when bundled separately.
export const flux = installedRuntime() ??
    startRuntime();
