import { assetReferenceSchema, resourceReferenceSchema, transcriptionReferenceSchema, } from "./assets-schema.js";
import { STORED_PROJECT_MODEL_SCHEMA_VERSION } from "./values.js";
import { z } from "zod/v4";
import { finiteNumber, frameSchema, jsonValue, microsecondsSchema, nullableId, } from "./primitives-schema.js";
export const storedChatAttachmentSchema = z.object({
    category: z.string(),
    id: z.string(),
    name: z.string(),
});
export const storedChatPromptSchema = z.object({
    attachments: z.array(storedChatAttachmentSchema).optional(),
    text: z.string(),
});
export const chatReplyUsageSchema = z.strictObject({
    inputTokens: z.int().nonnegative().optional(),
    outputTokens: z.int().nonnegative().optional(),
    costUsd: finiteNumber.nonnegative().optional(),
});
export const chatReplyBlockSchema = z.discriminatedUnion("type", [
    z.object({ text: z.string(), type: z.literal("text") }),
    z.object({ text: z.string(), type: z.literal("thinking") }),
    z.object({
        input: jsonValue.optional(),
        result: jsonValue.optional(),
        toolCallId: z.string().min(1).optional(),
        name: z.string(),
        status: z.enum(["running", "completed", "error", "interrupted"]),
        type: z.literal("tool"),
    }),
]);
export const chatReplyStatusSchema = z.enum([
    "running",
    "completed",
    "blocked",
    "cancelled",
    "interrupted",
    "failed",
]);
export const storedChatReplySchema = z
    .strictObject({
    blocks: z.array(chatReplyBlockSchema),
    error: z
        .object({
        details: jsonValue.optional(),
        category: z.string().optional(),
        failureStage: z.string().optional(),
    })
        .optional(),
    usage: chatReplyUsageSchema.optional(),
    duration: microsecondsSchema.optional(),
    turnCount: z.int().nonnegative().optional(),
    model: z.string().min(1).optional(),
    sdkSessionId: z.string().min(1).optional(),
    status: chatReplyStatusSchema,
})
    .refine((reply) => reply.status === "running" ||
    !reply.blocks.some((block) => block.type === "tool" && block.status === "running"), { message: "Finished replies cannot contain running tools" });
export const storedChatMessageSchema = z.object({
    prompt: storedChatPromptSchema,
    reply: storedChatReplySchema.optional(),
    requestId: z.string(),
});
export const markerColorSchema = z.enum([
    "blue",
    "cyan",
    "fuchsia",
    "green",
    "pink",
    "purple",
    "red",
    "yellow",
]);
export const markerTargetSchema = z.discriminatedUnion("kind", [
    z.object({ assetId: z.string(), kind: z.literal("asset") }),
    z.object({ itemId: z.string(), kind: z.literal("item") }),
    z.object({ kind: z.literal("timeline") }),
    z.object({ kind: z.literal("track"), trackId: z.string() }),
]);
export const markerSchema = z.object({
    color: markerColorSchema,
    durationFrames: frameSchema,
    id: z.string(),
    name: z.string().nullable(),
    note: z.string().nullable(),
    startFrame: frameSchema,
    target: markerTargetSchema,
});
export const storedFolderSchema = z.object({
    folderId: nullableId,
    id: z.string(),
    name: z.string(),
    sortOrder: finiteNumber,
});
export const storedProjectSchema = z.object({
    audioAssets: z.array(assetReferenceSchema),
    audioEffectAssets: z.array(assetReferenceSchema),
    audioTransitionAssets: z.array(assetReferenceSchema),
    captionsAssets: z.array(assetReferenceSchema),
    description: z.string().nullable(),
    folders: z.array(storedFolderSchema),
    fileAssets: z.array(resourceReferenceSchema).default([]),
    frameRate: finiteNumber.positive().optional(),
    gifAssets: z.array(assetReferenceSchema),
    imageAssets: z.array(assetReferenceSchema),
    lutAssets: z.array(assetReferenceSchema),
    motionGraphicAssets: z.array(assetReferenceSchema),
    name: z.string(),
    nextTranscriptionSpeakerId: z.number().int().positive().optional(),
    pixelEffectAssets: z.array(assetReferenceSchema),
    pixelTransitionAssets: z.array(assetReferenceSchema),
    projectId: z.string(),
    readOnly: z.boolean(),
    schemaVersion: z.literal(STORED_PROJECT_MODEL_SCHEMA_VERSION),
    svgAssets: z.array(assetReferenceSchema),
    timelines: z.array(assetReferenceSchema),
    transcriptionAssets: z.array(transcriptionReferenceSchema),
    translationAssets: z.array(resourceReferenceSchema).optional(),
    transcriptionSpeakers: z
        .array(z.object({
        id: z.number().int().positive(),
        name: z.string().min(1),
    }))
        .optional(),
    videoAssets: z.array(assetReferenceSchema),
});
