import { add, divide, subtract } from "../time.js";
import { getCaptionEditingText } from "./caption-text-content.js";
export function getCaptionCardTarget(card) {
    return {
        cardId: card.cardId ?? card.id ?? "",
        trackId: card.trackId ?? "",
        tokenIds: [
            ...new Set(card.tokens.flatMap((token) => {
                if (token.sourceTokenIds?.length)
                    return token.sourceTokenIds;
                return token.id ? [token.id] : [];
            })),
        ],
    };
}
/**
 * Editing text keeps the characters the renderer hides (replacement tails and
 * punctuation), so caret offsets line up with style ranges. Use
 * getCaptionCardText for what the viewer draws.
 */
export function getCaptionCardEditingText(card) {
    return getCaptionEditingText(card);
}
export function getCaptionCardText(card) {
    return captionTokenText(card.tokens);
}
export function getCaptionTokenMiddleMicrosecondsAtTextOffset(card, offset) {
    const text = captionTokenText(card.tokens);
    const ranges = [];
    let searchOffset = 0;
    for (const token of card.tokens) {
        if (token.hidden === true)
            continue;
        const tokenText = (token.text ?? "").trim().replace(/\s+/gu, " ");
        if (!tokenText)
            continue;
        const startOffset = text.indexOf(tokenText, searchOffset);
        if (startOffset < 0)
            continue;
        const endOffset = startOffset + tokenText.length;
        ranges.push({ endOffset, startOffset, token });
        searchOffset = endOffset;
    }
    if (ranges.length === 0)
        return null;
    const clampedOffset = Math.max(0, Math.min(text.length, offset));
    const containing = ranges.find((range) => range.startOffset <= clampedOffset && clampedOffset < range.endOffset);
    let nearest = containing ?? ranges[0];
    if (!containing) {
        let nearestDistance = Number.POSITIVE_INFINITY;
        for (const range of ranges) {
            const distance = clampedOffset < range.startOffset
                ? range.startOffset - clampedOffset
                : clampedOffset - range.endOffset;
            if (distance < nearestDistance) {
                nearest = range;
                nearestDistance = distance;
            }
        }
    }
    return add(nearest.token.start, divide(subtract(nearest.token.end, nearest.token.start), 2));
}
function captionTokenText(tokens) {
    const lines = [];
    let lineIndex = null;
    let text = "";
    for (const token of tokens) {
        if (token.hidden === true)
            continue;
        const nextLineIndex = token.lineIndex ?? lineIndex ?? 0;
        if (lineIndex !== null && nextLineIndex !== lineIndex) {
            lines.push(text);
            text = "";
        }
        lineIndex = nextLineIndex;
        text += token.text ?? "";
    }
    if (lineIndex !== null)
        lines.push(text);
    return lines.join("\n");
}
