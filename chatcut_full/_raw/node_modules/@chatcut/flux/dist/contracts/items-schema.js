import { maskControlSchema } from "./mask-control-schema.js";
import { itemStabilizationSchema } from "./stabilization-schema.js";
import { appearanceSettingsSchema } from "../appearance/settings.js";
import { pixelBlendingModeSchema } from "./values-schema.js";
import { z } from "zod/v4";
import { processingCapabilityItemsSchema } from "./processing-capability-schema.js";
import { animationSchema } from "./animation-schema.js";
import { captionStyleSchema, storedCaptionModelSchema, } from "./captions-schema.js";
import { htmlElementOverrideSchema, motionGraphicAttributeOverridesSchema, } from "./motion-graphics-schema.js";
import { convertNumberToFrame } from "../time.js";
import { audioMediaProcessingSchema, pixelMediaProcessingSchema, } from "../processing/configuration.js";
import { finiteNumber, frameSchema, jsonRecord, nullableId, oneByDefault, zeroByDefault, } from "./primitives-schema.js";
export const normalBlendingModeByDefault = z.codec(pixelBlendingModeSchema.optional(), pixelBlendingModeSchema, {
    decode: (value) => value ?? "normal",
    encode: (value) => (value === "normal" ? undefined : value),
});
export const preservePitchByDefault = z.codec(z.enum(["changePitch", "preservePitch"]).optional(), z.enum(["changePitch", "preservePitch"]), {
    decode: (value) => value ?? "preservePitch",
    encode: (value) => (value === "preservePitch" ? undefined : value),
});
export const audioItemViewSchema = z.object({
    beats: z.enum(["off", "all", "downbeats"]).optional(),
});
export { itemColorGradeSchema } from "./color-grade-schema.js";
import { itemColorGradeSchema } from "./color-grade-schema.js";
export const itemAppearanceSchema = z.strictObject({
    enabled: z.boolean(),
    settings: appearanceSettingsSchema,
});
export const itemAppearanceSettingsSchema = z.strictObject({
    beauty: itemAppearanceSchema.optional(),
    body: itemAppearanceSchema.optional(),
});
const enabledByDefault = z.codec(z.boolean().optional(), z.boolean(), {
    decode: (value) => value ?? true,
    encode: (value) => (value ? undefined : false),
});
export const cropControlSchema = z.strictObject({
    enabled: enabledByDefault,
    top: zeroByDefault,
    right: zeroByDefault,
    bottom: zeroByDefault,
    left: zeroByDefault,
});
export const compositeControlSchema = z.strictObject({
    enabled: enabledByDefault,
    opacity: oneByDefault,
    blendingMode: normalBlendingModeByDefault,
    borderRadius: zeroByDefault,
});
export const volumeControlSchema = z.strictObject({
    enabled: enabledByDefault,
    level: zeroByDefault,
});
export const transformControlSchema = z.strictObject({
    enabled: enabledByDefault,
    height: finiteNumber,
    left: finiteNumber,
    rotation: zeroByDefault,
    top: finiteNumber,
    width: finiteNumber,
});
export const pixelItemShape = {
    enabled: z.boolean().optional(),
    colorGrade: itemColorGradeSchema.optional(),
    mask: maskControlSchema.optional(),
    animation: animationSchema.optional(),
    composite: compositeControlSchema.optional(),
    transform: transformControlSchema,
    durationFrames: frameSchema,
    fadeInDurationFrames: frameSchema.optional().default(convertNumberToFrame(0)),
    fadeOutDurationFrames: frameSchema
        .optional()
        .default(convertNumberToFrame(0)),
    id: z.string(),
    startFrame: frameSchema,
};
export const croppedPixelItemShape = {
    ...pixelItemShape,
    crop: cropControlSchema.optional(),
    keepAspectRatio: z.boolean(),
};
export const trackItemShape = { ...pixelItemShape, trackId: z.string() };
const speedCurveShape = {
    mode: z.literal("curve"),
    interpolation: z.enum(["linear", "smooth"]),
    points: z
        .array(z.strictObject({
        sourceTimestamp: finiteNumber.min(0),
        rate: finiteNumber.min(0.1).max(10),
    }))
        .min(2)
        .max(32)
        .refine((points) => points.every((point, index) => index === 0 ||
        point.sourceTimestamp > points[index - 1].sourceTimestamp), "Speed curve source times must increase"),
};
export const speedCurveSchema = z.strictObject(speedCurveShape);
export const mediaSpeedSchema = z.discriminatedUnion("mode", [
    z.strictObject({
        mode: z.literal("constant"),
        rate: finiteNumber.positive(),
    }),
    speedCurveSchema,
]);
export const mediaSpeedControlSchema = z.discriminatedUnion("mode", [
    z.strictObject({
        enabled: enabledByDefault,
        mode: z.literal("constant"),
        rate: finiteNumber.positive(),
    }),
    z.strictObject({ enabled: enabledByDefault, ...speedCurveShape }),
]);
export const audioItemSchema = z.object({
    enabled: z.boolean().optional(),
    view: audioItemViewSchema.optional(),
    processing: audioMediaProcessingSchema.optional(),
    animation: animationSchema.optional(),
    direction: z.enum(["forward", "reverse"]).optional(),
    speed: mediaSpeedControlSchema.optional(),
    playbackRate: z.never().optional(),
    speedCurve: z.never().optional(),
    assetId: z.string(),
    audioPitchMode: preservePitchByDefault,
    volume: volumeControlSchema.optional(),
    durationFrames: frameSchema,
    fadeInDurationFrames: frameSchema.optional().default(convertNumberToFrame(0)),
    fadeOutDurationFrames: frameSchema
        .optional()
        .default(convertNumberToFrame(0)),
    id: z.string(),
    sourceIn: finiteNumber,
    startFrame: frameSchema,
    trackId: z.string(),
    type: z.literal("audio"),
});
export const captionsItemSchema = captionStyleSchema.extend({
    mask: maskControlSchema.optional(),
    assetId: z.string(),
    composite: compositeControlSchema.optional(),
    captionModel: storedCaptionModelSchema.optional(),
    captionModelPath: z.string().optional(),
    height: finiteNumber,
    id: z.string(),
    left: finiteNumber,
    preset: z.string().optional(),
    punctuationMode: z.enum(["all", "default", "none"]),
    chineseScript: z.enum(["original", "simplified", "traditional"]).optional(),
    rotation: zeroByDefault,
    top: finiteNumber,
    type: z.literal("captions"),
    width: finiteNumber,
});
export const gifItemSchema = z.object({
    stabilization: itemStabilizationSchema.optional(),
    appearance: itemAppearanceSettingsSchema.optional(),
    speed: mediaSpeedControlSchema.optional(),
    playbackRate: z.never().optional(),
    speedCurve: z.never().optional(),
    ...croppedPixelItemShape,
    assetId: z.string(),
    sourceIn: finiteNumber,
    trackId: z.string(),
    type: z.literal("gif"),
});
export const imageItemSchema = z.object({
    appearance: itemAppearanceSettingsSchema.optional(),
    ...croppedPixelItemShape,
    assetId: z.string(),
    trackId: z.string(),
    type: z.literal("image"),
});
export const motionGraphicItemSchema = z.object({
    capabilities: processingCapabilityItemsSchema.optional(),
    ...croppedPixelItemShape,
    assetId: z.string(),
    attributeOverrides: motionGraphicAttributeOverridesSchema.nullable(),
    playbackRate: oneByDefault,
    propertyOverrides: jsonRecord.nullable(),
    trackId: z.string(),
    type: z.literal("motion-graphic"),
});
export const solidItemSchema = z.object({
    ...trackItemShape,
    color: z.string(),
    keepAspectRatio: z.boolean(),
    type: z.literal("solid"),
});
export const svgItemSchema = z.object({
    ...croppedPixelItemShape,
    assetId: z.string(),
    trackId: z.string(),
    type: z.literal("svg"),
});
export const textItemSchema = z.object({
    ...trackItemShape,
    align: z.enum(["center", "left", "right"]),
    background: z
        .object({
        borderRadius: finiteNumber,
        color: z.string(),
        horizontalPadding: finiteNumber,
    })
        .nullable(),
    color: z.string(),
    direction: z.enum(["ltr", "rtl"]),
    fontFamily: z.string(),
    fontSize: finiteNumber,
    fontStyle: z.object({ variant: z.string(), weight: z.string() }),
    letterSpacing: finiteNumber,
    lineHeight: finiteNumber,
    resizeOnEdit: z.boolean(),
    strokeColor: z.string(),
    strokeWidth: finiteNumber,
    text: z.string(),
    type: z.literal("text"),
});
export const timelineItemSchema = z.object({
    ...croppedPixelItemShape,
    assetId: z.string(),
    volume: volumeControlSchema.optional(),
    playbackRate: oneByDefault,
    sourceIn: finiteNumber,
    trackId: z.string(),
    type: z.literal("timeline"),
});
export const videoItemSchema = z.object({
    stabilization: itemStabilizationSchema.optional(),
    appearance: itemAppearanceSettingsSchema.optional(),
    processing: pixelMediaProcessingSchema.optional(),
    direction: z.enum(["forward", "reverse"]).optional(),
    speed: mediaSpeedControlSchema.optional(),
    playbackRate: z.never().optional(),
    speedCurve: z.never().optional(),
    ...croppedPixelItemShape,
    assetId: z.string(),
    sourceIn: finiteNumber,
    trackId: z.string(),
    type: z.literal("video"),
});
export const audioEffectItemSchema = z.object({
    capabilities: processingCapabilityItemsSchema.optional(),
    assetId: z.string(),
    enabled: z.boolean().optional(),
    id: z.string(),
    propertyOverrides: jsonRecord.optional(),
    sortOrder: finiteNumber.optional(),
    target: z.discriminatedUnion("kind", [
        z.object({ itemId: z.string(), kind: z.literal("item") }),
        z.object({ kind: z.literal("master") }),
        z.object({ kind: z.literal("track"), trackId: z.string() }),
    ]),
    type: z.literal("audio-effect"),
});
const pixelEffectItemShapeSchema = z.object({
    mask: maskControlSchema.optional(),
    elementOverrides: z
        .object({
        sourceVersion: z.string(),
        targets: z.record(z.string(), htmlElementOverrideSchema),
    })
        .nullable()
        .optional(),
    animation: animationSchema.optional(),
    assetId: z.string(),
    durationFrames: frameSchema,
    enabled: z.boolean().optional(),
    id: z.string(),
    processing: z.never().optional(),
    capabilities: processingCapabilityItemsSchema.optional(),
    propertyOverrides: jsonRecord.optional(),
    sortOrder: finiteNumber.optional(),
    startFrame: frameSchema,
    target: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("track"), trackId: z.string() }),
        z.object({ kind: z.literal("item"), itemId: z.string() }),
    ]),
    type: z.literal("pixel-effect"),
});
export const pixelEffectItemSchema = pixelEffectItemShapeSchema.refine((value) => value.assetId !== "builtin:effect-mask", "Mask is owned inline, not an Effect asset");
export const storedPixelEffectItemSchema = pixelEffectItemSchema;
export const transitionItemShape = {
    assetId: z.string(),
    durationFrames: frameSchema,
    enabled: z.boolean(),
    id: z.string(),
    incomingItemId: z.string(),
    outgoingItemId: z.string(),
    propertyOverrides: jsonRecord,
    trackId: nullableId,
};
export const audioTransitionItemSchema = z.object({
    ...transitionItemShape,
    type: z.literal("audio-transition"),
});
export const pixelTransitionItemSchema = z.object({
    ...transitionItemShape,
    type: z.literal("pixel-transition"),
    animation: animationSchema.optional(),
});
export const trackSchema = z.object({
    autoSelect: z.boolean().optional(),
    syncLock: z.boolean().optional(),
    solo: z.boolean().optional(),
    audioDucking: z
        .union([
        z.object({ role: z.literal("anchor") }),
        z.object({
            attackMs: finiteNumber.optional(),
            duckDepthDb: finiteNumber.optional(),
            releaseMs: finiteNumber.optional(),
            role: z.literal("follower"),
        }),
    ])
        .nullable()
        .optional(),
    hidden: z.boolean().optional(),
    id: z.string(),
    locked: z.boolean().optional(),
    muted: z.boolean().optional(),
    name: z.string().nullable(),
    order: finiteNumber,
    type: z.enum(["audio", "unknown", "video"]),
});
