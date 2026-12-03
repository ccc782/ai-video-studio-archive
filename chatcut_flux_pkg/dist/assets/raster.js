function validateExtent(width, height) {
    if (!Number.isInteger(width) ||
        !Number.isInteger(height) ||
        width < 1 ||
        height < 1 ||
        width > 16384 ||
        height > 16384 ||
        width * height > 16777216)
        throw new RangeError("Invalid raster extent");
}
function readRaster(raster) {
    validateExtent(raster.width, raster.height);
    const count = raster.width * raster.height;
    if (!Number.isSafeInteger(count) ||
        count <= 0 ||
        count > 16777216 ||
        raster.format !== "rg8-kb-rle")
        throw new RangeError("Invalid raster size or format");
    const encoded = atob(raster.data);
    if (!encoded.length || encoded.length % 4)
        throw new RangeError("Invalid raster encoding");
    let pixel = 0;
    for (let i = 0; i < encoded.length; i += 4) {
        const length = encoded.charCodeAt(i) | (encoded.charCodeAt(i + 1) << 8), k = encoded.charCodeAt(i + 2), b = encoded.charCodeAt(i + 3);
        if (!length || pixel + length > count || k + b > 255)
            throw new RangeError("Invalid raster run");
        pixel += length;
    }
    if (pixel !== count)
        throw new RangeError("Incomplete raster");
    return encoded;
}
export function validateRaster(raster) {
    readRaster(raster);
}
export function decodeRaster(raster) {
    const encoded = readRaster(raster);
    const result = new Uint8Array(raster.width * raster.height * 2);
    let pixel = 0;
    for (let i = 0; i < encoded.length; i += 4) {
        const length = encoded.charCodeAt(i) | (encoded.charCodeAt(i + 1) << 8), k = encoded.charCodeAt(i + 2), b = encoded.charCodeAt(i + 3);
        for (let j = 0; j < length; j++, pixel++) {
            result[pixel * 2] = k;
            result[pixel * 2 + 1] = b;
        }
    }
    return result;
}
export function encodeRaster(bytes, width, height) {
    validateExtent(width, height);
    if (bytes.length !== width * height * 2)
        throw new RangeError("Invalid raster extent");
    const chunks = [];
    for (let i = 0; i < bytes.length;) {
        const k = bytes[i], b = bytes[i + 1];
        if (k + b > 255)
            throw new RangeError("Invalid affine coverage pixel");
        let end = i + 2;
        while (end < bytes.length &&
            end - i < 131070 &&
            bytes[end] === k &&
            bytes[end + 1] === b)
            end += 2;
        const length = (end - i) / 2;
        chunks.push(String.fromCharCode(length & 255, length >> 8, k, b));
        i = end;
    }
    return {
        format: "rg8-kb-rle",
        width,
        height,
        revision: crypto.randomUUID(),
        data: btoa(chunks.join("")),
    };
}
