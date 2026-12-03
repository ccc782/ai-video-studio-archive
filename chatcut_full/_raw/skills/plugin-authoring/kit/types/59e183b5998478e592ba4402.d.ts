import type { AppearanceSettings } from "../appearance/settings.js";
import type { MediaIdentity } from "./models.js";
import type { ProcessingCapability, ProcessingCapabilityForPipeline } from "./processing-capabilities.js";
export type { ProcessingCapability, ManagedProcessingCapability, } from "./processing-capabilities.js";
import type { Microseconds, FluxError } from "./primitives.js";
export { ITEM_MEDIA_CAPABILITIES } from "./processing-capabilities.ts";
export type { ItemMediaCapability } from "./processing-capabilities.js";
import type { ItemMediaCapability } from "./processing-capabilities.js";
export declare const SMART_OBJECT_MAX_PROMPT_POINTS = 64;
export declare const SMART_OBJECT_MAX_REFINEMENTS = 32;
export type SmartObjectMattePoint = {
    positive?: boolean;
    step?: number;
    x: number;
    y: number;
};
export type ProcessingProgressRange = {
    duration: Microseconds;
    start: Microseconds;
    state: "failed" | "pending" | "processing";
};
export type SeededProcessingCapability = "smart-object-matte" | "object-tracking" | "planar-tracking";
export type ProcessingResultCoverage = {
    cacheKey: string;
    endTimestamp: Microseconds;
    processorType: string;
    startTimestamp: Microseconds;
};
export type ProcessingCoverageEvent = {
    coverage: ProcessingResultCoverage[];
    kind: "completed";
} | {
    cacheKey: string;
    endTimestamp: Microseconds;
    kind: "invalidated";
    processorType: string;
    startTimestamp: Microseconds;
    wholeMedia?: boolean;
};
export type CapabilityProcessingProgress = {
    capabilityId?: string;
    capabilityProgress?: Record<string, {
        error?: FluxError;
        inferencePerformed?: boolean;
        modelDownloadProgress?: number;
        phase?: CapabilityProcessingProgress["phase"];
        processedFrames?: number;
        progress?: number;
        ranges: ProcessingProgressRange[];
        status: CapabilityProcessingProgress["status"];
        totalFrames?: number;
        type: ProcessingCapability;
    }>;
    /** Present only for a completion produced by actual task execution. */
    completionId?: string;
    consumerItemId: string;
    error?: FluxError;
    /** This attempt executed inference; cache reads and downloads do not count. */
    inferencePerformed?: boolean;
    modelDownloadProgress?: number;
    phase?: "model-download" | "processing";
    processedFrames?: number;
    progress?: number;
    projectId: string;
    ranges: ProcessingProgressRange[];
    revision: number;
    status: "awaiting-input" | "cancelled" | "completed" | "failed" | "processing";
    taskIds?: string[];
    timelineId: string;
    totalFrames?: number;
};
export type MediaProcessingProgress = Omit<CapabilityProcessingProgress, "consumerItemId" | "status"> & {
    itemId: string;
    processorType: ProcessingCapability;
    status: "awaiting-input" | "cancelled" | "completed" | "failed" | "processing";
};
export interface FaceTrackingRequest {
    processorType: "face-tracking";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
}
export interface CameraMotionRequest {
    processorType: "camera-motion";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
}
/** Silent ProRes guide; frame cadence and dimensions follow the source. */
export interface DepthGuideRequest {
    outputPath: string;
    processorType: "depth-guide";
    ranges: ProcessingInterval[];
    source: Pick<MediaIdentity, "sourcePath">;
}
/** Normalized to the oriented, uncropped source raster. */
export interface ObjectTrackingRect {
    height: number;
    width: number;
    x: number;
    y: number;
}
/** Clockwise in display-oriented source UV (x right, y down). */
export type PlanarPoint = {
    readonly x: number;
    readonly y: number;
};
export type PlanarQuad = readonly [
    PlanarPoint,
    PlanarPoint,
    PlanarPoint,
    PlanarPoint
];
/** Row-major projective transform from seed UV to current source UV. */
export type PlanarHomography = readonly [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number
];
export type PlanarTrackingSelection = {
    quad: PlanarQuad;
    /** Native source frames by default, or a source-zero grid in integer Hz (1–120). */
    sampleRate?: "native" | number;
    timestamp: Microseconds;
};
export interface PlanarTrackingRequest {
    processorType: "planar-tracking";
    ranges: ProcessingInterval[];
    selection: PlanarTrackingSelection;
    source: MediaIdentity;
}
export type ObjectTrackingSelection = {
    rect: ObjectTrackingRect;
    timestamp: Microseconds;
};
/** Normalized to the source bounds. */
export type SmartObjectMatteBox = {
    height: number;
    width: number;
    x: number;
    y: number;
};
/**
 * Edits the propagated selection on either side of the seed at a decoded source
 * PTS; tracking farther from the seed continues from the edited shape.
 */
export type SmartObjectMatteRefinement = {
    box?: SmartObjectMatteBox;
    points?: readonly SmartObjectMattePoint[];
    timestamp: Microseconds;
};
export type SmartObjectMatteSelection = {
    /** Selects the object inside the box; points then refine it. */
    box?: SmartObjectMatteBox;
    point: SmartObjectMattePoint;
    points?: readonly SmartObjectMattePoint[];
    /** Ascending, before or after the seed timestamp but never on it. */
    refinements?: readonly SmartObjectMatteRefinement[];
    /** Exact source PTS used to identify the object, not the consumer's start. */
    timestamp: Microseconds;
};
export interface ObjectTrackingRequest {
    processorType: "object-tracking";
    ranges: ProcessingInterval[];
    selection: ObjectTrackingSelection;
    source: MediaIdentity;
}
export interface ObjectTrackingSample {
    frameIndex: number;
    located: boolean;
    rect: ObjectTrackingRect;
    sourceTimestamp: Microseconds;
}
export interface ObjectTrackingResult {
    coverageStart: Microseconds;
    endTimestamp: Microseconds;
    height: number;
    processedFrames: number;
    rotationDegrees: number;
    samples: ObjectTrackingSample[];
    seedTimestamp: Microseconds;
    startTimestamp: Microseconds;
    stepFrames: number;
    width: number;
}
type MatteImageInput = {
    frameIndex: 0;
    kind: "image";
};
type MatteRangeInput<K extends "video-range" | "gif-range"> = {
    kind: K;
};
export type PortraitMatteRequest = {
    input: MatteImageInput | MatteRangeInput<"video-range">;
    processorType: "portrait-matte";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type DepthMatteRequest = {
    input: MatteImageInput | MatteRangeInput<"video-range">;
    processorType: "depth-matte";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
    temporal?: boolean;
};
export type SmartObjectMatteRequest = {
    input: MatteImageInput | MatteRangeInput<"video-range" | "gif-range">;
    previewId?: string;
    previewOnly?: boolean;
    processorType: "smart-object-matte";
    ranges: ProcessingInterval[];
    selection: SmartObjectMatteSelection;
    source: MediaIdentity;
};
export type ProcessingInterval = {
    endTimestamp: Microseconds;
    startTimestamp: Microseconds;
};
export interface AudioMediaRequest {
    configuration: string;
    processorType: Extract<ItemMediaCapability, ProcessingCapabilityForPipeline<"audio-media">>;
    ranges: ProcessingInterval[];
    source: MediaIdentity;
}
export interface PixelMediaRequest {
    configuration: string;
    processorType: Extract<ItemMediaCapability, ProcessingCapabilityForPipeline<"pixel-media">>;
    ranges: ProcessingInterval[];
    source: MediaIdentity;
}
type MediaProcessingEventBase = {
    cachedFrames?: number;
    channels?: number;
    configurationSha256?: string;
    consumerItemId?: string;
    contentSha256?: string;
    frameIndex?: number;
    height?: number;
    inferenceFrames?: number;
    inferencePerformed: boolean;
    mediaKind?: "image" | "video" | "gif";
    objectCount?: number;
    outputPath?: string;
    processedFrames?: number;
    sampleCount?: number;
    sampleKind?: "depth";
    sampleRate?: number;
    sourceTimestamp?: Microseconds;
    taskId: string;
    totalFrames?: number;
    width?: number;
};
export type MediaProcessingEvent = MediaProcessingEventBase & ({
    error: FluxError;
    kind: "task-failed";
} | {
    kind: "task-progress";
} | {
    kind: "task-completed";
});
export type AppearanceKind = "beauty" | "body";
export type ObservationCapability = "face-analysis" | "pose-analysis" | "hand-analysis" | "person-segmentation" | "hair-segmentation";
export type AppearanceConfiguration = {
    faceSettings?: AppearanceSettings;
    renderSize: [number, number] | null;
    settings: AppearanceSettings;
};
export type ProcessingModelRequirement = {
    bytes: number;
    id: string;
    name: string;
    sha256: string;
    version: string;
};
export interface BeatTrackingRequest {
    processorType: "beat-tracking";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
}
export type BeautyAnalysisRequest = {
    configuration: AppearanceConfiguration;
    processorType: "beauty-analysis";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type BodyAnalysisRequest = {
    configuration: AppearanceConfiguration;
    processorType: "body-analysis";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type FaceAnalysisRequest = {
    processorType: "face-analysis";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type PoseAnalysisRequest = {
    processorType: "pose-analysis";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type HandAnalysisRequest = {
    processorType: "hand-analysis";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type PersonSegmentationRequest = {
    processorType: "person-segmentation";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type HairSegmentationRequest = {
    processorType: "hair-segmentation";
    ranges: ProcessingInterval[];
    source: MediaIdentity;
};
export type ObservationRequest = BeautyAnalysisRequest | BodyAnalysisRequest | FaceAnalysisRequest | PoseAnalysisRequest | HandAnalysisRequest | PersonSegmentationRequest | HairSegmentationRequest;
export type ProcessingRequestOptions = {
    priority?: "background" | "prefetch" | "current-frame";
    ranges?: ProcessingInterval[];
    regenerate?: boolean;
};
