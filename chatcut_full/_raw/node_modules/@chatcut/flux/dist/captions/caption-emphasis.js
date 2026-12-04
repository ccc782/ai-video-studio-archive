export function getCaptionEmphasisStyle(style) {
    return ((style.displayMode === "stacked"
        ? style.stackedActiveStyle
        : style.activeToken) ?? {});
}
/** UI/catalog projection only. These names are never persisted in a project. */
export function captionHighlightView(style) {
    const active = getCaptionEmphasisStyle(style);
    return {
        ...style,
        highlightColor: active.color,
        highlightBackground: active.background,
    };
}
export function withCaptionEmphasis(style, patch) {
    const slot = style.displayMode === "stacked" ? "stackedActiveStyle" : "activeToken";
    return { ...style, [slot]: { ...style[slot], ...patch } };
}
/** Slot members inherit independently; background and animation values are atomic. */
export function mergeCaptionStyles(base, ...overrides) {
    const layers = [base, ...overrides];
    const result = Object.assign({}, ...layers);
    for (const slot of ["token", "activeToken", "stackedActiveStyle"]) {
        const members = layers
            .map((layer) => layer[slot])
            .filter((value) => value && typeof value === "object");
        if (members.length)
            result[slot] = Object.assign({}, ...members);
    }
    return result;
}
