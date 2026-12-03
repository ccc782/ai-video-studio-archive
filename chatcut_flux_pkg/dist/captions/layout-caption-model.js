import { convertNumberToMicroseconds, max, subtract } from "../time.js";
import { mergeCaptionStyles } from "./caption-emphasis.js";
import { computeCaptionSegmentationBudget, getCaptionFontSizeBasis, resolveCaptionMaxLines, } from "./caption-layout.js";
import { getAttachedCaptionTokenIndex, getCaptionTokenDisplayText, isCaptionPunctuationOnly, } from "./caption-punctuation.js";
import { extendCaptionReplacementHeadsWithHiddenTails, getDisplaySegmentDurationWeight, splitCaptionWordsForDisplayTiming, } from "./caption-text-segmentation.js";
import { createCaptionTextStyleLines, resolveCaptionTokenTextStyleSegments, } from "./caption-text-styles.js";
import { buildLineText, detectWordLanguages, getTextAwareWordSeparator, } from "./line-breaking/language-detector.js";
import { breakWordsIntoLines, computeCaptionTextWidth, } from "./line-breaking/unified-engine.js";
const finite = (value, fallback) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
const asRecord = (value) => value !== null && typeof value === "object"
    ? value
    : {};
const stringOr = (value, fallback) => typeof value === "string" ? value : fallback;
function readCaptionTextStyleRanges(value) {
    return Array.isArray(value)
        ? value.filter((range) => range !== null && typeof range === "object")
        : [];
}
export function layoutCaptionModel(modelValue, context) {
    const model = modelValue;
    const item = asRecord(context.item);
    const style = { ...item };
    const layout = {
        height: finite(item.height, context.compositionHeight),
        left: finite(item.left, 0),
        opacity: finite(item.opacity, 1),
        rotation: finite(item.rotation, 0),
        top: finite(item.top, 0),
        width: finite(item.width, context.compositionWidth),
        zIndex: finite(item.zIndex, 0),
    };
    const cards = layoutCaptionTracks(model, style, layout, context);
    return { cards };
}
function layoutCaptionTracks(model, inheritedStyle, inheritedLayout, context) {
    if (!Array.isArray(model.tracks))
        return [];
    return model.tracks.flatMap((track) => {
        if (track.visible === false)
            return [];
        const trackStyle = mergeCaptionStyles(inheritedStyle, asRecord(track.style));
        const trackLayout = { ...inheritedLayout };
        trackLayout.rotation = finite(trackStyle.rotation, finite(inheritedLayout.rotation, 0));
        if (Number.isFinite(track.height))
            trackLayout.height = track.height;
        if (Number.isFinite(track.left))
            trackLayout.left = track.left;
        if (Number.isFinite(track.top))
            trackLayout.top = track.top;
        if (Number.isFinite(track.width)) {
            trackLayout.width = track.width;
            trackStyle.width = track.width;
        }
        return track.cards.flatMap((card) => {
            const laidOutCard = layoutModelCard(card, track.id, trackStyle, trackLayout, context);
            if (!laidOutCard)
                return [];
            return [
                {
                    ...laidOutCard,
                    id: `${track.id}:${laidOutCard.cardId}`,
                },
            ];
        });
    });
}
function layoutModelCard(card, trackId, inheritedStyle, inheritedLayout, context) {
    if (card.hidden === true)
        return null;
    const cardStyle = mergeCaptionStyles(inheritedStyle, asRecord(card.style));
    const cardLayout = { ...inheritedLayout };
    cardLayout.rotation = finite(cardStyle.rotation, finite(inheritedLayout.rotation, 0));
    if (Number.isFinite(card.width) &&
        !Number.isFinite(card.left) &&
        Number.isFinite(inheritedLayout.left) &&
        Number.isFinite(inheritedLayout.width)) {
        cardLayout.left =
            Number(inheritedLayout.left) +
                (Number(inheritedLayout.width) - Number(card.width)) / 2;
    }
    for (const property of ["height", "left", "top", "width"]) {
        const value = card[property];
        if (typeof value === "number" && Number.isFinite(value)) {
            cardLayout[property] = value;
        }
    }
    if (typeof card.width === "number" && Number.isFinite(card.width)) {
        cardStyle.width = card.width;
    }
    const textStyleRanges = readCaptionTextStyleRanges(card.textStyleRanges);
    const normalizedTokens = normalizedCaptionModelCardTokens(card);
    const tokens = attachCaptionTextStyleSegments(normalizedTokens, textStyleRanges);
    const laidOutTokens = layoutCaptionCardTokens(tokens, cardStyle, context);
    if (!laidOutTokens)
        return null;
    const requestedWidth = finite(cardLayout.width, context.compositionWidth);
    const textWidth = laidOutTokens.renderedWidthPixel +
        Math.max(0, finite(cardStyle.padding, 0)) * 2;
    if (textWidth > requestedWidth) {
        cardLayout.left =
            finite(cardLayout.left, 0) - (textWidth - requestedWidth) / 2;
        cardLayout.width = textWidth;
    }
    return {
        cardId: card.id,
        end: card.end,
        id: card.id,
        layout: cardLayout,
        renderedWidthPixel: laidOutTokens.renderedWidthPixel,
        start: card.start,
        style: cardStyle,
        tokenTextStyleSegments: laidOutTokens.tokenTextStyleSegments,
        tokens: laidOutTokens.tokens,
        trackId,
    };
}
function attachCaptionTextStyleSegments(tokens, ranges) {
    if (ranges.length === 0)
        return tokens.map((token) => ({ ...token }));
    const lines = createCaptionTextStyleLines(tokens);
    const segmentsByTokenId = new Map();
    lines.forEach((line, lineIndex) => {
        const lineSegments = resolveCaptionTokenTextStyleSegments({
            line,
            lineIndex,
            ranges,
        });
        for (let tokenIndex = 0; tokenIndex < (line.tokens?.length ?? 0); tokenIndex += 1) {
            const token = line.tokens?.[tokenIndex];
            if (!token?.id)
                continue;
            segmentsByTokenId.set(token.id, lineSegments[tokenIndex] ?? []);
        }
    });
    return tokens.map((token) => {
        let textStyleSegments = [];
        if (token.id) {
            textStyleSegments = segmentsByTokenId.get(token.id) ?? [];
        }
        return { ...token, textStyleSegments };
    });
}
function shiftCaptionTextStyleSegments(segments, offset) {
    if (offset === 0)
        return [...segments];
    return segments.map((segment) => ({
        ...segment,
        endOffset: segment.endOffset + offset,
        startOffset: segment.startOffset + offset,
    }));
}
function prepareCaptionVisibleLayoutTokens(tokens, style) {
    const semanticLineIndices = tokens.map((token) => Math.floor(finite(token.lineIndex, 0)));
    const displayTokens = extendCaptionReplacementHeadsWithHiddenTails(tokens.map((token, tokenIndex) => {
        let sourceTokenIds = token.sourceTokenIds;
        if (!sourceTokenIds && token.id) {
            sourceTokenIds = [token.id];
        }
        let displayText = getCaptionTokenDisplayText({
            chineseScript: style.chineseScript,
            index: tokenIndex,
            punctuationMode: style.punctuationMode,
            tokenLineIndices: semanticLineIndices,
            tokens,
        });
        if (style.textTransform === "uppercase") {
            displayText = displayText.toLocaleUpperCase();
        }
        return {
            ...token,
            hidden: token.hidden === true || undefined,
            sourceTokenIds,
            text: displayText,
        };
    }));
    return splitCaptionWordsForDisplayTiming(splitCaptionHardLines(displayTokens)).filter((token) => token.hidden !== true);
}
function splitCaptionHardLines(tokens) {
    let addedLines = 0;
    return tokens.flatMap((token) => {
        if (token.hidden === true || token.text.length === 0)
            return [];
        const parts = token.text.split(/\r\n|[\n\r\u2028\u2029]/u);
        const firstLine = Math.floor(finite(token.lineIndex, 0)) + addedLines;
        if (parts.length === 1)
            return [{ ...token, lineIndex: firstLine }];
        let offset = 0;
        let elapsedWeight = 0;
        const weights = parts.map(getDisplaySegmentDurationWeight);
        const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
        const duration = max(convertNumberToMicroseconds(0), subtract(token.end, token.start));
        const result = parts.map((text, index) => {
            const start = offset;
            const end = start + text.length;
            offset = end + (token.text.slice(end, end + 2) === "\r\n" ? 2 : 1);
            const partStart = token.start + Math.round((duration * elapsedWeight) / totalWeight);
            elapsedWeight += weights[index];
            const partEnd = token.start + Math.round((duration * elapsedWeight) / totalWeight);
            return {
                ...token,
                start: convertNumberToMicroseconds(partStart),
                end: convertNumberToMicroseconds(partEnd),
                id: parts.length > 1 ? `${token.id}:line-${index}` : token.id,
                lineIndex: firstLine + index,
                text,
                textStyleSegments: (token.textStyleSegments ?? []).flatMap((segment) => {
                    const startOffset = Math.max(start, segment.startOffset);
                    const endOffset = Math.min(end, segment.endOffset);
                    return startOffset < endOffset
                        ? [
                            {
                                ...segment,
                                startOffset: startOffset - start,
                                endOffset: endOffset - start,
                            },
                        ]
                        : [];
                }),
            };
        });
        addedLines += parts.length - 1;
        return result;
    });
}
function layoutCaptionCardTokens(tokens, style, context) {
    const visibleTokens = prepareCaptionVisibleLayoutTokens(tokens, style);
    if (visibleTokens.length === 0)
        return null;
    const tokenTimings = new Map();
    let previousSemanticLineIndex = null;
    for (let tokenIndex = 0; tokenIndex < visibleTokens.length; tokenIndex += 1) {
        const token = visibleTokens[tokenIndex];
        tokenTimings.set(token, { end: token.end, start: token.start });
        token.start = convertNumberToMicroseconds(tokenIndex * 1_000);
        token.end = convertNumberToMicroseconds((tokenIndex + 1) * 1_000);
        const semanticLineIndex = Math.floor(finite(token.lineIndex, 0));
        token.semanticLineIndex = semanticLineIndex;
        token.hardBreakBefore =
            previousSemanticLineIndex !== null &&
                semanticLineIndex !== previousSemanticLineIndex;
        previousSemanticLineIndex = semanticLineIndex;
    }
    const fontSize = finite(style.fontSize, 0.04);
    const fontSizePixel = fontSize > 0 && fontSize <= 1
        ? fontSize *
            getCaptionFontSizeBasis(context.compositionWidth, context.compositionHeight)
        : fontSize;
    const value = visibleTokens.map((token) => token.text).join("");
    const explicitMaxCharactersPerLine = nullableInteger(style.maxCharactersPerLine);
    const contentWidth = Math.max(0, finite(style.width, context.compositionWidth) -
        Math.max(0, finite(style.padding, 0)) * 2);
    const budget = computeCaptionSegmentationBudget({
        baseMaxCharactersPerLine: explicitMaxCharactersPerLine,
        containerWidth: contentWidth,
        fontSizePixel,
        letterSpacingPixel: finite(style.letterSpacing, 0),
        sampleText: value,
        strokeWidthPixel: finite(style.strokeWidth, 0),
    });
    const paginationConfig = {
        containerWidthPixel: budget.containerWidthPixel,
        fontSizePixel,
        letterSpacingPixel: finite(style.letterSpacing, 0),
        maxCharactersPerLine: budget.maxCharactersPerLine,
        maxLinesPerPage: resolveCaptionMaxLines(Math.floor(finite(style.maxLines, 2))),
        segmentationWidthPixel: budget.segmentationWidthPixel,
        textTransform: typeof style.textTransform === "string" ? style.textTransform : null,
    };
    if (explicitMaxCharactersPerLine === null) {
        delete paginationConfig.maxCharactersPerLine;
        delete paginationConfig.segmentationWidthPixel;
        paginationConfig.measureTextWidth = (textValue) => context.measureRenderedTextWidth(textValue, style);
    }
    const renderedWidthConfig = { ...paginationConfig };
    renderedWidthConfig.measureTextWidth = (textValue) => context.measureRenderedTextWidth(textValue, style);
    const lines = breakWordsIntoLines(visibleTokens, paginationConfig);
    const laidOutTokens = [];
    const tokenTextStyleSegments = [];
    let renderedWidthPixel = 0;
    let previousWord = null;
    let previousWordLanguage;
    lines.forEach((line, lineIndex) => {
        const languages = detectWordLanguages(line);
        const lineText = buildLineText(line, languages);
        renderedWidthPixel = Math.max(renderedWidthPixel, computeCaptionTextWidth(lineText, renderedWidthConfig));
        line.forEach((word, wordIndex) => {
            const previous = line[wordIndex - 1];
            const separator = previous
                ? getTextAwareWordSeparator(previous, word, languages[wordIndex - 1], languages[wordIndex])
                : "";
            const layoutToken = word;
            const { textStyleSegments = [], ...captionToken } = layoutToken;
            const tokenTiming = tokenTimings.get(layoutToken);
            const wordSeparator = previousWord
                ? getTextAwareWordSeparator(previousWord, word, previousWordLanguage, languages[wordIndex])
                : "";
            laidOutTokens.push({
                ...captionToken,
                end: tokenTiming?.end ?? captionToken.end,
                lineIndex,
                semanticLineIndex: finite(captionToken.semanticLineIndex, finite(captionToken.lineIndex, 0)),
                start: tokenTiming?.start ?? captionToken.start,
                text: `${separator}${word.text}`,
                layoutSeparator: separator,
                wordSeparator,
            });
            tokenTextStyleSegments.push(shiftCaptionTextStyleSegments(textStyleSegments, separator.length));
            previousWord = word;
            previousWordLanguage = languages[wordIndex];
        });
    });
    return {
        renderedWidthPixel,
        tokenTextStyleSegments,
        tokens: laidOutTokens,
    };
}
function nullableInteger(value) {
    return typeof value === "number" && Number.isFinite(value)
        ? Math.max(1, Math.round(value))
        : null;
}
function normalizeModelTokens(tokens) {
    return tokens.map((token) => {
        return {
            ...token,
            highlight: token.highlight !== false,
            lineIndex: Math.floor(finite(token.lineIndex, 0)),
            text: token.hidden === true ? "" : token.text,
        };
    });
}
function normalizedCaptionModelCardTokens(card) {
    return normalizeModelTokens(card.tokens);
}
export function withCaptionCardTextStyles(card, modelCard) {
    const ranges = readCaptionTextStyleRanges(modelCard.textStyleRanges);
    const semanticTokens = attachCaptionTextStyleSegments(normalizedCaptionModelCardTokens(modelCard), ranges);
    const visibleTokens = prepareCaptionVisibleLayoutTokens(semanticTokens, card.style);
    if (visibleTokens.length !== card.tokens.length)
        return null;
    const tokenTextStyleSegments = [];
    for (let index = 0; index < visibleTokens.length; index += 1) {
        const visibleToken = visibleTokens[index];
        const laidOutToken = card.tokens[index];
        if (!visibleToken ||
            !laidOutToken ||
            visibleToken.id !== laidOutToken.id ||
            !laidOutToken.text.endsWith(visibleToken.text)) {
            return null;
        }
        tokenTextStyleSegments.push(shiftCaptionTextStyleSegments(visibleToken.textStyleSegments ?? [], laidOutToken.text.length - visibleToken.text.length));
    }
    return { ...card, tokenTextStyleSegments };
}
export function prepareCaptionCards(cards) {
    return [...cards].sort((left, right) => {
        const leftLayout = left.layout;
        const rightLayout = right.layout;
        return (finite(leftLayout.zIndex, 0) - finite(rightLayout.zIndex, 0) ||
            subtract(left.start, right.start) ||
            left.id.localeCompare(right.id));
    });
}
export function selectActiveCaptionCards(cards, time) {
    return cards.filter((card) => {
        const start = finite(card.start, 0);
        return time >= start && time < finite(card.end, start);
    });
}
export function selectCaptionActiveTokenIndex(tokens, time) {
    const substantive = (index) => {
        const attached = getAttachedCaptionTokenIndex(tokens, index);
        const token = tokens[attached];
        return token?.hidden !== true &&
            token?.highlight !== false &&
            typeof token?.text === "string" &&
            token.text.trim() &&
            !isCaptionPunctuationOnly(token.text)
            ? attached
            : -1;
    };
    let activeIndex = -1;
    for (let index = 0; index < tokens.length; index++) {
        if (finite(tokens[index]?.start, 0) > time)
            continue;
        const candidate = substantive(index);
        if (candidate !== -1)
            activeIndex = candidate;
    }
    if (activeIndex !== -1)
        return activeIndex;
    for (let index = 0; index < tokens.length; index++) {
        const candidate = substantive(index);
        if (candidate !== -1)
            return candidate;
    }
    return -1;
}
export function resolveCaptionPacingLineIndices(tokens, window) {
    if (!window)
        return null;
    const lineIndices = tokens.map((token) => Math.floor(finite(token.lineIndex, 0)));
    let hasCurrentLineToken = false;
    let currentLineIndex = 0;
    let currentSemanticLineIndex = null;
    for (let index = 0; index < tokens.length; index += 1) {
        if (!window.visibleTokenIndices.has(index))
            continue;
        const token = tokens[index];
        if (!token)
            continue;
        const lineIndex = Math.floor(finite(token.lineIndex, 0));
        if (hasCurrentLineToken && lineIndex !== currentSemanticLineIndex) {
            currentLineIndex += 1;
        }
        lineIndices[index] = currentLineIndex;
        currentSemanticLineIndex = lineIndex;
        hasCurrentLineToken = true;
    }
    return lineIndices;
}
export function resolveCaptionPacingWindow(tokens, style, time) {
    let wordsPerPage = finite(style.wordsPerPage, 0);
    if (wordsPerPage <= 0 && style.pacing === "word") {
        wordsPerPage = 1;
    }
    else if (wordsPerPage <= 0 && style.pacing === "phrase") {
        wordsPerPage = 3;
    }
    if (wordsPerPage <= 0)
        return null;
    const pacingGroups = [];
    for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        if (token?.hidden !== true &&
            token?.highlight !== false &&
            typeof token?.text === "string" &&
            token.text.trim() &&
            !isCaptionPunctuationOnly(token.text)) {
            const previousGroup = pacingGroups[pacingGroups.length - 1];
            if (token.keepWithPrevious === true && previousGroup) {
                previousGroup.push(index);
            }
            else {
                pacingGroups.push([index]);
            }
        }
    }
    if (pacingGroups.length === 0)
        return null;
    const attachmentTokens = tokens.map((token) => ({
        text: stringOr(token.text, ""),
    }));
    const rawActiveIndex = selectCaptionActiveTokenIndex(tokens, time);
    const activeIndex = getAttachedCaptionTokenIndex(attachmentTokens, rawActiveIndex);
    const activeOrdinal = pacingGroups.findIndex((group) => group.includes(activeIndex));
    if (activeOrdinal < 0)
        return null;
    const windowSize = Math.max(1, Math.floor(wordsPerPage));
    const windowStart = Math.floor(activeOrdinal / windowSize) * windowSize;
    const firstGroup = pacingGroups[windowStart];
    const lastGroup = pacingGroups[Math.min(windowStart + windowSize, pacingGroups.length) - 1];
    const firstIndex = firstGroup?.[0];
    const lastIndex = lastGroup?.[lastGroup.length - 1];
    if (firstIndex === undefined || lastIndex === undefined)
        return null;
    const visibleTokenIndices = new Set();
    for (let index = firstIndex; index <= lastIndex; index += 1) {
        visibleTokenIndices.add(index);
    }
    for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        if (token?.hidden !== true && token?.highlight === false) {
            visibleTokenIndices.add(index);
            continue;
        }
        if (token &&
            token.hidden !== true &&
            isCaptionPunctuationOnly(stringOr(token.text, "")) &&
            visibleTokenIndices.has(getAttachedCaptionTokenIndex(attachmentTokens, index))) {
            visibleTokenIndices.add(index);
        }
    }
    return {
        key: `${windowStart}:${windowSize}`,
        start: tokens[firstIndex]?.start,
        end: tokens[pacingGroups[windowStart + windowSize]?.[0] ?? -1]?.start,
        visibleTokenIndices,
    };
}
