import { FACE_OBSERVATION_MODELS } from "./face-observation-model-definitions.js";
import { PORTABLE_MODEL_DEFINITIONS } from "./portable-model-definitions.js";
export const EYE_CONTACT_MODEL = PORTABLE_MODEL_DEFINITIONS["chatcut-eye-contact"];
export const EYE_CONTACT_MASK_MODEL = PORTABLE_MODEL_DEFINITIONS["chatcut-eye-contact-mask"];
export const EYE_CONTACT_COREML_PROFILE = {
    minimumMacOSMajor: 26,
    model: {
        ...EYE_CONTACT_MODEL,
        executionBackend: "coreml",
    },
};
export const EYE_CONTACT_MODELS = {
    detector: FACE_OBSERVATION_MODELS.detector,
    landmarks: FACE_OBSERVATION_MODELS.landmarks,
    "tracking-landmarks": FACE_OBSERVATION_MODELS["tracking-landmarks"],
    identity: FACE_OBSERVATION_MODELS.identity,
    mask: EYE_CONTACT_MASK_MODEL,
    correction: EYE_CONTACT_MODEL,
};
