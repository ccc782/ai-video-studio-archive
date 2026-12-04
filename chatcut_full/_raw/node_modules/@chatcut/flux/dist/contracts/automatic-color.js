import { z } from "zod/v4";
import { microsecondsSchema } from "./primitives-schema.js";
const unit = z.number().min(0).max(1);
const chroma = z.number().min(-0.5).max(0.5);
const amount = z.number().min(0).max(100);
const adjustment = z.number().min(-50).max(50);
const band = z.strictObject({
    y: unit,
    u: chroma,
    v: chroma,
    uu: unit,
    uv: chroma,
    vv: unit,
});
const bands = z.tuple([band, band, band]);
const estimates = z.strictObject({
    brightness: adjustment,
    contrast: adjustment,
    highlights: adjustment,
    shadows: adjustment,
    saturation: adjustment,
    tint: adjustment,
    temperature: adjustment,
    whites: adjustment,
    blacks: adjustment,
});
const source = z.strictObject({
    bands,
    estimates,
    mean: unit,
    black: unit,
    white: unit,
});
const control = z.strictObject({ enabled: z.boolean(), strength: amount });
export const automaticColorSchema = z.strictObject({
    source,
    correction: control,
    match: control.extend({
        reference: z
            .strictObject({
            name: z.string(),
            timestamp: microsecondsSchema,
            bands,
        })
            .optional(),
    }),
    smart: z.strictObject({
        enabled: z.boolean(),
        mode: z.enum(["general", "degray"]),
        generalStrength: amount,
        degrayStrength: amount,
    }),
});
