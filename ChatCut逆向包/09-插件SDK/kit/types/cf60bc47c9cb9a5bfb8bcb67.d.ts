import type { MediaIdentity } from "./models.js";
import type { Microseconds } from "./primitives.js";
import type { ProcessingInterval, ObjectTrackingRect } from "./processing.js";
export type CameraTrackingPart = "head" | "body" | "leftHand" | "rightHand";
/** Person indexes refer to the candidates on this exact oriented source frame. */
export type CameraTrackingSelection = {
    timestamp: Microseconds;
} & ({
    part: CameraTrackingPart;
    personId: number;
} | {
    part: "custom";
    rect: ObjectTrackingRect;
});
export interface CameraTrackingPerson {
    bounds: ObjectTrackingRect;
    id: number;
    parts: Partial<Record<CameraTrackingPart, ObjectTrackingRect>>;
}
export interface CameraTrackingTargets {
    height: number;
    people: CameraTrackingPerson[];
    sourceTimestamp: Microseconds;
    width: number;
}
export interface CameraTrackingSample {
    rect: ObjectTrackingRect | null;
    /** Clockwise roll in the oriented source raster. */
    rotationDegrees?: number;
    sourceTimestamp: Microseconds;
    /** Tracked person's normalized skeleton height for constant-size wrist boxes. */
    subjectExtent?: number;
}
/** Source-time coverage of the bidirectional scan, end exclusive. */
export interface CameraTrackingResult {
    endTimestamp: Microseconds;
    height: number;
    lost: boolean;
    samples: CameraTrackingSample[];
    startTimestamp: Microseconds;
    width: number;
}
export type CameraTrackingDetectionRequest = {
    source: MediaIdentity;
    timestamp: Microseconds;
};
export type CameraTrackingRangeRequest = {
    ranges: ProcessingInterval[];
    selection: CameraTrackingSelection;
    source: MediaIdentity;
};
export type CameraTrackingExecutionRequest = {
    outputPath: string;
    processorType: "camera-tracking";
} & ({
    ranges: ProcessingInterval[];
    source: MediaIdentity;
} | CameraTrackingRangeRequest);
