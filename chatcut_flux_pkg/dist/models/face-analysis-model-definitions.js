export const FACE_ANALYSIS_MODELS = {
    detector: {
        id: "mediapipe-face-detector",
        version: "1",
        name: "face_detection_short_range.onnx",
        bytes: 470549,
        sha256: "2f2689b040becf555706d2cb978d2f0e3296ea82413734fba9a856c66c5f2b17",
    },
    landmarks: {
        id: "face-landmarker",
        version: "2",
        name: "face_landmarks_detector.onnx",
        bytes: 4920995,
        sha256: "f38c3321ceffbc9e95103480ad38cc3f52e7e1bde2bcee7cd9355d0b9138ac0c",
    },
};
export const FACE_ANALYSIS_COREML_MODELS = {
    detector: {
        id: "chatcut-face-analysis-detector",
        version: "1.0.0-fp16",
        name: "face-analysis-detector-fp16.onnx",
        bytes: 293770,
        sha256: "94ca0ada259074815ced0ebb669b227b61910dc2657cc0f9105f6bc4c8c26bb1",
        executionBackend: "coreml",
    },
    landmarks: {
        id: "chatcut-face-analysis-landmarks",
        version: "1.0.0-fp16",
        name: "face-analysis-landmarks-fp16.onnx",
        bytes: 2559844,
        sha256: "227fbb0c33b143943c5908068775fbb04326ccb567f539716b60c951b6fae0fe",
        executionBackend: "coreml",
    },
};
export const FACE_ANALYSIS_NEUROPILOT_MODELS = {
    detector: {
        id: "chatcut-face-analysis-detector",
        version: "1.0.0-mediatek",
        name: "face-analysis-detector-mediatek.onnx",
        bytes: 436941,
        sha256: "c34abf6582a4a940e8b621d4fe22f9b4344ea80ab9de7b0e1725e77004c3e09e",
        executionBackend: "neuropilot",
    },
    landmarks: {
        id: "chatcut-face-analysis-landmarks",
        version: "1.0.0-mediatek",
        name: "face-analysis-landmarks-mediatek.onnx",
        bytes: 4957214,
        sha256: "cd43b944b7df5c684d04a7f3febce5675fc56720a5aa24e4ab46858b88b93785",
        executionBackend: "neuropilot",
    },
};
