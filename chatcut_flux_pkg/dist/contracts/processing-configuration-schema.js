import { z } from "zod";
import { SMART_OBJECT_MAX_PROMPT_POINTS, SMART_OBJECT_MAX_REFINEMENTS, } from "./processing.js";
import { microsecondsSchema } from "./primitives-schema.js";
const contentSha256 = z.string().regex(/^[a-f\d]{64}$/);
const unit = z.number().finite().min(0).max(1);
const point = z
    .object({
    x: unit.lt(1),
    y: unit.lt(1),
    positive: z.boolean().optional(),
    step: z.number().int().min(0).lt(SMART_OBJECT_MAX_PROMPT_POINTS).optional(),
})
    .strict();
const points = z.array(point).min(1).max(SMART_OBJECT_MAX_PROMPT_POINTS);
const box = z
    .object({
    x: unit,
    y: unit,
    width: unit.min(1 / 256),
    height: unit.min(1 / 256),
})
    .strict()
    .refine((b) => b.x + b.width <= 1 && b.y + b.height <= 1, "Selection box exceeds source bounds");
const refinement = z
    .object({
    timestamp: microsecondsSchema,
    box: box.optional(),
    points: points.optional(),
})
    .strict()
    .refine((r) => r.box !== undefined || r.points !== undefined, "A refinement needs a box or points");
const rect = z
    .object({ x: unit, y: unit, width: unit.positive(), height: unit.positive() })
    .strict()
    .refine((r) => r.x + r.width <= 1 && r.y + r.height <= 1, "Selection rectangle exceeds source bounds");
const corner = z.object({ x: unit, y: unit }).strict();
const quad = z.tuple([corner, corner, corner, corner]).refine((q) => q.every((a, i) => {
    const b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 1e-5;
}), "Select a nondegenerate convex quad in clockwise image order");
export const processingConfigurationSchema = z
    .object({
    "beat-tracking": z.object({}).strict().optional(),
    "planar-tracking": z
        .object({
        selection: z
            .object({
            contentSha256,
            timestamp: microsecondsSchema,
            quad,
            sampleRate: z
                .union([z.literal("native"), z.number().int().min(1).max(120)])
                .optional(),
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    "camera-tracking": z
        .object({
        selection: z
            .union([
            z
                .object({
                contentSha256,
                timestamp: microsecondsSchema,
                part: z.enum(["head", "body", "leftHand", "rightHand"]),
                personId: z.int().min(0).max(2147483647),
            })
                .strict(),
            z
                .object({
                contentSha256,
                timestamp: microsecondsSchema,
                part: z.literal("custom"),
                rect,
            })
                .strict(),
        ])
            .optional(),
    })
        .strict()
        .optional(),
    "object-tracking": z
        .object({
        selection: z
            .object({
            contentSha256,
            timestamp: microsecondsSchema,
            rect,
        })
            .strict()
            .optional(),
    })
        .strict()
        .optional(),
    "smart-object-matte": z
        .object({
        selection: z
            .object({
            id: z.string().regex(/^[A-Za-z0-9_-]+$/),
            itemId: z.string().min(1),
            assetId: z.string().min(1),
            contentSha256,
            sourceIn: microsecondsSchema,
            timestamp: microsecondsSchema,
            point,
            points: points.optional(),
            box: box.optional(),
            refinements: z
                .array(refinement)
                .min(1)
                .max(SMART_OBJECT_MAX_REFINEMENTS)
                .refine((list) => list.every((entry, index) => index === 0 ||
                entry.timestamp > list[index - 1].timestamp), "Refinements must have ascending timestamps")
                .optional(),
        })
            .strict()
            .refine((selection) => !selection.refinements?.some((refinement) => refinement.timestamp === selection.timestamp), "A refinement cannot be on the seed frame")
            .optional(),
    })
        .strict()
        .optional(),
    "depth-matte": z.object({}).strict().optional(),
    "portrait-matte": z.object({}).strict().optional(),
    "face-tracking": z.object({}).strict().optional(),
    "camera-motion": z.object({}).strict().optional(),
    "beauty-analysis": z.object({}).strict().optional(),
    "body-analysis": z.object({}).strict().optional(),
    "face-analysis": z.object({}).strict().optional(),
    "pose-analysis": z.object({}).strict().optional(),
    "hand-analysis": z.object({}).strict().optional(),
    "person-segmentation": z.object({}).strict().optional(),
    "hair-segmentation": z.object({}).strict().optional(),
})
    .strict();
