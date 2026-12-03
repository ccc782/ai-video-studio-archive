import { findBuiltinPixelEffect } from "../builtins/pixel-effects.js";
import { resolvePixelCapabilities } from "../processing-capabilities.js";
import { validateShaderPropertyDefinitions } from "../validator/property-validation.js";
export function prepareThumbnailRequest(request) {
    if (request.kind !== "pixel-effect")
        return request;
    const declaration = "processorAssetId" in request
        ? (findBuiltinPixelEffect(request.processorAssetId) ?? {})
        : request;
    const properties = validateShaderPropertyDefinitions(request.properties ??
        ("properties" in declaration ? declaration.properties : undefined)).normalized;
    return {
        ...request,
        resolvedCapabilities: resolvePixelCapabilities({ ...declaration, properties }, { propertyOverrides: request.propertyOverrides }).map(({ id, type, enabled }) => ({ id, type, enabled })),
    };
}
