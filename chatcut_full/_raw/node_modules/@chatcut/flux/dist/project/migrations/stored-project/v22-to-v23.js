import { migrateStoredProjectMetadata } from "../../stored-project-metadata.js";
const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Preserve raw historical values; current schemas validate after migration. */
export function migrateMaskDocumentV22ToV23(value) {
    if (!isRecord(value))
        return value;
    const document = { ...value };
    if (Array.isArray(value.timelines))
        document.timelines = value.timelines.map(migrateMaskDocumentV22ToV23);
    if (Array.isArray(value.pixelEffectItems))
        document.pixelEffectItems = value.pixelEffectItems.map((item) => {
            if (!isRecord(item) ||
                item.assetId !== "builtin:effect-mask" ||
                !isRecord(item.mask))
                return item;
            const { mask, ...rest } = item;
            const list = (tools) => !Array.isArray(tools)
                ? tools
                : tools.map((tool) => {
                    if (!isRecord(tool) || !isRecord(tool.parameters))
                        return tool;
                    const { id, kind, parameters, ...settings } = tool;
                    return { id, kind, properties: { ...settings, ...parameters } };
                });
            return {
                ...rest,
                propertyOverrides: {
                    ...(isRecord(item.propertyOverrides) ? item.propertyOverrides : {}),
                    maskMode: mask.mode,
                    mask: list(mask.nodes),
                    maskCorrections: list(mask.corrections),
                },
            };
        });
    return document;
}
export const storedProjectMigrationV22ToV23 = {
    fromVersion: 22,
    toVersion: 23,
    migrate: async (workspace) => {
        await migrateStoredProjectMetadata(workspace, (document) => migrateMaskDocumentV22ToV23(document));
    },
};
