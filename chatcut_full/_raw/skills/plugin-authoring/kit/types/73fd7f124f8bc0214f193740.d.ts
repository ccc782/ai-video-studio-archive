/** Project-window actions contributed by one plugin instance. */
export type ProjectPluginCommand = Readonly<{
    id: string;
    title: string | (() => string);
    defaultKeys?: readonly string[];
    run(): void | Promise<void>;
}>;
export type ProjectPluginCommands = Readonly<{
    /** Register an action in the host shortcut settings. Returns an idempotent disposer. */
    register(command: ProjectPluginCommand): () => void;
    /** Run this instance's action from a button or another owned UI interaction. */
    execute(id: string): Promise<void>;
}>;
