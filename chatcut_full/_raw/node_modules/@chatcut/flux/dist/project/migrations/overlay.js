export class StoredProjectMigrationError extends Error {
    code;
    path;
    fromVersion;
    toVersion;
    constructor(code, message, path, fromVersion, toVersion, options) {
        super(message, options);
        this.code = code;
        this.path = path;
        this.fromVersion = fromVersion;
        this.toVersion = toVersion;
        this.name = "StoredProjectMigrationError";
    }
}
export function projectPath(path, directory = false) {
    if (directory && path === "")
        return path;
    if (!path ||
        path.includes("\\") ||
        path.split("/").some((part) => /^[A-Za-z]:/.test(part)) ||
        path.includes("\0") ||
        path.split("/").some((part) => !part || part === "." || part === "..") ||
        path.split("/")[0].startsWith(".project-save")) {
        throw new StoredProjectMigrationError("invalid-path", "Expected a project-relative path", path);
    }
    return path;
}
export class ProjectMigrationOverlay {
    storage;
    onError;
    log(path, error) {
        try {
            if (this.onError)
                this.onError(path, error);
            else
                console.warn(`[project migration] ${path}:`, error);
        }
        catch {
            console.warn(`[project migration] ${path}:`, error);
        }
    }
    #overlay = new Map();
    #reads = new Map();
    #directories = new Map();
    root;
    projectFile;
    constructor(storage, onError) {
        this.storage = storage;
        this.onError = onError;
        this.root = storage.root;
        this.projectFile = storage.projectFile;
    }
    relativePath(path) {
        return projectPath(this.storage.relativePath(path));
    }
    fileExtension(path) {
        return this.storage.fileExtension(path);
    }
    relativeFilePath(path) {
        return this.storage.relativePath(this.storage.resolvePath(path));
    }
    resolvePath(path) {
        return this.storage.resolvePath(path);
    }
    async #readOriginal(path) {
        return this.storage.read(path);
    }
    async #withoutAppleDoubleFiles(directory, entries) {
        const result = [];
        for (const entry of entries) {
            if (entry.isDirectory || !entry.name.startsWith("._")) {
                result.push(entry);
                continue;
            }
            const path = directory ? `${directory}/${entry.name}` : entry.name;
            const bytes = await this.storage.readPrefix(path, 4);
            if (bytes === null)
                continue;
            const prefix = bytes.subarray(0, 4);
            // Finder resource forks are filesystem sidecars, not project metadata.
            if (prefix.length === 4 &&
                prefix[0] === 0 &&
                prefix[1] === 5 &&
                prefix[2] === 0x16 &&
                prefix[3] === 7)
                continue;
            result.push(entry);
        }
        return result;
    }
    async #listOriginal(directory) {
        return this.#withoutAppleDoubleFiles(directory, await this.storage.list(directory));
    }
    async #readSource(path) {
        if (!this.#reads.has(path)) {
            const bytes = await this.#readOriginal(path);
            this.#reads.set(path, bytes === null ? null : Uint8Array.from(bytes));
        }
        return this.#reads.get(path);
    }
    async #read(path) {
        projectPath(path);
        return this.#overlay.has(path)
            ? this.#overlay.get(path)
            : this.#readSource(path);
    }
    async readOriginalBytes(path) {
        projectPath(path);
        return (await this.#readSource(path))?.slice() ?? null;
    }
    async readBytes(path) {
        const bytes = await this.#read(path);
        if (bytes === null)
            throw new StoredProjectMigrationError("missing-file", "Project file does not exist", path);
        return bytes.slice();
    }
    async readText(path) {
        return new TextDecoder("utf-8", { fatal: true }).decode(await this.readBytes(path));
    }
    async readJson(path) {
        try {
            const value = JSON.parse(await this.readText(path));
            if (typeof value !== "object" || value === null || Array.isArray(value))
                throw new Error("Expected a JSON object");
            return value;
        }
        catch (error) {
            if (error instanceof StoredProjectMigrationError)
                throw error;
            throw new StoredProjectMigrationError("invalid-project", `Cannot read JSON: ${String(error)}`, path, undefined, undefined, { cause: error });
        }
    }
    async listFiles(directory = "") {
        projectPath(directory, true);
        if (directory && this.#overlay.get(directory) instanceof Uint8Array)
            throw new StoredProjectMigrationError("file-conflict", "Cannot list a file", directory);
        if (!this.#directories.has(directory)) {
            if (directory && this.#overlay.get(directory) === null) {
                // The source still contains the removed file; its bytes are tracked separately.
            }
            else {
                this.#directories.set(directory, await this.#listOriginal(directory));
            }
        }
        const entries = new Map((this.#directories.get(directory) ?? []).map((entry) => [
            entry.name,
            entry.isDirectory,
        ]));
        const prefix = directory ? `${directory}/` : "";
        for (const [path, bytes] of this.#overlay) {
            if (!path.startsWith(prefix))
                continue;
            const parts = path.slice(prefix.length).split("/");
            if (parts.length === 1 && bytes === null)
                entries.delete(parts[0]);
            else if (bytes !== null)
                entries.set(parts[0], parts.length > 1);
        }
        return [...entries]
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .map(([name, isDirectory]) => ({ name, isDirectory }));
    }
    async exists(path) {
        projectPath(path);
        const parent = path.includes("/")
            ? path.slice(0, path.lastIndexOf("/"))
            : "";
        const name = path.slice(path.lastIndexOf("/") + 1);
        return (await this.listFiles(parent)).some((entry) => entry.name === name);
    }
    async writeBytes(path, bytes) {
        projectPath(path);
        const parts = path.split("/");
        let directory = "";
        for (let index = 0; index < parts.length; index++) {
            const entry = (await this.listFiles(directory)).find((entry) => entry.name === parts[index]);
            if (entry && entry.isDirectory !== index < parts.length - 1)
                throw new StoredProjectMigrationError("file-conflict", "File/directory collision", path);
            directory = directory ? `${directory}/${parts[index]}` : parts[index];
            if (index < parts.length - 1 &&
                this.#overlay.get(directory) === null &&
                (await this.#readSource(directory)) !== null)
                throw new StoredProjectMigrationError("file-conflict", "Cannot replace a file with a directory in one migration", directory);
        }
        const original = await this.#readSource(path);
        const existing = this.#overlay.get(path) ?? original;
        if (/^\.project-migrations(?:\/|-)/.test(path) &&
            existing !== null &&
            !equalBytes(existing, bytes))
            throw new StoredProjectMigrationError("file-conflict", "Cannot overwrite migration recovery files", path);
        this.#overlay.set(path, Uint8Array.from(bytes));
    }
    async writeText(path, text) {
        await this.writeBytes(path, new TextEncoder().encode(text));
    }
    async writeJson(path, value) {
        const text = JSON.stringify(value, null, 2);
        if (text === undefined)
            throw new StoredProjectMigrationError("invalid-project", "Value is not JSON", path);
        await this.writeText(path, `${text}\n`);
    }
    async remove(path) {
        if (/^\.project-migrations(?:\/|-)/.test(path))
            throw new StoredProjectMigrationError("file-conflict", "Cannot remove migration recovery files", path);
        await this.readBytes(path);
        this.#overlay.set(path, null);
    }
    async move(from, to) {
        if (await this.exists(to))
            throw new StoredProjectMigrationError("file-conflict", "Move destination already exists", to);
        await this.writeBytes(to, await this.readBytes(from));
        await this.remove(from);
    }
    async migrateReferencedJson(property, migrate) {
        const manifest = await this.readJson(this.projectFile);
        const refs = manifest[property];
        if (!Array.isArray(refs))
            return;
        for (const ref of refs) {
            if (typeof ref !== "object" ||
                ref === null ||
                typeof ref.resourcePath !== "string")
                continue;
            const path = ref.resourcePath;
            await this.writeJson(path, await migrate(await this.readJson(path), path));
        }
    }
    originalFiles() {
        return new Map([...this.#reads].map(([path, bytes]) => [path, bytes?.slice() ?? null]));
    }
    changes() {
        return [...this.#overlay]
            .filter(([path, contents]) => !equalBytes(contents, this.#reads.get(path)))
            .map(([path, contents]) => ({
            path,
            contents: contents?.slice() ?? null,
            before: this.#reads.get(path)?.slice() ?? null,
        }));
    }
    async assertUnchanged() {
        for (const [path, bytes] of this.#reads) {
            if (!equalBytes(bytes, await this.#readOriginal(path)))
                throw new StoredProjectMigrationError("file-conflict", "Project changed during migration", path);
        }
        const ordered = (entries) => JSON.stringify([...entries].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
        for (const [path, entries] of this.#directories) {
            if (ordered(entries) !== ordered(await this.#listOriginal(path)))
                throw new StoredProjectMigrationError("file-conflict", "Project directory changed during migration", path);
        }
    }
}
function equalBytes(a, b) {
    return a === null || b === null
        ? a === b
        : a.length === b.length && a.every((byte, index) => byte === b[index]);
}
