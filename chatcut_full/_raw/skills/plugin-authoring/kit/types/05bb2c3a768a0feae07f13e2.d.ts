import type { TranslationSourceBinding } from "./models.js";
import type { Microseconds } from "./primitives.js";
import type { RenderProcessingCapability } from "./processing-capabilities.js";
export interface CaptionCssAnimationKeyframe {
    clipPath?: string;
    offset: number;
    opacity?: number;
    transform?: {
        rotate?: number;
        scale?: number;
        translateX?: string;
        translateY?: string;
    };
}
export interface CaptionCssAnimationPhase {
    durationMs: number;
    easing?: string;
    keyframes: CaptionCssAnimationKeyframe[];
}
export interface CaptionHighlightCarryOver {
    durationMs: number;
    easing?: string;
}
export interface CaptionCssAnimation {
    enter?: CaptionCssAnimationPhase;
    exit?: CaptionCssAnimationPhase;
}
export interface TimelineCaptionBackground {
    animation?: "bounce" | "fade" | "none" | "slide" | null;
    borderRadius?: number;
    color: string;
    opacity?: number;
    paddingX?: number;
    paddingY?: number;
    radius?: number;
    shadow?: string | null;
}
export type CaptionPunctuationMode = "all" | "default" | "none";
export interface CaptionTemplate {
    capabilities?: Array<Omit<RenderProcessingCapability<"motion-graphic">, "enabled"> & {
        enabled?: boolean;
    }>;
    path: string;
    properties?: Record<string, unknown>;
    runtime: "html" | "remotion";
}
export interface CaptionReveal {
    mode: "all" | "progressive";
    unit: "word";
}
export interface CaptionTokenStyle {
    animation?: CaptionCssAnimation | null;
}
export interface CaptionActiveStyle extends CaptionTokenStyle {
    background?: TimelineCaptionBackground | null;
    color?: string;
}
export interface TimelineCaptionStyle {
    activeToken?: CaptionActiveStyle;
    align?: "center" | "left" | "right";
    backgroundColor?: string;
    backgroundOpacity?: number;
    backgroundRadius?: number;
    chineseScript?: "original" | "simplified" | "traditional";
    color?: string;
    decorationSlot?: Record<string, unknown> | null;
    direction?: "auto" | "ltr" | "rtl";
    displayMode?: "single" | "stacked" | null;
    fontFallbacks?: string[] | null;
    fontFamily?: string;
    fontSize?: number;
    fontStyle?: string | {
        italic?: boolean;
        variant?: string;
        weight?: number | string;
    };
    fontWeight?: number | string;
    highlightColors?: string[] | null;
    highlightUnit?: "line" | "off" | "word";
    letterSpacing?: number;
    lineHeight?: number;
    maxCharactersPerLine?: number | null;
    maxLines?: number;
    normalBackground?: TimelineCaptionBackground | null;
    opacity?: number;
    pacing?: "auto" | "phrase" | "word";
    padding?: number;
    punctuationMode?: CaptionPunctuationMode;
    reveal?: CaptionReveal;
    rotation?: number;
    shadowStrength?: number;
    stackedActiveOnTop?: boolean | null;
    /** Static emphasis for the existing stacked-row selection behavior. */
    stackedActiveStyle?: Pick<CaptionActiveStyle, "color" | "background">;
    stackedGap?: number | null;
    stackedLineTiltDeg?: {
        active: number;
        normal: number;
    } | null;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeWidth?: number;
    template?: CaptionTemplate | null;
    textShadow?: string;
    textTransform?: "none" | "uppercase";
    token?: CaptionTokenStyle;
    verticalAlign?: "center" | "flex-end" | "flex-start";
    wordGlow?: Record<string, unknown> | null;
    wordsPerPage?: number | null;
}
export interface TimelineCaptionTextStyle {
    backgroundColor?: string;
    color?: string;
    fontFamily?: string;
    fontSizeScale?: number;
    fontStyle?: "italic" | "normal";
    fontWeight?: string;
    strokeColor?: string;
    strokeWidth?: number;
    textDecoration?: "none" | "underline";
    textShadow?: string;
}
export interface TimelineCaptionTextStyleRange {
    emphasis?: boolean;
    endOffset: number;
    id: string;
    lineIndex: number;
    selectedText: string;
    startOffset: number;
    style: TimelineCaptionTextStyle;
}
export interface TimelineCaptionTextStyleSegment {
    endOffset: number;
    startOffset: number;
    style: TimelineCaptionTextStyle;
}
export interface TimelineCaptionToken {
    end: Microseconds;
    highlight: boolean;
    id: string;
    languageCode?: string | null;
    lineIndex: number;
    start: Microseconds;
    text: string;
}
export interface TimelineCaptionLayout {
    height: number;
    left: number;
    opacity?: number;
    rotation?: number;
    top: number;
    width: number;
    zIndex?: number;
}
export interface TimelineCaptionCard {
    cardId: string;
    end: Microseconds;
    id: string;
    layout: TimelineCaptionLayout;
    start: Microseconds;
    style: TimelineCaptionStyle;
    tokens: TimelineCaptionToken[];
    tokenTextStyleSegments?: TimelineCaptionTextStyleSegment[][];
    trackId: string;
}
export interface MemoryCaptionToken {
    displayReplacementHead?: boolean;
    displayReplacementTail?: boolean;
    end: Microseconds;
    hidden?: boolean | null;
    highlight?: boolean;
    id: string;
    languageCode?: string | null;
    lineIndex?: number;
    /** Authored grouping identity, independent of regenerated Card IDs. */
    manualGroupId?: string;
    rawText?: string;
    sourceOccurrenceId?: string;
    sourceTokenIds?: string[] | null;
    start: Microseconds;
    text: string;
    timingSource?: "aligned" | "manual" | "measured";
    translationSource?: TranslationSourceBinding;
}
export interface MemoryCaptionCard {
    detached?: boolean;
    end: Microseconds;
    height?: number;
    hidden?: boolean;
    id: string;
    left?: number;
    locked?: boolean;
    start: Microseconds;
    style?: TimelineCaptionStyle;
    textStyleRanges?: TimelineCaptionTextStyleRange[];
    timingEdited?: boolean;
    tokens: MemoryCaptionToken[];
    top?: number;
    translationSource?: TranslationSourceBinding;
    width?: number;
}
export interface MemoryCaptionTrack {
    cards: MemoryCaptionCard[];
    height?: number;
    id: string;
    languageCode?: string | null;
    left?: number;
    locked?: boolean;
    migrationBaseline?: {
        assetIds: string[];
        inputFingerprint: string;
        requiresRebase?: boolean;
        version: 1;
        wordCount: number;
    };
    name?: string;
    sourceTrackId: string | null;
    style?: TimelineCaptionStyle & {
        preset?: string;
    };
    suppressedTokenIds?: string[];
    top?: number;
    translationAssetIds?: string[];
    visible?: boolean;
    width?: number;
}
export interface MemoryCaptionModel {
    tracks: MemoryCaptionTrack[];
}
export interface MemoryCaptionTrackItem extends MemoryCaptionCard {
    trackId: string;
}
export interface MemoryCaptionTrackRecord extends Omit<MemoryCaptionTrack, "cards"> {
    items: MemoryCaptionTrackItem[];
}
export interface RenderCaptionToken {
    displayReplacementHead?: boolean;
    displayReplacementTail?: boolean;
    end: Microseconds;
    hidden?: boolean | null;
    highlight?: boolean;
    id: string;
    languageCode?: string | null;
    lineIndex?: number;
    rawText?: string;
    sourceTokenIds?: string[] | null;
    start: Microseconds;
    text: string;
    timingSource?: "aligned" | "manual" | "measured";
}
export interface RenderCaptionCard {
    end: Microseconds;
    height?: number;
    hidden?: boolean;
    id: string;
    left?: number;
    start: Microseconds;
    style?: TimelineCaptionStyle;
    textStyleRanges?: TimelineCaptionTextStyleRange[];
    tokens: RenderCaptionToken[];
    top?: number;
    width?: number;
}
export interface RenderCaptionTrack {
    cards: RenderCaptionCard[];
    height?: number;
    id: string;
    languageCode?: string | null;
    left?: number;
    style?: TimelineCaptionStyle & {
        preset?: string;
    };
    top?: number;
    visible?: boolean;
    width?: number;
}
export interface RenderCaptionModel {
    tracks: RenderCaptionTrack[];
}
