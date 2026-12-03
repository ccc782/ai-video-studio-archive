import type { MaskControl, RenderMaskControl } from "../mask-control.js";
import type { Frame, JsonValue, Microseconds } from "./primitives.js";
import type { Animation } from "./animation.js";
import type { HtmlElementOverride } from "./motion-graphics.js";
import type { ProcessingCapabilityDeclaration, ProcessingCapabilityItem, ProcessingCapabilityFor, RenderProcessingCapability } from "./processing-capabilities.js";
export type PixelProcessingCapability = ProcessingCapabilityFor<"pixel-effect">;
export type AudioProcessingCapability = ProcessingCapabilityFor<"audio-effect">;
export type PixelCapabilityDeclaration = ProcessingCapabilityDeclaration<"pixel-effect"> & {
    list?: {
        key: string;
        kind: string;
    };
};
export type AudioCapabilityDeclaration = ProcessingCapabilityDeclaration<"audio-effect">;
export type AudioCapabilityItem = ProcessingCapabilityItem;
export type PixelCapabilityItem = ProcessingCapabilityItem;
export type MemoryEffectItemModel = MemoryAudioEffectItemModel | MemoryPixelEffectItemModel;
export type AudioEffectTargetModel = {
    itemId: string;
    kind: "item";
} | {
    kind: "master";
} | {
    kind: "track";
    trackId: string;
};
export interface BaseAudioEffectItemModel {
    assetId: string;
    capabilities?: AudioCapabilityItem[];
    enabled: boolean;
    id: string;
    propertyOverrides: Record<string, JsonValue>;
    sortOrder: number;
    target: AudioEffectTargetModel;
    type: "audio-effect";
}
export type RenderAudioEffectItemModel = BaseAudioEffectItemModel & {
    resolvedCapabilities?: RenderProcessingCapability<"audio-effect">[];
};
export type MemoryAudioEffectItemModel = BaseAudioEffectItemModel;
export type PixelEffectElementOverrides = {
    sourceVersion: string;
    targets: Record<string, HtmlElementOverride>;
};
export interface BasePixelEffectItemModel {
    animation?: Animation;
    assetId: string;
    capabilities?: PixelCapabilityItem[];
    duration: Microseconds;
    elementOverrides?: PixelEffectElementOverrides | null;
    enabled?: boolean;
    id: string;
    /** Inline Mask data owned by this Effect. */
    mask?: MaskControl;
    propertyOverrides?: Record<string, JsonValue>;
    sortOrder?: number;
    start: Microseconds;
    target: PixelEffectTargetModel;
    type: "pixel-effect";
}
type FramePixelEffectItemModel = Omit<BasePixelEffectItemModel, "duration" | "start"> & {
    durationFrames: Frame;
    startFrame: Frame;
};
/** Producer inputs are independent of the consuming effect. */
/**
 * The source a processing result belongs to: content, configuration and the earliest
 * source timestamp it covers. A consumer drops the result when the frame it is
 * about to render no longer matches.
 */
export type ProcessingSourceBinding = {
    /** SHA-256 of the canonical result-changing processing configuration. */
    configurationSha256: string;
    contentSha256: string;
    minSourceTimestamp: Microseconds;
};
export interface RenderPixelEffectItemModel extends Omit<BasePixelEffectItemModel, "mask"> {
    deviceScaleFactor?: number;
    mask?: RenderMaskControl;
    resolvedCapabilities?: RenderProcessingCapability<"pixel-effect">[];
    viewportHeight?: number;
    viewportWidth?: number;
}
export type PixelEffectTargetModel = {
    kind: "track";
    trackId: string;
} | {
    itemId: string;
    kind: "item";
};
export interface MemoryPixelEffectItemModel extends FramePixelEffectItemModel {
    trackId: string | null;
}
export {};
