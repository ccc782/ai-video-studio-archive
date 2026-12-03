import type { RenderProjectModel } from "./models.js";
import type { Microseconds, FluxError } from "./primitives.js";
import type { ProcessingRequest } from "./processing-request.js";
import type { ProcessingReadRequest } from "./processing-read.js";
import type { ProcessingRequestOptions, MediaProcessingEvent, ProcessingModelRequirement } from "./processing.js";
import type { CameraTrackingExecutionRequest } from "./camera-tracking.js";
import type { ProcessingConsumptionOptions, ProcessingConfigurationInput, ProcessingRequirement } from "./processing-media.js";
import type { ProcessingResultQuery, ProcessingResultRetentionInput, ProcessingResultDiscardInput } from "./processing-results.js";
/** Shared C++ commands. Host adapters own only transport and file installation. */
export type ProcessingCommand = {
    command: "create";
} | {
    command: "cancel";
    id: string;
} | {
    command: "complete-models";
    error?: string;
    id: string;
} | {
    command: "run";
    id: string;
    options?: ProcessingRequestOptions;
    owner?: string;
    request: ProcessingRequest | CameraTrackingExecutionRequest;
} | {
    command: "prepare-once";
    consumption?: ProcessingConsumptionOptions;
    id: string;
    model: RenderProjectModel;
    owner?: string;
    preview?: boolean;
} | {
    command: "sync-model";
    id?: string;
    model: RenderProjectModel;
    owner: string;
} | {
    command: "acquire-result";
    id: string;
    owner?: string;
    request: ProcessingReadRequest;
} | {
    command: "close" | "clear-project";
    id?: string;
    owner: string;
} | {
    command: "cancel-consumer" | "retry-consumer";
    consumerItemId: string;
    owner: string;
} | {
    command: "read-appearance";
    consumerItemId: string;
    owner: string;
    preparationKey?: string;
    projectId: string;
    timestamp?: Microseconds;
} | {
    command: "resolve-requirements";
    consumption?: ProcessingConsumptionOptions;
    model: import("./processing-media.js").ProcessingMediaInput;
} | {
    command: "resolve-configuration";
    input: ProcessingConfigurationInput;
} | {
    command: "read-result";
    query: ProcessingResultQuery;
} | {
    command: "retain-result";
    query: ProcessingResultRetentionInput;
} | {
    command: "discard-result";
    query: ProcessingResultDiscardInput;
};
export type ProcessingOperationEvent = MediaProcessingEvent | {
    files: ProcessingModelRequirement[];
    id: string;
    kind: "model-files-required";
} | {
    kind: "task-submitted";
} | {
    kind: "work-required";
} | {
    kind: "scope-state";
    scope: ProcessingScopeSnapshot;
};
export type ProcessingScopeSnapshot = ProcessingRequirement & {
    cancelled: boolean;
    consumer: string;
    failure?: FluxError;
    inputs: Array<{
        done: boolean;
        event: {
            inferencePerformed?: boolean;
            kind?: string;
            processedFrames?: number;
            sourceTimestamp?: Microseconds;
            taskId?: string;
            totalFrames?: number;
        } | null;
    }>;
    projectId: string;
    revision: number;
};
export interface ProcessingMeasurement {
    cachedFrames: number;
    capability: string;
    capabilityId: string;
    consumerItemId: string;
    elapsedMs: number;
    inference: {
        inferenceRuns: number;
        initializationMs: number;
        ortRunMs: number;
    };
    inferenceFrames: number;
    processedFrames: number;
    sourceEnd: Microseconds;
    sourceStart: Microseconds;
    status: number;
    timelineId: string;
    totalFrames: number;
}
export interface ProcessingPreparationResult {
    measurements: ProcessingMeasurement[];
    modelPreparationMs: number;
    requirements: ProcessingRequirement[];
}
