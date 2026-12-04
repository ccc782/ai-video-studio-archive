import { projectPath, StoredProjectMigrationError, } from "./overlay.js";
/** Detached, complete project files: missing paths never fall back to disk. */
export class MemoryProjectMigrationStorage {
    paths;
    #files;
    root;
    projectFile;
    constructor(files, paths) {
        this.paths = paths;
        this.root = paths.root;
        this.projectFile = paths.projectFile;
        this.#files = new Map([...files].map(([path, bytes]) => [
            projectPath(path),
            Uint8Array.from(bytes),
        ]));
    }
    fileExtension(path) {
        return this.paths.fileExtension(path);
    }
    relativePath(path) {
        return this.paths.relativePath(path);
    }
    resolvePath(path) {
        return this.paths.resolvePath(path);
    }
    async read(path) {
        return this.#files.get(projectPath(path))?.slice() ?? null;
    }
    async readPrefix(path, length) {
        return this.#files.get(projectPath(path))?.slice(0, length) ?? null;
    }
    async list(directory) {
        projectPath(directory, true);
        if (this.#files.has(directory))
            throw new StoredProjectMigrationError("file-conflict", "Cannot list a file", directory);
        const prefix = directory ? `${directory}/` : "";
        const entries = new Map();
        for (const path of this.#files.keys()) {
            if (!path.startsWith(prefix))
                continue;
            const parts = path.slice(prefix.length).split("/");
            entries.set(parts[0], parts.length > 1);
        }
        return [...entries].map(([name, isDirectory]) => ({ name, isDirectory }));
    }
}
