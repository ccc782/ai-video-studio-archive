import type { MemoryItemModel, MemoryTimelineAssetModel, MemoryTextItemModel } from "@chatcut/writing/model/contracts";
import { z } from "zod/v4";
type Item = Pick<MemoryItemModel, "id" | "type" | "startFrame" | "durationFrames" | "fadeInDurationFrames" | "fadeOutDurationFrames"> & Partial<Pick<MemoryTextItemModel, "text" | "fontFamily" | "fontSize" | "color">> & {
    assetId?: string;
};
export type NativeTemplateTimeline = Readonly<Pick<MemoryTimelineAssetModel, "id" | "name" | "compositionWidth" | "compositionHeight"> & {
    items: Readonly<Record<string, Readonly<Item>>>;
    pixelEffects: readonly Readonly<Pick<MemoryTimelineAssetModel["pixelEffects"][number], "id" | "assetId" | "startFrame" | "durationFrames">>[];
    audioEffects: readonly Readonly<Pick<MemoryTimelineAssetModel["audioEffects"][number], "id" | "assetId">>[];
}>;
export type NativeTemplateSnapshot = Readonly<{
    readVersion: number;
    projectId: string;
    frameRate: number;
    timelines: Readonly<Record<string, NativeTemplateTimeline>>;
}>;
export declare const templateInstantiationSchema: z.ZodObject<{
    readVersion: z.ZodNumber;
    speechReadVersion: z.ZodOptional<z.ZodNumber>;
    timelineId: z.ZodString;
    requestId: z.ZodString;
    name: z.ZodString;
    placements: z.ZodArray<z.ZodObject<{
        templateTimelineId: z.ZodString;
        startFrame: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("@chatcut/flux/contracts").Frame, import("@chatcut/flux/contracts").Frame>>;
        durationFrames: z.ZodCodec<z.ZodNumber, z.ZodCustom<import("@chatcut/flux/contracts").Frame, import("@chatcut/flux/contracts").Frame>>;
        text: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type TemplateInstantiation = z.infer<typeof templateInstantiationSchema>;
export {};
