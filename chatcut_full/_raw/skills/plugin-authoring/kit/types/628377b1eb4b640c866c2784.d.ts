import type { ListPropertyValue } from "./assets.js";
import type { KeyframeTrack } from "./animation.js";
import type { JsonValue } from "./primitives.js";
import { MotionGraphicAttributeOverrides } from "./motion-graphics-schema.js";
import type { RenderCaptionCard, RenderCaptionModel, TimelineCaptionTextStyleSegment } from "./captions.js";
import type { PixelEffectElementOverrides, RenderPixelEffectItemModel } from "./effects.js";
import type { AudioDucking } from "./items.js";
export type TimelinePropertyNamespace = "audioEffect.props" | "audioTransition.props" | "pixelEffect.props" | "motionGraphic.props" | "presentation" | "text.props" | "solid.props" | "colorGrade" | "appearance" | "pixelTransition.props";
export type RenderItemPropertiesSetOperation = {
    itemId: string;
    namespace: TimelinePropertyNamespace;
    /** Replaces normalized source bindings alongside pixelEffect.props. */
    resolvedCapabilities?: RenderPixelEffectItemModel["resolvedCapabilities"];
    set?: Record<string, JsonValue | undefined>;
    type: "item.properties.set";
    unset?: string[];
};
export type RenderPixelEffectsMaskEditingSetOperation = {
    ownerId: string;
    projectId: string;
    state: {
        bypass: boolean;
    } | null;
    type: "pixelEffects.maskEditing.set";
};
export type RenderPixelEffectElementOverridesSetOperation = {
    elementOverrides: PixelEffectElementOverrides | null;
    itemId: string;
    type: "pixelEffect.elementOverrides.set";
};
export type RenderMotionGraphicAttributeOverridesSetOperation = {
    attributeOverrides: MotionGraphicAttributeOverrides | null;
    itemId: string;
    type: "motionGraphic.attributeOverrides.set";
};
export type RenderPixelEffectTextEditingSetOperation = {
    itemId: string;
    state: RenderMotionGraphicTextEditingSetOperation["state"];
    type: "pixelEffect.textEditing.set";
};
export type RenderMotionGraphicPreviewOverridesSetOperation = Omit<RenderMotionGraphicAttributeOverridesSetOperation, "type"> & {
    type: "motionGraphic.previewOverrides.set";
};
export type RenderMotionGraphicTextEditingSetOperation = {
    itemId: string;
    state: {
        address: string;
        selectionEnd: number;
        selectionStart: number;
        sourceVersion: string;
    } | null;
    type: "motionGraphic.textEditing.set";
};
export type RenderTrackPropertiesSetOperation = {
    set: {
        /** Whole-object replacement; null disables ducking for the track. */
        audioDucking?: AudioDucking | null;
        hidden?: boolean;
        muted?: boolean;
    };
    trackId: string;
    type: "track.properties.set";
};
export type RenderCaptionsEditingSetOperation = {
    itemId: string;
    state: {
        card: RenderCaptionCard;
        cardId: string;
        selectionEnd: number;
        selectionStart: number;
        text: string;
        textStyleSegments?: TimelineCaptionTextStyleSegment[];
        trackId: string;
    } | null;
    type: "captions.editing.set";
};
export type RenderCaptionsCardPropertiesSetOperation = {
    cardId: string;
    itemId: string;
    set?: Record<string, JsonValue | undefined>;
    trackId: string;
    type: "captions.card.properties.set";
    unset?: string[];
};
export type RenderCaptionsItemPropertiesSetOperation = {
    itemId: string;
    set?: Record<string, JsonValue | undefined>;
    type: "captions.item.properties.set";
    unset?: string[];
};
export type RenderCaptionsTrackPropertiesSetOperation = {
    itemId: string;
    set?: Record<string, JsonValue | undefined>;
    trackId: string;
    type: "captions.track.properties.set";
    unset?: string[];
};
export type RenderCaptionsModelSetOperation = {
    itemId: string;
    model: RenderCaptionModel | null;
    type: "captions.model.set";
};
export type RenderTextEditingSetOperation = {
    itemId: string;
    state: {
        selectionEnd: number;
        selectionStart: number;
        text: string;
    } | null;
    type: "text.editing.set";
};
export type RenderAnimationTrackSetOperation = {
    itemId: string;
    path: string;
    track: KeyframeTrack | null;
    type: "animation.track.set";
};
export type RenderEditingStateOperation = RenderCaptionsEditingSetOperation | RenderTextEditingSetOperation | RenderPixelEffectsMaskEditingSetOperation | RenderPixelEffectTextEditingSetOperation | RenderMotionGraphicPreviewOverridesSetOperation | RenderMotionGraphicTextEditingSetOperation;
export type RenderOperation = RenderEditingStateOperation | RenderAnimationTrackSetOperation | RenderCaptionsCardPropertiesSetOperation | RenderCaptionsItemPropertiesSetOperation | RenderCaptionsModelSetOperation | RenderCaptionsTrackPropertiesSetOperation | RenderItemPropertiesSetOperation | RenderPixelEffectElementOverridesSetOperation | RenderMotionGraphicAttributeOverridesSetOperation | RenderTrackPropertiesSetOperation;
export type RenderOperationRequest = {
    compositionHeight?: number;
    compositionWidth?: number;
    operations?: RenderOperation[];
    timelineId: string;
    watermark: number;
};
export type PropertyPath = readonly ({
    property: string;
} | {
    elementId: string;
})[];
export type PropertyOperation = {
    operation: "set";
    path: PropertyPath;
    value: JsonValue;
} | {
    operation: "unset";
    path: PropertyPath;
} | {
    beforeId: string | null;
    element: ListPropertyValue;
    operation: "list.insert";
    path: PropertyPath;
} | {
    elementId: string;
    operation: "list.remove";
    path: PropertyPath;
} | {
    beforeId: string | null;
    elementId: string;
    operation: "list.move";
    path: PropertyPath;
};
export type PropertyEdit = {
    changes: readonly PropertyOperation[];
    namespace: "properties";
    target: {
        id: string;
        kind: "motionGraphic" | "pixelEffect" | "pixelTransition" | "audioEffect" | "audioTransition";
    };
};
