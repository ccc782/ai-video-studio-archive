import type { AppearanceConfiguration, SmartObjectMatteSelection, PlanarTrackingSelection } from "./processing.js";
import type { Microseconds } from "./primitives.js";
import type { ProcessingCapabilityFor } from "./processing-capabilities.js";
import type { ObservationCapability, ObjectTrackingRect, PlanarQuad, PlanarHomography } from "./processing.js";
export interface BeatTrackingResult {
    beats: {
        beat: number;
        sourceTimestamp: Microseconds;
    }[];
}
export interface ProcessingPoint {
    readonly x: number;
    readonly y: number;
}
/** Coordinates are normalized to the oriented original source raster. */
export interface FaceObservation {
    readonly bounds: {
        readonly bottom: number;
        readonly left: number;
        readonly right: number;
        readonly top: number;
    };
    readonly confidence: number;
    readonly keypoints: {
        readonly leftEye: ProcessingPoint;
        readonly leftMouth: ProcessingPoint;
        readonly nose: ProcessingPoint;
        readonly rightEye: ProcessingPoint;
        readonly rightMouth: ProcessingPoint;
    };
    /** Source-local trajectory identity, not a person's biometric identity. */
    readonly trackId: string;
}
export interface FaceTrackingContextResult {
    /** Null is unavailable; an empty array is a successful observation. */
    readonly faces: readonly FaceObservation[] | null;
}
export type PlanarTrackingContextResult = {
    readonly homography: PlanarHomography;
    readonly quad: PlanarQuad;
    readonly score: number;
    readonly status: "tracking";
    readonly targetId: string;
} | {
    readonly homography: null;
    readonly quad: null;
    readonly score: null;
    readonly status: "missing" | "lost";
    readonly targetId: string;
} | {
    readonly homography: null;
    readonly quad: null;
    readonly score: null;
    readonly status: null;
    readonly targetId: null;
};
export interface ObjectTrackingContextResult {
    readonly rect: Readonly<ObjectTrackingRect> | null;
}
export interface CameraTrackingContextResult extends ObjectTrackingContextResult {
    readonly rotationDegrees: number | null;
    readonly subjectExtent: number | null;
}
/** Row-major 2x3 affine transform in source-normalized coordinates. */
export type ProcessingTransform = readonly [
    number,
    number,
    number,
    number,
    number,
    number
];
export interface CameraMotionPose {
    readonly confidence: number;
    readonly frameAspectRatio: number;
    readonly rotationRadians: number;
    readonly scale: number;
    readonly sourceTimestamp: Microseconds;
    readonly transform: ProcessingTransform;
    readonly translation: ProcessingPoint;
}
export interface CameraMotionObservation {
    readonly confidence: number;
    readonly frameAspectRatio: number;
    readonly rotationRadians: number;
    readonly scale: number;
    readonly sourceTimestamp0: Microseconds;
    readonly sourceTimestamp1: Microseconds;
    readonly transform: ProcessingTransform;
    readonly translationX: number;
    readonly translationY: number;
}
export interface CameraMotionContextResult {
    readonly observation: CameraMotionObservation | null;
    readonly pose: CameraMotionPose | null;
}
export interface MatteContextResult {
    readonly matteHeight: number;
    readonly matteWidth: number;
}
export interface DepthContextResult {
    readonly depthHeight: number;
    readonly depthWidth: number;
}
export interface BeatTrackingContextResult {
    /** Microseconds in the consumer clock: audio graph origin, Pixel Effect start, or MG source time. */
    readonly beats: readonly {
        readonly beat: number;
        readonly timestamp: Microseconds;
    }[];
}
export interface AppearanceContextResult extends Omit<AppearanceFrame<AppearanceNumericArray>, "faces" | "bodies"> {
    readonly bodies: AppearanceFrame<AppearanceNumericArray>["bodies"] | null;
    readonly faces: AppearanceFrame<AppearanceNumericArray>["faces"] | null;
}
/** Dimensions and coordinates refer to the oriented original source raster. */
export interface ImageObservationContextResult {
    readonly height: number;
    readonly timestamp: Microseconds;
    readonly width: number;
}
/** Each point is [x,y,z,visibility,presence]; world coordinates use metres. */
export type LandmarkGroups = readonly (readonly (readonly number[])[])[];
export interface LandmarkContextResult extends ImageObservationContextResult {
    /** Null is unavailable; an empty array is a successful observation. */
    readonly landmarks: LandmarkGroups | null;
}
export interface FaceAnalysisContextResult extends LandmarkContextResult {
    /** Column-major 4x4 metric camera transforms, with Y pointing up. */
    readonly matrices: readonly (readonly number[])[] | null;
}
export interface PoseAnalysisContextResult extends LandmarkContextResult {
    readonly worldLandmarks: LandmarkGroups | null;
}
export interface HandAnalysisContextResult extends LandmarkContextResult {
    readonly handedness: readonly {
        readonly label: string;
        readonly score: number;
    }[] | null;
    readonly worldLandmarks: LandmarkGroups | null;
}
/** Image handles are bound by the consumer runtime, not stored in observations. */
export interface SegmentationContextResult extends ImageObservationContextResult {
    readonly maskRects: readonly (readonly number[])[] | null;
}
export type PersonSegmentationContextResult = SegmentationContextResult;
export type HairSegmentationContextResult = SegmentationContextResult;
export interface ProcessingCapabilityResultMap {
    "beat-tracking": BeatTrackingContextResult | null;
    "beauty-analysis": AppearanceContextResult;
    "body-analysis": AppearanceContextResult;
    "camera-motion": CameraMotionContextResult | CameraMotionSequenceResult;
    "camera-tracking": CameraTrackingContextResult;
    "depth-matte": DepthContextResult;
    "face-analysis": FaceAnalysisContextResult;
    "face-tracking": FaceTrackingContextResult;
    "hair-segmentation": HairSegmentationContextResult;
    "hand-analysis": HandAnalysisContextResult;
    "object-tracking": ObjectTrackingContextResult;
    "person-segmentation": PersonSegmentationContextResult;
    "planar-tracking": PlanarTrackingContextResult;
    "portrait-matte": MatteContextResult;
    "pose-analysis": PoseAnalysisContextResult;
    "smart-object-matte": MatteContextResult;
}
export interface CameraMotionSample extends CameraMotionContextResult {
    readonly end: Microseconds;
    readonly start: Microseconds;
    readonly timestamp: Microseconds;
}
export interface CameraMotionSequenceResult {
    readonly samples: readonly CameraMotionSample[];
}
type SampledProcessingCapabilityResultMap = Omit<ProcessingCapabilityResultMap, "camera-motion"> & {
    "camera-motion": CameraMotionContextResult;
};
export type PixelProcessingContextResultMap = Pick<SampledProcessingCapabilityResultMap, ProcessingCapabilityFor<"pixel-effect">>;
export interface MotionGraphicProcessingSource {
    /** Visible source UV edges: left, top, right, bottom. */
    readonly sourceCrop: readonly [number, number, number, number] | null;
    readonly sourceItemId: string | null;
    readonly sourceTimestamp: Microseconds | null;
    /** Canvas 2D [a,b,c,d,e,f]: oriented source UV to this viewport's pixels. */
    readonly sourceToViewport: readonly [number, number, number, number, number, number] | null;
}
export type MotionGraphicProcessingContextResultMap = {
    [K in ProcessingCapabilityFor<"motion-graphic">]: SampledProcessingCapabilityResultMap[K] & (K extends "beat-tracking" ? unknown : MotionGraphicProcessingSource) & (K extends "portrait-matte" | "smart-object-matte" ? {
        readonly matteImage: HTMLImageElement | null;
    } : K extends "depth-matte" ? {
        readonly depthImage: HTMLImageElement | null;
    } : K extends "person-segmentation" | "hair-segmentation" | "beauty-analysis" | "body-analysis" ? {
        readonly analysisImage: HTMLImageElement | null;
    } : unknown);
};
/** Audio automation consumes a sequence instead of one sampled camera pose. */
export type AudioProcessingContextResultMap = Omit<Pick<ProcessingCapabilityResultMap, ProcessingCapabilityFor<"audio-effect">>, "camera-motion"> & {
    "camera-motion": CameraMotionSequenceResult | null;
};
type MotionGraphicProcessingContextResult = MotionGraphicProcessingContextResultMap[keyof MotionGraphicProcessingContextResultMap];
export interface MotionGraphicProcessingContext {
    readonly [id: string]: MotionGraphicProcessingContextResult;
}
export type AppearanceNumericArray = number[] | Float32Array | Float64Array | Int32Array;
export interface AppearanceFrame<Numbers extends AppearanceNumericArray = number[]> {
    atlasHeight: number;
    atlasWidth: number;
    bodies: Array<{
        bounds: [number, number, number, number];
        detected: boolean[];
        id: number;
        landmarkImage: {
            bounds: [number, number, number, number];
            height: number;
            points: [number, number, number][];
            width: number;
        };
        points: [number, number, number][];
    }>;
    /** Interleaved clip XYZ and source UV for the 60 by 75 body grid. */
    bodyMesh: Numbers;
    bodyMeshSize: [number, number] | null;
    duration: Microseconds;
    /** Clip XYZ/source UV meshes in model then face order; each samples the previous draw. */
    faceMeshes: Array<{
        indices: Numbers;
        model: string;
        renderSize: [number, number];
        vertices: Numbers;
    }>;
    faces: Array<{
        /** GAN RGB plane followed by its alpha plane in the opaque atlas. */
        blemish: [number, number, number, number] | null;
        blemishTransform: Numbers | null;
        bounds: [number, number, number, number];
        crop: [number, number, number, number];
        extra: [number, number][];
        fitting: Numbers;
        fittingCamera: Numbers | null;
        fittingModel: Numbers | null;
        fittingNormals: Numbers;
        flow: [number, number, number, number] | null;
        id: number;
        irisMesh: {
            /** XY and fixed UV; four floats per vertex. */
            cutoff: Numbers;
            /** XY, aperture weight, fixed UV and falloff; six floats per vertex. */
            main: Numbers;
            renderSize: [number, number];
        } | null;
        irisVisible: boolean[];
        /** Unnormalized TOP-origin float32 points in the inference image. */
        landmarkImage: {
            bounds: [number, number, number, number];
            extra: [number, number][];
            height: number;
            iris: [number, number][];
            points: [number, number][];
            width: number;
        };
        /** R8 face mask in the shared atlas and image-pixel to mask-pixel affine. */
        mask: [number, number, number, number] | null;
        maskWarp: [number, number, number, number, number, number] | null;
        points: [number, number][];
        pose: [number, number, number];
        /** GAN RGB plane followed by its alpha plane in the opaque atlas. */
        retouch: [number, number, number, number] | null;
        retouchTransform: Numbers | null;
        /** Detector track ID; separate from the persistent person ID. */
        trackingId: number;
    }>;
    height: number;
    noseMeshes: Array<{
        camera: Numbers;
        indices: Numbers;
        model: Numbers;
        personId: number;
        renderSize: [number, number];
        /** XYZ, UV, normal, position/normal/tangent offsets; 24 floats per vertex. */
        vertices: Numbers;
    }>;
    skin: [number, number, number, number] | null;
    timestamp: Microseconds;
    width: number;
}
export interface ProcessingRuntimeStats {
    cacheBytes: number;
    cacheEntries: number;
    cacheHits?: number;
    cacheLimitBytes: number;
    cacheMisses?: number;
    chunkReadDuration?: Microseconds;
    chunkReads?: number;
    chunkRecords?: number;
    modelSessionLimit: number;
    modelSessions: number;
}
export interface ProcessingResultMetadata {
    frameCount: number;
    models: Array<{
        fallback: string | null;
        id: string;
        provider: "CPUExecutionProvider" | "DmlExecutionProvider" | "CoreMLExecutionProvider" | "OpenVINO" | null;
        runs: number;
        sha256: string;
        timing?: {
            inferenceDuration: Microseconds;
            inferenceQueueDuration: Microseconds;
            initializationDuration: Microseconds;
            lastInferenceDuration: Microseconds;
        };
        version: string;
    }>;
    preparedFrameCount: number;
    runtime: ProcessingRuntimeStats;
}
export interface AppearanceResult extends ProcessingResultMetadata {
    frame: AppearanceFrame | null;
    geometry: {
        id: string;
        sha256: string;
        version: string;
    } | null;
    people: number[];
}
export type ObservationResult = {
    [Capability in ObservationCapability]: ProcessingResultMetadata & {
        frame: ProcessingCapabilityResultMap[Capability] | null;
        processorType: Capability;
    };
}[ObservationCapability];
export interface MatteSampleResult {
    alpha: Uint8Array;
    height: number;
    timestamp: Microseconds;
    width: number;
}
export type ProcessingResultQuery = {
    contentSha256: string;
    processorType: "planar-tracking";
    selection: PlanarTrackingSelection;
    timestamp: Microseconds;
} | {
    contentSha256: string;
    previewId?: string;
    processorType: "smart-object-matte";
    selection: SmartObjectMatteSelection;
    timestamp: Microseconds;
} | {
    contentSha256: string;
    processorType: "beat-tracking";
} | {
    contentSha256: string;
    detail?: never;
    processorType: ObservationCapability;
    timestamp: Microseconds | null;
} | {
    configuration: AppearanceConfiguration;
    contentSha256: string;
    detail?: "inspection";
    processorType: "beauty-analysis" | "body-analysis";
    timestamp: Microseconds | null;
};
export type ProcessingResult = {
    processorType: "planar-tracking";
    sample: PlanarTrackingContextResult;
    sourceTimestamp: Microseconds;
} | ObservationResult | (MatteSampleResult & {
    processorType: "smart-object-matte";
}) | (BeatTrackingResult & {
    processorType: "beat-tracking";
}) | (AppearanceResult & {
    processorType: "beauty-analysis" | "body-analysis";
});
export type ProcessingResultRetentionInput = {
    contentSha256: string;
    previewId: string;
    processorType: "smart-object-matte";
    selection: SmartObjectMatteSelection;
    temporarySelection: SmartObjectMatteSelection;
    timestamp: Microseconds;
};
export type ProcessingResultDiscardInput = {
    previewId?: string;
    processorType: "smart-object-matte";
};
export {};
