import { z } from "zod/v4";
import { convertNumberToFrame, max, round } from "../time.js";
export const finiteNumber = z.number().finite();
export const frameSchema = z.codec(finiteNumber, z.custom((value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0), {
    decode: (value) => max(convertNumberToFrame(0), round(convertNumberToFrame(value))),
    encode: (value) => value,
});
export const statusSchema = z.enum(["failed", "pending"]);
export const fluxErrorSchema = z.object({
    code: z.string(),
    message: z.string(),
    source: z.string(),
    engineCode: z.string().optional(),
    operation: z.string().optional(),
    line: z.number().optional(),
    path: z.string().optional(),
    exitCode: z.number().nullable().optional(),
    signal: z.string().nullable().optional(),
    stderrTail: z.string().optional(),
    stderrTailTruncated: z.boolean().optional(),
});
export const zeroByDefault = z.codec(finiteNumber.optional(), finiteNumber, {
    decode: (value) => value ?? 0,
    encode: (value) => (value === 0 ? undefined : value),
});
export const oneByDefault = z.codec(finiteNumber.optional(), finiteNumber, {
    decode: (value) => value ?? 1,
    encode: (value) => (value === 1 ? undefined : value),
});
export const trueByDefault = z.codec(z.boolean().optional(), z.boolean(), {
    decode: (value) => value ?? true,
    encode: (value) => (value ? undefined : false),
});
export const nullableId = z.codec(z.string().nullable().optional(), z.string().min(1).nullable(), {
    decode: (value) => {
        if (!value)
            return null;
        return value;
    },
    encode: (value) => value ?? undefined,
});
export const jsonValue = z.lazy(() => z.union([
    z.null(),
    z.boolean(),
    finiteNumber,
    z.string(),
    z.array(jsonValue),
    z.record(z.string(), jsonValue),
]));
export const jsonRecord = z.record(z.string(), jsonValue);
export const microsecondsSchema = z.custom((value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
export const signedMicrosecondsSchema = z.custom((value) => typeof value === "number" && Number.isSafeInteger(value));
