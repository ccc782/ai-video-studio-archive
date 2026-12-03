export const CONTENT_IDENTITY_SAMPLE_BYTES = 1024 * 1024;
export function contentIdentitySampleRanges(size) {
    if (!Number.isSafeInteger(size) || size < 0) {
        throw new Error("Invalid content size");
    }
    if (size > CONTENT_IDENTITY_SAMPLE_BYTES * 2) {
        return [
            { length: CONTENT_IDENTITY_SAMPLE_BYTES, position: 0 },
            {
                length: CONTENT_IDENTITY_SAMPLE_BYTES,
                position: size - CONTENT_IDENTITY_SAMPLE_BYTES,
            },
        ];
    }
    return size > 0 ? [{ length: size, position: 0 }] : [];
}
export function contentIdentitySizeBytes(size) {
    if (!Number.isSafeInteger(size) || size < 0) {
        throw new Error("Invalid content size");
    }
    const bytes = new Uint8Array(8);
    new DataView(bytes.buffer).setBigUint64(0, BigInt(size), false);
    return bytes;
}
