import { z } from "zod/v4";
export declare const motionGraphicAnalysisSchema: z.ZodObject<{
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
}, z.core.$strict>;
export type MotionGraphicAnalysis = z.infer<typeof motionGraphicAnalysisSchema>;
export declare const motionGraphicAnalysisGeometrySchema: z.ZodObject<{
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
export type MotionGraphicAnalysisGeometry = z.infer<typeof motionGraphicAnalysisGeometrySchema>;
export declare const motionGraphicAnalysisArtifactSchema: z.ZodObject<{
    version: z.ZodUnion<readonly [z.ZodLiteral<1>, z.ZodLiteral<2>]>;
    effect: z.ZodString;
    model: z.ZodString;
    sourceKey: z.ZodString;
    hz: z.ZodNumber;
    start: z.ZodNumber;
    end: z.ZodNumber;
    configuration: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodJSONSchema>>;
    frames: z.ZodArray<z.ZodObject<{
        tick: z.ZodNumber;
        sampleTime: z.ZodOptional<z.ZodNumber>;
    }, z.core.$catchall<z.ZodJSONSchema>>>;
}, z.core.$strict>;
export declare const motionGraphicAnalysisBundleSchema: z.ZodObject<{
    version: z.ZodLiteral<1>;
    artifacts: z.ZodRecord<z.ZodString, z.ZodObject<{
        version: z.ZodUnion<readonly [z.ZodLiteral<1>, z.ZodLiteral<2>]>;
        effect: z.ZodString;
        model: z.ZodString;
        sourceKey: z.ZodString;
        hz: z.ZodNumber;
        start: z.ZodNumber;
        end: z.ZodNumber;
        configuration: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodJSONSchema>>;
        frames: z.ZodArray<z.ZodObject<{
            tick: z.ZodNumber;
            sampleTime: z.ZodOptional<z.ZodNumber>;
        }, z.core.$catchall<z.ZodJSONSchema>>>;
    }, z.core.$strict>>;
    placements: z.ZodArray<z.ZodObject<{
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
    }, z.core.$strict>>;
}, z.core.$strict>;
export type MotionGraphicAnalysisBundle = z.infer<typeof motionGraphicAnalysisBundleSchema>;
export type MotionGraphicAnalysisPlacement = MotionGraphicAnalysisBundle["placements"][number];
export type MotionGraphicAnalysisBinding = MotionGraphicAnalysisPlacement["bindings"][number];
export type MotionGraphicAnalysisArtifact = MotionGraphicAnalysisBundle["artifacts"][string];
export type MotionGraphicAnalysisFrame = MotionGraphicAnalysisArtifact["frames"][number];
export interface MotionGraphicAnalysisSample {
    readonly assetId: string;
    readonly configuration?: Record<string, z.infer<ReturnType<typeof z.json>>>;
    readonly frame: MotionGraphicAnalysisFrame;
    readonly item: Readonly<MotionGraphicAnalysisGeometry>;
    readonly itemId: string;
    readonly model: string;
    readonly sampleRate: number;
    readonly sourceTick: number;
    readonly status: "ready";
}
