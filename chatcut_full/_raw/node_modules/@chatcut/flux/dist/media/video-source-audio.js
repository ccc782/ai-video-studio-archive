import { defaultVolume } from "../item-controls.js";
import { convertNumberToFrame } from "../time.js";
export function audioItemFromVideo(video, id) {
    return {
        id,
        type: "audio",
        assetId: video.assetId,
        audioPitchMode: "preservePitch",
        volume: defaultVolume(),
        ...(video.enabled === undefined ? {} : { enabled: video.enabled }),
        durationFrames: video.durationFrames,
        fadeInDurationFrames: convertNumberToFrame(0),
        fadeOutDurationFrames: convertNumberToFrame(0),
        ...(video.speed ? { speed: video.speed } : {}),
        ...(video.direction !== undefined ? { direction: video.direction } : {}),
        sourceIn: video.sourceIn,
        startFrame: video.startFrame,
    };
}
