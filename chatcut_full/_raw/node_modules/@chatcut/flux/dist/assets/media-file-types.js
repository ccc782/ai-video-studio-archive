const ASSET_TYPE_BY_EXTENSION = {
    aac: "audio",
    ac3: "audio",
    aif: "audio",
    aiff: "audio",
    avi: "video",
    avif: "image",
    bmp: "image",
    cube: "lut",
    "3dl": "lut",
    ec3: "audio",
    eac3: "audio",
    flac: "audio",
    gif: "gif",
    heic: "image",
    heif: "image",
    jpeg: "image",
    jpg: "image",
    m2t: "video",
    m2ts: "video",
    m4a: "audio",
    m4v: "video",
    mkv: "video",
    mov: "video",
    mts: "video",
    mxf: "video",
    mp3: "audio",
    mp4: "video",
    oga: "audio",
    ogg: "audio",
    ogv: "video",
    opus: "audio",
    png: "image",
    srt: "captions",
    svg: "svg",
    ts: "video",
    ttml: "captions",
    vtt: "captions",
    wav: "audio",
    webm: "video",
    webp: "image",
};
const MIME_TYPE_BY_EXTENSION = {
    aac: "audio/aac",
    ac3: "audio/ac3",
    aif: "audio/aiff",
    aiff: "audio/aiff",
    avi: "video/x-msvideo",
    avif: "image/avif",
    bmp: "image/bmp",
    ec3: "audio/eac3",
    eac3: "audio/eac3",
    flac: "audio/flac",
    gif: "image/gif",
    heic: "image/heic",
    heif: "image/heif",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    m2t: "video/mp2t",
    m2ts: "video/mp2t",
    m4a: "audio/mp4",
    m4v: "video/mp4",
    mkv: "video/x-matroska",
    mov: "video/quicktime",
    mts: "video/mp2t",
    mxf: "application/mxf",
    mp3: "audio/mpeg",
    mp4: "video/mp4",
    oga: "audio/ogg",
    ogg: "audio/ogg",
    ogv: "video/ogg",
    opus: "audio/ogg",
    png: "image/png",
    srt: "application/x-subrip",
    svg: "image/svg+xml",
    ts: "video/mp2t",
    ttml: "application/ttml+xml",
    vtt: "text/vtt",
    wav: "audio/wav",
    webm: "video/webm",
    webp: "image/webp",
};
const ASSET_TYPE_BY_MIME = {
    "application/x-subrip": "captions",
    "application/mxf": "video",
    "audio/aac": "audio",
    "audio/ac3": "audio",
    "audio/aiff": "audio",
    "audio/eac3": "audio",
    "audio/flac": "audio",
    "audio/mpeg": "audio",
    "audio/mp4": "audio",
    "audio/ogg": "audio",
    "audio/wav": "audio",
    "audio/webm": "audio",
    "image/avif": "image",
    "image/bmp": "image",
    "image/gif": "gif",
    "image/heic": "image",
    "image/heif": "image",
    "image/jpeg": "image",
    "image/png": "image",
    "image/svg+xml": "svg",
    "image/webp": "image",
    "text/vtt": "captions",
    "video/mp2t": "video",
    "video/mp4": "video",
    "video/ogg": "video",
    "video/quicktime": "video",
    "video/webm": "video",
    "video/x-matroska": "video",
    "video/x-msvideo": "video",
};
const DEFAULT_MIME_TYPE_BY_ASSET_TYPE = {
    audio: "audio/*",
    captions: "application/x-subrip",
    gif: "image/gif",
    image: "image/*",
    lut: "application/x-lut",
    "pixel-effect": "application/octet-stream",
    svg: "image/svg+xml",
    video: "video/*",
};
export function getMediaFileExtension(filename) {
    const pathname = filename.split(/[?#]/, 1)[0] ?? filename;
    const basename = pathname.split(/[\\/]/).pop() ?? pathname;
    const dot = basename.lastIndexOf(".");
    return dot >= 0 ? basename.slice(dot + 1).toLowerCase() : "";
}
export function normalizeMediaContentType(contentType) {
    return contentType.split(";", 1)[0]?.trim().toLowerCase() ?? "";
}
export function getAssetTypeFromFilename(filename) {
    return ASSET_TYPE_BY_EXTENSION[getMediaFileExtension(filename)] ?? null;
}
export function getSupportedMediaAssetTypeFromFilename(filename) {
    const type = getAssetTypeFromFilename(filename);
    return type === "captions" || type === "pixel-effect" || type === "lut"
        ? null
        : type;
}
export function getAssetTypeFromMime(contentType) {
    return ASSET_TYPE_BY_MIME[normalizeMediaContentType(contentType)] ?? null;
}
export function getSupportedMediaAssetTypeFromMime(contentType) {
    const type = getAssetTypeFromMime(contentType);
    return type === "captions" || type === "pixel-effect" || type === "lut"
        ? null
        : type;
}
export function getAssetTypeFromFile(file) {
    return getAssetTypeFromFilename(file.name) ?? getAssetTypeFromMime(file.type);
}
/** Classify probed audio/video streams; filename and MIME are only import hints. */
export function getAssetTypeFromMediaInfo(info) {
    if (info.hasVideo)
        return "video";
    if (info.hasAudio)
        return "audio";
    return null;
}
export function getAssetMimeType(filename, type) {
    const extension = getMediaFileExtension(filename);
    if (extension === "ogg") {
        return type === "video" ? "video/ogg" : "audio/ogg";
    }
    if (extension === "webm") {
        return type === "audio" ? "audio/webm" : "video/webm";
    }
    return (MIME_TYPE_BY_EXTENSION[extension] ?? DEFAULT_MIME_TYPE_BY_ASSET_TYPE[type]);
}
export function getContentTypeForSupportedMediaFilename(filename) {
    const extension = getMediaFileExtension(filename);
    return MIME_TYPE_BY_EXTENSION[extension] ?? null;
}
export function getImageDimensionsFromBytes(data, filename) {
    const extension = getMediaFileExtension(filename);
    if (extension !== "heic" && extension !== "heif")
        return null;
    let largest = null;
    for (let offset = 0; offset + 20 <= data.length; offset += 1) {
        if (data[offset + 4] !== 0x69 ||
            data[offset + 5] !== 0x73 ||
            data[offset + 6] !== 0x70 ||
            data[offset + 7] !== 0x65) {
            continue;
        }
        const view = new DataView(data.buffer, data.byteOffset + offset, data.byteLength - offset);
        const boxSize = view.getUint32(0, false);
        if (boxSize < 20 || boxSize > data.length - offset)
            continue;
        const width = view.getUint32(12, false);
        const height = view.getUint32(16, false);
        if (!width || !height)
            continue;
        if (!largest || width * height > largest.width * largest.height) {
            largest = { height, width };
        }
    }
    return largest;
}
