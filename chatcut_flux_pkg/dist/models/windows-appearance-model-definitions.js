import { BLEMISH_OPENVINO_PROFILE, RETOUCH_OPENVINO_PROFILE, } from "./beauty-analysis-model-definitions.js";
export const WINDOWS_APPEARANCE_MODELS = {
    "chatcut-face-detail-landmarks": {
        id: "chatcut-face-detail-landmarks",
        version: "2.0.0-windows-cpu",
        name: "chatcut-face-detail-landmarks-windows.onnx",
        bytes: 1209493,
        sha256: "683a4b79b6b85d9173031dcbeaf9f16e1f2584d7add319e04cc6e99effbc817d",
    },
    "chatcut-face-identity": {
        id: "chatcut-face-identity",
        version: "2.0.0-windows-cpu",
        name: "chatcut-face-identity-windows.onnx",
        bytes: 7288971,
        sha256: "847781d9034fedf944d30abaf13abe9706e69810198efea45bcf9614a622a531",
    },
    "chatcut-face-segmentation": {
        id: "chatcut-face-segmentation",
        version: "2.0.0-windows-cpu",
        name: "chatcut-face-segmentation-windows.onnx",
        bytes: 828167,
        sha256: "fcaca7353841142740f5691e1b185993adf1a1e83843f4496203264cdbd754a8",
    },
    "chatcut-iris-landmarks": {
        id: "chatcut-iris-landmarks",
        version: "2.0.0-windows-cpu",
        name: "chatcut-iris-landmarks-windows.onnx",
        bytes: 75060,
        sha256: "7bf09b7f14994b54c05295f4b3abadc6653e81fa8d6521daa59d0953febb0ee2",
    },
    "chatcut-face-retouch": {
        ...RETOUCH_OPENVINO_PROFILE.model,
        executionBackend: "directml",
    },
    "chatcut-face-blemish-removal": {
        ...BLEMISH_OPENVINO_PROFILE.model,
        executionBackend: "directml",
    },
    "chatcut-skin-segmentation": {
        id: "chatcut-skin-segmentation",
        version: "2.2.0-directml",
        name: "chatcut-skin-segmentation-windows.fluxonnx",
        bytes: 8763462,
        sha256: "be570e33a0f14a47685fd2501a70373989d09acfecf884c8bf6bf28fdb1b4d05",
        executionBackend: "directml",
    },
};
