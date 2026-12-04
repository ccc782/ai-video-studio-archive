import { CHAR_WIDTH_FACTOR, computeMixedCharWidth, isCjkDominant, } from "./line-breaking/language-detector.js";
// Zero preserves Auto without a schema migration; every consumer must resolve
// this sentinel before using maxLines as geometry or pagination arithmetic.
export const CAPTION_MAX_LINES_AUTO = 0;
export const CAPTION_DEFAULT_CUSTOM_MAX_LINES = 2;
// Latin font families vary enough that the generic glyph factors can otherwise
// let text briefly paint beyond a box while it is being narrowed.
const CAPTION_LATIN_RESIZE_WIDTH_SAFETY = 1.06;
export function isCaptionMaxLinesAuto(maxLines) {
    return maxLines === CAPTION_MAX_LINES_AUTO;
}
export function resolveCaptionMaxLines(maxLines) {
    return isCaptionMaxLinesAuto(maxLines)
        ? CAPTION_DEFAULT_CUSTOM_MAX_LINES
        : Math.max(1, Math.floor(maxLines));
}
// Aspect-based character-budget recommendations for editing surfaces that
// need an explicit value. Runtime Auto layout derives its budget from width.
export const CAPTION_CHARS_PORTRAIT = 24;
export const CAPTION_CHARS_LANDSCAPE = 46;
export const CAPTION_CHARS_MIN = 14;
export const CAPTION_CHARS_MAX = 50;
// CJK should not be a simple "Latin × scale": professional Chinese subtitle
// guidance centers on compact lines, while short-form talking-head captions
// need a little more room to keep natural clauses intact. Use explicit aspect
// anchors so portrait stays readable while avoiding over-short single-line
// cards that split common Chinese phrases.
const CAPTION_CHARS_CJK_ANCHORS = [
    { aspect: 9 / 16, chars: 15 },
    { aspect: 4 / 5, chars: 17 },
    { aspect: 1, chars: 18 },
    { aspect: 16 / 9, chars: 20 },
];
const CAPTION_CHARS_CJK_MIN = 9;
const CAPTION_CHARS_CJK_MAX = 22;
const CAPTION_WIDTH_PRECISION = 1_000_000;
export function getCaptionCharacterBudgetWidth({ fontSizePixel, letterSpacingPixel, maxCharactersPerLine, }) {
    const characters = Math.max(1, Math.floor(maxCharactersPerLine));
    const width = characters * Math.max(1, fontSizePixel) * CHAR_WIDTH_FACTOR.CJK +
        Math.max(0, letterSpacingPixel) * Math.max(0, characters - 1);
    return Math.ceil(width * CAPTION_WIDTH_PRECISION) / CAPTION_WIDTH_PRECISION;
}
// Latin is linear through 9:16 → 24 and 16:9 → 46; CJK follows compact
// short-form anchors. An explicit maxCharactersPerLine is always literal.
export function getAspectCharBudget(compositionWidth, compositionHeight, isCjk = false) {
    const aspect = compositionWidth / Math.max(1, compositionHeight);
    const portraitAspect = 9 / 16;
    const landscapeAspect = 16 / 9;
    const slope = (CAPTION_CHARS_LANDSCAPE - CAPTION_CHARS_PORTRAIT) /
        (landscapeAspect - portraitAspect);
    const latinChars = CAPTION_CHARS_PORTRAIT + slope * (aspect - portraitAspect);
    if (isCjk) {
        return getAnchoredCaptionCharBudget({
            anchors: CAPTION_CHARS_CJK_ANCHORS,
            aspect,
            max: CAPTION_CHARS_CJK_MAX,
            min: CAPTION_CHARS_CJK_MIN,
        });
    }
    return Math.round(Math.min(CAPTION_CHARS_MAX, Math.max(CAPTION_CHARS_MIN, latinChars)));
}
function getAnchoredCaptionCharBudget({ anchors, aspect, max, min, }) {
    let start = anchors[0];
    let end = anchors[1];
    if (aspect > start.aspect) {
        for (let index = 1; index < anchors.length; index++) {
            const anchor = anchors[index];
            if (aspect <= anchor.aspect) {
                start = anchors[index - 1];
                end = anchor;
                break;
            }
            if (index === anchors.length - 1) {
                start = anchors[index - 1];
                end = anchor;
            }
        }
    }
    const progress = end.aspect === start.aspect
        ? 0
        : (aspect - start.aspect) / (end.aspect - start.aspect);
    const chars = start.chars + (end.chars - start.chars) * progress;
    return Math.round(Math.min(max, Math.max(min, chars)));
}
export function getCaptionMaxCharactersForWidth({ containerWidth, fontSizePixel, letterSpacingPixel, sampleText, strokeWidthPixel = 0, textTransform, }) {
    const contentWidth = Math.max(1, containerWidth - strokeWidthPixel * 2);
    const measuredText = transformCaptionSampleText(sampleText?.replace(/\r?\n/gu, "") ?? "", textTransform);
    const characterCount = Array.from(measuredText).length;
    const estimatedGlyphWidth = characterCount > 0
        ? Math.max(1, computeMixedCharWidth(measuredText, fontSizePixel) / characterCount)
        : Math.max(1, fontSizePixel);
    const glyphWidth = estimatedGlyphWidth *
        (characterCount > 0 && !isCjkDominant(measuredText)
            ? CAPTION_LATIN_RESIZE_WIDTH_SAFETY
            : 1);
    const spacing = Math.max(0, letterSpacingPixel);
    return Math.max(1, Math.floor((contentWidth + spacing) / (glyphWidth + spacing)));
}
function transformCaptionSampleText(text, textTransform) {
    switch (textTransform) {
        case "uppercase":
            return text.toLocaleUpperCase();
        case "lowercase":
            return text.toLocaleLowerCase();
        case "capitalize":
            return text.replace(/\p{L}[\p{L}\p{M}]*/gu, (word) => {
                const [first = "", ...rest] = Array.from(word);
                return `${first.toLocaleUpperCase()}${rest.join("")}`;
            });
        default:
            return text;
    }
}
export function computeCaptionSegmentationBudget({ baseMaxCharactersPerLine, containerWidth, fontSizePixel, letterSpacingPixel, sampleText, strokeWidthPixel, }) {
    // An explicit value stays a hard character cap. Auto derives the cap from
    // the configured box, allowing side-handle resizing to reflow the Card.
    const maxCharactersPerLine = Math.max(1, Math.round(baseMaxCharactersPerLine ??
        getCaptionMaxCharactersForWidth({
            containerWidth,
            fontSizePixel,
            letterSpacingPixel,
            sampleText,
            strokeWidthPixel,
        })));
    const characterBudgetWidthPixel = Math.max(1, maxCharactersPerLine * fontSizePixel * CHAR_WIDTH_FACTOR.CJK +
        Math.max(0, letterSpacingPixel) * Math.max(0, maxCharactersPerLine - 1));
    const itemBoxPixel = Math.max(1, containerWidth - strokeWidthPixel * 2);
    return {
        containerWidthPixel: itemBoxPixel,
        maxCharactersPerLine,
        segmentationWidthPixel: characterBudgetWidthPixel,
    };
}
const DEFAULT_POSITION_SNAP_TOLERANCE_RATIO = 0.035;
export function getCaptionWidthFactor(compositionWidth, compositionHeight) {
    const aspectRatio = compositionWidth / compositionHeight;
    // Floor raised 0.55 → 0.7 so landscape captions get a roomy default box too
    // (vertical stays at the 0.85 ceiling); the old stingy floor forced manual
    // widening on 16:9.
    return Math.min(0.85, Math.max(0.7, 1.05 - aspectRatio * 0.28));
}
export function getCaptionFontSizeBasis(compositionWidth, compositionHeight) {
    if (compositionWidth <= 0 || compositionHeight <= 0)
        return compositionHeight;
    // Keep preset scale visually stable when the same project flips between
    // landscape and portrait; using height alone makes 9:16 captions balloon.
    return Math.min(compositionWidth, compositionHeight);
}
export function getCaptionDefaultFontSize(compositionWidth, compositionHeight, fallback = 0.04) {
    const aspectRatio = compositionWidth / Math.max(1, compositionHeight);
    return aspectRatio <= 9 / 16 ? 0.06 : fallback;
}
export function getCaptionFontSizePixel({ compositionHeight, compositionWidth, fontSize, }) {
    return (fontSize * getCaptionFontSizeBasis(compositionWidth, compositionHeight));
}
export function getCaptionTextBoxHeight({ compositionHeight, compositionWidth, fontSize, lineHeight, maxLines, }) {
    return Math.round(getCaptionFontSizePixel({
        compositionHeight,
        compositionWidth,
        fontSize,
    }) *
        lineHeight *
        resolveCaptionMaxLines(maxLines));
}
// Aspect-aware golden line: vertical sits high above platform UI (TikTok safe zone),
// horizontal sits low as a classic broadcast lower-third, square stays mid-low.
export function getCaptionDefaultBottomEdgeRatio(compositionWidth, compositionHeight) {
    const aspectRatio = compositionWidth / compositionHeight;
    if (aspectRatio < 0.9)
        return 0.78;
    if (aspectRatio < 1.1)
        return 0.85;
    return 0.92;
}
export function getCaptionDefaultGeometry({ bottomEdgeRatio, compositionHeight, compositionWidth, fontSize, lineHeight, maxLines, }) {
    const resolvedBottomEdgeRatio = bottomEdgeRatio ??
        getCaptionDefaultBottomEdgeRatio(compositionWidth, compositionHeight);
    const height = getCaptionTextBoxHeight({
        compositionHeight,
        compositionWidth,
        fontSize,
        lineHeight,
        maxLines,
    });
    const width = Math.round(compositionWidth *
        getCaptionWidthFactor(compositionWidth, compositionHeight));
    const left = Math.round((compositionWidth - width) / 2);
    const unclampedTop = Math.round(compositionHeight * resolvedBottomEdgeRatio - height);
    const top = Math.min(Math.max(0, unclampedTop), Math.max(0, compositionHeight - height));
    return { height, left, top, width };
}
export function getCaptionGeometryForCompositionChange({ caption, newCompositionHeight, newCompositionWidth, oldCompositionHeight, oldCompositionWidth, }) {
    const previousBottomEdgeRatio = (caption.top + caption.height) / oldCompositionHeight;
    const oldDefaultBottomEdgeRatio = getCaptionDefaultBottomEdgeRatio(oldCompositionWidth, oldCompositionHeight);
    const shouldUseNewDefaultPosition = Math.abs(previousBottomEdgeRatio - oldDefaultBottomEdgeRatio) <=
        DEFAULT_POSITION_SNAP_TOLERANCE_RATIO;
    return getCaptionDefaultGeometry({
        bottomEdgeRatio: shouldUseNewDefaultPosition
            ? undefined
            : previousBottomEdgeRatio,
        compositionHeight: newCompositionHeight,
        compositionWidth: newCompositionWidth,
        fontSize: caption.fontSize,
        lineHeight: caption.lineHeight,
        maxLines: caption.maxLines,
    });
}
