import { uiMetrics } from "@chatcut/design-system/metrics";

/** Semantic roles shared with DOM controls. Values resolve in the mounted view. */
export const UI_THEME_COLORS = {
  background: "--background",
  border: "--border",
  destructive: "--destructive",
  divider: "--divider",
  foreground: "--foreground",
  primary: "--primary",
  primaryForeground: "--primary-foreground",
  success: "--success",
  surfaceBase: "--surface-base",
  surfaceDefault: "--surface-default",
  surfaceOverlay: "--surface-overlay",
  surfaceRaised: "--surface-raised",
  textSecondary: "--text-secondary",
  textTertiary: "--text-tertiary",
  warning: "--warning",
} as const;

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
export function observeThemeChanges(
  element: HTMLElement,
  refresh: () => void,
): () => void {
  const doc = element.ownerDocument;
  const view = doc.defaultView!;
  let frame: number | undefined;
  const schedule = () => {
    frame ??= view.requestAnimationFrame(() => {
      frame = undefined;
      refresh();
    });
  };
  const observer = new view.MutationObserver(schedule);
  for (
    let scope: HTMLElement | null = element;
    scope;
    scope = scope.parentElement
  )
    observer.observe(scope, {
      attributeFilter: [
        "class",
        "style",
        "data-chatcut-skin",
        "data-custom-appearance",
      ],
      attributes: true,
    });
  observer.observe(doc.head, {
    attributeFilter: ["href", "media", "disabled"],
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });
  doc.head.addEventListener("load", schedule, true);
  doc.fonts?.addEventListener("loadingdone", schedule);
  view.addEventListener("resize", schedule);
  const media = view.matchMedia
    ? [
        "(prefers-color-scheme: dark)",
        "(prefers-contrast: more)",
        "(prefers-contrast: less)",
        "(prefers-contrast: custom)",
        "(forced-colors: active)",
      ].map((query) => view.matchMedia(query))
    : [];
  for (const query of media) query.addEventListener("change", schedule);
  const sizeObserver = view.ResizeObserver
    ? new view.ResizeObserver(schedule)
    : null;
  sizeObserver?.observe(element);
  return () => {
    observer.disconnect();
    sizeObserver?.disconnect();
    doc.head.removeEventListener("load", schedule, true);
    doc.fonts?.removeEventListener("loadingdone", schedule);
    view.removeEventListener("resize", schedule);
    for (const query of media) query.removeEventListener("change", schedule);
    if (frame !== undefined) view.cancelAnimationFrame(frame);
  };
}

/** Read after mounting. CSS remains the theme authority, including user overrides. */
export function readUiTheme(element: HTMLElement): UiThemeSnapshot {
  const doc = element.ownerDocument;
  const view = doc.defaultView!;
  const probe = doc.createElement("span");
  // Exclude host element selectors and keep the measurement out of layout.
  probe.style.cssText =
    "all: initial; position: absolute; visibility: hidden; pointer-events: none; font-family: inherit;";
  element.appendChild(probe);
  try {
    const colors = {} as Record<keyof typeof UI_THEME_COLORS, string>;
    for (const role of Object.keys(
      UI_THEME_COLORS,
    ) as (keyof typeof colors)[]) {
      probe.style.color = `var(${UI_THEME_COLORS[role]})`;
      colors[role] = view.getComputedStyle(probe).color;
    }
    const fonts = {} as Record<keyof typeof uiMetrics.font, string>;
    for (const role of Object.keys(uiMetrics.font) as (keyof typeof fonts)[]) {
      probe.style.fontSize = `var(--ui-font-${role}, ${uiMetrics.font[role]}px)`;
      const style = view.getComputedStyle(probe);
      fonts[role] = `${style.fontSize} ${style.fontFamily}`;
    }
    return Object.freeze({
      colors: Object.freeze(colors),
      fonts: Object.freeze(fonts),
    });
  } finally {
    probe.remove();
  }
}
