import { detectWordLanguage, getTextAwareWordSeparator, } from "./line-breaking/language-detector.js";
export function getCaptionEditingText(card) {
    let text = "";
    let previous;
    for (const token of card.tokens) {
        if (token.hidden === true)
            continue;
        if (previous)
            text +=
                (previous.semanticLineIndex ?? previous.lineIndex ?? 0) !==
                    (token.semanticLineIndex ?? token.lineIndex ?? 0)
                    ? "\n"
                    : getTextAwareWordSeparator(previous, token, detectWordLanguage(previous.text), detectWordLanguage(token.text));
        text += token.text;
        previous = token;
    }
    return text;
}
