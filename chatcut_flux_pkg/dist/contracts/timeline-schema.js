import { z } from "zod/v4";
import { markerSchema } from "./models-schema.js";
import { audioEffectItemSchema, audioItemSchema, audioTransitionItemSchema, captionsItemSchema, gifItemSchema, imageItemSchema, motionGraphicItemSchema, storedPixelEffectItemSchema, pixelTransitionItemSchema, solidItemSchema, svgItemSchema, textItemSchema, timelineItemSchema, trackSchema, videoItemSchema, } from "./items-schema.js";
import { finiteNumber, frameSchema, trueByDefault, } from "./primitives-schema.js";
export const timelineGroupMemberSchema = z.discriminatedUnion("kind", [
    z.object({ id: z.string(), kind: z.literal("group") }),
    z.object({ id: z.string(), kind: z.literal("item") }),
]);
export const timelineRelationsSchema = z.array(z.discriminatedUnion("kind", [
    z.object({
        id: z.string(),
        kind: z.literal("group"),
        members: z.array(timelineGroupMemberSchema),
    }),
    z.object({
        id: z.string(),
        kind: z.literal("media-link"),
        itemIds: z.array(z.string()),
    }),
    z.object({
        childItemId: z.string(),
        childOffsetFrames: z.number().int().nonnegative().pipe(frameSchema),
        id: z.string(),
        kind: z.literal("connection"),
        parentItemId: z.string(),
        parentOffsetFrames: z.number().int().nonnegative().pipe(frameSchema),
    }),
]));
export const baseTimelineAssetSchema = z.object({
    compositionHeight: finiteNumber,
    compositionWidth: finiteNumber,
    id: z.string(),
});
export const storedCaptionsItemSchema = captionsItemSchema
    .omit({ captionModel: true })
    .extend({ captionModelPath: z.string() });
export const storedTimelineSchema = baseTimelineAssetSchema.extend({
    audioEffectItems: z.array(audioEffectItemSchema),
    audioTransitionItems: z.array(audioTransitionItemSchema),
    audioItems: z.array(audioItemSchema),
    captions: storedCaptionsItemSchema.nullable().optional(),
    captionTracks: z.array(z.record(z.string(), z.unknown())).optional(),
    captionSettings: z
        .object({
        enabled: z.boolean().optional(),
        mask: captionsItemSchema.shape.mask,
    })
        .passthrough()
        .optional(),
    durationFrames: frameSchema,
    gifItems: z.array(gifItemSchema),
    relations: timelineRelationsSchema.optional(),
    primaryTrackId: z.string().optional(),
    hidden: z.boolean().optional(),
    imageItems: z.array(imageItemSchema),
    markers: z.array(markerSchema),
    motionGraphicItems: z.array(motionGraphicItemSchema),
    name: z.string(),
    originalAspectRatio: finiteNumber.positive().nullable().optional(),
    pixelEffectItems: z.array(storedPixelEffectItemSchema),
    pixelTransitionItems: z.array(pixelTransitionItemSchema),
    solidItems: z.array(solidItemSchema),
    smoothAudioCuts: trueByDefault,
    svgItems: z.array(svgItemSchema),
    textItems: z.array(textItemSchema),
    timelineItems: z.array(timelineItemSchema),
    tracks: z.array(trackSchema),
    videoItems: z.array(videoItemSchema),
});
export function decodeStoredTimelineItem(property, value) {
    switch (property) {
        case "audioEffectItems":
            return {
                ...audioEffectItemSchema.parse(withItemType(value, "audio-effect")),
            };
        case "audioItems":
            return audioItemSchema.parse(withItemType(value, "audio"));
        case "audioTransitionItems":
            return {
                ...audioTransitionItemSchema.parse(withItemType(value, "audio-transition")),
            };
        case "gifItems":
            return gifItemSchema.parse(withItemType(value, "gif"));
        case "imageItems":
            return imageItemSchema.parse(withItemType(value, "image"));
        case "motionGraphicItems":
            return motionGraphicItemSchema.parse(withItemType(value, "motion-graphic"));
        case "pixelEffectItems":
            return {
                ...storedPixelEffectItemSchema.parse(withItemType(value, "pixel-effect")),
            };
        case "solidItems":
            return solidItemSchema.parse(withItemType(value, "solid"));
        case "svgItems":
            return svgItemSchema.parse(withItemType(value, "svg"));
        case "textItems":
            return textItemSchema.parse(withItemType(value, "text"));
        case "timelineItems":
            return timelineItemSchema.parse(withItemType(value, "timeline"));
        case "pixelTransitionItems":
            return {
                ...pixelTransitionItemSchema.parse(withItemType(value, "pixel-transition")),
            };
        case "videoItems":
            return videoItemSchema.parse(withItemType(value, "video"));
        default:
            return z.record(z.string(), z.unknown()).parse(value);
    }
}
function withItemType(value, type) {
    const record = z.record(z.string(), z.unknown()).parse(value);
    if (record.type !== undefined)
        return record;
    return { ...record, type };
}
