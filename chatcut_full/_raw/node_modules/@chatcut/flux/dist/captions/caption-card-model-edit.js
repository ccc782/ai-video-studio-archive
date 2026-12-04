import { getCaptionTokenDisplayText } from "./caption-punctuation.js";
export function getCaptionCardDisplayCard(card, punctuationMode) {
    if (punctuationMode === "all")
        return card;
    const tokenLineIndices = card.tokens.map((token) => token.lineIndex ?? 0);
    let changed = false;
    const tokens = card.tokens.map((token, index) => {
        if (token.hidden === true)
            return token;
        const text = getCaptionTokenDisplayText({
            index,
            punctuationMode,
            tokenLineIndices,
            tokens: card.tokens,
        });
        if (text === token.text)
            return token;
        changed = true;
        return {
            ...token,
            hidden: text.length === 0 ? true : token.hidden,
            text,
        };
    });
    return changed ? { ...card, tokens } : card;
}
export function getCaptionCardFromModel(model, target) {
    return (model.tracks
        .find((track) => track.id === target.trackId)
        ?.cards.find((card) => card.id === target.cardId) ?? null);
}
