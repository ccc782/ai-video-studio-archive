import { modelPackageDependencies } from "./model-definitions.js";
export const SMART_OBJECT_MATTE_MODEL_ID = "chatcut-smart-object";
export const SMART_OBJECT_MATTE_MODEL_VERSION = "1.0.0";
export const SMART_OBJECT_MATTE_MODEL_FILES = [
    {
        name: "chatcut_selection.onnx",
        bytes: 11051798,
        sha256: "ca4f5f997c862fe0a893c66a8f8686a172a5eb5f7c27999ba4c9e502dec62675",
    },
    {
        name: "chatcut_memory_key.onnx",
        bytes: 6848069,
        sha256: "3243f854b2858e0fc8af380546fc2de67284ed38561d53667a0879f0ee03cd96",
    },
    {
        name: "chatcut_memory_value.onnx",
        bytes: 12615745,
        sha256: "c3bdda23890f48fea5ff88be9e725aed524325aa2cb96c0f18f3c6a938e0de08",
    },
    {
        name: "chatcut_memory_decoder.onnx",
        bytes: 1967763,
        sha256: "483f52e577c6db09509f78aa96f08b6b05c4aefea7b76f7f27b2a8084384233c",
    },
];
export const SMART_OBJECT_MATTE_MODEL = {
    id: SMART_OBJECT_MATTE_MODEL_ID,
    version: SMART_OBJECT_MATTE_MODEL_VERSION,
    files: SMART_OBJECT_MATTE_MODEL_FILES,
};
export const SMART_OBJECT_MATTE_MODELS = modelPackageDependencies(SMART_OBJECT_MATTE_MODEL, {
    selection: "chatcut_selection.onnx",
    "memory-key": "chatcut_memory_key.onnx",
    "memory-value": "chatcut_memory_value.onnx",
    "memory-decoder": "chatcut_memory_decoder.onnx",
});
