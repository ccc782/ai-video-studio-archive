import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
function retireSuperResolution(document) {
    const result = structuredClone(document);
    if (Array.isArray(result.timelines))
        result.timelines = result.timelines.map((timeline) => isRecord(timeline) && !Object.hasOwn(timeline, "resourcePath")
            ? retireSuperResolution(timeline)
            : timeline);
    if (Array.isArray(result.videoItems)) {
        for (const item of result.videoItems) {
            if (!isRecord(item) || item.processing === undefined)
                continue;
            if (!isRecord(item.processing))
                throw new TypeError(`Invalid processing on Video Item ${String(item.id)}`);
            if (!Object.hasOwn(item.processing, "super-resolution"))
                continue;
            delete item.processing["super-resolution"];
            if (!Object.keys(item.processing).length)
                delete item.processing;
        }
    }
    return result;
}
export const storedProjectMigrationV48ToV49 = {
    fromVersion: 48,
    toVersion: 49,
    migrate: async (workspace) => migrateStoredProjectMetadata(workspace, retireSuperResolution, {
        preserveInvalidOrphans: true,
    }),
};
