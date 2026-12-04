import { convertCaptionChineseTokens } from "./caption-chinese.js";
const CAPTION_PUNCTUATION_ONLY_RE = /^[\p{P}]+$/u;
const CAPTION_LEADING_CLOSING_PUNCTUATION_RE = /^([?!.,;:，。！？、；：…]+)(.+)$/u;
const CAPTION_OPENING_PUNCTUATION_ONLY_RE = /^[([{（［｛【《〈「『“‘]+$/u;
const CAPTION_TRAILING_PUNCTUATION_CLUSTER_RE = /\p{P}+$/u;
const CAPTION_CLEAN_WEAK_PUNCTUATION_RE = /[,.，﹐。．｡﹒、､﹑;；﹔:：﹕…⋯‥]+/gu;
const CAPTION_CLEAN_WEAK_PUNCTUATION_WITH_SPACING_RE = /[\t \u00a0]*([,.，﹐。．｡﹒、､﹑;；﹔:：﹕…⋯‥]+)[\t \u00a0]*/gu;
const CAPTION_HAN_TEXT_RE = /\p{Script=Han}/u;
const CAPTION_NUMERIC_SEPARATOR_RE = /^[,.，﹐．｡﹒:：﹕]+$/u;
const CAPTION_NUMBER_RE = /^\p{Number}$/u;
const CAPTION_QUOTE_INTRODUCER_RE = /^[:：﹕]+$/u;
const CAPTION_OPENING_QUOTE_RE = /^[“‘「『《〈]/u;
export function attachCaptionPunctuationTokens(tokens) {
    const attached = [];
    let leadingPunctuation = "";
    for (const token of tokens) {
        if (token.length === 0)
            continue;
        if (!isCaptionPunctuationOnly(token)) {
            attached.push(`${leadingPunctuation}${token}`);
            leadingPunctuation = "";
            continue;
        }
        if (isCaptionOpeningPunctuationOnly(token)) {
            leadingPunctuation += token;
            continue;
        }
        if (attached.length > 0) {
            attached[attached.length - 1] += token;
        }
        else {
            leadingPunctuation += token;
        }
    }
    if (leadingPunctuation.length > 0) {
        if (attached.length > 0) {
            attached[attached.length - 1] += leadingPunctuation;
        }
        else {
            attached.push(leadingPunctuation);
        }
    }
    return attached;
}
export function getAttachedCaptionTokenIndex(tokens, index) {
    if (index < 0 || index >= tokens.length)
        return index;
    const token = tokens[index];
    if (!isCaptionPunctuationOnly(token.text))
        return index;
    const preferNext = isCaptionOpeningPunctuationOnly(token.text);
    const first = preferNext
        ? findNextSubstantiveTokenIndex(tokens, index)
        : findPreviousSubstantiveTokenIndex(tokens, index);
    if (first !== null)
        return first;
    const fallback = preferNext
        ? findPreviousSubstantiveTokenIndex(tokens, index)
        : findNextSubstantiveTokenIndex(tokens, index);
    return fallback ?? index;
}
export function isCaptionPunctuationOnly(text) {
    const trimmed = text.trim();
    return trimmed.length > 0 && CAPTION_PUNCTUATION_ONLY_RE.test(trimmed);
}
export function isCaptionOpeningPunctuationOnly(text) {
    const trimmed = text.trim();
    return (trimmed.length > 0 && CAPTION_OPENING_PUNCTUATION_ONLY_RE.test(trimmed));
}
export function getCaptionTokenDisplayText({ chineseScript, index, punctuationMode, tokenLineIndices, tokens, }) {
    tokens = convertCaptionChineseTokens(tokens, chineseScript);
    const token = tokens[index];
    if (!token)
        return "";
    if (punctuationMode === "none") {
        return token.text.replace(/\p{P}+/gu, "");
    }
    if (punctuationMode === "default") {
        return getCleanCaptionDisplayText({
            index,
            tokenLineIndices,
            tokens,
        });
    }
    return token.text;
}
export function splitLeadingCaptionClosingPunctuation(text) {
    const match = CAPTION_LEADING_CLOSING_PUNCTUATION_RE.exec(text);
    if (!match)
        return null;
    return {
        punctuation: match[1],
        text: match[2],
    };
}
function getCleanCaptionDisplayText({ index, tokenLineIndices, tokens, }) {
    const token = tokens[index];
    if (!token)
        return "";
    const atSemanticLineEnd = findNextSubstantiveTokenIndex(tokens, index, tokenLineIndices) === null;
    const trailingWhitespace = token.text.match(/\s*$/u)?.[0] ?? "";
    const content = token.text.slice(0, token.text.length - trailingWhitespace.length);
    const boundaryCleanedText = atSemanticLineEnd
        ? `${content.replace(CAPTION_TRAILING_PUNCTUATION_CLUSTER_RE, (punctuation) => punctuation.replace(CAPTION_CLEAN_WEAK_PUNCTUATION_RE, ""))}${trailingWhitespace}`
        : token.text;
    if (!isHanCaptionTokenContext(tokens, index, tokenLineIndices)) {
        return boundaryCleanedText;
    }
    return boundaryCleanedText.replace(CAPTION_CLEAN_WEAK_PUNCTUATION_WITH_SPACING_RE, (match, punctuation, offset, source) => {
        const nextCharacter = characterAfter(source, offset + match.length) ?? "";
        if ((CAPTION_NUMERIC_SEPARATOR_RE.test(punctuation) &&
            CAPTION_NUMBER_RE.test(characterBefore(source, offset) ?? "") &&
            CAPTION_NUMBER_RE.test(nextCharacter)) ||
            (CAPTION_QUOTE_INTRODUCER_RE.test(punctuation) &&
                CAPTION_OPENING_QUOTE_RE.test(nextCharacter))) {
            return match;
        }
        return " ";
    });
}
function isHanCaptionTokenContext(tokens, index, tokenLineIndices) {
    const lineIndex = tokenLineIndices?.[index];
    if (lineIndex !== undefined) {
        return tokens.some((token, tokenIndex) => token.hidden !== true &&
            tokenLineIndices?.[tokenIndex] === lineIndex &&
            CAPTION_HAN_TEXT_RE.test(token.text));
    }
    const token = tokens[index];
    if (CAPTION_HAN_TEXT_RE.test(token?.text ?? ""))
        return true;
    if (!token || !isCaptionPunctuationOnly(token.text))
        return false;
    const previousIndex = findPreviousSubstantiveTokenIndex(tokens, index);
    const nextIndex = findNextSubstantiveTokenIndex(tokens, index);
    return [previousIndex, nextIndex].some((neighborIndex) => neighborIndex !== null &&
        CAPTION_HAN_TEXT_RE.test(tokens[neighborIndex]?.text ?? ""));
}
function characterBefore(value, index) {
    return Array.from(value.slice(0, index).trimEnd()).at(-1);
}
function characterAfter(value, index) {
    return Array.from(value.slice(index).trimStart()).at(0);
}
function findNextSubstantiveTokenIndex(tokens, index, tokenLineIndices) {
    const lineIndex = tokenLineIndices?.[index];
    for (let i = index + 1; i < tokens.length; i++) {
        if (lineIndex !== undefined &&
            tokenLineIndices?.[i] !== undefined &&
            tokenLineIndices[i] !== lineIndex) {
            return null;
        }
        if (isSubstantiveCaptionToken(tokens[i]))
            return i;
    }
    return null;
}
function findPreviousSubstantiveTokenIndex(tokens, index) {
    for (let i = index - 1; i >= 0; i--) {
        if (isSubstantiveCaptionToken(tokens[i]))
            return i;
    }
    return null;
}
function isSubstantiveCaptionToken(token) {
    return (token.hidden !== true &&
        token.text.trim().length > 0 &&
        !isCaptionPunctuationOnly(token.text));
}
