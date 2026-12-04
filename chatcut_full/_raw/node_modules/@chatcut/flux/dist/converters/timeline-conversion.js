import { convertNumberToFrame, subtract } from "../time.js";
import { memoryTimelineClipLinkGraphError } from "../timeline-clip-links.js";
import { memoryTimelineGroupGraphError } from "../timeline-groups.js";
import { cloneTimelineRelations } from "../timeline-relation-records.js";
export { convertMemoryTimelinesToRender } from "./memory-to-render-operations.js";
export class StoredTimelineGroupGraphError extends Error {
    timelineId;
    constructor(timelineId, message) {
        super(message);
        this.timelineId = timelineId;
        this.name = "StoredTimelineGroupGraphError";
    }
}
/** Projects a decoded current-schema timeline. Hosts resolve caption resources
 * before calling; visual transforms retain the SDK's composition-pixel units.
 */
export function convertStoredTimelineToMemory(timeline, order, projectId) {
    const tracks = new Map();
    const audioTracks = [];
    const videoTracks = [];
    for (const track of [...timeline.tracks].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))) {
        const memoryTrack = {
            ...(track.autoSelect === false ? { autoSelect: false } : {}),
            ...(track.syncLock === false ? { syncLock: false } : {}),
            ...(track.solo === true ? { solo: true } : {}),
            audioDucking: track.audioDucking,
            hidden: track.hidden ?? false,
            id: track.id,
            items: [],
            locked: track.locked ?? false,
            muted: track.muted ?? false,
            name: track.name,
            type: track.type === "audio" ? "audio" : "video",
        };
        tracks.set(track.id, memoryTrack);
        (memoryTrack.type === "audio" ? audioTracks : videoTracks).push(memoryTrack);
    }
    const items = {};
    const itemTrackIds = new Map();
    const addTracked = (item, type) => {
        const { trackId, ...value } = item;
        items[item.id] = { ...value, type };
        itemTrackIds.set(item.id, trackId);
        tracks.get(trackId)?.items.push(item.id);
    };
    for (const item of timeline.audioItems)
        addTracked(item, "audio");
    for (const item of timeline.gifItems)
        addTracked(item, "gif");
    for (const item of timeline.imageItems)
        addTracked(item, "image");
    for (const item of timeline.motionGraphicItems)
        addTracked(item, "motion-graphic");
    for (const item of timeline.solidItems)
        addTracked(item, "solid");
    for (const item of timeline.svgItems)
        addTracked(item, "svg");
    for (const item of timeline.textItems)
        addTracked(item, "text");
    for (const item of timeline.timelineItems)
        addTracked(item, "timeline");
    for (const item of timeline.videoItems)
        addTracked(item, "video");
    for (const track of tracks.values()) {
        track.items.sort((left, right) => subtract(itemStart(items[left]), itemStart(items[right])) ||
            left.localeCompare(right));
    }
    const memoryTimeline = {
        audioEffects: timeline.audioEffectItems,
        audioTransitions: timeline.audioTransitionItems,
        audioTracks,
        captions: timeline.captions ?? null,
        captionSettings: timeline.captionSettings ?? undefined,
        compositionHeight: timeline.compositionHeight,
        compositionWidth: timeline.compositionWidth,
        ...(Object.hasOwn(timeline, "relations")
            ? { relations: cloneTimelineRelations(timeline.relations) }
            : {}),
        hidden: timeline.hidden ?? false,
        id: timeline.id,
        items,
        markers: timeline.markers,
        name: timeline.name,
        order,
        originalAspectRatio: timeline.originalAspectRatio ?? null,
        pixelEffects: timeline.pixelEffectItems.map((item) => {
            const { target, ...effect } = item;
            let trackId = null;
            if (target.kind === "track") {
                trackId = target.trackId;
            }
            else if (target.kind === "item") {
                trackId = itemTrackIds.get(target.itemId) ?? "";
            }
            return {
                ...effect,
                target,
                trackId,
            };
        }),
        pixelTransitions: timeline.pixelTransitionItems,
        ...(timeline.primaryTrackId !== undefined
            ? { primaryTrackId: timeline.primaryTrackId }
            : {}),
        projectId,
        smoothAudioCuts: timeline.smoothAudioCuts,
        type: "timeline",
        videoTracks,
    };
    const groupError = memoryTimelineGroupGraphError(memoryTimeline) ??
        memoryTimelineClipLinkGraphError(memoryTimeline);
    if (groupError) {
        throw new StoredTimelineGroupGraphError(timeline.id, groupError);
    }
    return memoryTimeline;
}
function itemStart(item) {
    return item?.startFrame ?? convertNumberToFrame(0);
}
