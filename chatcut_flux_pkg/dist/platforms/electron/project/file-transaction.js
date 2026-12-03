import { projectFileError } from "../../../project/file-error.js";
import { resolveFluxArtifactsDir } from "../artifacts.js";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, open, readFile, readdir, realpath, rename, rm, rmdir, unlink, } from "node:fs/promises";
import { hostname } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep, win32, } from "node:path";
import { promisify, TextEncoder } from "node:util";
const SAVE_DIRECTORY = ".project-save";
const accessStateKey = Symbol.for("@chatcut/flux/project-file-access");
export class StoredProjectFileTransactionError extends Error {
    code;
    path;
    saveError;
    constructor(code, message, path, saveError) {
        super(message);
        this.code = code;
        this.path = path;
        this.saveError = saveError;
    }
}
/** Windows stream spellings can alias another project file's ordinary bytes. */
export function assertProjectFilePath(path, platform = process.platform) {
    const root = win32.parse(path).root;
    const driveRoot = /^(?:[A-Za-z]:[\\/]|\\\\[?.]\\[A-Za-z]:[\\/])$/.test(root)
        ? root
        : "";
    if (platform === "win32" && path.slice(driveRoot.length).includes(":"))
        throw new StoredProjectFileTransactionError("invalid-resource-path", "Project metadata cannot use Windows file streams", path);
}
const globalWithAccessState = globalThis;
const state = (globalWithAccessState[accessStateKey] ??= {
    instanceId: randomUUID(),
    queues: new Map(),
});
const activeAccess = (state.activeAccess ??= new WeakSet());
const activeRoots = (state.activeRoots ??= new Set());
function hash(text) {
    return text === null ? null : createHash("sha256").update(text).digest("hex");
}
function isMissing(error) {
    return error?.code === "ENOENT";
}
async function readText(path) {
    assertProjectFilePath(path);
    try {
        return await readFile(path, "utf8");
    }
    catch (error) {
        if (isMissing(error))
            return null;
        throw error;
    }
}
async function readBytes(path) {
    assertProjectFilePath(path);
    try {
        const info = await lstat(path);
        if (!info.isFile() || info.isSymbolicLink())
            throw new StoredProjectFileTransactionError("invalid-resource-path", "Expected a regular project file", path);
        return await readFile(path);
    }
    catch (error) {
        if (isMissing(error))
            return null;
        throw error;
    }
}
function resolveResourcePath(root, name) {
    assertProjectFilePath(name);
    if (!name ||
        isAbsolute(name) ||
        name.includes("\\") ||
        name.split("/").some((part) => !part || part === "." || part === "..")) {
        throw new StoredProjectFileTransactionError("invalid-resource-path", "Invalid project save recovery path", name);
    }
    const path = resolve(root, name);
    if (!path.startsWith(`${resolve(root)}${sep}`) ||
        name.split("/")[0].startsWith(SAVE_DIRECTORY)) {
        throw new StoredProjectFileTransactionError("invalid-resource-path", "Project save recovery path leaves the project", name);
    }
    return path;
}
async function assertResourceParent(root, path) {
    const canonicalRoot = await realpath(root);
    let parent = dirname(path);
    for (;;) {
        try {
            const canonicalParent = await realpath(parent);
            if (canonicalParent !== canonicalRoot &&
                !canonicalParent.startsWith(`${canonicalRoot}${sep}`)) {
                throw new StoredProjectFileTransactionError("invalid-resource-path", "Project save resource follows a directory outside the project", path);
            }
            return;
        }
        catch (error) {
            if (!isMissing(error) || parent === root)
                throw error;
            parent = dirname(parent);
        }
    }
}
async function atomicText(path, text, temporaryPath = `${path}.${randomUUID()}.tmp`) {
    assertProjectFilePath(path);
    await mkdir(dirname(path), { recursive: true });
    let handle;
    try {
        handle = await open(temporaryPath, "wx");
        await handle.writeFile(text, "utf8");
        await handle.sync();
        await handle.close();
        handle = undefined;
        await rename(temporaryPath, path);
    }
    finally {
        if (handle)
            await handle.close().catch(() => undefined);
        await unlink(temporaryPath).catch(() => undefined);
    }
}
async function publicationPathState(path) {
    try {
        const entry = await lstat(path);
        return {
            kind: entry.isSymbolicLink()
                ? "symlink"
                : entry.isDirectory()
                    ? "directory"
                    : entry.isFile()
                        ? "file"
                        : "other",
        };
    }
    catch (error) {
        return isMissing(error)
            ? { kind: "missing" }
            : { kind: "unavailable", error: projectFileError(error) };
    }
}
function processStart(pid) {
    return new Promise((resolveStart) => {
        if (process.platform === "win32") {
            resolveStart(null);
            return;
        }
        execFile("ps", ["-p", String(pid), "-o", "lstart="], { env: { ...process.env, LC_ALL: "C" }, timeout: 3_000 }, (error, stdout) => {
            resolveStart(error ? null : stdout.trim() || null);
        });
    });
}
async function ownerIsActive(owner, root) {
    if (owner.host !== hostname())
        return true;
    if (owner.pid === process.pid && owner.instanceId === state.instanceId) {
        if (activeRoots.size === 0)
            return false;
        // A path alias can bypass the lexical queue while its owner is still running.
        const canonicalRoot = await realpath(root);
        for (const activeRoot of activeRoots) {
            if ((await realpath(activeRoot)) === canonicalRoot)
                return true;
        }
        return false;
    }
    try {
        process.kill(owner.pid, 0);
    }
    catch (error) {
        if (error.code === "ESRCH")
            return false;
        return true;
    }
    const currentStart = await processStart(owner.pid);
    return !currentStart || !owner.start || currentStart === owner.start;
}
function validateRecord(root, value) {
    const record = value;
    if (!record ||
        (record.version !== 1 && record.version !== 2) ||
        typeof record.id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(record.id) ||
        !Number.isSafeInteger(record.owner?.pid) ||
        (record.owner?.pid ?? 0) <= 0 ||
        typeof record.owner?.instanceId !== "string" ||
        typeof record.owner.host !== "string" ||
        (record.owner.start !== null && typeof record.owner.start !== "string") ||
        !Array.isArray(record.entries)) {
        throw new StoredProjectFileTransactionError("invalid-recovery-record", "Project save recovery record is invalid; files were preserved");
    }
    const paths = new Set();
    for (const entry of record.entries) {
        resolveResourcePath(root, entry.path);
        if (paths.has(entry.path) ||
            (entry.pendingManifest !== undefined &&
                typeof entry.pendingManifest !== "boolean") ||
            (entry.before !== null && typeof entry.before !== "string") ||
            (record.version === 2 &&
                typeof entry.before === "string" &&
                Buffer.from(entry.before, "base64").toString("base64") !==
                    entry.before) ||
            (entry.after !== null && !/^[a-f0-9]{64}$/.test(entry.after))) {
            throw new StoredProjectFileTransactionError("invalid-recovery-record", "Project save recovery entry is invalid; files were preserved");
        }
        paths.add(entry.path);
    }
}
async function rollback(root, record) {
    validateRecord(root, record);
    const restore = [];
    for (const entry of record.entries) {
        const path = resolveResourcePath(root, entry.path);
        await assertResourceParent(root, path);
        const current = await readBytes(path);
        const before = entry.before === null
            ? null
            : Buffer.from(entry.before, record.version === 1 ? "utf8" : "base64");
        if (hash(current) === hash(before))
            continue;
        if (entry.pendingManifest ||
            (record.version === 1 && entry.after === null) ||
            hash(current) !== entry.after) {
            throw new StoredProjectFileTransactionError("recovery-conflict", "Project files changed outside the interrupted save; recovery preserved all files", path);
        }
        restore.push({ entry, path });
    }
    for (const { entry, path } of restore) {
        if (entry.before === null) {
            await unlink(path).catch((error) => {
                if (!isMissing(error))
                    throw error;
            });
        }
        else {
            const temporaryPath = `${path}.${record.id}.restore.tmp`;
            await unlink(temporaryPath).catch((error) => {
                if (!isMissing(error))
                    throw error;
            });
            await atomicText(path, Buffer.from(entry.before, record.version === 1 ? "utf8" : "base64"), temporaryPath);
        }
    }
    for (const entry of record.entries) {
        const path = resolveResourcePath(root, entry.path);
        await unlink(`${path}.${record.id}.tmp`).catch((error) => {
            if (!isMissing(error))
                throw error;
        });
        await unlink(`${path}.${record.id}.restore.tmp`).catch((error) => {
            if (!isMissing(error))
                throw error;
        });
    }
    await unlink(join(root, SAVE_DIRECTORY, "record.json"));
    await rmdir(join(root, SAVE_DIRECTORY)).catch(() => undefined);
}
async function recover(root) {
    const rootEntries = await readdir(root).catch((error) => {
        if (isMissing(error))
            return [];
        throw error;
    });
    for (const name of rootEntries) {
        const match = /^\.project-save-(\d+)-[a-f0-9-]{36}\.tmp$/.exec(name);
        if (!match)
            continue;
        try {
            process.kill(Number(match[1]), 0);
        }
        catch (error) {
            if (error.code === "ESRCH") {
                await rm(join(root, name), { force: true, recursive: true });
            }
        }
    }
    const directory = join(root, SAVE_DIRECTORY);
    const directoryInfo = await lstat(directory).catch((error) => {
        if (isMissing(error))
            return null;
        throw error;
    });
    if (!directoryInfo)
        return false;
    if (!directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) {
        throw new StoredProjectFileTransactionError("invalid-recovery-record", "Invalid project save directory; files were preserved", directory);
    }
    const text = await readText(join(directory, "record.json"));
    if (text === null) {
        const leftovers = await readdir(directory);
        if (leftovers.some((name) => !/^record\.json\.[a-f0-9-]{36}\.tmp$/.test(name))) {
            throw new StoredProjectFileTransactionError("invalid-recovery-record", "Unknown project save files were preserved", directory);
        }
        for (const name of leftovers) {
            await unlink(join(directory, name)).catch((error) => {
                if (!isMissing(error))
                    throw error;
            });
        }
        await rmdir(directory).catch((error) => {
            if (!isMissing(error) && error.code !== "ENOTEMPTY")
                throw error;
        });
        return false;
    }
    let record;
    try {
        record = JSON.parse(text);
    }
    catch {
        throw new StoredProjectFileTransactionError("invalid-recovery-record", "Project save recovery record is unreadable; files were preserved", join(directory, "record.json"));
    }
    validateRecord(root, record);
    if (await ownerIsActive(record.owner, root)) {
        throw new StoredProjectFileTransactionError("concurrent-save", "Project is being saved; try again after it finishes", root);
    }
    await rollback(root, record);
    return true;
}
async function assertNoPendingSave(root) {
    const directory = join(root, SAVE_DIRECTORY);
    const pending = await lstat(directory).catch((error) => {
        if (isMissing(error))
            return null;
        throw error;
    });
    if (pending)
        throw new StoredProjectFileTransactionError("concurrent-save", "Project has a pending save. Let the editor finish or recover it before reading.", directory);
}
export function withProjectFileAccess(projectFilePath, run, access, options) {
    assertProjectFilePath(projectFilePath);
    const root = resolve(dirname(projectFilePath));
    if (access) {
        if (!activeAccess.has(access) || access.root !== root)
            return Promise.reject(new Error("Project file access is expired or belongs to another project"));
        return run(access.recovered, access);
    }
    const previous = state.queues.get(root) ?? Promise.resolve();
    const operation = previous.then(async () => {
        const recoverInterruptedSave = options?.recoverInterruptedSave !== false;
        if (!recoverInterruptedSave)
            await assertNoPendingSave(root);
        const owned = {
            root,
            recovered: recoverInterruptedSave && (await recover(root)),
        };
        activeAccess.add(owned);
        activeRoots.add(root);
        try {
            const result = await run(owned.recovered, owned);
            if (!recoverInterruptedSave)
                await assertNoPendingSave(root);
            return result;
        }
        finally {
            activeAccess.delete(owned);
            activeRoots.delete(root);
        }
    });
    const tail = operation.then(() => undefined, () => undefined);
    state.queues.set(root, tail);
    void tail.then(() => {
        if (state.queues.get(root) === tail)
            state.queues.delete(root);
    });
    return operation;
}
async function observePublicationOpenProcesses(paths) {
    const capturedAtMs = Date.now();
    let result;
    try {
        const { stdout } = await promisify(execFile)(join(resolveFluxArtifactsDir(), "flux-file-open-processes.exe"), [...paths], { timeout: 1000, maxBuffer: 65536, windowsHide: true });
        const observedPaths = JSON.parse(stdout);
        if (!Array.isArray(observedPaths))
            throw new Error("File opener helper returned no path list");
        result = { paths: observedPaths };
    }
    catch (error) {
        result = { error: projectFileError(error) };
    }
    return {
        reportingProcessId: process.pid,
        capturedAtMs,
        durationMs: Date.now() - capturedAtMs,
        ...result,
    };
}
export async function beginProjectFileTransaction(projectFilePath, preparedFiles) {
    return beginChanges(projectFilePath, preparedFiles.map((file) => ({
        path: file.path,
        contents: typeof file.text === "string"
            ? new TextEncoder().encode(file.text)
            : file.text,
    })), true);
}
async function beginChanges(projectFilePath, preparedFiles, deferredManifest) {
    const root = resolve(dirname(projectFilePath));
    const id = randomUUID();
    await mkdir(root, { recursive: true });
    const entries = [];
    for (const file of [
        ...preparedFiles,
        ...(deferredManifest ? [{ path: projectFilePath, contents: null }] : []),
    ]) {
        const name = relative(root, file.path).split(sep).join("/");
        resolveResourcePath(root, name);
        await assertResourceParent(root, file.path);
        const before = await readBytes(file.path);
        if ("before" in file && hash(file.before ?? null) !== hash(before))
            throw new StoredProjectFileTransactionError("recovery-conflict", "Project changed after migration", file.path);
        if (file.contents !== null && hash(before) === hash(file.contents))
            continue;
        if (entries.some((entry) => entry.path === name)) {
            throw new StoredProjectFileTransactionError("invalid-resource-path", "Duplicate project resource in save", file.path);
        }
        entries.push({
            pendingManifest: deferredManifest && file.path === projectFilePath,
            after: hash(file.contents),
            before: before === null ? null : Buffer.from(before).toString("base64"),
            path: name,
        });
    }
    state.start ??= processStart(process.pid);
    const record = {
        entries,
        id,
        owner: {
            host: hostname(),
            instanceId: state.instanceId,
            pid: process.pid,
            start: await state.start,
        },
        version: 2,
    };
    const directory = join(root, SAVE_DIRECTORY);
    const prepare = join(root, `${SAVE_DIRECTORY}-${process.pid}-${id}.tmp`);
    await mkdir(prepare, { recursive: true });
    try {
        await atomicText(join(prepare, "record.json"), JSON.stringify(record));
        try {
            await rename(prepare, directory);
        }
        catch (error) {
            const failure = projectFileError(error);
            // Observe before cleanup removes the prepared directory.
            const [source, destination, openProcesses] = await Promise.all([
                publicationPathState(prepare),
                publicationPathState(directory),
                process.platform === "win32" &&
                    (failure.code === "EBUSY" || failure.code === "EPERM")
                    ? observePublicationOpenProcesses([
                        prepare,
                        join(prepare, "record.json"),
                        directory,
                        join(directory, "record.json"),
                    ])
                    : undefined,
            ]);
            throw new StoredProjectFileTransactionError("recovery-publication-failed", failure.message, directory, {
                stage: "publish-recovery-record",
                error: failure,
                publication: {
                    sourcePath: prepare,
                    destinationPath: directory,
                    source,
                    destination,
                    ...(openProcesses && { openProcesses }),
                },
            });
        }
    }
    catch (error) {
        await rm(prepare, { force: true, recursive: true }).catch(() => undefined);
        throw error;
    }
    let committed = false;
    return {
        async beforeWrite(path, text) {
            const name = relative(root, path).split(sep).join("/");
            const entry = entries.find((candidate) => candidate.path === name);
            if (!entry)
                return false;
            const expected = hash(text);
            if (entry.after !== expected) {
                if (!deferredManifest ||
                    path !== projectFilePath ||
                    entry.after !== null) {
                    throw new StoredProjectFileTransactionError("recovery-conflict", "Project resource changed after save preparation", path);
                }
                entry.after = expected;
                entry.pendingManifest = false;
                await atomicText(join(directory, "record.json"), JSON.stringify(record));
            }
            return (path !== projectFilePath ||
                hash(entry.before === null ? null : Buffer.from(entry.before, "base64")) !== expected);
        },
        async commit() {
            await unlink(join(directory, "record.json"));
            committed = true;
            await rmdir(directory).catch(() => undefined);
        },
        async rollback() {
            if (!committed)
                await rollback(root, record);
        },
        temporaryPath(path) {
            return `${path}.${id}.tmp`;
        },
    };
}
export async function replaceProjectFilesAtomically(projectFilePath, files) {
    const prepared = files.map((file) => "text" in file
        ? { path: file.path, contents: new TextEncoder().encode(file.text) }
        : file);
    const resources = prepared.filter((file) => file.path !== projectFilePath);
    const manifest = prepared.find((file) => file.path === projectFilePath);
    if (!manifest || manifest.contents === null) {
        throw new StoredProjectFileTransactionError("invalid-resource-path", "Project migration did not produce a manifest", projectFilePath);
    }
    const ordered = [...resources, manifest];
    const transaction = await beginChanges(projectFilePath, ordered, false);
    try {
        for (const file of ordered) {
            if (!(await transaction.beforeWrite(file.path, file.contents)))
                continue;
            if (file.contents === null) {
                await unlink(file.path).catch((error) => {
                    if (!isMissing(error))
                        throw error;
                });
            }
            else {
                await atomicText(file.path, file.contents, transaction.temporaryPath(file.path));
            }
        }
        await transaction.commit();
    }
    catch (error) {
        await transaction.rollback();
        throw error;
    }
}
