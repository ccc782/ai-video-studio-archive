import type { RasterValue } from "./contracts/assets.js";
import type { PathPointModel } from "./contracts/assets.js";
import { z } from "zod";
import type { Frame, Microseconds, PixelProcessingCapability, PixelCapabilityItem } from "./contracts/index.js";
export type MaskOperation = "intersect" | "union" | "subtract" | "xor";
export type MaskMode = "set" | "coverage";
type GeneratedMaskParameters = {
    feather: number;
    matteOffset: number;
};
export declare const MASK_KEY_CHANNELS: readonly [{
    readonly label: "RGB color";
    readonly value: "rgb";
}, {
    readonly label: "Luminance";
    readonly value: "luma";
}, {
    readonly label: "Red";
    readonly value: "red";
}, {
    readonly label: "Green";
    readonly value: "green";
}, {
    readonly label: "Blue";
    readonly value: "blue";
}, {
    readonly label: "Hue";
    readonly value: "hue";
}, {
    readonly label: "Saturation";
    readonly value: "saturation";
}, {
    readonly label: "Lightness";
    readonly value: "lightness";
}];
export type MaskKeyChannel = (typeof MASK_KEY_CHANNELS)[number]["value"];
type MaskToolParameters = {
    chroma: {
        channel?: MaskKeyChannel;
        channelMax?: number;
        channelMin?: number;
        color: string;
        feather?: number;
        matteOffset?: number;
        softness?: number;
        spill?: number;
        threshold: number;
    };
    depth: {
        feather: number;
        zMax: number;
        zMin: number;
    };
    ellipse: {
        center_x: number;
        center_y: number;
        feather: number;
        radius_x: number;
        radius_y: number;
    };
    hand: {
        hardness: number;
        size: number;
        strength: number;
    };
    linear: {
        direction: number;
        stops: {
            opacity: number;
            position: number;
        }[];
    };
    pen: {
        feather: number;
        points: PathPointModel[];
    };
    portrait: GeneratedMaskParameters;
    rectangle: {
        center_x: number;
        center_y: number;
        corner_radius: number;
        feather: number;
        height: number;
        width: number;
    };
    reference: {
        itemId: string;
    };
    smart: GeneratedMaskParameters;
    text: {
        alignment: "left" | "center" | "right";
        fontFamily: string;
        fontSize: number;
        lineHeight: number;
        text: string;
        x: number | null;
        y: number | null;
    };
};
export type MaskToolKind = keyof MaskToolParameters;
export declare const MASK_TOOL_DEFINITIONS: Readonly<Record<MaskToolKind, {
    capability: PixelProcessingCapability | null;
    hand: boolean;
    label: string;
    targets: readonly ("item" | "track")[];
}>>;
export declare function maskToolSupportsMedia(kind: MaskToolKind, target: "item" | "track" | "timeline", mediaKind?: string): boolean;
type ToolRange = {
    durationFrames: Frame;
    startFrame: Frame;
};
type Tool<T extends object> = {
    [K in MaskToolKind]: T & {
        enabled: boolean;
        id: string;
        invert: boolean;
        kind: K;
        parameters: MaskToolParameters[K];
        raster?: K extends "hand" ? RasterValue : never;
    } & (K extends "hand" ? {
        operation?: never;
    } : {
        operation: MaskOperation;
    }) & (K extends "portrait" | "smart" | "depth" ? {
        capability?: PixelCapabilityItem;
    } : {
        capability?: never;
    });
}[MaskToolKind];
export type MaskTool = Tool<ToolRange>;
export type RenderMaskTool = {
    [K in MaskToolKind]: Omit<Extract<MaskTool, {
        kind: K;
    }>, "capability" | "startFrame" | "durationFrames"> & {
        duration: Microseconds;
        start: Microseconds;
    };
}[MaskToolKind];
export type MaskNode = Exclude<MaskTool, {
    kind: "hand";
}>;
type Mask<T> = {
    corrections: T[];
    mode: MaskMode;
    nodes: T[];
};
export type MaskModel = Mask<MaskTool>;
export type RenderMaskModel = Mask<RenderMaskTool>;
export declare function maskTools<T>(mask: Mask<T> | undefined): T[];
export declare function mapMaskTools<T, U>(mask: Mask<T>, update: (tool: T) => U | null): Mask<U>;
export declare const maskShape: {
    mode: z.ZodEnum<{
        set: "set";
        coverage: "coverage";
    }>;
    nodes: z.ZodArray<z.ZodType<MaskTool, unknown, z.core.$ZodTypeInternals<MaskTool, unknown>>>;
    corrections: z.ZodArray<z.ZodType<MaskTool, unknown, z.core.$ZodTypeInternals<MaskTool, unknown>>>;
};
export declare const maskSchema: z.ZodType<MaskModel>;
export declare function isHandMaskTool(tool: {
    kind: MaskToolKind;
}): boolean;
export declare function isGeneratedMaskTool(tool: {
    kind: MaskToolKind;
}): boolean;
export declare function maskToolCapability(tool: {
    kind: MaskToolKind;
}): PixelProcessingCapability | null;
export declare function maskToRender(mask: MaskModel, effectStart: Frame, frameRate: number): RenderMaskModel;
/** Preserve full coverage; intersect and rebase authored partial ranges. */
export declare function rebaseMask(mask: MaskModel | undefined, oldDuration: Frame, offset: Frame, duration: Frame): MaskModel | undefined;
export declare function combineMaskAlpha(a: number, b: number, operation: MaskOperation, mode: MaskMode): number;
export {};
