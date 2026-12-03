import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function removeSettingsVersion(value) {
    if (isRecord(value))
        delete value.version;
}
export function migrateAppearanceSettingsV28ToV29(value) {
    if (Array.isArray(value))
        return value.map(migrateAppearanceSettingsV28ToV29);
    if (!isRecord(value))
        return value;
    const result = Object.fromEntries(Object.entries(value).map(([key, entry]) => [
        key,
        migrateAppearanceSettingsV28ToV29(entry),
    ]));
    if (isRecord(result.appearance)) {
        for (const kind of ["beauty", "body"]) {
            const control = result.appearance[kind];
            if (isRecord(control))
                removeSettingsVersion(control.settings);
        }
    }
    if (isRecord(result.propertyOverrides))
        removeSettingsVersion(result.propertyOverrides.appearance);
    if (result.type === "data" && result.key === "appearance")
        removeSettingsVersion(result.defaultValue);
    return result;
}
export const storedProjectMigrationV28ToV29 = {
    fromVersion: 28,
    toVersion: 29,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateAppearanceSettingsV28ToV29(document));
    },
};
