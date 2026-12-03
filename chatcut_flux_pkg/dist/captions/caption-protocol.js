const styleKeys = [
    "backgroundColor",
    "color",
    "fontFamily",
    "fontSize",
    "fontStyle",
    "fontWeight",
    "textDecoration",
    "textShadow",
    "WebkitTextStrokeColor",
    "WebkitTextStrokeWidth",
];
function projectStyle(style) {
    const source = style;
    const projected = {};
    for (const key of styleKeys) {
        const value = source[key];
        if (typeof value === "string")
            projected[key] = value;
        if (typeof value === "number" && Number.isFinite(value)) {
            projected[key] =
                key === "fontSize" || key === "WebkitTextStrokeWidth"
                    ? `${value}px`
                    : String(value);
        }
    }
    return projected;
}
function freezeTree(value) {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
        for (const child of Object.values(value))
            freezeTree(child);
        Object.freeze(value);
    }
    return value;
}
/** Native caption timing is already in timeline space; source clocks are unavailable. */
export function createCaptionProtocolValue({ cueId, itemId, start, end, time, fps, words: inputWords, display, sequence, }) {
    if (!Number.isFinite(fps) || fps <= 0 || end <= start) {
        throw new RangeError("Invalid caption protocol timing");
    }
    const toFrame = (timestamp) => (timestamp * fps) / 1_000_000;
    const startFrame = toFrame(start);
    const endFrame = toFrame(end);
    const frame = toFrame(time);
    const lines = [];
    const linesByIndex = new Map();
    const words = [];
    for (const input of inputWords) {
        let line = linesByIndex.get(input.lineIndex);
        if (!line) {
            line = {
                text: "",
                rawText: "",
                languageCode: input.languageCode,
                styleSpans: [],
            };
            linesByIndex.set(input.lineIndex, line);
            lines.push(line);
        }
        const offset = line.rawText.length;
        const styleSpans = input.segments.flatMap((segment, index) => {
            const startOffset = Math.max(0, segment.startOffset);
            const endOffset = Math.min(input.rawText.length, segment.endOffset);
            if (endOffset <= startOffset)
                return [];
            return [
                {
                    id: `${input.id}:style:${index}`,
                    startOffset,
                    endOffset,
                    selectedText: input.rawText.slice(startOffset, endOffset),
                    style: projectStyle(segment.style),
                },
            ];
        });
        line.text += input.text;
        line.rawText += input.rawText;
        line.styleSpans.push(...styleSpans.map((span) => ({
            ...span,
            style: { ...span.style },
            startOffset: offset + span.startOffset,
            endOffset: offset + span.endOffset,
        })));
        if (!input.text.trim() || input.end <= input.start)
            continue;
        words.push({
            id: input.id,
            ...(input.wordGroupId ? { wordGroupId: input.wordGroupId } : {}),
            ...(input.emphasis === undefined
                ? {}
                : {
                    emphasis: input.emphasis,
                    emphasisSource: input.emphasisSource ?? "auto",
                }),
            text: input.text,
            rawText: input.rawText,
            styleSpans,
            timelineStartFrame: toFrame(input.start),
            timelineEndFrame: toFrame(input.end),
            sourceStartMs: null,
            sourceEndMs: null,
            confidence: null,
            speakerId: null,
            utteranceId: null,
        });
    }
    return freezeTree({
        status: "ready",
        ...(display ? { display: { ...display } } : {}),
        ...(sequence
            ? {
                sequence: {
                    ...sequence,
                    neighbors: sequence.neighbors.map((card) => ({ ...card })),
                },
            }
            : {}),
        cue: { id: cueId, programId: itemId },
        content: { text: lines.map((line) => line.text).join("\n"), lines, words },
        timing: { startFrame, endFrame, durationInFrames: endFrame - startFrame },
        source: {
            id: null,
            itemId,
            assetId: null,
            sourceTimeMs: null,
            range: null,
        },
        active: {
            frame,
            words: words.filter((word) => word.timelineStartFrame <= frame && frame < word.timelineEndFrame),
        },
    });
}
