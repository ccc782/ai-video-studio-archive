import { memoryTimelineGroupGraphError } from "../timeline-groups.js";
import { timelineRelationsEqual } from "../timeline-relation-records.js";
import { memoryTimelineClipLinkGraphError } from "../timeline-clip-links.js";
import { memoryTimelineConnectionGraphError } from "../timeline-connections.js";
import { normalizeMemoryTimelineCaptions } from "../captions/caption-track-model.js";
import { sameValues } from "./sequence-equality.js";
/** Compare model values before serialization, including optional-field presence. */
export function sameTimelineValue(left, right) {
    if (left === right)
        return true;
    if (left === null || right === null)
        return false;
    if (typeof left !== "object" || typeof right !== "object")
        return false;
    if (Array.isArray(left) !== Array.isArray(right))
        return false;
    if (Array.isArray(left) && Array.isArray(right)) {
        return (left.length === right.length &&
            left.every((value, index) => sameTimelineValue(value, right[index])));
    }
    const a = left;
    const b = right;
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length)
        return false;
    for (const key of keys)
        if (!Object.hasOwn(b, key) || !sameTimelineValue(a[key], b[key]))
            return false;
    return true;
}
/** Return the changes that should count toward one Timeline history entry. */
function meaningfulTimelineChangeEntries(timelineChange) {
    const changes = timelineChange.changes.filter((change) => !("before" in change &&
        "after" in change &&
        sameTimelineValue(change.before, change.after)));
    return changes.length === timelineChange.changes.length
        ? timelineChange.changes
        : changes;
}
/** Patches must describe the complete transaction from before to after. */
export function createTimelinePatchChange(before, after, patches) {
    if (!Array.isArray(patches))
        throw new TypeError("Timeline updates require transaction patches");
    return {
        before,
        after,
        projectId: before.projectId,
        timelineId: before.id,
        changes: timelinePatchEntries(before, after, patches),
    };
}
function timelinePatchEntries(before, after, patches) {
    const statePatch = {
        id: before.id,
        opcode: "STATE.PATCH",
        patches,
    };
    const changes = [];
    const itemPatches = [];
    const visited = new Set();
    for (const patch of patches) {
        const [collection, index] = patch.path;
        if (collection === "items" || collection === "captions") {
            itemPatches.push(patch);
            continue;
        }
        const key = `${collection}/${index}`;
        if (visited.has(key))
            continue;
        visited.add(key);
        switch (collection) {
            case "audioTracks":
            case "videoTracks": {
                if (typeof index !== "number")
                    return [statePatch];
                const previous = before[collection][index];
                const next = after[collection][index];
                if (!previous || !next || previous.id !== next.id)
                    return [statePatch];
                changes.push({
                    opcode: "TRACK.UPDATE",
                    id: next.id,
                    before: { track: previous, index },
                    after: { track: next, index },
                });
                break;
            }
            case "audioEffects":
            case "pixelEffects": {
                if (typeof index !== "number")
                    return [statePatch];
                const previous = before[collection][index];
                const next = after[collection][index];
                if (!previous || !next || previous.id !== next.id)
                    return [statePatch];
                const kind = collection === "audioEffects" ? "audio" : "pixel";
                changes.push({
                    opcode: "EFFECT.UPDATE",
                    id: next.id,
                    before: { effect: previous, index, kind },
                    after: { effect: next, index, kind },
                });
                break;
            }
            case "audioTransitions":
            case "pixelTransitions": {
                if (typeof index !== "number")
                    return [statePatch];
                const previous = before[collection][index];
                const next = after[collection][index];
                if (!previous || !next || previous.id !== next.id)
                    return [statePatch];
                const kind = collection === "audioTransitions" ? "audio" : "pixel";
                changes.push({
                    opcode: "TRANSITION.UPDATE",
                    id: next.id,
                    before: { transition: previous, index, kind },
                    after: { transition: next, index, kind },
                });
                break;
            }
            case "compositionWidth":
            case "compositionHeight":
            case "primaryTrackId":
            case "name":
            case "hidden":
            case "order":
            case "originalAspectRatio":
                if (!visited.has("settings")) {
                    visited.add("settings");
                    changes.push({
                        opcode: "TIMELINE.UPDATE",
                        id: before.id,
                        before: getTimelineSettings(before),
                        after: getTimelineSettings(after),
                    });
                }
                break;
            case "relations":
                changes.push({
                    opcode: "RELATIONS.UPDATE",
                    id: before.id,
                    before: before.relations,
                    after: after.relations,
                });
                break;
            case "markers":
                changes.push({
                    opcode: "MARKERS.UPDATE",
                    id: before.id,
                    before: before.markers,
                    after: after.markers,
                });
                break;
            default:
                return [statePatch];
        }
    }
    if (itemPatches.length)
        changes.push({ ...statePatch, patches: itemPatches });
    return changes;
}
export function createTimelineChange(before, after) {
    if (before.captionTracks || after.captionTracks)
        after = normalizeMemoryTimelineCaptions(after, before);
    return timelineChangeFromEntries(before, after, collectTimelineChangeEntries(before.captionTracks || after.captionTracks
        ? normalizeMemoryTimelineCaptions(before)
        : before, after));
}
function collectTimelineChangeEntries(before, after) {
    const changes = [];
    if (before.captionTracks || after.captionTracks) {
        if (before.captionTracks !== after.captionTracks ||
            before.captionSettings !== after.captionSettings)
            changes.push({
                after: {
                    captionTracks: after.captionTracks,
                    captionSettings: after.captionSettings,
                },
                before: {
                    captionTracks: before.captionTracks,
                    captionSettings: before.captionSettings,
                },
                id: before.id,
                opcode: "CAPTION_TRACKS.UPDATE",
            });
    }
    else if (before.captions !== after.captions) {
        changes.push({
            after: after.captions,
            before: before.captions,
            id: before.id,
            opcode: "CAPTIONS.UPDATE",
        });
    }
    if (!timelineRelationsEqual(before.relations, after.relations)) {
        changes.push({
            after: after.relations,
            before: before.relations,
            id: before.id,
            opcode: "RELATIONS.UPDATE",
        });
    }
    const beforeSettings = getTimelineSettings(before);
    const afterSettings = getTimelineSettings(after);
    if (!shallowEqual(beforeSettings, afterSettings)) {
        changes.push({
            after: afterSettings,
            before: beforeSettings,
            id: before.id,
            opcode: "TIMELINE.UPDATE",
        });
    }
    appendRecordChanges(changes, before.items, after.items);
    appendEffectChanges(changes, "audio", before.audioEffects, after.audioEffects);
    appendEffectChanges(changes, "pixel", before.pixelEffects, after.pixelEffects);
    appendTrackChanges(changes, before.audioTracks, after.audioTracks);
    appendTrackChanges(changes, before.videoTracks, after.videoTracks);
    appendTransitionChanges(changes, "audio", before.audioTransitions, after.audioTransitions);
    appendTransitionChanges(changes, "pixel", before.pixelTransitions, after.pixelTransitions);
    if (!sameValues(before.markers, after.markers)) {
        changes.push({
            after: after.markers,
            before: before.markers,
            id: before.id,
            opcode: "MARKERS.UPDATE",
        });
    }
    return changes;
}
function timelineChangeFromEntries(before, after, changes) {
    assertSameTimeline(before, after);
    assertValidTimelineGroups(before);
    assertValidTimelineGroups(after);
    const timelineChange = {
        after,
        before,
        changes,
        projectId: before.projectId,
        timelineId: before.id,
    };
    const meaningfulChanges = meaningfulTimelineChangeEntries(timelineChange);
    return {
        ...timelineChange,
        after: meaningfulChanges.length === 0 ? before : after,
        changes: meaningfulChanges,
    };
}
function appendRecordChanges(changes, before, after) {
    for (const [id, item] of Object.entries(before)) {
        const next = after[id];
        if (!next) {
            changes.push({ before: item, id, opcode: "ITEM.DELETE" });
        }
        else if (item !== next) {
            changes.push({ after: next, before: item, id, opcode: "ITEM.UPDATE" });
        }
    }
    for (const [id, item] of Object.entries(after)) {
        if (!before[id])
            changes.push({ after: item, id, opcode: "ITEM.INSERT" });
    }
}
function appendEffectChanges(changes, kind, before, after) {
    appendArrayChanges(changes, before, after, {
        delete: (effect, index) => ({
            before: { effect, index, kind },
            id: effect.id,
            opcode: "EFFECT.DELETE",
        }),
        insert: (effect, index) => ({
            after: { effect, index, kind },
            id: effect.id,
            opcode: "EFFECT.INSERT",
        }),
        update: (previous, previousIndex, effect, index) => ({
            after: { effect, index, kind },
            before: { effect: previous, index: previousIndex, kind },
            id: effect.id,
            opcode: "EFFECT.UPDATE",
        }),
    });
}
function appendTrackChanges(changes, before, after) {
    appendArrayChanges(changes, before, after, {
        delete: (track, index) => ({
            before: { index, track },
            id: track.id,
            opcode: "TRACK.DELETE",
        }),
        insert: (track, index) => ({
            after: { index, track },
            id: track.id,
            opcode: "TRACK.INSERT",
        }),
        update: (previous, previousIndex, track, index) => ({
            after: { index, track },
            before: { index: previousIndex, track: previous },
            id: track.id,
            opcode: "TRACK.UPDATE",
        }),
    });
}
function appendTransitionChanges(changes, kind, before, after) {
    appendArrayChanges(changes, before, after, {
        delete: (transition, index) => ({
            before: { index, kind, transition },
            id: transition.id,
            opcode: "TRANSITION.DELETE",
        }),
        insert: (transition, index) => ({
            after: { index, kind, transition },
            id: transition.id,
            opcode: "TRANSITION.INSERT",
        }),
        update: (previous, previousIndex, transition, index) => ({
            after: { index, kind, transition },
            before: { index: previousIndex, kind, transition: previous },
            id: transition.id,
            opcode: "TRANSITION.UPDATE",
        }),
    });
}
function appendArrayChanges(changes, before, after, create) {
    const beforeById = new Map(before.map((value, index) => [value.id, { index, value }]));
    const afterById = new Map(after.map((value, index) => [value.id, { index, value }]));
    for (let index = before.length - 1; index >= 0; index -= 1) {
        const value = before[index];
        if (!afterById.has(value.id))
            changes.push(create.delete(value, index));
    }
    const currentIds = before
        .filter((value) => afterById.has(value.id))
        .map((value) => value.id);
    const currentIndices = new Map(currentIds.map((id, index) => [id, index]));
    for (let index = 0; index < after.length; index += 1) {
        const value = after[index];
        const previous = beforeById.get(value.id);
        const currentIndex = currentIndices.get(value.id);
        if (!previous) {
            changes.push(create.insert(value, index));
            currentIds.splice(index, 0, value.id);
        }
        else {
            if (currentIndex === undefined)
                throw new TypeError("Timeline array entry disappeared during diff");
            if (previous.value !== value || currentIndex !== index)
                changes.push(create.update(previous.value, currentIndex, value, index));
            if (currentIndex === index)
                continue;
            currentIds.splice(currentIndex, 1);
            currentIds.splice(index, 0, value.id);
        }
        const end = currentIndex ?? currentIds.length - 1;
        for (let position = index; position <= end; position += 1)
            currentIndices.set(currentIds[position], position);
    }
}
function getTimelineSettings(timeline) {
    return {
        compositionHeight: timeline.compositionHeight,
        compositionWidth: timeline.compositionWidth,
        hidden: timeline.hidden,
        name: timeline.name,
        order: timeline.order,
        originalAspectRatio: timeline.originalAspectRatio,
        primaryTrackId: timeline.primaryTrackId,
    };
}
function shallowEqual(before, after) {
    const keys = Object.keys(before);
    return (keys.length === Object.keys(after).length &&
        keys.every((key) => Object.is(before[key], after[key])));
}
function assertValidTimelineGroups(timeline) {
    const error = memoryTimelineGroupGraphError(timeline) ??
        memoryTimelineClipLinkGraphError(timeline) ??
        memoryTimelineConnectionGraphError(timeline);
    if (error) {
        throw new TypeError(`Timeline ${timeline.id} has invalid relationships: ${error}`);
    }
}
function assertSameTimeline(before, after) {
    if (before.id !== after.id ||
        before.projectId !== after.projectId ||
        before.type !== after.type) {
        throw new TypeError("Memory Timeline state transition changed Timeline identity");
    }
}
