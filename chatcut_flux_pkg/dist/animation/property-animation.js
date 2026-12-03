import { isStepEasing } from "./easing.js";
/** The complete property animation policy. Unsupported types cannot opt in. */
export const PROPERTY_ANIMATION = {
    number: "number",
    seconds: "number",
    hz: "number",
    db: "number",
    percent: "number",
    "color-slider": "number",
    vec2: "vector",
    vec3: "vector",
    vec4: "vector",
    color: "color",
    boolean: null,
    select: null,
    text: null,
    font: null,
    lut: null,
    image: null,
    video: null,
    gif: null,
    svg: null,
    timeline: null,
    group: null,
    list: null,
    data: null,
    path: null,
    raster: null,
    curve: null,
    "opacity-stops": null,
    toggle: null,
};
export function propertyAnimationKind(property) {
    return PROPERTY_ANIMATION[property.type] ?? null;
}
export function isAnimatableProperty(property) {
    return propertyAnimationKind(property) !== null;
}
/** Explicit sRGB formats shared with native animation; never coerces invalid text. */
export function parseAnimationColor(value) {
    if (typeof value !== "string")
        return null;
    const color = value.trim();
    if (/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color)) {
        let hex = color.slice(1);
        if (hex.length <= 4)
            hex = [...hex].map((v) => v + v).join("");
        if (hex.length === 6)
            hex += "ff";
        return [0, 2, 4, 6].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    }
    const match = /^(rgb|rgba)\(([^()]+)\)$/.exec(color);
    if (!match)
        return null;
    const parts = match[2].split(",").map((part) => part.trim());
    if (parts.length !== (match[1] === "rgba" ? 4 : 3) ||
        parts.some((part) => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(part)))
        return null;
    const channels = parts.map(Number);
    if (channels.some((v, i) => !Number.isFinite(v) || v < 0 || v > (i === 3 ? 1 : 255)))
        return null;
    return [
        channels[0] / 255,
        channels[1] / 255,
        channels[2] / 255,
        channels[3] ?? 1,
    ];
}
export function animationValueKind(value) {
    if (typeof value === "number" && Number.isFinite(value))
        return "number";
    if (Array.isArray(value) &&
        value.length > 0 &&
        value.every((v) => typeof v === "number" && Number.isFinite(v)))
        return "vector";
    return parseAnimationColor(value) ? "color" : null;
}
export function animationColorHex(color) {
    return ("#" +
        color
            .map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)
            .toString(16)
            .padStart(2, "0"))
            .join(""));
}
/** Premultiplied sRGB avoids dark fringes when an endpoint is transparent. */
export function interpolateAnimationColor(left, right, amount) {
    const t = Math.max(0, Math.min(1, amount));
    const alpha = left[3] * (1 - t) + right[3] * t;
    return animationColorHex([
        ...[0, 1, 2].map((i) => alpha > 0
            ? (left[i] * left[3] * (1 - t) + right[i] * right[3] * t) / alpha
            : 0),
        alpha,
    ]);
}
/**
 * The segment that starts at this point keeps its value: the easing is a hold,
 * or the value has no interpolatable kind. Numbers, numeric vectors of any
 * length and colors interpolate; everything else holds until the next point.
 */
export function holdsUntilNextPoint(point) {
    if (isStepEasing(point.easing))
        return true;
    return animationValueKind(point.value) === null;
}
