import { isPixelItem } from "./timeline/item-type-guards.js";
/** References stay within one Timeline and address an Item's inline Mask. */
export function maskReferenceGraphError(timeline) {
    const dependencies = new Map();
    const add = (owner, mask) => {
        for (const tool of mask?.nodes ?? []) {
            if (tool.kind !== "reference")
                continue;
            if (!owner)
                return "Mask references require an Item target";
            const id = tool.parameters.itemId;
            const source = timeline.captions?.id === id ? timeline.captions : timeline.items[id];
            if (!source ||
                (source.type !== "captions" && !isPixelItem(source)) ||
                !source.mask)
                return `Mask ${owner} references missing Item Mask ${id}`;
            if (id === owner)
                return `Mask ${owner} cannot reference itself`;
            const edges = dependencies.get(owner) ?? new Set();
            edges.add(id);
            dependencies.set(owner, edges);
        }
        return null;
    };
    for (const item of Object.values(timeline.items)) {
        if (!isPixelItem(item))
            continue;
        const error = add(item.id, item.mask);
        if (error)
            return error;
        for (const correction of item.colorGrade?.corrections ?? []) {
            const error = add(item.id, correction.mask);
            if (error)
                return error;
        }
    }
    const captionsError = add(timeline.captions?.id, timeline.captions?.mask);
    if (captionsError)
        return captionsError;
    for (const effect of timeline.pixelEffects) {
        const error = add(effect.target.kind === "item" ? effect.target.itemId : undefined, effect.mask);
        if (error)
            return error;
    }
    const visited = new Set();
    const visiting = new Set();
    const visit = (id) => {
        if (visiting.has(id))
            return `Mask references contain a cycle at ${id}`;
        if (visited.has(id))
            return null;
        visiting.add(id);
        for (const source of dependencies.get(id) ?? []) {
            const error = visit(source);
            if (error)
                return error;
        }
        visiting.delete(id);
        visited.add(id);
        return null;
    };
    for (const id of dependencies.keys()) {
        const error = visit(id);
        if (error)
            return error;
    }
    return null;
}
