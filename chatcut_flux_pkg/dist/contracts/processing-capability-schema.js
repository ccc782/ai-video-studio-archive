import { processingCapabilitySupportsConsumer, isProcessingCapabilityContextId, } from "./processing-capabilities.js";
import { z } from "zod/v4";
import { processingConfigurationSchema } from "./processing-configuration-schema.js";
export function processingCapabilityTypeSchema(consumer) {
    return z.custom((value) => typeof value === "string" &&
        processingCapabilitySupportsConsumer(value, consumer), { message: `Unsupported processing capability for ${consumer}` });
}
const id = z
    .string()
    .max(128)
    .regex(/^[A-Za-z_$][A-Za-z0-9_$]*$/)
    .refine(isProcessingCapabilityContextId, "Reserved capability ID");
function capabilityDeclarationSchema(consumer) {
    return z
        .object({
        id,
        type: processingCapabilityTypeSchema(consumer),
        condition: z.string().min(1).max(4096).optional(),
    })
        .strict();
}
function capabilityDeclarationsSchema(declaration) {
    return z
        .array(declaration)
        .max(64)
        .refine((entries) => new Set(entries.map((entry) => entry.id)).size === entries.length, "Duplicate capability ID");
}
export const pixelCapabilityDeclarationsSchema = capabilityDeclarationsSchema(capabilityDeclarationSchema("pixel-effect").extend({
    list: z
        .object({ key: z.string().min(1), kind: z.string().min(1) })
        .strict()
        .optional(),
}));
export const processingCapabilityItemSchema = z
    .object({
    id,
    trackId: z.string().min(1).nullable().optional(),
    selection: z.custom().optional(),
})
    .strict()
    .superRefine((entry, ctx) => {
    if (entry.selection === undefined)
        return;
    const valid = [
        "smart-object-matte",
        "object-tracking",
        "planar-tracking",
        "camera-tracking",
    ].some((type) => processingConfigurationSchema.safeParse({
        [type]: { selection: entry.selection },
    }).success);
    if (!valid)
        ctx.addIssue({
            code: "custom",
            message: "Invalid capability selection",
        });
});
export const processingCapabilityItemsSchema = z
    .array(processingCapabilityItemSchema)
    .max(64)
    .refine((entries) => new Set(entries.map((entry) => entry.id)).size === entries.length, "Duplicate capability configuration");
export const audioCapabilityDeclarationsSchema = capabilityDeclarationsSchema(capabilityDeclarationSchema("audio-effect"));
export const motionGraphicCapabilityDeclarationsSchema = capabilityDeclarationsSchema(capabilityDeclarationSchema("motion-graphic"));
export const captionTemplateCapabilitiesSchema = capabilityDeclarationsSchema(z
    .object({
    id,
    type: processingCapabilityTypeSchema("motion-graphic"),
    enabled: z.boolean().optional(),
    trackId: z.string().min(1).nullable().optional(),
    selection: z.custom().optional(),
})
    .strict()
    .superRefine((entry, ctx) => {
    if (entry.selection === undefined)
        return;
    if (!processingConfigurationSchema.safeParse({
        [entry.type]: { selection: entry.selection },
    }).success)
        ctx.addIssue({
            code: "custom",
            message: "Invalid capability selection",
        });
}));
