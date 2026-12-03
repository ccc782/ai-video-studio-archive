export const TIMELINE_FRAME_RATE = 30;
export const STORED_PROJECT_MODEL_SCHEMA_VERSION = 49;
export const PIXEL_BLENDING_MODES = [
    "normal",
    "multiply",
    "screen",
    "overlay",
    "darken",
    "lighten",
    "color-dodge",
    "color-burn",
    "hard-light",
    "soft-light",
    "difference",
    "exclusion",
    "hue",
    "saturation",
    "color",
    "luminosity",
];
export function isStatus(value) {
    return value === "failed" || value === "pending";
}
export function isTranscriptionStatus(value) {
    return (isStatus(value) ||
        value === "preparing" ||
        value === "uploading" ||
        value === "running" ||
        value === "waiting_retry" ||
        value === "cancelled");
}
export function pixelEffectTargetItemId(effect) {
    return effect?.target.kind === "item" ? effect.target.itemId : null;
}
