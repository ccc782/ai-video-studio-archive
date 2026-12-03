import { mergeCaptionStyles } from "./caption-emphasis.js";
export const CAPTION_ITEM_STYLE_PROPERTIES = [
    "reveal",
    "align",
    "backgroundColor",
    "backgroundOpacity",
    "backgroundRadius",
    "color",
    "decorationSlot",
    "direction",
    "displayMode",
    "fontFallbacks",
    "fontFamily",
    "fontSize",
    "fontStyle",
    "fontWeight",
    "token",
    "activeToken",
    "stackedActiveStyle",
    "highlightColors",
    "highlightUnit",
    "letterSpacing",
    "lineHeight",
    "maxCharactersPerLine",
    "maxLines",
    "normalBackground",
    "opacity",
    "rotation",
    "padding",
    "pacing",
    "punctuationMode",
    "chineseScript",
    "shadowStrength",
    "stackedActiveOnTop",
    "stackedGap",
    "stackedLineTiltDeg",
    "strokeColor",
    "strokeOpacity",
    "strokeWidth",
    "textShadow",
    "textTransform",
    "verticalAlign",
    "wordGlow",
    "wordsPerPage",
];
export function getCaptionItemStyle(item) {
    const style = {};
    for (const property of CAPTION_ITEM_STYLE_PROPERTIES) {
        const value = item[property];
        if (value !== undefined) {
            style[property] = value;
        }
    }
    return style;
}
/** Item defaults, Track override, then Card override; geometry has one storage slot per level. */
export function resolveCaptionDisplayStyle(item, scope) {
    const track = item.captionModel?.tracks.find((candidate) => candidate.id ===
        (scope.kind === "track" ? scope.trackId : scope.target.trackId));
    if (!track)
        throw new Error("Caption Track was not found");
    const style = {
        ...(item.preset === undefined ? {} : { preset: item.preset }),
        ...mergeCaptionStyles(getCaptionItemStyle(item), track.style ?? {}),
        height: item.height,
        left: item.left,
        top: item.top,
        width: item.width,
        ...(track.height == null ? {} : { height: track.height }),
        ...(track.left == null ? {} : { left: track.left }),
        ...(track.top == null ? {} : { top: track.top }),
        ...(track.width == null ? {} : { width: track.width }),
    };
    if (scope.kind === "track")
        return style;
    const card = track.cards.find((candidate) => candidate.id === scope.target.cardId);
    if (!card)
        throw new Error(`Caption Card ${scope.target.cardId} was not found`);
    return {
        ...mergeCaptionStyles(style, card.style ?? {}),
        ...(card.height == null ? {} : { height: card.height }),
        ...(card.left == null
            ? card.width == null
                ? {}
                : { left: style.left + (style.width - card.width) / 2 }
            : { left: card.left }),
        ...(card.top == null ? {} : { top: card.top }),
        ...(card.width == null ? {} : { width: card.width }),
    };
}
export function resolveCaptionDisplayGeometry(item, scope) {
    const { height, left, top, width } = resolveCaptionDisplayStyle(item, scope);
    return { height, left, top, width };
}
