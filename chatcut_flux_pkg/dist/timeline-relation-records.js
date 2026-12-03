export function timelineGroups(owner) {
    return owner.relations?.filter((relation) => relation.kind === "group");
}
export function timelineClipLinks(owner) {
    return owner.relations?.filter((relation) => relation.kind === "media-link");
}
export function timelineConnections(owner) {
    return owner.relations?.filter((relation) => relation.kind === "connection");
}
export function cloneTimelineRelations(relations) {
    return relations?.map((relation) => {
        switch (relation.kind) {
            case "group":
                return {
                    ...relation,
                    members: relation.members.map((member) => ({ ...member })),
                };
            case "media-link":
                return { ...relation, itemIds: [...relation.itemIds] };
            case "connection":
                return { ...relation };
        }
    });
}
export function replaceTimelineRelations(owner, kind, replacement) {
    if (!owner.relations && !replacement)
        return undefined;
    const remaining = replacement ?? [];
    let index = 0;
    const result = (owner.relations ?? []).flatMap((relation) => {
        if (relation.kind !== kind)
            return [relation];
        const next = remaining[index++];
        return next ? [next] : [];
    });
    return [...result, ...remaining.slice(index)];
}
export function timelineRelationsEqual(left, right) {
    if (left === right)
        return true;
    if ((left?.length ?? 0) !== (right?.length ?? 0))
        return false;
    return (left ?? []).every((value, index) => {
        const other = right[index];
        if (value.id !== other.id || value.kind !== other.kind)
            return false;
        if (value.kind === "media-link" && other.kind === "media-link")
            return (value.itemIds.length === other.itemIds.length &&
                value.itemIds.every((id, i) => id === other.itemIds[i]));
        if (value.kind === "group" && other.kind === "group")
            return (value.members.length === other.members.length &&
                value.members.every((member, i) => member.id === other.members[i].id &&
                    member.kind === other.members[i].kind));
        if (value.kind === "connection" && other.kind === "connection")
            return (value.parentItemId === other.parentItemId &&
                value.childItemId === other.childItemId &&
                value.parentOffsetFrames === other.parentOffsetFrames &&
                value.childOffsetFrames === other.childOffsetFrames);
        return false;
    });
}
export function timelineRelationIdentityError(owner) {
    const ids = new Set();
    for (const relation of owner.relations ?? []) {
        if (!relation.id)
            return "Timeline relation identity cannot be empty";
        if (relation.kind !== "group" &&
            relation.kind !== "media-link" &&
            relation.kind !== "connection")
            return "Unsupported timeline relation kind";
        if (ids.has(relation.id))
            return `Duplicate timeline relation identity ${relation.id}`;
        ids.add(relation.id);
    }
    return null;
}
