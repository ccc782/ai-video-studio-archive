import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function migrateOwner(value) {
    if (!isRecord(value))
        return value;
    const { audioStreamId, videoStreamId, ...owner } = value;
    if (Array.isArray(owner.capabilities))
        owner.capabilities = owner.capabilities.map((entry) => {
            if (!isRecord(entry) || !isRecord(entry.selection))
                return entry;
            const { videoStreamId, ...selection } = entry.selection;
            return { ...entry, selection };
        });
    return owner;
}
export function migrateMediaStreamsV24ToV25(value) {
    if (!isRecord(value))
        return value;
    const document = migrateOwner(value);
    for (const key of [
        "audioItems",
        "videoItems",
        "audioAssets",
        "videoAssets",
        "pixelEffectItems",
        "audioEffectItems",
        "motionGraphicItems",
    ]) {
        if (Array.isArray(document[key]))
            document[key] = document[key].map(migrateOwner);
    }
    if (Array.isArray(document.timelines))
        document.timelines = document.timelines.map(migrateMediaStreamsV24ToV25);
    return document;
}
export const storedProjectMigrationV24ToV25 = {
    fromVersion: 24,
    toVersion: 25,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateMediaStreamsV24ToV25(document));
    },
};
