import { add } from "../time.js";
export function getPixelEffectAbsoluteStart(effect, items) {
    if (effect.target.kind !== "item")
        return effect.startFrame;
    const item = items?.[effect.target.itemId];
    if (!item) {
        throw new Error(`Missing pixel effect target item ${effect.target.itemId}`);
    }
    return add(item.startFrame, effect.startFrame);
}
export function getPixelEffectAbsoluteDuration(effect) {
    return effect.durationFrames;
}
export function getPixelEffectAbsoluteEnd(effect, items) {
    return add(getPixelEffectAbsoluteStart(effect, items), getPixelEffectAbsoluteDuration(effect));
}
export function getPixelEffectAbsoluteRange(effect, items) {
    return {
        durationFrames: getPixelEffectAbsoluteDuration(effect),
        startFrame: getPixelEffectAbsoluteStart(effect, items),
    };
}
/** Full coverage is inferred from the item's range before an edit. */
export function isFullItemPixelEffect(effect, item) {
    return (effect.target.kind === "item" &&
        effect.target.itemId === item.id &&
        effect.startFrame === 0 &&
        effect.durationFrames === item.durationFrames);
}
