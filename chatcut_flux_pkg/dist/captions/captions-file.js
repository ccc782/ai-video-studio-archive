import { add, convertMicrosecondsToSeconds, convertNumberToMicroseconds, convertNumberToSeconds, convertSecondsToMicroseconds, max, min, } from "../time.js";
const MICROSECONDS_PER_MILLISECOND = 1_000;
const MICROSECONDS_PER_SECOND = 1_000_000;
export function parseCaptionsFile(text, filename) {
    const lowerFilename = filename.toLowerCase();
    if (lowerFilename.endsWith(".srt"))
        return parseSrt(text);
    if (lowerFilename.endsWith(".vtt"))
        return parseVtt(text);
    if (lowerFilename.endsWith(".ttml"))
        return parseTtml(text);
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("captions JSON must contain an object");
    }
    assertCaptionFileModel(value);
    return value;
}
function assertCaptionFileModel(value) {
    const model = value;
    if (!Array.isArray(model.tracks) || model.tracks.length === 0) {
        throw new Error("captions JSON must contain at least one track");
    }
    const trackIds = new Set();
    model.tracks.forEach((trackValue, trackIndex) => {
        const track = captionJsonObject(trackValue, `track ${trackIndex + 1}`);
        const trackId = captionJsonString(track.id, `track ${trackIndex + 1} id`);
        if (trackIds.has(trackId)) {
            throw new Error(`captions JSON contains duplicate track id ${trackId}`);
        }
        trackIds.add(trackId);
        if (!Array.isArray(track.cards)) {
            throw new Error(`caption track ${trackId} must contain cards`);
        }
        const cardIds = new Set();
        track.cards.forEach((cardValue, cardIndex) => {
            const card = captionJsonObject(cardValue, `card ${cardIndex + 1} in track ${trackId}`);
            const cardId = captionJsonString(card.id, `card ${cardIndex + 1} id in track ${trackId}`);
            if (cardIds.has(cardId)) {
                throw new Error(`caption track ${trackId} contains duplicate card id ${cardId}`);
            }
            cardIds.add(cardId);
            const start = captionJsonTime(card.start, `card ${cardId} start`);
            const end = captionJsonTime(card.end, `card ${cardId} end`);
            if (end <= start) {
                throw new Error(`caption card ${cardId} must end after it starts`);
            }
            if (!Array.isArray(card.tokens) || card.tokens.length === 0) {
                throw new Error(`caption card ${cardId} must contain tokens`);
            }
            const tokenIds = new Set();
            card.tokens.forEach((tokenValue, tokenIndex) => {
                const token = captionJsonObject(tokenValue, `token ${tokenIndex + 1} in card ${cardId}`);
                const tokenId = captionJsonString(token.id, `token ${tokenIndex + 1} id in card ${cardId}`);
                if (tokenIds.has(tokenId)) {
                    throw new Error(`caption card ${cardId} contains duplicate token id ${tokenId}`);
                }
                tokenIds.add(tokenId);
                captionJsonString(token.text, `token ${tokenId} text`);
                const tokenStart = captionJsonTime(token.start, `token ${tokenId} start`);
                const tokenEnd = captionJsonTime(token.end, `token ${tokenId} end`);
                if (tokenEnd < tokenStart) {
                    throw new Error(`caption token ${tokenId} ends before it starts`);
                }
            });
        });
    });
}
function captionJsonObject(value, name) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error(`caption ${name} must be an object`);
    }
    return value;
}
function captionJsonString(value, name) {
    if (typeof value !== "string" || value.length === 0) {
        throw new Error(`caption ${name} must be a non-empty string`);
    }
    return value;
}
function captionJsonTime(value, name) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
        throw new Error(`caption ${name} must be a non-negative integer number of microseconds`);
    }
    return convertNumberToMicroseconds(value);
}
export function parseSrt(text) {
    const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const blocks = normalized.split(/\n{2,}/).filter((block) => block.trim());
    const cards = blocks.map((block, index) => {
        const lines = block.trimEnd().split("\n");
        const timingIndex = lines.findIndex((line) => line.includes("-->"));
        if (timingIndex < 0)
            throw new Error(`SRT card ${index + 1} is missing a timing line`);
        const match = lines[timingIndex]?.match(/^\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})(?:\s+.*)?$/);
        if (!match)
            throw new Error(`SRT card ${index + 1} has invalid timing`);
        const start = timestampToTimelineTime(match.slice(1, 5));
        const end = timestampToTimelineTime(match.slice(5, 9));
        if (end <= start)
            throw new Error(`SRT card ${index + 1} must end after it starts`);
        const id = `srt-card-${index + 1}`;
        const textLines = lines.slice(timingIndex + 1);
        if (textLines.length === 0)
            throw new Error(`SRT card ${index + 1} contains no text`);
        return {
            end,
            id,
            start,
            tokens: textLines.map((line, lineIndex) => ({
                end,
                id: `${id}-line-${lineIndex + 1}`,
                lineIndex,
                start,
                text: line,
            })),
        };
    });
    if (cards.length === 0)
        throw new Error("SRT file contains no cards");
    return { tracks: [{ cards, id: "default", sourceTrackId: null }] };
}
export function parseVtt(text) {
    const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const lines = normalized.split("\n");
    if (!/^WEBVTT(?:[ \t].*)?$/.test(lines[0] ?? "")) {
        throw new Error("WebVTT file is missing its WEBVTT header");
    }
    let bodyStart = 1;
    while (bodyStart < lines.length && lines[bodyStart]?.trim())
        bodyStart += 1;
    const blocks = lines
        .slice(bodyStart + 1)
        .join("\n")
        .split(/\n{2,}/)
        .filter((block) => block.trim());
    const cards = [];
    for (const block of blocks) {
        const blockLines = block.trimEnd().split("\n");
        const firstLine = blockLines[0]?.trim() ?? "";
        if (firstLine === "NOTE" ||
            firstLine.startsWith("NOTE ") ||
            firstLine.startsWith("NOTE\t") ||
            firstLine === "STYLE" ||
            firstLine === "REGION") {
            continue;
        }
        const timingIndex = blockLines.findIndex((line) => line.includes("-->"));
        if (timingIndex < 0 || timingIndex > 1) {
            throw new Error(`WebVTT card ${cards.length + 1} is missing a timing line`);
        }
        const match = blockLines[timingIndex]?.match(/^\s*((?:\d{2,}:)?\d{2}:\d{2}\.\d{3})\s*-->\s*((?:\d{2,}:)?\d{2}:\d{2}\.\d{3})(?:[ \t]+.*)?$/);
        if (!match) {
            throw new Error(`WebVTT card ${cards.length + 1} has invalid timing`);
        }
        const start = webVttTimestampToTimelineTime(match[1] ?? "");
        const end = webVttTimestampToTimelineTime(match[2] ?? "");
        if (end <= start) {
            throw new Error(`WebVTT card ${cards.length + 1} must end after it starts`);
        }
        const id = `vtt-card-${cards.length + 1}`;
        const textLines = blockLines.slice(timingIndex + 1);
        if (textLines.length === 0) {
            throw new Error(`WebVTT card ${cards.length + 1} contains no text`);
        }
        cards.push({
            end,
            id,
            start,
            tokens: textLines.map((line, lineIndex) => ({
                end,
                id: `${id}-line-${lineIndex + 1}`,
                lineIndex,
                start,
                text: webVttPlainText(line),
            })),
        });
    }
    if (cards.length === 0)
        throw new Error("WebVTT file contains no cards");
    return { tracks: [{ cards, id: "default", sourceTrackId: null }] };
}
export function parseTtml(text) {
    const source = text.replace(/^\uFEFF/, "");
    if (/<!DOCTYPE\b|<!ENTITY\b/i.test(source)) {
        throw new Error("TTML DTDs and entities are not supported");
    }
    const tokens = source.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<[^>]*>|[^<]+/g) ?? [];
    const stack = [];
    const cards = [];
    let timing = {
        frameRate: 30,
        subFrameRate: 1,
        tickRate: 1,
    };
    let sawRoot = false;
    let activeCue;
    for (const token of tokens) {
        if (token.startsWith("<!--") || token.startsWith("<?"))
            continue;
        if (token.startsWith("<![CDATA[")) {
            appendTtmlText(token.slice(9, -3), activeCue);
            continue;
        }
        if (!token.startsWith("<")) {
            appendTtmlText(decodeXmlText(token), activeCue);
            continue;
        }
        if (/^<!/i.test(token))
            throw new Error("TTML contains unsupported XML");
        const closing = /^<\//.test(token);
        const selfClosing = /\/\s*>$/.test(token);
        const nameMatch = token.match(/^<\/?\s*([^\s/>]+)/);
        if (!nameMatch)
            throw new Error("TTML contains an invalid tag");
        const name = localXmlName(nameMatch[1] ?? "");
        if (closing) {
            const context = stack.pop();
            if (!context || context.name !== name) {
                throw new Error(`TTML has an unbalanced </${name}> tag`);
            }
            if (name === "p") {
                if (!activeCue)
                    throw new Error("TTML card state is invalid");
                cards.push(ttmlCueFromText(activeCue));
                activeCue = undefined;
            }
            continue;
        }
        const attributes = parseXmlAttributes(token, nameMatch[0]?.length ?? 0);
        if (!sawRoot) {
            if (name !== "tt")
                throw new Error("TTML root element must be <tt>");
            sawRoot = true;
            timing = readTtmlTimingParameters(attributes);
        }
        else if (stack.length === 0) {
            throw new Error("TTML must contain exactly one root element");
        }
        const parent = stack.at(-1);
        const parentBegin = parent?.begin ?? convertNumberToMicroseconds(0);
        const begin = add(parentBegin, parseOptionalTtmlTime(attributes.get("begin"), timing, convertNumberToMicroseconds(0)));
        const explicitEnd = attributes.get("end");
        const explicitDuration = attributes.get("dur");
        let end = parent?.end ?? null;
        if (explicitEnd) {
            const explicitEndTime = add(parentBegin, parseTtmlTime(explicitEnd, timing));
            end = end === null ? explicitEndTime : min(end, explicitEndTime);
        }
        if (explicitDuration) {
            const durationEnd = add(begin, parseTtmlTime(explicitDuration, timing));
            end = end === null ? durationEnd : min(end, durationEnd);
        }
        const preserveSpace = attributes.get("xml:space") === "preserve" ||
            (attributes.get("xml:space") !== "default" &&
                (parent?.preserveSpace ?? false));
        const context = { begin, end, name, preserveSpace };
        if (name === "p") {
            if (activeCue)
                throw new Error("TTML does not support nested <p> cards");
            if (end === null || end <= begin) {
                throw new Error(`TTML card ${cards.length + 1} has invalid timing`);
            }
            activeCue = {
                end,
                id: `ttml-card-${cards.length + 1}`,
                lines: [""],
                preserveSpace,
                start: begin,
            };
        }
        else if (name === "br" && activeCue) {
            activeCue.lines.push("");
        }
        if (!selfClosing)
            stack.push(context);
        else if (name === "p") {
            if (!activeCue)
                throw new Error("TTML card state is invalid");
            cards.push(ttmlCueFromText(activeCue));
            activeCue = undefined;
        }
    }
    if (!sawRoot)
        throw new Error("TTML root element must be <tt>");
    if (stack.length !== 0)
        throw new Error("TTML contains unclosed tags");
    if (cards.length === 0)
        throw new Error("TTML file contains no cards");
    return { tracks: [{ cards, id: "default", sourceTrackId: null }] };
}
function appendTtmlText(text, card) {
    if (!card)
        return;
    card.lines[card.lines.length - 1] += text;
}
function ttmlCueFromText(card) {
    const lines = card.lines.map((line) => card.preserveSpace ? line : line.replace(/\s+/g, " ").trim());
    if (lines.every((line) => line.length === 0)) {
        throw new Error(`TTML card ${card.id} contains no text`);
    }
    return {
        end: card.end,
        id: card.id,
        start: card.start,
        tokens: lines.map((line, lineIndex) => ({
            end: card.end,
            id: `${card.id}-line-${lineIndex + 1}`,
            lineIndex,
            start: card.start,
            text: line,
        })),
    };
}
function localXmlName(name) {
    return (name.split(":").at(-1) ?? "").toLowerCase();
}
function parseXmlAttributes(tag, openingLength) {
    const endLength = /\/\s*>$/.test(tag) ? 2 : 1;
    const source = tag.slice(openingLength, -endLength);
    const attributes = new Map();
    const pattern = /([^\s=]+)\s*=\s*(["'])([\s\S]*?)\2/g;
    let end = 0;
    for (const match of source.matchAll(pattern)) {
        if (source.slice(end, match.index).trim()) {
            throw new Error("TTML contains an invalid attribute");
        }
        const name = match[1] ?? "";
        if (attributes.has(name)) {
            throw new Error(`TTML contains duplicate attribute: ${name}`);
        }
        attributes.set(name, decodeXmlText(match[3] ?? ""));
        end = (match.index ?? 0) + match[0].length;
    }
    if (source.slice(end).trim()) {
        throw new Error("TTML contains an invalid attribute");
    }
    return attributes;
}
function decodeXmlText(value) {
    if (/&(?!(?:#x[0-9a-f]+|#\d+|amp|apos|gt|lt|quot);)/i.test(value)) {
        throw new Error("TTML contains an invalid or unsupported entity");
    }
    return value.replace(/&(#x[0-9a-f]+|#\d+|amp|apos|gt|lt|quot);/gi, (entity, body) => {
        if (body[0] === "#") {
            const hexadecimal = body[1]?.toLowerCase() === "x";
            const codePoint = Number.parseInt(body.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
            if (!Number.isInteger(codePoint) ||
                codePoint < 0 ||
                codePoint > 0x10ffff) {
                throw new Error(`TTML contains an invalid entity: ${entity}`);
            }
            return String.fromCodePoint(codePoint);
        }
        return ({ amp: "&", apos: "'", gt: ">", lt: "<", quot: '"' }[body.toLowerCase()] ?? entity);
    });
}
function readTtmlTimingParameters(attributes) {
    const frameRateValue = ttmlAttribute(attributes, "frameRate");
    let frameRate = frameRateValue ? Number(frameRateValue) : 30;
    const multiplier = ttmlAttribute(attributes, "frameRateMultiplier");
    if (multiplier) {
        const parts = multiplier.trim().split(/\s+/).map(Number);
        if (parts.length !== 2 ||
            !parts.every((part) => Number.isFinite(part) && part > 0)) {
            throw new Error("TTML has an invalid frameRateMultiplier");
        }
        frameRate *= (parts[0] ?? 1) / (parts[1] ?? 1);
    }
    const subFrameRate = Number(ttmlAttribute(attributes, "subFrameRate") ?? 1);
    const tickRate = Number(ttmlAttribute(attributes, "tickRate") ?? frameRate * subFrameRate);
    if (!Number.isFinite(frameRate) ||
        frameRate <= 0 ||
        !Number.isFinite(subFrameRate) ||
        subFrameRate <= 0 ||
        !Number.isFinite(tickRate) ||
        tickRate <= 0) {
        throw new Error("TTML has invalid timing parameters");
    }
    return { frameRate, subFrameRate, tickRate };
}
function ttmlAttribute(attributes, localName) {
    for (const [name, value] of attributes) {
        if (localXmlName(name) === localName.toLowerCase())
            return value;
    }
    return undefined;
}
function parseOptionalTtmlTime(value, timing, fallback) {
    return value === undefined ? fallback : parseTtmlTime(value, timing);
}
function parseTtmlTime(value, timing) {
    const clock = value
        .trim()
        .match(/^(\d+):(\d{2}):(\d{2})(?:(\.\d+)|:(\d+)(?:\.(\d+))?)?$/);
    if (clock) {
        const hours = Number(clock[1]);
        const minutes = Number(clock[2]);
        const secondPart = Number(clock[3]);
        if (minutes > 59 || secondPart > 59)
            throw new Error(`invalid TTML time: ${value}`);
        let resultSeconds = add(add(convertNumberToSeconds(hours * 3600), convertNumberToSeconds(minutes * 60)), convertNumberToSeconds(secondPart));
        if (clock[4])
            resultSeconds = add(resultSeconds, convertNumberToSeconds(Number(clock[4])));
        if (clock[5]) {
            const frames = Number(clock[5]);
            if (frames >= Math.ceil(timing.frameRate)) {
                throw new Error(`invalid TTML time: ${value}`);
            }
            resultSeconds = add(resultSeconds, convertNumberToSeconds(frames / timing.frameRate));
            if (clock[6]) {
                const subFrames = Number(clock[6]);
                if (subFrames >= timing.subFrameRate) {
                    throw new Error(`invalid TTML time: ${value}`);
                }
                resultSeconds = add(resultSeconds, convertNumberToSeconds(subFrames / (timing.frameRate * timing.subFrameRate)));
            }
        }
        return convertSecondsToMicroseconds(resultSeconds);
    }
    const offset = value.trim().match(/^(\d+(?:\.\d+)?)(h|ms|m|s|f|t)$/);
    if (!offset)
        throw new Error(`invalid TTML time: ${value}`);
    const amount = Number(offset[1]);
    const secondsByUnit = {
        f: 1 / timing.frameRate,
        h: 3600,
        m: 60,
        ms: 0.001,
        s: 1,
        t: 1 / timing.tickRate,
    };
    return convertSecondsToMicroseconds(convertNumberToSeconds(amount * (secondsByUnit[offset[2]] ?? 0)));
}
export function getCaptionsDurationInSeconds(model) {
    return convertMicrosecondsToSeconds(model.tracks
        .flatMap((track) => track.cards)
        .reduce((maximum, card) => max(maximum, card.end), convertNumberToMicroseconds(0)));
}
function timestampToTimelineTime(parts) {
    const [hours, minutes, seconds, milliseconds] = parts.map(Number);
    return add(add(add(convertNumberToMicroseconds((hours ?? 0) * 3_600 * MICROSECONDS_PER_SECOND), convertNumberToMicroseconds((minutes ?? 0) * 60 * MICROSECONDS_PER_SECOND)), convertNumberToMicroseconds((seconds ?? 0) * MICROSECONDS_PER_SECOND)), convertNumberToMicroseconds((milliseconds ?? 0) * MICROSECONDS_PER_MILLISECOND));
}
function webVttTimestampToTimelineTime(value) {
    const clock = value.split(":");
    const secondParts = clock.at(-1)?.split(".") ?? [];
    const seconds = Number(secondParts[0]);
    const milliseconds = Number(secondParts[1]);
    const minutes = Number(clock.at(-2));
    const hours = clock.length === 3 ? Number(clock[0]) : 0;
    if (!Number.isInteger(hours) ||
        !Number.isInteger(minutes) ||
        !Number.isInteger(seconds) ||
        !Number.isInteger(milliseconds) ||
        hours < 0 ||
        minutes < 0 ||
        minutes > 59 ||
        seconds < 0 ||
        seconds > 59 ||
        milliseconds < 0 ||
        milliseconds > 999) {
        throw new Error(`invalid WebVTT timestamp: ${value}`);
    }
    return add(add(add(convertNumberToMicroseconds(hours * 3_600 * MICROSECONDS_PER_SECOND), convertNumberToMicroseconds(minutes * 60 * MICROSECONDS_PER_SECOND)), convertNumberToMicroseconds(seconds * MICROSECONDS_PER_SECOND)), convertNumberToMicroseconds(milliseconds * MICROSECONDS_PER_MILLISECOND));
}
function webVttPlainText(value) {
    return value
        .replace(/<[^>]*>/g, "")
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&lrm;", "\u200e")
        .replaceAll("&rlm;", "\u200f")
        .replaceAll("&nbsp;", "\u00a0")
        .replaceAll("&amp;", "&");
}
