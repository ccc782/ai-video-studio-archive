/** Host-owned outlets. Names describe layout roles, never DOM selectors. */
export declare const PROJECT_PLUGIN_UI_SLOTS: readonly [Readonly<{
    id: "timeline.toolbar.actions";
    description: "Timeline edit controls immediately after snapping; follows the toolbar into its collapsed menu.";
}>, Readonly<{
    id: "editor.header.actions";
    description: "Editor header actions before workspace controls; follows the header into its collapsed menu.";
}>];
export type ProjectPluginSlot = (typeof PROJECT_PLUGIN_UI_SLOTS)[number]["id"];
/** Contents mount in their own dockable workspace panel. The Plugins view manages installations. */
export type ProjectPluginPanel = Readonly<{
    id: string;
    title: string | (() => string);
    mount(element: HTMLElement): void | (() => void);
}>;
export type ProjectPluginView = ProjectPluginPanel & Readonly<{
    slot: ProjectPluginSlot;
    order?: number;
}>;
export type ProjectPluginUi = Readonly<{
    registerPanel(panel: ProjectPluginPanel): () => void;
    /** Optional on older hosts. Unknown outlets reject rather than relocating UI. */
    listSlots?(): typeof PROJECT_PLUGIN_UI_SLOTS;
    registerView?(view: ProjectPluginView): () => void;
    /** Open or activate this instance's own workspace panel. */
    openPanel?(id: string): void;
}>;
