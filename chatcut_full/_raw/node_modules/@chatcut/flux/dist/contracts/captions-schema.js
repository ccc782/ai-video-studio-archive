import { normalizeCaptionCssEasing, normalizeLegacyCaptionAnimation, } from "../captions/caption-animation-compat.js";
import { z } from "zod/v4";
import { captionTemplateCapabilitiesSchema } from "./processing-capability-schema.js";
import { microsecondsSchema, signedMicrosecondsSchema, finiteNumber, jsonRecord, nullableId, } from "./primitives-schema.js";
const CSS_LENGTH_PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(em|px)?$/i;
function formatNumber(value) {
    const rounded = Math.round(value * 1_000_000) / 1_000_000;
    return String(Object.is(rounded, -0) ? 0 : rounded);
}
function parseCssLength(value, { allowNegative }) {
    const match = CSS_LENGTH_PATTERN.exec(value);
    if (!match)
        return null;
    const number = Number(match[1]);
    if (!Number.isFinite(number) || (!allowNegative && number < 0))
        return null;
    if (match[2] == null && number !== 0)
        return null;
    return `${formatNumber(number)}${match[2]?.toLowerCase() ?? "px"}`;
}
function cssLengthSchema({ allowNegative }) {
    return z
        .string()
        .trim()
        .refine((value) => parseCssLength(value, { allowNegative }) != null, "Expected a CSS length using px or em")
        .overwrite((value) => parseCssLength(value, { allowNegative }));
}
const signedCssLengthSchema = cssLengthSchema({ allowNegative: true });
export const captionCssEasingSchema = z
    .string()
    .trim()
    .refine((value) => normalizeCaptionCssEasing(value) != null, "Invalid CSS easing")
    .overwrite((value) => normalizeCaptionCssEasing(value));
function normalizeCaptionCssClipPath(value) {
    const match = /^inset\(([^()]*)\)$/i.exec(value.trim());
    if (!match)
        return null;
    const parts = match[1].trim().split(/\s+/);
    if (parts.length < 1 || parts.length > 4)
        return null;
    const normalized = parts.map((part) => {
        const length = /^((?:\d+(?:\.\d+)?|\.\d+))(em|px|%)?$/i.exec(part);
        if (!length)
            return null;
        const number = Number(length[1]);
        const unit = length[2]?.toLowerCase();
        if (!Number.isFinite(number) ||
            (unit === "%" && number > 100) ||
            (unit !== "%" && number > 10_000) ||
            (!unit && number !== 0)) {
            return null;
        }
        return `${formatNumber(number)}${unit ?? "px"}`;
    });
    if (normalized.some((part) => part == null))
        return null;
    const [top, right = top, bottom = top, left = right] = normalized;
    if (parts.length === 3)
        return `inset(${top} ${right} ${bottom} ${right})`;
    return `inset(${top} ${right} ${bottom} ${left})`;
}
export const captionCssClipPathSchema = z
    .string()
    .trim()
    .refine((value) => normalizeCaptionCssClipPath(value) != null, "Expected inset() with 1-4 values bounded to 0-100% or 0-10000px/em")
    .overwrite((value) => normalizeCaptionCssClipPath(value));
export const captionCssAnimationTransformSchema = z
    .object({
    rotate: z.number().finite().min(-3600).max(3600).optional(),
    scale: z.number().finite().min(0.01).max(10).optional(),
    translateX: signedCssLengthSchema
        .refine((value) => /(?:em|px)$/.test(value), "Expected px or em unit")
        .optional(),
    translateY: signedCssLengthSchema
        .refine((value) => /(?:em|px)$/.test(value), "Expected px or em unit")
        .optional(),
})
    .strict()
    .refine((value) => Object.keys(value).length > 0, "Expected a transform property");
export const captionCssAnimationKeyframeSchema = z
    .object({
    clipPath: captionCssClipPathSchema.optional(),
    offset: z.number().finite().min(0).max(1),
    opacity: z.number().finite().min(0).max(1).optional(),
    transform: captionCssAnimationTransformSchema.optional(),
})
    .strict()
    .refine((value) => value.clipPath !== undefined ||
    value.opacity !== undefined ||
    value.transform !== undefined, "Expected clipPath, opacity, or transform");
export const captionCssAnimationPhaseSchema = z
    .object({
    durationMs: z.number().finite().int().min(1).max(2000),
    easing: captionCssEasingSchema.optional(),
    keyframes: z.array(captionCssAnimationKeyframeSchema).min(2).max(8),
})
    .strict()
    .superRefine((value, context) => {
    if (value.keyframes[0]?.offset !== 0) {
        context.addIssue({
            code: "custom",
            message: "First keyframe offset must be 0",
        });
    }
    if (value.keyframes.at(-1)?.offset !== 1) {
        context.addIssue({
            code: "custom",
            message: "Last keyframe offset must be 1",
        });
    }
    for (let index = 1; index < value.keyframes.length; index += 1) {
        if (value.keyframes[index - 1].offset >= value.keyframes[index].offset) {
            context.addIssue({
                code: "custom",
                message: "Keyframe offsets must increase",
            });
        }
    }
});
export const captionHighlightCarryOverSchema = z
    .object({
    durationMs: z.number().finite().int().min(1).max(2000),
    easing: captionCssEasingSchema.optional(),
})
    .strict();
const canonicalCaptionCssAnimationSchema = z
    .object({
    enter: captionCssAnimationPhaseSchema.optional(),
    exit: captionCssAnimationPhaseSchema.optional(),
})
    .strict()
    .refine((value) => value.enter !== undefined || value.exit !== undefined, "Expected enter or exit animation");
// Legacy input is normalized on decode; saved animations are already canonical.
export const captionCssAnimationSchema = z.codec(z.unknown(), canonicalCaptionCssAnimationSchema, {
    decode: (value) => normalizeLegacyCaptionAnimation(value),
    encode: (value) => value,
});
export const captionRevealSchema = z
    .object({
    mode: z.enum(["all", "progressive"]),
    unit: z.literal("word"),
})
    .strict();
export const captionBackgroundSchema = z.object({
    animation: z.enum(["bounce", "fade", "none", "slide"]).nullable().optional(),
    borderRadius: finiteNumber.optional(),
    color: z.string(),
    opacity: finiteNumber.optional(),
    paddingX: finiteNumber.optional(),
    paddingY: finiteNumber.optional(),
    radius: finiteNumber.optional(),
    shadow: z.string().nullable().optional(),
});
export const captionTokenStyleSchema = z
    .object({ animation: captionCssAnimationSchema.nullable().optional() })
    .strict();
export const captionActiveStyleSchema = captionTokenStyleSchema.extend({
    color: z.string().optional(),
    background: captionBackgroundSchema.nullable().optional(),
});
export const captionStackedActiveStyleSchema = captionActiveStyleSchema.omit({
    animation: true,
});
export const captionStyleSchema = z.object({
    token: captionTokenStyleSchema.optional(),
    activeToken: captionActiveStyleSchema.optional(),
    stackedActiveStyle: captionStackedActiveStyleSchema.optional(),
    reveal: captionRevealSchema.optional(),
    template: z
        .object({
        path: z.string().min(1),
        runtime: z.enum(["html", "remotion"]),
        properties: jsonRecord.optional(),
        capabilities: captionTemplateCapabilitiesSchema.optional(),
    })
        .nullable()
        .optional(),
    align: z.enum(["center", "left", "right"]).optional(),
    backgroundColor: z.string().optional(),
    backgroundOpacity: finiteNumber.optional(),
    backgroundRadius: finiteNumber.optional(),
    color: z.string().optional(),
    decorationSlot: jsonRecord.nullable().optional(),
    direction: z.enum(["auto", "ltr", "rtl"]).optional(),
    displayMode: z.enum(["single", "stacked"]).nullable().optional(),
    fontFallbacks: z.array(z.string()).nullable().optional(),
    fontFamily: z.string().optional(),
    fontSize: finiteNumber.optional(),
    fontStyle: z
        .union([
        z.string(),
        z.object({
            italic: z.boolean().optional(),
            variant: z.string().optional(),
            weight: z.union([finiteNumber, z.string()]).optional(),
        }),
    ])
        .optional(),
    fontWeight: z.union([finiteNumber, z.string()]).optional(),
    highlightColors: z.array(z.string()).nullable().optional(),
    highlightUnit: z.enum(["line", "off", "word"]).optional(),
    letterSpacing: finiteNumber.optional(),
    lineHeight: finiteNumber.optional(),
    maxCharactersPerLine: finiteNumber.optional().nullable(),
    maxLines: finiteNumber.optional(),
    normalBackground: captionBackgroundSchema.nullable().optional(),
    opacity: finiteNumber.optional(),
    rotation: finiteNumber.optional(),
    padding: finiteNumber.optional(),
    pacing: z.enum(["auto", "phrase", "word"]).optional(),
    punctuationMode: z.enum(["all", "default", "none"]).optional(),
    chineseScript: z.enum(["original", "simplified", "traditional"]).optional(),
    shadowStrength: finiteNumber.optional(),
    stackedActiveOnTop: z.boolean().nullable().optional(),
    stackedGap: finiteNumber.nullable().optional(),
    stackedLineTiltDeg: z
        .object({ active: finiteNumber, normal: finiteNumber })
        .nullable()
        .optional(),
    strokeColor: z.string().optional(),
    strokeOpacity: finiteNumber.optional(),
    strokeWidth: finiteNumber.optional(),
    textShadow: z.string().optional(),
    textTransform: z.enum(["none", "uppercase"]).optional(),
    verticalAlign: z.enum(["center", "flex-end", "flex-start"]).optional(),
    wordGlow: jsonRecord.nullable().optional(),
    wordsPerPage: finiteNumber.nullable().optional(),
});
export const translationSourceBindingSchema = z.object({
    translationAssetId: z.string().min(1),
    segmentId: z.string().min(1),
    text: z.string().optional(),
});
export const storedCaptionTokenSchema = z
    .object({
    displayReplacementHead: z.boolean().optional(),
    displayReplacementTail: z.boolean().optional(),
    end: signedMicrosecondsSchema,
    highlight: z.boolean().optional(),
    hidden: z.boolean().nullable().optional(),
    id: z.string(),
    languageCode: z.string().nullable().optional(),
    lineIndex: finiteNumber.optional(),
    manualGroupId: z.string().optional(),
    rawText: z.string().optional(),
    sourceOccurrenceId: z.string().min(1).optional(),
    sourceTokenIds: z.array(z.string()).nullable().optional(),
    start: signedMicrosecondsSchema,
    text: z.string(),
    timingSource: z.enum(["aligned", "manual", "measured"]).optional(),
    translationSource: translationSourceBindingSchema.optional(),
})
    .passthrough();
const storedCaptionStyleSchema = captionStyleSchema
    .extend({
    token: captionTokenStyleSchema.passthrough().optional(),
    activeToken: captionActiveStyleSchema.passthrough().optional(),
    stackedActiveStyle: captionStackedActiveStyleSchema
        .passthrough()
        .optional(),
})
    .passthrough();
export const storedCaptionCardSchema = z
    .object({
    detached: z.boolean().optional(),
    locked: z.boolean().optional(),
    timingEdited: z.boolean().optional(),
    translationSource: translationSourceBindingSchema.optional(),
    end: microsecondsSchema,
    height: finiteNumber.optional(),
    hidden: z.boolean().optional(),
    id: z.string(),
    left: finiteNumber.optional(),
    start: microsecondsSchema,
    style: storedCaptionStyleSchema.optional(),
    textStyleRanges: z
        .array(z.object({
        endOffset: finiteNumber,
        id: z.string(),
        lineIndex: finiteNumber,
        selectedText: z.string(),
        emphasis: z.boolean().optional(),
        startOffset: finiteNumber,
        style: z.object({
            backgroundColor: z.string().optional(),
            color: z.string().optional(),
            fontFamily: z.string().optional(),
            fontSizeScale: finiteNumber.optional(),
            fontStyle: z.enum(["italic", "normal"]).optional(),
            fontWeight: z.string().optional(),
            strokeColor: z.string().optional(),
            strokeWidth: finiteNumber.optional(),
            textDecoration: z.enum(["none", "underline"]).optional(),
            textShadow: z.string().optional(),
        }),
    }))
        .optional(),
    tokens: z.array(storedCaptionTokenSchema),
    top: finiteNumber.optional(),
    width: finiteNumber.optional(),
})
    .passthrough();
export const storedCaptionTrackSchema = z
    .object({
    migrationBaseline: z
        .object({
        version: z.literal(1),
        requiresRebase: z.boolean().optional(),
        inputFingerprint: z.string(),
        wordCount: z.number().int().nonnegative(),
        assetIds: z.array(z.string()),
    })
        .optional(),
    suppressedTokenIds: z.array(z.string()).optional(),
    translationAssetIds: z.array(z.string().min(1)).optional(),
    name: z.string().optional(),
    locked: z.boolean().optional(),
    cards: z.array(storedCaptionCardSchema),
    height: finiteNumber.optional(),
    id: z.string(),
    languageCode: z.string().nullable().optional(),
    left: finiteNumber.optional(),
    sourceTrackId: nullableId,
    style: storedCaptionStyleSchema
        .extend({ preset: z.string().optional() })
        .optional(),
    top: finiteNumber.optional(),
    visible: z.boolean().optional(),
    width: finiteNumber.optional(),
})
    .passthrough();
export const storedCaptionModelSchema = z.object({
    tracks: z.array(storedCaptionTrackSchema),
});
