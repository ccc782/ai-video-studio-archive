export type ToolErrorDetails = Readonly<Record<string, unknown>>;
/** Known tool failure; presentation belongs to its tool contract. */
export declare class ToolError extends Error {
    readonly code?: string;
    readonly details?: ToolErrorDetails;
    readonly error: string;
    readonly hint?: string;
    constructor(message: string, options?: string | {
        code?: string;
        details?: ToolErrorDetails;
        cause?: unknown;
        hint?: string;
    });
}
/** A process boundary preserves known/unknown identity independently of business code. */
export interface ToolErrorEnvelope {
    kind: "tool" | "unknown";
    message: string;
    code?: string;
    details?: ToolErrorDetails;
}
export declare function serializeToolError(error: unknown): ToolErrorEnvelope;
export declare function parseToolErrorEnvelope(value: unknown): ToolErrorEnvelope | undefined;
export declare function restoreToolError(value: ToolErrorEnvelope): Error;
export declare class ToolAccessDeniedError extends ToolError {
    readonly group: string;
    readonly toolName: string;
    constructor(group: string, toolName: string);
}
