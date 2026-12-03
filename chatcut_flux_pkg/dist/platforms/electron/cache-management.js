import { PROCESSING_CAPABILITY_DEFINITIONS } from "../../contracts/processing-capabilities.js";
import { lstat, readFile, readdir, rm } from "node:fs/promises";
import { basename, dirname, join, resolve, sep } from "node:path";
import { isPathWithin } from "./project/files.js";
const CONTENT_ID = /^[a-f0-9]{64}$/;
const PROJECT_ID = /^[A-Za-z0-9._-]+$/;
const PROCESSING_DIRECTORIES = new Set(Object.entries(PROCESSING_CAPABILITY_DEFINITIONS)
    .filter(([, definition]) => definition.managedCache)
    .map(([capability]) => capability));
export async function readProjectCacheUsage(storage, projectPath) {
    const input = await readProjectInput(projectPath);
    const categories = emptyCategories();
    let totalBytes = 0;
    for (const hash of input.hashes) {
        const entry = await scanContentDirectory(join(storage.assetRoot, hash));
        totalBytes += entry.bytes;
        addCategories(categories, entry.categories);
    }
    const root = projectCacheRoot(storage.root, input.storedProjectId);
    if (root) {
        const bytes = await directorySize(root);
        if (bytes > 0) {
            totalBytes += bytes;
            categories.processing += bytes;
        }
    }
    return {
        categories,
        error: input.error,
        name: input.name,
        path: input.path,
        totalBytes,
    };
}
export async function clearProjectCache(storage, projectPath, projectPaths) {
    const errors = [];
    const projectInputs = [];
    for (const path of projectPaths)
        projectInputs.push(await readProjectInput(path));
    for (const input of projectInputs) {
        if (input.error)
            errors.push({
                code: "project-file",
                message: input.error,
                path: input.path,
            });
    }
    if (errors.length)
        return { errors, freedBytes: 0, skippedSharedBytes: 0 };
    const owners = buildOwners(projectInputs);
    const targetIndex = projectInputs.findIndex((input) => resolve(input.path) === resolve(projectPath));
    if (targetIndex < 0) {
        return {
            errors: [
                {
                    code: "project-not-found",
                    message: `Project not found: ${projectPath}`,
                },
            ],
            freedBytes: 0,
            skippedSharedBytes: 0,
        };
    }
    const input = projectInputs[targetIndex];
    let freedBytes = 0;
    let skippedSharedBytes = 0;
    for (const hash of input.hashes) {
        const projectOwners = owners.get(hash);
        if (!projectOwners)
            continue;
        const entry = await scanContentDirectory(join(storage.assetRoot, hash));
        if (entry.bytes === 0)
            continue;
        if (projectOwners.size > 1) {
            skippedSharedBytes += entry.bytes;
            continue;
        }
        const cleared = await clearContentCache(storage, [hash]);
        freedBytes += cleared.freedBytes;
        errors.push(...cleared.errors);
    }
    const projectRoot = projectCacheRoot(storage.root, input.storedProjectId);
    if (projectRoot) {
        const cleared = await clearCacheDirectory(storage.root, projectRoot);
        freedBytes += cleared.freedBytes;
        errors.push(...cleared.errors);
    }
    return { errors, freedBytes, skippedSharedBytes };
}
/** The caller establishes unused content and excludes active writers before deletion. */
export async function clearContentCache(storage, contentHashes) {
    const hashes = new Set();
    for (const hash of contentHashes) {
        if (!CONTENT_ID.test(hash.toLowerCase()))
            return {
                errors: [
                    {
                        code: "invalid-content-id",
                        message: "Invalid media content SHA-256",
                    },
                ],
                freedBytes: 0,
            };
        hashes.add(hash.toLowerCase());
    }
    const result = { errors: [], freedBytes: 0 };
    for (const hash of hashes) {
        const cleared = await clearCacheDirectory(storage.root, join(storage.assetRoot, hash));
        result.freedBytes += cleared.freedBytes;
        result.errors.push(...cleared.errors);
    }
    return result;
}
async function clearCacheDirectory(root, path) {
    try {
        for (const directory of [root, dirname(path), path]) {
            const entry = await lstat(directory).catch((error) => {
                if (isMissing(error))
                    return null;
                throw error;
            });
            if (!entry)
                return { errors: [], freedBytes: 0 };
            if (!entry.isDirectory() || entry.isSymbolicLink())
                return {
                    errors: [
                        {
                            code: "unsafe-cache-path",
                            message: "Cache path must be a real directory",
                            path: directory,
                        },
                    ],
                    freedBytes: 0,
                };
        }
        const freedBytes = await directorySize(path);
        await rm(path, { force: true, recursive: true, maxRetries: 3 });
        return { errors: [], freedBytes };
    }
    catch (error) {
        return {
            errors: [{ code: "delete-failed", message: errorMessage(error), path }],
            freedBytes: 0,
        };
    }
}
async function scanContentDirectory(directory) {
    const categories = emptyCategories();
    let bytes = 0;
    let entries;
    try {
        entries = await readdir(directory, { withFileTypes: true });
    }
    catch (error) {
        if (isMissing(error))
            return { bytes, categories };
        throw error;
    }
    for (const entry of entries) {
        if (entry.isSymbolicLink())
            continue;
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
            const size = await directorySize(path);
            bytes += size;
            categories[classify(entry.name)] += size;
        }
        else if (entry.isFile()) {
            const size = (await lstat(path)).size;
            bytes += size;
            categories.other += size;
        }
    }
    return { bytes, categories };
}
async function directorySize(root) {
    let total = 0;
    const pending = [root];
    while (pending.length > 0) {
        const directory = pending.pop();
        let entries;
        try {
            entries = await readdir(directory, { withFileTypes: true });
        }
        catch (error) {
            if (isMissing(error))
                continue;
            throw error;
        }
        for (const entry of entries) {
            if (entry.isSymbolicLink())
                continue;
            const path = join(directory, entry.name);
            if (entry.isDirectory())
                pending.push(path);
            else if (entry.isFile())
                total += (await lstat(path)).size;
        }
    }
    return total;
}
async function readProjectInput(path) {
    try {
        const value = JSON.parse(await readFile(path, "utf8"));
        const hashes = new Set();
        const visited = new Set([resolve(path)]);
        const root = dirname(path);
        await collectProjectHashes(value, dirname(path), root, hashes, visited, 0);
        const record = value && typeof value === "object"
            ? value
            : {};
        const storedProjectId = typeof record.projectId === "string" && record.projectId
            ? record.projectId
            : null;
        return {
            hashes,
            key: storedProjectId || resolve(path),
            name: typeof record.name === "string" && record.name.trim()
                ? record.name
                : basename(path),
            path,
            storedProjectId,
        };
    }
    catch (error) {
        return {
            error: errorMessage(error),
            hashes: new Set(),
            key: resolve(path),
            name: basename(path),
            path,
            storedProjectId: null,
        };
    }
}
async function collectProjectHashes(value, directory, root, hashes, visited, depth) {
    collectContentHashes(value, hashes, 0);
    const resourcePaths = new Set();
    collectResourcePaths(value, resourcePaths, 0);
    if (depth >= 4 && resourcePaths.size)
        throw new Error("Project resource nesting exceeds cache attribution limit");
    for (const resourcePath of resourcePaths) {
        if (!resourcePath.toLowerCase().endsWith(".json"))
            continue;
        const resource = resolve(directory, resourcePath);
        if (!isPathWithin(root, resource))
            throw new Error("Project resource is outside its package");
        if (visited.has(resource))
            continue;
        visited.add(resource);
        const referenced = JSON.parse(await readFile(resource, "utf8"));
        await collectProjectHashes(referenced, dirname(resource), root, hashes, visited, depth + 1);
    }
}
function collectResourcePaths(value, paths, depth) {
    if (depth > 80 || value === null || typeof value !== "object")
        return;
    if (Array.isArray(value)) {
        for (const entry of value)
            collectResourcePaths(entry, paths, depth + 1);
        return;
    }
    for (const [key, child] of Object.entries(value)) {
        if (key === "resourcePath" && typeof child === "string") {
            paths.add(child);
            continue;
        }
        collectResourcePaths(child, paths, depth + 1);
    }
}
function collectContentHashes(value, hashes, depth) {
    if (depth > 80 || value === null || typeof value !== "object")
        return;
    if (Array.isArray(value)) {
        for (const entry of value)
            collectContentHashes(entry, hashes, depth + 1);
        return;
    }
    for (const [key, child] of Object.entries(value)) {
        if (key === "contentSha256" &&
            typeof child === "string" &&
            CONTENT_ID.test(child.toLowerCase())) {
            hashes.add(child.toLowerCase());
            continue;
        }
        collectContentHashes(child, hashes, depth + 1);
    }
}
function buildOwners(inputs) {
    const owners = new Map();
    for (const input of inputs) {
        for (const hash of input.hashes) {
            const projectOwners = owners.get(hash) ?? new Set();
            projectOwners.add(input.key);
            owners.set(hash, projectOwners);
        }
    }
    return owners;
}
function classify(directory) {
    if (directory === "thumbnail")
        return "thumbnails";
    if (directory === "waveform")
        return "waveforms";
    if (PROCESSING_DIRECTORIES.has(directory))
        return "processing";
    return "other";
}
function emptyCategories() {
    return { other: 0, processing: 0, thumbnails: 0, waveforms: 0 };
}
function addCategories(target, source) {
    target.other += source.other;
    target.processing += source.processing;
    target.thumbnails += source.thumbnails;
    target.waveforms += source.waveforms;
}
function projectCacheRoot(storageRoot, storedProjectId) {
    if (!storedProjectId ||
        storedProjectId === "." ||
        storedProjectId === ".." ||
        !PROJECT_ID.test(storedProjectId))
        return null;
    const path = join(storageRoot, "project", storedProjectId);
    return inside(storageRoot, path) ? path : null;
}
function inside(root, path) {
    const resolvedRoot = resolve(root);
    const resolvedPath = resolve(path);
    return resolvedPath.startsWith(`${resolvedRoot}${sep}`);
}
function isMissing(error) {
    return error.code === "ENOENT";
}
function errorMessage(error) {
    return error instanceof Error ? error.message : String(error);
}
