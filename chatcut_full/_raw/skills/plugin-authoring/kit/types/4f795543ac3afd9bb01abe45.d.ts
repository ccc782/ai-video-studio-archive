import type { Seconds, Microseconds, FluxError } from "./primitives.js";
/** Color identifiers read from embedded media metadata. */
import type { MediaGifInfo, MediaImageInfo, MediaStreamInfo } from "./assets-schema.js";
/** Video: first PTS at or after the request. GIF: displayed sample. Image: zero. */
export type MediaFrameTimestampResult = {
    ok: true;
    timestamp: Microseconds;
} | {
    error: FluxError;
    ok: false;
};
/** Details captured by a probe, excluding fields the asset already stores. */
export type MediaInfo = MediaGifInfo | MediaImageInfo | MediaStreamInfo;
type MediaFileCommon = {
    /** Sampled-file identity; see `docs/renderer/audio/audio-decoding.md`. */
    contentSha256: string;
    duration: Microseconds;
    hasAudio: boolean;
    hasVideo: boolean;
    height: number;
    width: number;
};
/** Full probe result returned by the media reader. */
export type MediaFileInfo = (MediaGifInfo & MediaFileCommon & {
    kind: "gif";
}) | (MediaImageInfo & MediaFileCommon & {
    kind: "image";
}) | (MediaStreamInfo & MediaFileCommon & {
    kind: "audio" | "video";
});
export type MediaFileInfoResult = ({
    ok: true;
} & MediaFileInfo) | {
    error: FluxError;
    ok: false;
};
export type AudioTranscodeOptions = {
    audioBitrate?: number;
    endTimeSeconds?: Seconds;
    /** Defaults to the source's channel count, clamped to mono/stereo. */
    outputChannelCount?: 1 | 2;
    outputFile: string;
    /** Synthesize trailing silence through the requested range end. */
    padToRangeEnd?: boolean;
    /** Defaults to max(0, the first audio packet timestamp). */
    startTimeSeconds?: Seconds;
    taskId?: string;
};
export type AudioDecodeOptions = {
    endTimeSeconds?: Seconds;
    /** Defaults to mono. */
    outputChannelCount?: 1 | 2;
    /** Atomic interleaved Float32 little-endian output. */
    outputFile: string;
    /** Synthesize trailing silence through the requested range end. */
    padToRangeEnd?: boolean;
    /** Defaults to zero so native source-timeline gaps are preserved. */
    startTimeSeconds?: Seconds;
    taskId?: string;
};
export type AudioDecodeResult = {
    audioFramesWritten: number;
    channels: 1 | 2;
    durationSeconds: Seconds;
    format: "f32le";
    ok: true;
    outputFile: string;
    sampleRate: 48000;
    sourceAudioStartTimestampSeconds: Seconds;
    sourceRangeEndSeconds: Seconds;
    sourceRangeStartSeconds: Seconds;
} | {
    error: FluxError;
    ok: false;
};
export type AudioTranscodeResult = {
    audioBitrate: number;
    audioCodec: "opus";
    audioFramesWritten: number;
    channels: 1 | 2;
    durationSeconds: Seconds;
    format: "ogg";
    ok: true;
    outputFile: string;
    outputType: "ogg";
    sampleRate: 48000;
    sourceAudioStartTimestampSeconds: Seconds;
    sourceRangeEndSeconds: Seconds;
    sourceRangeStartSeconds: Seconds;
} | {
    error: FluxError;
    ok: false;
};
export {};
