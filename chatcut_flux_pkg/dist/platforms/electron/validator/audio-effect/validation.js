import { validateAudioEffectPropertyDefinitions } from "../../../../validator/property-validation.js";
import { flattenAssetProperties } from "../../../../assets/properties.js";
import { readFile } from "node:fs/promises";
import { resolveAudioCapabilities } from "../../../../processing-capabilities.js";
import { validateAudioEffectCodeStatic, } from "../../../../validator/audio-effect/static.js";
export async function validateAudioEffectCode(validateRuntime, input, options = {}) {
    let code;
    try {
        code = await readFile(input.path, "utf8");
    }
    catch (error) {
        return {
            errors: [error instanceof Error ? error.message : String(error)],
            fixes: [],
            ok: false,
            stage: "static",
            warnings: [],
        };
    }
    const staticResult = validateAudioEffectCodeStatic(code, options);
    const fixes = staticResult.fixes ?? [];
    if (!staticResult.isValid) {
        return {
            errors: staticResult.errors,
            fixes,
            ok: false,
            stage: "static",
            warnings: staticResult.warnings,
        };
    }
    let resolvedCapabilities;
    let properties;
    try {
        properties = validateAudioEffectPropertyDefinitions(input.properties)
            .normalized;
        resolvedCapabilities = resolveAudioCapabilities({ capabilities: input.capabilities, properties }, { capabilities: undefined, propertyOverrides: input.propertyOverrides }).map(({ enabled, id, trackId, type }) => ({ enabled, id, trackId, type }));
    }
    catch (error) {
        return {
            errors: [
                error instanceof Error
                    ? error.message
                    : "Invalid Audio Effect capabilities.",
            ],
            fixes,
            ok: false,
            stage: "static",
            warnings: staticResult.warnings,
        };
    }
    const runtimeResult = await validateRuntime({
        ...input,
        resolvedCapabilities,
        properties: flattenAssetProperties(properties),
        ...(staticResult.fixedCode ? { path: input.path } : {}),
    });
    if (!runtimeResult.ok) {
        return {
            error: runtimeResult.error,
            fixes,
            ok: false,
            stage: "runtime",
            warnings: staticResult.warnings,
        };
    }
    return {
        fixes,
        ok: true,
        probes: runtimeResult.probes,
        warnings: staticResult.warnings,
    };
}
