import { r as reactExports, j as jsxRuntimeExports } from "./index-B3mT3MQl.js";
import { t as attachWidgetCaptionMask, C as CAPTION_WIDGET_CARD_CSS, v as subscribeWidgetCaptionMgSlots } from "./editor-B6cWT3tK.js";
import { nT as CAPTION_PREVIEW_BACKGROUND_STYLE, k5 as CaptionStylePreview } from "./app-layout-DcAoVnas.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./initial-composer-storage-DVFAyAMx.js";
import "./routing-BzS0upAP.js";
import "./asset-fullscreen-viewer-CggUQjD2.js";
import "./file-copy-progress-BN-9STAb.js";
import "./on-demand-transcription-flag-BDhJ4dZ2.js";
import "./source-version-CSYD67P1.js";
import "./cloud-project-import-Cs8YRQY2.js";
import "./source-manifest-CJklgJ_o.js";
import "./user-library-data-BN0JO3Jm.js";
import "./add-asset-B6RuAua3.js";
import "./edit-page-flag-B0T4ZM72.js";
import "./shortcut-denylist-DU62wi6V.js";
import "./use-project-chats-j_i90bnG.js";
import "./skill-guard-allow-preferences-BZ3x7Ruy.js";
import "./circle-check-jBe9Kk7y.js";
function sameRect(left, right) {
  return Math.abs(left.x - right.x) < 0.5 && Math.abs(left.y - right.y) < 0.5 && Math.abs(left.width - right.width) < 0.5 && Math.abs(left.height - right.height) < 0.5;
}
function sameWidgetCaptionSlots(current, next) {
  return current.length === next.length && current.every((slot, index) => {
    const other = next[index];
    return slot.id === other.id && slot.questionId === other.questionId && slot.viewportWidth === other.viewportWidth && Boolean(slot.hovered) === Boolean(other.hovered) && sameRect(slot, other) && sameRect(slot.clip, other.clip);
  });
}
const WidgetCaptionStylePreview = reactExports.memo(CaptionStylePreview);
function readWidgetCaptionMgSlots(value) {
  if (!Array.isArray(value)) return [];
  const seen = /* @__PURE__ */ new Set();
  return value.slice(0, 64).filter((slot) => {
    if (!isRect(slot) || !isRect(slot.clip) || typeof slot.id !== "string" || typeof slot.questionId !== "string" || slot.viewportWidth !== void 0 && (typeof slot.viewportWidth !== "number" || !Number.isFinite(slot.viewportWidth) || slot.viewportWidth <= 0 || slot.viewportWidth > 1e5) || slot.hovered !== void 0 && typeof slot.hovered !== "boolean" || slot.clip.x < slot.x || slot.clip.y < slot.y || slot.clip.x + slot.clip.width > slot.x + slot.width + 1 || slot.clip.y + slot.clip.height > slot.y + slot.height + 1) return false;
    const key = JSON.stringify([slot.questionId, slot.id]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function WidgetCaptionMgPreviews({
  iframeRef,
  previews,
  resolveLibraryPreview,
  revision
}) {
  const [slots, setSlots] = reactExports.useState([]);
  const [nativeMask, setNativeMask] = reactExports.useState(false);
  reactExports.useEffect(() => {
    setNativeMask(false);
    const iframe = iframeRef.current;
    if (!iframe) return;
    return attachWidgetCaptionMask(iframe, () => setNativeMask(true));
  }, [iframeRef, revision]);
  reactExports.useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({
      css: `<style>${CAPTION_WIDGET_CARD_CSS}</style>`,
      type: "host:injectStyle"
    }, "*");
  }, [iframeRef, revision]);
  reactExports.useEffect(() => {
    setSlots([]);
    const iframe = iframeRef.current;
    if (!iframe) return;
    return subscribeWidgetCaptionMgSlots(iframe, {
      onPointerLeave: () => setSlots((current) => current.some((slot) => slot.hovered) ? current.map((slot) => ({
        ...slot,
        hovered: false
      })) : current),
      onSlots: (value, pointerInside) => {
        const next = readWidgetCaptionMgSlots(value).map((slot) => ({
          ...slot,
          hovered: pointerInside && slot.hovered
        }));
        setSlots((current) => sameWidgetCaptionSlots(current, next) ? current : next);
      }
    });
  }, [iframeRef, revision]);
  const slotKeys = JSON.stringify(slots.map((slot) => [slot.id, slot.questionId]));
  const resolvedPreviews = reactExports.useMemo(() => JSON.parse(slotKeys).flatMap(([id, questionId]) => {
    const preview = previews.find((entry) => entry.id === id && entry.questionId === questionId) ?? resolveLibraryPreview?.(id, questionId);
    return preview ? [preview] : [];
  }), [slotKeys, previews, resolveLibraryPreview]);
  if (!resolvedPreviews.length) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute inset-0", style: {
    ...nativeMask ? CAPTION_PREVIEW_BACKGROUND_STYLE : {},
    contain: "paint",
    containerType: "inline-size",
    isolation: "isolate",
    zIndex: nativeMask ? 0 : void 0
  }, children: slots.map((slot) => {
    const preview = resolvedPreviews.find((entry) => entry.id === slot.id && entry.questionId === slot.questionId);
    return preview ? /* @__PURE__ */ jsxRuntimeExports.jsx(PreviewSlot, { preview, slot }, JSON.stringify([slot.questionId, slot.id])) : null;
  }) });
}
function isRect(value) {
  if (!value || typeof value !== "object") return false;
  const rect = value;
  return [rect.x, rect.y, rect.width, rect.height].every((entry) => typeof entry === "number" && Number.isFinite(entry) && Math.abs(entry) <= 1e5) && rect.width > 0 && rect.height > 0;
}
function PreviewSlot({
  preview,
  slot
}) {
  const ref = reactExports.useRef(null);
  const [visible, setVisible] = reactExports.useState(false);
  const [foreground, setForeground] = reactExports.useState(document.visibilityState === "visible");
  reactExports.useEffect(() => {
    const changed = () => setForeground(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);
  reactExports.useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)));
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const responsiveViewportWidth = typeof CSS !== "undefined" && CSS.supports?.("transform", "scale(calc(1px / 1px))") ? slot.viewportWidth : void 0;
  const length = (pixels) => responsiveViewportWidth ? `${pixels / responsiveViewportWidth * 100}cqw` : pixels;
  const logicalWidth = 1280;
  const scale = responsiveViewportWidth ? `scale(calc(100cqw / ${responsiveViewportWidth * logicalWidth / slot.width}px))` : `scale(${slot.width / logicalWidth})`;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": "true", className: "pointer-events-none absolute overflow-hidden rounded-t [&_[data-caption-style-preview]]:rounded-b-none", "data-widget-caption-mg-host": preview.id, ref, style: {
    contain: "paint",
    height: length(slot.clip.height),
    isolation: "isolate",
    left: length(slot.clip.x),
    top: length(slot.clip.y),
    width: length(slot.clip.width)
  }, children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "absolute", style: {
    "--caption-preview-shade": "transparent",
    "--transparency-checkerboard-base": "transparent",
    "--transparency-checkerboard-tile": "transparent",
    height: logicalWidth * slot.height / slot.width,
    left: length(slot.x - slot.clip.x),
    top: length(slot.y - slot.clip.y),
    transform: scale,
    transformOrigin: "0 0",
    width: logicalWidth
  }, children: visible && foreground && /* @__PURE__ */ jsxRuntimeExports.jsx(WidgetCaptionStylePreview, { ...preview.props }) }) });
}
export {
  WidgetCaptionMgPreviews,
  readWidgetCaptionMgSlots
};
