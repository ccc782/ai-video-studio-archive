import type { ProcessingCapabilityDeclaration } from "./processing-capabilities.js";
import type { JsonValue } from "./primitives.js";
import type { Microseconds } from "./primitives.js";
import type { AudioCapabilityDeclaration, PixelCapabilityDeclaration } from "./effects.js";
import type { RenderGifAssetModel, RenderImageAssetModel, RenderSvgAssetModel, RenderVideoAssetModel } from "./assets.js";
export interface PixelEffectCodeInput {
    assetId?: string;
    capabilities?: PixelCapabilityDeclaration[];
    kind: "pixel-effect";
    path: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
    runtime?: {
        kind: "web" | "lut" | "html" | "remotion";
    };
}
export interface PixelTransitionCodeInput {
    assetId?: string;
    kind: "pixel-transition";
    path: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
    runtime?: {
        kind: "web" | "html" | "remotion";
    };
}
export interface AudioEffectCodeInput {
    assetId?: string;
    capabilities?: AudioCapabilityDeclaration[];
    kind: "audio-effect";
    path: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
}
export interface AudioTransitionCodeInput {
    assetId?: string;
    kind: "audio-transition";
    path: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
}
/** A script runtime failure surfaced by runtime validation. */
export interface CodeRuntimeValidationError {
    code: "invalid-request" | "mount-failed" | "render-failed" | "runtime-unavailable" | "validation-failed";
    message: string;
}
/** Runtime validation result shared by every script runtime kind. */
export type CodeRuntimeValidationResult = {
    ok: true;
    probes: Array<{
        timestamp: Microseconds;
    }>;
} | {
    error: CodeRuntimeValidationError;
    ok: false;
};
export type AudioEffectRuntimeValidationResult = CodeRuntimeValidationResult;
export type AudioTransitionRuntimeValidationResult = CodeRuntimeValidationResult;
export interface MotionGraphicCodeInput {
    capabilities?: ProcessingCapabilityDeclaration<"motion-graphic">[];
    componentName?: string;
    durationInSeconds: number;
    height: number;
    kind: "motion-graphic";
    path: string;
    properties?: unknown;
    propertyOverrides: Record<string, JsonValue> | null;
    resources: Array<RenderGifAssetModel | RenderImageAssetModel | RenderSvgAssetModel | RenderVideoAssetModel>;
    runtime: "html" | "remotion";
    width: number;
}
export type MotionGraphicRuntimeValidationResult = CodeRuntimeValidationResult;
export type PixelEffectRuntimeValidationResult = CodeRuntimeValidationResult;
export type PixelTransitionRuntimeValidationResult = CodeRuntimeValidationResult;
