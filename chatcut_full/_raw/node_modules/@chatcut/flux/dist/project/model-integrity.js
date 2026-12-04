import { maskReferenceGraphError } from "../mask-references.js";
import { resolveMaskCapabilities, validateMaskControl, } from "../mask-control.js";
import { mapCaptionTemplates } from "../captions/caption-templates.js";
import { encodeResourceId } from "./resource-filename.js";
import { isPixelItem, isAudioEffectTargetItem, } from "../timeline/item-type-guards.js";
import { add, max, convertNumberToFrame } from "../time.js";
import { assetPropertiesSchema, storedAudioEffectAssetSchema, storedAudioTransitionAssetSchema, storedCaptionModelSchema, storedCaptionCardSchema, storedCaptionTrackSchema, storedCaptionsItemSchema, storedMediaAssetSchema, storedFileAssetSchema, storedLutAssetSchema, storedMotionGraphicAssetSchema, storedPixelEffectAssetSchema, storedPixelTransitionAssetSchema, storedProjectSchema, storedTimelineSchema, storedTranscriptionSchema, storedTranslationAssetSchema, } from "../schemas.js";
import { createTimelineChange, } from "../state/timeline-change.js";
import { createCaptionTextStyleLines, isCaptionTextStyleRangeResolved, } from "../captions/caption-text-styles.js";
import { findBuiltinAudioEffect } from "../builtins/audio-effects.js";
import { findBuiltinAudioTransition } from "../builtins/audio-transitions.js";
import { findBuiltinPixelEffect } from "../builtins/pixel-effects.js";
import { findBuiltinPixelTransition } from "../builtins/pixel-transitions.js";
import { memoryTimelineGroupGraphError } from "../timeline-groups.js";
import { memoryTimelineClipLinkGraphError } from "../timeline-clip-links.js";
import { memoryTimelineConnectionGraphError } from "../timeline-connections.js";
const TIMELINE_ITEM_TYPES = new Set([
    "audio",
    "gif",
    "image",
    "motion-graphic",
    "solid",
    "svg",
    "text",
    "timeline",
    "video",
]);
/** Checks shared Memory model invariants before host publication or persistence. */
export function validateMemoryProjectIntegrity(project, previous, options = {}) {
    const assetsChanged = !previous || project.assets !== previous.assets;
    const foldersChanged = !previous || project.folders !== previous.folders;
    const timelinesChanged = !previous || project.timelines !== previous.timelines;
    const captionsChanged = !previous ||
        assetsChanged ||
        Object.entries(project.timelines).some(([id, timeline]) => timeline.captions !== previous.timelines[id]?.captions ||
            (!!timeline.captions?.mask &&
                (timeline.videoTracks !== previous.timelines[id]?.videoTracks ||
                    timeline.audioTracks !== previous.timelines[id]?.audioTracks)));
    const manifestChanged = !previous ||
        assetsChanged ||
        foldersChanged ||
        project.description !== previous.description ||
        project.frameRate !== previous.frameRate ||
        project.name !== previous.name ||
        project.nextTranscriptionSpeakerId !==
            previous.nextTranscriptionSpeakerId ||
        project.projectId !== previous.projectId ||
        project.readOnly !== previous.readOnly ||
        project.schemaVersion !== previous.schemaVersion ||
        timelinesChanged ||
        project.transcriptionAssets !== previous.transcriptionAssets ||
        project.translationAssets !== previous.translationAssets ||
        project.transcriptionSpeakers !== previous.transcriptionSpeakers;
    if (manifestChanged) {
        const error = validateProjectManifestShape(project);
        if (error)
            return error;
    }
    if (assetsChanged || foldersChanged) {
        const error = validateAssetAndFolderIntegrity(project, previous);
        if (error)
            return error;
    }
    if (options.validateTimelineGraph !== false && timelinesChanged) {
        const error = validateTimelineGraphIntegrity(project, options.allowAllTimelinesHidden ?? false);
        if (error)
            return error;
        const persistenceError = validateChangedTimelinePersistenceShapes(project, previous);
        if (persistenceError)
            return persistenceError;
    }
    else if (options.validateTimelineGraph !== false &&
        assetsChanged &&
        previous) {
        const error = validateChangedAssetReferences(project, previous);
        if (error)
            return error;
    }
    if (!project.timelines[project.state.timelineId] &&
        (!previous ||
            project.state.timelineId !== previous.state.timelineId ||
            timelinesChanged)) {
        return `Active Timeline ${project.state.timelineId} was not found`;
    }
    const transcriptionChanged = !previous ||
        assetsChanged ||
        project.nextTranscriptionSpeakerId !==
            previous.nextTranscriptionSpeakerId ||
        project.transcriptionAssets !== previous.transcriptionAssets ||
        project.transcriptionSpeakers !== previous.transcriptionSpeakers;
    if (transcriptionChanged) {
        const error = validateTranscriptionIntegrity(project);
        if (error)
            return error;
    }
    if (!previous ||
        assetsChanged ||
        project.translationAssets !== previous.translationAssets) {
        const error = validateTranslationIntegrity(project);
        if (error)
            return error;
    }
    if (captionsChanged) {
        if (options.timelineState) {
            const result = validateCaptionPropertyChange(project, stateChange(options.timelineState.before, options.timelineState.after, options.timelineState.patches));
            if (result !== undefined)
                return result;
        }
        return validateCaptionResourceIntegrity(project);
    }
    return null;
}
function validateCaptionPropertyChange(project, change) {
    const captions = project.timelines[change.timelineId]?.captions;
    if (!captions)
        return undefined;
    const cards = new Map();
    const tracks = new Set();
    for (const entry of change.changes) {
        if (entry.opcode !== "STATE.PATCH")
            return undefined;
        for (const { path } of entry.patches) {
            if (path[0] !== "captions" ||
                path[1] !== "captionModel" ||
                path[2] !== "tracks" ||
                typeof path[3] !== "number")
                return undefined;
            const track = path[3];
            if (["style", "height", "left", "top", "width"].includes(String(path[4])))
                tracks.add(track);
            else if (path[4] === "cards" &&
                typeof path[5] === "number" &&
                ["style", "height", "left", "top", "width"].includes(String(path[6])))
                cards.set(`${track}:${path[5]}`, { track, card: path[5] });
            else
                return undefined;
        }
    }
    for (const { track, card } of cards.values()) {
        const value = captions.captionModel?.tracks[track]?.cards[card];
        const result = storedCaptionCardSchema.safeParse(value);
        if (!result.success)
            return schemaError("Caption card cannot be persisted by Flux", result.error.issues[0]);
    }
    for (const index of tracks) {
        const track = captions.captionModel?.tracks[index];
        const result = storedCaptionTrackSchema.safeParse({ ...track, cards: [] });
        if (!result.success)
            return schemaError("Caption track cannot be persisted by Flux", result.error.issues[0]);
    }
    return null;
}
function validateChangedTimelinePersistenceShapes(project, previous) {
    for (const timeline of Object.values(project.timelines)) {
        const previousTimeline = previous?.timelines[timeline.id];
        if (previousTimeline === timeline)
            continue;
        const error = previousTimeline
            ? validateTimelinePersistenceShape(timeline, createTimelineChange(previousTimeline, timeline))
            : validateTimelinePersistenceShape(timeline);
        if (error)
            return error;
    }
    return null;
}
function validateProjectManifestShape(project) {
    const organizationReferences = (type) => Object.values(project.assets)
        .filter((asset) => asset.type === type)
        .map((asset) => ({
        folderId: asset.folderId,
        id: asset.id,
        name: asset.name,
        sortOrder: asset.sortOrder,
    }));
    const resourceReferences = (type) => organizationReferences(type).map(({ id, ...reference }) => ({
        ...reference,
        resourcePath: `assets/${type}/${encodeResourceId(id)}.json`,
    }));
    const candidate = {
        audioAssets: resourceReferences("audio"),
        audioEffectAssets: resourceReferences("audio-effect"),
        audioTransitionAssets: resourceReferences("audio-transition"),
        captionsAssets: resourceReferences("captions"),
        description: project.description,
        fileAssets: resourceReferences("file"),
        folders: Object.values(project.folders ?? {}),
        frameRate: project.frameRate,
        gifAssets: resourceReferences("gif"),
        imageAssets: resourceReferences("image"),
        lutAssets: resourceReferences("lut"),
        motionGraphicAssets: resourceReferences("motion-graphic"),
        name: project.name,
        nextTranscriptionSpeakerId: project.nextTranscriptionSpeakerId,
        pixelEffectAssets: resourceReferences("pixel-effect"),
        pixelTransitionAssets: resourceReferences("pixel-transition"),
        projectId: project.projectId,
        readOnly: project.readOnly,
        schemaVersion: project.schemaVersion,
        svgAssets: resourceReferences("svg"),
        timelines: Object.values(project.timelines).map((timeline) => ({
            resourcePath: `timelines/${encodeResourceId(timeline.id)}.json`,
        })),
        transcriptionAssets: project.transcriptionAssets.map((transcription) => ({
            resourcePath: `assets/transcription/${encodeResourceId(transcription.assetId)}.json`,
        })),
        transcriptionSpeakers: project.transcriptionSpeakers,
        translationAssets: project.translationAssets?.map((asset) => ({
            resourcePath: asset.resourcePath ?? `translation/${encodeResourceId(asset.id)}.json`,
        })),
        videoAssets: resourceReferences("video"),
    };
    const result = storedProjectSchema.safeEncode(candidate);
    if (result.success)
        return null;
    return schemaError("Project manifest cannot be persisted by Flux", result.error.issues[0]);
}
/** Validates the new timeline state; edit opcodes are private implementation details. */
export function validateMemoryTimelineStateIntegrity(project, before, after, patches) {
    return validateMemoryTimelineChangeIntegrity(project, stateChange(before, after, patches));
}
function stateChange(before, after, patches) {
    return patches
        ? {
            before,
            after,
            projectId: before.projectId,
            timelineId: before.id,
            changes: [{ id: before.id, opcode: "STATE.PATCH", patches }],
        }
        : createTimelineChange(before, after);
}
function validateMemoryTimelineChangeIntegrity(project, timelineChange) {
    const timeline = project.timelines[timelineChange.timelineId];
    if (!timeline)
        return `Timeline ${timelineChange.timelineId} was not found`;
    if (timelineChange.changes.some((change) => change.opcode === "STATE.PATCH")) {
        const captionError = validateCaptionPropertyChange(project, timelineChange);
        if (captionError !== undefined)
            return captionError;
        const itemIds = new Set();
        const changes = timelineChange.changes.filter((change) => change.opcode !== "STATE.PATCH");
        let itemPropertiesOnly = true;
        for (const change of timelineChange.changes) {
            if (change.opcode !== "STATE.PATCH")
                continue;
            for (const { path } of change.patches) {
                if (path[0] !== "items" ||
                    typeof path[1] !== "string" ||
                    path.length < 3) {
                    itemPropertiesOnly = false;
                    break;
                }
                itemIds.add(path[1]);
            }
        }
        if (itemPropertiesOnly) {
            for (const id of itemIds) {
                const before = timelineChange.before.items[id];
                const after = timeline.items[id];
                if (!before || !after) {
                    itemPropertiesOnly = false;
                    break;
                }
                changes.push({ opcode: "ITEM.UPDATE", id, before, after });
            }
        }
        return validateMemoryTimelineChangeIntegrity(project, itemPropertiesOnly
            ? { ...timelineChange, changes }
            : createTimelineChange(timelineChange.before, timeline));
    }
    if (timelineChange.changes.some((change) => change.opcode === "RELATIONS.UPDATE" ||
        change.opcode === "ITEM.DELETE" ||
        change.opcode === "ITEM.UPDATE" ||
        change.opcode === "TRACK.DELETE")) {
        const relationError = memoryTimelineGroupGraphError(timeline) ??
            memoryTimelineClipLinkGraphError(timeline) ??
            memoryTimelineConnectionGraphError(timeline);
        if (relationError)
            return relationError;
        const primaryTrackError = validatePrimaryTrack(timeline);
        if (primaryTrackError)
            return primaryTrackError;
    }
    let nestedTimelineReferenceChanged = false;
    if (timelineChange.changes.some(changesTimelineIdentities)) {
        const identityError = validateTimelineIdentities(project);
        if (identityError)
            return identityError;
    }
    for (const change of timelineChange.changes) {
        if (change.opcode === "ITEM.INSERT" || change.opcode === "ITEM.UPDATE") {
            if (change.id !== change.after.id) {
                return `Timeline item change ${change.id} has mismatched id ${change.after.id}`;
            }
            if (change.opcode === "ITEM.UPDATE" &&
                change.before.type !== change.after.type) {
                return `Timeline item ${change.id} cannot change type`;
            }
            const typeError = validateTimelineItemType(change.after);
            if (typeError)
                return typeError;
            if (isPixelItem(change.after) && change.after.mask) {
                const error = validateProcessingTracks({
                    id: change.after.id,
                    type: "mask",
                    capabilities: resolveMaskCapabilities(change.after.mask),
                }, new Set([...timeline.videoTracks, ...timeline.audioTracks].map((track) => track.id)));
                if (error)
                    return error;
            }
            if (change.after.type === "motion-graphic") {
                const processingError = validateProcessingTracks(change.after, new Set([...timeline.videoTracks, ...timeline.audioTracks].map((track) => track.id)));
                if (processingError)
                    return processingError;
            }
            if (isPixelItem(change.after)) {
                const previous = change.opcode === "ITEM.UPDATE" && isPixelItem(change.before)
                    ? change.before
                    : undefined;
                for (const correction of change.after.colorGrade?.corrections ?? []) {
                    if (!correction.mask)
                        continue;
                    const beforeMask = previous?.colorGrade?.corrections.find((c) => c.id === correction.id)?.mask;
                    if (beforeMask === correction.mask &&
                        previous?.durationFrames === change.after.durationFrames)
                        continue;
                    const maskError = validateMaskControl(correction.mask, change.after.durationFrames, change.after.type);
                    if (maskError)
                        return `Correction ${correction.id}: ${maskError}`;
                    const trackError = validateProcessingTracks({
                        id: change.after.id,
                        type: "mask",
                        capabilities: resolveMaskCapabilities(correction.mask),
                    }, new Set([...timeline.videoTracks, ...timeline.audioTracks].map((t) => t.id)));
                    if (trackError)
                        return trackError;
                }
            }
            const frameError = validateFrameRange(change.after, `Timeline item ${change.after.id}`);
            if (frameError)
                return frameError;
            if (!hasPersistableValues(change.after)) {
                return `Timeline item ${change.after.id} contains a non-persistable value`;
            }
            const assetChanged = change.opcode === "ITEM.INSERT" ||
                change.before.type !== change.after.type ||
                ("assetId" in change.before &&
                    "assetId" in change.after &&
                    change.before.assetId !== change.after.assetId);
            if (assetChanged) {
                const assetError = validateItemAsset(project, change.after);
                if (assetError)
                    return assetError;
                nestedTimelineReferenceChanged ||= change.after.type === "timeline";
            }
        }
        if (change.opcode === "ITEM.DELETE" && change.id !== change.before.id) {
            return `Timeline item change ${change.id} has mismatched id ${change.before.id}`;
        }
        if (change.opcode === "TRACK.INSERT" || change.opcode === "TRACK.UPDATE") {
            if (change.id !== change.after.track.id) {
                return `Track change ${change.id} has mismatched id ${change.after.track.id}`;
            }
            if (change.opcode === "TRACK.UPDATE" &&
                (change.before.track.id !== change.id ||
                    change.before.track.type !== change.after.track.type)) {
                return `Track ${change.id} cannot change identity or type`;
            }
        }
        if (change.opcode === "TRACK.DELETE" &&
            change.id !== change.before.track.id) {
            return `Track change ${change.id} has mismatched id ${change.before.track.id}`;
        }
        if (change.opcode === "ITEM.INSERT" ||
            change.opcode === "ITEM.DELETE" ||
            change.opcode === "TRACK.INSERT" ||
            change.opcode === "TRACK.UPDATE" ||
            change.opcode === "TRACK.DELETE") {
            const trackError = validateTrackAssignments(timeline);
            if (trackError)
                return trackError;
        }
        if (change.opcode === "EFFECT.INSERT" ||
            change.opcode === "EFFECT.UPDATE") {
            if (change.id !== change.after.effect.id) {
                return `Effect change ${change.id} has mismatched id ${change.after.effect.id}`;
            }
            if (change.opcode === "EFFECT.UPDATE" &&
                (change.before.effect.id !== change.id ||
                    change.before.kind !== change.after.kind ||
                    change.before.effect.type !== change.after.effect.type)) {
                return `Effect ${change.id} cannot change identity or type`;
            }
            const error = validateChangedEffect(project, timeline, change);
            if (error)
                return error;
        }
        if (change.opcode === "EFFECT.DELETE" &&
            change.id !== change.before.effect.id) {
            return `Effect change ${change.id} has mismatched id ${change.before.effect.id}`;
        }
        if (change.opcode === "TRANSITION.INSERT" ||
            change.opcode === "TRANSITION.UPDATE") {
            if (change.id !== change.after.transition.id) {
                return `Transition change ${change.id} has mismatched id ${change.after.transition.id}`;
            }
            if (change.opcode === "TRANSITION.UPDATE" &&
                (change.before.transition.id !== change.id ||
                    change.before.kind !== change.after.kind ||
                    change.before.transition.type !== change.after.transition.type)) {
                return `Transition ${change.id} cannot change identity or type`;
            }
            const error = validateChangedTransition(project, timeline, change);
            if (error)
                return error;
        }
        if (change.opcode === "TRANSITION.DELETE" &&
            change.id !== change.before.transition.id) {
            return `Transition change ${change.id} has mismatched id ${change.before.transition.id}`;
        }
        if (change.opcode === "ITEM.DELETE" ||
            change.opcode === "TRACK.DELETE" ||
            change.opcode === "EFFECT.DELETE" ||
            change.opcode === "TRANSITION.DELETE" ||
            change.opcode === "MARKERS.UPDATE") {
            const referenceError = validateTimelineReferencesOnly(project, timeline);
            if (referenceError)
                return referenceError;
        }
        if (change.opcode === "TIMELINE.UPDATE") {
            const settingsError = validateTimelineSettingsIntegrity(project);
            if (settingsError)
                return settingsError;
            const primaryTrackError = validatePrimaryTrack(timeline);
            if (primaryTrackError)
                return primaryTrackError;
        }
    }
    if (nestedTimelineReferenceChanged) {
        const nestingError = validateNestedTimelineGraph(project);
        if (nestingError)
            return nestingError;
    }
    return validateTimelinePersistenceShape(timeline, timelineChange);
}
function changesTimelineIdentities(change) {
    return (change.opcode === "CAPTIONS.UPDATE" ||
        change.opcode === "CAPTION_TRACKS.UPDATE" ||
        change.opcode === "EFFECT.INSERT" ||
        change.opcode === "ITEM.INSERT" ||
        change.opcode === "MARKERS.UPDATE" ||
        change.opcode === "TRACK.INSERT" ||
        change.opcode === "TRANSITION.INSERT");
}
function validateTimelineIdentities(project) {
    const trackIds = new Set();
    const itemIds = new Set();
    for (const [key, timeline] of Object.entries(project.timelines)) {
        if (key !== timeline.id) {
            return `Timeline key ${key} does not match id ${timeline.id}`;
        }
        for (const track of [...timeline.videoTracks, ...timeline.audioTracks]) {
            if (trackIds.has(track.id))
                return `Duplicate Track ${track.id}`;
            trackIds.add(track.id);
        }
        for (const [itemKey, item] of Object.entries(timeline.items)) {
            if (itemKey !== item.id) {
                return `Timeline item key ${itemKey} does not match id ${item.id}`;
            }
            if (itemIds.has(item.id))
                return `Duplicate Timeline identity ${item.id}`;
            itemIds.add(item.id);
        }
        for (const item of [
            ...timeline.audioEffects,
            ...timeline.pixelEffects,
            ...timeline.audioTransitions,
            ...timeline.pixelTransitions,
            ...timeline.markers,
            ...(timeline.captions ? [timeline.captions] : []),
        ]) {
            if (itemIds.has(item.id))
                return `Duplicate Timeline identity ${item.id}`;
            itemIds.add(item.id);
        }
    }
    return null;
}
function validateTimelinePersistenceShape(timeline, timelineChange) {
    const referenceError = maskReferenceGraphError(timeline);
    if (referenceError)
        return referenceError;
    const allItems = Object.values(timeline.items);
    const selectedItemIds = timelineChange
        ? new Set(timelineChange.changes.flatMap((change) => change.opcode === "ITEM.INSERT" || change.opcode === "ITEM.UPDATE"
            ? [change.id]
            : []))
        : null;
    const items = selectedItemIds
        ? allItems.filter((item) => selectedItemIds.has(item.id))
        : allItems;
    const selectedTrackIds = timelineChange
        ? new Set(timelineChange.changes.flatMap((change) => change.opcode === "TRACK.INSERT" || change.opcode === "TRACK.UPDATE"
            ? [change.id]
            : []))
        : null;
    const tracks = [...timeline.videoTracks, ...timeline.audioTracks];
    const selectedTracks = selectedTrackIds
        ? tracks.filter((track) => selectedTrackIds.has(track.id))
        : tracks;
    const selectedEffectIds = timelineChange
        ? new Set(timelineChange.changes.flatMap((change) => change.opcode === "EFFECT.INSERT" || change.opcode === "EFFECT.UPDATE"
            ? [change.id]
            : []))
        : null;
    const selectedTransitionIds = timelineChange
        ? new Set(timelineChange.changes.flatMap((change) => change.opcode === "TRANSITION.INSERT" ||
            change.opcode === "TRANSITION.UPDATE"
            ? [change.id]
            : []))
        : null;
    const includeMarkers = !timelineChange ||
        timelineChange.changes.some((change) => change.opcode === "MARKERS.UPDATE");
    const includeCaptions = !timelineChange ||
        timelineChange.changes.some((change) => change.opcode === "CAPTIONS.UPDATE");
    const trackIdByItemId = new Map();
    for (const track of tracks) {
        for (const itemId of track.items) {
            if (!trackIdByItemId.has(itemId))
                trackIdByItemId.set(itemId, track.id);
        }
    }
    const byType = (type) => items
        .filter((item) => item.type === type)
        .map((item) => ({ ...item, trackId: trackIdByItemId.get(item.id) }));
    const effects = [...timeline.audioEffects, ...timeline.pixelEffects].filter((item) => !selectedEffectIds || selectedEffectIds.has(item.id));
    const transitions = [
        ...timeline.audioTransitions,
        ...timeline.pixelTransitions,
    ].filter((item) => !selectedTransitionIds || selectedTransitionIds.has(item.id));
    const captions = includeCaptions
        ? storedCaptionsForTimeline(timeline.captions)
        : null;
    const candidate = {
        audioEffectItems: effects.filter((item) => item.type === "audio-effect"),
        audioItems: byType("audio"),
        audioTransitionItems: transitions.filter((item) => item.type === "audio-transition"),
        captions,
        compositionHeight: timeline.compositionHeight,
        compositionWidth: timeline.compositionWidth,
        durationFrames: items.reduce((durationFrames, item) => max(durationFrames, add(item.startFrame, item.durationFrames)), convertNumberToFrame(1)),
        gifItems: byType("gif"),
        relations: timeline.relations,
        id: timeline.id,
        imageItems: byType("image"),
        markers: includeMarkers ? timeline.markers : [],
        motionGraphicItems: byType("motion-graphic"),
        name: timeline.name,
        pixelEffectItems: effects.filter((item) => item.type === "pixel-effect"),
        pixelTransitionItems: transitions.filter((item) => item.type === "pixel-transition"),
        primaryTrackId: timeline.primaryTrackId,
        solidItems: byType("solid"),
        smoothAudioCuts: timeline.smoothAudioCuts,
        svgItems: byType("svg"),
        textItems: byType("text"),
        timelineItems: byType("timeline"),
        tracks: selectedTracks.map((track, order) => ({
            autoSelect: track.autoSelect,
            syncLock: track.syncLock,
            solo: track.solo,
            audioDucking: track.audioDucking,
            hidden: track.hidden,
            id: track.id,
            locked: track.locked,
            muted: track.muted,
            name: track.name ?? null,
            order,
            type: track.type,
        })),
        videoItems: byType("video"),
    };
    const result = storedTimelineSchema.safeEncode(candidate);
    if (result.success)
        return null;
    return schemaError(`Timeline ${timeline.id} cannot be persisted by Flux`, result.error.issues[0]);
}
function storedCaptionsForTimeline(captions) {
    if (!captions)
        return null;
    const { captionModel: _captionModel, ...storedCaptions } = captions;
    return {
        ...storedCaptions,
        captionModelPath: `captions/${captions.id}.json`,
    };
}
function validateTrackAssignments(timeline) {
    const itemOwners = new Map();
    for (const [tracks, expectedType] of [
        [timeline.videoTracks, "video"],
        [timeline.audioTracks, "audio"],
    ]) {
        for (const track of tracks) {
            if (track.type !== expectedType) {
                return `Track ${track.id} is in the wrong ${expectedType} Track collection`;
            }
            for (const itemId of track.items) {
                const item = timeline.items[itemId];
                if (!item) {
                    return `Track ${track.id} references missing item ${itemId}`;
                }
                const typeError = validateTimelineItemType(item);
                if (typeError)
                    return typeError;
                if (track.type !== expectedTrackType(item)) {
                    return `Timeline item ${item.id} is assigned to incompatible Track ${track.id}`;
                }
                const owner = itemOwners.get(itemId);
                if (owner)
                    return `Timeline item ${itemId} belongs to more than one Track`;
                itemOwners.set(itemId, track.id);
            }
        }
    }
    for (const item of Object.values(timeline.items)) {
        if (!itemOwners.has(item.id)) {
            return `Timeline item ${item.id} is not assigned to a Track`;
        }
    }
    return null;
}
function validateChangedEffect(project, timeline, change) {
    const { effect } = change.after;
    const expectedKind = effect.type === "audio-effect" ? "audio" : "pixel";
    if ((effect.type !== "audio-effect" && effect.type !== "pixel-effect") ||
        change.after.kind !== expectedKind) {
        return `Attached item ${effect.id} is in the wrong Effect collection`;
    }
    const assetChanged = change.opcode === "EFFECT.INSERT" ||
        effect.assetId !== change.before.effect.assetId ||
        effect.type !== change.before.effect.type;
    if (assetChanged && !hasAttachedAsset(project, effect, true)) {
        return `Attached item ${effect.id} references invalid Asset ${effect.assetId}`;
    }
    if (!hasPersistableEffectValues(effect)) {
        return `Attached item ${effect.id} contains invalid or non-persistable data`;
    }
    const trackIds = new Set([...timeline.videoTracks, ...timeline.audioTracks].map((track) => track.id));
    if (effect.type === "audio-effect") {
        if (effect.target.kind === "track" &&
            !trackIds.has(effect.target.trackId)) {
            return `Audio effect ${effect.id} references missing Track ${effect.target.trackId}`;
        }
        if (effect.target.kind === "item" &&
            !isItemType(timeline.items[effect.target.itemId], ["audio", "video"])) {
            return `Audio effect ${effect.id} references invalid target ${effect.target.itemId}`;
        }
    }
    else {
        if (!isFrame(effect.startFrame) || !isFrame(effect.durationFrames)) {
            return `Attached item ${effect.id} contains invalid or non-persistable data`;
        }
        if (!effect.trackId || !trackIds.has(effect.trackId)) {
            return `Attached item ${effect.id} references missing Track ${effect.trackId}`;
        }
        if (effect.mask) {
            const source = effect.target.kind === "item"
                ? timeline.items[effect.target.itemId]
                : undefined;
            const error = validateMaskControl(effect.mask, effect.durationFrames, source?.type ?? "track", effect.target.kind);
            if (error)
                return `Pixel effect ${effect.id}: ${error}`;
            const tracksError = validateProcessingTracks({
                id: effect.id,
                type: "mask",
                capabilities: resolveMaskCapabilities(effect.mask),
            }, trackIds);
            if (tracksError)
                return tracksError;
        }
        const processingError = validateProcessingTracks(effect, trackIds);
        if (processingError)
            return processingError;
        if (effect.target.kind === "item" &&
            (!timeline.items[effect.target.itemId] ||
                !isPixelItem(timeline.items[effect.target.itemId]))) {
            return `Pixel effect ${effect.id} references invalid target ${effect.target.itemId}`;
        }
    }
    return null;
}
function validateChangedTransition(project, timeline, change) {
    const { transition } = change.after;
    const expectedKind = transition.type === "audio-transition" ? "audio" : "pixel";
    if ((transition.type !== "audio-transition" &&
        transition.type !== "pixel-transition") ||
        change.after.kind !== expectedKind) {
        return `Attached item ${transition.id} is in the wrong Transition collection`;
    }
    const assetChanged = change.opcode === "TRANSITION.INSERT" ||
        transition.assetId !== change.before.transition.assetId ||
        transition.type !== change.before.transition.type;
    if (assetChanged && !hasAttachedAsset(project, transition)) {
        return `Attached item ${transition.id} references invalid Asset ${transition.assetId}`;
    }
    if (!isFrame(transition.durationFrames) ||
        !hasPersistableValues(transition)) {
        return `Attached item ${transition.id} contains invalid or non-persistable data`;
    }
    const incoming = timeline.items[transition.incomingItemId];
    const outgoing = timeline.items[transition.outgoingItemId];
    if (!incoming ||
        !(transition.type === "pixel-transition"
            ? isPixelItem(incoming)
            : isAudioEffectTargetItem(incoming)) ||
        !outgoing ||
        !(transition.type === "pixel-transition"
            ? isPixelItem(outgoing)
            : isAudioEffectTargetItem(outgoing))) {
        return `Transition ${transition.id} references invalid seam items`;
    }
    if (transition.trackId !== null &&
        ![...timeline.videoTracks, ...timeline.audioTracks].some((track) => track.id === transition.trackId)) {
        return `Transition ${transition.id} references missing Track ${transition.trackId}`;
    }
    return null;
}
function validateTimelineReferencesOnly(project, timeline) {
    const trackIds = new Set([...timeline.videoTracks, ...timeline.audioTracks].map((track) => track.id));
    const itemIds = new Set([
        ...Object.keys(timeline.items),
        ...timeline.audioEffects.map((item) => item.id),
        ...timeline.pixelEffects.map((item) => item.id),
        ...timeline.audioTransitions.map((item) => item.id),
        ...timeline.pixelTransitions.map((item) => item.id),
        ...(timeline.captions ? [timeline.captions.id] : []),
    ]);
    for (const effect of timeline.audioEffects) {
        if (effect.target.kind === "track" &&
            !trackIds.has(effect.target.trackId)) {
            return `Audio effect ${effect.id} references missing Track ${effect.target.trackId}`;
        }
        if (effect.target.kind === "item" && !itemIds.has(effect.target.itemId)) {
            return `Audio effect ${effect.id} references missing target ${effect.target.itemId}`;
        }
    }
    for (const effect of timeline.pixelEffects) {
        if (!effect.trackId || !trackIds.has(effect.trackId)) {
            return `Attached item ${effect.id} references missing Track ${effect.trackId}`;
        }
        if (effect.target.kind === "item" && !itemIds.has(effect.target.itemId)) {
            return `Attached item ${effect.id} references missing target ${effect.target.itemId}`;
        }
        const processingError = validateProcessingTracks(effect, trackIds);
        if (processingError)
            return processingError;
    }
    for (const transition of [
        ...timeline.audioTransitions,
        ...timeline.pixelTransitions,
    ]) {
        if (transition.trackId !== null && !trackIds.has(transition.trackId)) {
            return `Transition ${transition.id} references missing Track ${transition.trackId}`;
        }
        if (!timeline.items[transition.incomingItemId] ||
            !timeline.items[transition.outgoingItemId]) {
            return `Transition ${transition.id} references invalid seam items`;
        }
    }
    for (const marker of timeline.markers) {
        if (marker.target.kind === "asset" &&
            !project.assets[marker.target.assetId]) {
            return `Marker ${marker.id} references missing Asset ${marker.target.assetId}`;
        }
        if (marker.target.kind === "item" && !itemIds.has(marker.target.itemId)) {
            return `Marker ${marker.id} references missing item ${marker.target.itemId}`;
        }
        if (marker.target.kind === "track" &&
            !trackIds.has(marker.target.trackId)) {
            return `Marker ${marker.id} references missing Track ${marker.target.trackId}`;
        }
    }
    return null;
}
function validateAssetAndFolderIntegrity(project, previous) {
    const folders = project.folders ?? {};
    for (const [key, folder] of Object.entries(folders)) {
        if (key !== folder.id)
            return `Folder key ${key} does not match id ${folder.id}`;
        if (folder.folderId !== null && !folders[folder.folderId]) {
            return `Folder ${folder.id} references missing parent ${folder.folderId}`;
        }
        if (!Number.isFinite(folder.sortOrder)) {
            return `Folder ${folder.id} has an invalid sort order`;
        }
        const seen = new Set();
        let current = folder.id;
        while (current !== null) {
            if (seen.has(current))
                return `Folder hierarchy contains a cycle at ${current}`;
            seen.add(current);
            current = folders[current]?.folderId ?? null;
        }
    }
    for (const [key, asset] of Object.entries(project.assets)) {
        if (key !== asset.id)
            return `Asset key ${key} does not match id ${asset.id}`;
        if (asset.projectId &&
            asset.projectId !== project.projectId &&
            asset.projectId !== "built-in") {
            return `Asset ${asset.id} belongs to Project ${asset.projectId}`;
        }
        if (asset.folderId != null && !folders[asset.folderId]) {
            return `Asset ${asset.id} references missing Folder ${asset.folderId}`;
        }
        if (asset.sortOrder !== undefined && !Number.isFinite(asset.sortOrder)) {
            return `Asset ${asset.id} has an invalid sort order`;
        }
        if (previous?.assets[key] === asset)
            continue;
        const numericError = validateAssetNumbers(asset);
        if (numericError)
            return numericError;
        const propertyError = validateMemoryAssetProperties(asset);
        if (propertyError)
            return propertyError;
        const persistenceError = validateAssetPersistenceShape(asset);
        if (persistenceError)
            return persistenceError;
    }
    return null;
}
function validateAssetPersistenceShape(asset) {
    // Flux persists recognized built-ins as inline IDs in project.json and does
    // not write their Memory resource shape through the Stored Asset schemas.
    if (isFluxBuiltinAsset(asset))
        return null;
    const base = {
        fileName: "filename" in asset ? asset.filename : asset.id,
        id: asset.id,
        path: "path" in asset ? asset.path : undefined,
        status: asset.status,
        sizeBytes: "sizeBytes" in asset ? asset.sizeBytes : undefined,
        type: asset.type,
    };
    let result;
    switch (asset.type) {
        case "file":
            result = storedFileAssetSchema.safeParse({
                ...base,
                mimeType: asset.mimeType,
                originalFilename: asset.originalFilename,
                fullContentSha256: asset.fullContentSha256,
                sourceRevision: asset.sourceRevision,
            });
            break;
        case "audio":
            result = storedMediaAssetSchema.safeEncode({
                ...base,
                contentSha256: asset.contentSha256,
                duration: Number(asset.duration),
            });
            break;
        case "gif":
            result = storedMediaAssetSchema.safeEncode({
                ...base,
                duration: Number(asset.duration),
                height: Number(asset.height),
                width: Number(asset.width),
            });
            break;
        case "lut":
            result = storedLutAssetSchema.safeParse({
                ...base,
                name: asset.name,
                contentSha256: asset.contentSha256,
            });
            break;
        case "image":
            result = storedMediaAssetSchema.safeEncode({
                ...base,
                contentSha256: asset.contentSha256,
                height: Number(asset.height),
                width: Number(asset.width),
            });
            break;
        case "svg":
            result = storedMediaAssetSchema.safeEncode({
                ...base,
                height: Number(asset.height),
                width: Number(asset.width),
            });
            break;
        case "video":
            result = storedMediaAssetSchema.safeEncode({
                ...base,
                contentSha256: asset.contentSha256,
                duration: Number(asset.duration),
                hasAudio: Boolean(asset.hasAudio),
                height: Number(asset.height),
                width: Number(asset.width),
            });
            break;
        case "motion-graphic":
            result = storedMotionGraphicAssetSchema.safeEncode({
                description: asset.description,
                duration: asset.duration,
                fileName: asset.id,
                height: asset.height,
                id: asset.id,
                name: asset.name,
                path: asset.path,
                properties: asset.properties ?? null,
                runtime: asset.runtime,
                capabilities: asset.capabilities,
                status: asset.status,
                type: asset.type,
                width: asset.width,
            });
            break;
        case "pixel-effect":
            result = storedPixelEffectAssetSchema.safeEncode({
                path: asset.path ?? "",
                description: asset.description,
                id: asset.id,
                name: asset.name,
                capabilities: asset.capabilities,
                properties: asset.properties ?? null,
                runtime: asset.runtime,
                status: asset.status,
                type: asset.type,
            });
            break;
        case "pixel-transition":
            result = storedPixelTransitionAssetSchema.safeEncode({
                path: asset.path ?? "",
                description: asset.description,
                id: asset.id,
                name: asset.name,
                properties: asset.properties ?? null,
                runtime: asset.runtime,
                status: asset.status,
                type: asset.type,
            });
            break;
        case "audio-effect":
            result = storedAudioEffectAssetSchema.safeParse({
                path: "path" in asset ? asset.path : "",
                description: asset.description,
                id: asset.id,
                name: asset.name,
                properties: "properties" in asset ? (asset.properties ?? []) : [],
                type: asset.type,
            });
            break;
        case "audio-transition":
            result = storedAudioTransitionAssetSchema.safeParse({
                path: "path" in asset ? asset.path : "",
                description: asset.description,
                name: asset.name,
                properties: "properties" in asset ? (asset.properties ?? []) : [],
                id: asset.id,
                type: asset.type,
            });
            break;
        case "captions":
            return null;
        default:
            return `Asset ${String(asset.id)} has unsupported type ${JSON.stringify(asset.type)}`;
    }
    if (result.success)
        return null;
    return schemaError(`Asset ${asset.id} cannot be persisted by Flux`, result.error.issues[0]);
}
function validateChangedAssetReferences(project, previous) {
    const changedIds = new Set();
    for (const [id, asset] of Object.entries(previous.assets)) {
        if (project.assets[id]?.type !== asset.type)
            changedIds.add(id);
    }
    if (changedIds.size === 0)
        return null;
    for (const timeline of Object.values(project.timelines)) {
        for (const item of Object.values(timeline.items)) {
            if ("assetId" in item && changedIds.has(item.assetId)) {
                const error = validateItemAsset(project, item);
                if (error)
                    return error;
            }
        }
        for (const item of [
            ...timeline.audioEffects,
            ...timeline.pixelEffects,
            ...timeline.audioTransitions,
            ...timeline.pixelTransitions,
        ]) {
            if (!changedIds.has(item.assetId))
                continue;
            if (!hasAttachedAsset(project, item, true)) {
                return `Attached item ${item.id} references invalid Asset ${item.assetId}`;
            }
        }
    }
    return null;
}
function validateAssetNumbers(asset) {
    const record = asset;
    for (const field of [
        "duration",
        "height",
        "sizeBytes",
        "stretch",
        "weight",
        "width",
    ]) {
        const value = record[field];
        if (value !== undefined &&
            (typeof value !== "number" || !Number.isFinite(value))) {
            return `Asset ${asset.id} has invalid ${field}`;
        }
    }
    if ("duration" in asset &&
        (!Number.isSafeInteger(asset.duration) || asset.duration < 0)) {
        return `Asset ${asset.id} has invalid duration`;
    }
    if ("sizeBytes" in asset &&
        asset.sizeBytes !== undefined &&
        (!Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 0)) {
        return `Asset ${asset.id} has invalid sizeBytes`;
    }
    if ("fps" in asset && asset.fps !== null && asset.fps !== undefined) {
        if (!Number.isFinite(asset.fps) || asset.fps <= 0) {
            return `Asset ${asset.id} has invalid fps`;
        }
    }
    return null;
}
export function validateMemoryAssetProperties(asset) {
    if (asset.type !== "motion-graphic" &&
        asset.type !== "pixel-effect" &&
        asset.type !== "pixel-transition") {
        return null;
    }
    if (asset.properties === null)
        return null;
    if (!Array.isArray(asset.properties)) {
        return `Asset ${asset.id} properties must be an array or null`;
    }
    const result = assetPropertiesSchema.safeParse(asset.properties);
    return result.success
        ? null
        : `Asset ${asset.id} properties are invalid: ${result.error.message}`;
}
function hasAttachedAsset(project, item, allowUnavailablePixelEffect = false) {
    if (typeof item.assetId !== "string" || !item.assetId.trim())
        return false;
    const asset = project.assets[item.assetId];
    if (asset && asset.type !== item.type)
        return false;
    if (item.assetId.startsWith("builtin:"))
        return ((allowUnavailablePixelEffect &&
            item.type === "pixel-effect" &&
            item.assetId.slice("builtin:".length).trim().length > 0) ||
            isFluxBuiltinAsset({ id: item.assetId, type: item.type }));
    return (asset?.type === item.type ||
        (allowUnavailablePixelEffect && item.type === "pixel-effect" && !asset));
}
function isFluxBuiltinAsset(asset) {
    switch (asset.type) {
        case "audio-effect":
            return findBuiltinAudioEffect(asset.id) !== null;
        case "audio-transition":
            return findBuiltinAudioTransition(asset.id) !== null;
        case "pixel-effect":
            return findBuiltinPixelEffect(asset.id) !== null;
        case "pixel-transition":
            return findBuiltinPixelTransition(asset.id) !== null;
        default:
            return false;
    }
}
function validateTimelineGraphIntegrity(project, allowAllTimelinesHidden) {
    const settingsError = validateTimelineSettingsIntegrity(project, allowAllTimelinesHidden);
    if (settingsError)
        return settingsError;
    const globalTrackIds = new Set();
    const globalItemIds = new Set();
    for (const [key, timeline] of Object.entries(project.timelines)) {
        if (key !== timeline.id) {
            return `Timeline key ${key} does not match id ${timeline.id}`;
        }
        if (timeline.projectId !== project.projectId) {
            return `Timeline ${timeline.id} belongs to Project ${timeline.projectId}`;
        }
        const error = validateTimelineGraph(project, timeline, globalTrackIds, globalItemIds);
        if (error)
            return error;
    }
    return validateNestedTimelineGraph(project);
}
function validateNestedTimelineGraph(project) {
    const visited = new Set();
    const visiting = new Set();
    const visit = (timelineId) => {
        if (visiting.has(timelineId)) {
            return `Timeline nesting contains a cycle at ${timelineId}`;
        }
        if (visited.has(timelineId))
            return null;
        visiting.add(timelineId);
        const timeline = project.timelines[timelineId];
        if (timeline) {
            for (const item of Object.values(timeline.items)) {
                if (item.type !== "timeline")
                    continue;
                const error = visit(item.assetId);
                if (error)
                    return error;
            }
        }
        visiting.delete(timelineId);
        visited.add(timelineId);
        return null;
    };
    for (const timelineId of Object.keys(project.timelines)) {
        const error = visit(timelineId);
        if (error)
            return error;
    }
    return null;
}
function validateTimelineSettingsIntegrity(project, allowAllTimelinesHidden = false) {
    let visibleTimelines = 0;
    for (const timeline of Object.values(project.timelines)) {
        if (!Number.isSafeInteger(timeline.compositionWidth) ||
            timeline.compositionWidth <= 0 ||
            !Number.isSafeInteger(timeline.compositionHeight) ||
            timeline.compositionHeight <= 0) {
            return `Timeline ${timeline.id} has invalid composition dimensions`;
        }
        if (typeof timeline.hidden !== "boolean") {
            return `Timeline ${timeline.id} has invalid visibility`;
        }
        if (!Number.isSafeInteger(timeline.order) || timeline.order < 0) {
            return `Timeline ${timeline.id} has invalid order`;
        }
        if (timeline.originalAspectRatio !== null &&
            (!Number.isFinite(timeline.originalAspectRatio) ||
                timeline.originalAspectRatio <= 0)) {
            return `Timeline ${timeline.id} has invalid original aspect ratio`;
        }
        if (!timeline.hidden)
            visibleTimelines += 1;
    }
    if (!allowAllTimelinesHidden &&
        Object.keys(project.timelines).length > 0 &&
        visibleTimelines === 0) {
        return "Project must keep at least one visible Timeline";
    }
    return null;
}
function validateTimelineGraph(project, timeline, globalTrackIds, globalItemIds) {
    const tracks = [...timeline.videoTracks, ...timeline.audioTracks];
    const relationError = memoryTimelineGroupGraphError(timeline) ??
        memoryTimelineClipLinkGraphError(timeline) ??
        memoryTimelineConnectionGraphError(timeline);
    if (relationError)
        return relationError;
    const primaryTrackError = validatePrimaryTrack(timeline);
    if (primaryTrackError)
        return primaryTrackError;
    const trackIds = new Set();
    const trackTypeByItemId = new Map();
    for (const track of tracks) {
        if (globalTrackIds.has(track.id)) {
            return `Duplicate Track ${track.id}`;
        }
        trackIds.add(track.id);
        globalTrackIds.add(track.id);
        const expectedType = timeline.audioTracks.includes(track)
            ? "audio"
            : "video";
        if (track.type !== expectedType) {
            return `Track ${track.id} is in the wrong ${expectedType} Track collection`;
        }
        for (const itemId of track.items) {
            if (trackTypeByItemId.has(itemId)) {
                return `Timeline item ${itemId} belongs to more than one Track`;
            }
            trackTypeByItemId.set(itemId, track.type);
            if (!timeline.items[itemId]) {
                return `Track ${track.id} references missing item ${itemId}`;
            }
        }
    }
    const localItemIds = new Set();
    for (const [key, item] of Object.entries(timeline.items)) {
        if (key !== item.id) {
            return `Timeline item key ${key} does not match id ${item.id}`;
        }
        if (globalItemIds.has(item.id))
            return `Duplicate Timeline item ${item.id}`;
        globalItemIds.add(item.id);
        localItemIds.add(item.id);
        const typeError = validateTimelineItemType(item);
        if (typeError)
            return typeError;
        const trackType = trackTypeByItemId.get(item.id);
        if (!trackType) {
            return `Timeline item ${item.id} is not assigned to a Track`;
        }
        if (trackType !== expectedTrackType(item)) {
            return `Timeline item ${item.id} is assigned to an incompatible Track`;
        }
        const frameError = validateFrameRange(item, `Timeline item ${item.id}`);
        if (frameError)
            return frameError;
        if (!hasPersistableValues(item)) {
            return `Timeline item ${item.id} contains a non-persistable value`;
        }
        const assetError = validateItemAsset(project, item);
        if (assetError)
            return assetError;
        if (isPixelItem(item))
            for (const correction of item.colorGrade?.corrections ?? []) {
                if (!correction.mask)
                    continue;
                const error = validateProcessingTracks({
                    id: item.id,
                    type: "mask",
                    capabilities: resolveMaskCapabilities(correction.mask),
                }, trackIds);
                if (error)
                    return error;
            }
        if (isPixelItem(item) && item.mask) {
            const error = validateProcessingTracks({
                id: item.id,
                type: "mask",
                capabilities: resolveMaskCapabilities(item.mask),
            }, trackIds);
            if (error)
                return error;
        }
        if (item.type === "motion-graphic") {
            const processingError = validateProcessingTracks(item, trackIds);
            if (processingError)
                return processingError;
        }
    }
    const attachedIds = new Set(localItemIds);
    const attachedError = validateAttachedTimelineItems(project, timeline, trackIds, localItemIds, attachedIds, globalItemIds);
    if (attachedError)
        return attachedError;
    if (timeline.captions) {
        if (globalItemIds.has(timeline.captions.id)) {
            return `Duplicate Timeline identity ${timeline.captions.id}`;
        }
        attachedIds.add(timeline.captions.id);
        globalItemIds.add(timeline.captions.id);
    }
    for (const marker of timeline.markers) {
        if (globalItemIds.has(marker.id))
            return `Duplicate Timeline identity ${marker.id}`;
        globalItemIds.add(marker.id);
        if (!isFrame(marker.startFrame) || !isFrame(marker.durationFrames)) {
            return `Marker ${marker.id} has an invalid frame range`;
        }
        switch (marker.target.kind) {
            case "asset":
                if (!project.assets[marker.target.assetId]) {
                    return `Marker ${marker.id} references missing Asset ${marker.target.assetId}`;
                }
                break;
            case "item":
                if (!attachedIds.has(marker.target.itemId)) {
                    return `Marker ${marker.id} references missing item ${marker.target.itemId}`;
                }
                break;
            case "track":
                if (!trackIds.has(marker.target.trackId)) {
                    return `Marker ${marker.id} references missing Track ${marker.target.trackId}`;
                }
                break;
            case "timeline":
                break;
        }
    }
    return null;
}
function validatePrimaryTrack(timeline) {
    if (timeline.primaryTrackId !== undefined &&
        ![...timeline.videoTracks, ...timeline.audioTracks].some((track) => track.id === timeline.primaryTrackId))
        return `Timeline ${timeline.id} references missing primary Track ${timeline.primaryTrackId}`;
    return null;
}
function validateAttachedTimelineItems(project, timeline, trackIds, timelineItemIds, attachedIds, globalItemIds) {
    const itemById = timeline.items;
    for (const [items, expectedType, label] of [
        [timeline.audioEffects, "audio-effect", "Effect"],
        [timeline.pixelEffects, "pixel-effect", "Effect"],
        [timeline.audioTransitions, "audio-transition", "Transition"],
        [timeline.pixelTransitions, "pixel-transition", "Transition"],
    ]) {
        for (const item of items) {
            if (item.type !== expectedType) {
                return `Attached item ${item.id} is in the wrong ${label} collection`;
            }
        }
    }
    const collections = [
        ...timeline.pixelEffects,
        ...timeline.audioTransitions,
        ...timeline.pixelTransitions,
    ];
    for (const item of collections) {
        if (globalItemIds.has(item.id)) {
            return `Duplicate Timeline identity ${item.id}`;
        }
        attachedIds.add(item.id);
        globalItemIds.add(item.id);
        if (!isFrame(item.durationFrames) || !hasPersistableEffectValues(item)) {
            return `Attached item ${item.id} contains invalid or non-persistable data`;
        }
        if ("startFrame" in item && !isFrame(item.startFrame)) {
            return `Attached item ${item.id} has an invalid start frame`;
        }
        if (item.trackId !== null && !trackIds.has(item.trackId)) {
            return `Attached item ${item.id} references missing Track ${item.trackId}`;
        }
        if (!hasAttachedAsset(project, item, true)) {
            return `Attached item ${item.id} references invalid Asset ${item.assetId}`;
        }
        if (item.type === "pixel-effect") {
            const source = item.target.kind === "item" ? itemById[item.target.itemId] : undefined;
            if (item.mask) {
                const error = validateMaskControl(item.mask, item.durationFrames, source?.type ?? "track", item.target.kind);
                if (error)
                    return `Pixel effect ${item.id}: ${error}`;
                const tracksError = validateProcessingTracks({
                    id: item.id,
                    type: "mask",
                    capabilities: resolveMaskCapabilities(item.mask),
                }, trackIds);
                if (tracksError)
                    return tracksError;
            }
            const processingError = validateProcessingTracks(item, trackIds);
            if (processingError)
                return processingError;
            if (item.target.kind === "item" &&
                (!itemById[item.target.itemId] ||
                    !isPixelItem(itemById[item.target.itemId]))) {
                return `Pixel effect ${item.id} references invalid target ${item.target.itemId}`;
            }
        }
        else {
            const incoming = itemById[item.incomingItemId];
            const outgoing = itemById[item.outgoingItemId];
            if (!incoming ||
                !(item.type === "pixel-transition"
                    ? isPixelItem(incoming)
                    : isAudioEffectTargetItem(incoming)) ||
                !outgoing ||
                !(item.type === "pixel-transition"
                    ? isPixelItem(outgoing)
                    : isAudioEffectTargetItem(outgoing)) ||
                !timelineItemIds.has(incoming.id) ||
                !timelineItemIds.has(outgoing.id)) {
                return `Transition ${item.id} references invalid seam items`;
            }
        }
    }
    for (const item of timeline.audioEffects) {
        if (globalItemIds.has(item.id)) {
            return `Duplicate Timeline identity ${item.id}`;
        }
        attachedIds.add(item.id);
        globalItemIds.add(item.id);
        if (!hasPersistableEffectValues(item)) {
            return `Attached item ${item.id} contains invalid or non-persistable data`;
        }
        if (!hasAttachedAsset(project, item, true)) {
            return `Attached item ${item.id} references invalid Asset ${item.assetId}`;
        }
        if (item.target.kind === "track" && !trackIds.has(item.target.trackId)) {
            return `Audio effect ${item.id} references missing Track ${item.target.trackId}`;
        }
        if (item.target.kind === "item" &&
            !isItemType(itemById[item.target.itemId], ["audio", "video"])) {
            return `Audio effect ${item.id} references invalid target ${item.target.itemId}`;
        }
    }
    return null;
}
function validateItemAsset(project, item) {
    if (isPixelItem(item) && item.mask) {
        const error = validateMaskControl(item.mask, item.durationFrames, item.type);
        if (error)
            return `Item ${item.id} Mask: ${error}`;
    }
    if (isPixelItem(item))
        for (const correction of item.colorGrade?.corrections ?? []) {
            if (!correction.mask)
                continue;
            const error = validateMaskControl(correction.mask, item.durationFrames, item.type);
            if (error)
                return `Item ${item.id} Correction ${correction.id} Mask: ${error}`;
        }
    if (!("assetId" in item))
        return null;
    if (item.type === "timeline") {
        return project.timelines[item.assetId]
            ? null
            : `Timeline item ${item.id} references missing Timeline ${item.assetId}`;
    }
    const asset = project.assets[item.assetId];
    const allowed = {
        audio: ["audio", "video"],
        gif: ["gif"],
        image: ["image"],
        "motion-graphic": ["motion-graphic"],
        svg: ["svg"],
        video: ["video"],
    };
    if (!asset || !allowed[item.type]?.includes(asset.type)) {
        return `Timeline item ${item.id} references invalid Asset ${item.assetId}`;
    }
    return null;
}
function validateTimelineItemType(item) {
    return TIMELINE_ITEM_TYPES.has(item.type)
        ? null
        : `Timeline item ${String(item.id)} has unsupported type ${JSON.stringify(item.type)}`;
}
function expectedTrackType(item) {
    return item.type === "audio" ? "audio" : "video";
}
function validateFrameRange(value, label) {
    if (!isFrame(value.startFrame) || !isFrame(value.durationFrames)) {
        return `${label} has an invalid frame range`;
    }
    return null;
}
function isFrame(value) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function hasPersistableEffectValues(effect) {
    // Flux edits explicitly set optional model fields to undefined; nested
    // values such as property overrides must still survive JSON persistence.
    if (effect.type === "audio-effect") {
        const { capabilities, ...values } = effect;
        return (hasPersistableValues(values) &&
            (capabilities === undefined || hasPersistableValues(capabilities)));
    }
    if (effect.type === "pixel-effect") {
        const { animation, capabilities, mask, propertyOverrides, ...values } = effect;
        return (hasPersistableValues(values) &&
            (mask === undefined || hasPersistableValues(mask)) &&
            (animation === undefined || hasPersistableValues(animation)) &&
            (capabilities === undefined || hasPersistableValues(capabilities)) &&
            (propertyOverrides === undefined ||
                hasPersistableValues(propertyOverrides)));
    }
    return hasPersistableValues(effect);
}
function hasPersistableValues(value, seen = new Set()) {
    if (typeof value === "number")
        return Number.isFinite(value);
    if (value === undefined ||
        typeof value === "bigint" ||
        typeof value === "function" ||
        typeof value === "symbol") {
        return false;
    }
    if (value === null || typeof value !== "object")
        return true;
    if (!Array.isArray(value) &&
        Object.getPrototypeOf(value) !== Object.prototype) {
        return false;
    }
    if (seen.has(value))
        return false;
    seen.add(value);
    const itemType = "type" in value ? value.type : undefined;
    const maskKind = "kind" in value ? value.kind : undefined;
    const valid = Object.entries(value).every(([key, child]) => key === "metadata" ||
        // Flux emits these optional fields explicitly; its stored schema omits
        // undefined values. Authored payloads must still remain JSON-safe.
        (child === undefined &&
            ((key === "raster" && maskKind === "hand") ||
                ((key === "processing" || key === "mask") &&
                    itemType === "pixel-effect") ||
                (key === "animation" &&
                    (itemType === "pixel-effect" ||
                        itemType === "pixel-transition" ||
                        itemType === "motion-graphic")))) ||
        hasPersistableValues(child, seen));
    seen.delete(value);
    return valid;
}
function isItemType(item, types) {
    return !!item && types.includes(item.type);
}
function validateTranscriptionIntegrity(project) {
    const speakerIds = new Set();
    const speakers = project.transcriptionSpeakers ?? [];
    for (const speaker of speakers) {
        if (!Number.isSafeInteger(speaker.id) ||
            speaker.id <= 0 ||
            !speaker.name.trim() ||
            speakerIds.has(speaker.id)) {
            return `Invalid transcription speaker ${speaker.id}`;
        }
        speakerIds.add(speaker.id);
    }
    const minimumNextSpeakerId = Math.max(1, ...speakerIds) + (speakerIds.size > 0 ? 1 : 0);
    if (!Number.isSafeInteger(project.nextTranscriptionSpeakerId ?? 1) ||
        (project.nextTranscriptionSpeakerId ?? 1) < minimumNextSpeakerId) {
        return "Invalid next transcription speaker id";
    }
    const transcriptionAssetIds = new Set();
    const utteranceIds = new Set();
    const tokenIds = new Set();
    for (const transcription of project.transcriptionAssets) {
        if (transcriptionAssetIds.has(transcription.assetId)) {
            return `Duplicate transcription for Asset ${transcription.assetId}`;
        }
        transcriptionAssetIds.add(transcription.assetId);
        const persistenceResult = validateStoredEncoding(storedTranscriptionSchema, transcription);
        if (!persistenceResult.success) {
            return schemaError(`Transcription ${transcription.assetId} cannot be persisted by Flux`, persistenceResult.error.issues[0]);
        }
        const source = project.assets[transcription.assetId];
        if (!source || (source.type !== "audio" && source.type !== "video")) {
            return `Transcription source Asset ${transcription.assetId} was not found`;
        }
        for (const utterance of transcription.utterances) {
            if (utteranceIds.has(utterance.id)) {
                return `Duplicate transcription utterance ${utterance.id}`;
            }
            utteranceIds.add(utterance.id);
            if (utterance.speakerId !== null &&
                !speakerIds.has(utterance.speakerId)) {
                return `Transcription ${transcription.assetId} references missing speaker ${utterance.speakerId}`;
            }
            if (!validRange(utterance.start, utterance.end)) {
                return `Transcription utterance ${utterance.id} has an invalid time range`;
            }
            for (const token of utterance.tokens) {
                if (tokenIds.has(token.id)) {
                    return `Duplicate transcription token ${token.id}`;
                }
                tokenIds.add(token.id);
                if (!validRange(token.start, token.end) ||
                    token.start < utterance.start ||
                    token.end > utterance.end) {
                    return `Transcription token ${token.id} has an invalid time range`;
                }
            }
        }
    }
    return null;
}
function validateTranslationIntegrity(project) {
    const ids = new Set();
    const paths = new Set();
    for (const asset of project.translationAssets ?? []) {
        if (ids.has(asset.id))
            return `Duplicate translation ${asset.id}`;
        ids.add(asset.id);
        const path = asset.resourcePath ?? `translation/${asset.id}.json`;
        const parts = [];
        let escapesProject = false;
        for (const part of path.split(/[\\/]/)) {
            if (!part || part === ".")
                continue;
            if (part === "..") {
                if (!parts.length)
                    escapesProject = true;
                parts.pop();
            }
            else
                parts.push(part);
        }
        const normalizedPath = parts.join("/");
        if (path.includes("\0") ||
            /^(?:[\\/]|[A-Za-z]:)/.test(path) ||
            escapesProject ||
            !normalizedPath ||
            normalizedPath === "project.json" ||
            paths.has(normalizedPath)) {
            return `Invalid translation resource path ${path}`;
        }
        paths.add(normalizedPath);
        const result = validateStoredEncoding(storedTranslationAssetSchema, asset);
        if (!result.success)
            return schemaError(`Translation ${asset.id} cannot be persisted by Flux`, result.error.issues[0]);
        const source = project.assets[asset.assetId];
        if (!source || (source.type !== "audio" && source.type !== "video"))
            return `Translation source Asset ${asset.assetId} was not found`;
        const tokenIds = new Set();
        for (const segment of asset.segments) {
            for (const token of segment.tokens) {
                if (tokenIds.has(token.id))
                    return `Duplicate translation token ${token.id}`;
                tokenIds.add(token.id);
                if (!validRange(token.start, token.end) ||
                    token.start < segment.start ||
                    token.end > segment.end)
                    return `Translation token ${token.id} has an invalid time range`;
            }
        }
    }
    return null;
}
function validateCaptionResourceIntegrity(project) {
    const captionItemIds = new Set();
    const captionAssetIds = new Set();
    const captionTrackIds = new Set();
    const captionCardIds = new Set();
    const captionTokenIds = new Set();
    const captionStyleRangeIds = new Set();
    for (const timeline of Object.values(project.timelines)) {
        const captions = timeline.captions;
        if (!captions)
            continue;
        if (captionItemIds.has(captions.id) || timeline.items[captions.id]) {
            return `Duplicate captions item ${captions.id}`;
        }
        captionItemIds.add(captions.id);
        if (captionAssetIds.has(captions.assetId)) {
            return `Duplicate captions Asset ${captions.assetId}`;
        }
        captionAssetIds.add(captions.assetId);
        if (project.assets[captions.assetId]?.type !== "captions") {
            return `Captions Asset ${captions.assetId} was not found`;
        }
        if (!captions.captionModel) {
            return `Captions item ${captions.id} has no caption model`;
        }
        let templateError = null;
        const processingTracks = new Set([...timeline.videoTracks, ...timeline.audioTracks].map((track) => track.id));
        if (captions.mask) {
            const error = validateMaskControl(captions.mask, undefined, "captions");
            if (error)
                return `Captions ${captions.id}: ${error}`;
            const tracksError = validateProcessingTracks({
                id: captions.id,
                type: "mask",
                capabilities: resolveMaskCapabilities(captions.mask),
            }, processingTracks);
            if (tracksError)
                return tracksError;
        }
        mapCaptionTemplates(captions, (template) => {
            for (const capability of template.capabilities ?? []) {
                if (capability.trackId != null &&
                    !processingTracks.has(capability.trackId))
                    templateError = `Caption template ${template.path} references missing processing Track ${capability.trackId}`;
            }
            return template;
        });
        if (templateError)
            return templateError;
        const { captionModel, ...storedCaptions } = captions;
        const itemResult = storedCaptionsItemSchema.safeParse({
            ...storedCaptions,
            captionModelPath: `captions/${captions.id}.json`,
        });
        if (!itemResult.success) {
            return schemaError(`Captions item ${captions.id} cannot be persisted by Flux`, itemResult.error.issues[0]);
        }
        const modelResult = validateStoredEncoding(storedCaptionModelSchema, captionModel);
        if (!modelResult.success) {
            return schemaError(`Captions item ${captions.id} model cannot be persisted by Flux`, modelResult.error.issues[0]);
        }
        for (const track of captions.captionModel.tracks) {
            if (captionTrackIds.has(track.id)) {
                return `Duplicate caption Track ${track.id}`;
            }
            captionTrackIds.add(track.id);
            for (const card of track.cards) {
                if (captionCardIds.has(card.id))
                    return `Duplicate caption card ${card.id}`;
                captionCardIds.add(card.id);
                if (!validRange(card.start, card.end)) {
                    return `Caption card ${card.id} has an invalid time range`;
                }
                const captionLines = createCaptionTextStyleLines(card.tokens);
                for (const token of card.tokens) {
                    if (captionTokenIds.has(token.id)) {
                        return `Duplicate caption token ${token.id}`;
                    }
                    captionTokenIds.add(token.id);
                    if (!Number.isSafeInteger(token.start) ||
                        !Number.isSafeInteger(token.end) ||
                        token.end < token.start) {
                        return `Caption token ${token.id} has an invalid time range`;
                    }
                }
                for (const range of card.textStyleRanges ?? []) {
                    if (captionStyleRangeIds.has(range.id)) {
                        return `Duplicate caption style range ${range.id}`;
                    }
                    captionStyleRangeIds.add(range.id);
                    if (!Number.isSafeInteger(range.startOffset) ||
                        !Number.isSafeInteger(range.endOffset) ||
                        range.startOffset < 0 ||
                        range.endOffset < range.startOffset) {
                        return `Caption style range ${range.id} has invalid offsets`;
                    }
                    if (!range.selectedText ||
                        !isCaptionTextStyleRangeResolved(range, captionLines)) {
                        return `Caption style range ${range.id} cannot be resolved against Card ${card.id}`;
                    }
                }
            }
        }
    }
    return null;
}
function validateProcessingTracks(effect, trackIds) {
    for (const configuration of effect.capabilities ?? []) {
        if (configuration?.trackId != null && !trackIds.has(configuration.trackId))
            return `${effect.type === "pixel-effect" ? "Pixel effect" : "Motion Graphic"} ${effect.id} references missing ${configuration.id} processing Track ${configuration.trackId}`;
    }
    return null;
}
function schemaError(owner, issue) {
    if (!issue)
        return owner;
    const path = issue.path.length > 0 ? ` at ${issue.path.join(".")}` : "";
    return `${owner}${path}: ${issue.message}`;
}
function validRange(start, end) {
    return (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end >= start);
}
function validateStoredEncoding(schema, value) {
    return schema.safeEncode(value);
}
