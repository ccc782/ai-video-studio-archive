import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
export function migrateItemStabilizationV37ToV38(value) {
    if (Array.isArray(value))
        return value.map(migrateItemStabilizationV37ToV38);
    if (!isRecord(value))
        return value;
    const next = Object.fromEntries(Object.entries(value).map(([key, entry]) => [
        key,
        migrateItemStabilizationV37ToV38(entry),
    ]));
    if ((next.type === "video" || next.type === "gif") &&
        isRecord(next.processing) &&
        isRecord(next.processing.stabilization)) {
        const setting = next.processing.stabilization;
        const fields = isRecord(setting.propertyOverrides)
            ? setting.propertyOverrides
            : {};
        next.stabilization = {
            cropPolicy: fields.cropPolicy === "transparent" ? "transparent" : "auto",
            enabled: setting.enabled === true,
            smoothingDurationSeconds: typeof fields.smoothingDurationSeconds === "number"
                ? fields.smoothingDurationSeconds
                : 0.5,
            strength: typeof fields.strength === "number" ? fields.strength : 0.75,
            ...(isRecord(next.stabilization) ? next.stabilization : {}),
        };
        delete next.processing.stabilization;
        if (Object.keys(next.processing).length === 0)
            delete next.processing;
    }
    return next;
}
export const storedProjectMigrationV37ToV38 = {
    fromVersion: 37,
    toVersion: 38,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateItemStabilizationV37ToV38(document));
    },
};
