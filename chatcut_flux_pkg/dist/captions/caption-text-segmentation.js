import { attachCaptionPunctuationTokens, isCaptionOpeningPunctuationOnly, isCaptionPunctuationOnly, } from "./caption-punctuation.js";
const CJK_LAYOUT_CHAR_RE = /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/u;
const LATIN_NUMBER_LAYOUT_CHAR_RE = /[\p{Script=Latin}\p{N}]/u;
export function countCjkTextChars(text) {
    return Array.from(text).filter((char) => CJK_LAYOUT_CHAR_RE.test(char))
        .length;
}
export function getDisplaySegmentDurationWeight(segment) {
    const textChars = Array.from(segment).filter((char) => /[\p{L}\p{N}]/u.test(char)).length;
    return textChars > 0 ? textChars : 0.25;
}
export function segmentCaptionTextForTiming(text) {
    const trimmed = text.trim();
    if (!CJK_LAYOUT_CHAR_RE.test(trimmed)) {
        return trimmed.split(/\s+/u).filter((segment) => segment.length > 0);
    }
    const Segmenter = Intl
        .Segmenter;
    if (typeof Segmenter !== "function")
        return segmentCjkCaptionText(trimmed);
    const segments = Array.from(new Segmenter(undefined, { granularity: "word" }).segment(trimmed), (entry) => entry.segment.trim()).filter((segment) => segment.length > 0);
    return segments.length > 0
        ? attachCaptionPunctuationTokens(segments)
        : attachCaptionPunctuationTokens(segmentCjkCaptionText(trimmed));
}
export function segmentCjkCaptionText(text) {
    const segments = [];
    let latinRun = "";
    const flushLatinRun = () => {
        if (latinRun.length === 0)
            return;
        segments.push(latinRun);
        latinRun = "";
    };
    for (const char of Array.from(text.trim())) {
        if (/\s/u.test(char)) {
            flushLatinRun();
            continue;
        }
        if (CJK_LAYOUT_CHAR_RE.test(char)) {
            flushLatinRun();
            segments.push(char);
            continue;
        }
        if (LATIN_NUMBER_LAYOUT_CHAR_RE.test(char)) {
            latinRun += char;
            continue;
        }
        flushLatinRun();
        segments.push(char);
    }
    flushLatinRun();
    return segments;
}
export function splitCjkCaptionWordsForDisplay(words) {
    return words.flatMap(splitCaptionWordForDisplayTiming);
}
export function splitCaptionWordsForDisplayTiming(words) {
    return words.flatMap(splitCaptionWordForDisplayTiming);
}
export function extendCaptionReplacementHeadsWithHiddenTails(words) {
    const nextWords = [...words];
    for (let index = 0; index < nextWords.length; index += 1) {
        const head = nextWords[index];
        if (!head?.displayReplacementHead)
            continue;
        if (head.hidden || head.text.trim().length === 0)
            continue;
        let end = head.end;
        let sourceTimelineEnd = head.sourceTimelineEnd;
        let hasTail = false;
        const tailIndexes = [];
        const groupKey = head.replacementGroupKey ?? null;
        for (let tailIndex = index + 1; tailIndex < nextWords.length; tailIndex += 1) {
            const tail = nextWords[tailIndex];
            if (!tail?.displayReplacementTail)
                break;
            const tailGroupKey = tail.replacementGroupKey ?? null;
            if (groupKey !== null &&
                tailGroupKey !== null &&
                tailGroupKey !== groupKey) {
                break;
            }
            hasTail = true;
            tailIndexes.push(tailIndex);
            end = Math.max(end, tail.end);
            if (sourceTimelineEnd !== undefined ||
                tail.sourceTimelineEnd !== undefined) {
                sourceTimelineEnd = Math.max(sourceTimelineEnd ?? Number.NEGATIVE_INFINITY, tail.sourceTimelineEnd ?? Number.NEGATIVE_INFINITY);
            }
        }
        if (!hasTail)
            continue;
        if (end === head.end && sourceTimelineEnd === head.sourceTimelineEnd) {
            continue;
        }
        nextWords[index] = {
            ...head,
            end,
            ...(sourceTimelineEnd !== undefined &&
                sourceTimelineEnd !== Number.NEGATIVE_INFINITY
                ? { sourceTimelineEnd }
                : {}),
        };
        for (const tailIndex of tailIndexes) {
            const tail = nextWords[tailIndex];
            nextWords[tailIndex] = {
                ...tail,
                end,
                start: Math.max(head.start, end - 1),
                ...(sourceTimelineEnd !== undefined &&
                    sourceTimelineEnd !== Number.NEGATIVE_INFINITY
                    ? { sourceTimelineEnd }
                    : {}),
            };
        }
        const afterTailIndex = tailIndexes[tailIndexes.length - 1] + 1;
        const nextVisible = nextWords[afterTailIndex];
        if (nextVisible && !nextVisible.displayReplacementTail) {
            nextWords[afterTailIndex] = {
                ...nextVisible,
                hardBreakBefore: nextVisible.hardBreakBefore ?? true,
            };
        }
    }
    return nextWords;
}
function segmentCaptionDisplayText(text) {
    const Segmenter = Intl
        .Segmenter;
    const hasCjk = CJK_LAYOUT_CHAR_RE.test(text);
    const entries = hasCjk && typeof Segmenter === "function"
        ? Array.from(new Segmenter(undefined, { granularity: "word" }).segment(text))
        : Array.from(text.matchAll(hasCjk
            ? /[\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]|[\p{Script=Latin}\p{N}]+|[^\s]/gu
            : /\S+/gu), (match) => ({ index: match.index, segment: match[0] }));
    const segments = [];
    let openingStart = null;
    for (const entry of entries) {
        if (!entry.segment.trim())
            continue;
        const endOffset = entry.index + entry.segment.length;
        if (hasCjk && isCaptionOpeningPunctuationOnly(entry.segment)) {
            openingStart ??= entry.index;
            continue;
        }
        // A closing mark after an opening mark belongs to that pending interval,
        // rather than moving ahead of the opening mark onto the previous word.
        if (hasCjk &&
            isCaptionPunctuationOnly(entry.segment) &&
            openingStart === null &&
            segments.length > 0) {
            segments[segments.length - 1].endOffset = endOffset;
        }
        else {
            segments.push({ startOffset: openingStart ?? entry.index, endOffset });
            openingStart = null;
        }
    }
    if (openingStart !== null) {
        if (segments.length > 0)
            segments[segments.length - 1].endOffset = text.length;
        else
            segments.push({ startOffset: openingStart, endOffset: text.length });
    }
    return segments;
}
function splitCaptionWordForDisplayTiming(word) {
    if (word.hidden || word.text.trim().length === 0)
        return [word];
    const hasCjkText = countCjkTextChars(word.text) >= 2;
    const hasInlinePhrase = /\s/u.test(word.text.trim());
    if (!hasCjkText && !hasInlinePhrase) {
        return [word];
    }
    const segments = segmentCaptionDisplayText(word.text);
    if (segments.length <= 1)
        return [word];
    const duration = Math.max(0, word.end - word.start);
    const weights = segments.map(({ startOffset, endOffset }) => getDisplaySegmentDurationWeight(word.text.slice(startOffset, endOffset)));
    const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
    let elapsedWeight = 0;
    return segments.map((segment, index) => {
        const segmentStart = index === 0 ? 0 : segment.startOffset;
        const segmentEnd = segments[index + 1]?.startOffset ?? word.text.length;
        const start = index === 0 || totalWeight <= 0 || duration === 0
            ? word.start
            : Math.round(word.start + (duration * elapsedWeight) / totalWeight);
        elapsedWeight += weights[index];
        const end = index === segments.length - 1 || totalWeight <= 0 || duration === 0
            ? word.end
            : Math.round(word.start + (duration * elapsedWeight) / totalWeight);
        const next = {
            ...word,
            displayReplacementHead: index === 0 ? word.displayReplacementHead : undefined,
            end,
            forcePageBreak: index === 0 ? word.forcePageBreak : undefined,
            hardBreakBefore: index === 0 ? word.hardBreakBefore : undefined,
            ignorePauseBefore: index === 0 ? word.ignorePauseBefore : undefined,
            textStyleSegments: sliceCaptionTextStyleSegments(word.textStyleSegments ?? [], segmentStart, segmentEnd),
            // Continuations of a replacement chunk are page-glued so the
            // engine cannot re-split a manual card inside its own text; ordinary
            // ASR-word segments stay free so natural pagination can break there.
            keepWithPrevious: index === 0
                ? word.keepWithPrevious
                : word.displayReplacementHead
                    ? true
                    : undefined,
            start,
            text: word.text.slice(segmentStart, segmentEnd),
        };
        if (typeof next.id === "string") {
            next.id = `${next.id}:${hasCjkText ? "cjk" : "display"}-${index}`;
        }
        if ("rawText" in next)
            next.rawText = next.text;
        return next;
    });
}
function sliceCaptionTextStyleSegments(segments, startOffset, endOffset) {
    return segments.flatMap((segment) => {
        const start = Math.max(startOffset, segment.startOffset);
        const end = Math.min(endOffset, segment.endOffset);
        if (start >= end)
            return [];
        return [
            {
                ...segment,
                endOffset: end - startOffset,
                startOffset: start - startOffset,
            },
        ];
    });
}
