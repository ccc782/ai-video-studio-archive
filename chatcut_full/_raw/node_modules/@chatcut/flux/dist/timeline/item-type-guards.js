export function isPixelItem(item) {
    return item.type !== "audio";
}
export function isCanvasItem(item) {
    return (item.type === "video" ||
        item.type === "image" ||
        item.type === "gif" ||
        item.type === "motion-graphic");
}
export function isAudioEffectTargetItem(item) {
    return item.type === "audio";
}
/**
 * Items whose content can be trimmed and played back at another rate because it
 * sits on a media stream with its own time axis. Still images, vector
 * documents, generated text or solid fills and captions have no such stream.
 */
export function hasTimedStream(item) {
    return item.type === "audio" || item.type === "gif" || item.type === "video";
}
