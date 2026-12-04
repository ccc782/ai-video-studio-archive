import { add } from "../time.js";
export function isFrameInRange(range, frame) {
    return (frame >= range.startFrame &&
        frame < add(range.startFrame, range.durationFrames));
}
export function frameRangesOverlap(left, right) {
    const leftEnd = add(left.startFrame, left.durationFrames);
    const rightEnd = add(right.startFrame, right.durationFrames);
    return left.startFrame < rightEnd && right.startFrame < leftEnd;
}
