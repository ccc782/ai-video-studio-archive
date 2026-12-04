import { z } from "zod";
import { BUILTIN_MEDIA_PROCESSING } from "../builtins/media-processing.js";
// Each bit selects one stereo pair in the instrument separation cache.
export const INSTRUMENT_SEPARATION_SOURCES = {
    drums: 1 << 0,
    bass: 1 << 1,
    other: 1 << 2,
    vocals: 1 << 3,
    guitar: 1 << 4,
    piano: 1 << 5,
    violin: 1 << 6,
    viola: 1 << 7,
    cello: 1 << 8,
    doubleBass: 1 << 9,
};
export const MEDIA_PROCESSING = BUILTIN_MEDIA_PROCESSING;
const parameterSchemas = new Map();
for (const definition of MEDIA_PROCESSING) {
    if (parameterSchemas.has(definition.id))
        throw new Error(`Duplicate media processor: ${definition.id}`);
    const shape = {};
    for (const property of definition.properties) {
        if (property.type !== "number" && property.type !== "select")
            throw new Error(`Unsupported media processing parameter: ${property.key}`);
        if (Object.hasOwn(shape, property.key))
            throw new Error(`Duplicate media processing parameter: ${property.key}`);
        if (property.type === "select") {
            const schema = z.enum(property.options.map((option) => option.value));
            schema.parse(property.defaultValue);
            shape[property.key] = schema.default(property.defaultValue);
            continue;
        }
        let schema = z.number().finite();
        if (property.min !== undefined)
            schema = schema.min(property.min);
        if (property.max !== undefined)
            schema = schema.max(property.max);
        if (property.step !== undefined) {
            const step = property.step;
            if (!Number.isFinite(step) || step <= 0)
                throw new Error(`Invalid media processing parameter step: ${property.key}`);
            const origin = property.min ?? 0;
            schema = schema.refine((value) => {
                const steps = (value - origin) / step;
                return Math.abs(steps - Math.round(steps)) <= 1e-9;
            }, "Value must align to the declared step");
        }
        shape[property.key] = schema.default(schema.parse(property.defaultValue));
    }
    parameterSchemas.set(definition.id, z.object(shape).strict());
}
function configurationSchema(pipeline) {
    const shape = {};
    for (const definition of MEDIA_PROCESSING) {
        if (definition.pipeline !== pipeline)
            continue;
        shape[definition.id] = z
            .object({
            enabled: z.boolean(),
            propertyOverrides: parameterSchemas
                .get(definition.id)
                .partial()
                .optional(),
        })
            .strict()
            .optional();
    }
    return z.object(shape).strict();
}
export const audioMediaProcessingSchema = configurationSchema("audio-media");
export const pixelMediaProcessingSchema = configurationSchema("pixel-media");
