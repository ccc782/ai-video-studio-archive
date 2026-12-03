import { z } from "zod/v4";
import type { ToolContent } from "@chatcut/toolkit";
import type { PluginAgentTransportResult } from "./plugin-agents";

export const PLUGIN_NATIVE_TOOLS_CHANNEL = "chatcut:plugin-native-tools";
export const pluginNativeToolNameSchema = z.enum([
  "inspect_asset",
  "estimate_generation",
  "submit_image",
  "submit_video",
  "submit_generation_batch",
  "track_progress",
  "inspect_item",
  "edit_item",
  "read_captions",
  "edit_captions",
  "preview_timeline",
  "export",
]);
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
  importFiles?(
    files: readonly File[],
    options?: { skipTranscription?: boolean; signal?: AbortSignal },
  ): Promise<PluginNativeToolResult>;
  list(): Promise<readonly PluginNativeToolDescriptor[]>;
  call(
    name: PluginNativeToolName,
    input: Readonly<Record<string, unknown>>,
    options?: { signal?: AbortSignal },
  ): Promise<PluginNativeToolResult>;
}>;

export const pluginNativeOwnerSchema = z.strictObject({
  projectId: z.string().uuid(),
  pluginId: z.string(),
  revision: z.string().regex(/^[a-f0-9]{64}$/),
});
export type PluginNativeOwner = z.infer<typeof pluginNativeOwnerSchema>;
export const pluginNativeRequestSchema = z.discriminatedUnion("operation", [
  pluginNativeOwnerSchema.extend({ operation: z.literal("list") }),
  pluginNativeOwnerSchema.extend({
    operation: z.literal("import-files"),
    callId: z.string().uuid(),
    filePaths: z.array(z.string().min(1)).min(1),
    skipTranscription: z.boolean().optional(),
  }),
  pluginNativeOwnerSchema.extend({
    operation: z.literal("call"),
    callId: z.string().uuid(),
    name: pluginNativeToolNameSchema,
    input: z.record(z.string(), z.unknown()),
  }),
  z.strictObject({
    operation: z.literal("cancel"),
    callId: z.string().uuid(),
  }),
]);
export type PluginNativeRequest = z.input<typeof pluginNativeRequestSchema>;
export type PluginNativeToolsTransport = {
  request(
    request: PluginNativeRequest,
  ): Promise<
    PluginAgentTransportResult<
      readonly PluginNativeToolDescriptor[] | PluginNativeToolResult | void
    >
  >;
};
