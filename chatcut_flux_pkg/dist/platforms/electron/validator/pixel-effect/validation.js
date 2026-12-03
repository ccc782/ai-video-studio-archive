import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { flattenAssetProperties } from "../../../../assets/properties.js";
import { validateShaderPropertyDefinitions } from "../../../../validator/property-validation.js";
import { validatePixelEffectCodeStatic, } from "../../../../validator/pixel-effect/static.js";
export async function validatePixelEffectCode(validateRuntime, input, options = {}) {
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
    let resolvedCapabilities;
    try {
        const validated = validateShaderPropertyDefinitions(input.properties);
        properties = flattenAssetProperties(validated.normalized);
        resolvedCapabilities = resolvePixelCapabilities({
            ...input,
            properties: validated.normalized,
        }, { propertyOverrides: input.propertyOverrides }).map(({ id, type, enabled }) => ({ id, type, enabled }));
    }
    catch (error) {
        return {
            errors: [
                error instanceof Error
                    ? error.message
                    : "Invalid Pixel Effect properties.",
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
                        ? "Remotion pixel effect entry must be a nonempty .tsx, .jsx, .ts or .js file"
                        : "HTML pixel effect entry must be a nonempty .html file",
                ],
                fixes: [],
                warnings: [],
            };
        }
        const result = await validateRuntime({
            ...input,
            resolvedCapabilities,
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
    const staticResult = validatePixelEffectCodeStatic(originalCode, options);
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
            resolvedCapabilities,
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
import { resolvePixelCapabilities } from "../../../../processing-capabilities.js";
