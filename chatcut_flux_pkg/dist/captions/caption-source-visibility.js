/** True when every token of a Card is voiced by a disabled Item, so the Card is not heard. */
export function isCaptionCardVoicedOnlyByDisabledItems(card, isDisabled) {
    return (card.tokens.length > 0 &&
        card.tokens.every((token) => {
            const source = token.sourceOccurrenceId ?? parseOccurrenceTokenId(token.id)?.itemId;
            return source !== undefined && isDisabled(source);
        }));
}
export function parseOccurrenceTokenId(id) {
    const separator = id.indexOf(":");
    if (separator <= 0)
        return undefined;
    const itemIdLength = Number(id.slice(0, separator));
    if (!Number.isSafeInteger(itemIdLength) || itemIdLength < 0)
        return undefined;
    const start = separator + 1;
    const end = start + itemIdLength;
    if (end > id.length)
        return undefined;
    return { itemId: id.slice(start, end), localTokenId: id.slice(end) };
}
