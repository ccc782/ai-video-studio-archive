import type { TranscriptionStatus } from "./models.js";
import { z } from "zod/v4";
import type { AssetPropertyModel, AudioEffectAssetPropertyModel } from "./assets.js";
import type { Status } from "./primitives.js";
export declare const rasterValueSchema: z.ZodObject<{
    format: z.ZodLiteral<"rg8-kb-rle">;
    width: z.ZodNumber;
    height: z.ZodNumber;
    revision: z.ZodString;
    data: z.ZodString;
}, z.core.$strict>;
export declare const pathPointSchema: z.ZodObject<{
    x: z.ZodNumber;
    y: z.ZodNumber;
    in: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
    out: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
}, z.core.$strip>;
export declare function pathPropertyPointsSchema(property: {
    closed: boolean;
}): z.ZodArray<z.ZodObject<{
    x: z.ZodNumber;
    y: z.ZodNumber;
    in: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
    out: z.ZodOptional<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
}, z.core.$strip>>;
export declare const assetPropertySchema: z.ZodType<AssetPropertyModel>;
export declare const assetPropertiesSchema: z.ZodArray<z.ZodType<AssetPropertyModel, unknown, z.core.$ZodTypeInternals<AssetPropertyModel, unknown>>>;
export declare const audioEffectAssetPropertiesSchema: z.ZodType<AudioEffectAssetPropertyModel[]>;
/** Validate the authored curve against its declared boundary semantics. */
export declare function curvePropertyPointsSchema(property: {
    periodic?: boolean;
}): z.ZodArray<z.ZodObject<{
    x: z.ZodNumber;
    y: z.ZodNumber;
}, z.core.$strip>>;
/** Validate authored instances without using array positions as property addresses. */
export declare function listPropertyValuesSchema(property: Extract<AssetPropertyModel, {
    type: "list";
}>): z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodString;
    properties: z.ZodRecord<z.ZodString, z.ZodJSONSchema>;
}, z.core.$strict>>;
export declare const mediaColorDescriptorSchema: z.ZodObject<{
    matrix: z.ZodString;
    primaries: z.ZodString;
    transfer: z.ZodString;
}, z.core.$strip>;
export declare const mediaTimecodeSchema: z.ZodObject<{
    startFrame: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.js").Frame, import("./primitives.js").Frame>>>;
    frameRate: z.ZodObject<{
        numerator: z.ZodNumber;
        denominator: z.ZodNumber;
    }, z.core.$strip>;
    dropFrame: z.ZodBoolean;
}, z.core.$strip>;
export declare const mediaStreamInfoSchema: z.ZodObject<{
    audioChannels: z.ZodNullable<z.ZodNumber>;
    audioCodec: z.ZodNullable<z.ZodString>;
    audioSampleRate: z.ZodNullable<z.ZodNumber>;
    audioStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
    audioStreamStartTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
    colorDescriptor: z.ZodOptional<z.ZodObject<{
        matrix: z.ZodString;
        primaries: z.ZodString;
        transfer: z.ZodString;
    }, z.core.$strip>>;
    timecode: z.ZodOptional<z.ZodObject<{
        startFrame: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.js").Frame, import("./primitives.js").Frame>>>;
        frameRate: z.ZodObject<{
            numerator: z.ZodNumber;
            denominator: z.ZodNumber;
        }, z.core.$strip>;
        dropFrame: z.ZodBoolean;
    }, z.core.$strip>>;
    containerFormat: z.ZodString;
    frameRate: z.ZodNumber;
    hasAlpha: z.ZodBoolean;
    videoCodec: z.ZodString;
    videoStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
}, z.core.$strip>;
export declare const mediaImageInfoSchema: z.ZodObject<{
    containerFormat: z.ZodString;
    hasAlpha: z.ZodBoolean;
    imageFormat: z.ZodString;
}, z.core.$strip>;
export declare const mediaGifInfoSchema: z.ZodObject<{
    containerFormat: z.ZodString;
    frameEndTimestamps: z.ZodOptional<z.ZodArray<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>>;
    hasAlpha: z.ZodBoolean;
    imageFormat: z.ZodString;
    loopCount: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
}, z.core.$strip>;
export declare const audioAssetSchema: z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    duration: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        audioChannels: z.ZodNullable<z.ZodNumber>;
        audioCodec: z.ZodNullable<z.ZodString>;
        audioSampleRate: z.ZodNullable<z.ZodNumber>;
        audioStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        audioStreamStartTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        colorDescriptor: z.ZodOptional<z.ZodObject<{
            matrix: z.ZodString;
            primaries: z.ZodString;
            transfer: z.ZodString;
        }, z.core.$strip>>;
        timecode: z.ZodOptional<z.ZodObject<{
            startFrame: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.js").Frame, import("./primitives.js").Frame>>>;
            frameRate: z.ZodObject<{
                numerator: z.ZodNumber;
                denominator: z.ZodNumber;
            }, z.core.$strip>;
            dropFrame: z.ZodBoolean;
        }, z.core.$strip>>;
        containerFormat: z.ZodString;
        frameRate: z.ZodNumber;
        hasAlpha: z.ZodBoolean;
        videoCodec: z.ZodString;
        videoStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"audio">;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>;
export declare const gifAssetSchema: z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    duration: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        containerFormat: z.ZodString;
        frameEndTimestamps: z.ZodOptional<z.ZodArray<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>>;
        hasAlpha: z.ZodBoolean;
        imageFormat: z.ZodString;
        loopCount: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"gif">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>;
export declare const imageAssetSchema: z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        containerFormat: z.ZodString;
        hasAlpha: z.ZodBoolean;
        imageFormat: z.ZodString;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"image">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>;
export declare const storedMotionGraphicAssetSchema: z.ZodObject<{
    analysis: z.ZodOptional<z.ZodObject<{
        version: z.ZodLiteral<1>;
        status: z.ZodOptional<z.ZodEnum<{
            error: "error";
            ready: "ready";
        }>>;
        error: z.ZodOptional<z.ZodString>;
        providerDecisions: z.ZodOptional<z.ZodArray<z.ZodObject<{
            protocol: z.ZodString;
            provider: z.ZodLiteral<"artifact">;
            reason: z.ZodString;
            executionCandidate: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>>;
        prepared: z.ZodOptional<z.ZodLazy<z.ZodArray<z.ZodObject<{
            consumerId: z.ZodString;
            inputTracks: z.ZodOptional<z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                hidden: z.ZodBoolean;
                items: z.ZodArray<z.ZodString>;
            }, z.core.$strict>>>;
            frameRate: z.ZodNumber;
            consumerStartFrame: z.ZodNumber;
            consumerDurationFrames: z.ZodNumber;
            consumerPlaybackRate: z.ZodNumber;
            space: z.ZodObject<{
                designWidth: z.ZodNumber;
                designHeight: z.ZodNumber;
                left: z.ZodNumber;
                top: z.ZodNumber;
                width: z.ZodNumber;
                height: z.ZodNumber;
                rotation: z.ZodNumber;
            }, z.core.$strict>;
            bindings: z.ZodArray<z.ZodObject<{
                protocol: z.ZodString;
                sourceItemId: z.ZodString;
                sourceAssetId: z.ZodString;
                sourceKey: z.ZodString;
                fromFrame: z.ZodOptional<z.ZodNumber>;
                toFrame: z.ZodOptional<z.ZodNumber>;
                sourceStartFrame: z.ZodNumber;
                sourceDurationFrames: z.ZodNumber;
                sourceInSeconds: z.ZodNumber;
                sourcePath: z.ZodOptional<z.ZodString>;
                sourceContentSha256: z.ZodOptional<z.ZodString>;
                playbackRate: z.ZodNumber;
                image: z.ZodOptional<z.ZodBoolean>;
                item: z.ZodObject<{
                    left: z.ZodNumber;
                    top: z.ZodNumber;
                    width: z.ZodNumber;
                    height: z.ZodNumber;
                    rotation: z.ZodNumber;
                    cropLeft: z.ZodNumber;
                    cropRight: z.ZodNumber;
                    cropTop: z.ZodNumber;
                    cropBottom: z.ZodNumber;
                }, z.core.$strict>;
                configuration: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodJSONSchema>>;
                artifactIds: z.ZodArray<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>>>>;
        originalCode: z.ZodObject<{
            path: z.ZodString;
            sha256: z.ZodString;
        }, z.core.$strict>;
        override: z.ZodOptional<z.ZodObject<{
            path: z.ZodString;
            sha256: z.ZodString;
            adapter: z.ZodString;
            version: z.ZodNumber;
        }, z.core.$strict>>;
        declarations: z.ZodArray<z.ZodObject<{
            protocol: z.ZodString;
            configuration: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodJSONSchema>>;
            inputTrackId: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        resources: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            kind: z.ZodLiteral<"web-analysis">;
            path: z.ZodString;
            sha256: z.ZodString;
            bytes: z.ZodNumber;
        }, z.core.$strict>>;
        bindings: z.ZodOptional<z.ZodArray<z.ZodObject<{
            consumerId: z.ZodString;
            sourceItemId: z.ZodString;
            sourceAssetId: z.ZodString;
            protocol: z.ZodString;
            sourceKey: z.ZodString;
        }, z.core.$strict>>>;
    }, z.core.$strict>>;
    description: z.ZodString;
    duration: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
    fileName: z.ZodString;
    height: z.ZodNumber;
    id: z.ZodString;
    type: z.ZodLiteral<"motion-graphic">;
    capabilities: z.ZodOptional<z.ZodArray<z.ZodType<{
        id: string;
        type: import("./processing-capabilities.ts").ProcessingCapabilityFor<"motion-graphic">;
        condition?: string | undefined;
    }, unknown, z.core.$ZodTypeInternals<{
        id: string;
        type: import("./processing-capabilities.ts").ProcessingCapabilityFor<"motion-graphic">;
        condition?: string | undefined;
    }, unknown>>>>;
    name: z.ZodString;
    path: z.ZodString;
    properties: z.ZodNullable<z.ZodArray<z.ZodType<AssetPropertyModel, unknown, z.core.$ZodTypeInternals<AssetPropertyModel, unknown>>>>;
    runtime: z.ZodEnum<{
        html: "html";
        remotion: "remotion";
    }>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    width: z.ZodNumber;
}, z.core.$strip>;
export declare const svgAssetSchema: z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        containerFormat: z.ZodString;
        hasAlpha: z.ZodBoolean;
        imageFormat: z.ZodString;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"svg">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>;
export declare const videoAssetSchema: z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    duration: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
    hasAudio: z.ZodBoolean;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        audioChannels: z.ZodNullable<z.ZodNumber>;
        audioCodec: z.ZodNullable<z.ZodString>;
        audioSampleRate: z.ZodNullable<z.ZodNumber>;
        audioStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        audioStreamStartTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        colorDescriptor: z.ZodOptional<z.ZodObject<{
            matrix: z.ZodString;
            primaries: z.ZodString;
            transfer: z.ZodString;
        }, z.core.$strip>>;
        timecode: z.ZodOptional<z.ZodObject<{
            startFrame: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.js").Frame, import("./primitives.js").Frame>>>;
            frameRate: z.ZodObject<{
                numerator: z.ZodNumber;
                denominator: z.ZodNumber;
            }, z.core.$strip>;
            dropFrame: z.ZodBoolean;
        }, z.core.$strip>>;
        containerFormat: z.ZodString;
        frameRate: z.ZodNumber;
        hasAlpha: z.ZodBoolean;
        videoCodec: z.ZodString;
        videoStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"video">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>;
export declare const storedMediaAssetSchema: z.ZodUnion<readonly [z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    duration: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        audioChannels: z.ZodNullable<z.ZodNumber>;
        audioCodec: z.ZodNullable<z.ZodString>;
        audioSampleRate: z.ZodNullable<z.ZodNumber>;
        audioStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        audioStreamStartTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        colorDescriptor: z.ZodOptional<z.ZodObject<{
            matrix: z.ZodString;
            primaries: z.ZodString;
            transfer: z.ZodString;
        }, z.core.$strip>>;
        timecode: z.ZodOptional<z.ZodObject<{
            startFrame: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.js").Frame, import("./primitives.js").Frame>>>;
            frameRate: z.ZodObject<{
                numerator: z.ZodNumber;
                denominator: z.ZodNumber;
            }, z.core.$strip>;
            dropFrame: z.ZodBoolean;
        }, z.core.$strip>>;
        containerFormat: z.ZodString;
        frameRate: z.ZodNumber;
        hasAlpha: z.ZodBoolean;
        videoCodec: z.ZodString;
        videoStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"audio">;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>, z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    duration: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        containerFormat: z.ZodString;
        frameEndTimestamps: z.ZodOptional<z.ZodArray<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>>;
        hasAlpha: z.ZodBoolean;
        imageFormat: z.ZodString;
        loopCount: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"gif">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>, z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        containerFormat: z.ZodString;
        hasAlpha: z.ZodBoolean;
        imageFormat: z.ZodString;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"image">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>, z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        containerFormat: z.ZodString;
        hasAlpha: z.ZodBoolean;
        imageFormat: z.ZodString;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"svg">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>, z.ZodObject<{
    contentSha256: z.ZodOptional<z.ZodString>;
    duration: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
    hasAudio: z.ZodBoolean;
    height: z.ZodNumber;
    mediaInfo: z.ZodOptional<z.ZodObject<{
        audioChannels: z.ZodNullable<z.ZodNumber>;
        audioCodec: z.ZodNullable<z.ZodString>;
        audioSampleRate: z.ZodNullable<z.ZodNumber>;
        audioStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        audioStreamStartTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
        colorDescriptor: z.ZodOptional<z.ZodObject<{
            matrix: z.ZodString;
            primaries: z.ZodString;
            transfer: z.ZodString;
        }, z.core.$strip>>;
        timecode: z.ZodOptional<z.ZodObject<{
            startFrame: z.ZodPipe<z.ZodNumber, z.ZodCodec<z.ZodNumber, z.ZodCustom<import("./primitives.js").Frame, import("./primitives.js").Frame>>>;
            frameRate: z.ZodObject<{
                numerator: z.ZodNumber;
                denominator: z.ZodNumber;
            }, z.core.$strip>;
            dropFrame: z.ZodBoolean;
        }, z.core.$strip>>;
        containerFormat: z.ZodString;
        frameRate: z.ZodNumber;
        hasAlpha: z.ZodBoolean;
        videoCodec: z.ZodString;
        videoStreamEndTimestamp: z.ZodNullable<z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>>;
    }, z.core.$strip>>;
    type: z.ZodLiteral<"video">;
    width: z.ZodNumber;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    fileName: z.ZodString;
    id: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>]>;
export declare const storedLutAssetSchema: z.ZodObject<{
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    id: z.ZodString;
    fileName: z.ZodString;
    path: z.ZodString;
    name: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    type: z.ZodLiteral<"lut">;
}, z.core.$strip>;
export declare const storedCaptionsAssetSchema: z.ZodObject<{
    fileName: z.ZodOptional<z.ZodString>;
    path: z.ZodOptional<z.ZodString>;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    id: z.ZodString;
    type: z.ZodLiteral<"captions">;
}, z.core.$strip>;
export declare const storedAudioEffectAssetSchema: z.ZodObject<{
    capabilities: z.ZodOptional<z.ZodType<import("./effects.ts").AudioCapabilityDeclaration[], unknown, z.core.$ZodTypeInternals<import("./effects.ts").AudioCapabilityDeclaration[], unknown>>>;
    processingCapabilities: z.ZodOptional<z.ZodNever>;
    runtime: z.ZodOptional<z.ZodObject<{
        kind: z.ZodLiteral<"web">;
    }, z.core.$strip>>;
    path: z.ZodString;
    description: z.ZodString;
    id: z.ZodString;
    name: z.ZodString;
    properties: z.ZodType<AudioEffectAssetPropertyModel[], unknown, z.core.$ZodTypeInternals<AudioEffectAssetPropertyModel[], unknown>>;
    type: z.ZodLiteral<"audio-effect">;
}, z.core.$strip>;
export declare const storedPixelEffectAssetSchema: z.ZodObject<{
    capabilities: z.ZodOptional<z.ZodType<import("./effects.ts").PixelCapabilityDeclaration[], unknown, z.core.$ZodTypeInternals<import("./effects.ts").PixelCapabilityDeclaration[], unknown>>>;
    path: z.ZodString;
    description: z.ZodString;
    id: z.ZodString;
    name: z.ZodString;
    runtime: z.ZodOptional<z.ZodObject<{
        kind: z.ZodEnum<{
            html: "html";
            lut: "lut";
            remotion: "remotion";
            web: "web";
        }>;
    }, z.core.$strip>>;
    processingCapabilities: z.ZodOptional<z.ZodNever>;
    properties: z.ZodNullable<z.ZodArray<z.ZodType<AssetPropertyModel, unknown, z.core.$ZodTypeInternals<AssetPropertyModel, unknown>>>>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    type: z.ZodLiteral<"pixel-effect">;
}, z.core.$strip>;
export declare const storedAudioTransitionAssetSchema: z.ZodObject<{
    id: z.ZodString;
    path: z.ZodString;
    description: z.ZodString;
    name: z.ZodString;
    properties: z.ZodType<AudioEffectAssetPropertyModel[], unknown, z.core.$ZodTypeInternals<AudioEffectAssetPropertyModel[], unknown>>;
    type: z.ZodLiteral<"audio-transition">;
}, z.core.$strip>;
export declare const storedPixelTransitionAssetSchema: z.ZodObject<{
    runtime: z.ZodOptional<z.ZodObject<{
        kind: z.ZodEnum<{
            html: "html";
            remotion: "remotion";
            web: "web";
        }>;
    }, z.core.$strip>>;
    path: z.ZodString;
    description: z.ZodString;
    id: z.ZodString;
    name: z.ZodString;
    properties: z.ZodNullable<z.ZodArray<z.ZodType<AssetPropertyModel, unknown, z.core.$ZodTypeInternals<AssetPropertyModel, unknown>>>>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    type: z.ZodLiteral<"pixel-transition">;
}, z.core.$strip>;
export declare const storedTranscriptionSchema: z.ZodObject<{
    assetId: z.ZodString;
    languageCode: z.ZodNullable<z.ZodString>;
    status: z.ZodOptional<z.ZodCustom<TranscriptionStatus, TranscriptionStatus>>;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    utterances: z.ZodArray<z.ZodObject<{
        end: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
        id: z.ZodString;
        speakerId: z.ZodNullable<z.ZodNumber>;
        start: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
        text: z.ZodString;
        tokens: z.ZodArray<z.ZodObject<{
            end: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
            id: z.ZodString;
            start: z.ZodCustom<import("./primitives.js").Microseconds, import("./primitives.js").Microseconds>;
            text: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const assetOriginSchema: z.ZodEnum<{
    template: "template";
    imported: "imported";
    generated: "generated";
    derived: "derived";
    recorded: "recorded";
    clipboard: "clipboard";
    library: "library";
}>;
export type AssetOrigin = z.infer<typeof assetOriginSchema>;
export declare const memoryAssetBaseSchema: z.ZodObject<{
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    folderId: z.ZodNullable<z.ZodString>;
    hidden: z.ZodBoolean;
    id: z.ZodString;
    name: z.ZodString;
    origin: z.ZodOptional<z.ZodEnum<{
        template: "template";
        imported: "imported";
        generated: "generated";
        derived: "derived";
        recorded: "recorded";
        clipboard: "clipboard";
        library: "library";
    }>>;
    projectId: z.ZodString;
    resourcePath: z.ZodOptional<z.ZodString>;
    sortOrder: z.ZodNumber;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strip>;
export declare const memoryFileAssetBaseSchema: z.ZodObject<{
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    folderId: z.ZodNullable<z.ZodString>;
    hidden: z.ZodBoolean;
    id: z.ZodString;
    name: z.ZodString;
    origin: z.ZodOptional<z.ZodEnum<{
        template: "template";
        imported: "imported";
        generated: "generated";
        derived: "derived";
        recorded: "recorded";
        clipboard: "clipboard";
        library: "library";
    }>>;
    projectId: z.ZodString;
    resourcePath: z.ZodOptional<z.ZodString>;
    sortOrder: z.ZodNumber;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
    filename: z.ZodString;
    metadata: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>>;
    mimeType: z.ZodString;
    path: z.ZodString;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const storedFileAssetSchema: z.ZodObject<{
    id: z.ZodString;
    fileName: z.ZodString;
    originalFilename: z.ZodOptional<z.ZodString>;
    sizeBytes: z.ZodNumber;
    mimeType: z.ZodString;
    path: z.ZodString;
    fullContentSha256: z.ZodOptional<z.ZodString>;
    sourceRevision: z.ZodOptional<z.ZodString>;
    type: z.ZodLiteral<"file">;
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
}, z.core.$strict>;
export declare const memoryFileAssetSchema: z.ZodObject<{
    error: z.ZodOptional<z.ZodType<import("./primitives.js").FluxError, unknown, z.core.$ZodTypeInternals<import("./primitives.js").FluxError, unknown>>>;
    folderId: z.ZodNullable<z.ZodString>;
    hidden: z.ZodBoolean;
    id: z.ZodString;
    name: z.ZodString;
    origin: z.ZodOptional<z.ZodEnum<{
        template: "template";
        imported: "imported";
        generated: "generated";
        derived: "derived";
        recorded: "recorded";
        clipboard: "clipboard";
        library: "library";
    }>>;
    projectId: z.ZodString;
    resourcePath: z.ZodOptional<z.ZodString>;
    sortOrder: z.ZodNumber;
    status: z.ZodOptional<z.ZodType<Status, unknown, z.core.$ZodTypeInternals<Status, unknown>>>;
    metadata: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>>;
    filename: z.ZodString;
    originalFilename: z.ZodOptional<z.ZodString>;
    sizeBytes: z.ZodNumber;
    mimeType: z.ZodString;
    path: z.ZodString;
    fullContentSha256: z.ZodOptional<z.ZodString>;
    sourceRevision: z.ZodOptional<z.ZodString>;
    type: z.ZodLiteral<"file">;
}, z.core.$strip>;
export type MemoryAssetBase = z.infer<typeof memoryAssetBaseSchema>;
export type MemoryFileAssetBase = z.infer<typeof memoryFileAssetBaseSchema>;
export type StoredFileAssetModel = z.infer<typeof storedFileAssetSchema>;
export type MemoryFileAssetModel = z.infer<typeof memoryFileAssetSchema>;
export declare const resourceReferenceSchema: z.ZodObject<{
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
}, z.core.$strict>;
export declare const inlineResourceSchema: z.ZodObject<{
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
}, z.core.$loose>;
export declare const assetReferenceSchema: z.ZodUnion<readonly [z.ZodObject<{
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
}, z.core.$loose>]>;
export declare const transcriptionReferenceSchema: z.ZodObject<{
    resourcePath: z.ZodString;
    statKey: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type MediaColorDescriptor = z.infer<typeof mediaColorDescriptorSchema>;
export type MediaTimecode = z.infer<typeof mediaTimecodeSchema>;
export type MediaStreamInfo = z.infer<typeof mediaStreamInfoSchema>;
export type MediaImageInfo = z.infer<typeof mediaImageInfoSchema>;
export type MediaGifInfo = z.infer<typeof mediaGifInfoSchema>;
export type StoredAudioAssetModel = z.infer<typeof audioAssetSchema>;
export type StoredGifAssetModel = z.infer<typeof gifAssetSchema>;
export type StoredImageAssetModel = z.infer<typeof imageAssetSchema>;
export type StoredSvgAssetModel = z.infer<typeof svgAssetSchema>;
export type StoredVideoAssetModel = z.infer<typeof videoAssetSchema>;
export type StoredMotionGraphicAssetModel = z.infer<typeof storedMotionGraphicAssetSchema>;
export type StoredLutAssetModel = z.infer<typeof storedLutAssetSchema>;
export type StoredAudioEffectAssetModel = z.infer<typeof storedAudioEffectAssetSchema>;
export type StoredPixelEffectAssetModel = z.infer<typeof storedPixelEffectAssetSchema>;
export type StoredAudioTransitionAssetModel = z.infer<typeof storedAudioTransitionAssetSchema>;
export type StoredPixelTransitionAssetModel = z.infer<typeof storedPixelTransitionAssetSchema>;
export type StoredTranscription = z.infer<typeof storedTranscriptionSchema>;
