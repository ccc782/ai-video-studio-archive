import { readStoredProjectMetadata, migrateStoredProjectMetadata, } from "../../stored-project-metadata.js";
// Frozen v45 Mask writer defaults. Do not import the current Mask schema/catalog.
const defaults = {
    rectangle: {
        center_x: 0.5,
        center_y: 0.5,
        width: 0.6,
        height: 0.6,
        corner_radius: 0,
        feather: 2,
    },
    ellipse: {
        center_x: 0.5,
        center_y: 0.5,
        radius_x: 0.3,
        radius_y: 0.3,
        feather: 2,
    },
    linear: {
        direction: 0,
        stops: [
            {
                position: 0,
                opacity: 1,
            },
            {
                position: 1,
                opacity: 0,
            },
        ],
    },
    pen: {
        points: [],
        feather: 0,
    },
    text: {
        fontFamily: "sans-serif",
        fontSize: 200,
        text: "TEXT",
        lineHeight: 1.2,
        alignment: "center",
        x: null,
        y: null,
    },
    hand: {
        size: 60,
        hardness: 0.7,
        strength: 1,
    },
    chroma: {
        color: "#00ff00",
        threshold: 0.1,
        channel: "rgb",
        channelMin: 0.5,
        channelMax: 1,
        softness: 0,
        matteOffset: 0,
        feather: 0,
        spill: 0,
    },
    depth: {
        zMin: 0.5,
        zMax: 1,
        feather: 0,
    },
    portrait: {
        feather: 0,
        matteOffset: 0,
    },
    smart: {
        feather: 0,
        matteOffset: 0,
    },
};
const LEGACY_MASK = "builtin:effect-mask";
const itemCollections = [
    "videoItems",
    "imageItems",
    "gifItems",
    "motionGraphicItems",
    "solidItems",
    "svgItems",
    "textItems",
    "timelineItems",
];
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const clone = (value) => structuredClone(value);
const strokeFields = {
    outlineStyle: "style",
    outlineColor: "color",
    outlineWidth: "width",
    outlinePlacement: "placement",
    outlineDashLength: "dashLength",
    outlineDashGap: "dashGap",
    outlineDashOffset: "dashOffset",
};
const number = (value, fallback) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
function style(value) {
    return value === "solid" || value === "dashed" ? value : "none";
}
function alpha(value) {
    return value === "premultiply" || value === "unpremultiply" ? value : "none";
}
function stroke(properties) {
    return {
        style: style(properties.outlineStyle),
        color: typeof properties.outlineColor === "string"
            ? properties.outlineColor
            : "#ffffff",
        width: number(properties.outlineWidth, 4),
        placement: number(properties.outlinePlacement, 4),
        dashLength: number(properties.outlineDashLength, 12),
        dashGap: number(properties.outlineDashGap, 8),
        dashOffset: number(properties.outlineDashOffset, 0),
    };
}
const finiteValue = (value) => typeof value === "number" && Number.isFinite(value);
function colorKeyframeValue(value, fallback) {
    const color = value.trim();
    if (/^#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color))
        return color.startsWith("#") ? value : `#${color}`;
    const match = /^(rgb|rgba)\(([^()]+)\)$/.exec(color);
    if (!match)
        return fallback;
    const parts = match[2].split(",").map((part) => part.trim());
    if (parts.length !== (match[1] === "rgba" ? 4 : 3))
        return fallback;
    return parts.every((part, index) => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(part) &&
        Number.isFinite(Number(part)) &&
        Number(part) >= 0 &&
        Number(part) <= (index === 3 ? 1 : 255))
        ? value
        : fallback;
}
function toolKeyframeValue(tool, field, value) {
    const fallback = field === "invert" ? tool.invert : tool.parameters[field];
    if (field === "invert")
        return typeof value === "boolean" ? value : fallback;
    if (typeof fallback === "number")
        return number(value, fallback);
    if (fallback === null)
        return value === null ||
            (typeof value === "number" && Number.isFinite(value))
            ? value
            : null;
    if (typeof fallback === "string") {
        if (typeof value !== "string")
            return fallback;
        const choices = {
            channel: [
                "rgb",
                "luma",
                "red",
                "green",
                "blue",
                "hue",
                "saturation",
                "lightness",
            ],
            alignment: ["left", "center", "right"],
        };
        if (choices[field] && !choices[field].includes(value))
            return fallback;
        if (field === "fontFamily" && !value.trim())
            return fallback;
        if (field === "color")
            return colorKeyframeValue(value, fallback);
        return value;
    }
    if (field === "points") {
        if (!Array.isArray(value) ||
            value.length > 4096 ||
            (value.length > 0 && value.length < 3))
            return clone(fallback);
        const points = value.map((point) => record(point)
            ? {
                x: point.x,
                y: point.y,
                ...(point.in !== undefined ? { in: point.in } : {}),
                ...(point.out !== undefined ? { out: point.out } : {}),
            }
            : point);
        return points.every((point) => record(point) &&
            finiteValue(point.x) &&
            finiteValue(point.y) &&
            [point.in, point.out].every((handle) => handle === undefined ||
                (Array.isArray(handle) &&
                    handle.length === 2 &&
                    handle.every(finiteValue))))
            ? points
            : clone(fallback);
    }
    if (field === "stops") {
        if (!Array.isArray(value) || value.length < 2 || value.length > 8)
            return clone(fallback);
        const stops = value.map((stop) => record(stop) ? { position: stop.position, opacity: stop.opacity } : stop);
        return stops.every((stop, index) => record(stop) &&
            finiteValue(stop.position) &&
            finiteValue(stop.opacity) &&
            (index === 0 ||
                Number(stops[index - 1].position) <
                    Number(stop.position)))
            ? stops
            : clone(fallback);
    }
    return clone(fallback);
}
function discreteKeyframe(point, previousValue) {
    const changed = JSON.stringify(point.value) !== JSON.stringify(previousValue);
    return changed && typeof point.value !== "number" && point.easing !== "step"
        ? { ...point, easing: "step" }
        : point;
}
function animation(value, nodes, corrections) {
    if (value === undefined)
        return undefined;
    if (!record(value) || !record(value.tracks))
        throw new Error("Invalid historical Mask animation");
    const tracks = {};
    for (const [path, track] of Object.entries(value.tracks)) {
        if (path === "properties.transparency")
            tracks.transparency = clone(track);
        else if (path === "properties.alphaProcessing")
            tracks.alphaProcessing = clone(track);
        else if (path.startsWith("properties.outline") &&
            strokeFields[path.slice(11)])
            tracks[`stroke.${strokeFields[path.slice(11)]}`] = clone(track);
        else {
            const match = /^properties\.mask\.([^.]+)\.([^.]+)$/.exec(path);
            if (!match)
                continue;
            const section = nodes.some((node) => node.id === match[1])
                ? "nodes"
                : corrections.some((node) => node.id === match[1])
                    ? "corrections"
                    : null;
            if (!section)
                continue;
            const tool = (section === "nodes" ? nodes : corrections).find((tool) => tool.id === match[1]);
            const field = match[2];
            if (field !== "invert" &&
                !Object.hasOwn(tool.parameters, field))
                continue;
            const copied = clone(track);
            if (record(copied) && Array.isArray(copied.points))
                copied.points = copied.points.map((point) => record(point)
                    ? discreteKeyframe({
                        ...point,
                        value: toolKeyframeValue(tool, field, point.value),
                    }, point.value)
                    : point);
            tracks[`${section}.${match[1]}.${field === "invert" ? "invert" : `parameters.${field}`}`] = copied;
        }
    }
    return { ...value, tracks };
}
function legacyMask(effect, owner, frameRate, ownerTimelineStart) {
    const properties = effect.propertyOverrides === undefined ? {} : effect.propertyOverrides;
    if (!record(properties))
        throw new Error("Invalid historical Mask values");
    const list = properties.mask ?? [];
    if (!Array.isArray(list))
        throw new Error("Historical Mask tools must be a list");
    const nodes = [], corrections = [];
    for (const raw of list) {
        if (!record(raw) ||
            typeof raw.kind !== "string" ||
            typeof raw.id !== "string" ||
            !record(raw.properties) ||
            !defaults[raw.kind])
            throw new Error("Invalid historical Mask tool");
        const fields = { ...clone(defaults[raw.kind]), ...clone(raw.properties) };
        const { enabled = true, invert = false, operation = "intersect", startFrame = 0, durationFrames = 1, raster, ...parameters } = fields;
        const tool = {
            id: raw.id,
            kind: raw.kind,
            enabled,
            invert,
            startFrame,
            durationFrames,
            parameters,
        };
        if (raw.kind !== "hand")
            tool.operation = operation;
        if (raster !== undefined && raster !== null)
            tool.raster = raster;
        for (const [path, value] of Object.entries(properties)) {
            const prefix = `mask.${raw.id}.`;
            if (!path.startsWith(prefix))
                continue;
            const field = path.slice(prefix.length);
            if (field === "invert")
                tool.invert = clone(value);
            else if (Object.hasOwn(parameters, field))
                parameters[field] = clone(value);
        }
        (raw.kind === "hand" ? corrections : nodes).push(tool);
    }
    const duration = number(owner.durationFrames, 0);
    const offset = number(effect.startFrame, 0);
    // Whole-Mask activation is owned by the destination. Tool intervals are
    // intersected with that owner; full-provider tools follow its full lifetime.
    const rebase = (tools) => tools.flatMap((tool) => {
        if (tool.startFrame === 0 &&
            tool.durationFrames === effect.durationFrames)
            return [{ ...tool, startFrame: 0, durationFrames: duration }];
        const start = Math.max(0, number(tool.startFrame, 0) + offset), end = Math.min(duration, number(tool.startFrame, 0) + number(tool.durationFrames, 0) + offset);
        return end > start
            ? [{ ...tool, startFrame: start, durationFrames: end - start }]
            : [];
    });
    const rebasedNodes = rebase(nodes), rebasedCorrections = rebase(corrections);
    const result = {
        enabled: effect.enabled !== false,
        mode: properties.maskMode ?? "set",
        nodes: rebasedNodes,
        corrections: rebasedCorrections,
        transparency: number(properties.transparency, 0),
        stroke: stroke(properties),
        alphaProcessing: alpha(properties.alphaProcessing),
    };
    const tracks = animation(effect.animation, rebasedNodes, rebasedCorrections);
    if (record(tracks) && record(tracks.tracks)) {
        const origin = Math.round((ownerTimelineStart / frameRate) * 1e6);
        const providerStart = ownerTimelineStart + offset;
        const elapsed = Math.round((providerStart / frameRate) * 1e6) - origin;
        const oldDuration = Math.round(((providerStart + number(effect.durationFrames, 0)) / frameRate) * 1e6) - Math.round((providerStart / frameRate) * 1e6);
        for (const [path, value] of Object.entries(tracks.tracks))
            if (record(value) && Array.isArray(value.points)) {
                const sanitize = (v) => path === "alphaProcessing"
                    ? alpha(v)
                    : path === "stroke.style"
                        ? style(v)
                        : path === "stroke.color"
                            ? typeof v === "string"
                                ? v
                                : "#ffffff"
                            : path === "transparency"
                                ? number(v, 0)
                                : path.startsWith("stroke.")
                                    ? number(v, Number(result.stroke[path.slice(7)]))
                                    : v;
                const rebasedPoints = value.points.map((point) => record(point)
                    ? discreteKeyframe({
                        ...point,
                        time: (value.timing === "progress"
                            ? number(point.time, 0) * oldDuration
                            : number(point.time, 0)) + elapsed,
                        value: sanitize(point.value),
                    }, point.value)
                    : point);
                const points = [];
                for (const point of rebasedPoints) {
                    if (!record(point))
                        continue;
                    const time = Math.max(-Number.MAX_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, number(point.time, 0)));
                    const normalized = { ...point, time };
                    const previous = points.at(-1);
                    if (previous?.time === time) {
                        if (time !== Number.MAX_SAFE_INTEGER)
                            points[points.length - 1] = normalized;
                    }
                    else
                        points.push(normalized);
                }
                value.points = points;
                value.timing = "microseconds";
            }
        result.animation = tracks;
    }
    if (Array.isArray(effect.capabilities)) {
        for (const tool of rebasedNodes) {
            const id = tool.kind === "portrait"
                ? "portraitMatte"
                : tool.kind === "smart"
                    ? "smartObjectMatte"
                    : tool.kind === "depth"
                        ? "depthMatte"
                        : undefined;
            if (id === undefined)
                continue;
            const configured = effect.capabilities.find((capability) => record(capability) && capability.id === id);
            if (configured !== undefined)
                tool.capability = clone(configured);
        }
    }
    return result;
}
function sameTarget(a, b) {
    return (record(a) &&
        record(b) &&
        a.kind === b.kind &&
        (a.kind === "item" ? a.itemId === b.itemId : a.trackId === b.trackId));
}
function migrateDocument(document, documents, frameRate) {
    const out = clone(document);
    if (typeof out.frameRate === "number" && out.frameRate > 0)
        frameRate = out.frameRate;
    if (Array.isArray(out.timelines))
        out.timelines = out.timelines.map((value) => record(value) && !Object.hasOwn(value, "resourcePath")
            ? migrateDocument(value, documents, frameRate)
            : value);
    if (Array.isArray(out.pixelEffectAssets))
        out.pixelEffectAssets = out.pixelEffectAssets.filter((value) => !record(value) ||
            (value.id !== LEGACY_MASK &&
                !(typeof value.resourcePath === "string" &&
                    documents.get(value.resourcePath)?.id === LEGACY_MASK)));
    if (!Array.isArray(out.pixelEffectItems))
        return out;
    const items = new Map();
    for (const key of itemCollections)
        if (Array.isArray(out[key]))
            for (const item of out[key])
                if (record(item) && typeof item.id === "string")
                    items.set(item.id, item);
    const effects = out.pixelEffectItems.filter(record);
    if (effects.length !== out.pixelEffectItems.length ||
        new Set(effects.map((e) => e.id)).size !== effects.length)
        throw new Error("Invalid historical Effect collection");
    const providers = new Map(effects.filter((e) => e.assetId === LEGACY_MASK).map((e) => [e.id, e]));
    const referenced = new Set(effects.filter((e) => typeof e.mask === "string").map((e) => e.mask));
    const remaining = [];
    for (const effect of effects) {
        if (effect.assetId === LEGACY_MASK)
            continue;
        if (typeof effect.mask === "string") {
            const provider = providers.get(effect.mask);
            if (provider &&
                number(effect.durationFrames, 0) > 0 &&
                sameTarget(effect.target, provider.target)) {
                const ownerStart = record(effect.target) && effect.target.kind === "item"
                    ? number(items.get(String(effect.target.itemId))?.startFrame, 0)
                    : 0;
                // Copy the definition, without retaining provider identity or lifecycle.
                effect.mask = legacyMask({
                    ...provider,
                    startFrame: number(provider.startFrame, 0) - number(effect.startFrame, 0),
                }, effect, frameRate, ownerStart + number(effect.startFrame, 0));
            }
            else
                delete effect.mask;
        }
        remaining.push(effect);
    }
    const ordered = [...providers.values()].sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0) ||
        (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
    const selected = new Map();
    for (const effect of ordered) {
        if (referenced.has(effect.id) ||
            !record(effect.target) ||
            effect.target.kind !== "item")
            continue;
        const id = String(effect.target.itemId);
        if (!items.has(id))
            continue;
        const previous = selected.get(id);
        if (effect.enabled !== false || !previous || previous.enabled === false)
            selected.set(id, effect);
    }
    for (const [id, effect] of selected) {
        const item = items.get(id);
        if (number(item.durationFrames, 0) > 0)
            item.mask = legacyMask(effect, item, frameRate, number(item.startFrame, 0));
    }
    out.pixelEffectItems = remaining;
    return out;
}
export const storedProjectMigrationV45ToV46 = {
    fromVersion: 45,
    toVersion: 46,
    migrate: async (workspace) => {
        const options = { preserveInvalidOrphans: true };
        const documents = await readStoredProjectMetadata(workspace, undefined, options);
        const manifest = await workspace.readJson(workspace.projectFile);
        const frameRate = record(manifest) ? number(manifest.frameRate, 30) : 30;
        await migrateStoredProjectMetadata(workspace, (document) => migrateDocument(document, documents, frameRate), options);
    },
};
