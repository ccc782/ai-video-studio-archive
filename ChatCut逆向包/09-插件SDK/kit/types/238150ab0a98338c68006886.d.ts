import { z } from "zod/v4";
import type { ToolContent } from "@chatcut/toolkit";
import type { PluginAgentTransportResult } from "./plugin-agents";
export declare const PLUGIN_NATIVE_TOOLS_CHANNEL = "chatcut:plugin-native-tools";
export declare const pluginNativeToolNameSchema: z.ZodEnum<{
    inspect_asset: "inspect_asset";
    estimate_generation: "estimate_generation";
    submit_image: "submit_image";
    submit_video: "submit_video";
    submit_generation_batch: "submit_generation_batch";
    track_progress: "track_progress";
    inspect_item: "inspect_item";
    edit_item: "edit_item";
    read_captions: "read_captions";
    edit_captions: "edit_captions";
    preview_timeline: "preview_timeline";
    export: "export";
}>;
export type PluginNativeToolName = z.infer<typeof pluginNativeToolNameSchema>;
export type PluginNativeToolDescriptor = Readonly<{
    name: PluginNativeToolName;
    description: string;
    inputSchema: Readonly<Record<string, unknown>>;
    readOnly: boolean;
}>;
/** The existing native tool result, including model-visible images and job IDs. */
export type PluginNativeToolResult = {
    content: ToolContent[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
};
export type ProjectPluginNativeTools = Readonly<{
    /** Import user-selected native Files through the existing project importer. */
    importFiles?(files: readonly File[], options?: {
        skipTranscription?: boolean;
        signal?: AbortSignal;
    }): Promise<PluginNativeToolResult>;
    list(): Promise<readonly PluginNativeToolDescriptor[]>;
    call(name: PluginNativeToolName, input: Readonly<Record<string, unknown>>, options?: {
        signal?: AbortSignal;
    }): Promise<PluginNativeToolResult>;
}>;
export declare const pluginNativeOwnerSchema: z.ZodObject<{
    projectId: z.ZodString;
    pluginId: z.ZodString;
    revision: z.ZodString;
}, z.core.$strict>;
export type PluginNativeOwner = z.infer<typeof pluginNativeOwnerSchema>;
export declare const pluginNativeRequestSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    projectId: z.ZodString;
    pluginId: z.ZodString;
    revision: z.ZodString;
    operation: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    projectId: z.ZodString;
    pluginId: z.ZodString;
    revision: z.ZodString;
    operation: z.ZodLiteral<"import-files">;
    callId: z.ZodString;
    filePaths: z.ZodArray<z.ZodString>;
    skipTranscription: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strict>, z.ZodObject<{
    projectId: z.ZodString;
    pluginId: z.ZodString;
    revision: z.ZodString;
    operation: z.ZodLiteral<"call">;
    callId: z.ZodString;
    name: z.ZodEnum<{
        inspect_asset: "inspect_asset";
        estimate_generation: "estimate_generation";
        submit_image: "submit_image";
        submit_video: "submit_video";
        submit_generation_batch: "submit_generation_batch";
        track_progress: "track_progress";
        inspect_item: "inspect_item";
        edit_item: "edit_item";
        read_captions: "read_captions";
        edit_captions: "edit_captions";
        preview_timeline: "preview_timeline";
        export: "export";
    }>;
    input: z.ZodRecord<z.ZodString, z.ZodUnknown>;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"cancel">;
    callId: z.ZodString;
}, z.core.$strict>], "operation">;
export type PluginNativeRequest = z.input<typeof pluginNativeRequestSchema>;
export type PluginNativeToolsTransport = {
    request(request: PluginNativeRequest): Promise<PluginAgentTransportResult<readonly PluginNativeToolDescriptor[] | PluginNativeToolResult | void>>;
};
