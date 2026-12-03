function records(value) {
    return Array.isArray(value)
        ? value.filter((entry) => typeof entry === "object" && entry !== null && !Array.isArray(entry))
        : [];
}
function finiteNumber(value, fallback = 0) {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function allocateEffectId(preferredId, allocatedIds) {
    if (!allocatedIds.has(preferredId)) {
        allocatedIds.add(preferredId);
        return preferredId;
    }
    let suffix = 2;
    while (allocatedIds.has(`${preferredId}:${suffix}`))
        suffix += 1;
    const id = `${preferredId}:${suffix}`;
    allocatedIds.add(id);
    return id;
}
function migrateAudioEffectItems(timeline) {
    const effects = records(timeline.audioEffectItems);
    const audioItems = [
        ...records(timeline.audioItems),
        ...records(timeline.videoItems),
    ]
        .filter((item) => typeof item.id === "string" &&
        typeof item.trackId === "string" &&
        finiteNumber(item.durationFrames) > 0)
        .sort((left, right) => finiteNumber(left.startFrame) - finiteNumber(right.startFrame) ||
        String(left.id).localeCompare(String(right.id)));
    const audioItemsById = new Map(audioItems.map((item) => [String(item.id), item]));
    const tracks = records(timeline.tracks);
    const mediaTracks = tracks.filter((track) => (track.type === "audio" || track.type === "video") &&
        typeof track.id === "string");
    const videoTrackIds = mediaTracks
        .filter((track) => track.type === "video")
        .map((track) => String(track.id));
    const renderAudioTrackOrder = new Map(mediaTracks.map((track) => {
        const trackId = String(track.id);
        return [
            trackId,
            track.type === "video"
                ? mediaTracks.length + videoTrackIds.indexOf(trackId)
                : finiteNumber(track.order),
        ];
    }));
    const allocatedIds = new Set(effects.flatMap((effect) => "target" in effect && typeof effect.id === "string" ? [effect.id] : []));
    const migrated = [];
    for (const effect of effects) {
        if ("target" in effect) {
            migrated.push(effect);
            continue;
        }
        if (typeof effect.id !== "string" || typeof effect.assetId !== "string") {
            continue;
        }
        const explicitTargetId = typeof effect.targetItemId === "string" ? effect.targetItemId : null;
        const explicitTarget = explicitTargetId
            ? audioItemsById.get(explicitTargetId)
            : undefined;
        let targets;
        if (explicitTarget) {
            targets = [explicitTarget];
        }
        else {
            const effectStart = finiteNumber(effect.startFrame);
            const effectEnd = effectStart + Math.max(0, finiteNumber(effect.durationFrames));
            const effectTrackId = typeof effect.trackId === "string" ? effect.trackId : "";
            const effectTrackOrder = renderAudioTrackOrder.get(effectTrackId);
            targets = audioItems.filter((item) => {
                const itemTrackId = String(item.trackId);
                const itemTrackOrder = renderAudioTrackOrder.get(itemTrackId);
                const appliesToTrack = effect.compositionMode === "inline"
                    ? itemTrackId === effectTrackId
                    : effect.compositionMode === "block" &&
                        effectTrackOrder !== undefined &&
                        itemTrackOrder !== undefined &&
                        itemTrackOrder <= effectTrackOrder;
                if (!appliesToTrack)
                    return false;
                const itemStart = finiteNumber(item.startFrame);
                const itemEnd = itemStart + finiteNumber(item.durationFrames);
                return effectStart < itemEnd && itemStart < effectEnd;
            });
        }
        for (const target of targets) {
            const targetId = String(target.id);
            const preferredId = targets.length === 1 ? effect.id : `${effect.id}:target:${targetId}`;
            migrated.push({
                assetId: effect.assetId,
                enabled: effect.enabled,
                id: allocateEffectId(preferredId, allocatedIds),
                propertyOverrides: effect.propertyOverrides,
                sortOrder: effect.sortOrder,
                target: { itemId: targetId, kind: "item" },
                type: "audio-effect",
            });
        }
    }
    return migrated;
}
export function migrateStoredTimelineV1ToV2(timeline) {
    if (!("audioEffectItems" in timeline) &&
        !("audioItems" in timeline) &&
        !("videoItems" in timeline) &&
        !("tracks" in timeline)) {
        return timeline;
    }
    return {
        ...timeline,
        audioEffectItems: migrateAudioEffectItems(timeline),
    };
}
async function migrateStoredProjectV1ToV2(workspace) {
    await workspace.migrateReferencedJson("timelines", (timeline) => migrateStoredTimelineV1ToV2(timeline));
}
export const storedProjectMigrationV1ToV2 = {
    fromVersion: 1,
    migrate: migrateStoredProjectV1ToV2,
    toVersion: 2,
};
