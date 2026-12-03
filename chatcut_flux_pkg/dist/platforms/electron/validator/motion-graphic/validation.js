import { resolveMotionGraphicCapabilities } from "../../../../processing-capabilities.js";
import { randomUUID } from "node:crypto";
import { readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { flattenAssetProperties } from "../../../../assets/properties.js";
import { validateMotionGraphicCodeStatic, validateMotionGraphicProperties, } from "../../../../validator/motion-graphic/static.js";
export async function validateMotionGraphicCode(validateRuntime, input, options = {}) {
    let sourceCode;
    try {
        sourceCode = await readFile(input.path, "utf8");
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
    let resolvedCapabilities;
    let propertyKeys;
    let normalizedProperties;
    try {
        const properties = validateMotionGraphicProperties(input.properties);
        propertyKeys = properties.keys;
        normalizedProperties = properties.normalized;
        resolvedCapabilities = resolveMotionGraphicCapabilities({
            capabilities: input.capabilities,
            properties: normalizedProperties,
        }, { propertyOverrides: input.propertyOverrides });
    }
    catch (error) {
        return {
            errors: [
                error instanceof Error
                    ? error.message
                    : "Invalid Motion Graphic properties.",
            ],
            fixes: [],
            ok: false,
            stage: "static",
            warnings: [],
        };
    }
    const staticResult = input.runtime === "html"
        ? {
            errors: extname(input.path).toLowerCase() === ".html"
                ? []
                : ["HTML Motion Graphic entry must be an .html file"],
            isValid: extname(input.path).toLowerCase() === ".html",
            warnings: [],
        }
        : validateMotionGraphicCodeStatic(sourceCode, {
            autoFix: options.autoFix,
            properties: propertyKeys,
            strict: options.strict,
        });
    const code = staticResult.fixedCode ?? sourceCode;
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
    if (code !== sourceCode) {
        runtimePath = join(dirname(input.path), `.flux-validation-${randomUUID()}${extname(input.path) || ".tsx"}`);
        await writeFile(runtimePath, code, { flag: "wx" });
    }
    let runtimeResult;
    try {
        runtimeResult = await validateRuntime({
            ...input,
            path: runtimePath,
            resolvedCapabilities,
            properties: flattenAssetProperties(normalizedProperties),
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
