import { assertProjectFilePath } from "../file-transaction.js";
import { lstat, open, readdir, readFile } from "node:fs/promises";
import { basename, dirname, extname, resolve, relative, sep } from "node:path";
import { MemoryProjectMigrationStorage } from "../../../../project/migrations/memory-storage.js";
import { ProjectMigrationOverlay, StoredProjectMigrationError, projectPath, } from "../../../../project/migrations/overlay.js";
export { StoredProjectMigrationError, projectPath, } from "../../../../project/migrations/overlay.js";
function missing(error) {
    return error?.code === "ENOENT";
}
class NodeProjectMigrationStorage {
    root;
    projectFile;
    constructor(projectFile) {
        this.root = dirname(resolve(projectFile));
        this.projectFile = basename(projectFile);
    }
    fileExtension(path) {
        return extname(path);
    }
    relativePath(path) {
        return relative(this.root, path).split(sep).join("/");
    }
    resolvePath(path) {
        return resolve(this.root, path);
    }
    async #diskPath(path) {
        projectPath(path, true);
        assertProjectFilePath(path);
        let current = this.root;
        for (const part of path ? path.split("/") : []) {
            current = resolve(current, part);
            try {
                if ((await lstat(current)).isSymbolicLink())
                    throw new StoredProjectMigrationError("invalid-path", "Migration cannot follow symbolic links", path);
            }
            catch (error) {
                if (!missing(error))
                    throw error;
            }
        }
        return current;
    }
    async read(path) {
        try {
            return await readFile(await this.#diskPath(path));
        }
        catch (error) {
            if (missing(error))
                return null;
            throw error;
        }
    }
    async readPrefix(path, length) {
        let file;
        try {
            file = await open(await this.#diskPath(path), "r");
            const bytes = new Uint8Array(length);
            const { bytesRead } = await file.read(bytes, 0, length, 0);
            return bytes.slice(0, bytesRead);
        }
        catch (error) {
            if (missing(error))
                return null;
            throw error;
        }
        finally {
            await file?.close();
        }
    }
    async list(directory) {
        try {
            const entries = (await readdir(await this.#diskPath(directory), { withFileTypes: true }))
                .filter((entry) => !(directory === "" &&
                (entry.name.startsWith(".project-save") ||
                    entry.name === `${this.projectFile}.lock`)))
                .map((entry) => ({
                name: entry.name,
                isDirectory: entry.isDirectory(),
            }));
            return entries;
        }
        catch (error) {
            if (missing(error))
                return [];
            throw error;
        }
    }
}
export class ProjectMigrationWorkspace extends ProjectMigrationOverlay {
    constructor(projectFile, files, onError) {
        const storage = new NodeProjectMigrationStorage(projectFile);
        super(files ? new MemoryProjectMigrationStorage(files, storage) : storage, onError);
    }
}
