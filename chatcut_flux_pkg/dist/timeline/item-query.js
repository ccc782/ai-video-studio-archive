import { add } from "../time.js";
import { lowerBound } from "../lower-bound.js";
/** Build once for a synchronous read pass; rebuild when model inputs change. */
export function createTimelineItemQuery(input) {
    let tracksByItem;
    function itemTrack(id) {
        if (!tracksByItem) {
            tracksByItem = new Map();
            for (const track of input.tracks) {
                for (const itemId of track.items) {
                    if (!tracksByItem.has(itemId))
                        tracksByItem.set(itemId, track);
                }
            }
        }
        return tracksByItem.get(id);
    }
    const audioByItem = new Map();
    const audioByTrack = new Map();
    let masterAudioCount = 0;
    for (const effect of input.audioEffects) {
        const target = effect.target;
        if (target.kind === "master")
            masterAudioCount++;
        else {
            const counts = target.kind === "item" ? audioByItem : audioByTrack;
            const id = target.kind === "item" ? target.itemId : target.trackId;
            counts.set(id, (counts.get(id) ?? 0) + 1);
        }
    }
    const pixelsByTrack = new Map();
    for (const effect of input.pixelEffects) {
        if (effect.trackId === null)
            continue;
        let track = pixelsByTrack.get(effect.trackId);
        if (!track) {
            track = {
                count: 0,
                starts: [],
                ends: [],
                items: new Map(),
            };
            pixelsByTrack.set(effect.trackId, track);
        }
        track.count++;
        const end = add(effect.startFrame, effect.durationFrames);
        if (effect.target.kind === "item") {
            if (end <= 0)
                continue;
            const starts = track.items.get(effect.target.itemId) ?? [];
            starts.push(effect.startFrame);
            track.items.set(effect.target.itemId, starts);
        }
        else {
            track.starts.push(effect.startFrame);
            track.ends.push(end);
        }
    }
    for (const track of pixelsByTrack.values()) {
        track.starts.sort((a, b) => a - b);
        track.ends.sort((a, b) => a - b);
        for (const starts of track.items.values())
            starts.sort((a, b) => a - b);
    }
    return {
        itemTrack,
        audioTrackCount: (id) => audioByTrack.get(id) ?? 0,
        masterAudioCount,
        pixelTrackCount: (id) => pixelsByTrack.get(id)?.count ?? 0,
        countItemEffects(item) {
            const audio = audioByItem.get(item.id) ?? 0;
            if (pixelsByTrack.size === 0)
                return audio;
            const owner = itemTrack(item.id);
            const pixels = owner && pixelsByTrack.get(owner.id);
            if (!pixels)
                return audio;
            const attached = pixels.items.get(item.id);
            return (audio +
                (attached ? lowerBound(attached, item.durationFrames) : 0) +
                lowerBound(pixels.starts, add(item.startFrame, item.durationFrames)) -
                lowerBound(pixels.ends, item.startFrame, true));
        },
    };
}
