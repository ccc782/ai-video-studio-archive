import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function migrateOwner(value) {
    if (!isRecord(value) ||
        !isRecord(value.processing) ||
        !Object.hasOwn(value.processing, "loudness-normalization"))
        return value;
    const { "loudness-normalization": previous, ...processing } = value.processing;
    if (!Object.hasOwn(processing, "normalize-loudness"))
        processing["normalize-loudness"] = previous;
    const owner = { ...value };
    if (Object.keys(processing).length)
        owner.processing = processing;
    else
        delete owner.processing;
    return owner;
}
export function migrateNormalizeLoudnessV26ToV27(value) {
    if (!isRecord(value))
        return value;
    const document = { ...migrateOwner(value) };
    for (const key of ["audioItems", "videoItems"]) {
        if (Array.isArray(document[key]))
            document[key] = document[key].map(migrateOwner);
    }
    if (Array.isArray(document.timelines))
        document.timelines = document.timelines.map(migrateNormalizeLoudnessV26ToV27);
    return document;
}
export const storedProjectMigrationV26ToV27 = {
    fromVersion: 26,
    toVersion: 27,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateNormalizeLoudnessV26ToV27(document));
    },
};
