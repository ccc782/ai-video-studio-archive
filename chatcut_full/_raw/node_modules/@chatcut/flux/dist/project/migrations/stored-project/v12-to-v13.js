import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
export function migrateColorDocumentV12ToV13(value) {
    if (!isRecord(value))
        return value;
    const document = { ...value };
    if (Array.isArray(value.timelines))
        document.timelines = value.timelines.map(migrateColorDocumentV12ToV13);
    if (Array.isArray(value.pixelEffectItems))
        document.pixelEffectItems = value.pixelEffectItems.map((item) => isRecord(item) && item.assetId === "builtin:effect-film-look-creator"
            ? { ...item, assetId: "builtin:pixel-effect-color" }
            : item);
    return document;
}
export const storedProjectMigrationV12ToV13 = {
    fromVersion: 12,
    toVersion: 13,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateColorDocumentV12ToV13(document));
    },
};
