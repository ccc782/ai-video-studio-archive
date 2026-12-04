import { z } from "zod/v4";
import { maskSchema, maskShape } from "../mask.js";
import { keyframeTrackSchema } from "./animation-schema.js";
export const maskAnimationSchema = z.strictObject({
    tracks: z.record(z
        .string()
        .regex(/^(transparency|alphaProcessing|stroke\.(style|color|width|placement|dashLength|dashGap|dashOffset)|(nodes|corrections)\.[A-Za-z0-9_-]+\.(invert|parameters\.[A-Za-z0-9_]+))$/), keyframeTrackSchema),
});
export const maskStrokeSchema = z.strictObject({
    style: z.enum(["none", "solid", "dashed"]),
    color: z.string(),
    width: z.number().finite(),
    placement: z.number().finite(),
    dashLength: z.number().finite(),
    dashGap: z.number().finite(),
    dashOffset: z.number().finite(),
});
export const maskControlSchema = z
    .strictObject({
    ...maskShape,
    enabled: z.boolean(),
    transparency: z.number().finite(),
    alphaProcessing: z.enum(["none", "premultiply", "unpremultiply"]),
    stroke: maskStrokeSchema,
    animation: maskAnimationSchema.optional(),
})
    .superRefine((value, ctx) => {
    const parsed = maskSchema.safeParse({
        mode: value.mode,
        nodes: value.nodes,
        corrections: value.corrections,
    });
    if (!parsed.success)
        for (const issue of parsed.error.issues)
            ctx.addIssue({
                code: "custom",
                message: issue.message,
                path: issue.path,
            });
});
