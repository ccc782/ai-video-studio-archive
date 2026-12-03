import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { flattenAssetProperties } from "../../../../assets/properties.js";
import { validateShaderPropertyDefinitions } from "../../../../validator/property-validation.js";
import { validatePixelTransitionCodeStatic, } from "../../../../validator/pixel-transition/static.js";
export async function validatePixelTransitionCode(validateRuntime, input, options = {}) {
    let originalCode;
    try {
        originalCode = await readFile(input.path, "utf8");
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
    let properties;
    try {
        const validated = validateShaderPropertyDefinitions(input.properties);
        properties = flattenAssetProperties(validated.normalized);
    }
    catch (error) {
        return {
            errors: [
                error instanceof Error
                    ? error.message
                    : "Invalid Pixel Transition properties.",
            ],
            fixes: [],
            ok: false,
            stage: "static",
            warnings: [],
        };
    }
    if (input.runtime?.kind === "html" || input.runtime?.kind === "remotion") {
        const remotion = input.runtime.kind === "remotion";
        const extension = extname(input.path).toLowerCase();
        if (!(remotion
            ? [".tsx", ".jsx", ".ts", ".js"].includes(extension)
            : extension === ".html") ||
            !originalCode.trim()) {
            return {
                ok: false,
                stage: "static",
                errors: [
                    remotion
                        ? "Remotion pixel transition entry must be a nonempty .tsx, .jsx, .ts or .js file"
                        : "HTML pixel transition entry must be a nonempty .html file",
                ],
                fixes: [],
                warnings: [],
            };
        }
        const result = await validateRuntime({
            ...input,
            properties,
        });
        return result.ok
            ? { ok: true, probes: result.probes, fixes: [], warnings: [] }
            : {
                ok: false,
                stage: "runtime",
                error: result.error,
                fixes: [],
                warnings: [],
            };
    }
    const staticResult = validatePixelTransitionCodeStatic(originalCode, options);
    const code = staticResult.fixedCode ?? originalCode;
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
    let runtimePath = input.path;
    if (code !== originalCode) {
        runtimePath = join(dirname(input.path), `.flux-validation-${randomUUID()}${extname(input.path) || ".js"}`);
        await writeFile(runtimePath, code, { flag: "wx" });
    }
    let runtimeResult;
    try {
        runtimeResult = await validateRuntime({
            ...input,
            path: runtimePath,
            properties,
        });
    }
    finally {
        if (runtimePath !== input.path)
            await unlink(runtimePath);
    }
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
