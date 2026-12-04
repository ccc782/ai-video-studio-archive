import { watch } from "node:fs";
import { dirname } from "node:path";
import { sameProjectFileContent } from "./file-content.js";
import { readStoredProjectFiles, readProjectFile, readFileStatKey, } from "./files.js";
import { withProjectFileAccess } from "./file-transaction.js";
export class ProjectFileWatchError extends Error {
    code;
    path;
    constructor(code, path, cause) {
        super(`Project file monitoring failed: ${path}`, { cause });
        this.code = code;
        this.path = path;
        this.name = "ProjectFileWatchError";
    }
}
export class ProjectFileWatcher {
    #onChange;
    #onError;
    #poll = null;
    #detecting = false;
    #pending = false;
    #files = {};
    #generation = 0;
    #paused = false;
    #projectPath = null;
    #timer = null;
    #watchers = new Map();
    constructor(onChange, onError = console.warn) {
        this.#onChange = onChange;
        this.#onError = onError;
    }
    async open(projectPath, previous) {
        this.close();
        const generation = this.#generation;
        const projectFiles = await readStoredProjectFiles(projectPath, previous);
        if (generation !== this.#generation)
            return null;
        this.#projectPath = projectPath;
        this.#setFiles(projectFiles);
        // Directory watches can silently remain attached to a replaced inode.
        this.#poll = setInterval(() => this.#scheduleRefresh(), 2_000);
        this.#poll.unref?.();
        this.#scheduleRefresh();
        return projectFiles;
    }
    close() {
        this.#generation += 1;
        if (this.#poll)
            clearInterval(this.#poll);
        this.#poll = null;
        this.#pending = false;
        if (this.#timer)
            clearTimeout(this.#timer);
        this.#timer = null;
        for (const watcher of this.#watchers.values())
            watcher.close();
        this.#watchers.clear();
        this.#files = {};
        this.#paused = false;
        this.#projectPath = null;
    }
    pause() {
        this.#generation += 1;
        this.#paused = true;
        this.#pending = false;
        if (this.#timer)
            clearTimeout(this.#timer);
        this.#timer = null;
    }
    /** Accept only files whose current contents still match the writer receipt. */
    async acceptWrittenFiles(writes) {
        const generation = this.#generation;
        const files = { ...this.#files };
        for (const [path, expected] of Object.entries(writes)) {
            try {
                if (expected === null) {
                    await readFileStatKey(path);
                    continue;
                }
                const file = await readProjectFile(path, files[path]);
                if (generation !== this.#generation)
                    return;
                if (sameProjectFileContent(file.bytes ?? file.text, expected))
                    files[path] = file;
            }
            catch (error) {
                if (generation !== this.#generation)
                    return;
                if (expected === null &&
                    error.code === "ENOENT") {
                    delete files[path];
                }
                // Leave unmatched or unreadable files against the previous baseline.
                // The resumed scan must still observe them as external changes.
            }
        }
        if (generation === this.#generation) {
            this.#files = files;
            this.#updateDirectories();
        }
    }
    /** Install the writer's accepted baseline; later scans still verify disk. */
    acceptFiles(projectPath, projectFiles) {
        if (this.#projectPath !== projectPath || !this.#paused)
            return;
        this.#generation += 1;
        this.#setFiles(projectFiles);
    }
    refresh() {
        return this.#scan(false);
    }
    resume() {
        this.#paused = false;
        if (this.#projectPath)
            this.#scheduleRefresh();
    }
    #setFiles(projectFiles) {
        this.#files = projectFiles.files;
        this.#updateDirectories();
    }
    #updateDirectories() {
        const directories = new Set(Object.keys(this.#files).map(dirname));
        for (const [directory, watcher] of this.#watchers) {
            if (directories.has(directory))
                continue;
            watcher.close();
            this.#watchers.delete(directory);
        }
        for (const directory of directories) {
            if (this.#watchers.has(directory))
                continue;
            try {
                const watcher = watch(directory, { persistent: false }, () => this.#scheduleRefresh());
                this.#watchers.set(directory, watcher);
                watcher.on("error", (cause) => {
                    if (this.#watchers.get(directory) !== watcher)
                        return;
                    this.#watchers.delete(directory);
                    watcher.close();
                    this.#onError(new ProjectFileWatchError("project-watch-failed", directory, cause));
                    this.#scheduleRefresh();
                });
            }
            catch (cause) {
                this.#onError(new ProjectFileWatchError("project-watch-failed", directory, cause));
            }
        }
    }
    #scheduleRefresh() {
        if (this.#paused || !this.#projectPath)
            return;
        if (this.#detecting) {
            this.#pending = true;
            return;
        }
        if (this.#timer)
            return;
        this.#timer = setTimeout(() => {
            this.#timer = null;
            void this.#detectChanges();
        }, 10);
        this.#timer.unref?.();
    }
    async #detectChanges() {
        this.#detecting = true;
        const generation = this.#generation;
        try {
            await this.#scan(true);
        }
        catch (cause) {
            if (generation === this.#generation && this.#projectPath && !this.#paused)
                this.#onError(new ProjectFileWatchError("project-read-failed", this.#projectPath, cause));
        }
        finally {
            this.#detecting = false;
            if (this.#pending) {
                this.#pending = false;
                this.#scheduleRefresh();
            }
        }
    }
    async #scan(notify) {
        const projectPath = this.#projectPath;
        if (!projectPath)
            return null;
        const generation = this.#generation;
        const current = () => projectPath === this.#projectPath && generation === this.#generation;
        let changes;
        const projectFiles = await withProjectFileAccess(projectPath, async (_recovered, access) => {
            if (!current())
                return null;
            const previousFiles = this.#files;
            const projectFiles = await readStoredProjectFiles(projectPath, previousFiles, access);
            if (!current())
                return null;
            this.#setFiles(projectFiles);
            if (notify) {
                const changedFiles = {};
                for (const [path, file] of Object.entries(projectFiles.files)) {
                    const previous = previousFiles[path];
                    if (!previous ||
                        !sameProjectFileContent(previous.bytes ?? previous.text, file.bytes ?? file.text))
                        changedFiles[path] = file;
                }
                const removed = Object.keys(previousFiles).filter((path) => !projectFiles.files[path]);
                if (Object.keys(changedFiles).length || removed.length)
                    changes = { changedFiles, removed, projectFiles };
            }
            return projectFiles;
        });
        if (current() && changes)
            this.#onChange(changes);
        return projectFiles;
    }
}
