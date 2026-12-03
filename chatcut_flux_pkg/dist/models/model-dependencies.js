import { BEAUTY_ANALYSIS_MODELS } from "./beauty-analysis-model-definitions.js";
import { BODY_ANALYSIS_MODELS } from "./body-analysis-model-definitions.js";
import { FACE_ANALYSIS_MODELS } from "./face-analysis-model-definitions.js";
import { POSE_ANALYSIS_MODELS } from "./pose-analysis-model-definitions.js";
import { HAND_ANALYSIS_MODELS } from "./hand-analysis-model-definitions.js";
import { PERSON_SEGMENTATION_MODELS } from "./person-segmentation-model-definitions.js";
import { HAIR_SEGMENTATION_MODELS } from "./hair-segmentation-model-definitions.js";
import { OBJECT_TRACKING_MODELS } from "./object-tracking-model-definitions.js";
import { FACE_TRACKING_MODEL } from "./face-tracking-model-definitions.js";
import { PORTRAIT_MATTE_MODEL } from "./portrait-matte-model-definitions.js";
import { DEPTH_DETECTION_MODEL } from "./depth-detection-model-definitions.js";
import { SMART_OBJECT_MATTE_MODELS } from "./smart-object-matte-model-definitions.js";
import { BEAT_TRACKING_MODELS } from "./beat-tracking-model-definitions.js";
import { SPEECH_ENHANCE_MODEL } from "./speech-enhance-model-definitions.js";
import { INSTRUMENT_SEPARATION_MODEL, MUSIC_SEPARATION_MODEL, STRING_SEPARATION_MODEL, } from "./music-separation-model-definitions.js";
import { FRAME_INTERPOLATION_MODEL, FRAME_INTERPOLATION_MIDPOINT_MODELS, } from "./frame-interpolation-model-definitions.js";
import { NOISE_REDUCTION_MODEL } from "./noise-reduction-model-definitions.js";
import { EYE_CONTACT_MODELS } from "./eye-contact-model-definitions.js";
import { DEPTH_GUIDE_MODEL } from "./depth-guide-model-definitions.js";
export const MODEL_DEPENDENCIES = {
    "beauty-analysis": BEAUTY_ANALYSIS_MODELS,
    "body-analysis": BODY_ANALYSIS_MODELS,
    "face-identity": {
        detector: {
            id: "opencv-yunet",
            version: "2023mar",
            name: "face_detection_yunet_2023mar.onnx",
            bytes: 232589,
            sha256: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
        },
        embedding: {
            id: "opencv-sface",
            version: "2021dec",
            name: "face_recognition_sface_2021dec.onnx",
            bytes: 38696353,
            sha256: "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79",
        },
    },
    "face-analysis": FACE_ANALYSIS_MODELS,
    "pose-analysis": POSE_ANALYSIS_MODELS,
    "hand-analysis": HAND_ANALYSIS_MODELS,
    "person-segmentation": PERSON_SEGMENTATION_MODELS,
    "hair-segmentation": HAIR_SEGMENTATION_MODELS,
    "object-tracking": OBJECT_TRACKING_MODELS,
    "face-tracking": { model: FACE_TRACKING_MODEL },
    "portrait-matte": { model: PORTRAIT_MATTE_MODEL },
    "depth-matte": { model: DEPTH_DETECTION_MODEL },
    "smart-object-matte": SMART_OBJECT_MATTE_MODELS,
    "beat-tracking": BEAT_TRACKING_MODELS,
    "speech-enhance": { model: SPEECH_ENHANCE_MODEL },
    "music-separation": { model: MUSIC_SEPARATION_MODEL },
    "instrument-separation": {
        band: INSTRUMENT_SEPARATION_MODEL,
        strings: STRING_SEPARATION_MODEL,
    },
    "frame-interpolation": {
        model: FRAME_INTERPOLATION_MODEL,
        midpoint: FRAME_INTERPOLATION_MIDPOINT_MODELS.cpu,
    },
    "noise-reduction": { model: NOISE_REDUCTION_MODEL },
    "eye-contact": EYE_CONTACT_MODELS,
    "depth-guide": {
        model: { ...DEPTH_GUIDE_MODEL, name: DEPTH_GUIDE_MODEL.fileName },
    },
    "camera-motion": {},
    "planar-tracking": {},
    // The native planner selects the existing person or custom tracker models by seed.
    "camera-tracking": {},
    "normalize-loudness": {},
    deflicker: {},
    "motion-blur": {},
};
