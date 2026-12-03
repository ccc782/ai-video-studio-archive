import { ProjectFileConflictError } from "../../../project/file-conflict-error.js";
import { Buffer } from "node:buffer";
export function sameProjectFileContent(left, right) {
    if (left === right)
        return true;
    if (left === undefined || right === undefined)
        return false;
    if (typeof left === "string" && typeof right === "string")
        return false;
    // Browser TextEncoder can crash on Node-backed external strings in Electron.
    return contentBuffer(left).equals(contentBuffer(right));
}
export function projectFileContents(files) {
    return Object.fromEntries(Object.entries(files).map(([path, file]) => [
        path,
        file.bytes ?? file.text,
    ]));
}
export function changedProjectFiles(before, after) {
    const changed = {};
    for (const [path, content] of Object.entries(after))
        if (!sameProjectFileContent(before[path], content))
            changed[path] = content;
    for (const path of Object.keys(before))
        if (!(path in after))
            changed[path] = null;
    return changed;
}
export function assertProjectFilesUnchanged(current, expected) {
    for (const [path, file] of Object.entries(current)) {
        if (!sameProjectFileContent(expected[path], file.bytes ?? file.text))
            throw new ProjectFileConflictError(path);
    }
}
function contentBuffer(content) {
    return typeof content === "string"
        ? Buffer.from(content)
        : Buffer.from(content.buffer, content.byteOffset, content.byteLength);
}
