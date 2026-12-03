import { eC as create, i as i18n, e as useLingui, r as reactExports, e3 as observeLoading, j as jsxRuntimeExports, qX as ChatCutLogo, B as Button, n as cn } from "./index-B3mT3MQl.js";
import { A as AuthShell } from "./links-oebO_N5l.js";
const useProjectTransitionStore = create((set) => ({
  hide: () => set({
    targetProjectId: null,
    visible: false
  }),
  show: (targetProjectId) => set({
    targetProjectId: targetProjectId ?? null,
    visible: true
  }),
  targetProjectId: null,
  visible: false
}));
const HISTORY_ENTRY_LABELS = {
  "add-asset": (
    /*i18n*/
    {
      id: "history.entry.addAsset"
    }
  ),
  "add-effect": (
    /*i18n*/
    {
      id: "history.entry.addEffect"
    }
  ),
  "add-transition": (
    /*i18n*/
    {
      id: "history.entry.addTransition"
    }
  ),
  "change-fade": (
    /*i18n*/
    {
      id: "history.entry.changeFade"
    }
  ),
  "change-speed": (
    /*i18n*/
    {
      id: "history.entry.changeSpeed"
    }
  ),
  "reverse-clips": (
    /*i18n*/
    {
      id: "history.entry.reverseClips"
    }
  ),
  "change-volume": (
    /*i18n*/
    {
      id: "history.entry.changeVolume"
    }
  ),
  "delete-asset": (
    /*i18n*/
    {
      id: "history.entry.deleteAsset"
    }
  ),
  "delete-clip": (
    /*i18n*/
    {
      id: "history.entry.deleteClip"
    }
  ),
  "delete-effect": (
    /*i18n*/
    {
      id: "history.entry.deleteEffect"
    }
  ),
  "delete-track": (
    /*i18n*/
    {
      id: "history.entry.deleteTrack"
    }
  ),
  "delete-transition": (
    /*i18n*/
    {
      id: "history.entry.deleteTransition"
    }
  ),
  "edit-captions": (
    /*i18n*/
    {
      id: "history.entry.editCaptions"
    }
  ),
  "edit-clip": (
    /*i18n*/
    {
      id: "history.entry.editClip"
    }
  ),
  "edit-production": (
    /*i18n*/
    {
      id: "history.entry.editProduction"
    }
  ),
  "edit-effect": (
    /*i18n*/
    {
      id: "history.entry.editEffect"
    }
  ),
  "edit-markers": (
    /*i18n*/
    {
      id: "history.entry.editMarkers"
    }
  ),
  "edit-media-pool": (
    /*i18n*/
    {
      id: "history.entry.editMediaPool"
    }
  ),
  "edit-text": (
    /*i18n*/
    {
      id: "history.entry.editText"
    }
  ),
  "edit-timeline": (
    /*i18n*/
    {
      id: "history.entry.editTimeline"
    }
  ),
  "edit-track": (
    /*i18n*/
    {
      id: "history.entry.editTrack"
    }
  ),
  "edit-transcript": (
    /*i18n*/
    {
      id: "history.entry.editTranscript"
    }
  ),
  "edit-transition": (
    /*i18n*/
    {
      id: "history.entry.editTransition"
    }
  ),
  "external-change": (
    /*i18n*/
    {
      id: "history.entry.externalChange"
    }
  ),
  "hide-track": (
    /*i18n*/
    {
      id: "history.entry.hideTrack"
    }
  ),
  "insert-clip": (
    /*i18n*/
    {
      id: "history.entry.insertClip"
    }
  ),
  "insert-track": (
    /*i18n*/
    {
      id: "history.entry.insertTrack"
    }
  ),
  "lock-track": (
    /*i18n*/
    {
      id: "history.entry.lockTrack"
    }
  ),
  "link-clips": (
    /*i18n*/
    {
      id: "history.entry.linkClips"
    }
  ),
  "unlink-clips": (
    /*i18n*/
    {
      id: "history.entry.unlinkClips"
    }
  ),
  "move-clip": (
    /*i18n*/
    {
      id: "history.entry.moveClip"
    }
  ),
  "mute-track": (
    /*i18n*/
    {
      id: "history.entry.muteTrack"
    }
  ),
  "organize-media": (
    /*i18n*/
    {
      id: "history.entry.organizeMedia"
    }
  ),
  "rename-asset": (
    /*i18n*/
    {
      id: "history.entry.renameAsset"
    }
  ),
  "rename-timeline": (
    /*i18n*/
    {
      id: "history.entry.renameTimeline"
    }
  ),
  "rename-track": (
    /*i18n*/
    {
      id: "history.entry.renameTrack"
    }
  ),
  "resize-clip": (
    /*i18n*/
    {
      id: "history.entry.resizeClip"
    }
  ),
  // Named as the Version history menu names it, so the row and the menu that
  // made it read as one action.
  "restore-version": (
    /*i18n*/
    {
      id: "history.entry.restoreVersion"
    }
  ),
  "show-track": (
    /*i18n*/
    {
      id: "history.entry.showTrack"
    }
  ),
  "timeline-settings": (
    /*i18n*/
    {
      id: "history.entry.timelineSettings"
    }
  ),
  "transform-clip": (
    /*i18n*/
    {
      id: "history.entry.transformClip"
    }
  ),
  "unlock-track": (
    /*i18n*/
    {
      id: "history.entry.unlockTrack"
    }
  ),
  "unmute-track": (
    /*i18n*/
    {
      id: "history.entry.unmuteTrack"
    }
  )
};
const HISTORY_BASELINE_LABEL = (
  /*i18n*/
  {
    id: "history.entry.original"
  }
);
function getAgentToolLabel(name, state) {
  switch (name) {
    case "Bash":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "RiQMUh"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "ABPj-O"
        }
      );
    case "Edit":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "gGx5tM"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "MRZxAn"
        }
      );
    case "Glob":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "VMTOQ-"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "8AC-e3"
        }
      );
    case "Grep":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "WRNXKp"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "Lv5YgE"
        }
      );
    case "NotebookEdit":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "Vp9oG0"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "BKbO3i"
        }
      );
    case "Read":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "L7svJg"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "cQlPDN"
        }
      );
    case "Skill":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "yQE2r9"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "8gLH3_"
        }
      );
    case "Task":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "yQE2r9"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "8gLH3_"
        }
      );
    case "TaskOutput":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "2pkdJj"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "OTsH3c"
        }
      );
    case "WebFetch":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "Wgmlsw"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "NiywQA"
        }
      );
    case "WebSearch":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "AyoeWR"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "iOkPjn"
        }
      );
    case "Write":
      return state === "active" ? i18n._(
        /*i18n*/
        {
          id: "4kJRen"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "WUnkNe"
        }
      );
    default: {
      if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(name)) {
        const words = name.replaceAll("_", " ");
        return words.charAt(0).toUpperCase() + words.slice(1);
      }
      return name;
    }
  }
}
function getEditorSyncTimeoutMessages() {
  return {
    body: i18n._(
      /*i18n*/
      {
        id: "9yuUOG"
      }
    ),
    refreshCta: i18n._(
      /*i18n*/
      {
        id: "C6f2hU"
      }
    ),
    title: i18n._(
      /*i18n*/
      {
        id: "wx1AVX"
      }
    )
  };
}
function getHistoryBaselineLabel() {
  return i18n._(HISTORY_BASELINE_LABEL);
}
function getHistoryEntryLabel(descriptor) {
  return i18n._(HISTORY_ENTRY_LABELS[descriptor.kind]);
}
function getHistoryStepLabel(descriptor) {
  const label = getHistoryEntryLabel(descriptor);
  return descriptor.count > 1 ? `${label} ×${descriptor.count}` : label;
}
function getPanelLabel(id) {
  switch (id) {
    case "ad-reference":
      return i18n._(
        /*i18n*/
        {
          id: "kAbeSj"
        }
      );
    case "ai":
      return i18n._(
        /*i18n*/
        {
          id: "jsQZMk"
        }
      );
    case "assets":
      return i18n._(
        /*i18n*/
        {
          id: "Gjj_Xt"
        }
      );
    case "canvas":
      return i18n._(
        /*i18n*/
        {
          id: "M_TIv1"
        }
      );
    case "history":
      return i18n._(
        /*i18n*/
        {
          id: "0qvQpx"
        }
      );
    case "inspector":
      return i18n._(
        /*i18n*/
        {
          id: "9Qtk7A"
        }
      );
    case "library":
      return i18n._(
        /*i18n*/
        {
          id: "QLdgcw"
        }
      );
    case "screenplay":
      return i18n._(
        /*i18n*/
        {
          id: "H7aclt"
        }
      );
    case "plugins":
      return i18n._(
        /*i18n*/
        {
          id: "ohUJJM"
        }
      );
    case "timeline":
      return i18n._(
        /*i18n*/
        {
          id: "cklVjM"
        }
      );
    case "transcript":
      return i18n._(
        /*i18n*/
        {
          id: "DDziIo"
        }
      );
  }
}
function getPanelLabels() {
  return {
    "ad-reference": getPanelLabel("ad-reference"),
    ai: getPanelLabel("ai"),
    assets: getPanelLabel("assets"),
    canvas: getPanelLabel("canvas"),
    history: getPanelLabel("history"),
    inspector: getPanelLabel("inspector"),
    library: getPanelLabel("library"),
    plugins: getPanelLabel("plugins"),
    screenplay: getPanelLabel("screenplay"),
    timeline: getPanelLabel("timeline"),
    transcript: getPanelLabel("transcript")
  };
}
function getTemplateCategoryLabel(category) {
  switch (category) {
    case "call-to-action":
      return i18n._(
        /*i18n*/
        {
          id: "kYmrP1"
        }
      );
    case "data-visualization":
      return i18n._(
        /*i18n*/
        {
          id: "cbQMOY"
        }
      );
    case "infographics":
      return i18n._(
        /*i18n*/
        {
          id: "RO7y9L"
        }
      );
    case "lower-thirds":
      return i18n._(
        /*i18n*/
        {
          id: "N8ksZF"
        }
      );
    case "quote-cards":
      return i18n._(
        /*i18n*/
        {
          id: "i_JEi_"
        }
      );
    case "social-ui":
      return i18n._(
        /*i18n*/
        {
          id: "9K8V9a"
        }
      );
    case "talking-head-overlays":
      return i18n._(
        /*i18n*/
        {
          id: "x7zLly"
        }
      );
    case "text-effects":
      return i18n._(
        /*i18n*/
        {
          id: "YjmGMt"
        }
      );
    case "title-cards":
      return i18n._(
        /*i18n*/
        {
          id: "sslB21"
        }
      );
    default:
      return category.replace(/-/g, " ");
  }
}
function getTimelineEngineMessages() {
  return {
    captions: i18n._(
      /*i18n*/
      {
        id: "L9VfCa"
      }
    ),
    captionStyle: i18n._(
      /*i18n*/
      {
        id: "XzPnJw"
      }
    ),
    clipSyncOffset: (timecode) => i18n._(
      /*i18n*/
      {
        id: "-4yaUX",
        values: {
          timecode
        }
      }
    ),
    clickToRelink: i18n._(
      /*i18n*/
      {
        id: "-ZJccD"
      }
    ),
    crossFade: i18n._(
      /*i18n*/
      {
        id: "9Jv3UA"
      }
    ),
    crossFadeZeroDb: i18n._(
      /*i18n*/
      {
        id: "o_tESh"
      }
    ),
    deleteTrack: i18n._(
      /*i18n*/
      {
        id: "0mPUcN"
      }
    ),
    doubleClickToReset: i18n._(
      /*i18n*/
      {
        id: "8UFJ78"
      }
    ),
    editCurves: i18n._(
      /*i18n*/
      {
        id: "BvCsD5"
      }
    ),
    editInInspector: i18n._(
      /*i18n*/
      {
        id: "jA5QgN"
      }
    ),
    effectDropTargetOne: i18n._(
      /*i18n*/
      {
        id: "2m_sk_"
      }
    ),
    effectDropTargetOther: (count) => i18n._(
      /*i18n*/
      {
        id: "2Di0Xl",
        values: {
          count
        }
      }
    ),
    fadeIn: i18n._(
      /*i18n*/
      {
        id: "7tr6TS"
      }
    ),
    fadeOut: i18n._(
      /*i18n*/
      {
        id: "5c4fIX"
      }
    ),
    fileMissing: i18n._(
      /*i18n*/
      {
        id: "BYGe54"
      }
    ),
    fileNeedsAccess: i18n._(
      /*i18n*/
      {
        id: "gAgQa_"
      }
    ),
    fileUnavailable: i18n._(
      /*i18n*/
      {
        id: "bks_Jy"
      }
    ),
    goToKeyframe: i18n._(
      /*i18n*/
      {
        id: "tv8wuF"
      }
    ),
    hideCaptions: i18n._(
      /*i18n*/
      {
        id: "ZM37P1"
      }
    ),
    hideFxLanes: i18n._(
      /*i18n*/
      {
        id: "16XpEY"
      }
    ),
    fxMediumAudio: i18n._(
      /*i18n*/
      {
        id: "_rTz0M"
      }
    ),
    fxMediumVideo: i18n._(
      /*i18n*/
      {
        id: "vSJd18"
      }
    ),
    hideKeyframes: i18n._(
      /*i18n*/
      {
        id: "p7yBby"
      }
    ),
    hideTrack: i18n._(
      /*i18n*/
      {
        id: "JyoHUq"
      }
    ),
    lockTrack: i18n._(
      /*i18n*/
      {
        id: "1rLCJy"
      }
    ),
    motionGraphic: i18n._(
      /*i18n*/
      {
        id: "w9OmEl"
      }
    ),
    enableAutoSelect: i18n._(
      /*i18n*/
      {
        id: "ua0V4K"
      }
    ),
    disableAutoSelect: i18n._(
      /*i18n*/
      {
        id: "dWx6K_"
      }
    ),
    muteTrack: i18n._(
      /*i18n*/
      {
        id: "lGnHsd"
      }
    ),
    soloTrack: i18n._(
      /*i18n*/
      {
        id: "BmdeDe"
      }
    ),
    unsoloTrack: i18n._(
      /*i18n*/
      {
        id: "P-fNCX"
      }
    ),
    effectAwaitingSelection: i18n._(
      /*i18n*/
      {
        id: "jRwXC8"
      }
    ),
    effectModelDownloading: i18n._(
      /*i18n*/
      {
        id: "MC8Tu8"
      }
    ),
    effectModelDownloadingProgress: (percent) => i18n._(
      /*i18n*/
      {
        id: "9393Lc",
        values: {
          percent
        }
      }
    ),
    effectProcessing: i18n._(
      /*i18n*/
      {
        id: "CRDrF5"
      }
    ),
    effectProcessingProgress: (percent) => i18n._(
      /*i18n*/
      {
        id: "M6cG1B",
        values: {
          percent
        }
      }
    ),
    frameInterpolation: i18n._(
      /*i18n*/
      {
        id: "W5b32w"
      }
    ),
    stabilization: i18n._(
      /*i18n*/
      {
        id: "EFkBCw"
      }
    ),
    effectComplete: i18n._(
      /*i18n*/
      {
        id: "qqWcBV"
      }
    ),
    effectFailed: i18n._(
      /*i18n*/
      {
        id: "7Bj3x9"
      }
    ),
    effectCanceled: i18n._(
      /*i18n*/
      {
        id: "GGWsTU"
      }
    ),
    removeEmptyTracks: i18n._(
      /*i18n*/
      {
        id: "ge9cgL"
      }
    ),
    roleGlyphAnchorTooltip: i18n._(
      /*i18n*/
      {
        id: "a-s0Cc"
      }
    ),
    roleGlyphFollowerTooltip: i18n._(
      /*i18n*/
      {
        id: "E8SE7i"
      }
    ),
    roleGlyphOffTooltip: i18n._(
      /*i18n*/
      {
        id: "5HsuxW"
      }
    ),
    showCaptions: i18n._(
      /*i18n*/
      {
        id: "C1asHE"
      }
    ),
    showFxLanes: i18n._(
      /*i18n*/
      {
        id: "wRFoiN"
      }
    ),
    showKeyframes: i18n._(
      /*i18n*/
      {
        id: "QLV39h"
      }
    ),
    showTrack: i18n._(
      /*i18n*/
      {
        id: "3ILguS"
      }
    ),
    trackNameAudio: (index) => i18n._(
      /*i18n*/
      {
        id: "WcTKof",
        values: {
          index
        }
      }
    ),
    trackNameVideo: (index) => i18n._(
      /*i18n*/
      {
        id: "we679Z",
        values: {
          index
        }
      }
    ),
    transition: i18n._(
      /*i18n*/
      {
        id: "De8Y1t"
      }
    ),
    transitionDuration: (name, frames) => i18n._(
      /*i18n*/
      {
        id: "qCIP2N",
        values: {
          name,
          frames
        }
      }
    ),
    transitionResizeDuration: (name, frames) => i18n._(
      /*i18n*/
      {
        id: "3q2py4",
        values: {
          name,
          frames
        }
      }
    ),
    unlockTrack: i18n._(
      /*i18n*/
      {
        id: "17xIdc"
      }
    ),
    unmuteTrack: i18n._(
      /*i18n*/
      {
        id: "1TF07m"
      }
    )
  };
}
function LoadingSurface({
  className,
  onTimeout,
  projectId,
  quiet = false,
  reason = "unspecified-surface"
}) {
  useLingui();
  const scope = loadingScope(reason, projectId);
  const [slow, setSlow] = reactExports.useState(false);
  reactExports.useEffect(() => {
    const finish = observeLoading(reason, projectId, onTimeout);
    return () => finish("dismissed");
  }, [onTimeout, projectId, reason]);
  reactExports.useEffect(() => {
    setSlow(false);
    const timer = setTimeout(() => setSlow(true), 15e3);
    return () => clearTimeout(timer);
  }, [projectId, reason, scope]);
  const openProjectLibrary = () => {
    useProjectTransitionStore.getState().hide();
    window.location.hash = "#/projects";
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-busy": "true", className: cn(quiet ? "bg-transparent" : "bg-boot-surface", "flex h-full min-h-60 w-full items-center justify-center", className), "data-loading-reason": reason, "data-loading-scope": scope, "data-loading-surface": "", "data-project-id": projectId, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("flex flex-col items-center gap-4", quiet ? "animate-in fade-in-0 fill-mode-backwards delay-500 duration-300" : "desktop-boot-mark"), children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(ChatCutLogo, { className: "desktop-boot-logo", size: 56 }),
    slow && scope === "project" && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-control", children: getEditorSyncTimeoutMessages().title }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { onClick: openProjectLibrary, size: "sm", variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "Dc0VyB"
        }
      ) })
    ] }),
    slow && scope === "app" && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-control", children: i18n._(
      /*i18n*/
      {
        id: "Lk8WB0"
      }
    ) })
  ] }) });
}
function loadingScope(reason, projectId) {
  if (reason === "prompt-project-create") return "project";
  if (projectId) return "project";
  if (["editor-suspense", "editor-transition", "project-data", "project-scope"].includes(reason)) {
    return "project";
  }
  return "app";
}
function AgentOnboardingHeading() {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-6 flex items-center justify-center text-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "font-display text-text-primary text-ui-display whitespace-nowrap", children: i18n._(
    /*i18n*/
    {
      id: "93SQZm"
    }
  ) }) });
}
function AgentOnboardingLoadingSurface() {
  useLingui();
  const [slow, setSlow] = reactExports.useState(false);
  reactExports.useEffect(() => {
    const finish = observeLoading("agent-onboarding-skeleton");
    const timer = setTimeout(() => setSlow(true), 15e3);
    return () => {
      clearTimeout(timer);
      finish("dismissed");
    };
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(AuthShell, { header: "language-only", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "contents", "data-loading-reason": "agent-onboarding-skeleton", "data-loading-scope": "app", "data-loading-surface": "", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(AgentOnboardingPageFrame, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(AgentOnboardingHeading, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "space-y-2.5", children: /* @__PURE__ */ jsxRuntimeExports.jsx(AgentScanPlaceholder, {}) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(AgentOnboardingOrDivider, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(ChatCutAgentCard, { disabled: true }),
    slow && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-control mt-4 text-center", children: i18n._(
      /*i18n*/
      {
        id: "Lk8WB0"
      }
    ) })
  ] }) }) });
}
function AgentOnboardingOrDivider() {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-text-tertiary text-ui-label my-2.5 flex items-center gap-3", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": "true", className: "border-divider flex-1 border-t" }),
    i18n._(
      /*i18n*/
      {
        id: "BzEFor"
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": "true", className: "border-divider flex-1 border-t" })
  ] });
}
function AgentOnboardingPageFrame({
  children
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("section", { className: "relative z-10 flex w-full flex-1 flex-col items-center justify-center px-4 pt-6 pb-[8vh] sm:px-6", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "animate-in fade-in slide-in-from-bottom-2 w-full max-w-[32rem] duration-500 ease-out", children }) });
}
function AgentScanPlaceholder() {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-label": i18n._(
    /*i18n*/
    {
      id: "1ueBZ8"
    }
  ), className: "border-divider/70 bg-auth-panel relative overflow-hidden rounded-lg border shadow-none", role: "status", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex h-[62px] items-center gap-3.5 px-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "bg-surface-tint size-[34px] shrink-0 animate-pulse rounded-full" }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "min-w-0 flex-1 space-y-1.5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "bg-surface-tint rounded-control block h-3.5 w-24 animate-pulse" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "bg-surface-tint rounded-control block h-3 w-36 max-w-[70%] animate-pulse" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "bg-surface-tint rounded-control h-8 w-24 shrink-0 animate-pulse" })
  ] }) });
}
function ChatCutAgentCard({
  disabled,
  onSelect
}) {
  useLingui();
  const labelId = reactExports.useId();
  const buttonId = reactExports.useId();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-divider/70 bg-auth-panel flex h-[62px] items-center gap-3.5 rounded-lg border px-4 shadow-none", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "flex size-[34px] shrink-0 items-center justify-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ChatCutLogo, { className: "text-text-primary size-[26px]" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "min-w-0 flex-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary text-ui-control block font-semibold", id: labelId, children: "ChatCut Agent" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary mt-0.5 block truncate text-xs", children: i18n._(
        /*i18n*/
        {
          id: "HsnBNM"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-labelledby": `${buttonId} ${labelId}`, className: "border-divider-strong text-text-primary hover:bg-surface-tint text-ui-body rounded-control h-8 shrink-0 border px-3 font-semibold transition-colors disabled:opacity-60 disabled:hover:bg-transparent", disabled: disabled || !onSelect, id: buttonId, onClick: onSelect, type: "button", children: i18n._(
      /*i18n*/
      {
        id: "DsBeuB"
      }
    ) })
  ] });
}
export {
  AgentOnboardingPageFrame as A,
  ChatCutAgentCard as C,
  LoadingSurface as L,
  AgentOnboardingHeading as a,
  AgentScanPlaceholder as b,
  AgentOnboardingOrDivider as c,
  getHistoryStepLabel as d,
  getPanelLabel as e,
  getHistoryBaselineLabel as f,
  getPanelLabels as g,
  getHistoryEntryLabel as h,
  getTemplateCategoryLabel as i,
  getTimelineEngineMessages as j,
  AgentOnboardingLoadingSurface as k,
  getAgentToolLabel as l,
  useProjectTransitionStore as u
};
