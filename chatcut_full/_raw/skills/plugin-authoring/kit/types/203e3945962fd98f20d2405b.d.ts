import type { JsonValue } from "./primitives.js";
import type { Microseconds, FluxError } from "./primitives.js";
import type { PixelCapabilityDeclaration } from "./effects.js";
import type { MotionGraphicCodeInput } from "./code-input.js";
export type ResourceTaskReceipt = {
    outstandingTasks?: number;
    requestedOutputCount?: number;
    requestId: string;
    taskId: string;
} & ({
    error?: never;
    status: "accepted";
} | {
    error?: never;
    status: "cancelled";
} | {
    error: FluxError;
    status: "failed";
});
export type ThumbnailFrames = {
    assetId: string;
    contentSha256?: string;
    height: number;
    timestamps: Microseconds[];
} & ({
    kind: "gif" | "image" | "video";
    path: string;
} | {
    kind: "svg";
    path: string;
} | (Omit<MotionGraphicCodeInput, "height"> & {
    renderHeight: number;
}) | {
    capabilities?: PixelCapabilityDeclaration[];
    kind: "pixel-effect";
    path: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
    runtime?: {
        kind: "web" | "lut" | "html" | "remotion";
    };
} | {
    kind: "pixel-transition";
    path: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
    runtime?: {
        kind: "web" | "html" | "remotion";
    };
} | {
    kind: "pixel-effect" | "pixel-transition";
    processorAssetId: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
});
export type ThumbnailRequest = ThumbnailFrames & {
    requestId: string;
};
export type WaveformRequest = {
    assetId: string;
    contentSha256?: string;
    requestId: string;
    sourcePath: string;
};
export interface ThumbnailEvent {
    assetId: string;
    error?: FluxError;
    executionDurationMs?: number;
    height?: number;
    kind: "task-failed" | "task-started" | "thumbnail-ready";
    path?: string;
    queueDurationMs?: number;
    requestId: string;
    taskId: string;
    timestamp?: Microseconds;
    width?: number;
}
export interface WaveformEvent {
    assetId: string;
    channels?: number;
    error?: FluxError;
    executionDurationMs?: number;
    kind: "task-failed" | "task-started" | "waveform-ready";
    path?: string;
    peakCount?: number;
    queueDurationMs?: number;
    requestId: string;
    sampleRate?: number;
    samplesPerPeak?: number;
    taskId: string;
}
export type ThumbnailRendererEvent = Omit<ThumbnailEvent, "path"> & {
    resourceId?: string;
};
export type WaveformRendererEvent = Omit<WaveformEvent, "path"> & {
    resourceId?: string;
};
