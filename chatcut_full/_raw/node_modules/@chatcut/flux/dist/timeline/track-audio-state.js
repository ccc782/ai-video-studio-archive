export function getSoloedAudioTrackIds(timeline) {
    return new Set(timeline.audioTracks.filter((track) => track.solo).map((track) => track.id));
}
/** Resolve Solo changes the audible mix without rewriting any Mute buttons. */
export function isTrackAudioMuted(track, soloedTrackIds) {
    return (track.muted || (soloedTrackIds.size > 0 && !soloedTrackIds.has(track.id)));
}
