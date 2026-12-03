import { z } from "zod";
import type { ChatCutTool, ToolSurface, ToolInvocationContext } from "./tool";
/** The execution contract also accepts tools without ChatCut business metadata. */
export type DispatchTool = Pick<ChatCutTool<any>, "name" | "description" | "descriptions" | "inputSchema" | "inputObjectSchema" | "handler" | "surfaces" | "presentError"> & Partial<Pick<ChatCutTool<any>, "meta">> & {
    annotations?: Record<string, boolean>;
    searchHint?: string;
};
/** One set of handlers shared by SDK adapters; each invocation executes once. */
export declare class Toolkit {
    private readonly options;
    private readonly groups;
    constructor(groups: Record<string, readonly DispatchTool[]>, options: {
        surface: ToolSurface;
        isToolAllowed?: (name: string) => boolean;
        isToolAlwaysLoaded?: (name: string) => boolean;
    });
    /** SDK registries may prepare unavailable schemas; dispatch still checks the gate. */
    definitions(model?: string, options?: {
        includeUnavailable?: boolean;
    }): {
        annotations: Record<string, boolean> | undefined;
        alwaysLoad: boolean;
        searchHint: string | undefined;
        meta?: import("./tool").ToolMetadata | undefined;
        surfaces?: readonly ToolSurface[] | undefined;
        inputObjectSchema?: z.ZodObject<any, z.core.$strip> | undefined;
        group: string;
        name: string;
        description: string;
        inputSchema: any;
    }[];
    dispatch(group: string, name: string, args: unknown, extra?: unknown, context?: ToolInvocationContext): Promise<import("./tool").ChatCutToolResult>;
    /** Trusted SDK adapters only: args must already be parsed by this tool's schema.
     * Parsing twice would repeat transforms and preprocessors.
     */
    dispatchValidated(group: string, name: string, args: unknown, extra?: unknown, context?: ToolInvocationContext): Promise<import("./tool").ChatCutToolResult>;
    private isOnSurface;
    private isAllowed;
}
