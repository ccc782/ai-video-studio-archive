import { readFile } from "node:fs/promises";
import { validateAudioTransitionCodeStatic, } from "../../../../validator/audio-transition/static.js";
export async function validateAudioTransitionCode(validateRuntime, input, options = {}) {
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
    const staticResult = validateAudioTransitionCodeStatic(code, options);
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
    const runtimeResult = await validateRuntime({
        ...input,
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
