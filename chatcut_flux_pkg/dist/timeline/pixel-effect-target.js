export function isTrackTargetPixelEffect(effect) {
    return effect.target.kind === "track" && effect.trackId !== null;
}
