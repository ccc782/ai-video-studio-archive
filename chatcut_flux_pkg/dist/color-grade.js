import { maskControlToRender } from "./mask-control.js";
export { analyzeColorFrame, createAutomaticColor } from "./automatic-color.js";
export { automaticColorSchema } from "./contracts/automatic-color.js";
export const ITEM_COLOR_GRADE_DEFAULTS = Object.freeze({
    automaticColor: null,
    inputProfile: "none",
    sourceLut: "",
    basicEnabled: true,
    exposure: 0,
    contrast: 1,
    highlights: 0,
    shadows: 0,
    clarity: 0,
    fade: 0,
    fadeRolloff: 0.5,
    temperature: 6500,
    tint: 0,
    skinBias: 0,
    saturation: 1,
    subtractiveSat: 1,
    richness: 0,
    bleachBypass: 0,
    colorBlend: 1,
    splitEnabled: false,
    splitMode: "natural",
    splitAmount: 0,
    splitHue: 35,
    splitPivot: 0.5,
    creativeEnabled: true,
    coreLook: "neutral",
    filmLookBlend: 1,
    lookLut: "",
    lookLutIntensity: 1,
    hslEnabled: true,
    hslHueRed: 0,
    hslSaturationRed: 0,
    hslLuminanceRed: 0,
    hslHueOrange: 0,
    hslSaturationOrange: 0,
    hslLuminanceOrange: 0,
    hslHueYellow: 0,
    hslSaturationYellow: 0,
    hslLuminanceYellow: 0,
    hslHueGreen: 0,
    hslSaturationGreen: 0,
    hslLuminanceGreen: 0,
    hslHueAqua: 0,
    hslSaturationAqua: 0,
    hslLuminanceAqua: 0,
    hslHueBlue: 0,
    hslSaturationBlue: 0,
    hslLuminanceBlue: 0,
    hslHuePurple: 0,
    hslSaturationPurple: 0,
    hslLuminancePurple: 0,
    hslHueMagenta: 0,
    hslSaturationMagenta: 0,
    hslLuminanceMagenta: 0,
    wheelsEnabled: true,
    lift_r: 0,
    lift_g: 0,
    lift_b: 0,
    gamma_r: 1,
    gamma_g: 1,
    gamma_b: 1,
    gain_r: 1,
    gain_g: 1,
    gain_b: 1,
    curvesEnabled: true,
    rgbCurve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
    ],
    redCurve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
    ],
    greenCurve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
    ],
    blueCurve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
    ],
    luminanceCurve: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
    ],
    hueVsHueCurve: [
        { x: 0, y: 0.5 },
        { x: 1, y: 0.5 },
    ],
    hueVsSaturationCurve: [
        { x: 0, y: 0.5 },
        { x: 1, y: 0.5 },
    ],
    hueVsLuminanceCurve: [
        { x: 0, y: 0.5 },
        { x: 1, y: 0.5 },
    ],
    filmEffectsEnabled: true,
    effectsBlend: 1,
    vignetteEnabled: false,
    vignetteAmount: 0.3,
    vignetteSize: 0.5,
    vignetteSoftness: 0.6,
    grainEnabled: false,
    grainAmount: 0.3,
    grainSize: 1,
    grainSoftness: 0.2,
    grainSaturation: 0.3,
    grainImageDefocus: 0.9,
    grainApplyToBlack: true,
    flickerEnabled: false,
    flickerUp: 20,
    flickerDown: 30,
    flickerFrames: 70,
    flickerSeed: 0,
    damageEnabled: false,
    damageDustDiameter: 2,
    damageDustCount: 10,
    damageScratchWidth: 2,
    damageScratchCount: 5,
    damageScratchDarkening: 40,
    damageScratchLightening: 40,
    damageSeed: 0,
    filmGateEnabled: false,
    filmGateRatio: 0,
    filmGateCurvatureEnabled: false,
    filmGateCurvature: 0.08,
    filmGateSoftness: 0,
    filmGatePadding: 0,
});
export const COLOR_GRADE_FIELDS = Object.keys(ITEM_COLOR_GRADE_DEFAULTS);
export function colorCorrectionSettings(grade) {
    const { inputProfile: _inputProfile, sourceLut: _sourceLut, ...settings } = ITEM_COLOR_GRADE_DEFAULTS;
    for (const field of COLOR_GRADE_FIELDS) {
        if (field === "inputProfile" || field === "sourceLut")
            continue;
        const value = grade?.[field];
        if (value !== undefined)
            Object.assign(settings, { [field]: value });
    }
    return settings;
}
export function isColorGradeAnimatedField(key) {
    return (Object.hasOwn(ITEM_COLOR_GRADE_DEFAULTS, key) &&
        typeof ITEM_COLOR_GRADE_DEFAULTS[key] === "number");
}
export function colorGradeLutReferences(grade) {
    return [
        ...(grade?.sourceLut
            ? [{ key: "sourceLut", assetId: grade.sourceLut }]
            : []),
        ...(grade?.corrections ?? []).flatMap((c) => c.enabled && c.lookLut
            ? [{ key: `corrections.${c.id}.lookLut`, assetId: c.lookLut }]
            : []),
    ];
}
export function colorCorrectionOwnerId(itemId, correctionId) {
    return `${itemId}:color:${correctionId}`;
}
export function colorGradeToRender(grade, start, fps) {
    if (!grade)
        return undefined;
    return {
        ...grade,
        corrections: grade.corrections.map((c) => ({
            ...c,
            mask: maskControlToRender(c.mask, start, fps),
        })),
    };
}
/** Flat addresses are transport patches; persisted corrections remain an ID-addressed list. */
export function colorGradeValues(grade) {
    const values = {};
    for (const key of ["inputProfile", "sourceLut"])
        values[key] = grade[key] ?? ITEM_COLOR_GRADE_DEFAULTS[key];
    for (const c of grade.corrections) {
        const settings = colorCorrectionSettings(c);
        for (const key of COLOR_GRADE_FIELDS)
            if (key !== "inputProfile" && key !== "sourceLut")
                values[`corrections.${c.id}.${key}`] = settings[key];
    }
    return values;
}
export function correctionAnimationField(path, grade) {
    const match = /^corrections\.([A-Za-z0-9_-]+)\.([^.]*)$/.exec(path);
    return match &&
        grade?.corrections.some((c) => c.id === match[1]) &&
        isColorGradeAnimatedField(match[2])
        ? match[2]
        : undefined;
}
