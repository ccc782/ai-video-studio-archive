function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function migrateStoredTimelineV4ToV5(resource) {
    if (!Array.isArray(resource.pixelEffectItems))
        return resource;
    const targetItems = ["gifItems", "imageItems", "videoItems"].flatMap((key) => Array.isArray(resource[key])
        ? resource[key].filter(isRecord)
        : []);
    return {
        ...resource,
        pixelEffectItems: resource.pixelEffectItems.flatMap((value) => {
            if (!isRecord(value))
                return [value];
            const { compositionMode, targetItemId, trackId, ...effect } = value;
            const start = typeof effect.startFrame === "number" ? effect.startFrame : 0;
            const duration = typeof effect.durationFrames === "number" ? effect.durationFrames : 0;
            if (compositionMode === "inline" && typeof targetItemId !== "string") {
                const matches = targetItems.filter((item) => {
                    const itemStart = typeof item.startFrame === "number" ? item.startFrame : 0;
                    const itemDuration = typeof item.durationFrames === "number" ? item.durationFrames : 0;
                    return (item.trackId === trackId &&
                        start < itemStart + itemDuration &&
                        itemStart < start + duration);
                });
                if (matches.length > 0) {
                    return matches.map((item) => {
                        const itemStart = item.startFrame;
                        const overlapStart = Math.max(start, itemStart);
                        const overlapEnd = Math.min(start + duration, itemStart + item.durationFrames);
                        return {
                            ...effect,
                            ...(matches.length > 1
                                ? { id: `${String(effect.id)}:target:${String(item.id)}` }
                                : {}),
                            startFrame: overlapStart - itemStart,
                            durationFrames: overlapEnd - overlapStart,
                            target: { kind: "item", itemId: item.id },
                        };
                    });
                }
                return [];
            }
            if (typeof targetItemId === "string" && compositionMode !== "block") {
                const item = targetItems.find((candidate) => candidate.id === targetItemId);
                if (!item)
                    return [];
                return [{ ...effect, target: { kind: "item", itemId: targetItemId } }];
            }
            return [{ ...effect, target: { kind: "track", trackId } }];
        }),
    };
}
export function migrateStoredPixelEffectAssetV4ToV5(resource) {
    if (resource.type !== "pixel-effect" || resource.runtime !== undefined) {
        return resource;
    }
    const hasLutProperty = Array.isArray(resource.properties) &&
        resource.properties.some((property) => isRecord(property) && property.type === "lut");
    return hasLutProperty ? { ...resource, runtime: { kind: "lut" } } : resource;
}
async function migrateStoredProjectV4ToV5(workspace) {
    await workspace.migrateReferencedJson("timelines", (resource) => migrateStoredTimelineV4ToV5(resource));
    await workspace.migrateReferencedJson("pixelEffectAssets", (resource) => migrateStoredPixelEffectAssetV4ToV5(resource));
}
export const storedProjectMigrationV4ToV5 = {
    fromVersion: 4,
    migrate: migrateStoredProjectV4ToV5,
    toVersion: 5,
};
