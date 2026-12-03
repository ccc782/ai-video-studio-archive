/** Structural units match Flux contracts; this package has no Flux/native dependency. */
export type Microseconds = number & {
    readonly __unit: "microseconds";
};
export type Frame = number & {
    readonly __unit: "frame";
};
export type Seconds = number & {
    readonly __unit: "seconds";
};
export type Milliseconds = number & {
    readonly __unit: "milliseconds";
};
type TimeUnit = Frame | Microseconds | Milliseconds | Seconds;
export declare const MICROSECONDS_PER_SECOND = 1000000;
/** Brand a microsecond value at a raw data or arithmetic boundary. */
export declare function convertNumberToMicroseconds(value: number): Microseconds;
export declare function convertNumberToSeconds(value: number): Seconds;
export declare function convertNumberToMilliseconds(value: number): Milliseconds;
/** Brand a frame value at a raw data or arithmetic boundary. */
export declare function convertNumberToFrame(value: number): Frame;
export declare function max<T extends TimeUnit>(first: T, second: NoInfer<T>): T;
export declare function min<T extends TimeUnit>(first: T, second: NoInfer<T>): T;
export declare function abs<T extends TimeUnit>(value: T): T;
export declare function round<T extends TimeUnit>(value: T): T;
export declare function floor<T extends TimeUnit>(value: T): T;
export declare function ceil<T extends TimeUnit>(value: T): T;
export declare function add<T extends TimeUnit>(first: T, second: NoInfer<T>): T;
export declare function subtract<T extends TimeUnit>(first: T, second: NoInfer<T>): T;
export declare function multiply<T extends TimeUnit>(value: T, factor: number): T;
export declare function divide<T extends TimeUnit>(value: T, divisor: number): T;
export declare function convertFramePositionToMicroseconds(value: Frame, frameRate: number): Microseconds;
export declare function convertFrameToMicroseconds(value: Frame, frameRate: number): Microseconds;
export declare function convertFrameRangeToMicroseconds(startFrame: Frame, durationFrames: Frame, frameRate: number): Microseconds;
export declare function convertMicrosecondsToFrame(value: Microseconds, frameRate: number): Frame;
export declare function convertMicrosecondsToFramePosition(value: Microseconds, frameRate: number): Frame;
export declare function bucketMicroseconds(value: Microseconds, bucketsPerSecond: number): Microseconds;
/** Preserve fractional source positions without duration rounding. */
export declare function convertSecondPositionToMicroseconds(value: Seconds): Microseconds;
export declare function convertSecondsToMicroseconds(value: Seconds): Microseconds;
export declare function convertMillisecondsToMicroseconds(value: Milliseconds): Microseconds;
/** Preserve fractional source positions; unlike the duration conversion, do not round. */
export declare function convertMillisecondPositionToMicroseconds(value: Milliseconds): Microseconds;
export declare function convertMicrosecondsToMilliseconds(value: Microseconds): Milliseconds;
export declare function convertMicrosecondsToSeconds(value: Microseconds): Seconds;
export declare function convertSecondsToMilliseconds(value: Seconds): Milliseconds;
export declare function convertMillisecondsToSeconds(value: Milliseconds): Seconds;
export declare function convertFrameToSeconds(value: Frame, frameRate: number): Seconds;
export declare function convertFrameToMilliseconds(value: Frame, frameRate: number): Milliseconds;
export declare function convertSecondsToFrame(value: Seconds, frameRate: number): Frame;
export declare function convertMillisecondsToFrame(value: Milliseconds, frameRate: number): Frame;
export {};
