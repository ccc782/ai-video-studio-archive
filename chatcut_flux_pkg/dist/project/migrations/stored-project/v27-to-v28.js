import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function migrateOwner(value) {
    if (!isRecord(value) ||
        !isRecord(value.processing) ||
        !Object.hasOwn(value.processing, "dereverb"))
        return value;
    const { dereverb, ...processing } = value.processing;
    const owner = { ...value };
    if (Object.keys(processing).length)
        owner.processing = processing;
    else
        delete owner.processing;
    return owner;
}
export function migrateDereverbV27ToV28(value) {
    if (!isRecord(value))
        return value;
    const document = { ...migrateOwner(value) };
    for (const key of ["audioItems", "videoItems"]) {
        if (Array.isArray(document[key]))
            document[key] = document[key].map(migrateOwner);
    }
    if (Array.isArray(document.timelines))
        document.timelines = document.timelines.map(migrateDereverbV27ToV28);
    return document;
}
export const storedProjectMigrationV27ToV28 = {
    fromVersion: 27,
    toVersion: 28,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateDereverbV27ToV28(document));
    },
};
