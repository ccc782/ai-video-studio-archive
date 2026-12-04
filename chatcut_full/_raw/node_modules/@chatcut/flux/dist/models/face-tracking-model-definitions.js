export const FACE_TRACKING_MODEL = {
    name: "model.onnx",
    bytes: 3_290_300,
    id: "scrfd-2.5g-bnkps-fp32",
    sha256: "c6d4817cc56db2b1641a1f5d2621d31ea2984fe8754adf41f160427448618954",
    version: "1.0.0",
};
export const FACE_TRACKING_COREML_PROFILE = {
    minimumMacOSMajor: 26,
    model: {
        executionBackend: "coreml",
        name: "face-tracking-fp16.onnx",
        bytes: 1_658_450,
        id: "chatcut-face-tracking",
        sha256: "7eb59dd10e5e71b823e71f29705b7ef93225176d9163bf50a69d9ec647723445",
        version: "1.0.0-fp16",
    },
};
export const FACE_TRACKING_NEUROPILOT_MODEL = {
    executionBackend: "neuropilot",
    name: "face-tracking-mediatek.onnx",
    bytes: 3_291_700,
    id: "chatcut-face-tracking",
    sha256: "642f15f8a8086108b86ee5389f4b24d5c9285729a83982af0973ed80b8b4fc01",
    version: "1.0.0-mediatek",
};
export const FACE_TRACKING_DIRECTML_MODEL = {
    ...FACE_TRACKING_MODEL,
    executionBackend: "directml",
};
