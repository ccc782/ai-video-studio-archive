import { PORTABLE_MODEL_DEFINITIONS } from "./portable-model-definitions.js";
export const FACE_OBSERVATION_MODELS = {
    "detector-v11": PORTABLE_MODEL_DEFINITIONS["chatcut-face-detection-lite"],
    "landmarks-v11": PORTABLE_MODEL_DEFINITIONS["chatcut-face-landmarks-pro"],
    "tracking-landmarks-v11": PORTABLE_MODEL_DEFINITIONS["chatcut-face-landmark-tracking-lite"],
    "partial-landmarks-v11": PORTABLE_MODEL_DEFINITIONS["chatcut-face-landmark-refinement"],
    detector: PORTABLE_MODEL_DEFINITIONS["chatcut-face-detection-pro"],
    landmarks: PORTABLE_MODEL_DEFINITIONS["chatcut-face-landmarks-lite"],
    "tracking-landmarks": PORTABLE_MODEL_DEFINITIONS["chatcut-face-landmark-tracking-pro"],
    identity: PORTABLE_MODEL_DEFINITIONS["chatcut-face-identity"],
    extra: PORTABLE_MODEL_DEFINITIONS["chatcut-face-detail-landmarks"],
    "face-mask": PORTABLE_MODEL_DEFINITIONS["chatcut-face-segmentation"],
    iris: PORTABLE_MODEL_DEFINITIONS["chatcut-iris-landmarks"],
};
