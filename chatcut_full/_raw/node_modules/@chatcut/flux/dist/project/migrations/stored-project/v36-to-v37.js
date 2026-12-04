import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
import { migrateColorPropertiesV34 } from "./v34-to-v35.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const visualTypes = new Set([
    "video",
    "image",
    "gif",
    "svg",
    "text",
    "solid",
    "motion-graphic",
    "timeline",
]);
export function migrateItemColorFieldsV36ToV37(value) {
    if (Array.isArray(value))
        return value.map(migrateItemColorFieldsV36ToV37);
    if (!isRecord(value))
        return value;
    const next = Object.fromEntries(Object.entries(value).map(([key, entry]) => [
        key,
        migrateItemColorFieldsV36ToV37(entry),
    ]));
    if (visualTypes.has(String(next.type)) && isRecord(next.colorGrade)) {
        const { propertyOverrides, ...fields } = next.colorGrade;
        next.colorGrade = {
            ...(isRecord(propertyOverrides)
                ? migrateColorPropertiesV34(propertyOverrides)
                : {}),
            ...fields,
        };
    }
    return next;
}
export const storedProjectMigrationV36ToV37 = {
    fromVersion: 36,
    toVersion: 37,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateItemColorFieldsV36ToV37(document));
    },
};
