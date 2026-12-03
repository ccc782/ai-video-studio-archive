import { effectiveSpeed } from "../item-controls.js";
import { captionProcessingSignature } from "../captions/caption-templates.js";
import { add, ceil, convertFrameRangeToMicroseconds, convertFrameToMicroseconds, convertMicrosecondsToFrame, convertNumberToFrame, convertNumberToMicroseconds, max, } from "../time.js";
const timelineBounds = new WeakMap();
function itemEnd(item) {
    return ceil(add(item.startFrame, item.durationFrames));
}
function endRange(items, first, last) {
    if (first === last)
        return { last, end: itemEnd(items[first]) };
    const middle = Math.floor((first + last) / 2);
    const left = endRange(items, first, middle);
    const right = endRange(items, middle + 1, last);
    return { last, left, right, end: max(left.end, right.end) };
}
function replaceEnd(range, index, end) {
    if (!range.left || !range.right)
        return { ...range, end };
    const left = index <= range.left.last ? replaceEnd(range.left, index, end) : range.left;
    const right = index > range.left.last ? replaceEnd(range.right, index, end) : range.right;
    return { ...range, left, right, end: max(left.end, right.end) };
}
function captionDuration(timeline, frameRate) {
    const captions = timeline.captionTracks
        ? timeline.captionTracks
            .filter((track) => track.sourceTrackId === null)
            .flatMap((track) => track.items)
        : (timeline.captions?.captionModel?.tracks
            .filter((track) => track.sourceTrackId === null)
            .flatMap((track) => track.cards) ?? []);
    const end = captions.reduce((end, card) => Math.max(end, card.end), 0);
    return ceil(convertMicrosecondsToFrame(convertNumberToMicroseconds(end), frameRate));
}
/** The full projection builds these facts once. Timing edits only replace the changed bounds. */
export function timelineDurationFrames(timeline, frameRate) {
    return getTimelineBounds(timeline, frameRate).duration;
}
function getTimelineBounds(timeline, frameRate) {
    const existing = timelineBounds.get(timeline);
    if (existing?.frameRate === frameRate)
        return existing;
    const items = Object.values(timeline.items);
    const positions = new Map();
    const supported = !timeline.pixelEffects.length &&
        !timeline.audioEffects.length &&
        !timeline.pixelTransitions.length &&
        !timeline.audioTransitions.length &&
        !timeline.captions?.mask &&
        !timeline.captionSettings?.mask &&
        !items.some((item) => item.type === "timeline" || item.type === "motion-graphic") &&
        captionProcessingSignature(timeline.captions) === "[]";
    if (supported) {
        for (const track of [...timeline.videoTracks, ...timeline.audioTracks]) {
            track.items.forEach((id, index) => positions.set(id, { track, index }));
        }
    }
    const captionEnd = captionDuration(timeline, frameRate);
    const range = supported && items.length
        ? endRange(items, 0, items.length - 1)
        : undefined;
    const mediaEnd = range?.end ??
        items.reduce((end, item) => max(end, itemEnd(item)), convertNumberToFrame(1));
    const bounds = {
        frameRate,
        captionEnd,
        duration: max(max(convertNumberToFrame(1), captionEnd), mediaEnd),
        endRange: range,
        itemOrder: new Map(supported ? items.map((item, index) => [item.id, index]) : []),
        positions,
        supported,
    };
    timelineBounds.set(timeline, bounds);
    return bounds;
}
function isLinearMedia(item) {
    if (!item || (item.type !== "video" && item.type !== "audio"))
        return undefined;
    const speed = effectiveSpeed(item);
    if (item.enabled === false ||
        item.direction === "reverse" ||
        (speed && speed.mode !== "constant") ||
        item.animation ||
        (item.processing &&
            Object.values(item.processing).some((value) => value.enabled)) ||
        ("mask" in item && item.mask) ||
        ("colorGrade" in item && item.colorGrade) ||
        ("stabilization" in item && item.stabilization) ||
        ("appearance" in item &&
            item.appearance &&
            Object.keys(item.appearance).length))
        return undefined;
    return item;
}
export function convertClipTiming(before, after, frameRate, patches) {
    if (!frameRate ||
        !patches.length ||
        before.id !== after.id ||
        before.projectId !== after.projectId ||
        !patches.every(({ path, op }) => op === "replace" &&
            path.length === 3 &&
            path[0] === "items" &&
            typeof path[1] === "string" &&
            (path[2] === "startFrame" ||
                path[2] === "durationFrames" ||
                path[2] === "sourceIn")))
        return undefined;
    const bounds = getTimelineBounds(before, frameRate);
    let updatedRange = bounds.endRange;
    if (!bounds.supported || !updatedRange)
        return undefined;
    const items = [];
    const trackIds = new Set();
    for (const id of new Set(patches.map(({ path }) => String(path[1])))) {
        const previous = isLinearMedia(before.items[id]);
        const item = isLinearMedia(after.items[id]);
        const position = bounds.positions.get(id);
        const order = bounds.itemOrder.get(id);
        if (!previous ||
            !item ||
            item.type !== previous.type ||
            item.assetId !== previous.assetId ||
            !position ||
            order === undefined ||
            trackIds.has(position.track.id) ||
            !Number.isSafeInteger(item.startFrame) ||
            !Number.isSafeInteger(item.durationFrames) ||
            item.startFrame < 0 ||
            item.durationFrames <= 0 ||
            !Number.isFinite(item.sourceIn) ||
            item.sourceIn < 0)
            return undefined;
        const { track, index } = position;
        const left = before.items[track.items[index - 1]];
        const right = before.items[track.items[index + 1]];
        const end = itemEnd(item);
        if ((left && itemEnd(left) > item.startFrame) ||
            (right && end > right.startFrame))
            return undefined;
        if (item.type === "audio" &&
            (track.audioDucking ||
                (before.smoothAudioCuts &&
                    ((left &&
                        (itemEnd(left) === previous.startFrame) !==
                            (itemEnd(left) === item.startFrame)) ||
                        (right &&
                            (right.startFrame === itemEnd(previous)) !==
                                (right.startFrame === end))))))
            return undefined;
        trackIds.add(track.id);
        updatedRange = replaceEnd(updatedRange, order, end);
        items.push({
            itemId: id,
            start: convertFrameToMicroseconds(item.startFrame, frameRate),
            duration: convertFrameRangeToMicroseconds(item.startFrame, item.durationFrames, frameRate),
            sourceIn: item.sourceIn,
        });
    }
    const duration = max(max(convertNumberToFrame(1), bounds.captionEnd), updatedRange.end);
    timelineBounds.set(after, { ...bounds, endRange: updatedRange, duration });
    return {
        type: "clip.timing.set",
        items,
        timelineDuration: convertFrameToMicroseconds(duration, frameRate),
    };
}
