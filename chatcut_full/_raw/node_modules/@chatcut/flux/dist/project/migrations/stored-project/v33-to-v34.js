import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const fileAssetKeys = [
    "audioAssets",
    "gifAssets",
    "imageAssets",
    "svgAssets",
    "videoAssets",
    "lutAssets",
];
const fileAssetTypes = new Set([
    "audio",
    "gif",
    "image",
    "svg",
    "video",
    "lut",
]);
function migrateByteSize(asset) {
    if (!Object.hasOwn(asset, "size"))
        return asset;
    const { size, ...next } = asset;
    if (!Object.hasOwn(next, "sizeBytes"))
        next.sizeBytes = size;
    return next;
}
function migrateDocument(document) {
    const next = fileAssetTypes.has(String(document.type))
        ? migrateByteSize(document)
        : { ...document };
    for (const key of fileAssetKeys) {
        if (Array.isArray(next[key]))
            next[key] = next[key].map((value) => isRecord(value) && !Object.hasOwn(value, "resourcePath")
                ? migrateByteSize(value)
                : value);
    }
    return next;
}
export const storedProjectMigrationV33ToV34 = {
    fromVersion: 33,
    toVersion: 34,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document, path) => {
            const next = migrateDocument(document);
            if (path === workspace.projectFile && next.fileAssets === undefined)
                next.fileAssets = [];
            return next;
        });
    },
};
