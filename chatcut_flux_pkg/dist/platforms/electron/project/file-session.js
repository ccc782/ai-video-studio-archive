import { readStoredProjectFiles, applyStoredProjectFileWrites, } from "./files.js";
import { ProjectFileWatcher, } from "./file-watcher.js";
import { assertProjectFilesUnchanged, projectFileContents, } from "./file-content.js";
import { replaceProjectFilesAtomically, withProjectFileAccess, } from "./file-transaction.js";
import lockfile from "proper-lockfile";
import { validateMemoryProjectIntegrity } from "../../../project/model-integrity.js";
export class ProjectFileSessionError extends Error {
    code;
    constructor(code) {
        super(`Project file ${code}`);
        this.code = code;
        this.name = "ProjectFileSessionError";
    }
}
/** Owns accepted bytes and monitoring for one host's project-file session. */
export class ProjectFileSession {
    projectFilePath;
    #watcher;
    #acceptedFiles;
    #publication;
    #pending = Promise.resolve();
    #closed = false;
    #held = false;
    #busy = false;
    constructor(projectFilePath, onChange, onError) {
        this.projectFilePath = projectFilePath;
        this.#watcher = new ProjectFileWatcher(onChange, onError);
    }
    /** Loading a candidate never publishes its migration or repairs. */
    open(converter, readMediaFileInfo, prepare) {
        return this.#enqueue(async () => {
            if (this.#acceptedFiles)
                throw new ProjectFileSessionError("session-already-open");
            const diskFiles = await readStoredProjectFiles(this.projectFilePath);
            const { value, ...publication } = await this.#load(converter, readMediaFileInfo, prepare, diskFiles.files, false);
            this.#assertActive();
            this.#acceptedFiles = diskFiles;
            this.#publication = publication;
            return value;
        });
    }
    watch() {
        return this.#enqueue(async () => {
            const expected = this.#requireAcceptedFiles();
            const diskFiles = await this.#watcher.open(this.projectFilePath, expected.files);
            if (!diskFiles)
                return false;
            try {
                assertProjectFilesUnchanged(diskFiles.files, projectFileContents(expected.files));
            }
            catch (error) {
                this.#watcher.close();
                throw error;
            }
            this.#acceptedFiles = diskFiles;
            return true;
        });
    }
    commit() {
        return this.#enqueue(() => this.#commit());
    }
    /** Detached bytes of the last accepted commit, without disk I/O or queueing. */
    getCommittedFiles(limits = {
        maxBytes: 256 * 1024 * 1024,
        maxFiles: 50_000,
    }) {
        if (!Number.isSafeInteger(limits.maxBytes) ||
            limits.maxBytes < 0 ||
            !Number.isSafeInteger(limits.maxFiles) ||
            limits.maxFiles < 1)
            throw new RangeError("Invalid project snapshot limits");
        const accepted = this.#requireAcceptedFiles();
        if (this.#publication)
            throw new ProjectFileSessionError("session-not-committed");
        let bytes = 0;
        let count = 0;
        for (const path in accepted.files) {
            const file = accepted.files[path];
            bytes += Buffer.byteLength(file.text) + (file.bytes?.byteLength ?? 0);
            if (++count > limits.maxFiles || bytes > limits.maxBytes)
                throw new ProjectFileSessionError("snapshot-too-large");
        }
        return Object.fromEntries(Object.entries(accepted.files).map(([path, file]) => [
            path,
            {
                text: file.text,
                version: file.version,
                ...(file.bytes ? { bytes: new Uint8Array(file.bytes) } : {}),
            },
        ]));
    }
    save(write) {
        return this.#enqueue(async () => {
            const committed = await this.#commit();
            if (!committed.ok)
                return committed;
            const saved = await this.#write(this.#requireAcceptedFiles(), write, false);
            if (saved.result.ok && !this.#closed)
                this.#acceptedFiles = saved.projectFiles;
            return saved.result;
        });
    }
    reload(converter, readMediaFileInfo, prepare) {
        return this.#enqueue(async () => {
            const diskFiles = await readStoredProjectFiles(this.projectFilePath, this.#requireAcceptedFiles().files);
            const { value, ...publication } = await this.#load(converter, readMediaFileInfo, prepare, diskFiles.files, true);
            this.#assertActive();
            const accepted = await this.#publish(diskFiles, publication);
            if (!accepted.result.ok)
                throw Object.assign(new Error(accepted.result.message), accepted.result);
            this.#assertActive();
            this.#acceptedFiles = accepted.projectFiles;
            this.#publication = undefined;
            return value;
        });
    }
    pause() {
        this.#held = true;
        this.#watcher.pause();
    }
    resume() {
        this.#held = false;
        if (!this.#closed && !this.#busy)
            this.#watcher.resume();
    }
    close() {
        this.#closed = true;
        this.#watcher.close();
        this.#publication = undefined;
        this.#acceptedFiles = undefined;
    }
    async #load(converter, readMediaFileInfo, prepare, files, publishRepairs) {
        const result = await converter.convert(this.projectFilePath, readMediaFileInfo, files, { deferMigration: true });
        if (!result.ok)
            throw Object.assign(new Error(result.message, { cause: result.error }), result);
        const { model = result.model, ...prepared } = await prepare(result.model);
        const integrityError = validateMemoryProjectIntegrity(model);
        if (integrityError)
            throw new Error(integrityError);
        return {
            ...prepared,
            migration: model.readOnly ? undefined : result.migration,
            repairs: publishRepairs && !model.readOnly ? result.repairs : undefined,
        };
    }
    async #commit() {
        let expected = this.#requireAcceptedFiles();
        const publication = this.#publication;
        if (!publication)
            return { ok: true };
        if (publication.migration ||
            publication.write ||
            Object.keys(publication.repairs ?? {}).length) {
            if (publication.migration && publication.write) {
                const migrated = await this.#publish(expected, {
                    migration: publication.migration,
                });
                if (!migrated.result.ok)
                    return migrated.result;
                expected = migrated.projectFiles;
                this.#assertActive();
                this.#acceptedFiles = expected;
                this.#publication = { ...publication, migration: undefined };
            }
            const accepted = await this.#publish(expected, this.#publication);
            if (!accepted.result.ok)
                return accepted.result;
            if (!this.#closed)
                this.#acceptedFiles = accepted.projectFiles;
        }
        this.#publication = undefined;
        return { ok: true };
    }
    async #publish(expected, publication) {
        if (publication.migration && publication.write) {
            const migrated = await this.#publish(expected, {
                migration: publication.migration,
            });
            if (!migrated.result.ok)
                return migrated;
            return this.#write(migrated.projectFiles, publication.write);
        }
        return this.#write(expected, publication.write ??
            (async (receipt) => {
                const repairs = publication.repairs ?? {};
                if (publication.migration || Object.keys(repairs).length) {
                    if (expected.readOnly)
                        return {
                            ok: false,
                            code: "invalid-project",
                            message: "Cannot repair a read-only Project",
                            path: this.projectFilePath,
                        };
                    const contents = projectFileContents(expected.files);
                    const changes = new Map(publication.migration?.files.map((file) => [file.path, file]));
                    if (!changes.has(this.projectFilePath))
                        changes.set(this.projectFilePath, {
                            path: this.projectFilePath,
                            before: Buffer.from(contents[this.projectFilePath]),
                            contents: Buffer.from(contents[this.projectFilePath]),
                        });
                    for (const [path, content] of Object.entries(repairs)) {
                        changes.set(path, {
                            path,
                            before: changes.has(path)
                                ? changes.get(path).before
                                : contents[path] === undefined
                                    ? null
                                    : Buffer.from(contents[path]),
                            contents: content === null ? null : Buffer.from(content),
                        });
                    }
                    await publication.migration?.assertUnchanged();
                    await replaceProjectFilesAtomically(this.projectFilePath, [
                        ...changes.values(),
                    ]);
                    receipt(Object.fromEntries([...changes.values()].map((file) => [file.path, file.contents])));
                }
                return { ok: true };
            }));
    }
    async #write(expected, write, requireUnchanged = true) {
        let compromised;
        const release = await lockfile.lock(this.projectFilePath, {
            stale: 30_000,
            update: 10_000,
            retries: { retries: 50, factor: 1.3, minTimeout: 25, maxTimeout: 200 },
            onCompromised: (error) => {
                compromised = error;
            },
        });
        try {
            return await withProjectFileAccess(this.projectFilePath, async (_recovered, access) => {
                this.#assertActive();
                const current = await readStoredProjectFiles(this.projectFilePath, expected.files, access);
                // Ordinary edits use the latest disk files as transaction before-images.
                // Candidate publication still requires the snapshot it converted.
                if (requireUnchanged)
                    assertProjectFilesUnchanged(current.files, projectFileContents(expected.files));
                if (compromised)
                    throw compromised;
                this.#assertActive();
                let writtenFiles = {};
                const result = await write((files) => {
                    writtenFiles = files;
                }, access);
                const projectFiles = result.ok
                    ? await applyStoredProjectFileWrites(this.projectFilePath, current, writtenFiles)
                    : current;
                if (result.ok) {
                    try {
                        this.#watcher.acceptFiles(this.projectFilePath, projectFiles);
                    }
                    catch (error) {
                        reportSaveIssue("Project saved; watcher baseline could not be updated", error);
                    }
                }
                if (compromised)
                    reportSaveIssue("Project save mutex was compromised", compromised);
                return { result, projectFiles };
            });
        }
        finally {
            // A committed save must stay successful even if coordination cleanup fails.
            await release().catch((error) => reportSaveIssue("Project save mutex could not be released", error));
        }
    }
    #requireAcceptedFiles() {
        this.#assertActive();
        if (!this.#acceptedFiles)
            throw new ProjectFileSessionError("session-not-open");
        return this.#acceptedFiles;
    }
    #assertActive() {
        if (this.#closed)
            throw new ProjectFileSessionError("session-closed");
    }
    #enqueue(run) {
        const next = this.#pending.then(async () => {
            this.#assertActive();
            this.#busy = true;
            this.#watcher.pause();
            try {
                return await run();
            }
            finally {
                this.#busy = false;
                if (!this.#closed) {
                    if (this.#held)
                        this.#watcher.pause();
                    else
                        this.#watcher.resume();
                }
            }
        });
        this.#pending = next.then(() => undefined, () => undefined);
        return next;
    }
}
function reportSaveIssue(message, error) {
    try {
        console.warn(message, error);
    }
    catch {
        /* Diagnostics cannot change the outcome of a write. */
    }
}
