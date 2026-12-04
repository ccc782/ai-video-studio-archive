export const MICROSECONDS_PER_SECOND = 1_000_000;
const MILLISECONDS_PER_SECOND = 1_000;
/** Brand a microsecond value at a raw data or arithmetic boundary. */
export function convertNumberToMicroseconds(value) {
    if (!Number.isFinite(value))
        throw new RangeError("Invalid timeline time");
    return value;
}
export function convertNumberToSeconds(value) {
    if (!Number.isFinite(value))
        throw new RangeError("Invalid seconds");
    return value;
}
export function convertNumberToMilliseconds(value) {
    if (!Number.isFinite(value))
        throw new RangeError("Invalid milliseconds");
    return value;
}
/** Brand a frame value at a raw data or arithmetic boundary. */
export function convertNumberToFrame(value) {
    if (!Number.isFinite(value))
        throw new RangeError("Invalid frame");
    return value;
}
export function max(first, second) {
    return first > second ? first : second;
}
export function min(first, second) {
    return first < second ? first : second;
}
export function round(value) {
    return Math.round(value);
}
export function floor(value) {
    return Math.floor(value);
}
export function ceil(value) {
    return Math.ceil(value);
}
export function add(first, second) {
    return (first + second);
}
export function subtract(first, second) {
    return (first - second);
}
export function multiply(value, factor) {
    return (value * factor);
}
export function divide(value, divisor) {
    return (value / divisor);
}
export function convertFramePositionToMicroseconds(value, frameRate) {
    if (!Number.isFinite(frameRate) || frameRate <= 0) {
        throw new RangeError("Invalid frame rate");
    }
    return convertNumberToMicroseconds((value * MICROSECONDS_PER_SECOND) / frameRate);
}
export function convertFrameToMicroseconds(value, frameRate) {
    return round(convertFramePositionToMicroseconds(value, frameRate));
}
export function convertFrameRangeToMicroseconds(startFrame, durationFrames, frameRate) {
    return subtract(convertFrameToMicroseconds(add(startFrame, durationFrames), frameRate), convertFrameToMicroseconds(startFrame, frameRate));
}
export function convertMicrosecondsToFrame(value, frameRate) {
    return round(convertMicrosecondsToFramePosition(value, frameRate));
}
export function convertMicrosecondsToFramePosition(value, frameRate) {
    if (!Number.isFinite(frameRate) || frameRate <= 0) {
        throw new RangeError("Invalid frame rate");
    }
    return convertNumberToFrame((value * frameRate) / MICROSECONDS_PER_SECOND);
}
export function bucketMicroseconds(value, bucketsPerSecond) {
    if (!Number.isFinite(bucketsPerSecond) || bucketsPerSecond <= 0) {
        throw new RangeError("Invalid bucket rate");
    }
    const bucket = Math.floor((round(value) * bucketsPerSecond) / MICROSECONDS_PER_SECOND);
    return round(convertNumberToMicroseconds((bucket * MICROSECONDS_PER_SECOND) / bucketsPerSecond));
}
export function convertSecondsToMicroseconds(value) {
    return convertNumberToMicroseconds(Math.round(value * MICROSECONDS_PER_SECOND));
}
export function convertMillisecondsToMicroseconds(value) {
    return convertNumberToMicroseconds(Math.round(value * 1_000));
}
export function convertMicrosecondsToMilliseconds(value) {
    return convertNumberToMilliseconds(value / 1_000);
}
export function convertMicrosecondsToSeconds(value) {
    return convertNumberToSeconds(value / MICROSECONDS_PER_SECOND);
}
export function convertSecondsToMilliseconds(value) {
    return convertNumberToMilliseconds(value * MILLISECONDS_PER_SECOND);
}
export function convertMillisecondsToSeconds(value) {
    return convertNumberToSeconds(value / MILLISECONDS_PER_SECOND);
}
export function convertFrameToSeconds(value, frameRate) {
    return convertNumberToSeconds(value / frameRate);
}
export function convertFrameToMilliseconds(value, frameRate) {
    return convertNumberToMilliseconds((value * MILLISECONDS_PER_SECOND) / frameRate);
}
export function convertSecondsToFrame(value, frameRate) {
    return round(convertNumberToFrame(value * frameRate));
}
export function convertMillisecondsToFrame(value, frameRate) {
    return round(convertNumberToFrame((value * frameRate) / MILLISECONDS_PER_SECOND));
}
