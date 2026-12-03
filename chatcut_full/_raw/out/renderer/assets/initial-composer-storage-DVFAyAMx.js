import { j as jsxRuntimeExports, o as useEditorI18n, i as i18n, d_ as Link, gH as object, gF as _enum, gG as literal, gE as array, gI as number, gC as string } from "./index-B3mT3MQl.js";
import { L as Logo, a as LanguageMenu } from "./links-oebO_N5l.js";
import { l as localizeExternalUrl } from "./routing-BzS0upAP.js";
import { hf as sanitizeChatReferencesForStorage } from "./app-layout-DcAoVnas.js";
import { aj as SEEDANCE25_OUTPUT_FORMATS, W as VIDEO_GENERATION_MODELS, ba as SEEDANCE2_MIN_DURATION_SECONDS, aQ as SEEDANCE25_MAX_DURATION_SECONDS, al as SEEDANCE2_FIXED_ASPECT_RATIOS } from "./scheduled-tasks-page-B_ZEp2Xx.js";
function MarqueeFrame({
  children,
  maxWidth = "sm"
}) {
  const widthClass = maxWidth === "md" ? "max-w-md" : "max-w-sm";
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("main", { className: "bg-background relative isolate flex min-h-screen flex-col overflow-hidden", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(AmbientBackdrop, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("header", { className: "relative z-10 flex items-center justify-between px-10 py-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Logo, { variant: "mini" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(LanguageMenu, {})
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("section", { className: "relative z-10 flex flex-1 flex-col items-center justify-center px-4 pb-10", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: `animate-in fade-in slide-in-from-bottom-2 w-full duration-500 ease-out ${widthClass}`, children }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(FineFooter, {})
  ] });
}
function MarqueePanel({
  body,
  eyebrow,
  headline
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center text-center", children: [
    eyebrow ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-label mb-3 font-medium", children: eyebrow }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": true, className: "bg-primary mb-5 h-px w-8 rounded-full opacity-90" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "font-display text-text-primary text-ui-display", children: headline }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-tertiary text-ui-control mt-4 max-w-[22rem]", children: body })
  ] });
}
function AmbientBackdrop() {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": true, className: "pointer-events-none absolute inset-0 -z-10", style: {
      background: "radial-gradient(ellipse 90% 55% at 50% 100%, oklch(0.78 0.137 79.1 / 0.06) 0%, transparent 60%), radial-gradient(ellipse 60% 40% at 50% 0%, oklch(1 0 0 / 0.025) 0%, transparent 60%)"
    } }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": true, className: "pointer-events-none absolute inset-0 -z-10", style: {
      background: "radial-gradient(ellipse 80% 80% at 50% 50%, transparent 55%, oklch(0 0 0 / 0.18) 100%)"
    } })
  ] });
}
function FineFooter() {
  const {
    locale
  } = useEditorI18n();
  const landingUrl = "https://chatcut.io";
  return /* @__PURE__ */ jsxRuntimeExports.jsx("footer", { className: "relative z-10 px-10 pt-2 pb-7 text-center", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-quaternary text-ui-label", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "opacity-90", children: i18n._(
      /*i18n*/
      {
        id: "EOSOae"
      }
    ) }),
    " ",
    /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { className: "text-text-tertiary hover:text-text-primary underline-offset-[3px] transition-colors duration-150 hover:underline", to: localizeExternalUrl(landingUrl, "/terms", locale), children: i18n._(
      /*i18n*/
      {
        id: "CQGeGr"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "text-text-quaternary mx-2 opacity-60", children: "·" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Link, { className: "text-text-tertiary hover:text-text-primary underline-offset-[3px] transition-colors duration-150 hover:underline", to: localizeExternalUrl(landingUrl, "/privacy", locale), children: i18n._(
      /*i18n*/
      {
        id: "LcET2C"
      }
    ) })
  ] }) });
}
const INITIAL_VIDEO_GEN_STORAGE_KEY_PREFIX = "chatcut-initial-videogen-";
const initialAssetSchema = object({
  assetId: string().min(1),
  filename: string(),
  size: number().nonnegative(),
  type: string()
});
const videoGenerationTaskModes = ["edit", "extend", "generate"];
const videoGenDraftIntentSchema = object({
  aspectRatio: _enum(SEEDANCE2_FIXED_ASPECT_RATIOS).optional(),
  draftId: string().min(1),
  duration: number().int().min(SEEDANCE2_MIN_DURATION_SECONDS).max(SEEDANCE25_MAX_DURATION_SECONDS).optional(),
  firstFrameAsset: initialAssetSchema.optional(),
  lastFrameAsset: initialAssetSchema.optional(),
  model: _enum(VIDEO_GENERATION_MODELS).optional(),
  outputFormat: _enum(SEEDANCE25_OUTPUT_FORMATS).optional(),
  prompt: string().optional(),
  referenceFiles: array(object({
    asset: initialAssetSchema.optional(),
    duration: number().optional(),
    mediaType: _enum(["audio", "image", "video"])
  })).optional(),
  referenceMode: _enum(["frames", "references"]).optional(),
  scenarioId: literal("video-gen"),
  source: _enum(["editor", "homepage"]),
  taskMode: _enum(videoGenerationTaskModes).optional()
});
function parseVideoGenDraftIntent$1(stored) {
  if (!stored) return null;
  try {
    const result = videoGenDraftIntentSchema.safeParse(JSON.parse(stored));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
function parseVideoGenDraftIntent(stored) {
  return parseVideoGenDraftIntent$1(stored);
}
const INITIAL_PROMPT_STORAGE_KEY_PREFIX = "chatcut-initial-prompt-";
const INITIAL_PROMPT_REFS_STORAGE_KEY_PREFIX = "chatcut-initial-prompt-refs-";
const INITIAL_SCENARIO_STORAGE_KEY_PREFIX = "chatcut-initial-scenario-";
const INITIAL_PRESET_REFS_STORAGE_KEY_PREFIX = "chatcut-initial-preset-refs-";
function clearStoredInitialComposerState(projectId) {
  clearStoredInitialPromptState(projectId);
  clearStoredInitialVideoGenDraft(projectId);
  clearStoredInitialPresetContext(projectId);
}
function clearStoredInitialPresetContext(projectId) {
  sessionStorage.removeItem(`${INITIAL_PRESET_REFS_STORAGE_KEY_PREFIX}${projectId}`);
}
function clearStoredInitialPrompt(projectId) {
  sessionStorage.removeItem(getInitialPromptStorageKey(projectId));
}
function clearStoredInitialPromptState(projectId) {
  clearStoredInitialPrompt(projectId);
  clearStoredInitialScenario(projectId);
}
function clearStoredInitialScenario(projectId) {
  sessionStorage.removeItem(getInitialScenarioStorageKey(projectId));
}
function clearStoredInitialVideoGenDraft(projectId) {
  sessionStorage.removeItem(getInitialVideoGenStorageKey(projectId));
}
function getInitialPromptStorageKey(projectId) {
  return `${INITIAL_PROMPT_STORAGE_KEY_PREFIX}${projectId}`;
}
function getInitialScenarioStorageKey(projectId) {
  return `${INITIAL_SCENARIO_STORAGE_KEY_PREFIX}${projectId}`;
}
function getInitialVideoGenStorageKey(projectId) {
  return `${INITIAL_VIDEO_GEN_STORAGE_KEY_PREFIX}${projectId}`;
}
function getStoredInitialPresetContext(projectId) {
  const raw = sessionStorage.getItem(`${INITIAL_PRESET_REFS_STORAGE_KEY_PREFIX}${projectId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
function getStoredInitialPrompt(projectId) {
  return sessionStorage.getItem(getInitialPromptStorageKey(projectId));
}
function getStoredInitialPromptRefs(projectId) {
  const raw = sessionStorage.getItem(`${INITIAL_PROMPT_REFS_STORAGE_KEY_PREFIX}${projectId}`);
  if (!raw) return null;
  try {
    return sanitizeChatReferencesForStorage(JSON.parse(raw));
  } catch {
    return null;
  }
}
function getStoredInitialScenario(projectId) {
  return sessionStorage.getItem(getInitialScenarioStorageKey(projectId));
}
function getStoredInitialVideoGenDraft(projectId) {
  return parseVideoGenDraftIntent(sessionStorage.getItem(getInitialVideoGenStorageKey(projectId)));
}
function setStoredInitialPrompt(projectId, prompt) {
  sessionStorage.setItem(getInitialPromptStorageKey(projectId), prompt);
}
function setStoredInitialPromptRefs(projectId, refs) {
  sessionStorage.setItem(`${INITIAL_PROMPT_REFS_STORAGE_KEY_PREFIX}${projectId}`, JSON.stringify(sanitizeChatReferencesForStorage(refs)));
}
export {
  MarqueeFrame as M,
  MarqueePanel as a,
  getStoredInitialPresetContext as b,
  getStoredInitialPromptRefs as c,
  getStoredInitialVideoGenDraft as d,
  getStoredInitialPrompt as e,
  clearStoredInitialPromptState as f,
  getStoredInitialScenario as g,
  clearStoredInitialComposerState as h,
  setStoredInitialPromptRefs as i,
  setStoredInitialPrompt as s
};
