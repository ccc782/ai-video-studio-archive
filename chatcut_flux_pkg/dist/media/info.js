/** Keeps only the probe details that an asset does not already store. */
export function toMediaInfo(info) {
    return {
        audioChannels: info.audioChannels,
        audioCodec: info.audioCodec,
        audioSampleRate: info.audioSampleRate,
        audioStreamEndTimestamp: info.audioStreamEndTimestamp,
        audioStreamStartTimestamp: info.audioStreamStartTimestamp,
        containerFormat: info.containerFormat,
        frameRate: info.frameRate,
        hasAlpha: info.hasAlpha,
        videoCodec: info.videoCodec,
        videoStreamEndTimestamp: info.videoStreamEndTimestamp,
        ...(info.timecode ? { timecode: info.timecode } : {}),
        ...(info.colorDescriptor ? { colorDescriptor: info.colorDescriptor } : {}),
    };
}
