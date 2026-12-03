import type { MemoryCaptionToken, MemoryCaptionTrackRecord } from "./captions.js";
import type { StoredAssetReference, StoredResourceReference } from "./assets.js";
import type { Frame, JsonValue, Microseconds, FluxError, Status } from "./primitives.js";
import { STORED_PROJECT_MODEL_SCHEMA_VERSION } from "./values.js";
import type { MemoryAudioEffectItemModel, MemoryPixelEffectItemModel, RenderAudioEffectItemModel, RenderPixelEffectItemModel } from "./effects.js";
import type { StoredAudioEffectItemModel, StoredPixelEffectItemModel } from "./items-schema.js";
import type { MemoryAssetModel, RenderAudioAssetModel, RenderAudioEffectAssetModel, RenderAudioTransitionAssetModel, RenderCaptionsAssetModel, RenderGifAssetModel, RenderImageAssetModel, RenderLutAssetModel, RenderMotionGraphicAssetModel, RenderPixelEffectAssetModel, RenderPixelTransitionAssetModel, RenderSvgAssetModel, RenderVideoAssetModel } from "./assets.js";
import type { MemoryAudioTransitionItemModel, MemoryCaptionsItemModel, MemoryItemModel, MemoryPixelTransitionItemModel, MemoryTrackModel, RenderAudioItemModel, RenderAudioTransitionItemModel, RenderCaptionsItemModel, RenderGifItemModel, RenderImageItemModel, RenderMotionGraphicItemModel, RenderPixelTransitionItemModel, RenderSolidItemModel, RenderSvgItemModel, RenderTextItemModel, RenderTimelineItemModel, RenderTrackModel, RenderVideoItemModel, StoredAudioItemModel, StoredCaptionsItemModel, StoredGifItemModel, StoredImageItemModel, StoredMotionGraphicItemModel, StoredSolidItemModel, StoredSvgItemModel, StoredTextItemModel, StoredTimelineItemModel, StoredVideoItemModel } from "./items.js";
import type { StoredAudioTransitionItemModel, StoredPixelTransitionItemModel, StoredTrackModel } from "./items-schema.js";
export interface BaseTranscriptionToken {
    end: Microseconds;
    id: string;
    start: Microseconds;
    text: string;
}
export interface BaseTranscriptionUtterance {
    end: Microseconds;
    id: string;
    speakerId: number | null;
    start: Microseconds;
    text: string;
}
export interface TranscriptionSpeakerModel {
    id: number;
    name: string;
}
export type TranscriptionStatus = Status | "preparing" | "uploading" | "running" | "waiting_retry" | "cancelled";
export interface BaseTranscription {
    assetId: string;
    error?: FluxError;
    languageCode: string | null;
    status?: TranscriptionStatus;
}
export type MemoryTranscriptionToken = BaseTranscriptionToken;
export interface MemoryTranscriptionUtterance extends BaseTranscriptionUtterance {
    tokens: MemoryTranscriptionToken[];
}
export interface MemoryTranscription extends BaseTranscription {
    resourcePath?: string;
    utterances: MemoryTranscriptionUtterance[];
}
export type StoredTranscriptionToken = BaseTranscriptionToken;
export interface StoredTranscriptionUtterance extends BaseTranscriptionUtterance {
    tokens: StoredTranscriptionToken[];
}
export interface StoredTranscription extends BaseTranscription {
    utterances: StoredTranscriptionUtterance[];
}
export interface TranslationSourceBinding {
    segmentId: string;
    text?: string;
    translationAssetId: string;
}
export interface MemoryTranslationSegment {
    end: Microseconds;
    id: string;
    sourceFingerprint: string;
    sourceText: string;
    sourceTokenIds: string[];
    start: Microseconds;
    text: string;
    tokens: MemoryCaptionToken[];
}
export interface MemoryTranslationAsset {
    assetId: string;
    id: string;
    languageCode: string;
    resourcePath?: string;
    segments: MemoryTranslationSegment[];
}
import type { StoredMarkerModel } from "./models-schema.js";
export type MemoryMarkerModel = StoredMarkerModel;
export interface AudioBeat {
    /** One-based position within a three- or four-beat bar. */
    beat: number;
    sourceTimestamp: Microseconds;
}
export interface MediaIdentity {
    contentSha256: string;
    sourcePath: string;
}
export interface TimelineLoadError {
    code: string;
    error?: import("./primitives.js").FluxError;
    ok: false;
}
export interface RenderProjectModel {
    audioAssets: RenderAudioAssetModel[];
    audioEffectAssets: RenderAudioEffectAssetModel[];
    audioTransitionAssets: RenderAudioTransitionAssetModel[];
    captionsAssets: RenderCaptionsAssetModel[];
    frameRate: number;
    gifAssets: RenderGifAssetModel[];
    imageAssets: RenderImageAssetModel[];
    lutAssets: RenderLutAssetModel[];
    motionGraphicAssets: RenderMotionGraphicAssetModel[];
    pixelEffectAssets: RenderPixelEffectAssetModel[];
    pixelTransitionAssets: RenderPixelTransitionAssetModel[];
    projectId: string;
    revision: number;
    svgAssets: RenderSvgAssetModel[];
    timelineId: string;
    timelines: RenderTimelineAssetModel[];
    videoAssets: RenderVideoAssetModel[];
}
export type MemoryInteractionMode = "selection" | "trim" | "blade";
export type TimelineZone = {
    /** Frame ranges include startFrame and exclude endFrame. */
    endFrame: Frame;
    startFrame: Frame;
};
export interface MemoryProjectState {
    activeCaptionCardId: string | null;
    activeCaptionTrackId: string | null;
    interactionMode: MemoryInteractionMode;
    isSnappingEnabled: boolean;
    selectedEffectIds: string[];
    selectedGap: {
        duration: Microseconds;
        isVideo: boolean;
        start: Microseconds;
        trackId: string;
        trackIndex: number;
    } | null;
    selectedItemIds: string[];
    selectedTransitionId: string | null;
    timelineHeight: number;
    timelineId: string;
    zone: TimelineZone | null;
}
import type { BaseTimelineAssetModel, TimelineRelation } from "./timeline-schema.js";
export interface MemoryTimelineAssetModel extends BaseTimelineAssetModel {
    audioEffects: MemoryAudioEffectItemModel[];
    audioTracks: MemoryTrackModel[];
    audioTransitions: MemoryAudioTransitionItemModel[];
    captions: MemoryCaptionsItemModel | null;
    captionSettings?: (Partial<Omit<MemoryCaptionsItemModel, "captionModel">> & {
        enabled?: boolean;
    }) | null;
    captionTracks?: MemoryCaptionTrackRecord[];
    hidden: boolean;
    items: Record<string, MemoryItemModel>;
    markers: MemoryMarkerModel[];
    name: string;
    order: number;
    originalAspectRatio: number | null;
    pixelEffects: MemoryPixelEffectItemModel[];
    pixelTransitions: MemoryPixelTransitionItemModel[];
    primaryTrackId?: string;
    projectId: string;
    relations?: TimelineRelation[];
    resourcePath?: string;
    smoothAudioCuts: boolean;
    type: "timeline";
    videoTracks: MemoryTrackModel[];
}
import type { ChatReplyStatus, ChatReplyUsage } from "./models-schema.js";
export interface MemoryChatAttachmentModel {
    category: string;
    id: string;
    name: string;
}
export interface MemoryChatPromptModel {
    attachments?: MemoryChatAttachmentModel[];
    text: string;
}
export type MemoryChatReplyBlockModel = {
    id: string;
    text: string;
    type: "text" | "thinking";
} | {
    id: string;
    input?: JsonValue;
    name: string;
    result?: JsonValue;
    status: "running" | "completed" | "error" | "interrupted";
    toolCallId?: string;
    type: "tool";
};
export interface MemoryChatReplyModel {
    blocks: MemoryChatReplyBlockModel[];
    duration?: Microseconds;
    error?: {
        category?: string;
        details?: JsonValue;
        failureStage?: string;
    };
    model?: string;
    sdkSessionId?: string;
    status: ChatReplyStatus;
    turnCount?: number;
    usage?: ChatReplyUsage;
}
export interface MemoryChatMessageModel {
    prompt: MemoryChatPromptModel;
    reply?: MemoryChatReplyModel;
    requestId: string;
}
export interface MemoryProjectModel {
    assets: Record<string, MemoryAssetModel>;
    description: string | null;
    folders: Record<string, MemoryFolderModel>;
    frameRate: number;
    name: string;
    nextTranscriptionSpeakerId: number;
    projectId: string;
    readOnly: boolean;
    schemaVersion: typeof STORED_PROJECT_MODEL_SCHEMA_VERSION;
    state: MemoryProjectState;
    timelines: Record<string, MemoryTimelineAssetModel>;
    transcriptionAssets: MemoryTranscription[];
    transcriptionSpeakers: TranscriptionSpeakerModel[];
    translationAssets?: MemoryTranslationAsset[];
}
export interface RenderTimelineAssetModel extends BaseTimelineAssetModel {
    audioEffectItems: RenderAudioEffectItemModel[];
    audioItems: RenderAudioItemModel[];
    audioTransitionItems: RenderAudioTransitionItemModel[];
    captionsItems: RenderCaptionsItemModel[];
    duration: Microseconds;
    gifItems: RenderGifItemModel[];
    imageItems: RenderImageItemModel[];
    motionGraphicItems: RenderMotionGraphicItemModel[];
    pixelEffectItems: RenderPixelEffectItemModel[];
    pixelTransitionItems: RenderPixelTransitionItemModel[];
    revision: number;
    smoothAudioCuts: boolean;
    solidItems: RenderSolidItemModel[];
    svgItems: RenderSvgItemModel[];
    textItems: RenderTextItemModel[];
    timelineItems: RenderTimelineItemModel[];
    tracks: RenderTrackModel[];
    videoItems: RenderVideoItemModel[];
}
export interface StoredTimelineAssetModel extends BaseTimelineAssetModel {
    audioEffectItems: StoredAudioEffectItemModel[];
    audioItems: StoredAudioItemModel[];
    audioTransitionItems: StoredAudioTransitionItemModel[];
    captions?: StoredCaptionsItemModel | null;
    captionSettings?: Record<string, unknown>;
    captionTracks?: Record<string, unknown>[];
    durationFrames: Frame;
    gifItems: StoredGifItemModel[];
    hidden?: boolean;
    imageItems: StoredImageItemModel[];
    markers: StoredMarkerModel[];
    motionGraphicItems: StoredMotionGraphicItemModel[];
    name: string;
    originalAspectRatio?: number | null;
    pixelEffectItems: StoredPixelEffectItemModel[];
    pixelTransitionItems: StoredPixelTransitionItemModel[];
    primaryTrackId?: string;
    relations?: TimelineRelation[];
    smoothAudioCuts?: boolean;
    solidItems: StoredSolidItemModel[];
    svgItems: StoredSvgItemModel[];
    textItems: StoredTextItemModel[];
    timelineItems: StoredTimelineItemModel[];
    tracks: StoredTrackModel[];
    videoItems: StoredVideoItemModel[];
}
export type StoredProjectModelWriteErrorCode = "invalid-project" | "project-recovery-failed" | "project-write-failed" | "resource-write-failed";
export type ProjectFileErrorReference = Readonly<{
    reference: number;
}>;
export type ProjectFileError = Readonly<{
    cause?: ProjectFileError | ProjectFileErrorReference;
    code?: string;
    destination?: string;
    errno?: number;
    errors?: readonly (ProjectFileError | ProjectFileErrorReference)[];
    message: string;
    name: string;
    path?: string;
    referenceId?: number;
    stack?: string;
    syscall?: string;
}>;
export type PublicationPathState = {
    kind: "directory" | "file" | "missing" | "other" | "symlink";
} | {
    error: ProjectFileError;
    kind: "unavailable";
};
export type ProjectFileOpenProcessesObservation = Readonly<{
    capturedAtMs: number;
    durationMs: number;
    error?: ProjectFileError;
    paths?: readonly Readonly<{
        error?: ProjectFileError;
        fileId?: string;
        path: string;
        processCount?: number;
        processes?: readonly Readonly<{
            createdAtFileTime?: string;
            error?: ProjectFileError;
            executableName?: string;
            processId: number;
        }>[];
        truncated?: boolean;
        volumeSerial?: string;
    }>[];
    reportingProcessId: number;
}>;
export type StoredProjectSaveError = Readonly<{
    error: ProjectFileError;
    publication?: Readonly<{
        destination: PublicationPathState;
        destinationPath: string;
        openProcesses?: ProjectFileOpenProcessesObservation;
        source: PublicationPathState;
        sourcePath: string;
    }>;
    stage: "access-project" | "validate-project" | "serialize-resource" | "write-resource" | "prepare-recovery-record" | "publish-recovery-record" | "publish-files" | "commit" | "rollback";
}>;
/** Exact serialized contents acknowledged by a save; null records a deletion. */
export type StoredProjectFileWrites = Readonly<Record<string, string | Uint8Array | null>>;
export type StoredProjectModelWriteResult = {
    ok: true;
} | {
    code: StoredProjectModelWriteErrorCode;
    message: string;
    ok: false;
    path?: string;
    rollbackError?: StoredProjectSaveError;
    saveError?: StoredProjectSaveError;
};
export type StoredProjectModelLoadErrorCode = "invalid-project" | "invalid-resource" | "project-not-found" | "project-read-failed" | "resource-read-failed" | "unsupported-project-version";
export type MemoryProjectModelLoadResult = {
    model: MemoryProjectModel;
    ok: true;
    repairs?: StoredProjectFileWrites;
} | {
    code: StoredProjectModelLoadErrorCode;
    error?: ProjectFileError;
    message: string;
    ok: false;
    path?: string;
};
export type StoredProjectFileRecords = Readonly<Record<string, {
    bytes?: Uint8Array;
    text: string;
    version: string;
}>>;
export type TimelineUpdateResult = {
    acceptedWatermark: number;
    ok: true;
    /** Null when this update completes without producing a Viewer frame. */
    presentationWatermark: number | null;
} | TimelineLoadError;
export interface MemoryFolderModel {
    folderId: string | null;
    id: string;
    name: string;
    sortOrder: number;
}
export interface StoredProjectModel {
    audioAssets: StoredResourceReference[];
    audioEffectAssets: StoredAssetReference[];
    audioTransitionAssets: StoredAssetReference[];
    captionsAssets: StoredAssetReference[];
    description: string | null;
    fileAssets: StoredResourceReference[];
    folders: MemoryFolderModel[];
    frameRate?: number;
    gifAssets: StoredResourceReference[];
    imageAssets: StoredResourceReference[];
    lutAssets: StoredResourceReference[];
    motionGraphicAssets: StoredResourceReference[];
    name: string;
    nextTranscriptionSpeakerId?: number;
    pixelEffectAssets: StoredAssetReference[];
    pixelTransitionAssets: StoredAssetReference[];
    projectId: string;
    readOnly: boolean;
    schemaVersion: typeof STORED_PROJECT_MODEL_SCHEMA_VERSION;
    svgAssets: StoredResourceReference[];
    timelines: StoredResourceReference[];
    transcriptionAssets: {
        resourcePath: string;
        statKey?: string;
    }[];
    transcriptionSpeakers?: TranscriptionSpeakerModel[];
    translationAssets?: StoredResourceReference[];
    videoAssets: StoredResourceReference[];
}
