import { z } from "zod/v4";
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const relativePath = z
    .string()
    .min(1)
    .refine((value) => !value.includes("\0") &&
    !value.startsWith("/") &&
    !value.includes("\\") &&
    !value.includes(":") &&
    value
        .split("/")
        .every((part) => part !== ".." && part !== "." && part !== ""), "Analysis paths must be contained project-relative paths");
const jsonRecord = z.record(z.string(), z.json());
const codeReference = z.object({ path: relativePath, sha256 }).strict();
export const motionGraphicAnalysisSchema = z
    .object({
    version: z.literal(1),
    status: z.enum(["ready", "error"]).optional(),
    error: z.string().optional(),
    providerDecisions: z
        .array(z
        .object({
        protocol: z.string(),
        provider: z.literal("artifact"),
        reason: z.string(),
        executionCandidate: z.string().optional(),
    })
        .strict())
        .optional(),
    prepared: z
        .lazy(() => motionGraphicAnalysisBundleSchema.shape.placements)
        .optional(),
    originalCode: codeReference,
    override: codeReference
        .extend({
        adapter: z.string().min(1),
        version: z.number().int().positive(),
    })
        .optional(),
    declarations: z
        .array(z
        .object({
        protocol: z.string().min(1),
        configuration: jsonRecord.optional(),
        inputTrackId: z.string().optional(),
    })
        .strict())
        .max(64),
    resources: z
        .array(z
        .object({
        id: z.string().min(1),
        kind: z.literal("web-analysis"),
        path: relativePath,
        sha256,
        bytes: z
            .number()
            .int()
            .positive()
            .max(4 * 1024 * 1024),
    })
        .strict())
        .max(4096),
    bindings: z
        .array(z
        .object({
        consumerId: z.string().min(1),
        sourceItemId: z.string().min(1),
        sourceAssetId: z.string().min(1),
        protocol: z.string().min(1),
        sourceKey: z.string().min(1),
    })
        .strict())
        .max(4096)
        .optional(),
})
    .strict();
export const motionGraphicAnalysisGeometrySchema = z
    .object({
    left: z.number().finite(),
    top: z.number().finite(),
    width: z.number().positive(),
    height: z.number().positive(),
    rotation: z.number().finite(),
    cropLeft: z.number().min(0).max(1),
    cropRight: z.number().min(0).max(1),
    cropTop: z.number().min(0).max(1),
    cropBottom: z.number().min(0).max(1),
})
    .strict();
export const motionGraphicAnalysisArtifactSchema = z
    .object({
    version: z.union([z.literal(1), z.literal(2)]),
    effect: z.string().min(1),
    model: z.string().min(1),
    sourceKey: z.string().min(1),
    hz: z.number().positive().max(120),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    configuration: jsonRecord.optional(),
    frames: z
        .array(z
        .object({
        tick: z.number().int().nonnegative(),
        sampleTime: z.number().finite().nonnegative().optional(),
    })
        .catchall(z.json()))
        .min(1)
        .max(241),
})
    .strict();
export const motionGraphicAnalysisBundleSchema = z
    .object({
    version: z.literal(1),
    artifacts: z.record(sha256, motionGraphicAnalysisArtifactSchema),
    placements: z
        .array(z
        .object({
        consumerId: z.string().min(1),
        inputTracks: z
            .array(z
            .object({
            id: z.string(),
            hidden: z.boolean(),
            items: z.array(z.string()),
        })
            .strict())
            .optional(),
        frameRate: z.number().positive().max(240),
        consumerStartFrame: z.number().finite(),
        consumerDurationFrames: z.number().positive(),
        consumerPlaybackRate: z.number().positive(),
        space: z
            .object({
            designWidth: z.number().positive(),
            designHeight: z.number().positive(),
            left: z.number().finite(),
            top: z.number().finite(),
            width: z.number().positive(),
            height: z.number().positive(),
            rotation: z.number().finite(),
        })
            .strict(),
        bindings: z
            .array(z
            .object({
            protocol: z.string().min(1),
            sourceItemId: z.string().min(1),
            sourceAssetId: z.string().min(1),
            sourceKey: z.string().min(1),
            fromFrame: z.number().finite().optional(),
            toFrame: z.number().finite().optional(),
            sourceStartFrame: z.number().finite(),
            sourceDurationFrames: z.number().positive(),
            sourceInSeconds: z.number().finite().nonnegative(),
            sourcePath: z.string().optional(),
            sourceContentSha256: sha256.optional(),
            playbackRate: z.number().positive(),
            image: z.boolean().optional(),
            item: motionGraphicAnalysisGeometrySchema,
            configuration: jsonRecord.optional(),
            artifactIds: z.array(sha256).min(1).max(4096),
        })
            .strict())
            .max(4096),
    })
        .strict())
        .min(1)
        .max(4096),
})
    .strict();
