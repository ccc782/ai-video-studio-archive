import { getCaptionEmphasisStyle } from "./caption-emphasis.js";
import { parseCssColor } from "../colors.js";
function areCaptionColorsEqual(a, b) {
    const parsedA = parseCssColor(a);
    const parsedB = parseCssColor(b);
    return (parsedA.hex === parsedB.hex &&
        Math.abs(parsedA.opacity - parsedB.opacity) < 0.01);
}
export function hasDistinctCaptionHighlightColor(style) {
    return !areCaptionColorsEqual(getCaptionEmphasisStyle(style).color ?? "#ffffff", style.color ?? "#ffffff");
}
