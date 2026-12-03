import { curvePointsSchema, periodicCurvePointsSchema, } from "./curve-schema.js";
import { motionGraphicAnalysisSchema } from "./motion-graphic-analysis.js";
import { validateRaster } from "../assets/raster.js";
import { z } from "zod/v4";
import { motionGraphicCapabilityDeclarationsSchema, audioCapabilityDeclarationsSchema, pixelCapabilityDeclarationsSchema, } from "./processing-capability-schema.js";
import { isTranscriptionStatus } from "./values.js";
import { microsecondsSchema, signedMicrosecondsSchema, finiteNumber, frameSchema, fluxErrorSchema, statusSchema, } from "./primitives-schema.js";
const jsonValue = z.json();
const jsonRecord = z.record(z.string(), jsonValue);
const propertyName = z
    .string()
    .min(1)
    .refine((value) => value === value.trim(), "Must not contain surrounding whitespace.");
const propertyDescription = z.string().trim().min(1).optional();
const assetPropertyBase = {
    key: propertyName,
    label: propertyName,
    description: propertyDescription,
};
export const rasterValueSchema = z
    .object({
    format: z.literal("rg8-kb-rle"),
    width: z.number().int().min(1).max(16384),
    height: z.number().int().min(1).max(16384),
    revision: z.string().min(1),
    data: z.string(),
})
    .strict()
    .superRefine((value, context) => {
    try {
        validateRaster(value);
    }
    catch {
        context.addIssue({
            code: "custom",
            message: "Invalid affine coverage raster",
        });
    }
});
const pathCoordinate = z.number().finite().min(0).max(1);
export const pathPointSchema = z.object({
    x: pathCoordinate,
    y: pathCoordinate,
    in: z.tuple([pathCoordinate, pathCoordinate]).optional(),
    out: z.tuple([pathCoordinate, pathCoordinate]).optional(),
});
export function pathPropertyPointsSchema(property) {
    return z
        .array(pathPointSchema)
        .max(4096)
        .refine((points) => points.length === 0 || points.length >= (property.closed ? 3 : 2), "A path must be empty or contain enough nodes for its topology");
}
const colorSliderPropertySchema = z
    .object({
    key: propertyName,
    label: propertyName,
    description: propertyDescription,
    type: z.literal("color-slider"),
    defaultValue: z.number().finite(),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive().optional(),
    stops: z
        .array(z.object({
        position: z.number().finite().min(0).max(1),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }))
        .min(2)
        .max(32),
})
    .superRefine((property, context) => {
    if (property.min >= property.max ||
        property.defaultValue < property.min ||
        property.defaultValue > property.max) {
        context.addIssue({
            code: "custom",
            message: "Color slider requires min < max and a default within range.",
        });
    }
    if (property.stops[0]?.position !== 0 ||
        property.stops.at(-1)?.position !== 1 ||
        property.stops.some((stop, index) => index > 0 && stop.position <= property.stops[index - 1].position)) {
        context.addIssue({
            code: "custom",
            message: "Color stops must increase strictly from 0 to 1.",
        });
    }
});
const numericAssetProperty = {
    ...assetPropertyBase,
    max: finiteNumber.optional(),
    min: finiteNumber.optional(),
    sliderMax: finiteNumber.optional(),
    step: finiteNumber.optional(),
    type: z.enum(["number", "seconds", "hz", "db", "percent"]),
};
export const assetPropertySchema = z.discriminatedUnion("type", [
    z.object({
        ...assetPropertyBase,
        type: z.literal("group"),
        get properties() {
            return z.array(assetPropertySchema);
        },
    }),
    z.object({
        ...assetPropertyBase,
        type: z.literal("toggle"),
        defaultValue: z.boolean(),
        get properties() {
            return z.array(assetPropertySchema);
        },
    }),
    z
        .object({
        ...assetPropertyBase,
        type: z.literal("list"),
        defaultValue: z.array(z
            .object({
            id: z.string().regex(/^[A-Za-z0-9_-]+$/),
            kind: propertyName,
            properties: jsonRecord,
        })
            .strict()),
        variants: z
            .array(z
            .object({
            kind: propertyName,
            label: propertyName,
            properties: z.lazy(() => assetPropertiesSchema),
        })
            .strict())
            .min(1)
            .refine((variants) => new Set(variants.map((v) => v.kind)).size === variants.length, "Duplicate list variant"),
    })
        .superRefine((property, context) => {
        const result = listPropertyValuesSchema(property).safeParse(property.defaultValue);
        if (!result.success)
            for (const issue of result.error.issues)
                context.addIssue({
                    ...issue,
                    path: ["defaultValue", ...issue.path],
                });
    }),
    z
        .object({
        ...assetPropertyBase,
        type: z.literal("path"),
        closed: z.boolean(),
        defaultValue: z.array(pathPointSchema).max(4096),
    })
        .superRefine((property, context) => {
        const result = pathPropertyPointsSchema(property).safeParse(property.defaultValue);
        if (!result.success)
            for (const issue of result.error.issues)
                context.addIssue({
                    ...issue,
                    path: ["defaultValue", ...issue.path],
                });
    }),
    z.object({
        ...assetPropertyBase,
        type: z.literal("raster"),
        format: z.literal("rg8-kb-rle"),
        defaultValue: rasterValueSchema.nullable(),
    }),
    z.object({
        ...assetPropertyBase,
        type: z.literal("data"),
        defaultValue: jsonValue,
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z
            .array(z.object({
            position: z.number().finite().min(0).max(1),
            opacity: z.number().finite().min(0).max(1),
        }))
            .min(2)
            .max(8),
        type: z.literal("opacity-stops"),
    }),
    colorSliderPropertySchema,
    z
        .object({
        ...assetPropertyBase,
        type: z.literal("curve"),
        periodic: z.boolean().optional(),
        defaultValue: curvePointsSchema,
    })
        .superRefine((property, context) => {
        const result = curvePropertyPointsSchema(property).safeParse(property.defaultValue);
        if (!result.success)
            for (const issue of result.error.issues)
                context.addIssue({
                    ...issue,
                    path: ["defaultValue", ...issue.path],
                });
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.boolean(),
        type: z.literal("boolean"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("color"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("font"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("gif"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("image"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("lut"),
    }),
    z.discriminatedUnion("nullable", [
        z.object({
            ...numericAssetProperty,
            defaultValue: finiteNumber.nullable(),
            nullable: z.literal(true),
        }),
        z.object({
            ...numericAssetProperty,
            defaultValue: finiteNumber,
            nullable: z.literal(false).optional(),
        }),
    ]),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        options: z.array(z.object({ label: propertyName, value: z.string() })),
        type: z.literal("select"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("svg"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        maxLength: finiteNumber.optional(),
        multiline: z.boolean().optional(),
        type: z.literal("text"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("timeline"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.tuple([finiteNumber, finiteNumber]),
        type: z.literal("vec2"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.tuple([finiteNumber, finiteNumber, finiteNumber]),
        type: z.literal("vec3"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.tuple([
            finiteNumber,
            finiteNumber,
            finiteNumber,
            finiteNumber,
        ]),
        type: z.literal("vec4"),
    }),
    z.object({
        ...assetPropertyBase,
        defaultValue: z.string(),
        type: z.literal("video"),
    }),
]);
export const assetPropertiesSchema = z
    .array(assetPropertySchema)
    .superRefine((properties, context) => {
    function visit(properties, path, depth, keys = new Set()) {
        if (depth > 16) {
            context.addIssue({
                code: "custom",
                path,
                message: "Property groups exceed 16 nesting levels.",
            });
            return;
        }
        properties.forEach((property, index) => {
            const propertyPath = [...path, index];
            if (property.key !== undefined) {
                if (keys.has(property.key))
                    context.addIssue({
                        code: "custom",
                        path: [...propertyPath, "key"],
                        message: `Duplicate property key: ${property.key}`,
                    });
                keys.add(property.key);
            }
            if (property.type === "group" || property.type === "toggle")
                visit(property.properties, [...propertyPath, "properties"], depth + 1, keys);
            if (property.type === "list")
                property.variants.forEach((variant, variantIndex) => visit(variant.properties, [...propertyPath, "variants", variantIndex, "properties"], depth + 1));
        });
    }
    visit(properties, [], 0);
});
// The refinement narrows the property union without a one-way transform: stored
// assets must support both parse (load) and encode (save).
export const audioEffectAssetPropertiesSchema = assetPropertiesSchema.refine((properties) => properties.every((property) => property.type === "boolean" ||
    property.type === "select" ||
    property.type === "number" ||
    property.type === "seconds" ||
    property.type === "hz" ||
    property.type === "db" ||
    property.type === "percent"), "Audio effects require boolean, numeric or select properties.");
/** Validate the authored curve against its declared boundary semantics. */
export function curvePropertyPointsSchema(property) {
    return property.periodic ? periodicCurvePointsSchema : curvePointsSchema;
}
/** Validate authored instances without using array positions as property addresses. */
export function listPropertyValuesSchema(property) {
    return z
        .array(z
        .object({
        id: z.string().regex(/^[A-Za-z0-9_-]+$/),
        kind: propertyName,
        properties: jsonRecord,
    })
        .strict())
        .superRefine((values, context) => {
        const ids = new Set();
        values.forEach((value, index) => {
            if (ids.has(value.id))
                context.addIssue({
                    code: "custom",
                    path: [index, "id"],
                    message: "Duplicate list element ID",
                });
            ids.add(value.id);
            const variant = property.variants.find((variant) => variant.kind === value.kind);
            if (!variant) {
                context.addIssue({
                    code: "custom",
                    path: [index, "kind"],
                    message: "Unknown list variant",
                });
                return;
            }
            const definitions = new Map();
            const visit = (properties) => {
                for (const property of properties) {
                    if (property.key !== undefined)
                        definitions.set(property.key, property);
                    if (property.type === "group" || property.type === "toggle")
                        visit(property.properties);
                }
            };
            visit(variant.properties);
            for (const [key, authored] of Object.entries(value.properties)) {
                const definition = definitions.get(key);
                const valid = definition &&
                    (definition.type === "toggle" || definition.type === "boolean"
                        ? typeof authored === "boolean"
                        : definition.type === "list"
                            ? listPropertyValuesSchema(definition).safeParse(authored)
                                .success
                            : assetPropertySchema.safeParse({
                                ...definition,
                                defaultValue: authored,
                            }).success);
                if (!valid)
                    context.addIssue({
                        code: "custom",
                        path: [index, "properties", key],
                        message: "Invalid list element property",
                    });
            }
        });
    });
}
const sizeBytesSchema = z.number().int().nonnegative();
const storedAssetBase = {
    error: fluxErrorSchema.optional(),
    fileName: z.string(),
    id: z.string(),
    path: z.string(),
    sizeBytes: sizeBytesSchema.optional(),
    status: statusSchema.optional(),
};
export const mediaColorDescriptorSchema = z.object({
    matrix: z.string(),
    primaries: z.string(),
    transfer: z.string(),
});
export const mediaTimecodeSchema = z
    .object({
    startFrame: z.number().int().nonnegative().pipe(frameSchema),
    frameRate: z.object({
        numerator: z.number().int().positive(),
        denominator: z.number().int().positive(),
    }),
    dropFrame: z.boolean(),
})
    .refine(({ dropFrame, frameRate }) => !dropFrame ||
    (Number.isSafeInteger(frameRate.numerator) &&
        Number.isSafeInteger(frameRate.denominator) &&
        [30000n, 60000n].some((numerator) => BigInt(frameRate.numerator) * 1001n ===
            BigInt(frameRate.denominator) * numerator)), { message: "Drop-frame timecode requires 30000/1001 or 60000/1001 fps." });
export const mediaStreamInfoSchema = z.object({
    audioChannels: z.number().nullable(),
    audioCodec: z.string().nullable(),
    audioSampleRate: z.number().nullable(),
    audioStreamEndTimestamp: microsecondsSchema.nullable(),
    audioStreamStartTimestamp: signedMicrosecondsSchema.nullable(),
    colorDescriptor: mediaColorDescriptorSchema.optional(),
    timecode: mediaTimecodeSchema.optional(),
    containerFormat: z.string(),
    frameRate: finiteNumber,
    hasAlpha: z.boolean(),
    videoCodec: z.string(),
    videoStreamEndTimestamp: microsecondsSchema.nullable(),
});
export const mediaImageInfoSchema = z.object({
    containerFormat: z.string(),
    hasAlpha: z.boolean(),
    imageFormat: z.string(),
});
export const mediaGifInfoSchema = z.object({
    containerFormat: z.string(),
    frameEndTimestamps: z.array(microsecondsSchema).optional(),
    hasAlpha: z.boolean(),
    imageFormat: z.string(),
    loopCount: z.number().nullable().optional(),
});
export const audioAssetSchema = z.object({
    ...storedAssetBase,
    contentSha256: z.string().optional(),
    duration: microsecondsSchema,
    mediaInfo: mediaStreamInfoSchema.optional(),
    type: z.literal("audio"),
});
export const gifAssetSchema = z.object({
    ...storedAssetBase,
    contentSha256: z.string().optional(),
    duration: microsecondsSchema,
    height: finiteNumber,
    mediaInfo: mediaGifInfoSchema.optional(),
    type: z.literal("gif"),
    width: finiteNumber,
});
export const imageAssetSchema = z.object({
    ...storedAssetBase,
    contentSha256: z.string().optional(),
    height: finiteNumber,
    mediaInfo: mediaImageInfoSchema.optional(),
    type: z.literal("image"),
    width: finiteNumber,
});
export const storedMotionGraphicAssetSchema = z.object({
    analysis: motionGraphicAnalysisSchema.optional(),
    description: z.string(),
    duration: microsecondsSchema,
    fileName: z.string(),
    height: finiteNumber,
    id: z.string(),
    type: z.literal("motion-graphic"),
    capabilities: motionGraphicCapabilityDeclarationsSchema.optional(),
    name: z.string(),
    path: z.string(),
    properties: assetPropertiesSchema.nullable(),
    runtime: z.enum(["html", "remotion"]),
    status: statusSchema.optional(),
    error: fluxErrorSchema.optional(),
    width: finiteNumber,
});
export const svgAssetSchema = z.object({
    ...storedAssetBase,
    contentSha256: z.string().optional(),
    height: finiteNumber,
    mediaInfo: mediaImageInfoSchema.optional(),
    type: z.literal("svg"),
    width: finiteNumber,
});
export const videoAssetSchema = z.object({
    ...storedAssetBase,
    contentSha256: z.string().optional(),
    duration: microsecondsSchema,
    hasAudio: z.boolean(),
    height: finiteNumber,
    mediaInfo: mediaStreamInfoSchema.optional(),
    type: z.literal("video"),
    width: finiteNumber,
});
export const storedMediaAssetSchema = z.union([
    audioAssetSchema,
    gifAssetSchema,
    imageAssetSchema,
    svgAssetSchema,
    videoAssetSchema,
]);
export const storedLutAssetSchema = z.object({
    sizeBytes: sizeBytesSchema.optional(),
    id: z.string(),
    fileName: z.string(),
    path: z.string(),
    name: z.string().optional(),
    contentSha256: z.string().optional(),
    status: statusSchema.optional(),
    error: fluxErrorSchema.optional(),
    type: z.literal("lut"),
});
export const storedCaptionsAssetSchema = z.object({
    fileName: z.string().optional(),
    path: z.string().min(1).optional(),
    sizeBytes: sizeBytesSchema.optional(),
    id: z.string(),
    type: z.literal("captions"),
});
export const storedAudioEffectAssetSchema = z.object({
    capabilities: audioCapabilityDeclarationsSchema.optional(),
    processingCapabilities: z.never().optional(),
    runtime: z.object({ kind: z.literal("web") }).optional(),
    path: z.string(),
    description: z.string(),
    id: z.string(),
    name: z.string(),
    properties: audioEffectAssetPropertiesSchema,
    type: z.literal("audio-effect"),
});
export const storedPixelEffectAssetSchema = z.object({
    capabilities: pixelCapabilityDeclarationsSchema.optional(),
    path: z.string(),
    description: z.string(),
    id: z.string(),
    name: z.string(),
    runtime: z
        .object({ kind: z.enum(["web", "lut", "html", "remotion"]) })
        .optional(),
    processingCapabilities: z.never().optional(),
    properties: assetPropertiesSchema.nullable(),
    status: statusSchema.optional(),
    error: fluxErrorSchema.optional(),
    type: z.literal("pixel-effect"),
});
export const storedAudioTransitionAssetSchema = z.object({
    id: z.string(),
    path: z.string(),
    description: z.string(),
    name: z.string(),
    properties: audioEffectAssetPropertiesSchema,
    type: z.literal("audio-transition"),
});
export const storedPixelTransitionAssetSchema = z.object({
    runtime: z.object({ kind: z.enum(["web", "html", "remotion"]) }).optional(),
    path: z.string(),
    description: z.string(),
    id: z.string(),
    name: z.string(),
    properties: assetPropertiesSchema.nullable(),
    status: statusSchema.optional(),
    error: fluxErrorSchema.optional(),
    type: z.literal("pixel-transition"),
});
export const storedTranscriptionSchema = z.object({
    assetId: z.string(),
    languageCode: z.string().nullable(),
    status: z.custom(isTranscriptionStatus).optional(),
    error: fluxErrorSchema.optional(),
    utterances: z.array(z.object({
        end: microsecondsSchema,
        id: z.string(),
        speakerId: z.number().int().positive().nullable(),
        start: microsecondsSchema,
        text: z.string(),
        tokens: z.array(z.object({
            end: microsecondsSchema,
            id: z.string(),
            start: microsecondsSchema,
            text: z.string(),
        })),
    })),
});
export const assetOriginSchema = z.enum([
    "imported",
    "generated",
    "derived",
    "recorded",
    "clipboard",
    "library",
    "template",
]);
const logicalFilenameSchema = z
    .string()
    .min(1)
    .refine((value) => !/[\\/\0]/.test(value) && value !== "." && value !== "..", {
    message: "Expected a logical filename, not a path",
});
export const memoryAssetBaseSchema = z.object({
    error: fluxErrorSchema.optional(),
    folderId: z.string().nullable(),
    /** Project-owned library visibility; references remain valid when hidden. */
    hidden: z.boolean(),
    id: z.string().min(1),
    name: z.string(),
    origin: assetOriginSchema.optional(),
    projectId: z.string().min(1),
    /** Project-relative resource JSON location; absent for new assets. */
    resourcePath: z.string().optional(),
    sortOrder: finiteNumber.nonnegative(),
    status: statusSchema.optional(),
});
export const memoryFileAssetBaseSchema = memoryAssetBaseSchema.extend({
    filename: z.string(),
    metadata: z.record(z.string(), z.unknown()).nullable().optional(),
    mimeType: z.string(),
    path: z.string(),
    /** Exact byte count when known. Zero denotes an empty source. */
    sizeBytes: sizeBytesSchema.optional(),
});
const retainedFileFields = {
    originalFilename: logicalFilenameSchema.optional(),
    sizeBytes: sizeBytesSchema,
    mimeType: z.string().min(1),
    path: z
        .string()
        .min(1)
        .refine((value) => !value.includes("\0")),
    /** Standard SHA-256 of all source bytes, distinct from sampled media identity. */
    fullContentSha256: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .optional(),
    sourceRevision: z.string().min(1).optional(),
    type: z.literal("file"),
};
export const storedFileAssetSchema = z.strictObject({
    ...storedAssetBase,
    ...retainedFileFields,
    id: z.string().min(1),
    fileName: logicalFilenameSchema,
});
export const memoryFileAssetSchema = memoryFileAssetBaseSchema.extend({
    ...retainedFileFields,
    filename: logicalFilenameSchema,
});
export const resourceReferenceSchema = z.strictObject({
    folderId: z.string().nullable().optional(),
    hidden: z.boolean().optional(),
    origin: assetOriginSchema.optional(),
    name: z.string().optional(),
    resourcePath: z.string(),
    sortOrder: finiteNumber.optional(),
});
export const inlineResourceSchema = z
    .object({
    folderId: z.string().nullable().optional(),
    hidden: z.boolean().optional(),
    id: z.string(),
    name: z.string().optional(),
    origin: assetOriginSchema.optional(),
    sortOrder: finiteNumber.optional(),
})
    .passthrough();
export const assetReferenceSchema = z
    .union([resourceReferenceSchema, inlineResourceSchema])
    .refine((value) => !Object.hasOwn(value, "id") || !Object.hasOwn(value, "resourcePath"), "Inline resources cannot declare resourcePath");
export const transcriptionReferenceSchema = z.strictObject({
    resourcePath: z.string(),
    statKey: z.string().optional(),
});
