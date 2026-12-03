import { z } from "zod/v4";
export declare const storedChatAttachmentSchema: z.ZodObject<{
    category: z.ZodString;
    id: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>;
export declare const storedChatPromptSchema: z.ZodObject<{
    attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
        category: z.ZodString;
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>>>;
    text: z.ZodString;
}, z.core.$strip>;
export declare const chatReplyUsageSchema: z.ZodObject<{
    inputTokens: z.ZodOptional<z.ZodInt>;
    outputTokens: z.ZodOptional<z.ZodInt>;
    costUsd: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
export declare const chatReplyBlockSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    text: z.ZodString;
    type: z.ZodLiteral<"text">;
}, z.core.$strip>, z.ZodObject<{
    text: z.ZodString;
    type: z.ZodLiteral<"thinking">;
}, z.core.$strip>, z.ZodObject<{
    input: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
    result: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
    toolCallId: z.ZodOptional<z.ZodString>;
    name: z.ZodString;
    status: z.ZodEnum<{
        error: "error";
        completed: "completed";
        interrupted: "interrupted";
        running: "running";
    }>;
    type: z.ZodLiteral<"tool">;
}, z.core.$strip>], "type">;
export declare const chatReplyStatusSchema: z.ZodEnum<{
    failed: "failed";
    completed: "completed";
    interrupted: "interrupted";
    running: "running";
    blocked: "blocked";
    cancelled: "cancelled";
}>;
export declare const storedChatReplySchema: z.ZodObject<{
    blocks: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        text: z.ZodString;
        type: z.ZodLiteral<"text">;
    }, z.core.$strip>, z.ZodObject<{
        text: z.ZodString;
        type: z.ZodLiteral<"thinking">;
    }, z.core.$strip>, z.ZodObject<{
        input: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
        result: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
        toolCallId: z.ZodOptional<z.ZodString>;
        name: z.ZodString;
        status: z.ZodEnum<{
            error: "error";
            completed: "completed";
            interrupted: "interrupted";
            running: "running";
        }>;
        type: z.ZodLiteral<"tool">;
    }, z.core.$strip>], "type">>;
    error: z.ZodOptional<z.ZodObject<{
        details: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
        category: z.ZodOptional<z.ZodString>;
        failureStage: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    usage: z.ZodOptional<z.ZodObject<{
        inputTokens: z.ZodOptional<z.ZodInt>;
        outputTokens: z.ZodOptional<z.ZodInt>;
        costUsd: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>;
    duration: z.ZodOptional<z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>>;
    turnCount: z.ZodOptional<z.ZodInt>;
    model: z.ZodOptional<z.ZodString>;
    sdkSessionId: z.ZodOptional<z.ZodString>;
    status: z.ZodEnum<{
        failed: "failed";
        completed: "completed";
        interrupted: "interrupted";
        running: "running";
        blocked: "blocked";
        cancelled: "cancelled";
    }>;
}, z.core.$strict>;
export declare const storedChatMessageSchema: z.ZodObject<{
    prompt: z.ZodObject<{
        attachments: z.ZodOptional<z.ZodArray<z.ZodObject<{
            category: z.ZodString;
            id: z.ZodString;
            name: z.ZodString;
        }, z.core.$strip>>>;
        text: z.ZodString;
    }, z.core.$strip>;
    reply: z.ZodOptional<z.ZodObject<{
        blocks: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
            text: z.ZodString;
            type: z.ZodLiteral<"text">;
        }, z.core.$strip>, z.ZodObject<{
            text: z.ZodString;
            type: z.ZodLiteral<"thinking">;
        }, z.core.$strip>, z.ZodObject<{
            input: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
            result: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
            toolCallId: z.ZodOptional<z.ZodString>;
            name: z.ZodString;
            status: z.ZodEnum<{
                error: "error";
                completed: "completed";
                interrupted: "interrupted";
                running: "running";
            }>;
            type: z.ZodLiteral<"tool">;
        }, z.core.$strip>], "type">>;
        error: z.ZodOptional<z.ZodObject<{
            details: z.ZodOptional<z.ZodType<import("./primitives.ts").JsonValue, unknown, z.core.$ZodTypeInternals<import("./primitives.ts").JsonValue, unknown>>>;
            category: z.ZodOptional<z.ZodString>;
            failureStage: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        usage: z.ZodOptional<z.ZodObject<{
            inputTokens: z.ZodOptional<z.ZodInt>;
            outputTokens: z.ZodOptional<z.ZodInt>;
            costUsd: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>>;
        duration: z.ZodOptional<z.ZodCustom<import("./primitives.ts").Microseconds, import("./primitives.ts").Microseconds>>;
        turnCount: z.ZodOptional<z.ZodInt>;
        model: z.ZodOptional<z.ZodString>;
        sdkSessionId: z.ZodOptional<z.ZodString>;
        status: z.ZodEnum<{
            failed: "failed";
            completed: "completed";
            interrupted: "interrupted";
            running: "running";
            blocked: "blocked";
            cancelled: "cancelled";
        }>;
    }, z.core.$strict>>;
    requestId: z.ZodString;
}, z.core.$strip>;
export type StoredChatAttachmentModel = z.infer<typeof storedChatAttachmentSchema>;
export type StoredChatPromptModel = z.infer<typeof storedChatPromptSchema>;
export type ChatReplyUsage = z.infer<typeof chatReplyUsageSchema>;
export type StoredChatReplyBlockModel = z.infer<typeof chatReplyBlockSchema>;
export type StoredChatReplyModel = z.infer<typeof storedChatReplySchema>;
export type ChatReplyStatus = z.infer<typeof chatReplyStatusSchema>;
export type StoredChatMessageModel = z.infer<typeof storedChatMessageSchema>;
export declare const markerColorSchema: z.ZodEnum<{
    red: "red";
    green: "green";
    blue: "blue";
    cyan: "cyan";
    fuchsia: "fuchsia";
    pink: "pink";
    purple: "purple";
    yellow: "yellow";
}>;
export declare const markerTargetSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    assetId: z.ZodString;
    kind: z.ZodLiteral<"asset">;
}, z.core.$strip>, z.ZodObject<{
    itemId: z.ZodString;
    kind: z.ZodLiteral<"item">;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"timeline">;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"track">;
    trackId: z.ZodString;
}, z.core.$strip>], "kind">;
export declare const markerSchema: z.ZodObject<{
    color: z.ZodEnum<{
        red: "red";
        green: "green";
        blue: "blue";
        cyan: "cyan";
        fuchsia: "fuchsia";
        pink: "pink";
        purple: "purple";
        yellow: "yellow";
    }>;
    durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
    id: z.ZodString;
    name: z.ZodNullable<z.ZodString>;
    note: z.ZodNullable<z.ZodString>;
    startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.ts").Frame, import("./primitives.ts").Frame>>;
    target: z.ZodDiscriminatedUnion<[z.ZodObject<{
        assetId: z.ZodString;
        kind: z.ZodLiteral<"asset">;
    }, z.core.$strip>, z.ZodObject<{
        itemId: z.ZodString;
        kind: z.ZodLiteral<"item">;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"timeline">;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"track">;
        trackId: z.ZodString;
    }, z.core.$strip>], "kind">;
}, z.core.$strip>;
export type StoredMarkerColor = z.infer<typeof markerColorSchema>;
export type StoredMarkerTargetModel = z.infer<typeof markerTargetSchema>;
export type StoredMarkerModel = z.infer<typeof markerSchema>;
export declare const storedFolderSchema: z.ZodObject<{
    folderId: z.ZodCodec<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodNullable<z.ZodString>>;
    id: z.ZodString;
    name: z.ZodString;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
export declare const storedProjectSchema: z.ZodObject<{
    audioAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    audioEffectAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    audioTransitionAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    captionsAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    description: z.ZodNullable<z.ZodString>;
    folders: z.ZodArray<z.ZodObject<{
        folderId: z.ZodCodec<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodNullable<z.ZodString>>;
        id: z.ZodString;
        name: z.ZodString;
        sortOrder: z.ZodNumber;
    }, z.core.$strip>>;
    fileAssets: z.ZodDefault<z.ZodArray<z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>>;
    frameRate: z.ZodOptional<z.ZodNumber>;
    gifAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    imageAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    lutAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    motionGraphicAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    name: z.ZodString;
    nextTranscriptionSpeakerId: z.ZodOptional<z.ZodNumber>;
    pixelEffectAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    pixelTransitionAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    projectId: z.ZodString;
    readOnly: z.ZodBoolean;
    schemaVersion: z.ZodLiteral<49>;
    svgAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    timelines: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
    transcriptionAssets: z.ZodArray<z.ZodObject<{
        resourcePath: z.ZodString;
        statKey: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    translationAssets: z.ZodOptional<z.ZodArray<z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>>;
    transcriptionSpeakers: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodNumber;
        name: z.ZodString;
    }, z.core.$strip>>>;
    videoAssets: z.ZodArray<z.ZodUnion<readonly [z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        name: z.ZodOptional<z.ZodString>;
        resourcePath: z.ZodString;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        folderId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        hidden: z.ZodOptional<z.ZodBoolean>;
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        origin: z.ZodOptional<z.ZodEnum<{
            template: "template";
            imported: "imported";
            generated: "generated";
            derived: "derived";
            recorded: "recorded";
            clipboard: "clipboard";
            library: "library";
        }>>;
        sortOrder: z.ZodOptional<z.ZodNumber>;
    }, z.core.$loose>]>>;
}, z.core.$strip>;
