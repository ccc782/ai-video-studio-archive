import type { ItemMediaCapability } from "./processing-capabilities.js";
import type { MediaIdentity } from "./models.js";
import type { Microseconds } from "./primitives.js";
import type { ObservationRequest, AudioMediaRequest, PixelMediaRequest, BeatTrackingRequest, DepthGuideRequest, CameraMotionRequest, FaceTrackingRequest, ObjectTrackingRequest, PlanarTrackingRequest, ProcessingInterval, SmartObjectMatteSelection } from "./processing.js";
import type { BeatTrackingResult, CameraMotionContextResult, FaceAnalysisContextResult, FaceTrackingContextResult, HandAnalysisContextResult, ObjectTrackingContextResult, PlanarTrackingContextResult, PoseAnalysisContextResult } from "./processing-results.js";
export type ProcessingImageCapability = "portrait-matte" | "depth-matte" | "smart-object-matte";
/** One raw source-aligned result sample, never a frame sequence. */
export type ProcessingImageReadRequest = {
    source: MediaIdentity;
    timestamp: Microseconds;
} & ({
    processorType: "portrait-matte" | "depth-matte";
} | {
    processorType: "smart-object-matte";
    selection: SmartObjectMatteSelection;
});
export interface ProcessingImageFile {
    contentSha256: string;
    height: number;
    kind: "image";
    mimeType: "image/png";
    path: string;
    pixelFormat: "gray8" | "rgb16unorm";
    width: number;
}
export interface ProcessingReadSample<Value> {
    duration?: Microseconds;
    sourceTimestamp: Microseconds;
    value: Value;
}
interface ProcessingSampleValues {
    "camera-motion": CameraMotionContextResult;
    "face-analysis": FaceAnalysisContextResult;
    "face-tracking": FaceTrackingContextResult;
    "hand-analysis": HandAnalysisContextResult;
    "object-tracking": ObjectTrackingContextResult;
    "planar-tracking": PlanarTrackingContextResult;
    "pose-analysis": PoseAnalysisContextResult;
}
/** Completed media files can be used by ordinary readers and external tools. */
export type ProcessingMediaFile = {
    contentSha256: string;
    duration: Microseconds;
    path: string;
    sourceRanges: ProcessingInterval[];
} & ({
    frameRate: number;
    height: number;
    kind: "video";
    mimeType: "video/mp4" | "video/quicktime";
    width: number;
} | {
    channels: number;
    kind: "audio";
    mimeType: "audio/wav";
    sampleRate: number;
});
export type ProcessingReadResultMap = {
    [Capability in keyof ProcessingSampleValues]: {
        processorType: Capability;
        samples: ProcessingReadSample<ProcessingSampleValues[Capability]>[];
    };
} & {
    [Capability in ItemMediaCapability]: {
        media: ProcessingMediaFile;
        processorType: Capability;
    };
} & {
    [Capability in ProcessingImageCapability]: {
        image: ProcessingImageFile;
        processorType: Capability;
        sourceTimestamp: Microseconds;
    };
} & {
    "beat-tracking": BeatTrackingResult & {
        processorType: "beat-tracking";
    };
    "depth-guide": {
        media: ProcessingMediaFile;
        processorType: "depth-guide";
    };
};
export type ProcessingReadCapability = keyof ProcessingReadResultMap;
export type ProcessingReadResult<Capability extends ProcessingReadCapability = ProcessingReadCapability> = ProcessingReadResultMap[Capability];
export type ProcessingReadRequest = Extract<ObservationRequest, {
    processorType: keyof ProcessingSampleValues;
}> | ProcessingImageReadRequest | AudioMediaRequest | PixelMediaRequest | BeatTrackingRequest | DepthGuideRequest | CameraMotionRequest | FaceTrackingRequest | ObjectTrackingRequest | PlanarTrackingRequest;
export {};
