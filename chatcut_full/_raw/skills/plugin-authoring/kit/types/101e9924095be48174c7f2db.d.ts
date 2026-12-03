import type { ToolError } from "./tool-error";
import { z } from "zod";
export type ToolSurface = "builtin" | "acp" | "external";
/** Business contracts explicitly declare their allowed entry points. */
export interface ToolContract {
    name: string;
    description: string;
    descriptions?: Readonly<Record<string, string>>;
    presentError?: (error: ToolError, model?: string) => string;
    schema: z.ZodType;
    meta?: ToolMetadata;
    surfaces: readonly ToolSurface[];
}
export declare function isToolSurfaceAllowed(tool: {
    name?: string;
    surfaces?: readonly ToolSurface[];
}, surface: ToolSurface): boolean;
export type ToolCategory = "fs" | "meta" | "read" | "submit" | "write";
export interface ToolMetadata {
    category: ToolCategory;
    /** Inline-result budget for supporting hosts; the handler still owns its output limit. */
    maxResultSizeChars?: number;
    destructive?: boolean;
    idempotent?: boolean;
    openWorld?: boolean;
    readOnly: boolean;
    searchHint: string;
}
export interface ToolContentText {
    type: "text";
    text: string;
}
export interface ToolContentImage {
    type: "image";
    data: string;
    mimeType: string;
}
export interface ToolContentResourceLink {
    type: "resource_link";
    description?: string;
    mimeType?: string;
    name: string;
    uri: string;
}
export type ToolContent = ToolContentImage | ToolContentResourceLink | ToolContentText;
export interface ChatCutToolResult {
    content: ToolContent[];
    isError?: boolean;
    structuredContent?: Record<string, unknown>;
    _meta?: Record<string, unknown>;
}
type ZodRawShape = Record<string, z.ZodType>;
type InferShape<Schema extends ZodRawShape> = {
    [K in keyof Schema]: z.infer<Schema[K]>;
};
export interface ToolDefinition<Schema extends ZodRawShape = ZodRawShape> {
    name: string;
    description: string;
    presentError?: (error: ToolError, model?: string) => string;
    /** Exact model IDs override the default description; execution stays shared. */
    descriptions?: Readonly<Record<string, string>>;
    inputSchema: Schema;
    /** Preserve object-level validation when a contract cannot be reduced to its shape. */
    inputObjectSchema?: z.ZodObject<Schema>;
    /** Generic host tools without a business contract retain their existing exposure. */
    surfaces?: readonly ToolSurface[];
    meta: ToolMetadata;
}
export interface ToolInvocationContext {
    model?: string;
}
export interface ChatCutTool<Schema extends ZodRawShape = ZodRawShape> extends ToolDefinition<Schema> {
    handler: (args: InferShape<Schema>, extra: unknown, context?: ToolInvocationContext) => Promise<ChatCutToolResult>;
}
/** Exact declared model overrides only. MCP manifests may omit a description; business contracts require one. */
/** MCP's draft-7 tuple output is rejected by compatible providers expecting 2020-12. */
export declare function withPortableInputSchema<Schema extends z.ZodType>(schema: Schema): Schema;
export declare function selectToolDescription(tool: {
    description?: string;
    descriptions?: Readonly<Record<string, string>>;
}, model?: string): string;
export {};
