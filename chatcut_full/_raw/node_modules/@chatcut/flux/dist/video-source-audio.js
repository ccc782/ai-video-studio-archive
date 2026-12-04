/**
 * Uses the probe captured at import when present, otherwise the stored
 * boolean. Projects written before `mediaInfo` existed have no probe and
 * fall back to whatever `hasAudio` recorded.
 */
export function videoSourceAudioPresence(asset) {
    const info = asset?.mediaInfo;
    if (info) {
        if ((typeof info.audioChannels === "number" &&
            Number.isFinite(info.audioChannels) &&
            info.audioChannels > 0) ||
            (typeof info.audioCodec === "string" && info.audioCodec.trim().length > 0)) {
            return "present";
        }
        return "absent";
    }
    if (asset?.hasAudio === true)
        return "present";
    if (asset?.hasAudio === false)
        return "absent";
    return "unresolved";
}
