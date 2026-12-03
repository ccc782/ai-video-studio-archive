export const POSE_ANALYSIS_MODELS = {
    detector: {
        id: "mediapipe-pose-detector",
        version: "1",
        name: "pose_detector.onnx",
        bytes: 11925656,
        sha256: "269874a4e8b4c86cf5dcd0aa46fd2f6ab9238ed53816cd1b3bfe35fb792d1b4b",
    },
    landmarks: {
        id: "chatcut-pose-analysis-landmarks",
        version: "1.0.0-fp32",
        name: "pose-analysis-landmarks-fp32.onnx",
        bytes: 12764714,
        sha256: "496ed7b902387981eab9b25a4bc5e35084813a58116e9b406f30ce96634220ac",
    },
};
export const POSE_ANALYSIS_WEBGPU_MODELS = {
    ...POSE_ANALYSIS_MODELS,
    landmarks: {
        id: "pose-full",
        version: "2",
        name: "pose_landmarks_full.onnx",
        bytes: 12790101,
        sha256: "fe5f43180a0c9748532c0f72f6dd8ea3be9e03a1e67b36809416af44c5732454",
    },
};
export const POSE_ANALYSIS_COREML_MODELS = {
    detector: {
        id: "chatcut-pose-analysis-detector",
        version: "1.0.0-coreml-fp16",
        name: "pose-analysis-detector-coreml-fp16.onnx",
        bytes: 6015583,
        sha256: "b43e12696897acbd5b59b6194c98bdfed22987c6e1cde1cce7cbd42838ac9c35",
        executionBackend: "coreml",
    },
    landmarks: {
        id: "chatcut-pose-analysis-landmarks",
        version: "1.0.0-coreml-fp16",
        name: "pose-analysis-landmarks-coreml-fp16.onnx",
        bytes: 6430429,
        sha256: "3f032b190bccc3ba8559e0cc3aaadde81ce28bc8d44cac56b7ea698f139e7887",
        executionBackend: "coreml",
    },
};
