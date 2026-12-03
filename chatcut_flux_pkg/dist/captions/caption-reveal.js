import { getAttachedCaptionTokenIndex } from "./caption-punctuation.js";
/** Uses the caller's clock units; does not remove or reorder layout tokens. */
export function isCaptionTokenRevealed(tokens, index, time, reveal) {
    if (reveal?.mode !== "progressive")
        return true;
    const token = tokens[getAttachedCaptionTokenIndex(tokens, index)] ?? tokens[index];
    return (token !== undefined && Number.isFinite(token.start) && time >= token.start);
}
