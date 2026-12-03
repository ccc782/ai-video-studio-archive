import type { CurvePointModel } from "./curves.js";
import type { MotionGraphicAnalysis } from "./motion-graphic-analysis.js";
import type { ProcessingCapabilityDeclaration } from "./processing-capabilities.js";
import type { AudioCapabilityDeclaration, PixelCapabilityDeclaration } from "./effects.js";
import type { MediaGifInfo, MediaImageInfo, MediaStreamInfo, MemoryFileAssetModel, MemoryAssetBase, MemoryFileAssetBase, AssetOrigin } from "./assets-schema.js";
import type { JsonValue, Microseconds, FluxError, Status } from "./primitives.js";
export interface BaseAssetModel {
    /** Reason for a failed status; absent when the asset never failed. */
    error?: FluxError;
    fileName: string;
    id: string;
    path: string;
    status?: Status;
    type: TimelineMediaKind;
}
export type RenderAssetModel = BaseAssetModel;
export interface RenderAudioAssetModel extends RenderAssetModel {
    contentSha256?: string;
    type: "audio";
}
export interface BaseCaptionsAssetModel {
    id: string;
    type: "captions";
}
export type RenderCaptionsAssetModel = BaseCaptionsAssetModel;
export type StoredCaptionsAssetModel = BaseCaptionsAssetModel & {
    fileName?: string;
    path?: string;
    sizeBytes?: number;
};
export interface RenderGifAssetModel extends RenderAssetModel {
    contentSha256?: string;
    type: "gif";
}
export interface RenderImageAssetModel extends RenderAssetModel {
    contentSha256?: string;
    type: "image";
}
export interface RenderMotionGraphicAssetModel extends RenderAssetModel {
    analysis?: MotionGraphicAnalysis;
    capabilities?: ProcessingCapabilityDeclaration<"motion-graphic">[];
    description: string;
    duration: Microseconds;
    height: number;
    name: string;
    properties: Exclude<AssetPropertyModel, {
        type: "group";
    }>[] | null;
    runtime: "html" | "remotion";
    type: "motion-graphic";
    width: number;
}
export interface RenderSvgAssetModel extends RenderAssetModel {
    type: "svg";
}
export interface RenderVideoAssetModel extends RenderAssetModel {
    contentSha256?: string;
    sourceAssetId?: string;
    type: "video";
}
export type TimelineMediaKind = "audio" | "captions" | "gif" | "image" | "motion-graphic" | "solid" | "svg" | "text" | "transcription" | "unknown" | "video";
export type StoredMediaAsset = StoredAudioAssetModel | StoredGifAssetModel | StoredImageAssetModel | StoredSvgAssetModel | StoredVideoAssetModel;
export interface BasePixelEffectAssetModel {
    capabilities?: PixelCapabilityDeclaration[];
    id: string;
    runtime?: {
        kind: "web" | "lut" | "html" | "remotion";
    };
    type: "pixel-effect";
}
export type RenderPixelEffectAssetModel = BasePixelEffectAssetModel & {
    path: string;
    properties?: Exclude<AssetPropertyModel, {
        type: "group";
    }>[] | null;
    /** SDK capability metadata; the engine consumes only lowered properties. */
    propertyDefinitions?: AssetPropertyModel[] | null;
};
export interface BasePixelTransitionAssetModel {
    id: string;
    runtime?: {
        kind: "web" | "html" | "remotion";
    };
    type: "pixel-transition";
}
export type RenderPixelTransitionAssetModel = BasePixelTransitionAssetModel & {
    path: string;
    properties?: Exclude<AssetPropertyModel, {
        type: "group";
    }>[] | null;
};
export interface BaseAudioTransitionAssetModel {
    id: string;
    type: "audio-transition";
}
export interface AudioTransitionAssetModel extends BaseAudioTransitionAssetModel {
    path: string;
    properties: AudioEffectAssetPropertyModel[];
}
export type RenderAudioTransitionAssetModel = BaseAudioTransitionAssetModel | AudioTransitionAssetModel;
export interface BaseAudioEffectAssetModel {
    capabilities?: AudioCapabilityDeclaration[];
    id: string;
    type: "audio-effect";
}
export type AudioEffectAssetPropertyModel = BooleanAssetPropertyModel | NumberAssetPropertyModel | SelectAssetPropertyModel;
export type AudioEffectRuntime = {
    kind: "web";
};
export interface AudioEffectAssetModel extends BaseAudioEffectAssetModel {
    description?: string;
    name?: string;
    path: string;
    properties?: AudioEffectAssetPropertyModel[];
    runtime?: AudioEffectRuntime;
}
export type RenderAudioEffectAssetModel = AudioEffectAssetModel;
import type { MemoryFolderModel } from "./models.js";
import type { StoredAudioAssetModel, StoredGifAssetModel, StoredImageAssetModel, StoredSvgAssetModel, StoredVideoAssetModel } from "./assets-schema.js";
export type { MemoryAssetBase, MemoryFileAssetBase } from "./assets-schema.js";
export interface MemoryMediaAssetBase extends MemoryFileAssetBase {
    contentSha256?: string;
}
interface AssetPropertyBaseModel {
    /** One sentence of meaning, unit and use for Agents and tooltips; never a value. */
    description?: string;
    key: string;
    label: string;
}
/** Nested Inspector layout without a value of its own; the key still names it. */
export interface GroupAssetPropertyModel extends AssetPropertyBaseModel {
    properties: AssetPropertyModel[];
    type: "group";
}
/** Nested layout that also owns a boolean switch; disabled children are inert. */
export interface ToggleAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: boolean;
    properties: AssetPropertyModel[];
    type: "toggle";
}
/** Ordered instances with stable IDs; each variant reuses the property/group schema. */
export interface ListAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: ListPropertyValue[];
    type: "list";
    variants: {
        kind: string;
        label: string;
        properties: AssetPropertyModel[];
    }[];
}
export interface ListPropertyValue {
    id: string;
    kind: string;
    properties: Record<string, JsonValue>;
}
/** Structured leaf data, interpreted and validated by its consuming effect. */
export interface DataAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: JsonValue;
    type: "data";
}
/** Immutable affine coverage: output = K * input + B, with K + B <= 1. */
export type RasterValue = {
    data: string;
    format: "rg8-kb-rle";
    height: number;
    revision: string;
    width: number;
};
export interface RasterAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: RasterValue | null;
    format: "rg8-kb-rle";
    type: "raster";
}
/** Coordinates and absolute Bezier handles in normalized property space. */
export type PathPointModel = {
    in?: [number, number];
    out?: [number, number];
    x: number;
    y: number;
};
export interface PathAssetPropertyModel extends AssetPropertyBaseModel {
    closed: boolean;
    defaultValue: PathPointModel[];
    type: "path";
}
export interface BooleanAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: boolean;
    type: "boolean";
}
export interface ColorAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "color";
}
export interface FontAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "font";
}
export interface GifAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "gif";
}
export interface ImageAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "image";
}
export interface LutAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "lut";
}
export interface NumberAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: number;
    max?: number;
    min?: number;
    nullable?: false;
    /** Slider endpoint only; manual input and animation still use max. */
    sliderMax?: number;
    step?: number;
    type: "number" | "seconds" | "hz" | "db" | "percent";
}
export interface NullableNumberAssetPropertyModel extends Omit<NumberAssetPropertyModel, "defaultValue" | "nullable"> {
    defaultValue: number | null;
    /** Null selects automatic static placement; keyframes remain numeric. */
    nullable: true;
}
/** Numeric slider with an authored sRGB gradient, independent of effect identity. */
export interface ColorSliderAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: number;
    max: number;
    min: number;
    step?: number;
    stops: {
        color: string;
        position: number;
    }[];
    type: "color-slider";
}
export interface OpacityStopModel {
    opacity: number;
    position: number;
}
export interface OpacityStopsAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: OpacityStopModel[];
    type: "opacity-stops";
}
export interface CurveAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: CurvePointModel[];
    /** Circular input: endpoints at 0 and 1 share a value and spline derivatives. */
    periodic?: boolean;
    type: "curve";
}
export interface SelectAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    options: {
        label: string;
        value: string;
    }[];
    type: "select";
}
export interface SvgAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "svg";
}
export interface TextAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    maxLength?: number;
    multiline?: boolean;
    type: "text";
}
export interface TimelineAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "timeline";
}
export interface Vec2AssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: [number, number];
    type: "vec2";
}
export interface Vec3AssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: [number, number, number];
    type: "vec3";
}
export interface Vec4AssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: [number, number, number, number];
    type: "vec4";
}
export interface VideoAssetPropertyModel extends AssetPropertyBaseModel {
    defaultValue: string;
    type: "video";
}
export type AssetPropertyModel = GroupAssetPropertyModel | ToggleAssetPropertyModel | ListAssetPropertyModel | PathAssetPropertyModel | RasterAssetPropertyModel | DataAssetPropertyModel | BooleanAssetPropertyModel | ColorAssetPropertyModel | ColorSliderAssetPropertyModel | CurveAssetPropertyModel | FontAssetPropertyModel | GifAssetPropertyModel | ImageAssetPropertyModel | LutAssetPropertyModel | NumberAssetPropertyModel | NullableNumberAssetPropertyModel | OpacityStopsAssetPropertyModel | SelectAssetPropertyModel | SvgAssetPropertyModel | TextAssetPropertyModel | TimelineAssetPropertyModel | Vec2AssetPropertyModel | Vec3AssetPropertyModel | Vec4AssetPropertyModel | VideoAssetPropertyModel;
export interface MemoryAudioAssetModel extends MemoryMediaAssetBase {
    duration: Microseconds;
    mediaInfo?: MediaStreamInfo;
    type: "audio";
}
export type MemoryAudioEffectAssetModel = MemoryAssetBase & (AudioEffectAssetModel | BaseAudioEffectAssetModel) & {
    description: string;
    type: "audio-effect";
};
export interface MemoryCaptionsAssetModel extends MemoryMediaAssetBase {
    duration: Microseconds;
    type: "captions";
}
export interface MemoryGifAssetModel extends MemoryMediaAssetBase {
    duration: Microseconds;
    height: number;
    mediaInfo?: MediaGifInfo;
    type: "gif";
    width: number;
}
export interface MemoryImageAssetModel extends MemoryMediaAssetBase {
    height: number;
    mediaInfo?: MediaImageInfo;
    type: "image";
    width: number;
}
export interface MemoryLutAssetModel extends MemoryMediaAssetBase {
    type: "lut";
}
export interface RenderLutAssetModel extends Omit<RenderAssetModel, "type"> {
    type: "lut";
}
export interface MemoryMotionGraphicAssetModel extends MemoryAssetBase {
    analysis?: MotionGraphicAnalysis;
    capabilities?: ProcessingCapabilityDeclaration<"motion-graphic">[];
    description: string;
    duration: Microseconds;
    height: number;
    metadata?: Record<string, unknown> | null;
    path: string;
    properties?: AssetPropertyModel[] | null;
    runtime: "html" | "remotion";
    type: "motion-graphic";
    width: number;
}
export interface MemoryPixelEffectAssetModel extends MemoryAssetBase, BasePixelEffectAssetModel {
    description: string;
    path?: string;
    properties?: AssetPropertyModel[] | null;
    type: "pixel-effect";
}
export interface MemorySvgAssetModel extends MemoryMediaAssetBase {
    height: number;
    mediaInfo?: MediaImageInfo;
    type: "svg";
    width: number;
}
export interface MemoryPixelTransitionAssetModel extends MemoryAssetBase, BasePixelTransitionAssetModel {
    description: string;
    path?: string;
    properties?: AssetPropertyModel[] | null;
    type: "pixel-transition";
}
export type MemoryAudioTransitionAssetModel = MemoryAssetBase & ((AudioTransitionAssetModel & {
    description: string;
}) | (BaseAudioTransitionAssetModel & {
    description: string;
    path?: never;
    properties?: never;
}));
export interface MemoryVideoAssetModel extends MemoryMediaAssetBase {
    duration: Microseconds;
    fps?: number | null;
    hasAudio: boolean;
    height: number;
    mediaInfo?: MediaStreamInfo;
    type: "video";
    width: number;
}
export type MemoryAssetModel = MemoryFileAssetModel | MemoryAudioAssetModel | MemoryAudioEffectAssetModel | MemoryAudioTransitionAssetModel | MemoryCaptionsAssetModel | MemoryGifAssetModel | MemoryImageAssetModel | MemoryLutAssetModel | MemoryMotionGraphicAssetModel | MemoryPixelEffectAssetModel | MemoryPixelTransitionAssetModel | MemorySvgAssetModel | MemoryVideoAssetModel;
export interface StoredResourceReference {
    folderId?: string | null;
    hidden?: boolean;
    name?: string;
    origin?: AssetOrigin;
    resourcePath: string;
    sortOrder?: number;
}
export type StoredAssetReference = ({
    hidden?: boolean;
    id: string;
} | StoredResourceReference) & Partial<Omit<MemoryFolderModel, "id">>;
