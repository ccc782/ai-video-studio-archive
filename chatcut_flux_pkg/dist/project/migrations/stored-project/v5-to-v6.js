function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function migrateStoredTimelineV5ToV6(resource) {
    const result = { ...resource };
    for (const key of ["audioItems", "gifItems", "videoItems"]) {
        if (!Array.isArray(resource[key]))
            continue;
        result[key] = resource[key].map((item) => {
            if (!isRecord(item))
                return item;
            const { playbackRate, ...rest } = item;
            return playbackRate === undefined || playbackRate === 1
                ? rest
                : { ...rest, speed: { mode: "constant", rate: playbackRate } };
        });
    }
    return result;
}
export const storedProjectMigrationV5ToV6 = {
    fromVersion: 5,
    toVersion: 6,
    migrate: async (workspace) => {
        const manifest = await workspace.readJson(workspace.projectFile);
        if (Array.isArray(manifest.timelines)) {
            manifest.timelines = manifest.timelines.map((timeline) => isRecord(timeline) && typeof timeline.resourcePath !== "string"
                ? migrateStoredTimelineV5ToV6(timeline)
                : timeline);
        }
        await workspace.writeJson(workspace.projectFile, manifest);
        await workspace.migrateReferencedJson("timelines", migrateStoredTimelineV5ToV6);
    },
};
