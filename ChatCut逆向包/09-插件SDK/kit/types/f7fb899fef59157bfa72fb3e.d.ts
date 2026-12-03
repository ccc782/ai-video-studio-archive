import type { HostProcess } from "./host-crash.js";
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
/**
 * Load state of a persisted asset. Absence means ready; the failure reason
 * lives in the asset's error instead of being encoded in this string.
 */
export type Status = "failed" | "pending";
export type FluxLogLevel = "error" | "fatal" | "info" | "unknown" | "verbose" | "warning";
export interface FluxLogEvent {
    droppedBefore: number;
    file: string;
    hostName?: string;
    level: FluxLogLevel;
    line: number;
    message: string;
    processId: number;
    severity: number;
    threadId: number;
    timestampMs: number;
    truncated: boolean;
}
export type Progress = number & {
    readonly __unit: "progress";
};
export type JsonValue = JsonValue[] | boolean | null | number | string | {
    [key: string]: JsonValue;
};
/** Machine-readable code and source identifiers use lower-case kebab-case. */
export interface FluxError {
    code: string;
    engineCode?: string;
    exitCode?: number | null;
    hostProcess?: HostProcess;
    line?: number;
    message: string;
    operation?: string;
    path?: string;
    signal?: string | null;
    source: string;
    stderrTail?: string;
    stderrTailTruncated?: boolean;
}
export type OptionalProperties<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
