import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
// Frozen v39 retired frei0r identities; custom assets are untouched.
const retiredAssets = new Set([
    "builtin:effect-frei0r-timeout",
    "builtin:effect-frei0r-tutorial",
    "builtin:effect-frei0r-measure-pr0be",
    "builtin:effect-frei0r-alpha0ps-alpha0ps",
    "builtin:effect-frei0r-alpha0ps-alphagrad",
    "builtin:effect-frei0r-alpha0ps-alphaspot",
    "builtin:effect-frei0r-bluescreen0r",
    "builtin:effect-frei0r-keyspillm0pup",
    "builtin:effect-frei0r-mask0mate",
    "builtin:effect-frei0r-premultiply",
    "builtin:effect-frei0r-select0r",
    "builtin:effect-frei0r-spillsupress",
    "builtin:effect-frei0r-transparency",
]);
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
function migrateDocument(value) {
    if (!isRecord(value))
        return value;
    const next = { ...value };
    if (Array.isArray(next.timelines))
        next.timelines = next.timelines.map(migrateDocument);
    if (Array.isArray(next.pixelEffectItems)) {
        next.pixelEffectItems = next.pixelEffectItems.filter((effect) => !isRecord(effect) ||
            typeof effect.assetId !== "string" ||
            !retiredAssets.has(effect.assetId));
    }
    if (Array.isArray(next.pixelEffectAssets))
        next.pixelEffectAssets = next.pixelEffectAssets.filter((asset) => !isRecord(asset) ||
            typeof asset.id !== "string" ||
            !retiredAssets.has(asset.id));
    return next;
}
export const storedProjectMigrationV39ToV40 = {
    fromVersion: 39,
    toVersion: 40,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateDocument(document));
    },
};
