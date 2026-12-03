import type { RenderCaptionsItemModel } from "./items.js";
import type { RenderProjectModel, RenderTimelineAssetModel } from "./models.js";
import type { MediaProcessingConfiguration, Microseconds, ProcessingSourceBinding, ProcessingCapability, FluxError, MediaIdentity, ProcessingConsumer, ProcessingPipeline, JsonValue } from "./index.js";
export type ProcessingMediaMapping = {
    end: Microseconds;
    itemId: string;
    mediaEnd: Microseconds;
    mediaStart: Microseconds;
    start: Microseconds;
};
/** Processing output domains, independent of the source media kind. */
export type ProcessingConsumptionOptions = {
    audio: boolean;
    pixel: boolean;
};
export type ProcessingRequirementMapping = ProcessingMediaMapping & MediaIdentity & {
    endTimestamp: Microseconds;
    identity: JsonValue[];
    mediaKind: "audio" | "video" | "image" | "gif";
    reversed: boolean;
    startTimestamp: Microseconds;
};
export type ProcessingRequirement = {
    binding?: ProcessingSourceBinding;
    capabilityId: string;
    configuration?: ProcessingConfigurationResult;
    consumerItemId: string;
    consumerKind: "item" | "capability";
    consumerType: ProcessingConsumer | "item";
    duration: Microseconds;
    itemId?: string;
    mappings: ProcessingRequirementMapping[];
    processorType: ProcessingCapability;
    retainInput: boolean;
    start: Microseconds;
    timelineId: string;
} & ({
    error?: never;
    state: "ready";
} | {
    error?: never;
    state: "waiting-for-input";
} | {
    error: FluxError;
    state: "error";
});
export type ProcessingConfigurationInput = {
    pipeline: Exclude<ProcessingPipeline, "frame-index">;
    processing: MediaProcessingConfiguration;
};
export type ProcessingConfigurationResult = {
    configuration: string;
    processorType: string;
    resultKey: string;
};
export type ProcessingMediaInput = Omit<RenderProjectModel, "timelines"> & {
    timelines: Array<Omit<RenderTimelineAssetModel, "captionsItems"> & {
        captionsItems: Array<Pick<RenderCaptionsItemModel, "assetId" | "blendingMode" | "duration" | "fadeInDuration" | "fadeOutDuration" | "height" | "id" | "left" | "opacity" | "rotation" | "sourceIn" | "start" | "top" | "type" | "width">>;
    }>;
};
