import type { TemplateInstantiation, NativeTemplateSnapshot } from "./template-data";
export type { TemplateInstantiation, NativeTemplateSnapshot, NativeTemplateTimeline, } from "./template-data";
export type ProjectPluginTemplates = Readonly<{
    getSnapshot(): NativeTemplateSnapshot;
    subscribe(listener: () => void): () => void;
    instantiate(input: TemplateInstantiation, options?: {
        signal?: AbortSignal;
    }): Promise<{
        markerId: string;
        alreadyApplied: boolean;
    }>;
}>;
