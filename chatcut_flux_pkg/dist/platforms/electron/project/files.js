import { isProjectRelativePath } from "../../../project/relative-path.js";
import { sourceFileVersion } from "../assets/source-file.js";
import { isUtf8 } from "node:buffer";
import { motionGraphicAnalysisSchema } from "../../../contracts/motion-graphic-analysis.js";
import { sameProjectFileContent } from "./file-content.js";
import { assertProjectFilePath, withProjectFileAccess, } from "./file-transaction.js";
import { readFile, stat } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
export async function readFileStatKey(path) {
    return sourceFileVersion(await stat(path, { bigint: true }));
}
export { isProjectRelativePath } from "../../../project/relative-path.js";
export function isPathWithin(root, path) {
    return isProjectRelativePath(relative(root, path));
}
export function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
export async function readStoredProjectFiles(projectPath, previous, access) {
    return withProjectFileAccess(projectPath, async (recovered) => readStoredProjectFilesUnlocked(projectPath, recovered ? undefined : previous), access);
}
/** Share verified writer records without accepting concurrent external bytes. */
export async function applyStoredProjectFileWrites(projectPath, projectFiles, writes) {
    if (!Object.keys(writes).length)
        return projectFiles;
    const files = { ...projectFiles.files };
    const entries = Object.entries(writes);
    for (let offset = 0; offset < entries.length; offset += 16) {
        await Promise.all(entries.slice(offset, offset + 16).map(async ([path, content]) => {
            if (content === null) {
                delete files[path];
                return;
            }
            try {
                const file = await readProjectFile(path, projectFiles.files[path]);
                if (sameProjectFileContent(file.bytes ?? file.text, content)) {
                    files[path] = file;
                    return;
                }
            }
            catch {
                // The commit succeeded; unreadable receipts cannot undo it.
            }
            // A missing version forces the next scan to read a racing external edit.
            files[path] = fileRecord(Buffer.from(content), "");
        }));
    }
    try {
        return await readStoredProjectFilesUnlocked(projectPath, files, true);
    }
    catch {
        // Keep the accepted bytes so the next sweep can report missing resources.
        return { files, readOnly: projectFiles.readOnly };
    }
}
const references = new WeakMap();
async function readStoredProjectFilesUnlocked(projectPath, previous, reuseAccepted = false) {
    const files = {};
    const pending = [
        { path: projectPath, optional: false },
    ];
    const required = new Set([projectPath]);
    const visited = new Set();
    let readOnly = null;
    for (let offset = 0; offset < pending.length;) {
        const end = Math.min(offset + 16, pending.length);
        const batch = pending.slice(offset, end).filter(({ path }) => {
            if (visited.has(path))
                return false;
            visited.add(path);
            return true;
        });
        offset = end;
        const loaded = await Promise.all(batch.map(async ({ path, optional }) => {
            try {
                return {
                    path,
                    file: reuseAccepted && previous?.[path]
                        ? previous[path]
                        : await readProjectFile(path, previous?.[path]),
                };
            }
            catch (error) {
                if (optional && error.code === "ENOENT")
                    return null;
                throw error;
            }
        }));
        for (const entry of loaded) {
            if (!entry)
                continue;
            const { path, file } = entry;
            files[path] = file;
            const refs = projectFileReferences(projectPath, path, file);
            if (path === projectPath) {
                readOnly = refs.readOnly;
                if (readOnly === null)
                    throw new Error("Project readOnly must be a boolean");
            }
            for (const reference of refs.paths) {
                if (!reference.optional)
                    required.add(reference.path);
                if (!visited.has(reference.path))
                    pending.push(reference);
            }
        }
    }
    // A path first encountered as optional can also have a required reference.
    for (const path of required) {
        if (!files[path])
            throw Object.assign(new Error(`Missing project resource: ${path}`), {
                code: "ENOENT",
                path,
            });
    }
    if (readOnly === null)
        throw new Error("Project readOnly must be a boolean");
    return { files, readOnly };
}
export async function readProjectFile(path, previous) {
    assertProjectFilePath(path);
    for (let attempt = 0; attempt < 3; attempt++) {
        const version = sourceFileVersion(await stat(path, { bigint: true }));
        if (previous?.version === version)
            return previous;
        const bytes = await readFile(path);
        if (sourceFileVersion(await stat(path, { bigint: true })) === version)
            return fileRecord(bytes, version);
    }
    throw new Error(`Project file changed while reading: ${path}`);
}
function projectFileReferences(projectPath, path, file) {
    const cached = references.get(file);
    if (cached?.projectPath === projectPath)
        return cached;
    const result = {
        projectPath,
        readOnly: null,
        paths: [],
    };
    if (!/\.(cube|3dl)$/i.test(path)) {
        let value;
        try {
            value = JSON.parse(file.text.replace(/^\uFEFF/, ""));
        }
        catch {
            /* Preserve malformed resource contents for conversion diagnostics. */
        }
        if (path === projectPath &&
            value &&
            typeof value === "object" &&
            !Array.isArray(value) &&
            typeof value.readOnly === "boolean")
            result.readOnly = value.readOnly;
        const projectDirectory = dirname(projectPath);
        const resourceDirectory = isProjectRelativePath(relative(projectDirectory, path))
            ? projectDirectory
            : dirname(path);
        collectReferencedProjectPaths(value, projectDirectory, resourceDirectory, (path, optional) => result.paths.push({ path, optional }));
    }
    references.set(file, result);
    return result;
}
function fileRecord(bytes, version) {
    const text = bytes.toString("utf8");
    return {
        text,
        version,
        ...(isUtf8(bytes) ? {} : { bytes }),
    };
}
function collectReferencedProjectPaths(value, projectDirectory, resourceDirectory, visit, captionsAsset = false) {
    if (Array.isArray(value)) {
        for (const item of value) {
            collectReferencedProjectPaths(item, projectDirectory, resourceDirectory, visit, captionsAsset);
        }
        return;
    }
    if (!value || typeof value !== "object")
        return;
    const record = value;
    const isLutAsset = record.type === "lut";
    if (record.type === "motion-graphic" && record.analysis !== undefined) {
        const analysis = motionGraphicAnalysisSchema.parse(record.analysis);
        for (const resource of [
            analysis.originalCode,
            ...(analysis.override ? [analysis.override] : []),
            ...analysis.resources,
        ]) {
            visit(resolve(projectDirectory, resource.path), false);
        }
    }
    const isCaptionsAsset = captionsAsset || record.type === "captions" || record.kind === "captions";
    for (const [key, child] of Object.entries(value)) {
        if (record.type === "motion-graphic" && key === "analysis")
            continue;
        if ((key === "resourcePath" || key === "captionModelPath") &&
            typeof child === "string") {
            const resource = resolve(projectDirectory, child);
            if (isPathWithin(projectDirectory, resource))
                visit(resource, false);
        }
        else if ((isCaptionsAsset || isLutAsset) &&
            key === "path" &&
            typeof child === "string" &&
            child !== "") {
            visit(resolve(resourceDirectory, child), isLutAsset);
        }
        else {
            collectReferencedProjectPaths(child, projectDirectory, resourceDirectory, visit, key === "captionsAssets");
        }
    }
}
