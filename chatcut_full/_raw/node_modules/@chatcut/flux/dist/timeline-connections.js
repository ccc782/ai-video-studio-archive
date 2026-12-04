import { add } from "./time.js";
import { timelineConnections, timelineRelationIdentityError, } from "./timeline-relation-records.js";
export function timelineConnectionGraphError(connections, items) {
    const parentByChild = new Map();
    for (const connection of connections) {
        const parent = items.get(connection.parentItemId);
        const child = items.get(connection.childItemId);
        if (!parent || !child)
            return `Connection ${connection.id} needs two placed Items`;
        if (connection.parentItemId === connection.childItemId)
            return `Connection ${connection.id} cannot connect an Item to itself`;
        if (!validOffset(connection.parentOffsetFrames, parent.durationFrames) ||
            !validOffset(connection.childOffsetFrames, child.durationFrames))
            return `Connection ${connection.id} has an invalid local frame offset`;
        if (add(parent.startFrame, connection.parentOffsetFrames) !==
            add(child.startFrame, connection.childOffsetFrames))
            return `Connection ${connection.id} points to different Timeline frames`;
        const existingParent = parentByChild.get(connection.childItemId);
        if (existingParent)
            return `Item ${connection.childItemId} has connection parents ${existingParent} and ${connection.parentItemId}`;
        parentByChild.set(connection.childItemId, connection.parentItemId);
    }
    for (const childId of parentByChild.keys()) {
        const visited = new Set();
        let current = childId;
        while (current !== undefined) {
            if (visited.has(current))
                return `Connection ancestry contains a cycle at ${current}`;
            visited.add(current);
            current = parentByChild.get(current);
        }
    }
    return null;
}
export function memoryTimelineConnectionGraphError(timeline) {
    const identityError = timelineRelationIdentityError(timeline);
    if (identityError)
        return identityError;
    const connections = timelineConnections(timeline);
    if (!connections?.length)
        return null;
    const items = new Map();
    for (const track of [...timeline.videoTracks, ...timeline.audioTracks]) {
        for (const itemId of track.items) {
            const item = timeline.items[itemId];
            if (item && !items.has(itemId))
                items.set(itemId, item);
        }
    }
    return timelineConnectionGraphError(connections, items);
}
function validOffset(offset, duration) {
    return Number.isSafeInteger(offset) && offset >= 0 && offset < duration;
}
