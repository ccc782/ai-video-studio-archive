import { z } from "zod/v4";
import { microsecondsSchema } from "./primitives-schema.js";
export const audioBeatsSchema = z
    .array(z.object({
    sourceTimestamp: microsecondsSchema,
    beat: z.number().int().min(1).max(4),
}))
    .refine((values) => values.every((value, index) => index === 0 ||
    value.sourceTimestamp > values[index - 1].sourceTimestamp), "Beat source timestamps must increase");
