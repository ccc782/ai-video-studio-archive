import { modelPackageDependencies } from "./model-definitions.js";
export const BEAT_TRACKING_MODEL = {
    id: "chatcut-beat",
    version: "1.0.0",
    files: [
        {
            name: "beat.onnx",
            bytes: 398_954,
            sha256: "77ab084a1b86d283e31c12f72bc91f26e6ce311f05ffe4de6ec2f75f5b570b73",
        },
        {
            name: "beat-dbn-v1.bin",
            bytes: 511_664,
            sha256: "25c630fef8396d6899c660324dd705b84ba3087eec3cd228e53aa40b81d67f64",
        },
    ],
};
export const BEAT_TRACKING_MODELS = modelPackageDependencies(BEAT_TRACKING_MODEL, { model: "beat.onnx", config: "beat-dbn-v1.bin" });
