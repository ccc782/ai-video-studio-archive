import { uiMetrics } from "@chatcut/design-system/metrics";
/** Semantic roles shared with DOM controls. Values resolve in the mounted view. */
export declare const UI_THEME_COLORS: {
    readonly background: "--background";
    readonly border: "--border";
    readonly destructive: "--destructive";
    readonly divider: "--divider";
    readonly foreground: "--foreground";
    readonly primary: "--primary";
    readonly primaryForeground: "--primary-foreground";
    readonly success: "--success";
    readonly surfaceBase: "--surface-base";
    readonly surfaceDefault: "--surface-default";
    readonly surfaceOverlay: "--surface-overlay";
    readonly surfaceRaised: "--surface-raised";
    readonly textSecondary: "--text-secondary";
    readonly textTertiary: "--text-tertiary";
    readonly warning: "--warning";
};
export type UiThemeSnapshot = Readonly<{
    /** Browser-resolved CSS colors accepted by CanvasRenderingContext2D.fillStyle. */
    colors: Readonly<Record<keyof typeof UI_THEME_COLORS, string>>;
    /** CSS font shorthand, using the inherited family and shared UI size roles. */
    fonts: Readonly<Record<keyof typeof uiMetrics.font, string>>;
}>;
/** Subscribe after mounting, paint once yourself, and stop on view cleanup.
 * Coalesces theme changes before paint. CSSOM writers signal through the host's
 * data-custom-appearance revision. Stylesheet loads/edits and web fonts also repaint.
 */
export declare function observeThemeChanges(element: HTMLElement, refresh: () => void): () => void;
/** Read after mounting. CSS remains the theme authority, including user overrides. */
export declare function readUiTheme(element: HTMLElement): UiThemeSnapshot;
