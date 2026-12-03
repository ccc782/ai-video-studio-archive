import type { MaskControl, RenderMaskControl } from "../mask-control.js";
import type { ItemStabilization } from "./stabilization.js";
import type { ColorGradeSettings, ColorCorrection } from "./color-grade.js";
import type { AppearanceKind } from "./processing.js";
import type { AppearanceSettings } from "../appearance/settings.js";
import type { RenderProcessingCapability } from "./processing-capabilities.js";
import type { ProcessingCapabilityItem } from "./processing-capabilities.js";
import type { JsonValue } from "./primitives.js";
import type { Frame, Microseconds, OptionalProperties } from "./primitives.js";
import type { PixelBlendingMode } from "./values.js";
import type { Animation } from "./animation.js";
import type { CaptionPunctuationMode, MemoryCaptionModel, RenderCaptionModel, TimelineCaptionStyle } from "./captions.js";
import { MotionGraphicAttributeOverrides } from "./motion-graphics-schema.js";
export interface BaseItemModel {
    duration: Microseconds;
    enabled?: boolean;
    id: string;
    start: Microseconds;
}
export interface CropControl {
    bottom: number;
    enabled: boolean;
    left: number;
    right: number;
    top: number;
}
export interface CompositeControl {
    blendingMode: PixelBlendingMode;
    borderRadius: number;
    enabled: boolean;
    opacity: number;
}
/** Item audio level in dB; zero is the original level. */
export interface VolumeControl {
    enabled: boolean;
    level: number;
}
export interface TransformControl {
    enabled: boolean;
    height: number;
    left: number;
    rotation: number;
    top: number;
    width: number;
}
export interface ItemAppearance {
    enabled: boolean;
    settings: AppearanceSettings;
}
export interface ItemColorGrade extends Partial<Pick<ColorGradeSettings, "inputProfile" | "sourceLut">> {
    corrections: ColorCorrection[];
    enabled: boolean;
}
export interface RenderItemColorGrade extends Omit<ItemColorGrade, "corrections"> {
    corrections: (Omit<ColorCorrection, "mask"> & {
        mask?: RenderMaskControl;
    })[];
}
export interface BasePixelItemModel extends BaseItemModel {
    animation?: Animation;
    colorGrade?: ItemColorGrade;
    composite?: CompositeControl;
    fadeInDuration: Microseconds;
    fadeOutDuration: Microseconds;
    mask?: MaskControl;
    transform: TransformControl;
}
export interface RenderMaskFields {
    colorGrade?: RenderItemColorGrade;
    mask?: RenderMaskControl;
}
export type RenderTransformFields = Omit<TransformControl, "enabled">;
export interface RenderCompositeFields {
    blendingMode: PixelBlendingMode;
    borderRadius: number;
    opacity: number;
}
export interface RenderCropFields {
    cropBottom: number;
    cropLeft: number;
    cropRight: number;
    cropTop: number;
}
export interface RenderVolumeFields {
    decibelAdjustment: number;
}
type FrameItemModel<T extends BaseItemModel> = Omit<T, "duration" | "start"> & {
    durationFrames: Frame;
    startFrame: Frame;
};
type FramePixelItemModel<T extends BasePixelItemModel> = Omit<FrameItemModel<T>, "fadeInDuration" | "fadeOutDuration"> & {
    fadeInDurationFrames: Frame;
    fadeOutDurationFrames: Frame;
};
export type BaseCaptionsItemModel = Omit<BasePixelItemModel, "duration" | "enabled" | "fadeInDuration" | "fadeOutDuration" | "start" | "transform" | "animation"> & TimelineCaptionStyle & {
    assetId: string;
    chineseScript?: "original" | "simplified" | "traditional";
    height: number;
    left: number;
    preset?: string;
    punctuationMode: CaptionPunctuationMode;
    rotation: number;
    top: number;
    type: "captions";
    width: number;
};
export type RenderCaptionsItemModel = Omit<BaseCaptionsItemModel, "mask"> & Pick<RenderMaskFields, "mask"> & RenderCompositeFields & Omit<BaseItemModel, "enabled"> & {
    captionModel?: RenderCaptionModel;
    fadeInDuration: Microseconds;
    fadeOutDuration: Microseconds;
    sourceIn: Microseconds;
};
export type MemoryCaptionsItemModel = BaseCaptionsItemModel & {
    captionModel?: MemoryCaptionModel;
    resourcePath?: string;
};
export type AudioPitchMode = "changePitch" | "preservePitch";
export type AudioDucking = {
    role: "anchor";
} | {
    attackMs?: number;
    duckDepthDb?: number;
    releaseMs?: number;
    role: "follower";
};
export interface BaseTrackModel {
    audioDucking?: AudioDucking | null;
    hidden?: boolean;
    id: string;
    locked?: boolean;
    muted?: boolean;
    order: number;
    type: "audio" | "unknown" | "video";
}
export type RenderTrackModel = BaseTrackModel;
export interface SpeedCurvePoint {
    /** Source time advanced per unit of output time; 1 is original speed. */
    rate: number;
    /** Absolute position in the source asset, in microseconds (not clip-relative). */
    sourceTimestamp: Microseconds;
}
export interface SpeedCurve {
    interpolation: "linear" | "smooth";
    mode: "curve";
    points: SpeedCurvePoint[];
}
/** Omission means original speed (1×). Modes never multiply or override each other. */
export type MediaSpeed = {
    mode: "constant";
    rate: number;
} | SpeedCurve;
/** Authored media speed plus whether that authored value currently takes effect. */
export type MediaSpeedControl = MediaSpeed & {
    enabled: boolean;
};
export interface TimeMapPoint {
    source: Microseconds;
    time: Microseconds;
}
export type MediaProcessingConfiguration = Record<string, {
    enabled: boolean;
    propertyOverrides?: Record<string, JsonValue>;
}>;
export interface AudioItemView {
    beats?: "off" | "all" | "downbeats";
}
export interface BaseAudioItemModel extends BaseItemModel {
    animation?: Animation;
    assetId: string;
    audioPitchMode: AudioPitchMode;
    direction?: "forward" | "reverse";
    fadeInDuration: Microseconds;
    fadeOutDuration: Microseconds;
    processing?: MediaProcessingConfiguration;
    sourceIn: Microseconds;
    speed?: MediaSpeedControl;
    trackId: string;
    type: "audio";
    view?: AudioItemView;
    volume?: VolumeControl;
}
export type RenderAudioItemModel = Omit<BaseAudioItemModel, "speed"> & RenderVolumeFields & {
    playbackRate: number;
} & {
    timeMap?: TimeMapPoint[];
};
export type StoredAudioItemModel = OptionalProperties<Omit<FrameItemModel<BaseAudioItemModel>, "fadeInDuration" | "fadeOutDuration"> & {
    fadeInDurationFrames: Frame;
    fadeOutDurationFrames: Frame;
}, "audioPitchMode" | "fadeInDurationFrames" | "fadeOutDurationFrames" | "speed">;
export interface BaseGifItemModel extends BasePixelItemModel {
    appearance?: Partial<Record<AppearanceKind, ItemAppearance>>;
    assetId: string;
    crop?: CropControl;
    keepAspectRatio: boolean;
    sourceIn: Microseconds;
    speed?: MediaSpeedControl;
    stabilization?: ItemStabilization;
    trackId: string;
    type: "gif";
}
export type RenderGifItemModel = Omit<BaseGifItemModel, "speed" | "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields & RenderCropFields & {
    playbackRate: number;
} & {
    timeMap?: TimeMapPoint[];
};
export type StoredGifItemModel = OptionalProperties<FramePixelItemModel<BaseGifItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames" | "speed">;
export interface BaseImageItemModel extends BasePixelItemModel {
    appearance?: Partial<Record<AppearanceKind, ItemAppearance>>;
    assetId: string;
    crop?: CropControl;
    keepAspectRatio: boolean;
    trackId: string;
    type: "image";
}
export type RenderImageItemModel = Omit<BaseImageItemModel, "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields & RenderCropFields;
export type StoredImageItemModel = OptionalProperties<FramePixelItemModel<BaseImageItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames">;
export interface BaseMotionGraphicItemModel extends BasePixelItemModel {
    assetId: string;
    attributeOverrides: MotionGraphicAttributeOverrides | null;
    capabilities?: ProcessingCapabilityItem[];
    crop?: CropControl;
    keepAspectRatio: boolean;
    playbackRate: number;
    propertyOverrides: Record<string, JsonValue> | null;
    trackId: string;
    type: "motion-graphic";
}
export type RenderMotionGraphicItemModel = Omit<BaseMotionGraphicItemModel, "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields & RenderCropFields & {
    resolvedCapabilities?: RenderProcessingCapability<"motion-graphic">[];
};
export type StoredMotionGraphicItemModel = OptionalProperties<FramePixelItemModel<BaseMotionGraphicItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames" | "playbackRate">;
export interface BaseSolidItemModel extends BasePixelItemModel {
    color: string;
    keepAspectRatio: boolean;
    trackId: string;
    type: "solid";
}
export type RenderSolidItemModel = Omit<BaseSolidItemModel, "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields;
export type StoredSolidItemModel = OptionalProperties<FramePixelItemModel<BaseSolidItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames">;
export interface BaseSvgItemModel extends BasePixelItemModel {
    assetId: string;
    crop?: CropControl;
    keepAspectRatio: boolean;
    trackId: string;
    type: "svg";
}
export type RenderSvgItemModel = Omit<BaseSvgItemModel, "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields & RenderCropFields;
export type StoredSvgItemModel = OptionalProperties<FramePixelItemModel<BaseSvgItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames">;
export type TextItemAlignment = "center" | "left" | "right";
export interface TextItemBackground {
    borderRadius: number;
    color: string;
    horizontalPadding: number;
}
export interface TextItemFontStyle {
    variant: string;
    weight: string;
}
export type TextItemDirection = "ltr" | "rtl";
export interface BaseTextItemModel extends BasePixelItemModel {
    align: TextItemAlignment;
    background: TextItemBackground | null;
    color: string;
    direction: TextItemDirection;
    fontFamily: string;
    fontSize: number;
    fontStyle: TextItemFontStyle;
    letterSpacing: number;
    lineHeight: number;
    resizeOnEdit: boolean;
    strokeColor: string;
    strokeWidth: number;
    text: string;
    trackId: string;
    type: "text";
}
export type RenderTextItemModel = Omit<BaseTextItemModel, "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields;
export type StoredTextItemModel = OptionalProperties<FramePixelItemModel<BaseTextItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames">;
export interface BaseVideoItemModel extends BasePixelItemModel {
    appearance?: Partial<Record<AppearanceKind, ItemAppearance>>;
    assetId: string;
    crop?: CropControl;
    direction?: "forward" | "reverse";
    keepAspectRatio: boolean;
    processing?: MediaProcessingConfiguration;
    sourceIn: Microseconds;
    speed?: MediaSpeedControl;
    stabilization?: ItemStabilization;
    trackId: string;
    type: "video";
}
export type RenderVideoItemModel = Omit<BaseVideoItemModel, "speed" | "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields & RenderCropFields & {
    playbackRate: number;
} & {
    timeMap?: TimeMapPoint[];
};
export type StoredVideoItemModel = OptionalProperties<FramePixelItemModel<BaseVideoItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames" | "speed">;
export interface MemoryTrackModel {
    audioDucking?: AudioDucking | null;
    /** Participation in automatic timeline edits, independent of playback and locking. */
    autoSelect?: boolean;
    hidden: boolean;
    id: string;
    items: string[];
    locked: boolean;
    muted: boolean;
    name?: string | null;
    solo?: boolean;
    /** Participation in synchronized ripple edits, independent of Track locking. */
    syncLock?: boolean;
    type: "audio" | "video";
}
export type MemoryTimelineItemModel = Omit<FramePixelItemModel<BaseTimelineItemModel>, "trackId">;
export type MemoryAudioItemModel = Omit<FrameItemModel<BaseAudioItemModel>, "fadeInDuration" | "fadeOutDuration" | "trackId"> & {
    fadeInDurationFrames: Frame;
    fadeOutDurationFrames: Frame;
};
export type MemoryGifItemModel = Omit<FramePixelItemModel<BaseGifItemModel>, "trackId">;
export type MemoryImageItemModel = Omit<FramePixelItemModel<BaseImageItemModel>, "trackId">;
export type MemoryMotionGraphicItemModel = Omit<FramePixelItemModel<BaseMotionGraphicItemModel>, "trackId">;
export type MemorySolidItemModel = Omit<FramePixelItemModel<BaseSolidItemModel>, "trackId">;
export type MemorySvgItemModel = Omit<FramePixelItemModel<BaseSvgItemModel>, "trackId">;
export type MemoryTextItemModel = Omit<FramePixelItemModel<BaseTextItemModel>, "trackId">;
export type MemoryVideoItemModel = Omit<FramePixelItemModel<BaseVideoItemModel>, "trackId">;
export type MemoryItemModel = MemoryAudioItemModel | MemoryGifItemModel | MemoryImageItemModel | MemoryMotionGraphicItemModel | MemorySolidItemModel | MemorySvgItemModel | MemoryTextItemModel | MemoryTimelineItemModel | MemoryVideoItemModel;
export type MemoryCanvasItemModel = MemoryGifItemModel | MemoryImageItemModel | MemoryMotionGraphicItemModel | MemoryVideoItemModel;
export type MemoryPixelItemModel = Exclude<MemoryItemModel, MemoryAudioItemModel>;
export interface BaseTimelineItemModel extends BasePixelItemModel {
    assetId: string;
    crop?: CropControl;
    keepAspectRatio: boolean;
    playbackRate: number;
    sourceIn: Microseconds;
    trackId: string;
    type: "timeline";
    volume?: VolumeControl;
}
export type RenderTimelineItemModel = Omit<BaseTimelineItemModel, "transform" | "mask" | "colorGrade"> & RenderTransformFields & RenderMaskFields & RenderCompositeFields & RenderCropFields & RenderVolumeFields;
export type StoredTimelineItemModel = OptionalProperties<FramePixelItemModel<BaseTimelineItemModel>, "fadeInDurationFrames" | "fadeOutDurationFrames" | "playbackRate">;
interface BaseTransitionItemModel<Type extends string> {
    assetId: string;
    duration: Microseconds;
    enabled: boolean;
    id: string;
    incomingItemId: string;
    outgoingItemId: string;
    propertyOverrides: Record<string, JsonValue>;
    trackId: string | null;
    type: Type;
}
type FrameTransitionItemModel<T extends {
    duration: Microseconds;
}> = Omit<T, "duration"> & {
    durationFrames: Frame;
};
export type BasePixelTransitionItemModel = BaseTransitionItemModel<"pixel-transition"> & {
    animation?: Animation;
};
export type BaseAudioTransitionItemModel = BaseTransitionItemModel<"audio-transition">;
export type RenderPixelTransitionItemModel = BasePixelTransitionItemModel;
export type MemoryPixelTransitionItemModel = FrameTransitionItemModel<BasePixelTransitionItemModel>;
export type RenderAudioTransitionItemModel = BaseAudioTransitionItemModel;
export type MemoryAudioTransitionItemModel = FrameTransitionItemModel<BaseAudioTransitionItemModel>;
export type StoredCaptionsItemModel = OptionalProperties<BaseCaptionsItemModel, "rotation"> & {
    captionModelPath: string;
};
export {};
