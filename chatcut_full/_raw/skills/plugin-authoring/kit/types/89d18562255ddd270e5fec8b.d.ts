import type { Frame, Microseconds, FluxError } from "./primitives.js";
/**
 * Whether a native export session ran. Failure detail belongs in error.code;
 * the native side maps its internal ExportSessionStatus to this outcome.
 */
export type ExportSessionStatus = "completed" | "failed" | "not_started";
export type FrameSequenceExportResult = {
    durationFrames?: number;
    exportedFrames: number;
    frameRate?: {
        denominator: number;
        numerator: number;
    };
    ok: true;
    outputDir: string;
    outputType: "png_sequence";
    queuedFrames: number;
    status: ExportSessionStatus;
    timedOut: boolean;
} | {
    durationFrames?: number;
    error: FluxError;
    exportedFrames: number;
    frameRate?: {
        denominator: number;
        numerator: number;
    };
    ok: false;
    outputDir?: string;
    outputType: "png_sequence";
    queuedFrames: number;
    status?: ExportSessionStatus;
    timedOut: boolean;
};
export type FrameCaptureOptions = {
    filePrefix?: string;
    frames: number[];
    outputDir: string;
};
export type ColorSampleOptions = {
    frame: number;
    /** Normalized composition coordinates, excluding Viewer padding. */
    point: {
        x: number;
        y: number;
    };
    target: {
        correctionId: string;
        id: string;
        kind: "item-color";
    } | {
        id: string;
        kind: "effect-input";
    };
};
export type ColorSampleResult = {
    hueDegrees: number | null;
    neutral: boolean;
    ok: true;
    /** Straight encoded Rec.709 RGB entering Color selection. */
    rgba: [number, number, number, number];
    weights: [number, number, number, number, number, number, number, number];
} | {
    error: FluxError;
    ok: false;
};
export type FrameCaptureResult = {
    capturedFrames: number;
    durationFrames: Frame;
    frameRate: {
        denominator: number;
        numerator: number;
    };
    frames: Array<{
        frame: number;
        path: string;
        timestamp: Microseconds;
    }>;
    ok: true;
    outputDir: string;
    outputType: "png_frames";
    revision: number;
    status: CaptureStatus;
    timedOut: boolean;
} | {
    capturedFrames: number;
    durationFrames?: number;
    error: FluxError;
    frameRate?: {
        denominator: number;
        numerator: number;
    };
    frames: Array<{
        frame: number;
        path: string;
        timestamp: Microseconds;
    }>;
    ok: false;
    outputDir: string;
    outputType: "png_frames";
    revision?: number;
    status: CaptureStatus;
    timedOut: boolean;
};
export type VideoExportFormat = "mov_prores_4444" | "mp4_h264" | "mp4_rec2100_hlg";
export { supportsLinuxVideoFormat } from "../export/linux-video-formats.js";
export type VideoBitrateMode = "lower" | "recommended" | "higher" | "custom";
export type VideoExportOptions = {
    endFrameExclusive?: number;
    format?: VideoExportFormat;
    height?: number;
    outputFile: string;
    startFrame?: number;
    /** Target bits per second, required only for custom mode (100,000–1,000,000,000). */
    videoBitrate?: number;
    videoBitrateMode?: VideoBitrateMode;
    width?: number;
    writeAudioTrack: boolean;
};
export type GraphicsSupportResult = {
    supported: true;
} | {
    error: FluxError;
    supported: false;
};
export type ExportFileInfo = {
    deviceId?: string;
    errorMessage?: string;
    errorNumber?: number;
    fileId?: string;
    kind: "file" | "directory" | "symlink" | "other" | "missing" | "unreadable";
    sizeBytes?: number;
};
export type ExportOutputInfo = {
    afterFinalize?: ExportFileInfo;
    afterReplaceTarget?: ExportFileInfo;
    audioAppendFailures?: number;
    audioFramesAppended?: number;
    audioMarkedFinished?: boolean;
    beforeFinalize?: ExportFileInfo;
    beforeReplaceSource?: ExportFileInfo;
    beforeReplaceTarget?: ExportFileInfo;
    expectedInputCount?: number;
    finalizationDurationMs?: number;
    finishToFinalizationStartMs?: number;
    lastAppendErrorCode?: number;
    lastAppendErrorDomain?: string;
    lastAppendErrorMessage?: string;
    markedInputCount?: number;
    replaceError?: string;
    replaceSucceeded?: boolean;
    videoAppendFailures?: number;
    videoFramesAppended?: number;
    videoMarkedFinished?: boolean;
    writer: string;
    writerError?: string;
    writerErrorCode?: number;
    writerErrorDomain?: string;
    writerStatus?: number;
    writerStatusName?: string;
};
export type VideoExportResult = {
    audioCodec: "aac" | "none" | "pcm_s16le";
    colorSpace: "bt709" | "rec2100_hlg";
    exportedFrames: number;
    format: VideoExportFormat;
    frameRate: number;
    hasAlpha: boolean;
    height: number;
    ok: true;
    outputFile: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "mov" | "mp4";
    pixelFormat: "yuva444p12le" | "yuv420p" | "yuv420p10le";
    queuedFrames: number;
    status: ExportSessionStatus;
    timedOut: boolean;
    videoCodec: "h264" | "hevc" | "prores";
    videoProfile: "4444" | "high" | "main10";
    width: number;
} | {
    audioCodec?: "aac" | "none" | "pcm_s16le";
    colorSpace?: "bt709" | "rec2100_hlg";
    error: FluxError;
    exportedFrames: number;
    format: VideoExportFormat;
    frameRate?: number;
    hasAlpha?: boolean;
    height?: number;
    ok: false;
    outputFile?: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "mov" | "mp4";
    pixelFormat?: "yuva444p12le" | "yuv420p" | "yuv420p10le";
    queuedFrames: number;
    status?: ExportSessionStatus;
    timedOut: boolean;
    videoCodec?: "h264" | "hevc" | "prores";
    videoProfile?: "4444" | "high" | "main10";
    width?: number;
};
export type AudioExportFormat = "aac" | "flac" | "mp3" | "wav";
export type AudioExportOptions = {
    audioBitrate?: number;
    endFrameExclusive?: number;
    format: AudioExportFormat;
    outputFile: string;
    startFrame?: number;
};
export type ExportProgressEvent = {
    exportedFrames: number;
    /** Advances only when native input samples or encoded output advance. */
    progressRevision?: number;
    slowExport: boolean;
    status: "exporting" | "finalizing";
    totalFrames: number;
};
export type AudioExportResult = {
    audioBitrate: number;
    audioCodec: "aac";
    channels: number;
    exportedFrames: number;
    format: "aac";
    ok: true;
    outputFile: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "m4a";
    sampleRate: number;
    status: ExportSessionStatus;
    timedOut: boolean;
} | {
    audioBitrate?: number;
    audioCodec?: "aac";
    channels?: number;
    error: FluxError;
    exportedFrames: number;
    format: "aac";
    ok: false;
    outputFile?: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "m4a";
    sampleRate?: number;
    status?: ExportSessionStatus;
    timedOut: boolean;
} | {
    audioCodec: "flac";
    channels: number;
    exportedFrames: number;
    format: "flac";
    ok: true;
    outputFile: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "flac";
    sampleRate: number;
    status: ExportSessionStatus;
    timedOut: boolean;
} | {
    audioCodec?: "flac";
    channels?: number;
    error: FluxError;
    exportedFrames: number;
    format: "flac";
    ok: false;
    outputFile?: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "flac";
    sampleRate?: number;
    status?: ExportSessionStatus;
    timedOut: boolean;
} | {
    audioBitrate: number;
    audioCodec: "mp3";
    channels: number;
    exportedFrames: number;
    format: "mp3";
    ok: true;
    outputFile: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "mp3";
    sampleRate: number;
    status: ExportSessionStatus;
    timedOut: boolean;
} | {
    audioBitrate?: number;
    audioCodec?: "mp3";
    channels?: number;
    error: FluxError;
    exportedFrames: number;
    format: "mp3";
    ok: false;
    outputFile?: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "mp3";
    sampleRate?: number;
    status?: ExportSessionStatus;
    timedOut: boolean;
} | {
    audioCodec: "pcm_s16le";
    bitsPerSample: 16;
    channels: 2;
    exportedFrames: number;
    format: "wav";
    ok: true;
    outputFile: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "wav";
    sampleRate: 48000;
    status: ExportSessionStatus;
    timedOut: boolean;
} | {
    audioCodec?: "pcm_s16le";
    bitsPerSample?: 16;
    channels?: 2;
    error: FluxError;
    exportedFrames: number;
    format: "wav";
    ok: false;
    outputFile?: string;
    outputFileInfo?: ExportOutputInfo;
    outputType: "wav";
    sampleRate?: 48000;
    status?: ExportSessionStatus;
    timedOut: boolean;
};
export type CaptureCommand = {
    command: "create";
} | {
    command: "close";
    owner: string;
} | {
    command: "cancel";
    id: string;
    owner: string;
} | {
    command: "capture";
    id: string;
    model: import("./models.js").RenderProjectModel;
    options: FrameCaptureOptions;
    owner: string;
};
export type CaptureStatus = "ok" | "busy" | "invalid-request" | "pipeline-unavailable" | "decode-failed" | "capture-failed" | "preparation-failed" | "canceled" | "closed" | "timed-out";
export type ExportCommand = {
    command: "create";
} | {
    command: "close";
    owner: string;
} | {
    command: "cancel";
    id: string;
    owner: string;
} | {
    command: "video";
    id: string;
    model: import("./models.js").RenderProjectModel;
    options: VideoExportOptions;
    owner: string;
} | {
    command: "audio";
    id: string;
    model: import("./models.js").RenderProjectModel;
    options: AudioExportOptions;
    owner: string;
} | {
    command: "frame-sequence";
    id: string;
    model: import("./models.js").RenderProjectModel;
    options: {
        outputDir: string;
    };
    owner: string;
};
export type ExportEvent = import("./processing-command.js").ProcessingOperationEvent | (ExportProgressEvent & {
    exportDurationSeconds: number;
    kind: "progress";
    slowThresholdSeconds: number;
    timeoutThresholdSeconds: number;
});
