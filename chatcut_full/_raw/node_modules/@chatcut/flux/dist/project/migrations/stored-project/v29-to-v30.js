import { readStoredProjectMetadata } from "../../stored-project-metadata.js";
function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function sourceColorDeclarations(value) {
    const removed = new Map([
        ["builtin:pixel-effect-color", new Set(["sourceColor"])],
    ]);
    const visit = (entry) => {
        if (Array.isArray(entry))
            return entry.forEach(visit);
        if (!isRecord(entry))
            return;
        if (entry.type === "pixel-effect" &&
            typeof entry.id === "string" &&
            Array.isArray(entry.capabilities)) {
            const ids = entry.capabilities
                .filter((capability) => isRecord(capability) && capability.type === "color-descriptor")
                .map((capability) => capability.id);
            if (ids.length)
                removed.set(entry.id, new Set(ids));
        }
        Object.values(entry).forEach(visit);
    };
    visit(value);
    return removed;
}
export function removeSourceColorCapabilityV29ToV30(value, removed = sourceColorDeclarations(value)) {
    if (Array.isArray(value))
        return value.map((entry) => removeSourceColorCapabilityV29ToV30(entry, removed));
    if (!isRecord(value))
        return value;
    const result = Object.fromEntries(Object.entries(value).map(([key, entry]) => [
        key,
        removeSourceColorCapabilityV29ToV30(entry, removed),
    ]));
    const ids = typeof result.assetId === "string"
        ? removed.get(result.assetId)
        : undefined;
    if ((result.type === "pixel-effect" || ids) &&
        Array.isArray(result.capabilities)) {
        const previous = result.capabilities;
        const capabilities = previous.filter((entry) => !isRecord(entry) ||
            (entry.type !== "color-descriptor" && !ids?.has(entry.id)));
        if (previous.length && capabilities.length === 0)
            delete result.capabilities;
        else
            result.capabilities = capabilities;
    }
    if (result.type === "pixel-effect" && isRecord(result.processing))
        delete result.processing["color-descriptor"];
    return result;
}
export const storedProjectMigrationV29ToV30 = {
    fromVersion: 29,
    toVersion: 30,
    migrate: async (workspace) => {
        const documents = await readStoredProjectMetadata(workspace);
        const removed = sourceColorDeclarations([...documents.values()]);
        for (const [path, document] of documents) {
            const next = removeSourceColorCapabilityV29ToV30(document, removed);
            if (JSON.stringify(next) !== JSON.stringify(document))
                await workspace.writeJson(path, next);
        }
    },
};
