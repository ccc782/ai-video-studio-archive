import { isProjectRelativePath } from "../project/relative-path.js";
import { storedCaptionTrackSchema } from "../contracts/captions-schema.js";
import { storedCaptionsItemSchema } from "../contracts/timeline-schema.js";
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** The native overlay is a projection, never an additional persisted owner. */
export function captionTrackTimelineProjection(timeline) {
    if (record(timeline.captionSettings) &&
        typeof timeline.captionSettings.captionModelPath === "string") {
        if (!isProjectRelativePath(timeline.captionSettings.captionModelPath))
            throw new Error("Invalid caption resource path");
        const { enabled: _enabled, ...presentation } = timeline.captionSettings;
        return { ...timeline, captions: presentation };
    }
    if (!Object.hasOwn(timeline, "captionTracks"))
        return timeline;
    if (!Array.isArray(timeline.captionTracks))
        throw new Error("Invalid caption track collection");
    if (!record(timeline.captionSettings) || !timeline.captionSettings.id) {
        if (timeline.captionTracks.length)
            throw new Error("Caption track presentation settings are missing");
        return { ...timeline, captions: null };
    }
    const { enabled: _enabled, ...presentation } = timeline.captionSettings;
    const ids = new Set();
    const settings = storedCaptionsItemSchema.safeParse({
        ...presentation,
        captionModelPath: "",
    });
    if (!settings.success)
        throw new Error(`Invalid caption presentation settings: ${settings.error.message}`);
    const tracks = timeline.captionTracks.map((value) => {
        if (!record(value) ||
            typeof value.id !== "string" ||
            ids.has(value.id) ||
            !Array.isArray(value.items))
            throw new Error("Invalid or duplicate caption track");
        ids.add(value.id);
        const { items, ...track } = value;
        const itemIds = new Set();
        const cards = items.map((item) => {
            if (!record(item) ||
                item.trackId !== track.id ||
                typeof item.id !== "string" ||
                itemIds.has(item.id))
                throw new Error("Caption item ownership is invalid");
            itemIds.add(item.id);
            const { trackId: _owner, ...card } = item;
            return card;
        });
        const parsed = storedCaptionTrackSchema.safeParse({ ...track, cards });
        if (!parsed.success)
            throw new Error(`Invalid caption track: ${parsed.error.message}`);
        return parsed.data;
    });
    return {
        ...timeline,
        captions: {
            ...presentation,
            captionModelPath: "",
            captionModel: { tracks },
        },
    };
}
export function storeCaptionTrackTimeline(timeline) {
    const { captions, ...rest } = timeline;
    if (!captions)
        return {
            ...rest,
            captionSettings: { enabled: timeline.captionSettings?.enabled ?? true },
        };
    return {
        ...rest,
        captionSettings: {
            ...captions,
            enabled: timeline.captionSettings?.enabled ?? captions.preset !== "none",
        },
    };
}
