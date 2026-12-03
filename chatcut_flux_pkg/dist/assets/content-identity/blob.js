import { contentIdentitySampleRanges, contentIdentitySizeBytes, } from "./samples.js";
export async function computeBlobContentIdentity(blob, mode = "sampled") {
    if (mode === "full") {
        return hexDigest(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
    }
    const ranges = contentIdentitySampleRanges(blob.size);
    const total = 8 + ranges.reduce((size, range) => size + range.length, 0);
    const samples = new Uint8Array(total);
    samples.set(contentIdentitySizeBytes(blob.size));
    let offset = 8;
    for (const range of ranges) {
        const bytes = new Uint8Array(await blob
            .slice(range.position, range.position + range.length)
            .arrayBuffer());
        samples.set(bytes, offset);
        offset += bytes.length;
    }
    return hexDigest(await crypto.subtle.digest("SHA-256", samples));
}
function hexDigest(digest) {
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
