import { z } from "zod/v4";
import type { ToolContent } from "@chatcut/toolkit";
import type { PluginJson } from "./plugin-storage-contract";
import { encodePluginValue } from "./plugin-json";

export type PluginJsonSchema = Readonly<Record<string, unknown>>;
export const pluginToolIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9._-]{2,79}\/[a-z][a-z0-9_-]{0,63}$/);
export const pluginToolDescriptorSchema = z.strictObject({
  id: pluginToolIdSchema,
  description: z.string().trim().min(1).max(2000),
  inputSchema: z.record(z.string(), z.unknown()),
  outputSchema: z.record(z.string(), z.unknown()),
  readOnly: z.boolean().default(false),
});
export type PluginToolDescriptor = Readonly<
  z.infer<typeof pluginToolDescriptorSchema>
>;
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
  execute(
    input: PluginJson,
    execution: PluginToolExecution,
  ): Promise<PluginJson> | PluginJson;
  /** Pure presentation of the validated value, including images for visual inspection. */
  render?(value: PluginJson): readonly ToolContent[];
}>;
export type PluginToolResult = Readonly<{
  value: PluginJson;
  content: readonly ToolContent[];
}>;
export const pluginToolResultSchema = z.strictObject({
  value: z.json(),
  content: z
    .array(
      z.discriminatedUnion("type", [
        z.strictObject({
          type: z.literal("text"),
          text: z.string().max(2 * 1024 * 1024),
        }),
        z.strictObject({
          type: z.literal("image"),
          data: z.string().max(14 * 1024 * 1024),
          mimeType: z.enum([
            "image/png",
            "image/jpeg",
            "image/webp",
            "image/gif",
          ]),
        }),
        z.strictObject({
          type: z.literal("resource_link"),
          uri: z.string().max(4000),
          name: z.string().max(240),
          mimeType: z.string().optional(),
          description: z.string().optional(),
        }),
      ]),
    )
    .max(20)
    .refine(
      (content) =>
        content.reduce(
          (total, block) =>
            total +
            (block.type === "image"
              ? block.data.length
              : block.type === "text"
                ? block.text.length
                : 0),
          0,
        ) <=
        14 * 1024 * 1024,
      "Tool presentation exceeds 14 MiB",
    ),
});
export type ProjectPluginTools = Readonly<{
  register(definition: PluginToolDefinition): () => void;
  list(): readonly PluginToolDescriptor[];
  subscribe(listener: () => void): () => void;
  call(
    id: string,
    input: PluginJson,
    options?: {
      signal?: AbortSignal;
      taskId?: string;
      contract?: PluginToolDescriptor;
    },
  ): Promise<PluginToolResult>;
}>;

/** Use the existing lossless, bounded project JSON owner for cross-plugin values. */
export function snapshotPluginJson(value: unknown): PluginJson {
  return JSON.parse(
    new TextDecoder().decode(
      encodePluginValue("tool-value", value as PluginJson),
    ),
  ).value;
}
export function compilePluginSchema(schema: PluginJsonSchema) {
  const snapshot = snapshotPluginJson(schema) as Record<string, unknown>;
  return z.fromJSONSchema(snapshot);
}
export function compilePluginObjectSchema(schema: PluginJsonSchema) {
  const compiled = compilePluginSchema(schema);
  if (!(compiled instanceof z.ZodObject))
    throw new Error(
      "Tool inputs and task results require an object-rooted JSON Schema",
    );
  return compiled;
}
/** A contract fingerprint survives reloads and ignores object property insertion order. */
export function pluginToolContract(value: PluginToolDescriptor): string {
  const canonical = (node: unknown): unknown =>
    Array.isArray(node)
      ? node.map(canonical)
      : node && typeof node === "object"
        ? Object.fromEntries(
            Object.entries(node)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, child]) => [key, canonical(child)]),
          )
        : node;
  return JSON.stringify(canonical(value));
}
