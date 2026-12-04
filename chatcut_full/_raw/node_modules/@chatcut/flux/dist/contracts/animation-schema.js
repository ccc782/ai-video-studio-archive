import { animationValueKind, holdsUntilNextPoint, } from "../animation/property-animation.js";
import { z } from "zod/v4";
import { isStepEasing } from "../animation/easing.js";
import { EASING_PRESETS } from "./animation.js";
export const keyframeEasingSchema = z.union([
    z.enum(EASING_PRESETS),
    z.literal("step"),
    z
        .object({
        type: z.literal("cubic-bezier"),
        x1: z.number().min(0).max(1),
        y1: z.number().finite(),
        x2: z.number().min(0).max(1),
        y2: z.number().finite(),
    })
        .strict(),
]);
const literal = z.lazy(() => z.union([
    z.null(),
    z.boolean(),
    z.number().finite(),
    z.string(),
    z.array(literal),
    z.record(z.string(), literal),
]));
export const keyframeTrackSchema = z
    .object({
    timing: z.enum(["microseconds", "progress"]),
    points: z
        .array(z
        .object({
        time: z
            .number()
            .finite()
            .min(-Number.MAX_SAFE_INTEGER)
            .max(Number.MAX_SAFE_INTEGER),
        value: literal,
        easing: keyframeEasingSchema.optional(),
    })
        .strict())
        .min(1),
})
    .strict()
    .superRefine((track, ctx) => {
    for (let i = 0; i < track.points.length; i++) {
        const point = track.points[i];
        if (track.timing === "progress" && (point.time < 0 || point.time > 1))
            ctx.addIssue({
                code: "custom",
                path: ["points", i, "time"],
                message: "Progress must be between 0 and 1",
            });
        if (i && point.time <= track.points[i - 1].time)
            ctx.addIssue({
                code: "custom",
                path: ["points", i, "time"],
                message: "Keyframe times must increase strictly",
            });
        if (point.easing !== undefined &&
            !isStepEasing(point.easing) &&
            (holdsUntilNextPoint(point) || !animationValueKind(point.value)))
            ctx.addIssue({
                code: "custom",
                path: ["points", i, "easing"],
                message: "Easing requires continuous interpolation",
            });
        const next = track.points[i + 1];
        const kind = animationValueKind(point.value);
        const nextKind = next ? animationValueKind(next.value) : null;
        if (next &&
            !holdsUntilNextPoint(point) &&
            (!kind ||
                !nextKind ||
                kind !== nextKind ||
                (kind === "vector" &&
                    point.value.length !==
                        next.value.length)))
            ctx.addIssue({
                code: "custom",
                path: ["points", i],
                message: "Interpolation requires matching numbers, vectors of equal length or colors",
            });
    }
});
export const animationSchema = z
    .object({
    tracks: z.record(z
        .string()
        .regex(/^(colorGrade\..+|properties\..+|transform\.(x|y|width|height|rotation|opacity)|decibelAdjustment|crop(Top|Right|Bottom|Left))$/), keyframeTrackSchema),
})
    .strict()
    .superRefine((animation, ctx) => {
    for (const [path, track] of Object.entries(animation.tracks)) {
        if ((path.startsWith("transform.") ||
            path === "decibelAdjustment" ||
            path.startsWith("crop")) &&
            track.points.some((p) => typeof p.value !== "number"))
            ctx.addIssue({
                code: "custom",
                path: ["tracks", path],
                message: "Item tracks require numbers",
            });
        if ([
            "transform.width",
            "transform.height",
            "transform.opacity",
            "cropTop",
            "cropRight",
            "cropBottom",
            "cropLeft",
        ].includes(path) &&
            track.points.some((p) => typeof p.value === "number" &&
                (p.value < 0 ||
                    ((path === "transform.opacity" || path.startsWith("crop")) &&
                        p.value > 1))))
            ctx.addIssue({
                code: "custom",
                path: ["tracks", path],
                message: "Invalid transform range",
            });
    }
});
