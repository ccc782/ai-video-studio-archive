import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { sourceFileVersion, sourceFileReadFailure, } from "../source-file.js";
import { CONTENT_IDENTITY_SAMPLE_BYTES, contentIdentitySampleRanges, contentIdentitySizeBytes, } from "../../../../assets/content-identity/samples.js";
export async function readFileContentIdentity(sourcePath, mode = "sampled") {
    if (!isAbsolute(sourcePath) || sourcePath.includes("\0")) {
        return { ok: false, error: { code: "invalid-path" } };
    }
    let file;
    try {
        file = await open(sourcePath, constants.O_RDONLY | constants.O_NONBLOCK);
        const before = await file.stat({ bigint: true });
        if (!before.isFile()) {
            return { ok: false, error: { code: "not-file" } };
        }
        const size = Number(before.size);
        if (!Number.isSafeInteger(size) || size < 0) {
            return { ok: false, error: { code: "invalid-size" } };
        }
        const version = sourceFileVersion(before);
        const hasher = createHash("sha256");
        if (mode === "sampled")
            hasher.update(contentIdentitySizeBytes(size));
        const ranges = mode === "sampled"
            ? contentIdentitySampleRanges(size)
            : [{ length: size, position: 0 }];
        for (const range of ranges) {
            const buffer = Buffer.allocUnsafe(Math.min(range.length, CONTENT_IDENTITY_SAMPLE_BYTES));
            let offset = 0;
            while (offset < range.length) {
                const length = Math.min(buffer.length, range.length - offset);
                const { bytesRead } = await file.read(buffer, 0, length, range.position + offset);
                if (bytesRead === 0)
                    return { ok: false, error: { code: "source-changed" } };
                hasher.update(buffer.subarray(0, bytesRead));
                offset += bytesRead;
            }
        }
        if (sourceFileVersion(await file.stat({ bigint: true })) !== version ||
            sourceFileVersion(await stat(sourcePath, { bigint: true })) !== version) {
            return { ok: false, error: { code: "source-changed" } };
        }
        return { contentSha256: hasher.digest("hex"), ok: true, size, version };
    }
    catch (cause) {
        return { ok: false, error: sourceFileReadFailure(cause).error };
    }
    finally {
        await file?.close().catch(() => undefined);
    }
}
