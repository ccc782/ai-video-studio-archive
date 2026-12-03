import { pushAsset } from "../../agent/project/push-asset-contract";
import type { McpSourceError } from "../mcp-error";
import { z } from "zod/v4";
import { pluginNativeToolNameSchema } from "./plugin-native-tools";
import type { ProjectWorker } from "@chatcut/harness/subagents";
import {
  pluginToolDescriptorSchema,
  pluginToolIdSchema,
  type PluginToolDescriptor,
  type PluginToolResult,
} from "./plugin-tools";

export const PLUGIN_AGENTS_CHANNEL = "chatcut:plugin-agents";
export const PLUGIN_AGENTS_EVENT = "chatcut:plugin-agents:event";
export const PLUGIN_AGENT_MAX_FILE_BYTES = 10 * 1024 * 1024;

export const pluginAgentFileSchema = z.strictObject({
  path: z
    .string()
    .min(1)
    .max(240)
    .refine(
      (value) =>
        value
          .split("/")
          .every(
            (part) =>
              part.length > 0 &&
              part !== "." &&
              part !== ".." &&
              !/[<>:"\\|?*\u0000-\u001f]/u.test(part) &&
              !/[. ]$/u.test(part),
          ),
      "Use a relative path with ordinary file names",
    ),
  content: z.string().max(14 * 1024 * 1024),
  encoding: z.enum(["utf8", "base64"]).default("utf8"),
});
export type PluginAgentFile = z.input<typeof pluginAgentFileSchema>;
/** Selected fields from the existing native asset-import contract. */
export const pluginAgentImportSchema = pushAsset.schema
  .pick({
    filePath: true,
    type: true,
    name: true,
    width: true,
    height: true,
    duration: true,
    properties: true,
    capabilities: true,
    folderId: true,
    mediaPoolVisibility: true,
  })
  .extend({
    assetId: z.string().uuid(),
    filePath: pluginAgentFileSchema.shape.path,
    type: pushAsset.schema.shape.type.unwrap().exclude(["font", "lut"]),
  })
  .strict();
export type PluginAgentImport = z.input<typeof pluginAgentImportSchema>;
export type PluginAgentImportResult = Readonly<{ assetId: string }>;

export const pluginAgentFilesSchema = z
  .array(pluginAgentFileSchema)
  .max(20)
  .refine(
    (files) =>
      files.reduce((total, file) => total + file.content.length, 0) <=
      14 * 1024 * 1024,
    "Encoded task inputs exceed 14 MiB",
  )
  .default([]);

export const pluginAgentStartSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  prompt: z.string().trim().min(1).max(32_000),
  /** Persistent task instructions, delivered in the worker's system context. */
  instructions: z.string().max(16_000).optional(),
  tools: z.array(pluginToolIdSchema).max(32).optional(),
  nativeTools: z
    .array(pluginNativeToolNameSchema)
    .max(pluginNativeToolNameSchema.options.length)
    .optional(),
  outputSchema: z.record(z.string(), z.unknown()).optional(),
  files: pluginAgentFilesSchema,
});
export type PluginAgentStart = z.input<typeof pluginAgentStartSchema>;
export const pluginAgentTaskConfigSchema = z.strictObject({
  instructions: z.string().max(16_000).optional(),
  tools: z.array(pluginToolDescriptorSchema).max(32).default([]),
  nativeTools: z
    .array(pluginNativeToolNameSchema)
    .max(pluginNativeToolNameSchema.options.length)
    .default([]),
  outputSchema: z.record(z.string(), z.unknown()).optional(),
});
export type PluginAgentTaskConfig = z.infer<typeof pluginAgentTaskConfigSchema>;
export type PluginAgentTask = Readonly<ProjectWorker>;
export type PluginAgentMessage = Readonly<{
  id: string;
  taskId: string;
  role: "user" | "assistant" | "tool";
  text: string;
  toolName?: string;
  /** A committed block replaces the provisional streamed block with this ID. */
  replaces?: string;
}>;
export type PluginAgentEvent =
  | { type: "task"; task: PluginAgentTask }
  | { type: "message"; message: PluginAgentMessage }
  | {
      type: "retry";
      taskId: string;
      attempt: number;
      maxRetries: number;
      delayMs: number;
      errorStatus: number | null;
    }
  | { type: "tool"; taskId: string; toolName: string };

/** Independent project/plugin workers. Their transcripts and files survive panel closure. */
export interface ProjectPluginAgents {
  /** Task tools include scoped files, bundled skill discovery and native HTML/Remotion source preview. */
  start(input: PluginAgentStart): Promise<PluginAgentTask>;
  list(): Promise<readonly PluginAgentTask[]>;
  get(taskId: string): Promise<PluginAgentTask>;
  messages(taskId: string): Promise<readonly PluginAgentMessage[]>;
  /** Reuses the worker's transcript and exclusive source directory. */
  continue(
    taskId: string,
    prompt: string,
    options?: { files?: PluginAgentFile[]; instructions?: string },
  ): Promise<PluginAgentTask>;
  cancel(taskId: string): Promise<PluginAgentTask>;
  /** Read a task file, bounded to 10 MiB. Base64 preserves binary output bytes. */
  readFile(
    taskId: string,
    path: string,
    options?: { encoding?: "utf8" | "base64" },
  ): Promise<string>;
  /** Resolve an existing task file to its host-owned absolute path for native bindings. */
  resolveFile(taskId: string, path: string): Promise<string>;
  /** Publish a task file through native import. Requires project.write. Reuse assetId to retry. */
  importAsset(
    taskId: string,
    input: PluginAgentImport,
  ): Promise<PluginAgentImportResult>;
  subscribe(listener: (event: PluginAgentEvent) => void): () => void;
  /** Embed the host's conversation UI. Returns synchronous mount cleanup. */
  mountChat(element: HTMLElement, options: { taskId: string }): () => void;
}

export const pluginAgentRequestSchema = z.discriminatedUnion("operation", [
  z.strictObject({
    operation: z.literal("import-asset"),
    taskId: z.string().uuid(),
    input: pluginAgentImportSchema,
  }),
  z.strictObject({
    operation: z.literal("start"),
    input: pluginAgentStartSchema.extend({
      toolDefinitions: z.array(pluginToolDescriptorSchema).max(32).optional(),
    }),
  }),
  z.strictObject({ operation: z.literal("list") }),
  z.strictObject({ operation: z.literal("get"), taskId: z.string().uuid() }),
  z.strictObject({
    operation: z.literal("messages"),
    taskId: z.string().uuid(),
  }),
  z.strictObject({
    operation: z.literal("continue"),
    taskId: z.string().uuid(),
    prompt: z.string().trim().min(1).max(32_000),
    instructions: pluginAgentTaskConfigSchema.shape.instructions,
    files: pluginAgentFilesSchema,
  }),
  z.strictObject({ operation: z.literal("cancel"), taskId: z.string().uuid() }),
  z.strictObject({
    operation: z.literal("resolve-file"),
    taskId: z.string().uuid(),
    path: pluginAgentFileSchema.shape.path,
  }),
  z.strictObject({
    operation: z.literal("read-file"),
    encoding: z.enum(["utf8", "base64"]).optional(),
    taskId: z.string().uuid(),
    path: pluginAgentFileSchema.shape.path,
  }),
]);
export type PluginAgentRequest = z.input<typeof pluginAgentRequestSchema>;
export type PluginAgentReply =
  | PluginAgentImportResult
  | PluginAgentTask
  | readonly PluginAgentTask[]
  | readonly PluginAgentMessage[]
  | string;
export interface PluginAgentsBridge {
  open(projectId: string, pluginId: string): Promise<string>;
  request(
    sessionId: string,
    request: PluginAgentRequest,
  ): Promise<PluginAgentReply>;
  close(sessionId: string): Promise<void>;
  respondTool(
    sessionId: string,
    callId: string,
    response: PluginAgentToolResponse,
  ): Promise<void>;
  onEvent(
    listener: (sessionId: string, event: PluginAgentBridgeEvent) => void,
  ): () => void;
}
/** Internal Electron transport. Errors remain plain data across contextBridge. */
export type PluginAgentTransportResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: McpSourceError };
export type PluginAgentsTransport = {
  [Method in keyof PluginAgentsBridge]: PluginAgentsBridge[Method] extends (
    ...args: infer Args
  ) => Promise<infer Result>
    ? (...args: Args) => Promise<PluginAgentTransportResult<Result>>
    : PluginAgentsBridge[Method];
};

export type PluginAgentToolResponse =
  | { ok: true; result: PluginToolResult }
  | { ok: false; error: McpSourceError };
export type PluginAgentBridgeEvent =
  | PluginAgentEvent
  | {
      type: "invoke-tool";
      callId: string;
      taskId: string;
      tool: PluginToolDescriptor;
      input: unknown;
    }
  | { type: "cancel-tool"; callId: string };
