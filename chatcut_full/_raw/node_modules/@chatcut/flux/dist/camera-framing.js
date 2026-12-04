export function clampCustomCrop(reference, target, zoom) {
    const extent = 1 / zoom;
    const center = (anchor, point) => {
        const offset = anchor * extent;
        const start = Math.max(0, Math.min(1 - extent, point - offset));
        return start + offset;
    };
    return [center(reference[0], target[0]), center(reference[1], target[1])];
}
export function inverseCameraRotation(rotation, aspect) {
    const radians = (rotation * Math.PI) / 180;
    const cosine = Math.cos(radians);
    const sine = Math.sin(radians);
    // The rotation acts on square display pixels. These coefficients map UVs.
    return { xx: cosine, xy: sine / aspect, yx: -sine * aspect, yy: cosine };
}
/** Zoom required to put every output corner inside the oriented source. */
export function cameraCoverScale(reference, target, rotation) {
    const { xx, xy, yx, yy } = rotation;
    const dx = 0.5 - reference[0];
    const dy = 0.5 - reference[1];
    const cx = xx * dx + xy * dy;
    const cy = yx * dx + yy * dy;
    const halfX = 0.5 * (Math.abs(xx) + Math.abs(xy));
    const halfY = 0.5 * (Math.abs(yx) + Math.abs(yy));
    return Math.max((halfX - cx) / Math.max(1e-9, target[0]), (halfX + cx) / Math.max(1e-9, 1 - target[0]), (halfY - cy) / Math.max(1e-9, target[1]), (halfY + cy) / Math.max(1e-9, 1 - target[1]));
}
export function cameraSourceMatrix(reference, target, rotation, scale) {
    const { xx, xy, yx, yy } = rotation;
    return new Float32Array([
        xx / scale,
        yx / scale,
        0,
        xy / scale,
        yy / scale,
        0,
        target[0] - (xx * reference[0] + xy * reference[1]) / scale,
        target[1] - (yx * reference[0] + yy * reference[1]) / scale,
        1,
    ]);
}
