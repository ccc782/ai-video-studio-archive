import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
// Historical easing defaults must not change with the runtime color parser.
function isAnimationColorV23(value) {
    if (typeof value !== "string")
        return false;
    const color = value.trim();
    if (/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color))
        return true;
    const match = /^(rgb|rgba)\(([^()]+)\)$/.exec(color);
    if (!match)
        return false;
    const parts = match[2].split(",").map((part) => part.trim());
    if (parts.length !== (match[1] === "rgba" ? 4 : 3) ||
        parts.some((part) => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(part)))
        return false;
    return parts
        .map(Number)
        .every((value, index) => Number.isFinite(value) &&
        value >= 0 &&
        value <= (index === 3 ? 1 : 255));
}
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/**
 * v24 collects the project-shape changes that dropped duplicated concepts:
 *
 * - keyframe points carried `interpolation: "linear" | "discrete"` next to
 *   their easing; a held segment is now `easing: "step"`;
 * - mask tools lived in two authored lists (`mask`, `maskCorrections`); the
 *   tool kind now decides the section, so the lists merge into `mask`.
 */
function migrateAnimation(animation) {
    if (!isRecord(animation) || !isRecord(animation.tracks))
        return animation;
    const tracks = {};
    for (const [path, track] of Object.entries(animation.tracks)) {
        if (!isRecord(track) || !Array.isArray(track.points)) {
            tracks[path] = track;
            continue;
        }
        tracks[path] = {
            ...track,
            points: track.points.map((point) => {
                if (!isRecord(point))
                    return point;
                if (point.interpolation !== undefined) {
                    const { interpolation, ...rest } = point;
                    if (interpolation !== "discrete")
                        return rest;
                    return rest.easing === undefined ? { ...rest, easing: "step" } : rest;
                }
                // A color point without either field used to hold: colors defaulted to
                // discrete before easing existed.
                if (point.easing === undefined && isAnimationColorV23(point.value))
                    return { ...point, easing: "step" };
                return point;
            }),
        };
    }
    return { ...animation, tracks };
}
function migrateMaskSections(overrides) {
    if (!isRecord(overrides) || !Array.isArray(overrides.maskCorrections))
        return overrides;
    const { maskCorrections, ...rest } = overrides;
    const mask = Array.isArray(overrides.mask) ? overrides.mask : [];
    return { ...rest, mask: [...mask, ...maskCorrections] };
}
function migrateAnimationOwner(owner) {
    if (!isRecord(owner))
        return owner;
    const next = { ...owner };
    if (next.animation !== undefined)
        next.animation = migrateAnimation(next.animation);
    if (next.propertyOverrides !== undefined)
        next.propertyOverrides = migrateMaskSections(next.propertyOverrides);
    return next;
}
/** Every array of items, effects or transitions that can carry an animation. */
const ANIMATED_ARRAYS = [
    "audioItems",
    "videoItems",
    "imageItems",
    "gifItems",
    "svgItems",
    "textItems",
    "solidItems",
    "motionGraphicItems",
    "timelineItems",
    "audioEffectItems",
    "audioTransitionItems",
    "pixelEffectItems",
    "pixelTransitionItems",
];
export function migrateKeyframeInterpolationV23ToV24(value) {
    if (!isRecord(value))
        return value;
    const document = { ...value };
    for (const key of ANIMATED_ARRAYS) {
        const list = document[key];
        if (Array.isArray(list))
            document[key] = list.map(migrateAnimationOwner);
    }
    if (Array.isArray(document.timelines))
        document.timelines = document.timelines.map(migrateKeyframeInterpolationV23ToV24);
    return document;
}
export const storedProjectMigrationV23ToV24 = {
    fromVersion: 23,
    toVersion: 24,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateKeyframeInterpolationV23ToV24(document));
    },
};
