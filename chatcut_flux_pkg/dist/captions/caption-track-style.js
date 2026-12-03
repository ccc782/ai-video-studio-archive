import { mergeCaptionStyles } from "./caption-emphasis.js";
export function getCaptionTrack(item, trackId) {
    return (item.captionModel?.tracks.find((track) => track.id === trackId) ?? null);
}
export function resolveCaptionTrackItem(item, trackId) {
    const track = getCaptionTrack(item, trackId);
    if (!track)
        return item;
    const effective = mergeCaptionStyles(item, track.style ?? {});
    if (track.height !== undefined)
        effective.height = track.height;
    if (track.left !== undefined)
        effective.left = track.left;
    if (track.top !== undefined)
        effective.top = track.top;
    if (track.width !== undefined)
        effective.width = track.width;
    return effective;
}
