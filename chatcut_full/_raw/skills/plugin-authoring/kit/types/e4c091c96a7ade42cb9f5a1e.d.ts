import type { Microseconds } from "./primitives.js";
import type { CameraTrackingSelection } from "./camera-tracking.js";
import type { ObjectTrackingSelection, PlanarTrackingSelection, SmartObjectMatteSelection } from "./processing.js";
export interface ProcessingConfiguration {
    "beat-tracking"?: {};
    "beauty-analysis"?: {};
    "body-analysis"?: {};
    "camera-motion"?: {};
    "camera-tracking"?: {
        selection?: CameraTrackingSelection & {
            contentSha256: string;
        };
    };
    "depth-matte"?: {};
    "face-analysis"?: {};
    "face-tracking"?: {};
    "hair-segmentation"?: {};
    "hand-analysis"?: {};
    "object-tracking"?: {
        selection?: ObjectTrackingSelection & {
            contentSha256: string;
        };
    };
    "person-segmentation"?: {};
    "planar-tracking"?: {
        selection?: PlanarTrackingSelection & {
            contentSha256: string;
        };
    };
    "portrait-matte"?: {};
    "pose-analysis"?: {};
    "smart-object-matte"?: {
        selection?: SmartObjectMatteSelection & {
            assetId: string;
            contentSha256: string;
            id: string;
            itemId: string;
            sourceIn: Microseconds;
        };
    };
}
