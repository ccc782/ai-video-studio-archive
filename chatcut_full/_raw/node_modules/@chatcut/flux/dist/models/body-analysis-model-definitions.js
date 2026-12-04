import { FACE_OBSERVATION_MODELS } from "./face-observation-model-definitions.js";
import { SKIN_SEGMENTATION_MODEL } from "./skin-segmentation-model-definitions.js";
import { PORTABLE_MODEL_DEFINITIONS } from "./portable-model-definitions.js";
export const BODY_ANALYSIS_MODEL_DEFINITIONS = {
    "body-multi": PORTABLE_MODEL_DEFINITIONS["chatcut-body-pose-detection"],
    "body-single": PORTABLE_MODEL_DEFINITIONS["chatcut-body-pose-tracking"],
};
export const BODY_ANALYSIS_COREML_PROFILES = {
    "chatcut-body-pose-detection": {
        minimumMacOSMajor: 26,
        model: {
            ...BODY_ANALYSIS_MODEL_DEFINITIONS["body-multi"],
            executionBackend: "coreml",
        },
    },
    "chatcut-body-pose-tracking": {
        minimumMacOSMajor: 26,
        model: {
            ...BODY_ANALYSIS_MODEL_DEFINITIONS["body-single"],
            executionBackend: "coreml",
        },
    },
};
export const BODY_ANALYSIS_MODELS = {
    ...FACE_OBSERVATION_MODELS,
    skin: SKIN_SEGMENTATION_MODEL,
    ...BODY_ANALYSIS_MODEL_DEFINITIONS,
};
