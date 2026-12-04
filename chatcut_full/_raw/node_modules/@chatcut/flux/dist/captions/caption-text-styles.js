export function createCaptionTextStyleLines(tokens) {
    const lines = [];
    for (const token of tokens) {
        const lineIndex = Math.max(0, Math.floor(finite(token.lineIndex, 0)));
        let line = lines[lineIndex];
        if (!line) {
            line = { text: "", tokens: [] };
            lines[lineIndex] = line;
        }
        const tokenText = token.hidden === true ? "" : token.text;
        line.text += tokenText;
        line.tokens?.push({
            end: token.end,
            id: token.id,
            sourceTokenIds: token.sourceTokenIds,
            start: token.start,
            text: tokenText,
            timingSource: token.timingSource,
        });
    }
    return lines;
}
export function resolveCaptionTokenTextStyleSegments({ line, lineIndex, ranges, }) {
    const tokens = line.tokens ?? [];
    if (tokens.length === 0 || ranges.length === 0) {
        return tokens.map(() => []);
    }
    const applicable = resolveCaptionLineTextStyleRanges({
        line,
        lineIndex,
        ranges,
    });
    if (applicable.length === 0)
        return tokens.map(() => []);
    const tokenRanges = resolveCaptionLineTokenRanges(line);
    return tokenRanges.map((tokenRange) => {
        if (!tokenRange)
            return [];
        const boundaries = new Set([0, tokenRange.end - tokenRange.start]);
        for (const range of applicable) {
            const start = Math.max(tokenRange.start, range.startOffset);
            const end = Math.min(tokenRange.end, range.endOffset);
            if (start >= end)
                continue;
            boundaries.add(start - tokenRange.start);
            boundaries.add(end - tokenRange.start);
        }
        const sorted = [...boundaries].sort((left, right) => left - right);
        const segments = [];
        for (let index = 0; index < sorted.length - 1; index += 1) {
            const startOffset = sorted[index];
            const endOffset = sorted[index + 1];
            const absoluteStart = tokenRange.start + startOffset;
            const style = applicable.reduce((merged, range) => range.startOffset <= absoluteStart && absoluteStart < range.endOffset
                ? { ...merged, ...range.style }
                : merged, {});
            if (Object.keys(style).length > 0) {
                segments.push({ endOffset, startOffset, style });
            }
        }
        return segments;
    });
}
export function patchCaptionTextStyleSegments({ endOffset, patch, segments, startOffset, textLength, unsetFields = [], }) {
    const start = clampCaptionTextOffset(Math.min(startOffset, endOffset), textLength);
    const end = clampCaptionTextOffset(Math.max(startOffset, endOffset), textLength);
    if (start === end)
        return [...segments];
    const styles = expandCaptionTextStyleSegments(segments, textLength);
    for (let index = start; index < end; index += 1) {
        if (!patch) {
            styles[index] = {};
            continue;
        }
        const style = { ...styles[index], ...patch };
        for (const field of unsetFields)
            delete style[field];
        styles[index] = Object.fromEntries(Object.entries(style).filter(([, value]) => value !== undefined));
    }
    return compactCaptionTextStyles(styles);
}
export function remapCaptionTextStyleSegments({ nextText, previousText, segments, }) {
    if (nextText === previousText)
        return [...segments];
    const previousStyles = expandCaptionTextStyleSegments(segments, previousText.length);
    let prefixLength = 0;
    while (prefixLength < previousText.length &&
        prefixLength < nextText.length &&
        previousText[prefixLength] === nextText[prefixLength]) {
        prefixLength += 1;
    }
    let suffixLength = 0;
    while (suffixLength < previousText.length - prefixLength &&
        suffixLength < nextText.length - prefixLength &&
        previousText[previousText.length - 1 - suffixLength] ===
            nextText[nextText.length - 1 - suffixLength]) {
        suffixLength += 1;
    }
    const nextStyles = Array.from({ length: nextText.length });
    for (let index = 0; index < prefixLength; index += 1) {
        nextStyles[index] = previousStyles[index] ?? {};
    }
    const insertedStyle = previousStyles[Math.max(0, prefixLength - 1)] ??
        previousStyles[Math.min(prefixLength, previousStyles.length - 1)] ??
        {};
    for (let index = prefixLength; index < nextText.length - suffixLength; index += 1) {
        nextStyles[index] = insertedStyle;
    }
    for (let offset = 0; offset < suffixLength; offset += 1) {
        nextStyles[nextText.length - suffixLength + offset] =
            previousStyles[previousText.length - suffixLength + offset] ?? {};
    }
    return compactCaptionTextStyles(nextStyles.map((style) => style ?? {}));
}
export function getCaptionSelectionTextStyle({ baseStyle = {}, endOffset, segments, startOffset, textLength, }) {
    const start = clampCaptionTextOffset(Math.min(startOffset, endOffset), textLength);
    const end = clampCaptionTextOffset(Math.max(startOffset, endOffset), textLength);
    if (start === end)
        return { ...baseStyle };
    const styles = expandCaptionTextStyleSegments(segments, textLength, baseStyle).slice(start, end);
    const keys = new Set(styles.flatMap((style) => Object.keys(style)));
    const uniformStyle = {};
    for (const key of keys) {
        const value = styles[0]?.[key];
        if (value !== undefined && styles.every((style) => style[key] === value)) {
            Object.assign(uniformStyle, { [key]: value });
        }
    }
    return uniformStyle;
}
export function expandCaptionTextStyleSegments(segments, textLength, baseStyle = {}) {
    const styles = Array.from({ length: textLength });
    for (let index = 0; index < textLength; index += 1) {
        let style = { ...baseStyle };
        for (const segment of segments) {
            if (segment.startOffset <= index && index < segment.endOffset) {
                style = { ...style, ...segment.style };
            }
        }
        styles[index] = style;
    }
    return styles;
}
export function compactCaptionTextStyles(styles) {
    const segments = [];
    let startOffset = 0;
    while (startOffset < styles.length) {
        const style = styles[startOffset] ?? {};
        let endOffset = startOffset + 1;
        while (endOffset < styles.length &&
            captionTextStylesEqual(styles[endOffset] ?? {}, style)) {
            endOffset += 1;
        }
        if (Object.keys(style).length > 0) {
            segments.push({ endOffset, startOffset, style });
        }
        startOffset = endOffset;
    }
    return segments;
}
export function captionTextStyleRangeMatchesLine(range, lineIndex) {
    return range.lineIndex === lineIndex;
}
export function isCaptionTextStyleRangeResolved(range, lines) {
    const line = lines[range.lineIndex];
    return (line != null &&
        captionTextStyleRangeMatchesLine(range, range.lineIndex) &&
        resolveCaptionTextStyleRangeOffsets(range, line.text) != null);
}
export function resolveCaptionLineTokenRanges(line) {
    const ranges = [];
    let cursor = 0;
    for (const token of line.tokens ?? []) {
        const start = line.text.indexOf(token.text, cursor);
        if (start < 0) {
            ranges.push(null);
            continue;
        }
        const end = start + token.text.length;
        ranges.push({ end, start });
        cursor = end;
    }
    return ranges;
}
function resolveCaptionTextStyleRangeOffsets(range, lineText) {
    if (range.startOffset >= 0 &&
        range.endOffset > range.startOffset &&
        lineText.slice(range.startOffset, range.endOffset) === range.selectedText) {
        return {
            endOffset: range.endOffset,
            startOffset: range.startOffset,
        };
    }
    const matches = [];
    let cursor = 0;
    while (cursor <= lineText.length - range.selectedText.length) {
        const match = lineText.indexOf(range.selectedText, cursor);
        if (match < 0)
            break;
        matches.push(match);
        cursor = match + Math.max(1, range.selectedText.length);
    }
    if (matches.length !== 1)
        return null;
    return {
        endOffset: matches[0] + range.selectedText.length,
        startOffset: matches[0],
    };
}
export function resolveCaptionLineTextStyleRanges({ line, lineIndex, ranges, }) {
    return ranges.flatMap((range) => {
        if (!captionTextStyleRangeMatchesLine(range, lineIndex))
            return [];
        const offsets = resolveCaptionTextStyleRangeOffsets(range, line.text);
        return offsets ? [{ ...range, ...offsets }] : [];
    });
}
export function captionTextStylesEqual(left, right) {
    const keys = new Set(Object.keys(left));
    for (const key of Object.keys(right))
        keys.add(key);
    for (const key of keys) {
        const styleKey = key;
        if (left[styleKey] !== right[styleKey])
            return false;
    }
    return true;
}
function clampCaptionTextOffset(value, textLength) {
    return Math.max(0, Math.min(textLength, Math.floor(value)));
}
function finite(value, fallback) {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
