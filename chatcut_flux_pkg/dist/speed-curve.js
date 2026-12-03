import { add, max, subtract, multiply, divide, round, convertNumberToMicroseconds, } from "./time.js";
export const MIN_CURVE_SPEED = 0.1;
export const MAX_CURVE_SPEED = 10;
export const MAX_CURVE_POINTS = 32;
const cache = new WeakMap();
const ZERO = convertNumberToMicroseconds(0);
export function validateSpeedCurve(curve) {
    if (curve.mode !== "curve" ||
        !["linear", "smooth"].includes(curve.interpolation) ||
        curve.points.length < 2 ||
        curve.points.length > MAX_CURVE_POINTS ||
        curve.points.some((point, index) => !Number.isFinite(point.sourceTimestamp) ||
            point.sourceTimestamp < ZERO ||
            !Number.isFinite(point.rate) ||
            point.rate < MIN_CURVE_SPEED ||
            point.rate > MAX_CURVE_SPEED ||
            (index > 0 &&
                point.sourceTimestamp <= curve.points[index - 1].sourceTimestamp))) {
        throw new Error("Invalid speed curve: use 2–32 ordered sourceTimestamp points and rates from 0.1× to 10×.");
    }
}
export function curveSpeedAtSource(curve, source) {
    const points = curve.points;
    if (source <= points[0].sourceTimestamp)
        return points[0].rate;
    for (let index = 1; index < points.length; index++) {
        const right = points[index];
        const left = points[index - 1];
        if (source > right.sourceTimestamp)
            continue;
        let t = subtract(source, left.sourceTimestamp) /
            subtract(right.sourceTimestamp, left.sourceTimestamp);
        if (curve.interpolation === "smooth")
            t = t * t * (3 - 2 * t);
        return left.rate + (right.rate - left.rate) * t;
    }
    return points.at(-1).rate;
}
// Integrate reciprocal speed in source space; retain sub-microsecond precision
// until the render boundary so small source intervals remain strictly monotone.
function curveMap(curve) {
    const existing = cache.get(curve);
    if (existing)
        return existing;
    validateSpeedCurve(curve);
    const result = [
        { time: ZERO, source: curve.points[0].sourceTimestamp },
    ];
    let time = ZERO;
    const totalSpan = subtract(curve.points.at(-1).sourceTimestamp, curve.points[0].sourceTimestamp);
    const integrationTolerance = convertNumberToMicroseconds(1);
    const mappingTolerance = convertNumberToMicroseconds(10);
    for (let index = 1; index < curve.points.length; index++) {
        const left = curve.points[index - 1];
        const right = curve.points[index];
        const span = subtract(right.sourceTimestamp, left.sourceTimestamp);
        const rateAt = (source) => curveSpeedAtSource(curve, source);
        const integrate = (start, end) => multiply(subtract(end, start), (1 / rateAt(start) +
            4 / rateAt(divide(add(start, end), 2)) +
            1 / rateAt(end)) /
            6);
        const appendInterval = (start, end) => {
            const middle = divide(add(start, end), 2);
            const width = subtract(end, start);
            const startRate = rateAt(start);
            const endRate = rateAt(end);
            const minRate = Math.min(startRate, endRate);
            const maxRate = Math.max(startRate, endRate);
            const t = Math.max(subtract(start, left.sourceTimestamp) / span, Math.min(0.5, subtract(end, left.sourceTimestamp) / span));
            const slope = Math.abs(right.rate - left.rate) *
                (curve.interpolation === "smooth" ? 6 * t * (1 - t) : 1);
            // Bound the chord error by max |d(1/rate)/dsource| * width² / 8.
            // Multiplying by maxRate also bounds inverse-map source error.
            const mappingError = multiply(width, (slope * (width / span) * Math.max(1, maxRate)) /
                (8 * minRate * minRate));
            const coarse = integrate(start, end);
            const fine = add(integrate(start, middle), integrate(middle, end));
            const correction = divide(subtract(fine, coarse), 15);
            const budget = multiply(integrationTolerance, width / totalSpan);
            if (middle > start &&
                middle < end &&
                (mappingError > mappingTolerance ||
                    correction > budget ||
                    correction < multiply(budget, -1))) {
                appendInterval(start, middle);
                appendInterval(middle, end);
                return;
            }
            const duration = curve.interpolation === "linear"
                ? multiply(width, startRate === endRate
                    ? 1 / startRate
                    : Math.log1p((endRate - startRate) / startRate) /
                        (endRate - startRate))
                : add(fine, correction);
            time = add(time, duration);
            const previous = result.at(-1);
            if (time > previous.time && end > previous.source)
                result.push({ time, source: end });
        };
        appendInterval(left.sourceTimestamp, right.sourceTimestamp);
    }
    cache.set(curve, result);
    return result;
}
function interpolate(map, value, from) {
    const to = from === "time" ? "source" : "time";
    let low = 0;
    let high = map.length - 1;
    while (low + 1 < high) {
        const middle = (low + high) >> 1;
        if (map[middle][from] <= value)
            low = middle;
        else
            high = middle;
    }
    const left = map[low];
    const right = map[high];
    const fraction = subtract(value, left[from]) / subtract(right[from], left[from]);
    return add(left[to], multiply(subtract(right[to], left[to]), fraction));
}
function outputAtSource(curve, source) {
    const map = curveMap(curve);
    const first = map[0];
    const last = map.at(-1);
    if (source <= first.source)
        return divide(subtract(source, first.source), curve.points[0].rate);
    if (source >= last.source)
        return add(last.time, divide(subtract(source, last.source), curve.points.at(-1).rate));
    return interpolate(map, source, "source");
}
export function mediaSpeedCurve(item) {
    return item.speed?.mode === "curve" &&
        (!("enabled" in item.speed) || item.speed.enabled)
        ? item.speed
        : undefined;
}
/** Constant fallback for render conversion; curves execute through their compiled map. */
export function constantSpeedRate(item) {
    return item.speed?.mode === "constant" &&
        (!("enabled" in item.speed) || item.speed.enabled)
        ? item.speed.rate
        : 1;
}
function curveOf(item) {
    return "playbackRate" in item ? undefined : mediaSpeedCurve(item);
}
function rateOf(item) {
    return "playbackRate" in item ? item.playbackRate : constantSpeedRate(item);
}
/** Increasing source clock used to derive the selected interval, independent of direction. */
export function sourceTimeAtOutput(item, output) {
    if ("timeMap" in item && item.timeMap?.length)
        return add(item.sourceIn, interpolate(item.timeMap, output, "time"));
    const curve = curveOf(item);
    if (!curve)
        return add(item.sourceIn, multiply(output, rateOf(item)));
    const map = curveMap(curve);
    const time = add(outputAtSource(curve, item.sourceIn), output);
    const last = map.at(-1);
    if (time <= ZERO)
        return add(map[0].source, multiply(time, curve.points[0].rate));
    if (time >= last.time)
        return add(last.source, multiply(subtract(time, last.time), curve.points.at(-1).rate));
    return interpolate(map, time, "time");
}
/** Maps output boundaries into original asset coordinates without sampling bias. */
export function assetBoundaryAtOutput(item, output, duration) {
    return sourceTimeAtOutput(item, item.direction === "reverse" ? subtract(duration, output) : output);
}
/** Returns the ordered original asset interval used by an output range. */
export function assetRangeAtOutput(item, start, end, duration) {
    const a = assetBoundaryAtOutput(item, start, duration);
    const b = assetBoundaryAtOutput(item, end, duration);
    return a <= b ? { start: a, end: b } : { start: b, end: a };
}
/** Selects the original display interval immediately before a reverse boundary. */
export function assetTimeAtOutput(item, output, duration) {
    const source = assetBoundaryAtOutput(item, output, duration);
    return item.direction === "reverse"
        ? max(ZERO, subtract(source, convertNumberToMicroseconds(1)))
        : source;
}
export function setClipReversed(item, reversed) {
    if ((item.direction === "reverse") === reversed)
        return item;
    const edited = { ...item };
    if (reversed)
        edited.direction = "reverse";
    else
        delete edited.direction;
    return edited;
}
/** Inverse of assetBoundaryAtOutput; used by source-indexed analysis markers. */
export function outputTimeAtAsset(item, source, duration) {
    const output = outputTimeAtSource(item, source);
    return item.direction === "reverse" ? subtract(duration, output) : output;
}
/** Render timing retains original asset coordinates and a forward speed map. */
export function compileClipTiming(item, duration) {
    return {
        direction: item.direction,
        sourceIn: item.sourceIn,
        timeMap: compileTimeMap(item, duration),
    };
}
export function outputTimeAtSource(item, source) {
    if ("timeMap" in item && item.timeMap?.length)
        return round(interpolate(item.timeMap, subtract(source, item.sourceIn), "source"));
    const curve = curveOf(item);
    return round(curve
        ? subtract(outputAtSource(curve, source), outputAtSource(curve, item.sourceIn))
        : divide(subtract(source, item.sourceIn), rateOf(item)));
}
export function compileTimeMap(item, duration) {
    const curve = curveOf(item);
    if (!curve)
        return undefined;
    const start = outputAtSource(curve, item.sourceIn);
    const end = {
        time: round(duration),
        source: subtract(sourceTimeAtOutput(item, duration), item.sourceIn),
    };
    const points = [{ time: ZERO, source: ZERO }];
    for (const point of curveMap(curve)) {
        const next = {
            time: round(subtract(point.time, start)),
            source: round(subtract(point.source, item.sourceIn)),
        };
        const previous = points.at(-1);
        if (next.time > previous.time &&
            next.time < end.time &&
            next.source > previous.source &&
            next.source < end.source)
            points.push(next);
    }
    points.push(end);
    return points;
}
