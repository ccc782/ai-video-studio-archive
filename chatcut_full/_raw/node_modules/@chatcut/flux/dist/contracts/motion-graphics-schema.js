import { z } from "zod/v4";
import { finiteNumber } from "./primitives-schema.js";
export const htmlElementOverrideSchema = z.object({
    text: z.string().optional(),
    style: z
        .object({
        backgroundColor: z.string().optional(),
        color: z.string().optional(),
        fill: z.string().optional(),
        fontFamily: z.string().optional(),
        fontSize: z.union([finiteNumber.nonnegative(), z.string()]).optional(),
        fontWeight: z
            .union([finiteNumber.min(1).max(1000), z.string()])
            .optional(),
        letterSpacing: z.union([finiteNumber, z.string()]).optional(),
        lineHeight: z.union([finiteNumber.nonnegative(), z.string()]).optional(),
        opacity: finiteNumber.min(0).max(1).optional(),
        stroke: z.string().optional(),
        strokeWidth: z.union([finiteNumber.nonnegative(), z.string()]).optional(),
        textAlign: z.string().optional(),
    })
        .optional(),
    transform: z
        .object({
        rotate: finiteNumber.optional(),
        scale: z
            .tuple([finiteNumber.positive(), finiteNumber.positive()])
            .optional(),
        translate: z.tuple([finiteNumber, finiteNumber]).optional(),
    })
        .optional(),
});
export const motionGraphicAttributeOverridesSchema = z.object({
    sourceVersion: z.string(),
    targets: z.record(z.string(), z.object({
        camera: z
            .object({
            position: z.object({
                x: finiteNumber,
                y: finiteNumber,
                z: finiteNumber,
            }),
            target: z.object({
                x: finiteNumber,
                y: finiteNumber,
                z: finiteNumber,
            }),
        })
            .optional(),
        objectTransform: z
            .object({
            position: z
                .object({
                x: finiteNumber.optional(),
                y: finiteNumber.optional(),
                z: finiteNumber.optional(),
            })
                .optional(),
            rotation: z
                .object({
                x: finiteNumber.optional(),
                y: finiteNumber.optional(),
                z: finiteNumber.optional(),
            })
                .optional(),
            scale: z
                .object({
                x: finiteNumber.optional(),
                y: finiteNumber.optional(),
                z: finiteNumber.optional(),
            })
                .optional(),
        })
            .optional(),
        ...htmlElementOverrideSchema.shape,
    })),
});
