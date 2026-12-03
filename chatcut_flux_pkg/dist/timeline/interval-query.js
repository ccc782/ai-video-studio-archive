import { add, subtract, max, round, convertNumberToFrame, } from "../time.js";
import { lowerBoundBy } from "../lower-bound.js";
/** Snapshot for repeated half-open overlap tests against arbitrary intervals. */
export function createTimelineIntervalQuery(intervals) {
    const sorted = intervals
        .map((interval) => ({
        startFrame: interval.startFrame,
        endFrame: add(interval.startFrame, interval.durationFrames),
    }))
        .sort((a, b) => a.startFrame - b.startFrame);
    const maxEnds = [];
    let maximum = -Infinity;
    for (const interval of sorted) {
        maximum = Math.max(maximum, interval.endFrame);
        maxEnds.push(maximum);
    }
    function overlaps(startFrame, durationFrames) {
        const endFrame = add(startFrame, durationFrames);
        const low = lowerBoundBy(sorted.length, (index) => sorted[index].startFrame, endFrame);
        return low > 0 && maxEnds[low - 1] > startFrame;
    }
    return {
        overlapsRange(input) {
            return (input.durationFrames > 0 &&
                overlaps(input.startFrame, input.durationFrames));
        },
        containsInteriorFrame(frame) {
            return overlaps(frame, convertNumberToFrame(0));
        },
        /** Matches endpoint candidates and lower-time ties used by timeline dragging. */
        findClosestAvailableStart(input) {
            const durationFrames = max(convertNumberToFrame(1), round(input.durationFrames));
            const desiredStart = max(convertNumberToFrame(0), round(input.startFrame));
            if (!overlaps(desiredStart, durationFrames))
                return desiredStart;
            let best = null;
            let distance = Infinity;
            function consider(value) {
                const candidate = max(convertNumberToFrame(0), round(value));
                const nextDistance = Math.abs(candidate - desiredStart);
                if (nextDistance > distance ||
                    (nextDistance === distance && best !== null && candidate >= best))
                    return;
                if (overlaps(candidate, durationFrames))
                    return;
                best = candidate;
                distance = nextDistance;
            }
            if (input.fallbackStartFrame != null)
                consider(input.fallbackStartFrame);
            for (const interval of sorted) {
                consider(interval.endFrame);
                consider(subtract(interval.startFrame, durationFrames));
            }
            return best;
        },
    };
}
