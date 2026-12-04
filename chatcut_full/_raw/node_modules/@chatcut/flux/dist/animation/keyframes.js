import { correctionAnimationField } from "../color-grade.js";
import { lowerBoundBy } from "../lower-bound.js";
import { instantiateAssetProperties } from "../assets/properties.js";
import { assetPropertySchema } from "../schemas.js";
import { evaluateKeyframeEasing } from "./easing.js";
import { multiply } from "../time.js";
import { colorGradeFieldsSchema } from "../contracts/color-grade-schema.js";
import { defaultComposite, defaultCrop, defaultVolume, isItemControlEnabled, } from "../item-controls.js";
export { EASING_FAMILIES, EASING_PRESETS, evaluateKeyframeEasing, } from "./easing.js";
export { animationSchema, keyframeTrackSchema, } from "../contracts/animation-schema.js";
import { animationSchema } from "../schemas.js";
import { holdsUntilNextPoint, animationValueKind, isAnimatableProperty, propertyAnimationKind, parseAnimationColor, interpolateAnimationColor, } from "./property-animation.js";
export { isAnimatableProperty, propertyAnimationKind, holdsUntilNextPoint, animationValueKind, parseAnimationColor, animationColorHex, } from "./property-animation.js";
/** Evaluate one canonical track without mutating authored data. */
export function evaluateKeyframeTrack(track, elapsed, duration) {
    const time = track.timing === "progress"
        ? duration > 0
            ? elapsed / duration
            : 0
        : elapsed;
    const points = track.points;
    if (time <= points[0].time)
        return points[0].value;
    const low = lowerBoundBy(points.length, (index) => points[index].time, time, true);
    const left = points[low - 1];
    const right = points[low];
    if (!right || holdsUntilNextPoint(left) || !animationValueKind(left.value))
        return left.value;
    const amount = evaluateKeyframeEasing(left.easing, (time - left.time) / (right.time - left.time));
    if (typeof left.value === "number" && typeof right.value === "number")
        return left.value * (1 - amount) + right.value * amount;
    const leftColor = parseAnimationColor(left.value);
    const rightColor = parseAnimationColor(right.value);
    if (leftColor && rightColor)
        return interpolateAnimationColor(leftColor, rightColor, amount);
    // Vectors interpolate elementwise only when both ends have the same shape.
    if (Array.isArray(left.value) &&
        Array.isArray(right.value) &&
        left.value.length === right.value.length)
        return left.value.map((v, i) => v * (1 - amount) + right.value[i] * amount);
    return left.value;
}
export function validateAnimationProperties(animation, properties, owner) {
    const values = "propertyOverrides" in owner ? owner.propertyOverrides : undefined;
    const propertyTracks = {};
    for (const [path, track] of Object.entries(animation.tracks)) {
        if (path.startsWith("crop")) {
            if (!("crop" in owner))
                throw new TypeError("Only crop-capable Items support crop animation");
            continue;
        }
        if (path === "decibelAdjustment") {
            if (owner.type !== "audio" &&
                owner.type !== "video" &&
                owner.type !== "timeline")
                throw new TypeError("Only audio-capable Items support decibelAdjustment animation");
            continue;
        }
        if (path.startsWith("transform.")) {
            if (owner.type === "audio" ||
                owner.type === "pixel-effect" ||
                owner.type === "pixel-transition")
                throw new TypeError("Only visual Items support transform animation");
            continue;
        }
        if (path.startsWith("colorGrade.") &&
            (owner.type === "audio" ||
                owner.type === "pixel-effect" ||
                owner.type === "pixel-transition"))
            throw new TypeError("Color grade animation requires a visual Item");
        if (path.startsWith("colorGrade.")) {
            const field = correctionAnimationField(path.slice("colorGrade.".length), "colorGrade" in owner ? owner.colorGrade : undefined);
            if (!field)
                throw new TypeError(`Color field cannot be animated: ${path}`);
            for (const point of track.points) {
                if (!colorGradeFieldsSchema.shape[field].safeParse(point.value).success)
                    throw new TypeError(`Invalid animated value: ${path}`);
            }
            continue;
        }
        propertyTracks[path] = track;
    }
    validateAssetPropertyAnimation({ tracks: propertyTracks }, properties, values);
}
export function validateAssetPropertyAnimation(animation, properties, values) {
    const definitions = new Map(instantiateAssetProperties(properties, values).map((property) => [property.key, property]));
    for (const [path, track] of Object.entries(animation.tracks)) {
        if (!path.startsWith("properties."))
            throw new TypeError(`Unsupported property animation: ${path}`);
        const property = definitions.get(path.slice("properties.".length));
        if (!property || !isAnimatableProperty(property))
            throw new TypeError(`Property cannot be animated: ${path}`);
        for (const point of track.points) {
            const value = point.value;
            if (animationValueKind(value) !== propertyAnimationKind(property))
                throw new TypeError(`Invalid animated value: ${path}`);
            if (!assetPropertySchema.safeParse({ ...property, defaultValue: value })
                .success)
                throw new TypeError(`Invalid animated value: ${path}`);
            const initial = property.defaultValue;
            if ((typeof value !== typeof initial &&
                !(initial === null && "nullable" in property && property.nullable)) ||
                Array.isArray(value) !== Array.isArray(initial))
                throw new TypeError(`Invalid animated value: ${path}`);
            if (property.type === "vec2" &&
                (!Array.isArray(value) ||
                    value.length !== 2 ||
                    !value.every((v) => typeof v === "number")))
                throw new TypeError(`Expected vec2: ${path}`);
            if (typeof value === "number") {
                if (("min" in property &&
                    property.min !== undefined &&
                    value < property.min) ||
                    ("max" in property &&
                        property.max !== undefined &&
                        value > property.max))
                    throw new RangeError(`Animated value out of range: ${path}`);
            }
        }
    }
}
/** Split/trim preserves the original curve. Progress tracks become fixed-time tracks. */
export function rebaseAnimation(animation, elapsed, originalDuration) {
    if (!animation)
        return undefined;
    return {
        tracks: Object.fromEntries(Object.entries(animation.tracks).map(([path, track]) => [
            path,
            {
                timing: "microseconds",
                points: track.points.map((point) => ({
                    ...point,
                    time: ((track.timing === "progress"
                        ? multiply(originalDuration, point.time)
                        : point.time) - elapsed),
                })),
            },
        ])),
    };
}
/** Agent-facing sparse time-point input; persisted output remains property tracks. */
export function animationFromFrames(timing, frames) {
    const tracks = {};
    for (const frame of frames)
        for (const [path, value] of Object.entries(frame.values)) {
            const track = (tracks[path] ??= { timing, points: [] });
            track.points.push({
                time: frame.time,
                value,
                ...(frame.easing !== undefined ? { easing: frame.easing } : {}),
            });
        }
    return animationSchema.parse({ tracks });
}
export function convertNumberToProgress(value) {
    if (!Number.isFinite(value) || value < 0 || value > 1)
        throw new RangeError("Invalid progress");
    return value;
}
/** Time and tolerance use the track's own timing unit. */
export function findKeyframeIndex(track, time, tolerance = 0) {
    return track.points.findIndex((point) => Math.abs(point.time - time) <= tolerance);
}
export function upsertKeyframe(track, elapsed, duration, value, tolerance = 0) {
    const time = track.timing === "progress"
        ? Math.max(0, Math.min(1, elapsed / duration))
        : elapsed;
    const epsilon = track.timing === "progress" ? tolerance / duration : tolerance;
    const points = [...track.points];
    const index = findKeyframeIndex(track, time, epsilon);
    if (index >= 0)
        points[index] = { ...points[index], value };
    else {
        const preceding = [...points].reverse().find((point) => point.time < time);
        points.push({
            time,
            value,
            ...(animationValueKind(value) === "color"
                ? { easing: "linear" }
                : {}),
            ...(preceding && holdsUntilNextPoint(preceding)
                ? { easing: "step" }
                : {}),
        });
    }
    return {
        ...track,
        points: points.sort((a, b) => a.time - b.time),
    };
}
/** Presentation only: the stored static transform remains unchanged. */
export function evaluateItemAnimation(item, elapsed, duration) {
    if (!item.animation)
        return item;
    const result = { ...item };
    const audioTrack = isItemControlEnabled(item, "volume")
        ? item.animation.tracks.decibelAdjustment
        : undefined;
    if (audioTrack && (result.type === "audio" || result.type === "timeline")) {
        result.volume = {
            ...(result.volume ?? defaultVolume()),
            level: evaluateKeyframeTrack(audioTrack, elapsed, duration),
        };
    }
    if ("crop" in result && isItemControlEnabled(item, "crop")) {
        const crop = result.crop ?? defaultCrop();
        for (const key of [
            "cropTop",
            "cropRight",
            "cropBottom",
            "cropLeft",
        ]) {
            const track = item.animation.tracks[key];
            if (track)
                result.crop = {
                    ...crop,
                    [key.slice(4).toLowerCase()]: Math.max(0, Math.min(1, evaluateKeyframeTrack(track, elapsed, duration))),
                };
        }
    }
    if (result.type === "audio")
        return result;
    for (const key of [
        "x",
        "y",
        "width",
        "height",
        "rotation",
        "opacity",
    ]) {
        const control = key === "opacity" ? "composite" : "transform";
        if (!isItemControlEnabled(item, control))
            continue;
        const track = item.animation.tracks[`transform.${key}`];
        if (!track)
            continue;
        const value = evaluateKeyframeTrack(track, elapsed, duration);
        if (typeof value !== "number")
            continue;
        const nextValue = key === "opacity"
            ? Math.max(0, Math.min(1, value))
            : key === "width" || key === "height"
                ? Math.max(0, value)
                : value;
        if (key === "opacity") {
            result.composite = {
                ...(result.composite ?? defaultComposite()),
                opacity: nextValue,
            };
        }
        else {
            const property = key === "x" ? "left" : key === "y" ? "top" : key;
            result.transform = { ...result.transform, [property]: nextValue };
        }
    }
    return result;
}
export function itemAnimationPath(property) {
    if ([
        "decibelAdjustment",
        "cropTop",
        "cropRight",
        "cropBottom",
        "cropLeft",
    ].includes(property))
        return property;
    const key = property === "left" ? "x" : property === "top" ? "y" : property;
    return ["x", "y", "width", "height", "rotation", "opacity"].includes(key)
        ? `transform.${key}`
        : undefined;
}
