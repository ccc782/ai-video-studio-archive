import { modelPackageDependencies } from "./model-definitions.js";
export const OBJECT_TRACKING_MODEL = {
    id: "nanotrack-sim",
    version: "1.0.0",
    files: [
        {
            name: "nanotrack_template.onnx",
            bytes: 1_049_694,
            sha256: "9b0034c3ce464af75eff207fdfdeb0f51a8c79510b2802357c8cfc7071671cfe",
        },
        {
            name: "nanotrack_backbone_sim.onnx",
            bytes: 1_056_849,
            sha256: "530bdd0cd00f19afab79a863e71ba71e3312395a5dc9151af675082bdaaa2fc4",
        },
        {
            name: "nanotrack_head_sim.onnx",
            bytes: 726_198,
            sha256: "0d8c0637be849f092cc7236cae02e55c8b9455ebe37ba50601d6115db4247cd9",
        },
    ],
};
export const OBJECT_TRACKING_MODELS = modelPackageDependencies(OBJECT_TRACKING_MODEL, {
    template: "nanotrack_template.onnx",
    backbone: "nanotrack_backbone_sim.onnx",
    head: "nanotrack_head_sim.onnx",
});
