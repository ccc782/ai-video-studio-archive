import { z } from "zod/v4";
import type { ToolContent } from "@chatcut/toolkit";
import type { PluginJson } from "./plugin-storage-contract";
export type PluginJsonSchema = Readonly<Record<string, unknown>>;
export declare const pluginToolIdSchema: z.ZodString;
export declare const pluginToolDescriptorSchema: z.ZodObject<{
    id: z.ZodString;
    description: z.ZodString;
    inputSchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    outputSchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    readOnly: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strict>;
export type PluginToolDescriptor = Readonly<z.infer<typeof pluginToolDescriptorSchema>>;
export type PluginToolExecution = Readonly<{
    signal: AbortSignal;
    taskId?: string;
}>;
export type PluginToolDefinition = Readonly<{
    id: string;
    description: string;
    inputSchema: PluginJsonSchema;
    outputSchema: PluginJsonSchema;
    readOnly?: boolean;
    execute(input: PluginJson, execution: PluginToolExecution): Promise<PluginJson> | PluginJson;
    /** Pure presentation of the validated value, including images for visual inspection. */
    render?(value: PluginJson): readonly ToolContent[];
}>;
export type PluginToolResult = Readonly<{
    value: PluginJson;
    content: readonly ToolContent[];
}>;
export declare const pluginToolResultSchema: z.ZodObject<{
    value: z.ZodJSONSchema;
    content: z.ZodArray<z.ZodDiscriminatedUnion<[z.ZodObject<{
        type: z.ZodLiteral<"text">;
        text: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        type: z.ZodLiteral<"image">;
        data: z.ZodString;
        mimeType: z.ZodEnum<{
            "image/png": "image/png";
            "image/jpeg": "image/jpeg";
            "image/webp": "image/webp";
            "image/gif": "image/gif";
        }>;
    }, z.core.$strict>, z.ZodObject<{
        type: z.ZodLiteral<"resource_link">;
        uri: z.ZodString;
        name: z.ZodString;
        mimeType: z.ZodOptional<z.ZodString>;
        description: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>], "type">>;
}, z.core.$strict>;
export type ProjectPluginTools = Readonly<{
    register(definition: PluginToolDefinition): () => void;
    list(): readonly PluginToolDescriptor[];
    subscribe(listener: () => void): () => void;
    call(id: string, input: PluginJson, options?: {
        signal?: AbortSignal;
        taskId?: string;
        contract?: PluginToolDescriptor;
    }): Promise<PluginToolResult>;
}>;
/** Use the existing lossless, bounded project JSON owner for cross-plugin values. */
export declare function snapshotPluginJson(value: unknown): PluginJson;
export declare function compilePluginSchema(schema: PluginJsonSchema): z.ZodType<unknown, unknown, z.core.$ZodTypeInternals<unknown, unknown>>;
export declare function compilePluginObjectSchema(schema: PluginJsonSchema): z.ZodObject<z.core.$ZodLooseShape, z.core.$strip>;
/** A contract fingerprint survives reloads and ignores object property insertion order. */
export declare function pluginToolContract(value: PluginToolDescriptor): string;
