import { findBuiltinPixelEffect } from "./pixel-effects.js";
const UNAVAILABLE_DESKTOP_EFFECT_IDS = new Set([
    "builtin:effect-face-tracking-zoom",
]);
export function isDesktopBuiltinEffectAvailable(assetId) {
    return (!UNAVAILABLE_DESKTOP_EFFECT_IDS.has(assetId) &&
        findBuiltinPixelEffect(assetId)?.compatibilityOnly !== true);
}
/** Desktop's public effect controls may differ from native renderer defaults. */
export function toDesktopBuiltinPixelEffectProperty(assetId, property) {
    if (property.type === "group")
        return property;
    if (assetId === "builtin:effect-ai-portrait-matte") {
        if (property.key === "outlinePlacement" && property.type === "number") {
            return { ...property, defaultValue: 4 };
        }
        if (property.key === "outlineStyle" && property.type === "select") {
            return {
                ...property,
                options: property.options.filter((option) => option.value !== "sdf"),
            };
        }
    }
    if (assetId === "builtin:effect-zoom" &&
        property.key === "shape" &&
        property.type === "select") {
        return {
            ...property,
            options: [
                { label: "Quick Zoom", value: "spring-focused" },
                { label: "Punch", value: "punch" },
                { label: "In & Out", value: "hold" },
                { label: "Slow push", value: "slow-push" },
                { label: "Slow Pull Out", value: "slow-pull" },
                { label: "Instant", value: "instant" },
            ],
        };
    }
    return { ...property };
}
export function createBuiltinPixelEffectAsset(builtin, projectId) {
    return {
        description: builtin.description,
        capabilities: builtin.capabilities ? [...builtin.capabilities] : undefined,
        folderId: null,
        hidden: false,
        id: builtin.id,
        name: builtin.name,
        projectId,
        properties: builtin.properties.map((property) => ({ ...property })),
        sortOrder: 0,
        type: "pixel-effect",
    };
}
