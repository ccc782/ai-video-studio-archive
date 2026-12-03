import { mkdir, readdir, rename, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { clearProjectCache, clearContentCache, readProjectCacheUsage, } from "./cache-management.js";
export class FluxStorage {
    root;
    assetRoot;
    modelsRoot;
    constructor(root) {
        if (!root.trim())
            throw new Error("Flux storage root is required");
        this.root = resolve(root);
        this.assetRoot = join(this.root, "asset");
        this.modelsRoot = join(this.root, "models");
    }
    readProjectCacheUsage(projectPath) {
        return readProjectCacheUsage(this, projectPath);
    }
    clearContentCache(contentHashes) {
        return clearContentCache(this, contentHashes);
    }
    clearProjectCache(projectPath, projectPaths) {
        return clearProjectCache(this, projectPath, projectPaths);
    }
    async migrateModels(legacyRoot) {
        if (resolve(legacyRoot) === this.modelsRoot)
            return;
        let modelIds;
        try {
            modelIds = await readdir(legacyRoot, { withFileTypes: true });
        }
        catch (error) {
            if (isMissing(error))
                return;
            throw error;
        }
        for (const modelId of modelIds) {
            if (!modelId.isDirectory())
                continue;
            let versions;
            try {
                versions = await readdir(join(legacyRoot, modelId.name), {
                    withFileTypes: true,
                });
            }
            catch (error) {
                if (isMissing(error))
                    continue;
                throw error;
            }
            for (const version of versions) {
                if (!version.isDirectory())
                    continue;
                const destination = join(this.modelsRoot, modelId.name, version.name);
                if (await exists(destination))
                    continue;
                await mkdir(join(this.modelsRoot, modelId.name), { recursive: true });
                try {
                    await rename(join(legacyRoot, modelId.name, version.name), destination);
                }
                catch (error) {
                    if (!isAlreadyExists(error))
                        throw error;
                }
            }
        }
    }
}
async function exists(path) {
    try {
        await stat(path);
        return true;
    }
    catch (error) {
        if (isMissing(error))
            return false;
        throw error;
    }
}
function isMissing(error) {
    return error.code === "ENOENT";
}
function isAlreadyExists(error) {
    return error.code === "EEXIST";
}
