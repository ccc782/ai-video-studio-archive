import { parseAnimationColor } from "./animation/property-animation.js";
import { processingCapabilityDefinition } from "./contracts/processing-capabilities.js";
import { maskControlSchema } from "./contracts/mask-control-schema.js";
export { maskControlSchema } from "./contracts/mask-control-schema.js";
import { maskTools, maskToRender, maskToolSupportsMedia, rebaseMask, MASK_TOOL_DEFINITIONS, } from "./mask.js";
import { rebaseAnimation, evaluateKeyframeTrack, } from "./animation/keyframes.js";
import { add, convertFrameRangeToMicroseconds } from "./time.js";
export function resolveMaskCapabilities(mask) {
    return mask.nodes.flatMap((tool) => {
        const type = MASK_TOOL_DEFINITIONS[tool.kind].capability;
        if (!type)
            return [];
        const id = processingCapabilityDefinition(type).contextName;
        const configured = tool.capability;
        return [
            {
                id,
                type,
                enabled: mask.enabled && tool.enabled,
                trackId: configured?.trackId ?? null,
                ...(configured?.selection ? { selection: configured.selection } : {}),
            },
        ];
    });
}
export function validateMaskControl(mask, duration, mediaKind, target = "item") {
    const parsed = maskControlSchema.safeParse(mask);
    if (!parsed.success)
        return parsed.error.message;
    for (const tool of maskTools(mask)) {
        if (duration !== undefined &&
            add(tool.startFrame, tool.durationFrames) > duration)
            return "Mask tool exceeds its owner range";
        if (!maskToolSupportsMedia(tool.kind, target, mediaKind))
            return `Unsupported ${tool.kind} mask on ${target} ${mediaKind}`;
    }
    const error = validateMaskAnimation(mask);
    if (error)
        return error;
    return null;
}
function assignAnimatedValue(mask, path, value) {
    if (path === "alphaProcessing") {
        mask.alphaProcessing = value;
        return true;
    }
    if (path === "transparency") {
        mask.transparency = value;
        return true;
    }
    if (path.startsWith("stroke.")) {
        const field = path.slice(7);
        if (!Object.hasOwn(mask.stroke, field))
            return false;
        Object.assign(mask.stroke, { [field]: value });
        return true;
    }
    const match = /^(nodes|corrections)\.([^.]+)\.(invert|parameters\.[^.]+)$/.exec(path);
    if (!match)
        return false;
    const tool = mask[match[1]].find((t) => t.id === match[2]);
    if (!tool)
        return false;
    if (match[3] === "invert") {
        tool.invert = value;
        return true;
    }
    const key = match[3].slice(11);
    if (!Object.hasOwn(tool.parameters, key))
        return false;
    Object.assign(tool.parameters, { [key]: value });
    return true;
}
function numericMaskAnimationPath(mask, path) {
    if (path === "transparency")
        return true;
    if (path.startsWith("stroke."))
        return (typeof mask.stroke[path.slice(7)] === "number");
    const match = /^(nodes|corrections)\.([^.]+)\.parameters\.([^.]+)$/.exec(path);
    if (!match)
        return false;
    const tool = mask[match[1]].find((tool) => tool.id === match[2]);
    const value = tool
        ? tool.parameters[match[3]]
        : undefined;
    return typeof value === "number" || value === null;
}
function structuredMaskAnimationValue(path, value) {
    const finite = (v) => typeof v === "number" && Number.isFinite(v);
    const record = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    if (!Array.isArray(value))
        return false;
    if (path.endsWith(".parameters.points"))
        return (value.length <= 4096 &&
            (value.length === 0 || value.length >= 3) &&
            value.every((p) => record(p) &&
                finite(p.x) &&
                finite(p.y) &&
                [p.in, p.out].every((h) => h === undefined ||
                    (Array.isArray(h) && h.length === 2 && h.every(finite)))));
    if (path.endsWith(".parameters.stops"))
        return (value.length >= 2 &&
            value.length <= 8 &&
            value.every((p, i) => record(p) &&
                finite(p.position) &&
                finite(p.opacity) &&
                (i === 0 ||
                    Number(value[i - 1].position) <
                        Number(p.position))));
    return false;
}
export function validateMaskAnimation(mask) {
    for (const [path, track] of Object.entries(mask.animation?.tracks ?? {})) {
        for (const point of track.points) {
            const candidate = structuredClone(mask);
            delete candidate.animation;
            if (path.endsWith(".parameters.itemId"))
                return `Mask reference sources cannot be animated: ${path}`;
            // Numeric curves can move off-canvas or overshoot static editor bounds.
            const numericCurve = typeof point.value === "number" &&
                Number.isFinite(point.value) &&
                numericMaskAnimationPath(mask, path);
            const colorCurve = path.endsWith(".parameters.color") &&
                parseAnimationColor(point.value) !== null;
            const structuredCurve = structuredMaskAnimationValue(path, point.value);
            if (!assignAnimatedValue(candidate, path, point.value) ||
                (!numericCurve &&
                    !colorCurve &&
                    !structuredCurve &&
                    !maskControlSchema.safeParse(candidate).success))
                return `Invalid Mask animation: ${path}`;
        }
    }
    return null;
}
export function evaluateMaskControl(mask, elapsed, duration) {
    const result = structuredClone(mask);
    for (const [path, track] of Object.entries(mask.animation?.tracks ?? {}))
        assignAnimatedValue(result, path, evaluateKeyframeTrack(track, elapsed, duration));
    return result;
}
export function maskControlToRender(mask, ownerStart, frameRate) {
    if (!mask)
        return undefined;
    return {
        ...mask,
        ...maskToRender({ mode: mask.mode, nodes: mask.nodes, corrections: mask.corrections }, ownerStart, frameRate),
        resolvedCapabilities: mask.enabled ? resolveMaskCapabilities(mask) : [],
    };
}
export function rebaseMaskControl(mask, options) {
    if (!mask)
        return mask;
    const selection = rebaseMask({ mode: mask.mode, nodes: mask.nodes, corrections: mask.corrections }, options.oldDuration, options.offset, options.duration);
    const animation = rebaseAnimation(mask.animation, convertFrameRangeToMicroseconds(options.startFrame, options.offset, options.frameRate), convertFrameRangeToMicroseconds(options.startFrame, options.oldDuration, options.frameRate));
    const ids = new Set(maskTools(selection).map((t) => t.id));
    if (animation)
        animation.tracks = Object.fromEntries(Object.entries(animation.tracks).filter(([path]) => (!path.startsWith("nodes.") && !path.startsWith("corrections.")) ||
            ids.has(path.split(".")[1])));
    const { animation: _animation, ...values } = mask;
    const result = {
        ...values,
        ...selection,
        ...(animation ? { animation } : {}),
    };
    return result;
}
export function createMaskControl() {
    return {
        enabled: true,
        mode: "set",
        nodes: [],
        corrections: [],
        transparency: 0,
        alphaProcessing: "none",
        stroke: {
            style: "none",
            color: "#ffffff",
            width: 4,
            placement: 4,
            dashLength: 12,
            dashGap: 8,
            dashOffset: 0,
        },
    };
}
export function maskConsumerId(ownerId) {
    return `${ownerId}:mask`;
}
