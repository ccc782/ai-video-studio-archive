import { frameRangesOverlap } from "./timeline-range.js";
export function getAllTracks(timeline) {
    return [...timeline.videoTracks, ...timeline.audioTracks];
}
export function createTimelineTrack(trackType, items = []) {
    return {
        hidden: false,
        id: crypto.randomUUID(),
        items,
        locked: false,
        muted: false,
        type: trackType,
    };
}
export function buildTrackByItemId(tracks) {
    const map = new Map();
    for (const track of tracks) {
        for (const itemId of track.items)
            map.set(itemId, track.id);
    }
    return map;
}
export function mergeTracksForEngine(videoTracks, audioTracks) {
    return [...videoTracks, ...audioTracks];
}
export function splitTracks(tracks) {
    const videoTracks = [];
    const audioTracks = [];
    for (const track of tracks) {
        if (track.type === "audio")
            audioTracks.push(track);
        else
            videoTracks.push(track);
    }
    return { audioTracks, videoTracks };
}
export function isTrackPositionBusy({ durationFrames, items, startFrame, track, }) {
    return track.items.find((itemId) => {
        const item = items[itemId];
        if (!item)
            return false;
        return frameRangesOverlap({
            durationFrames: item.durationFrames,
            startFrame: item.startFrame,
        }, { durationFrames, startFrame });
    });
}
