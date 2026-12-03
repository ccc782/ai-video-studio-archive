import type { ObservationRequest, AudioMediaRequest, PixelMediaRequest, BeatTrackingRequest, DepthGuideRequest, CameraMotionRequest, FaceTrackingRequest, ObjectTrackingRequest, PlanarTrackingRequest, PortraitMatteRequest, DepthMatteRequest, SmartObjectMatteRequest } from "./index.js";
import type { CameraTrackingRangeRequest } from "./camera-tracking.js";
export type ProcessingRequest = (CameraTrackingRangeRequest & {
    processorType: "camera-tracking";
    selection: CameraTrackingRangeRequest["selection"] & {
        contentSha256: string;
    };
}) | ObservationRequest | AudioMediaRequest | PixelMediaRequest | BeatTrackingRequest | DepthGuideRequest | CameraMotionRequest | FaceTrackingRequest | PlanarTrackingRequest | ObjectTrackingRequest | PortraitMatteRequest | DepthMatteRequest | SmartObjectMatteRequest;
