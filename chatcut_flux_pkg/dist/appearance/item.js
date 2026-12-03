import { convertNumberToFrame } from "../time.js";
import { defaultAppearanceSettings, } from "./settings.js";
export const ITEM_APPEARANCE_KINDS = ["beauty", "body"];
export function appearanceControlId(target) {
    return itemAppearanceConsumerId(target.itemId, target.appearance);
}
export function itemAppearanceControl(item, kind) {
    if (item.type !== "video" && item.type !== "image" && item.type !== "gif")
        return null;
    const target = {
        kind: "item",
        itemId: item.id,
        appearance: kind,
    };
    return {
        target,
        id: appearanceControlId(target),
        kind,
        itemId: item.id,
        enabled: item.appearance?.[kind]?.enabled ?? false,
        settings: item.appearance?.[kind]?.settings ?? defaultAppearanceSettings(),
        startFrame: convertNumberToFrame(0),
        durationFrames: item.durationFrames,
    };
}
export function resolveAppearanceControl(timeline, target) {
    const item = timeline.items[target.itemId];
    return item ? itemAppearanceControl(item, target.appearance) : null;
}
export function itemAppearanceConsumerId(itemId, kind) {
    return `${itemId}:appearance:${kind}`;
}
