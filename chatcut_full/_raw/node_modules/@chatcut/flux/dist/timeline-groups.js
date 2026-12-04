import { timelineGroups, timelineRelationIdentityError, } from "./timeline-relation-records.js";
const memberKey = (member) => `${member.kind}:${member.id}`;
/**
 * Validates the persisted structural forest against canonical item placement.
 * Media links have an independent membership graph.
 */
export function timelineGroupGraphError(groups, items, tracks) {
    const built = buildGroupIndex(groups);
    if (typeof built === "string")
        return built;
    const cycle = groupCycleError(groups, built);
    if (cycle)
        return cycle;
    for (const item of items.keys()) {
        if (built.byId.has(item)) {
            return `Group ${item} conflicts with an item identity`;
        }
    }
    for (const group of groups) {
        for (const member of group.members) {
            if (member.kind === "group")
                continue;
            const item = items.get(member.id);
            if (!item) {
                return `Group ${group.id} references missing item ${member.id}`;
            }
            if (!tracks.has(item.trackId)) {
                return `Item ${member.id} references missing track ${item.trackId}`;
            }
        }
    }
    return null;
}
export function memoryTimelineGroupGraphError(timeline) {
    const identityError = timelineRelationIdentityError(timeline);
    if (identityError)
        return identityError;
    if (!timelineGroups(timeline))
        return null;
    const tracks = new Map();
    const items = new Map(Object.keys(timeline.items).map((itemId) => [itemId, { trackId: "" }]));
    for (const track of [...timeline.videoTracks, ...timeline.audioTracks]) {
        tracks.set(track.id, { kind: track.type });
        for (const itemId of track.items) {
            if (timeline.items[itemId] && !items.get(itemId)?.trackId) {
                items.set(itemId, { trackId: track.id });
            }
        }
    }
    const error = timelineGroupGraphError(timelineGroups(timeline), items, tracks);
    if (error)
        return error;
    return null;
}
export function cloneTimelineGroups(groups) {
    return groups?.map((group) => ({
        ...group,
        members: group.members.map((member) => ({ ...member })),
    }));
}
export function timelineGroupsEqual(left, right) {
    if (left === right)
        return true;
    if (!left || !right || left.length !== right.length)
        return false;
    return left.every((group, index) => {
        const candidate = right[index];
        return (candidate !== undefined &&
            group.id === candidate.id &&
            group.kind === candidate.kind &&
            group.members.length === candidate.members.length &&
            group.members.every((member, memberIndex) => {
                const candidateMember = candidate.members[memberIndex];
                return (candidateMember !== undefined &&
                    member.id === candidateMember.id &&
                    member.kind === candidateMember.kind);
            }));
    });
}
function buildGroupIndex(groups) {
    const byId = new Map();
    for (const group of groups) {
        if (!group.id)
            return "Group identity cannot be empty";
        if (group.kind !== "group")
            return `Group ${group.id} must be a manual group`;
        if (byId.has(group.id))
            return `Duplicate group identity ${group.id}`;
        if (group.members.length < 2) {
            return `Group ${group.id} must contain at least two members`;
        }
        byId.set(group.id, group);
    }
    const parentByMember = new Map();
    for (const group of groups) {
        const direct = new Set();
        for (const member of group.members) {
            if (!member.id) {
                return `Group ${group.id} contains an empty member identity`;
            }
            const key = memberKey(member);
            if (direct.has(key)) {
                return `Group ${group.id} contains duplicate member ${member.id}`;
            }
            direct.add(key);
            if (member.kind === "group" && !byId.has(member.id)) {
                return `Group ${group.id} references missing group ${member.id}`;
            }
            const parent = parentByMember.get(key);
            if (parent) {
                return `${member.kind} ${member.id} belongs to both ${parent} and ${group.id}`;
            }
            parentByMember.set(key, group.id);
        }
    }
    return { byId, parentByMember };
}
function groupCycleError(groups, index) {
    const visited = new Set();
    const active = new Set();
    const visit = (groupId) => {
        if (active.has(groupId))
            return `Group cycle includes ${groupId}`;
        if (visited.has(groupId))
            return null;
        active.add(groupId);
        const group = index.byId.get(groupId);
        for (const member of group.members) {
            if (member.kind !== "group")
                continue;
            const error = visit(member.id);
            if (error)
                return error;
        }
        active.delete(groupId);
        visited.add(groupId);
        return null;
    };
    for (const group of groups) {
        const error = visit(group.id);
        if (error)
            return error;
    }
    return null;
}
/** Project item membership through a nested group, collapsing empty/singleton groups. */
export function projectTimelineGroups(groups, projectItem, projectGroupId = (id) => id) {
    const index = buildGroupIndex(groups);
    if (typeof index === "string")
        throw new TypeError(index);
    const cycle = groupCycleError(groups, index);
    if (cycle)
        throw new TypeError(cycle);
    const byId = index.byId;
    const children = new Set(groups.flatMap((group) => group.members
        .filter((member) => member.kind === "group")
        .map((member) => member.id)));
    const result = [];
    const active = new Set();
    const visit = (id, rootId) => {
        if (active.has(id))
            throw new TypeError(`Group cycle includes ${id}`);
        const group = byId.get(id);
        if (!group)
            throw new TypeError(`Missing group ${id}`);
        active.add(id);
        const members = group.members.flatMap((member) => member.kind === "group"
            ? visit(member.id, rootId)
            : projectItem(member.id, rootId).map((itemId) => ({
                kind: "item",
                id: itemId,
            })));
        active.delete(id);
        if (members.length < 2)
            return members;
        const projectedId = projectGroupId(id);
        result.push({ ...group, id: projectedId, members });
        return [{ kind: "group", id: projectedId }];
    };
    for (const group of groups)
        if (!children.has(group.id))
            visit(group.id, group.id);
    return result;
}
