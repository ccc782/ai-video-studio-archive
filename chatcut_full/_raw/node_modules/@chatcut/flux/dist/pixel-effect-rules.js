import { processingCapabilityDefinition, processingCapabilitySupportsMedia, } from "./contracts/processing-capabilities.js";
import { findBuiltinPixelEffect } from "./builtins/pixel-effects.js";
import { resolvePixelCapabilities, } from "./processing-capabilities.js";
export function findPixelEffectAsset(assetId, assets) {
    const asset = assets[assetId];
    return asset
        ? asset.type === "pixel-effect"
            ? asset
            : undefined
        : (findBuiltinPixelEffect(assetId) ?? undefined);
}
function enabledCapabilities(asset, effect) {
    return asset
        ? resolvePixelCapabilities(asset, effect)
            .filter((entry) => entry.enabled)
            .map((entry) => entry.type)
        : [];
}
export function pixelEffectRequiresItemTarget(asset, effect) {
    return enabledCapabilities(asset, effect).some((capability) => processingCapabilityDefinition(capability).itemTargetOnly);
}
export function pixelEffectSupportsItemType(asset, kind, effect) {
    return (kind !== "audio" &&
        enabledCapabilities(asset, effect).every((capability) => processingCapabilitySupportsMedia(capability, kind)));
}
