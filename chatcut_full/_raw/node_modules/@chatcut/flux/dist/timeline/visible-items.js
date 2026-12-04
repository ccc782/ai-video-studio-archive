function build(entries, start, end) {
    if (start === end)
        return;
    const middle = start + Math.floor((end - start) / 2);
    const entry = entries[middle];
    const left = build(entries, start, middle);
    const right = build(entries, middle + 1, end);
    return {
        entry,
        left,
        right,
        maxEndFrame: Math.max(entry.endFrame, left?.maxEndFrame ?? -Infinity, right?.maxEndFrame ?? -Infinity),
    };
}
/**
 * Geometry snapshot. Rebuild on model publication, including in-place edits.
 * Viewport changes reuse it; transient animation/drag geometry stays host-owned.
 * Results retain source paint order and include touching edges for handles.
 */
export function createTimelineItemVisibilityQuery(tracks, items) {
    const indices = new Map();
    for (const track of tracks) {
        const entries = [];
        for (const [order, id] of track.items.entries()) {
            const item = items[id];
            if (item)
                entries.push({
                    id,
                    order,
                    startFrame: item.startFrame,
                    endFrame: item.startFrame + item.durationFrames,
                });
        }
        const byId = new Map(entries.map((entry) => [entry.id, entry]));
        entries.sort((a, b) => a.startFrame - b.startFrame || a.order - b.order);
        indices.set(track.id, {
            root: build(entries, 0, entries.length),
            entries: byId,
            firstFrame: entries[0]?.startFrame ?? Infinity,
        });
    }
    return {
        getItemIdsInRange(input) {
            const { trackId, startFrame, endFrame, additionalItemIds } = input;
            const index = indices.get(trackId);
            if (!index || endFrame < startFrame)
                return [];
            if (startFrame <= index.firstFrame &&
                endFrame >= (index.root?.maxEndFrame ?? -Infinity))
                return [...index.entries.keys()];
            const found = new Map();
            function visit(node) {
                if (!node || node.maxEndFrame < startFrame)
                    return;
                visit(node.left);
                if (node.entry.startFrame > endFrame)
                    return;
                if (node.entry.endFrame >= startFrame)
                    found.set(node.entry.id, node.entry);
                visit(node.right);
            }
            visit(index.root);
            for (const id of additionalItemIds) {
                const entry = index.entries.get(id);
                if (entry)
                    found.set(id, entry);
            }
            return [...found.values()]
                .sort((a, b) => a.order - b.order)
                .map((entry) => entry.id);
        },
    };
}
