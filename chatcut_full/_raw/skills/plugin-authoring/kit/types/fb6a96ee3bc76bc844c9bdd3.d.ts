export { maskControlSchema } from "./contracts/mask-control-schema.js";
import type { Animation, Frame, RenderProcessingCapability, Microseconds } from "./contracts/index.js";
import { type MaskModel, type RenderMaskModel } from "./mask.js";
export interface MaskStroke {
    color: string;
    dashGap: number;
    dashLength: number;
    dashOffset: number;
    placement: number;
    style: "none" | "solid" | "dashed";
    width: number;
}
export interface MaskControl extends MaskModel {
    alphaProcessing: "none" | "premultiply" | "unpremultiply";
    animation?: Animation;
    enabled: boolean;
    stroke: MaskStroke;
    transparency: number;
}
export interface RenderMaskControl extends RenderMaskModel {
    alphaProcessing: MaskControl["alphaProcessing"];
    animation?: Animation;
    enabled: boolean;
    resolvedCapabilities: RenderProcessingCapability<"pixel-effect">[];
    stroke: MaskStroke;
    transparency: number;
}
export declare function resolveMaskCapabilities(mask: MaskControl): RenderProcessingCapability<"pixel-effect">[];
export declare function validateMaskControl(mask: MaskControl, duration: Frame | undefined, mediaKind: string, target?: "item" | "track"): string | null;
export declare function validateMaskAnimation(mask: MaskControl): string | null;
export declare function evaluateMaskControl(mask: MaskControl, elapsed: Microseconds, duration: Microseconds): MaskControl;
export declare function maskControlToRender(mask: MaskControl | undefined, ownerStart: Frame, frameRate: number): RenderMaskControl | undefined;
export declare function rebaseMaskControl(mask: MaskControl | undefined, options: {
    duration: Frame;
    frameRate: number;
    offset: Frame;
    oldDuration: Frame;
    startFrame: Frame;
}): MaskControl | undefined;
export declare function createMaskControl(): MaskControl;
export declare function maskConsumerId(ownerId: string): string;
