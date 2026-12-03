import type { Microseconds, FluxError } from "./primitives.js";
import type { MotionGraphicObjectProperties, MotionGraphicSceneNode, MotionGraphicSceneProperties } from "./motion-graphics.js";
export type CaptionTextHitTestRequest = {
    itemId: string;
    x: number;
    y: number;
};
export type CaptionTextHitTestResult = {
    offset: number;
    ok: true;
} | {
    error: FluxError;
    ok: false;
};
export type MotionGraphicElementHitTestRequest = {
    address?: string;
    /** False picks the DOM canvas element without entering its renderer. */
    canvasContent?: boolean;
    /** Resolve an addressed DOM canvas to its renderer editing space. */
    enterCanvas?: boolean;
    /** Include the current DOM hierarchy for the HTML editing space. */
    includeDomTree?: boolean;
    itemId: string;
    sourceVersion?: string;
    x: number;
    y: number;
};
export type PresentedGeometryPoint = {
    x: number;
    y: number;
};
export type PresentedGeometryQuad = [
    PresentedGeometryPoint,
    PresentedGeometryPoint,
    PresentedGeometryPoint,
    PresentedGeometryPoint
];
export type PresentedGeometryTarget = {
    itemId: string;
    kind: "item";
} | {
    cardId: string;
    itemId: string;
    kind: "caption-card";
    trackId: string;
} | {
    address: string;
    itemId: string;
    kind: "motion-graphic-element";
    sourceVersion: string;
};
export type PresentedGeometry = {
    objectProperties?: MotionGraphicObjectProperties;
    quad: PresentedGeometryQuad;
    sceneProperties?: MotionGraphicSceneProperties;
    target: PresentedGeometryTarget;
};
export type SceneElementMetadata = {
    address: string;
    domNodes?: MotionGraphicSceneNode[];
    elementKind: SceneElementKind;
    objectProperties?: MotionGraphicObjectProperties;
    quad: PresentedGeometryQuad;
    sceneProperties?: MotionGraphicSceneProperties;
    sourceVersion: string;
    styleProperties: HtmlElementStyleProperties;
    text?: string;
    textOffset?: number;
};
export type MotionGraphicElementMetadata = SceneElementMetadata & {
    itemId: string;
};
export type PixelEffectElementMetadata = SceneElementMetadata & {
    effectId: string;
    /** Logical viewport used by computed CSS styles and persisted element transforms. */
    viewport: {
        height: number;
        width: number;
    };
};
/** Point and returned quad use normalized effect viewport coordinates. */
export type PixelEffectElementHitTestRequest = {
    address?: string;
    effectId: string;
    sourceVersion?: string;
    x: number;
    y: number;
};
export type PixelEffectElementHitTestResult = (PixelEffectElementMetadata & {
    ok: true;
}) | {
    error: FluxError;
    ok: false;
};
export type SceneElementKind = "html" | "html-text" | "svg-graphics" | "svg-text" | "canvas-object" | "canvas-scene";
export type HtmlStyleProperty = "backgroundColor" | "color" | "fill" | "fontFamily" | "fontSize" | "fontWeight" | "letterSpacing" | "lineHeight" | "opacity" | "stroke" | "strokeWidth" | "textAlign";
export type HtmlElementStyleProperties = {
    computed: Partial<Record<HtmlStyleProperty, string>>;
    supported: HtmlStyleProperty[];
};
export type MotionGraphicElementHitTestResult = (MotionGraphicElementMetadata & {
    ok: true;
}) | {
    error: FluxError;
    ok: false;
};
export type CaptionBoundsResult = {
    bounds: Array<{
        cardId: string;
        height: number;
        itemId: string;
        left: number;
        top: number;
        trackId: string;
        width: number;
    }>;
    ok: true;
} | {
    error: FluxError;
    ok: false;
};
export type PresentationColorSpace = "srgb" | "rec2100-pq" | "rec2100-hlg" | "scrgb-linear-80-nits" | "linear-hdr" | "srgb-hdr";
type PresentationSurfaceFormat = {
    colorSpace: PresentationColorSpace;
    pixelFormat: "bgra8-unorm" | "rgbaf16";
};
export type CpuPresentationImage = {
    alphaType: "premultiplied";
    colorSpace: "srgb";
    kind: "cpu-pixels";
    pixelFormat: "bgra8-unorm";
    pixels: Uint8Array;
    strideBytes: number;
};
export type PresentationImage = {
    colorSpace: PresentationColorSpace;
    kind: "shared-image";
    pixelFormat: "bgra8-unorm" | "rgbaf16";
} | (PresentationSurfaceFormat & {
    id: number;
    kind: "iosurface";
}) | (PresentationSurfaceFormat & {
    handle: string;
    kind: "dxgi";
    sourceProcessId: number;
}) | CpuPresentationImage;
export interface PresentationFrame {
    /** Increases for new output frames within a presenter; pair with generation for deduplication and release. */
    frameId: number;
    height: number;
    image: PresentationImage;
    /** Advances on session replacement or presenter flush, invalidating queued frames from older generations. */
    presentationGeneration: number;
    /** Allocated for exact presentation work (such as seek or scrub settlement); matching target presentation completes the host's presentation wait. */
    presentationRequestId?: number;
    presentedGeometries?: PresentedGeometry[];
    /** Root timeline position, not wall-clock time; repeated renders may share a timestamp. */
    timestamp: Microseconds;
    /** Model update progress included in this frame; edit visibility waits for a drawn frame at or above the required watermark. */
    watermark: number;
    width: number;
}
export type PresentationOutputResult = {
    ok: true;
} | {
    cause?: FluxError;
    error: FluxError;
    ok: false;
};
export type PresentationFrameResult = {
    frame: PresentationFrame;
    ok: true;
} | {
    error: FluxError;
    ok: false;
    presentationGeneration: number;
    status: "invalid-frame" | "not-ready" | "session-unavailable" | "unsupported";
};
export interface PresentationFrameReadyEvent {
    frame: PresentationFrame;
    sessionId: number;
}
export {};
