import type { ProjectPluginCommands } from "./plugin-commands";
import type { ProjectPluginAgents } from "./plugin-agents";
import type { ProjectPluginTools } from "./plugin-tools";
import type { ProjectPluginNativeTools } from "./plugin-native-tools";
import type { ProjectPluginMedia } from "./plugin-media-contract";
import type { ProjectPluginUi } from "./plugin-ui";
import type { SpeechPluginData } from "./speech-plugin-contract";
import type { ProjectPluginStorage } from "./plugin-storage-contract";
import type { ProjectPluginTemplates } from "./template-contract";
import type { ProjectPluginData, PROJECT_DATA_SCHEMA } from "./project-data-contract";
import type { SPEECH_DATA_SCHEMA } from "./speech-data";
import type { ASSET_LABELS_SCHEMA, AssetLabelsSnapshot, AssetLabelChange } from "./asset-labels";
/** Public activation/lifecycle types; all data is selected from native contracts. */
export type ProjectPluginContext = Readonly<{
    agents?: ProjectPluginAgents;
    tools?: ProjectPluginTools;
    native?: ProjectPluginNativeTools;
    media?: ProjectPluginMedia;
    ui?: ProjectPluginUi;
    commands?: ProjectPluginCommands;
    speech?: SpeechPluginData;
    storage?: ProjectPluginStorage;
    templates?: ProjectPluginTemplates;
    project?: ProjectPluginData;
    signal: AbortSignal;
    data: Readonly<{
        schema: typeof ASSET_LABELS_SCHEMA;
        getSnapshot(): AssetLabelsSnapshot;
        subscribe(listener: () => void): () => void;
        commit(changes: readonly AssetLabelChange[]): Promise<void>;
    }>;
    /** Register resource cleanup. Instance replacement waits for async cleanup. */
    onDispose(dispose: () => void | Promise<void>): () => void;
}>;
export type ProjectPlugin = Readonly<{
    id: string;
    schema: typeof ASSET_LABELS_SCHEMA | typeof SPEECH_DATA_SCHEMA | typeof PROJECT_DATA_SCHEMA;
    /** Initialization is synchronous; async work must observe context.signal. */
    activate(context: ProjectPluginContext): void;
}>;
