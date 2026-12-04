import { timelineClipLinks } from "./timeline-relation-records.js";
/** A media association carries membership, never an inferred source alignment. */
export function timelineClipLinkGraphError(links, items, tracks) {
    const ids = new Set();
    const owners = new Map();
    for (const link of links) {
        if (!link.id)
            return "Clip link identity cannot be empty";
        if (ids.has(link.id))
            return `Duplicate clip link identity ${link.id}`;
        ids.add(link.id);
        if (link.itemIds.length < 2)
            return `Clip link ${link.id} must contain at least two items`;
        for (const itemId of link.itemIds) {
            const owner = owners.get(itemId);
            if (owner)
                return `Item ${itemId} belongs to both clip links ${owner} and ${link.id}`;
            owners.set(itemId, link.id);
            const item = items.get(itemId);
            if (!item)
                return `Clip link ${link.id} references missing item ${itemId}`;
            if (item.type !== "audio" && item.type !== "video")
                return `Clip link ${link.id} contains non-media item ${itemId}`;
            const track = tracks.get(item.trackId);
            if (!track || track.kind !== item.type)
                return `Linked item ${itemId} needs a placed ${item.type} track`;
        }
    }
    return null;
}
export function memoryTimelineClipLinkGraphError(timeline) {
    if (!timelineClipLinks(timeline)?.length)
        return null;
    const items = new Map(Object.values(timeline.items).map((item) => [
        item.id,
        { type: item.type, trackId: "" },
    ]));
    const tracks = new Map();
    for (const track of [...timeline.videoTracks, ...timeline.audioTracks]) {
        tracks.set(track.id, { kind: track.type });
        for (const id of track.items) {
            const item = items.get(id);
            if (item && !item.trackId)
                items.set(id, { ...item, trackId: track.id });
        }
    }
    return timelineClipLinkGraphError(timelineClipLinks(timeline), items, tracks);
}
export function cloneTimelineClipLinks(links) {
    return links?.map((link) => ({ ...link, itemIds: [...link.itemIds] }));
}
export function timelineClipLinksEqual(left, right) {
    if (left === right)
        return true;
    if ((left?.length ?? 0) !== (right?.length ?? 0))
        return false;
    return (left ?? []).every((link, index) => {
        const other = right[index];
        return (link.id === other.id &&
            link.itemIds.length === other.itemIds.length &&
            link.itemIds.every((id, itemIndex) => id === other.itemIds[itemIndex]));
    });
}
/** Single-part deletion retains a multi-part link until fewer than two remain. */
export function pruneTimelineClipLinks(links, removedItemIds) {
    if (!links?.length || !removedItemIds.length)
        return links;
    const removed = new Set(removedItemIds);
    if (!links.some((link) => link.itemIds.some((id) => removed.has(id))))
        return links;
    return links.flatMap((link) => {
        const itemIds = link.itemIds.filter((id) => !removed.has(id));
        return itemIds.length < 2
            ? []
            : [itemIds.length === link.itemIds.length ? link : { ...link, itemIds }];
    });
}
export function duplicateTimelineClipLinksForItems(timeline, copiedIds, newLinkId = () => crypto.randomUUID()) {
    return (timelineClipLinks(timeline) ?? []).flatMap((link) => {
        const itemIds = link.itemIds.flatMap((id) => {
            const copied = copiedIds.get(id);
            return copied ? [copied] : [];
        });
        return itemIds.length < 2
            ? []
            : [{ kind: "media-link", id: newLinkId(link.id), itemIds }];
    });
}
/** Partition actual split/deleted occurrences into independent surviving media links. */
export function partitionSplitTimelineClipLinks(links, items, piecesByItem, boundaries, newId) {
    if (!links?.length || !piecesByItem.size)
        return links;
    const cuts = [...new Set(boundaries)].sort((a, b) => a - b);
    return links.flatMap((link) => {
        if (!link.itemIds.some((id) => piecesByItem.has(id)))
            return [link];
        let parts = [
            {
                ...link,
                itemIds: link.itemIds
                    .flatMap((id) => [...(piecesByItem.get(id) ?? [id])])
                    .filter((id) => items[id]),
            },
        ];
        for (const frame of cuts) {
            parts = parts.flatMap((part) => {
                const left = part.itemIds.filter((id) => items[id].startFrame < frame);
                const right = part.itemIds.filter((id) => items[id].startFrame >= frame);
                if (!left.length || !right.length)
                    return [part];
                return [
                    { ...part, itemIds: left },
                    {
                        kind: "media-link",
                        id: newId(`link:${link.id}:${frame}`),
                        itemIds: right,
                    },
                ];
            });
        }
        return parts.filter((part) => part.itemIds.length >= 2);
    });
}
