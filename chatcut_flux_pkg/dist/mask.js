import { processingCapabilityItemSchema } from "./contracts/processing-capability-schema.js";
import { processingCapabilityDefinition, processingCapabilitySupportsMedia, } from "./contracts/processing-capabilities.js";
import { rasterValueSchema } from "./contracts/assets-schema.js";
import { pathPropertyPointsSchema } from "./contracts/assets-schema.js";
import { z } from "zod";
import { add, subtract, min, max, convertNumberToFrame, convertFrameToMicroseconds, } from "./time.js";
export const MASK_KEY_CHANNELS = [
    { label: "RGB color", value: "rgb" },
    { label: "Luminance", value: "luma" },
    { label: "Red", value: "red" },
    { label: "Green", value: "green" },
    { label: "Blue", value: "blue" },
    { label: "Hue", value: "hue" },
    { label: "Saturation", value: "saturation" },
    { label: "Lightness", value: "lightness" },
];
export const MASK_TOOL_DEFINITIONS = {
    reference: {
        label: "Reference",
        targets: ["item"],
        capability: null,
        hand: false,
    },
    rectangle: {
        label: "Rectangle",
        targets: ["item", "track"],
        capability: null,
        hand: false,
    },
    ellipse: {
        label: "Ellipse",
        targets: ["item", "track"],
        capability: null,
        hand: false,
    },
    linear: {
        label: "Linear Gradient",
        targets: ["item", "track"],
        capability: null,
        hand: false,
    },
    pen: {
        label: "Pen",
        targets: ["item", "track"],
        capability: null,
        hand: false,
    },
    text: {
        label: "Text",
        targets: ["item", "track"],
        capability: null,
        hand: false,
    },
    hand: {
        label: "Hand Correction",
        targets: ["item", "track"],
        capability: null,
        hand: true,
    },
    chroma: {
        label: "Chroma Key",
        targets: ["item", "track"],
        capability: null,
        hand: false,
    },
    depth: {
        label: "Depth",
        targets: ["item"],
        capability: "depth-matte",
        hand: false,
    },
    portrait: {
        label: "Portrait",
        targets: ["item"],
        capability: "portrait-matte",
        hand: false,
    },
    smart: {
        label: "Smart Object",
        targets: ["item"],
        capability: "smart-object-matte",
        hand: false,
    },
};
export function maskToolSupportsMedia(kind, target, mediaKind) {
    const definition = MASK_TOOL_DEFINITIONS[kind];
    return (target !== "timeline" &&
        definition.targets.includes(target) &&
        (definition.capability === null ||
            mediaKind === "captions" ||
            (mediaKind !== undefined &&
                processingCapabilitySupportsMedia(definition.capability, mediaKind))));
}
export function maskTools(mask) {
    return mask ? [...mask.nodes, ...mask.corrections] : [];
}
export function mapMaskTools(mask, update) {
    const visit = (tool) => {
        const next = update(tool);
        return next === null ? [] : [next];
    };
    return {
        ...mask,
        nodes: mask.nodes.flatMap(visit),
        corrections: mask.corrections.flatMap(visit),
    };
}
const unit = z.number().finite().min(0).max(1);
const pixels = z.number().finite().min(0).max(10000);
const frame = z.custom((value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
const common = {
    id: z.string().regex(/^[A-Za-z0-9_-]+$/),
    enabled: z.boolean(),
    invert: z.boolean(),
    startFrame: frame,
    durationFrames: frame.refine((value) => value > 0),
};
const operation = z.enum(["intersect", "union", "subtract", "xor"]);
const generatedParameters = z
    .object({
    feather: pixels,
    matteOffset: z.number().finite().min(-50).max(50),
})
    .strict();
const chromaParameters = z
    .object({
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    threshold: unit,
    channel: z
        .enum(MASK_KEY_CHANNELS.map((channel) => channel.value))
        .default("rgb"),
    channelMin: unit.default(0.5),
    channelMax: unit.default(1),
    softness: unit.default(0),
    matteOffset: z.number().finite().min(-50).max(50).default(0),
    feather: pixels.default(0),
    spill: unit.default(0),
})
    .strict();
const toolSchema = z.discriminatedUnion("kind", [
    z
        .object({
        ...common,
        operation,
        kind: z.literal("reference"),
        parameters: z.object({ itemId: z.string().min(1) }).strict(),
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("text"),
        parameters: z
            .object({
            fontFamily: z.string().trim().min(1),
            fontSize: z.number().finite().min(1),
            text: z.string(),
            lineHeight: z.number().finite().min(0.5).max(5),
            alignment: z.enum(["left", "center", "right"]),
            x: z.number().finite().min(-10000).max(10000).nullable(),
            y: z.number().finite().min(-10000).max(10000).nullable(),
        })
            .strict(),
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("chroma"),
        parameters: chromaParameters,
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("depth"),
        capability: processingCapabilityItemSchema.optional(),
        parameters: z
            .object({ zMin: unit, zMax: unit, feather: pixels })
            .strict()
            .refine((p) => p.zMin <= p.zMax, "Invalid z range"),
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("rectangle"),
        parameters: z
            .object({
            center_x: unit,
            center_y: unit,
            width: unit,
            height: unit,
            corner_radius: pixels,
            feather: pixels,
        })
            .strict(),
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("ellipse"),
        parameters: z
            .object({
            center_x: unit,
            center_y: unit,
            radius_x: unit,
            radius_y: unit,
            feather: pixels,
        })
            .strict(),
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("linear"),
        parameters: z
            .object({
            direction: z.number().finite(),
            stops: z
                .array(z.object({ position: unit, opacity: unit }))
                .min(2)
                .max(8)
                .refine((stops) => stops.every((stop, i) => i === 0 || stop.position > stops[i - 1].position)),
        })
            .strict(),
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("pen"),
        parameters: z
            .object({
            points: pathPropertyPointsSchema({ closed: true }),
            feather: pixels,
        })
            .strict(),
    })
        .strict(),
    z
        .object({
        ...common,
        kind: z.literal("hand"),
        parameters: z
            .object({
            size: pixels.refine((value) => value > 0),
            hardness: unit,
            strength: unit,
        })
            .strict(),
        raster: rasterValueSchema.optional(),
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("portrait"),
        capability: processingCapabilityItemSchema.optional(),
        parameters: generatedParameters,
    })
        .strict(),
    z
        .object({
        ...common,
        operation,
        kind: z.literal("smart"),
        capability: processingCapabilityItemSchema.optional(),
        parameters: generatedParameters,
    })
        .strict(),
]);
export const maskShape = {
    mode: z.enum(["set", "coverage"]),
    nodes: z.array(toolSchema).max(256),
    corrections: z.array(toolSchema).max(256),
};
export const maskSchema = z
    .object(maskShape)
    .strict()
    .superRefine((value, ctx) => {
    const seen = new Set(), generated = new Set();
    for (const [tools, hand] of [
        [value.nodes, false],
        [value.corrections, true],
    ]) {
        for (const tool of tools) {
            if (seen.has(tool.id))
                ctx.addIssue({
                    code: "custom",
                    message: "Duplicate mask tool identity",
                });
            seen.add(tool.id);
            if (tool.capability) {
                const type = MASK_TOOL_DEFINITIONS[tool.kind].capability;
                if (!type ||
                    tool.capability.id !==
                        processingCapabilityDefinition(type).contextName)
                    ctx.addIssue({
                        code: "custom",
                        message: "Capability configuration does not match its Mask tool",
                    });
            }
            if (isHandMaskTool(tool) !== hand)
                ctx.addIssue({
                    code: "custom",
                    message: "Hand corrections must be in the correction section",
                });
            if (isGeneratedMaskTool(tool)) {
                if (generated.has(tool.kind))
                    ctx.addIssue({
                        code: "custom",
                        message: "Duplicate generated kind",
                    });
                generated.add(tool.kind);
            }
        }
    }
});
export function isHandMaskTool(tool) {
    return MASK_TOOL_DEFINITIONS[tool.kind].hand;
}
export function isGeneratedMaskTool(tool) {
    return MASK_TOOL_DEFINITIONS[tool.kind].capability !== null;
}
export function maskToolCapability(tool) {
    return MASK_TOOL_DEFINITIONS[tool.kind].capability;
}
export function maskToRender(mask, effectStart, frameRate) {
    const origin = convertFrameToMicroseconds(effectStart, frameRate);
    return mapMaskTools(mask, ({ startFrame, durationFrames, capability: _capability, ...tool }) => {
        const start = subtract(convertFrameToMicroseconds(add(effectStart, startFrame), frameRate), origin);
        const end = subtract(convertFrameToMicroseconds(add(add(effectStart, startFrame), durationFrames), frameRate), origin);
        return {
            ...tool,
            start,
            duration: subtract(end, start),
        };
    });
}
/** Preserve full coverage; intersect and rebase authored partial ranges. */
export function rebaseMask(mask, oldDuration, offset, duration) {
    if (!mask)
        return mask;
    return mapMaskTools(mask, (tool) => {
        if (tool.startFrame === 0 && tool.durationFrames === oldDuration)
            return {
                ...tool,
                startFrame: convertNumberToFrame(0),
                durationFrames: duration,
            };
        const start = max(offset, tool.startFrame), end = min(add(offset, duration), add(tool.startFrame, tool.durationFrames));
        return start < end
            ? {
                ...tool,
                startFrame: subtract(start, offset),
                durationFrames: subtract(end, start),
            }
            : null;
    });
}
export function combineMaskAlpha(a, b, operation, mode) {
    switch (operation) {
        case "intersect":
            return mode === "set" ? Math.min(a, b) : a * b;
        case "union":
            return mode === "set" ? Math.max(a, b) : a + b - a * b;
        case "subtract":
            return mode === "set" ? Math.max(a - b, 0) : a * (1 - b);
        case "xor":
            return mode === "set" ? Math.abs(a - b) : a * (1 - b) + b * (1 - a);
    }
}
