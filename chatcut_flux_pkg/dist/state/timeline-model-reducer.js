import { ITEM_APPEARANCE_KINDS } from "../appearance/item.js";
import { itemAppearanceSchema } from "../contracts/items-schema.js";
const PRESENTATION_PROPERTIES = new Set([
    "borderRadius",
    "blendingMode",
    "cropBottom",
    "cropLeft",
    "cropRight",
    "cropTop",
    "fadeInDuration",
    "fadeOutDuration",
    "height",
    "left",
    "opacity",
    "rotation",
    "top",
    "width",
]);
const CAPTION_GEOMETRY_PROPERTIES = new Set(["height", "left", "top", "width"]);
export function reduceTimelineModel(previous, request) {
    if (previous.id !== request.timelineId)
        return null;
    let next = {
        ...previous,
        ...(request.compositionHeight === undefined
            ? {}
            : { compositionHeight: request.compositionHeight }),
        ...(request.compositionWidth === undefined
            ? {}
            : { compositionWidth: request.compositionWidth }),
        revision: request.revision,
    };
    for (const operation of request.operations ?? []) {
        const updated = applyTimelineOperation(next, operation);
        if (!updated)
            return null;
        next = updated;
    }
    return next;
}
export function timelineModelContentEquals(left, right) {
    return timelineValueEquals({ ...left, revision: right.revision }, right);
}
function patchItemControl(model, operation) {
    if (operation.type !== "item.properties.set" ||
        operation.namespace !== "appearance")
        return null;
    for (const key of ["videoItems", "imageItems", "gifItems"]) {
        const item = model[key].find((item) => item.id === operation.itemId);
        if (!item)
            continue;
        const appearance = { ...item.appearance };
        for (const kind of ITEM_APPEARANCE_KINDS) {
            if (operation.unset?.includes(kind))
                delete appearance[kind];
            const value = operation.set?.[kind];
            if (value !== undefined) {
                const parsed = itemAppearanceSchema.safeParse(value);
                if (!parsed.success)
                    return null;
                appearance[kind] = parsed.data;
            }
        }
        return {
            ...model,
            [key]: model[key].map((entry) => entry.id === item.id ? { ...item, appearance } : entry),
        };
    }
    return null;
}
function applyTimelineOperation(model, operation) {
    if (operation.type === "clip.timing.set") {
        const updates = new Map(operation.items.map(({ itemId, ...timing }) => [itemId, timing]));
        const updateItems = (items) => items.map((item) => {
            const timing = updates.get(item.id);
            if (!timing)
                return item;
            updates.delete(item.id);
            return { ...item, ...timing };
        });
        const videoItems = updateItems(model.videoItems);
        const audioItems = updates.size
            ? updateItems(model.audioItems)
            : model.audioItems;
        if (updates.size)
            return null;
        return {
            ...model,
            videoItems,
            audioItems,
            duration: operation.timelineDuration,
            captionsItems: model.duration === operation.timelineDuration
                ? model.captionsItems
                : model.captionsItems.map((item) => ({
                    ...item,
                    duration: operation.timelineDuration,
                })),
        };
    }
    const itemControl = patchItemControl(model, operation);
    if (itemControl)
        return itemControl;
    if (operation.type === "captions.editing.set")
        return model;
    if (operation.type === "captions.model.set") {
        const captionsItems = patchCollection(model.captionsItems, operation.itemId, (item) => ({ ...item, captionModel: operation.model ?? undefined }));
        return captionsItems ? { ...model, captionsItems } : null;
    }
    if (operation.type === "captions.card.properties.set" ||
        operation.type === "captions.card.timing.set") {
        return patchCaptionCard(model, operation);
    }
    if (operation.type === "captions.item.properties.set") {
        return patchCaptionItem(model, operation);
    }
    if (operation.type === "captions.track.properties.set") {
        return patchCaptionTrack(model, operation);
    }
    if (operation.type === "text.editing.set")
        return model;
    if (operation.type === "motionGraphic.textEditing.set")
        return model;
    if (operation.type === "motionGraphic.previewOverrides.set")
        return model;
    if (operation.type === "track.properties.set")
        return patchTrack(model, operation);
    if (operation.type === "motionGraphic.attributeOverrides.set") {
        const motionGraphicItems = patchCollection(model.motionGraphicItems, operation.itemId, (item) => ({
            ...item,
            attributeOverrides: operation.attributeOverrides,
        }));
        return motionGraphicItems ? { ...model, motionGraphicItems } : null;
    }
    if (operation.type === "pixelEffect.textEditing.set")
        return model;
    if (operation.type === "pixelEffects.maskEditing.set")
        return model;
    if (operation.type === "pixelEffect.elementOverrides.set") {
        const pixelEffectItems = patchCollection(model.pixelEffectItems, operation.itemId, (item) => ({ ...item, elementOverrides: operation.elementOverrides }));
        return pixelEffectItems ? { ...model, pixelEffectItems } : null;
    }
    if (operation.type === "animation.track.set") {
        const patch = (item) => {
            const tracks = { ...item.animation?.tracks };
            if (operation.track) {
                Object.defineProperty(tracks, operation.path, {
                    value: operation.track,
                    enumerable: true,
                    configurable: true,
                    writable: true,
                });
            }
            else
                delete tracks[operation.path];
            return {
                ...item,
                animation: Object.keys(tracks).length ? { tracks } : undefined,
            };
        };
        for (const key of [
            "audioItems",
            "gifItems",
            "imageItems",
            "motionGraphicItems",
            "solidItems",
            "svgItems",
            "textItems",
            "timelineItems",
            "videoItems",
            "pixelEffectItems",
            "pixelTransitionItems",
        ]) {
            const collection = model[key];
            const updated = patchCollection(collection, operation.itemId, patch);
            if (updated)
                return { ...model, [key]: updated };
        }
        return null;
    }
    if (operation.namespace === "colorGrade") {
        for (const key of [
            "videoItems",
            "imageItems",
            "gifItems",
            "motionGraphicItems",
            "solidItems",
            "svgItems",
            "textItems",
            "timelineItems",
        ]) {
            const collection = model[key];
            if (!collection.some((item) => item.id === operation.itemId))
                continue;
            return {
                ...model,
                [key]: collection.map((item) => item.id === operation.itemId
                    ? {
                        ...item,
                        colorGrade: {
                            ...applyColorGradePatch(item.colorGrade ?? { enabled: true, corrections: [] }, operation),
                            enabled: item.colorGrade?.enabled ?? true,
                        },
                    }
                    : item),
            };
        }
        return null;
    }
    switch (operation.namespace) {
        case "audioEffect.props": {
            const audioEffectItems = patchCollection(model.audioEffectItems, operation.itemId, (item) => ({
                ...item,
                propertyOverrides: applyPropertyPatch(asPropertyOverrides(item.propertyOverrides), operation),
            }));
            return audioEffectItems ? { ...model, audioEffectItems } : null;
        }
        case "audioTransition.props": {
            const audioTransitionItems = patchCollection(model.audioTransitionItems, operation.itemId, (item) => ({
                ...item,
                propertyOverrides: applyPropertyPatch(asPropertyOverrides(item.propertyOverrides), operation),
            }));
            return audioTransitionItems ? { ...model, audioTransitionItems } : null;
        }
        case "pixelEffect.props": {
            const pixelEffectItems = patchCollection(model.pixelEffectItems, operation.itemId, (item) => ({
                ...item,
                propertyOverrides: applyPropertyPatch(asPropertyOverrides(item.propertyOverrides), operation),
            }));
            return pixelEffectItems ? { ...model, pixelEffectItems } : null;
        }
        case "motionGraphic.props": {
            const motionGraphicItems = patchCollection(model.motionGraphicItems, operation.itemId, (item) => ({
                ...item,
                propertyOverrides: applyPropertyPatch(asPropertyOverrides(item.propertyOverrides), operation),
            }));
            return motionGraphicItems ? { ...model, motionGraphicItems } : null;
        }
        case "presentation":
            return patchPresentationItem(model, operation);
        case "solid.props": {
            const solidItems = patchCollection(model.solidItems, operation.itemId, (item) => applyPropertyPatch(item, operation));
            return solidItems ? { ...model, solidItems } : null;
        }
        case "text.props": {
            const textItems = patchCollection(model.textItems, operation.itemId, (item) => applyPropertyPatch(item, operation));
            return textItems ? { ...model, textItems } : null;
        }
        case "pixelTransition.props": {
            const pixelTransitionItems = patchCollection(model.pixelTransitionItems, operation.itemId, (item) => ({
                ...item,
                propertyOverrides: applyPropertyPatch(asPropertyOverrides(item.propertyOverrides), operation),
            }));
            return pixelTransitionItems ? { ...model, pixelTransitionItems } : null;
        }
    }
    return null;
}
function patchCaptionItem(model, operation) {
    const captionsItems = patchCollection(model.captionsItems, operation.itemId, (item) => applyPropertyPatch(item, operation));
    return captionsItems ? { ...model, captionsItems } : null;
}
function patchCaptionTrack(model, operation) {
    const captionsItems = patchCollection(model.captionsItems, operation.itemId, (item) => {
        if (!item.captionModel)
            return item;
        const trackIndex = item.captionModel.tracks.findIndex((track) => track.id === operation.trackId);
        if (trackIndex < 0)
            return item;
        const tracks = [...item.captionModel.tracks];
        const track = tracks[trackIndex];
        tracks[trackIndex] = applyCaptionProperties(track, operation);
        return {
            ...item,
            captionModel: { ...item.captionModel, tracks },
        };
    });
    return captionsItems ? { ...model, captionsItems } : null;
}
function patchCaptionCard(model, operation) {
    const captionsItems = patchCollection(model.captionsItems, operation.itemId, (item) => {
        if (!item.captionModel)
            return item;
        const trackIndex = item.captionModel.tracks.findIndex((track) => track.id === operation.trackId);
        if (trackIndex < 0)
            return item;
        const track = item.captionModel.tracks[trackIndex];
        const cardIndex = track.cards.findIndex((card) => card.id === operation.cardId);
        if (cardIndex < 0)
            return item;
        const cards = [...track.cards];
        const card = cards[cardIndex];
        cards[cardIndex] =
            operation.type === "captions.card.timing.set"
                ? { ...card, start: operation.start, end: operation.end }
                : applyCaptionProperties(card, operation);
        const tracks = [...item.captionModel.tracks];
        tracks[trackIndex] = { ...track, cards };
        return {
            ...item,
            captionModel: { ...item.captionModel, tracks },
        };
    });
    return captionsItems ? { ...model, captionsItems } : null;
}
function applyCaptionProperties(row, operation) {
    const rowRecord = row;
    const next = { ...rowRecord };
    const style = { ...asRecord(rowRecord.style) };
    for (const property of operation.unset ?? []) {
        if (CAPTION_GEOMETRY_PROPERTIES.has(property)) {
            delete next[property];
        }
        else {
            delete style[property];
        }
    }
    for (const [property, value] of Object.entries(operation.set ?? {})) {
        if (CAPTION_GEOMETRY_PROPERTIES.has(property)) {
            next[property] = value;
        }
        else {
            style[property] = value;
        }
    }
    next.style = style;
    return next;
}
function patchTrack(model, operation) {
    const index = model.tracks.findIndex((track) => track.id === operation.trackId);
    if (index < 0)
        return null;
    const tracks = model.tracks.slice();
    const track = Object.assign({}, tracks[index]);
    if (operation.set.audioDucking !== undefined)
        track.audioDucking = operation.set.audioDucking;
    if (operation.set.hidden !== undefined)
        track.hidden = operation.set.hidden;
    if (operation.set.muted !== undefined)
        track.muted = operation.set.muted;
    tracks[index] = track;
    return Object.assign({}, model, { tracks });
}
function patchPresentationItem(model, operation) {
    if (!isSupportedPresentationOperation(operation))
        return null;
    const patch = (item) => applyPropertyPatch(item, operation);
    const audioItems = patchCollection(model.audioItems, operation.itemId, patch);
    if (audioItems)
        return { ...model, audioItems };
    const gifItems = patchCollection(model.gifItems, operation.itemId, patch);
    if (gifItems)
        return { ...model, gifItems };
    const imageItems = patchCollection(model.imageItems, operation.itemId, patch);
    if (imageItems)
        return { ...model, imageItems };
    const motionGraphicItems = patchCollection(model.motionGraphicItems, operation.itemId, patch);
    if (motionGraphicItems)
        return { ...model, motionGraphicItems };
    const solidItems = patchCollection(model.solidItems, operation.itemId, patch);
    if (solidItems)
        return { ...model, solidItems };
    const svgItems = patchCollection(model.svgItems, operation.itemId, patch);
    if (svgItems)
        return { ...model, svgItems };
    const textItems = patchCollection(model.textItems, operation.itemId, patch);
    if (textItems)
        return { ...model, textItems };
    const videoItems = patchCollection(model.videoItems, operation.itemId, patch);
    if (videoItems)
        return { ...model, videoItems };
    const captionsItems = patchCollection(model.captionsItems, operation.itemId, (item) => applyPropertyPatch(item, operation));
    return captionsItems ? { ...model, captionsItems } : null;
}
function isSupportedPresentationOperation(operation) {
    if (operation.unset && operation.unset.length > 0)
        return false;
    for (const [property, value] of Object.entries(operation.set ?? {})) {
        if (!PRESENTATION_PROPERTIES.has(property))
            return false;
        if (property === "blendingMode"
            ? !isPixelBlendingMode(value)
            : typeof value !== "number" || !Number.isFinite(value))
            return false;
    }
    return true;
}
function isPixelBlendingMode(value) {
    return (typeof value === "string" &&
        [
            "normal",
            "multiply",
            "screen",
            "overlay",
            "darken",
            "lighten",
            "color-dodge",
            "color-burn",
            "hard-light",
            "soft-light",
            "difference",
            "exclusion",
            "hue",
            "saturation",
            "color",
            "luminosity",
        ].includes(value));
}
function patchCollection(collection, itemId, patch) {
    const index = collection.findIndex((item) => item.id === itemId);
    if (index < 0)
        return null;
    const nextCollection = [...collection];
    nextCollection[index] = patch(collection[index]);
    return nextCollection;
}
function applyPropertyPatch(row, operation) {
    const next = {
        ...row,
    };
    for (const property of operation.unset ?? [])
        delete next[property];
    for (const [property, value] of Object.entries(operation.set ?? {})) {
        if (value === undefined)
            delete next[property];
        else
            next[property] = value;
    }
    return next;
}
function asPropertyOverrides(value) {
    return value ?? {};
}
function asRecord(value) {
    return isRecord(value) ? value : {};
}
export function timelineValueEquals(left, right) {
    if (Object.is(left, right))
        return true;
    if (Array.isArray(left) && Array.isArray(right)) {
        return (left.length === right.length &&
            left.every((value, index) => timelineValueEquals(value, right[index])));
    }
    if (!isRecord(left) || !isRecord(right))
        return false;
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    return (leftKeys.length === rightKeys.length &&
        leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) &&
            timelineValueEquals(left[key], right[key])));
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function applyColorGradePatch(grade, operation) {
    const next = structuredClone(grade);
    const apply = (key, value, remove) => {
        const match = /^corrections\.([^.]*)\.([^.]*)$/.exec(key);
        const target = match
            ? next.corrections.find((c) => c.id === match[1])
            : next;
        if (!target)
            throw new Error(`Unknown Color correction: ${key}`);
        const field = match?.[2] ?? key;
        if (remove)
            delete target[field];
        else
            target[field] = value;
    };
    for (const [key, value] of Object.entries(operation.set ?? {}))
        apply(key, value, false);
    for (const key of operation.unset ?? [])
        apply(key, undefined, true);
    return next;
}
