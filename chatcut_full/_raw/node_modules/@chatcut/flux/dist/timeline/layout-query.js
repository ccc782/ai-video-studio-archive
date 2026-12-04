import { isTrackTargetPixelEffect } from "./pixel-effect-target.js";
import { add, convertNumberToFrame, max, subtract, } from "../time.js";
const thumbnailMediaItemTypes = new Set([
    "gif",
    "image",
    "svg",
    "video",
]);
export function hasThumbnailMediaOrTrackEffects(input) {
    return (input.pixelEffects.some((effect) => isTrackTargetPixelEffect(effect) && effect.trackId === input.track.id) ||
        input.track.items.some((id) => input.items[id] && thumbnailMediaItemTypes.has(input.items[id].type)));
}
export function createTimelineLayoutQuery(input) {
    const { tracks, items, pixelEffects } = input;
    const effectTracks = new Set(pixelEffects
        .filter(isTrackTargetPixelEffect)
        .map((effect) => effect.trackId));
    const tracksWithThumbnailMediaOrTrackEffects = new Set();
    const itemTracks = new Map();
    const adjacencies = [];
    let endFrame = convertNumberToFrame(0);
    for (const track of tracks) {
        let hasThumbnailMediaOrEffect = effectTracks.has(track.id);
        for (const id of track.items) {
            const memberships = itemTracks.get(id) ?? new Set();
            memberships.add(track.id);
            itemTracks.set(id, memberships);
            const item = items[id];
            if (!item)
                continue;
            endFrame = max(endFrame, add(item.startFrame, item.durationFrames));
            if (thumbnailMediaItemTypes.has(item.type))
                hasThumbnailMediaOrEffect = true;
        }
        if (hasThumbnailMediaOrEffect)
            tracksWithThumbnailMediaOrTrackEffects.add(track.id);
        const sorted = [...track.items].sort((a, b) => items[a] && items[b]
            ? subtract(items[a].startFrame, items[b].startFrame)
            : 0);
        for (let i = 0; i < sorted.length - 1; i++) {
            const previous = sorted[i], next = sorted[i + 1];
            const left = items[previous], right = items[next];
            if (!left || !right)
                continue;
            const end = add(left.startFrame, left.durationFrames);
            if (right.startFrame === end)
                adjacencies.push({
                    startFrame: end,
                    previousItemId: previous,
                    nextItemId: next,
                    trackId: track.id,
                });
        }
    }
    return {
        contentEndFrame: endFrame,
        adjacentItemBoundaries: adjacencies,
        tracksWithThumbnailMediaOrTrackEffects,
        trackIdsByItemId: itemTracks,
    };
}
