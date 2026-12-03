import type { MemoryAudioItemModel, MemoryProjectModel, MemoryTimelineAssetModel, MemoryTrackModel, MemoryTranscription, MemoryVideoItemModel, TimelineClipLinkRecord } from "@chatcut/writing/model/contracts";
import { z } from "zod/v4";
export declare const SPEECH_DATA_SCHEMA: "speech-edit/v1";
type Immutable<T> = T extends string | number | boolean | null | undefined ? T : T extends readonly (infer E)[] ? readonly Immutable<E>[] : T extends object ? {
    readonly [K in keyof T]: Immutable<T[K]>;
} : T;
/** Names and units are the native model's. No UI word projection or timing conversion. */
export type SpeechMediaItem = Pick<MemoryAudioItemModel | MemoryVideoItemModel, "assetId" | "direction" | "durationFrames" | "enabled" | "id" | "sourceIn" | "speed" | "startFrame" | "type"> & {
    volume?: MemoryAudioItemModel["volume"];
};
export type SpeechTrack = Pick<MemoryTrackModel, "hidden" | "id" | "items" | "locked" | "muted" | "name" | "type">;
export type SpeechTimeline = Pick<MemoryTimelineAssetModel, "id" | "name" | "projectId"> & {
    items: Record<string, SpeechMediaItem>;
    videoTracks: SpeechTrack[];
    audioTracks: SpeechTrack[];
    relations?: TimelineClipLinkRecord[];
};
export type SpeechSource = Pick<MemoryTranscription, "assetId"> & {
    utterances: Array<Pick<MemoryTranscription["utterances"][number], "id" | "text" | "start" | "end" | "speakerId"> & {
        tokens: Array<Pick<MemoryTranscription["utterances"][number]["tokens"][number], "id" | "text" | "start" | "end">>;
    }>;
};
export type SpeechProjectData = Immutable<{
    projectId: MemoryProjectModel["projectId"];
    frameRate: MemoryProjectModel["frameRate"];
    state: Pick<MemoryProjectModel["state"], "timelineId">;
    timelines: Record<string, SpeechTimeline>;
    transcriptionAssets: SpeechSource[];
    assets: Record<string, Pick<Extract<MemoryProjectModel["assets"][string], {
        type: "audio" | "video";
    }>, "id" | "contentSha256" | "duration">>;
}>;
export type SpeechSnapshot = Readonly<{
    readVersion: number;
    data: SpeechProjectData;
}>;
/** Transport envelope for the existing occurrence-arrangement primitive. */
export declare const speechArrangementSchema: z.ZodObject<{
    timelineId: z.ZodString;
    readVersion: z.ZodNumber;
    operations: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        outputs: z.ZodArray<z.ZodObject<{
            durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("@chatcut/flux/contracts").Frame, import("@chatcut/flux/contracts").Frame>>;
            id: z.ZodString;
            sourceIn: z.ZodOptional<z.ZodPipe<z.ZodNumber, z.ZodTransform<import("@chatcut/time").Microseconds, number>>>;
            startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("@chatcut/flux/contracts").Frame, import("@chatcut/flux/contracts").Frame>>;
            trackId: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type SpeechArrangement = z.infer<typeof speechArrangementSchema>;
/** One projection per native object identity; nothing holds media/native handles. */
export declare function createSpeechDataReader(): (project: MemoryProjectModel) => SpeechProjectData;
export {};
