export interface McpFailureContext {
    occurredAt: string;
    localCallId?: string;
    failureEventId?: string;
    failurePersisted?: boolean;
}
export interface McpSourceError {
    message: string;
    name?: string;
    type?: string;
    code?: string | number;
    stack?: string;
    cause?: McpSourceError;
    data?: unknown;
    dataEvidenceGap?: "not_json_data_or_exceeds_structure_budget";
    exitCode?: number;
    source?: string;
    stderr?: string;
    stdout?: string;
    status?: number;
    path?: string;
}
export interface McpWireError extends Partial<McpFailureContext> {
    code?: unknown;
    message?: unknown;
    error?: unknown;
}
export declare function isMcpCancellation(error: unknown, signal?: AbortSignal): boolean;
export declare function mcpFailureContext(value: unknown): McpFailureContext | undefined;
export declare function readMcpFailureContext(value: Partial<McpFailureContext>): McpFailureContext | undefined;
export declare function rememberMcpFailure(value: unknown, context: McpFailureContext): void;
export declare function restoreMcpError(value: McpWireError): Error;
export declare function serializeMcpError(value: unknown): McpSourceError;
