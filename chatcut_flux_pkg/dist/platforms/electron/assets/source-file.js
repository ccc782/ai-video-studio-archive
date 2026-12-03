import { closeSync, constants, fstatSync, openSync, } from "node:fs";
export function sourceFileVersion(metadata) {
    return [
        metadata.dev,
        metadata.ino,
        metadata.size,
        "mtimeNs" in metadata ? metadata.mtimeNs : metadata.mtimeMs,
        "ctimeNs" in metadata ? metadata.ctimeNs : metadata.ctimeMs,
    ].join(":");
}
export function readSourceFileState(path) {
    try {
        // A source replaced by a FIFO must not block the host while opening it.
        const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
        try {
            const metadata = fstatSync(fd, { bigint: true });
            return metadata.isFile()
                ? {
                    kind: "ready",
                    size: Number(metadata.size),
                    version: sourceFileVersion(metadata),
                }
                : { kind: "unreadable", error: { code: "not-file" } };
        }
        finally {
            closeSync(fd);
        }
    }
    catch (cause) {
        return sourceFileReadFailure(cause);
    }
}
export function sourceFileReadFailure(cause) {
    const code = cause?.code;
    if (code === "ENOENT" || code === "ENOTDIR") {
        return { kind: "missing", error: { code: "missing", cause } };
    }
    if (code === "EISDIR") {
        return { kind: "unreadable", error: { code: "not-file", cause } };
    }
    return {
        kind: "unreadable",
        error: {
            code: code === "EACCES" || code === "EPERM"
                ? "permission-denied"
                : "read-failed",
            cause,
        },
    };
}
