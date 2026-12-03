import type { McpSourceError } from "../mcp-error";
import { z } from "zod/v4";
import type { ProjectWorker } from "@chatcut/harness/subagents";
import { type PluginToolDescriptor, type PluginToolResult } from "./plugin-tools";
export declare const PLUGIN_AGENTS_CHANNEL = "chatcut:plugin-agents";
export declare const PLUGIN_AGENTS_EVENT = "chatcut:plugin-agents:event";
export declare const PLUGIN_AGENT_MAX_FILE_BYTES: number;
export declare const pluginAgentFileSchema: z.ZodObject<{
    path: z.ZodString;
    content: z.ZodString;
    encoding: z.ZodDefault<z.ZodEnum<{
        utf8: "utf8";
        base64: "base64";
    }>>;
}, z.core.$strict>;
export type PluginAgentFile = z.input<typeof pluginAgentFileSchema>;
/** Selected fields from the existing native asset-import contract. */
export declare const pluginAgentImportSchema: z.ZodObject<{
    folderId: z.ZodOptional<z.ZodString>;
    name: z.ZodOptional<z.ZodString>;
    duration: z.ZodOptional<z.ZodNumber>;
    height: z.ZodOptional<z.ZodNumber>;
    mediaPoolVisibility: z.ZodOptional<z.ZodLiteral<"hidden">>;
    properties: z.ZodOptional<z.ZodArray<z.ZodUnknown>>;
    width: z.ZodOptional<z.ZodNumber>;
    capabilities: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        type: z.ZodEnum<{
            "camera-motion": "camera-motion";
            "face-tracking": "face-tracking";
            "object-tracking": "object-tracking";
            "portrait-matte": "portrait-matte";
            "smart-object-matte": "smart-object-matte";
            "camera-tracking": "camera-tracking";
            "beauty-analysis": "beauty-analysis";
            "face-analysis": "face-analysis";
            "pose-analysis": "pose-analysis";
            "hand-analysis": "hand-analysis";
            "person-segmentation": "person-segmentation";
            "hair-segmentation": "hair-segmentation";
            "body-analysis": "body-analysis";
            "planar-tracking": "planar-tracking";
            "depth-matte": "depth-matte";
            "beat-tracking": "beat-tracking";
            "music-separation": "music-separation";
            "instrument-separation": "instrument-separation";
            "speech-enhance": "speech-enhance";
            "normalize-loudness": "normalize-loudness";
            "noise-reduction": "noise-reduction";
            deflicker: "deflicker";
            "frame-interpolation": "frame-interpolation";
            "motion-blur": "motion-blur";
            "eye-contact": "eye-contact";
            "depth-guide": "depth-guide";
        }>;
        condition: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>>;
    assetId: z.ZodString;
    filePath: z.ZodString;
    type: z.ZodEnum<{
        file: "file";
        audio: "audio";
        "audio-effect": "audio-effect";
        "audio-transition": "audio-transition";
        gif: "gif";
        image: "image";
        "motion-graphic": "motion-graphic";
        "pixel-effect": "pixel-effect";
        "pixel-transition": "pixel-transition";
        svg: "svg";
        video: "video";
    }>;
}, z.core.$strict>;
export type PluginAgentImport = z.input<typeof pluginAgentImportSchema>;
export type PluginAgentImportResult = Readonly<{
    assetId: string;
}>;
export declare const pluginAgentFilesSchema: z.ZodDefault<z.ZodArray<z.ZodObject<{
    path: z.ZodString;
    content: z.ZodString;
    encoding: z.ZodDefault<z.ZodEnum<{
        utf8: "utf8";
        base64: "base64";
    }>>;
}, z.core.$strict>>>;
export declare const pluginAgentStartSchema: z.ZodObject<{
    name: z.ZodString;
    prompt: z.ZodString;
    instructions: z.ZodOptional<z.ZodString>;
    tools: z.ZodOptional<z.ZodArray<z.ZodString>>;
    nativeTools: z.ZodOptional<z.ZodArray<z.ZodEnum<{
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
    }>>>;
    outputSchema: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    files: z.ZodDefault<z.ZodArray<z.ZodObject<{
        path: z.ZodString;
        content: z.ZodString;
        encoding: z.ZodDefault<z.ZodEnum<{
            utf8: "utf8";
            base64: "base64";
        }>>;
    }, z.core.$strict>>>;
}, z.core.$strict>;
export type PluginAgentStart = z.input<typeof pluginAgentStartSchema>;
export declare const pluginAgentTaskConfigSchema: z.ZodObject<{
    instructions: z.ZodOptional<z.ZodString>;
    tools: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        description: z.ZodString;
        inputSchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        outputSchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        readOnly: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strict>>>;
    nativeTools: z.ZodDefault<z.ZodArray<z.ZodEnum<{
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
    }>>>;
    outputSchema: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strict>;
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
export type PluginAgentEvent = {
    type: "task";
    task: PluginAgentTask;
} | {
    type: "message";
    message: PluginAgentMessage;
} | {
    type: "retry";
    taskId: string;
    attempt: number;
    maxRetries: number;
    delayMs: number;
    errorStatus: number | null;
} | {
    type: "tool";
    taskId: string;
    toolName: string;
};
/** Independent project/plugin workers. Their transcripts and files survive panel closure. */
export interface ProjectPluginAgents {
    /** Task tools include scoped files, bundled skill discovery and native HTML/Remotion source preview. */
    start(input: PluginAgentStart): Promise<PluginAgentTask>;
    list(): Promise<readonly PluginAgentTask[]>;
    get(taskId: string): Promise<PluginAgentTask>;
    messages(taskId: string): Promise<readonly PluginAgentMessage[]>;
    /** Reuses the worker's transcript and exclusive source directory. */
    continue(taskId: string, prompt: string, options?: {
        files?: PluginAgentFile[];
        instructions?: string;
    }): Promise<PluginAgentTask>;
    cancel(taskId: string): Promise<PluginAgentTask>;
    /** Read a task file, bounded to 10 MiB. Base64 preserves binary output bytes. */
    readFile(taskId: string, path: string, options?: {
        encoding?: "utf8" | "base64";
    }): Promise<string>;
    /** Resolve an existing task file to its host-owned absolute path for native bindings. */
    resolveFile(taskId: string, path: string): Promise<string>;
    /** Publish a task file through native import. Requires project.write. Reuse assetId to retry. */
    importAsset(taskId: string, input: PluginAgentImport): Promise<PluginAgentImportResult>;
    subscribe(listener: (event: PluginAgentEvent) => void): () => void;
    /** Embed the host's conversation UI. Returns synchronous mount cleanup. */
    mountChat(element: HTMLElement, options: {
        taskId: string;
    }): () => void;
}
export declare const pluginAgentRequestSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    operation: z.ZodLiteral<"import-asset">;
    taskId: z.ZodString;
    input: z.ZodObject<{
        folderId: z.ZodOptional<z.ZodString>;
        name: z.ZodOptional<z.ZodString>;
        duration: z.ZodOptional<z.ZodNumber>;
        height: z.ZodOptional<z.ZodNumber>;
        mediaPoolVisibility: z.ZodOptional<z.ZodLiteral<"hidden">>;
        properties: z.ZodOptional<z.ZodArray<z.ZodUnknown>>;
        width: z.ZodOptional<z.ZodNumber>;
        capabilities: z.ZodOptional<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            type: z.ZodEnum<{
                "camera-motion": "camera-motion";
                "face-tracking": "face-tracking";
                "object-tracking": "object-tracking";
                "portrait-matte": "portrait-matte";
                "smart-object-matte": "smart-object-matte";
                "camera-tracking": "camera-tracking";
                "beauty-analysis": "beauty-analysis";
                "face-analysis": "face-analysis";
                "pose-analysis": "pose-analysis";
                "hand-analysis": "hand-analysis";
                "person-segmentation": "person-segmentation";
                "hair-segmentation": "hair-segmentation";
                "body-analysis": "body-analysis";
                "planar-tracking": "planar-tracking";
                "depth-matte": "depth-matte";
                "beat-tracking": "beat-tracking";
                "music-separation": "music-separation";
                "instrument-separation": "instrument-separation";
                "speech-enhance": "speech-enhance";
                "normalize-loudness": "normalize-loudness";
                "noise-reduction": "noise-reduction";
                deflicker: "deflicker";
                "frame-interpolation": "frame-interpolation";
                "motion-blur": "motion-blur";
                "eye-contact": "eye-contact";
                "depth-guide": "depth-guide";
            }>;
            condition: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>>;
        assetId: z.ZodString;
        filePath: z.ZodString;
        type: z.ZodEnum<{
            file: "file";
            audio: "audio";
            "audio-effect": "audio-effect";
            "audio-transition": "audio-transition";
            gif: "gif";
            image: "image";
            "motion-graphic": "motion-graphic";
            "pixel-effect": "pixel-effect";
            "pixel-transition": "pixel-transition";
            svg: "svg";
            video: "video";
        }>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"start">;
    input: z.ZodObject<{
        name: z.ZodString;
        prompt: z.ZodString;
        instructions: z.ZodOptional<z.ZodString>;
        tools: z.ZodOptional<z.ZodArray<z.ZodString>>;
        nativeTools: z.ZodOptional<z.ZodArray<z.ZodEnum<{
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
        }>>>;
        outputSchema: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
        files: z.ZodDefault<z.ZodArray<z.ZodObject<{
            path: z.ZodString;
            content: z.ZodString;
            encoding: z.ZodDefault<z.ZodEnum<{
                utf8: "utf8";
                base64: "base64";
            }>>;
        }, z.core.$strict>>>;
        toolDefinitions: z.ZodOptional<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            description: z.ZodString;
            inputSchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
            outputSchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
            readOnly: z.ZodDefault<z.ZodBoolean>;
        }, z.core.$strict>>>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"get">;
    taskId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"messages">;
    taskId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"continue">;
    taskId: z.ZodString;
    prompt: z.ZodString;
    instructions: z.ZodOptional<z.ZodString>;
    files: z.ZodDefault<z.ZodArray<z.ZodObject<{
        path: z.ZodString;
        content: z.ZodString;
        encoding: z.ZodDefault<z.ZodEnum<{
            utf8: "utf8";
            base64: "base64";
        }>>;
    }, z.core.$strict>>>;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"cancel">;
    taskId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"resolve-file">;
    taskId: z.ZodString;
    path: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    operation: z.ZodLiteral<"read-file">;
    encoding: z.ZodOptional<z.ZodEnum<{
        utf8: "utf8";
        base64: "base64";
    }>>;
    taskId: z.ZodString;
    path: z.ZodString;
}, z.core.$strict>], "operation">;
export type PluginAgentRequest = z.input<typeof pluginAgentRequestSchema>;
export type PluginAgentReply = PluginAgentImportResult | PluginAgentTask | readonly PluginAgentTask[] | readonly PluginAgentMessage[] | string;
export interface PluginAgentsBridge {
    open(projectId: string, pluginId: string): Promise<string>;
    request(sessionId: string, request: PluginAgentRequest): Promise<PluginAgentReply>;
    close(sessionId: string): Promise<void>;
    respondTool(sessionId: string, callId: string, response: PluginAgentToolResponse): Promise<void>;
    onEvent(listener: (sessionId: string, event: PluginAgentBridgeEvent) => void): () => void;
}
/** Internal Electron transport. Errors remain plain data across contextBridge. */
export type PluginAgentTransportResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    error: McpSourceError;
};
export type PluginAgentsTransport = {
    [Method in keyof PluginAgentsBridge]: PluginAgentsBridge[Method] extends (...args: infer Args) => Promise<infer Result> ? (...args: Args) => Promise<PluginAgentTransportResult<Result>> : PluginAgentsBridge[Method];
};
export type PluginAgentToolResponse = {
    ok: true;
    result: PluginToolResult;
} | {
    ok: false;
    error: McpSourceError;
};
export type PluginAgentBridgeEvent = PluginAgentEvent | {
    type: "invoke-tool";
    callId: string;
    taskId: string;
    tool: PluginToolDescriptor;
    input: unknown;
} | {
    type: "cancel-tool";
    callId: string;
};
