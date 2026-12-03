import { getCaptionTokenDisplayText } from "./caption-punctuation.js";
import { createCaptionTextStyleLines, resolveCaptionLineTextStyleRanges, resolveCaptionTokenTextStyleSegments, } from "./caption-text-styles.js";
import { detectWordLanguage, getTextAwareWordSeparator, } from "./line-breaking/language-detector.js";
import { captionWordTokenRanges, resolveProtocolEmphasis, } from "./caption-protocol-semantics.js";
export function captionProtocolDisplay(style) {
    return {
        ...(style.chineseScript === "simplified" ||
            style.chineseScript === "traditional"
            ? { chineseScript: style.chineseScript }
            : {}),
        punctuationMode: style.punctuationMode === "none" || style.punctuationMode === "default"
            ? style.punctuationMode
            : "all",
        textTransform: style.textTransform === "uppercase" ? "uppercase" : "none",
    };
}
// Build from authored tokens before wrapping and punctuation filtering discard characters.
export function prepareCaptionProtocolWords({ card, display, languageCode, mapStyle = (style) => style, }) {
    const tokens = card.tokens.filter((token) => token.hidden !== true);
    const sourceLines = createCaptionTextStyleLines(tokens);
    const indices = tokens.map((token) => token.lineIndex ?? 0);
    const sourceOffsets = new Map();
    const rawLines = [];
    const previousRaw = new Map();
    const previousDisplay = new Map();
    const lineWordIndices = new Map();
    const explicit = [];
    const segments = sourceLines.map((line, lineIndex) => line
        ? resolveCaptionTokenTextStyleSegments({
            line,
            lineIndex,
            ranges: card.textStyleRanges ?? [],
        })
        : []);
    const rangesByLine = sourceLines.map((line, lineIndex) => line
        ? resolveCaptionLineTextStyleRanges({
            line,
            lineIndex,
            ranges: card.textStyleRanges ?? [],
        })
        : []);
    const withinLine = new Map();
    const words = tokens.map((token, index) => {
        const lineIndex = indices[index];
        const line = rawLines[lineIndex] ?? {
            text: "",
            languageCode: token.languageCode ?? languageCode,
        };
        rawLines[lineIndex] = line;
        const previous = previousRaw.get(lineIndex);
        const prefix = previous
            ? getTextAwareWordSeparator(previous, token, detectWordLanguage(previous.text), detectWordLanguage(token.text))
            : "";
        const rawText = prefix + token.text;
        const rawStart = line.text.length;
        line.text += rawText;
        previousRaw.set(lineIndex, token);
        const sourceStart = sourceOffsets.get(lineIndex) ?? 0;
        sourceOffsets.set(lineIndex, sourceStart + token.text.length);
        const ranges = rangesByLine[lineIndex] ?? [];
        for (const range of ranges) {
            if (range.emphasis === undefined)
                continue;
            const start = Math.max(sourceStart, range.startOffset);
            const end = Math.min(sourceStart + token.text.length, range.endOffset);
            if (start < end)
                explicit.push({
                    lineIndex,
                    startOffset: rawStart + prefix.length + start - sourceStart,
                    endOffset: rawStart + prefix.length + end - sourceStart,
                    emphasis: range.emphasis,
                });
        }
        const localIndex = withinLine.get(lineIndex) ?? 0;
        withinLine.set(lineIndex, localIndex + 1);
        let text = getCaptionTokenDisplayText({
            chineseScript: display.chineseScript,
            index,
            punctuationMode: display.punctuationMode,
            tokenLineIndices: indices,
            tokens,
        });
        if (display.textTransform === "uppercase")
            text = text.toUpperCase();
        const preceding = previousDisplay.get(lineIndex);
        const separator = preceding && text
            ? getTextAwareWordSeparator(preceding, { text }, detectWordLanguage(preceding.text), detectWordLanguage(text))
            : "";
        if (text)
            previousDisplay.set(lineIndex, { text });
        const members = lineWordIndices.get(lineIndex) ?? [];
        members.push(index);
        lineWordIndices.set(lineIndex, members);
        return {
            id: token.id,
            text: separator + text,
            rawText,
            start: token.start,
            end: token.end,
            lineIndex,
            languageCode: token.languageCode ?? languageCode,
            segments: (segments[lineIndex]?.[localIndex] ?? []).map((segment) => ({
                startOffset: prefix.length + segment.startOffset,
                endOffset: prefix.length + segment.endOffset,
                style: mapStyle(segment.style),
            })),
        };
    });
    const emphasis = resolveProtocolEmphasis(rawLines, explicit);
    for (const [lineIndex, members] of lineWordIndices) {
        const lineWords = members.map((index) => words[index]);
        for (const [start, end] of captionWordTokenRanges(lineWords.map((word) => ({ text: word.rawText })))) {
            for (let index = start; index < end; index++) {
                lineWords[index].wordGroupId = `${card.id}:${lineIndex}:${start}`;
            }
        }
        let offset = 0;
        for (const word of lineWords) {
            const end = offset + word.rawText.length;
            word.emphasis = false;
            word.emphasisSource = "auto";
            for (const range of emphasis) {
                if (range.lineIndex === lineIndex &&
                    range.startOffset < end &&
                    range.endOffset > offset) {
                    word.emphasis = range.emphasis;
                    word.emphasisSource = range.source;
                }
            }
            offset = end;
        }
    }
    return words;
}
