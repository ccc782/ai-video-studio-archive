import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
export function migrateTimeDocumentV11ToV12(value) {
    if (!isRecord(value))
        return value;
    const document = { ...value };
    if (Array.isArray(value.timelines))
        document.timelines = value.timelines.map(migrateTimeDocumentV11ToV12);
    for (const key of ["audioItems", "gifItems", "videoItems"]) {
        const items = value[key];
        if (!Array.isArray(items))
            continue;
        document[key] = items.map((item) => {
            if (!isRecord(item) ||
                !isRecord(item.speed) ||
                item.speed.mode !== "curve" ||
                !Array.isArray(item.speed.points))
                return item;
            return {
                ...item,
                speed: {
                    ...item.speed,
                    points: item.speed.points.map((point) => {
                        if (!isRecord(point) || !("sourceTimeUs" in point))
                            return point;
                        const { sourceTimeUs, ...rest } = point;
                        return {
                            ...rest,
                            sourceTimestamp: isFiniteNumber(rest.sourceTimestamp)
                                ? rest.sourceTimestamp
                                : sourceTimeUs,
                        };
                    }),
                },
            };
        });
    }
    if (Array.isArray(value.pixelEffectItems)) {
        document.pixelEffectItems = value.pixelEffectItems.map((item) => {
            // Frozen built-in identities; arbitrary custom effects own their properties.
            if (!isRecord(item) ||
                (item.assetId !== "builtin:effect-zoom" &&
                    item.assetId !== "builtin:effect-face-tracking-zoom"))
                return item;
            const effect = { ...item };
            const properties = isRecord(item.propertyOverrides)
                ? { ...item.propertyOverrides }
                : undefined;
            const animation = isRecord(item.animation) ? item.animation : undefined;
            const tracks = animation && isRecord(animation.tracks)
                ? { ...animation.tracks }
                : undefined;
            for (const [legacyFrames, legacySeconds, current] of [
                ["easeInFrames", "easeInDurationInSeconds", "easeInDurationSeconds"],
                ["easeOutFrames", "easeOutDurationInSeconds", "easeOutDurationSeconds"],
            ]) {
                if (properties) {
                    const seconds = properties[legacySeconds];
                    const frames = properties[legacyFrames];
                    if (!isFiniteNumber(properties[current])) {
                        if (isFiniteNumber(seconds))
                            properties[current] = seconds;
                        // v11 renderers interpret legacy frames at 30 fps, independent of project fps.
                        else if (isFiniteNumber(frames))
                            properties[current] = Math.max(0, frames) / 30;
                    }
                    delete properties[legacySeconds];
                    delete properties[legacyFrames];
                }
                if (tracks) {
                    const currentPath = `properties.${current}`;
                    const secondsPath = `properties.${legacySeconds}`;
                    const framesPath = `properties.${legacyFrames}`;
                    if (!(currentPath in tracks)) {
                        if (secondsPath in tracks)
                            tracks[currentPath] = tracks[secondsPath];
                        else if (isRecord(tracks[framesPath])) {
                            const track = tracks[framesPath];
                            tracks[currentPath] = {
                                ...track,
                                ...(Array.isArray(track.points)
                                    ? {
                                        points: track.points.map((point) => isRecord(point) && isFiniteNumber(point.value)
                                            ? { ...point, value: Math.max(0, point.value) / 30 }
                                            : point),
                                    }
                                    : {}),
                            };
                        }
                    }
                    delete tracks[secondsPath];
                    delete tracks[framesPath];
                }
            }
            if (properties)
                effect.propertyOverrides = properties;
            if (tracks)
                effect.animation = { ...animation, tracks };
            return effect;
        });
    }
    return document;
}
export const storedProjectMigrationV11ToV12 = {
    fromVersion: 11,
    toVersion: 12,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateTimeDocumentV11ToV12(document));
    },
};
