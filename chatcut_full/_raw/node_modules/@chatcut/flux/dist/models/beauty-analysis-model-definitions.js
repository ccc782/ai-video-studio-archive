import { FACE_OBSERVATION_MODELS } from "./face-observation-model-definitions.js";
import { SKIN_SEGMENTATION_MODEL } from "./skin-segmentation-model-definitions.js";
export const RETOUCH_MODEL = {
    bytes: 1983024,
    id: "chatcut-face-retouch",
    name: "chatcut-face-retouch-openvino.onnx",
    sha256: "d2e0061f971e975322e970a663647aadb299dbf8927138bfd3c4cbae0aa3bdda",
    version: "2.2.0-openvino",
};
export const BLEMISH_MODEL = {
    bytes: 4020516,
    id: "chatcut-face-blemish-removal",
    name: "chatcut-face-blemish-removal-openvino.onnx",
    sha256: "11f11b02b3e8366cdcd94cabdced77e48ae7e583643aed714f656c593a15b1c7",
    version: "2.4.0-openvino",
};
export const BLEMISH_COREML_PROFILE = {
    minimumMacOSMajor: 26,
    model: {
        executionBackend: "coreml",
        bytes: 4020348,
        id: "chatcut-face-blemish-removal",
        name: "chatcut-face-blemish-removal-macos-arm64.onnx",
        sha256: "d39fc57cde9650bee84b74d9e165bfdf89c47f71bcd9d1888337bfd2a6d6c464",
        version: "2.3.0-macos-arm64",
    },
};
export const BLEMISH_OPENVINO_PROFILE = {
    model: { ...BLEMISH_MODEL, executionBackend: "openvino" },
};
export const RETOUCH_OPENVINO_PROFILE = {
    model: { ...RETOUCH_MODEL, executionBackend: "openvino" },
};
export const RETOUCH_COREML_PROFILE = {
    minimumMacOSMajor: 26,
    model: {
        ...RETOUCH_OPENVINO_PROFILE.model,
        executionBackend: "coreml",
    },
};
export const BEAUTY_ANALYSIS_MODEL_DEFINITIONS = {
    retouch: RETOUCH_MODEL,
    blemish: BLEMISH_MODEL,
};
export const BEAUTY_ANALYSIS_MODELS = {
    ...FACE_OBSERVATION_MODELS,
    skin: SKIN_SEGMENTATION_MODEL,
    ...BEAUTY_ANALYSIS_MODEL_DEFINITIONS,
};
