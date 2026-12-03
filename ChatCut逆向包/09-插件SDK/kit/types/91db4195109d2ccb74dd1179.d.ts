import type { JsonValue } from "./primitives.js";
export type EasingFamily = "quad" | "cubic" | "quart" | "quint" | "sine" | "expo" | "circ" | "back" | "elastic" | "bounce";
export type EasingPreset = "linear" | "ease" | "ease-in" | "ease-out" | "ease-in-out" | `ease-${"in" | "out" | "in-out"}-${EasingFamily}`;
export type CubicBezierEasing = {
    type: "cubic-bezier";
    x1: number;
    x2: number;
    y1: number;
    y2: number;
};
export type KeyframeEasing = EasingPreset | "step" | CubicBezierEasing;
export interface KeyframePoint<T> {
    easing?: KeyframeEasing;
    time: T;
    value: JsonValue;
}
export declare const EASING_FAMILIES: readonly ["quad", "cubic", "quart", "quint", "sine", "expo", "circ", "back", "elastic", "bounce"];
export declare const EASING_PRESETS: readonly EasingPreset[];
export interface KeyframeTrack {
    points: KeyframePoint<number>[];
    timing: "microseconds" | "progress";
}
export interface Animation {
    tracks: Record<string, KeyframeTrack>;
}
