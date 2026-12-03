/** Public project-owned JSON File contract. No host implementation or filesystem access. */
export type PluginJson = null | boolean | number | string | PluginJson[] | {
    [key: string]: PluginJson;
};
export declare const PLUGIN_STORAGE_MAX_BYTES: number;
export type PluginStorageValue = Readonly<{
    sourceRevision: string;
    value: PluginJson;
}>;
export type ProjectPluginStorage = Readonly<{
    /** Versioned project File asset, retained by the ordinary project owners. */
    read(): Promise<PluginStorageValue | null>;
    write(input: {
        expectedRevision: string | null;
        value: PluginJson;
    }): Promise<string>;
    subscribe(listener: () => void): () => void;
}>;
