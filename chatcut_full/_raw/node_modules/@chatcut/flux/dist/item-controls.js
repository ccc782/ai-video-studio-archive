export const defaultCrop = () => ({
    enabled: true,
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
});
export const defaultComposite = () => ({
    enabled: true,
    opacity: 1,
    blendingMode: "normal",
    borderRadius: 0,
});
export const defaultVolume = () => ({ enabled: true, level: 0 });
function sourceSize(asset) {
    if (!asset)
        return null;
    const width = "width" in asset
        ? asset.width
        : "compositionWidth" in asset
            ? asset.compositionWidth
            : undefined;
    const height = "height" in asset
        ? asset.height
        : "compositionHeight" in asset
            ? asset.compositionHeight
            : undefined;
    return typeof width === "number" &&
        typeof height === "number" &&
        width > 0 &&
        height > 0
        ? { height, width }
        : null;
}
/** The neutral Transform for an asset fitted and centered in its composition. */
export function defaultTransform(asset, frame) {
    const source = sourceSize(asset) ?? frame;
    const scale = Math.min(frame.width / source.width, frame.height / source.height);
    const height = Math.round(source.height * scale);
    const width = Math.round(source.width * scale);
    return {
        enabled: true,
        height,
        left: (frame.width - width) / 2,
        rotation: 0,
        top: (frame.height - height) / 2,
        width,
    };
}
export function effectiveTransform(item, options) {
    if (!("transform" in item))
        return null;
    return item.transform.enabled
        ? item.transform
        : defaultTransform(options.asset, options.frame);
}
export function effectiveSpeed(item) {
    const speed = "speed" in item ? item.speed : undefined;
    if (!speed)
        return undefined;
    return speed.enabled ? speed : { enabled: true, mode: "constant", rate: 1 };
}
const cropCapable = (item) => ["gif", "image", "motion-graphic", "svg", "timeline", "video"].includes(item.type);
const volumeCapable = (item) => item.type === "audio" || item.type === "timeline";
export function effectiveComposite(item) {
    const value = {
        ...defaultComposite(),
        ...(item.composite ?? {}),
    };
    return value.enabled ? value : defaultComposite();
}
export function effectiveCrop(item) {
    const value = {
        ...defaultCrop(),
        ...(item.crop ?? {}),
    };
    return value.enabled ? value : defaultCrop();
}
export function effectiveVolume(item) {
    const value = {
        ...defaultVolume(),
        ...(item.volume ?? {}),
    };
    return value.enabled ? value : defaultVolume();
}
/** Flatten the in-memory controls at the native render boundary only. */
export function flattenItemControls(item) {
    const composite = effectiveComposite(item);
    const { transform, ...base } = item;
    const result = {
        ...base,
        opacity: composite.opacity,
        blendingMode: composite.blendingMode,
        borderRadius: composite.borderRadius,
    };
    if (transform) {
        const { enabled: _enabled, ...fields } = transform;
        Object.assign(result, fields);
    }
    if (cropCapable(item)) {
        const crop = effectiveCrop(item);
        result.cropTop = crop.top;
        result.cropRight = crop.right;
        result.cropBottom = crop.bottom;
        result.cropLeft = crop.left;
    }
    if (volumeCapable(item))
        result.decibelAdjustment = effectiveVolume(item).level;
    return result;
}
/** The control whose switch silences an animated path, if any. */
export function itemControlOfAnimationPath(path) {
    if (path === "decibelAdjustment")
        return "volume";
    if (path === "transform.opacity")
        return "composite";
    if (path.startsWith("transform."))
        return "transform";
    return path.startsWith("crop") ? "crop" : null;
}
export function isItemControlEnabled(item, control) {
    return (item[control]?.enabled !== false);
}
/**
 * The Item as it takes effect. Authored controls and keyframes remain on the
 * stored Item while rendering and export use this projection.
 */
export function effectiveItem(item, options) {
    const off = ["composite", "crop", "transform", "volume"].filter((control) => !isItemControlEnabled(item, control));
    const transform = effectiveTransform(item, options);
    const speed = effectiveSpeed(item);
    if (!off.length && speed === ("speed" in item ? item.speed : undefined))
        return item;
    const next = { ...item };
    if (transform)
        next.transform = transform;
    if ("speed" in item)
        next.speed = speed;
    if (item.animation)
        next.animation = {
            ...item.animation,
            tracks: Object.fromEntries(Object.entries(item.animation.tracks).filter(([path]) => {
                const control = itemControlOfAnimationPath(path);
                return !control || !off.includes(control);
            })),
        };
    return next;
}
/** Encode current control objects for the v41 stored shape. */
export function prepareItemForStorage(item) {
    return { ...item };
}
