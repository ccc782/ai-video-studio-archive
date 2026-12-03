import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function migrateOwner(value) {
    if (!isRecord(value) ||
        !isRecord(value.processing) ||
        !Object.hasOwn(value.processing, "denoise"))
        return value;
    const { denoise, ...processing } = value.processing;
    const owner = { ...value };
    if (Object.keys(processing).length)
        owner.processing = processing;
    else
        delete owner.processing;
    return owner;
}
export function migrateDenoiseV25ToV26(value) {
    if (!isRecord(value))
        return value;
    const document = { ...migrateOwner(value) };
    for (const key of ["audioItems", "videoItems"]) {
        if (Array.isArray(document[key]))
            document[key] = document[key].map(migrateOwner);
    }
    if (Array.isArray(document.timelines))
        document.timelines = document.timelines.map(migrateDenoiseV25ToV26);
    return document;
}
export const storedProjectMigrationV25ToV26 = {
    fromVersion: 25,
    toVersion: 26,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateDenoiseV25ToV26(document));
    },
};
