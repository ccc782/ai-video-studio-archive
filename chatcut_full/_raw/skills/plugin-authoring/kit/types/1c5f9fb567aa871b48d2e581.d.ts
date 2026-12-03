import type { ProcessingConfiguration } from "./processing-configuration.js";
/** Consumers are admitted only once their runtime result binder is implemented. */
export type ProcessingConsumer = "pixel-effect" | "motion-graphic" | "audio-effect";
export type ProcessingMediaKind = "audio" | "video" | "image" | "gif" | "solid" | "svg" | "text" | "motion-graphic" | "timeline";
export type ProcessingPipeline = "pixel-media" | "audio-media" | "frame-index";
interface ProcessingCapabilityDefinition {
    readonly consumers: readonly ProcessingConsumer[];
    readonly contextName: string | null;
    readonly itemMedia: boolean;
    readonly itemTargetOnly?: boolean;
    readonly managedCache: boolean;
    readonly mediaKinds: readonly ProcessingMediaKind[];
    readonly pipeline: ProcessingPipeline;
}
/** Media admission and consumer admission are independent contracts. */
export declare const PROCESSING_CAPABILITY_DEFINITIONS: {
    readonly "camera-tracking": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video"];
        readonly contextName: "cameraTracking";
    };
    readonly "camera-motion": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic", "audio-effect"];
        readonly mediaKinds: readonly ["video", "gif"];
        readonly contextName: "cameraMotion";
    };
    readonly "face-tracking": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "faceTracking";
    };
    readonly "beauty-analysis": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "beautyAnalysis";
        readonly itemTargetOnly: true;
    };
    readonly "face-analysis": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "faceAnalysis";
        readonly itemTargetOnly: true;
    };
    readonly "pose-analysis": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "poseAnalysis";
        readonly itemTargetOnly: true;
    };
    readonly "hand-analysis": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "handAnalysis";
        readonly itemTargetOnly: true;
    };
    readonly "person-segmentation": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "personSegmentation";
        readonly itemTargetOnly: true;
    };
    readonly "hair-segmentation": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "hairSegmentation";
        readonly itemTargetOnly: true;
    };
    readonly "body-analysis": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "bodyAnalysis";
        readonly itemTargetOnly: true;
    };
    readonly "planar-tracking": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly contextName: "planarTracking";
        readonly mediaKinds: readonly ["video", "gif"];
    };
    readonly "object-tracking": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "gif"];
        readonly contextName: "objectTracking";
    };
    readonly "depth-matte": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image"];
        readonly contextName: "depthMatte";
        readonly itemTargetOnly: true;
    };
    readonly "portrait-matte": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image"];
        readonly contextName: "portraitMatte";
        readonly itemTargetOnly: true;
    };
    readonly "smart-object-matte": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["video", "image", "gif"];
        readonly contextName: "smartObjectMatte";
        readonly itemTargetOnly: true;
    };
    readonly "beat-tracking": {
        readonly pipeline: "frame-index";
        readonly managedCache: true;
        readonly itemMedia: false;
        readonly consumers: readonly ["audio-effect", "pixel-effect", "motion-graphic"];
        readonly mediaKinds: readonly ["audio", "video"];
        readonly contextName: "beatTracking";
    };
    readonly "music-separation": {
        readonly pipeline: "audio-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["audio", "video"];
    };
    readonly "instrument-separation": {
        readonly pipeline: "audio-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["audio", "video"];
    };
    readonly "speech-enhance": {
        readonly pipeline: "audio-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["audio", "video"];
    };
    readonly "normalize-loudness": {
        readonly pipeline: "audio-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["audio", "video"];
    };
    readonly "noise-reduction": {
        readonly pipeline: "pixel-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["video"];
    };
    readonly deflicker: {
        readonly pipeline: "pixel-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["video"];
    };
    readonly "frame-interpolation": {
        readonly pipeline: "pixel-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["video"];
    };
    readonly "motion-blur": {
        readonly pipeline: "pixel-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["video"];
    };
    readonly "eye-contact": {
        readonly pipeline: "pixel-media";
        readonly managedCache: true;
        readonly itemMedia: true;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["video"];
    };
    readonly "depth-guide": {
        readonly pipeline: "pixel-media";
        readonly managedCache: false;
        readonly itemMedia: false;
        readonly consumers: readonly [];
        readonly contextName: null;
        readonly mediaKinds: readonly ["video"];
    };
};
export type ProcessingCapability = keyof typeof PROCESSING_CAPABILITY_DEFINITIONS;
export type ProcessingCapabilityFor<C extends ProcessingConsumer> = {
    [K in ProcessingCapability]: C extends (typeof PROCESSING_CAPABILITY_DEFINITIONS)[K]["consumers"][number] ? K : never;
}[ProcessingCapability];
export type ProcessingCapabilityForPipeline<P extends ProcessingPipeline> = {
    [K in ProcessingCapability]: (typeof PROCESSING_CAPABILITY_DEFINITIONS)[K]["pipeline"] extends P ? K : never;
}[ProcessingCapability];
export type ManagedProcessingCapability = {
    [K in ProcessingCapability]: (typeof PROCESSING_CAPABILITY_DEFINITIONS)[K]["managedCache"] extends true ? K : never;
}[ProcessingCapability];
export type ItemMediaCapability = {
    [K in ProcessingCapability]: (typeof PROCESSING_CAPABILITY_DEFINITIONS)[K]["itemMedia"] extends true ? K : never;
}[ProcessingCapability];
export declare const ITEM_MEDIA_CAPABILITIES: readonly ItemMediaCapability[];
export interface ProcessingCapabilityDeclaration<C extends ProcessingConsumer> {
    condition?: string;
    id: string;
    type: ProcessingCapabilityFor<C>;
}
export type ProcessingSelection = NonNullable<ProcessingConfiguration["camera-tracking"]>["selection"] | NonNullable<ProcessingConfiguration["smart-object-matte"]>["selection"] | NonNullable<ProcessingConfiguration["planar-tracking"]>["selection"] | NonNullable<ProcessingConfiguration["object-tracking"]>["selection"];
/** Compiled declaration, independent of its authored property condition. */
export interface RenderProcessingCapability<C extends ProcessingConsumer = ProcessingConsumer> extends ProcessingCapabilityItem {
    enabled: boolean;
    type: ProcessingCapabilityFor<C>;
}
export declare function processingCapabilitySupportsMedia(capability: ProcessingCapability, mediaKind: string): boolean;
export declare function processingCapabilitySupportsConsumer<C extends ProcessingConsumer>(capability: string, consumer: C): capability is ProcessingCapabilityFor<C>;
export declare function processingCapabilitiesFor<C extends ProcessingConsumer>(consumer: C): ProcessingCapabilityFor<C>[];
export declare function processingCapabilityDefinition<K extends ProcessingCapability>(capability: K): ProcessingCapabilityDefinition & (typeof PROCESSING_CAPABILITY_DEFINITIONS)[K];
export interface ProcessingCapabilityItem {
    id: string;
    selection?: ProcessingSelection;
    trackId?: string | null;
}
/** Consumer source binding combined with the selected producer's input. */
export type ProcessingCapabilityConfiguration<C extends ProcessingConsumer> = {
    [K in ProcessingCapabilityFor<C>]: NonNullable<ProcessingConfiguration[K & keyof ProcessingConfiguration]> & Pick<ProcessingCapabilityItem, "trackId">;
};
export declare function isProcessingCapabilityContextId(value: unknown): value is string;
export {};
