import { PORTABLE_MODEL_DEFINITIONS } from "./portable-model-definitions.js";
export const SKIN_SEGMENTATION_MODEL = PORTABLE_MODEL_DEFINITIONS["chatcut-skin-segmentation"];
export const SKIN_SEGMENTATION_COREML_PROFILE = {
    minimumMacOSMajor: 26,
    model: {
        id: "chatcut-skin-segmentation",
        version: "2.3.0",
        name: "chatcut-skin-segmentation.fluxonnx",
        bytes: 8784948,
        sha256: "e1bea1929a5b165eccaf83db85c658a99748edf6da2a63135fe5ca2593654759",
        executionBackend: "coreml",
    },
};
