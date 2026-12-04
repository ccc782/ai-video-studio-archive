import { normalizeResourceReferencePath } from "./resource-reference.js";
import { StoredProjectMigrationError, } from "./migrations/overlay.js";
const retainedOrphans = new WeakMap();
export function preservesUnreferencedProjectData(workspace) {
    return retainedOrphans.has(workspace);
}
// Referenced resources are validated before this opt-in orphan recovery path.
export async function restoreUnreferencedMetadata(workspace, path) {
    const bytes = retainedOrphans.get(workspace)?.get(path);
    if (!bytes)
        return false;
    await workspace.writeBytes(path, bytes);
    return true;
}
export async function readStoredProjectMetadata(workspace, manifestCollections, options = {}) {
    return (await collectStoredProjectMetadata(workspace, manifestCollections, options)).documents;
}
async function collectStoredProjectMetadata(workspace, manifestCollections, options) {
    if (options.preserveInvalidOrphans && !retainedOrphans.has(workspace))
        retainedOrphans.set(workspace, new Map());
    const retained = retainedOrphans.get(workspace);
    const preserveInvalidOrphans = options.preserveInvalidOrphans ?? retained !== undefined;
    const documents = new Map();
    const sources = new Set();
    const requiredSources = new Set();
    const addSource = (path, required) => {
        const source = workspace.relativeFilePath(path);
        sources.add(source);
        if (required)
            requiredSources.add(source);
    };
    const sourceAssets = new Set();
    const referenced = new Set();
    const unreadable = new Map();
    const read = async (path, required = true) => {
        path = normalizeResourceReferencePath(path);
        if (required)
            referenced.add(path);
        if (documents.has(path))
            return;
        let document;
        try {
            document = await workspace.readJson(path);
        }
        catch (error) {
            if (required || preserveInvalidOrphans)
                throw error;
            unreadable.set(path, error);
            return;
        }
        if (!required && preserveInvalidOrphans && !retained?.has(path))
            retained?.set(path, await workspace.readBytes(path));
        documents.set(path, document);
        try {
            const sourceOwner = !manifestCollections ||
                (path !== workspace.projectFile &&
                    (sourceAssets.has(path) ||
                        (!required &&
                            !path.startsWith("timelines/") &&
                            !Array.isArray(document.videoItems) &&
                            sourceAssetTypes.has(String(document.type)))));
            if (sourceOwner && typeof document.path === "string")
                addSource(document.path, required);
            if (manifestCollections && path !== workspace.projectFile)
                return;
            for (const [key, values] of Object.entries(document)) {
                if (manifestCollections
                    ? !manifestCollections.has(key)
                    : key !== "timelines" && !key.endsWith("Assets"))
                    continue;
                if (!Array.isArray(values))
                    continue;
                const sourceCollection = !manifestCollections ||
                    (key !== "timelines" &&
                        key !== "transcriptionAssets" &&
                        key !== "translationAssets");
                for (const value of values) {
                    if (typeof value !== "object" || value === null)
                        continue;
                    if (sourceCollection &&
                        "path" in value &&
                        typeof value.path === "string")
                        addSource(value.path, required);
                    if ("resourcePath" in value &&
                        typeof value.resourcePath === "string") {
                        if (manifestCollections && sourceCollection)
                            sourceAssets.add(normalizeResourceReferencePath(value.resourcePath));
                        await read(value.resourcePath, preserveInvalidOrphans ? required : true);
                    }
                }
            }
        }
        catch (error) {
            documents.delete(path);
            throw error;
        }
    };
    await read(workspace.projectFile);
    const sourcePackageDirectories = new Set([
        "assets/motion-graphic",
        "assets/pixel-effect",
        "assets/pixel-transition",
        "assets/audio-effect",
        "assets/audio-transition",
        "assets/caption-template",
    ]);
    const visit = async (directory) => {
        for (const entry of await workspace.listFiles(directory)) {
            const path = `${directory}/${entry.name}`;
            if (sources.has(path))
                continue;
            if (entry.isDirectory) {
                if (!sourcePackageDirectories.has(directory))
                    await visit(path);
            }
            else if (entry.name.endsWith(".json")) {
                try {
                    await read(path, false);
                }
                catch (error) {
                    if (!preserveInvalidOrphans)
                        throw error;
                }
            }
        }
    };
    for (const directory of ["assets", "resources", "timelines"])
        await visit(directory);
    if (preserveInvalidOrphans)
        for (const path of referenced)
            if (!requiredSources.has(path))
                sources.delete(path);
    for (const path of sources)
        if (referenced.has(path))
            throw new StoredProjectMigrationError("file-conflict", "Source file is also referenced as metadata", path);
    for (const path of sources)
        documents.delete(path);
    for (const [path, error] of unreadable)
        if (!sources.has(path) && !preserveInvalidOrphans)
            throw error;
    return { documents, referenced };
}
export async function migrateStoredProjectMetadata(workspace, migrate, options = {}) {
    const { documents, referenced } = await collectStoredProjectMetadata(workspace, undefined, options);
    for (const [path, document] of documents) {
        try {
            const before = JSON.stringify(document);
            const next = migrate(document, path);
            if (JSON.stringify(next) !== before)
                await workspace.writeJson(path, next);
        }
        catch (error) {
            if (options.preserveInvalidOrphans && !referenced.has(path))
                continue;
            throw new StoredProjectMigrationError("invalid-project", `Cannot migrate ${path}: ${String(error)}`, path, undefined, undefined, { cause: error });
        }
    }
}
const sourceAssetTypes = new Set([
    "file",
    "audio",
    "video",
    "image",
    "lut",
    "gif",
    "svg",
    "motion-graphic",
    "audio-effect",
    "audio-transition",
    "pixel-effect",
    "pixel-transition",
    "captions",
]);
