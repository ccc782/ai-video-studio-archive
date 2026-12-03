export const FRAME_INTERPOLATION_MODEL = {
    name: "model.onnx",
    bytes: 11400611,
    id: "chatcut-frame-interpolation",
    sha256: "f2a18769ec4a3b73423ce4f254a2d41901c34527f25cf0af0a4d89c879b0edfc",
    version: "2.0.0-cpu",
};
export const FRAME_INTERPOLATION_COREML_MODEL = {
    name: "model.onnx",
    bytes: 6687229,
    id: "chatcut-frame-interpolation",
    sha256: "32c8e9dee55958bb639bbbaa738037ed9b7c6034ae15fc5bc339ef9c8a11026c",
    version: "2.0.0-coreml",
    executionBackend: "coreml",
};
export const FRAME_INTERPOLATION_DIRECTML_MODEL = {
    name: "model.onnx",
    bytes: 5795751,
    id: "chatcut-frame-interpolation",
    sha256: "df659c86446c72780330c6e14fcf7772a375c1bde14c3e06184f45177ab6cdde",
    version: "2.0.0-directml",
    executionBackend: "directml",
};
export const FRAME_INTERPOLATION_COREML_MINIMUM_MACOS = 13;
export const FRAME_INTERPOLATION_MIDPOINT_MODELS = {
    cpu: {
        name: "model.onnx",
        bytes: 11400611,
        id: "chatcut-frame-interpolation-midpoint",
        sha256: "6b3df2d4a5424b99071bb2271cae6b3ef9ebaf0b24bf44e80cb94b993facccab",
        version: "1.0.0-cpu",
    },
    directml: {
        name: "model.onnx",
        bytes: 5795751,
        id: "chatcut-frame-interpolation-midpoint",
        sha256: "398d59f491c4557d39e431120bdadf34bbd3dce95067513b7a6b8f42c11804ce",
        version: "1.0.0-directml",
        executionBackend: "directml",
    },
    coreml: {
        name: "model.onnx",
        bytes: 6687229,
        id: "chatcut-frame-interpolation-midpoint",
        sha256: "afa5b848e5b95cff01efafa3951baf92a6d199f7581d591feac3be2cf1db6e37",
        version: "1.0.0-coreml",
        executionBackend: "coreml",
    },
};
