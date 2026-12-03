import { f as createLucideIcon, t2 as DialogTitle, t3 as DialogDescription, gr as React__default, oa as Dialog, od as DialogContent, ob as DialogPortal, oc as DialogOverlay, r as reactExports, j as jsxRuntimeExports, n as cn, i as i18n, e as useLingui, fn as useProjectId, u as useNavigate, e0 as useLocation, B as Button, pJ as clearLocalProjectSession, E as getDesktopBridge, em as toast, dY as useProjectStore, ft as convertMicrosecondsToSeconds, gv as Copy, gs as Download, m8 as getMemoryPixelEffectCategory, h as fetchApi, L as LoaderCircle, T as Tooltip, l as TooltipTrigger, m as TooltipContent, gu as useAtom, hd as useOptionalProjectStoreApi } from "./index-B3mT3MQl.js";
import { D as DevBadge, b1 as Switch, q as useDevMode, S as Select, f as SelectTrigger, h as SelectValue, i as SelectContent, j as SelectItem, k as Textarea, P as Play, C as ChevronDown, bV as useReactScanToggle, aW as useAgentInferenceSettings, bW as setReactScanToggle, bX as SUPPORTED_MODELS } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { bG as useDesktopDevOnly, lK as useSkillPreviewMode, lL as useExperiment, lM as useExperimentRange, lN as setExperiment, lO as EXPERIMENT_RANGES, lP as setExperimentRange, bB as Search, iw as saveTextWithNativeDialog, bM as showNativeFileSaveError, hH as voiceOptions, a7 as Square, c2 as useWorkspaceStore, cc as isPanelVisible, aW as IconGlyph, lQ as PanelLeft, V as revealPanel, c3 as togglePanel, lR as voiceModeAtom, lS as voiceNamesAtom, lT as geminiDirectAtom, lU as voiceProviderAtom, lV as voiceDisplayModeAtom, lW as useTieredPaywallFlagRaw, v as useAgentLight, w as useAgentWindowGlow, bF as EditorIcon, lX as setAgentLight, lY as setAgentWindowGlow, lZ as setTieredPaywallFlag, l_ as useAcpMockScenarioId, l$ as ACP_MOCK_SCENARIOS, m0 as setAcpMockScenario, m1 as CHAT_ERROR_MOCKS, m2 as pushChatErrorMock } from "./app-layout-DcAoVnas.js";
import { u as useSeparateAudioVideoTracksFlag, b as setSeparateAudioVideoTracksFlag, s as sanitizeFileName, G as GoogleGenAI, M as Modality, a as useTranscriptionOverlayFlag, c as setTranscriptionOverlayFlag } from "./edit-page-flag-B0T4ZM72.js";
import { u as useOnDemandTranscriptionFlag, s as setOnDemandTranscriptionFlag } from "./on-demand-transcription-flag-BDhJ4dZ2.js";
import { I as Input } from "./input-ChuHWlkp.js";
import { g as getPanelLabels } from "./agent-onboarding-loading-Bj2qwwno.js";
import "./agent-onboarding-state-D13nu59t.js";
import "./payment-api-C__9OIQe.js";
import "./agent-presentation-BcZdD8E3.js";
import "./routing-BzS0upAP.js";
import "./links-oebO_N5l.js";
import "./source-version-CSYD67P1.js";
const __iconNode$1 = [
  ["path", { d: "m18 16 4-4-4-4", key: "1inbqp" }],
  ["path", { d: "m6 8-4 4 4 4", key: "15zrgr" }],
  ["path", { d: "m14.5 4-5 16", key: "e7oirm" }]
];
const CodeXml = createLucideIcon("code-xml", __iconNode$1);
const __iconNode = [
  [
    "path",
    {
      d: "M2 7.5V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-1.5",
      key: "1yk7aj"
    }
  ],
  ["path", { d: "M2 13h10", key: "pgb2dq" }],
  ["path", { d: "m5 10-3 3 3 3", key: "1r8ie0" }]
];
const FolderOutput = createLucideIcon("folder-output", __iconNode);
function __insertCSS(code) {
  if (typeof document == "undefined") return;
  let head = document.head || document.getElementsByTagName("head")[0];
  let style = document.createElement("style");
  style.type = "text/css";
  head.appendChild(style);
  style.styleSheet ? style.styleSheet.cssText = code : style.appendChild(document.createTextNode(code));
}
const DrawerContext = React__default.createContext({
  drawerRef: {
    current: null
  },
  overlayRef: {
    current: null
  },
  onPress: () => {
  },
  onRelease: () => {
  },
  onDrag: () => {
  },
  onNestedDrag: () => {
  },
  onNestedOpenChange: () => {
  },
  onNestedRelease: () => {
  },
  openProp: void 0,
  dismissible: false,
  isOpen: false,
  isDragging: false,
  keyboardIsOpen: {
    current: false
  },
  snapPointsOffset: null,
  snapPoints: null,
  handleOnly: false,
  modal: false,
  shouldFade: false,
  activeSnapPoint: null,
  onOpenChange: () => {
  },
  setActiveSnapPoint: () => {
  },
  closeDrawer: () => {
  },
  direction: "bottom",
  shouldAnimate: {
    current: true
  },
  shouldScaleBackground: false,
  setBackgroundColorOnScale: true,
  noBodyStyles: false,
  container: null,
  autoFocus: false
});
const useDrawerContext = () => {
  const context = React__default.useContext(DrawerContext);
  if (!context) {
    throw new Error("useDrawerContext must be used within a Drawer.Root");
  }
  return context;
};
__insertCSS("[data-vaul-drawer]{touch-action:none;will-change:transform;transition:transform .5s cubic-bezier(.32, .72, 0, 1);animation-duration:.5s;animation-timing-function:cubic-bezier(0.32,0.72,0,1)}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=bottom][data-state=open]{animation-name:slideFromBottom}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=bottom][data-state=closed]{animation-name:slideToBottom}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=top][data-state=open]{animation-name:slideFromTop}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=top][data-state=closed]{animation-name:slideToTop}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=left][data-state=open]{animation-name:slideFromLeft}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=left][data-state=closed]{animation-name:slideToLeft}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=right][data-state=open]{animation-name:slideFromRight}[data-vaul-drawer][data-vaul-snap-points=false][data-vaul-drawer-direction=right][data-state=closed]{animation-name:slideToRight}[data-vaul-drawer][data-vaul-snap-points=true][data-vaul-drawer-direction=bottom]{transform:translate3d(0,var(--initial-transform,100%),0)}[data-vaul-drawer][data-vaul-snap-points=true][data-vaul-drawer-direction=top]{transform:translate3d(0,calc(var(--initial-transform,100%) * -1),0)}[data-vaul-drawer][data-vaul-snap-points=true][data-vaul-drawer-direction=left]{transform:translate3d(calc(var(--initial-transform,100%) * -1),0,0)}[data-vaul-drawer][data-vaul-snap-points=true][data-vaul-drawer-direction=right]{transform:translate3d(var(--initial-transform,100%),0,0)}[data-vaul-drawer][data-vaul-delayed-snap-points=true][data-vaul-drawer-direction=top]{transform:translate3d(0,var(--snap-point-height,0),0)}[data-vaul-drawer][data-vaul-delayed-snap-points=true][data-vaul-drawer-direction=bottom]{transform:translate3d(0,var(--snap-point-height,0),0)}[data-vaul-drawer][data-vaul-delayed-snap-points=true][data-vaul-drawer-direction=left]{transform:translate3d(var(--snap-point-height,0),0,0)}[data-vaul-drawer][data-vaul-delayed-snap-points=true][data-vaul-drawer-direction=right]{transform:translate3d(var(--snap-point-height,0),0,0)}[data-vaul-overlay][data-vaul-snap-points=false]{animation-duration:.5s;animation-timing-function:cubic-bezier(0.32,0.72,0,1)}[data-vaul-overlay][data-vaul-snap-points=false][data-state=open]{animation-name:fadeIn}[data-vaul-overlay][data-state=closed]{animation-name:fadeOut}[data-vaul-animate=false]{animation:none!important}[data-vaul-overlay][data-vaul-snap-points=true]{opacity:0;transition:opacity .5s cubic-bezier(.32, .72, 0, 1)}[data-vaul-overlay][data-vaul-snap-points=true]{opacity:1}[data-vaul-drawer]:not([data-vaul-custom-container=true])::after{content:'';position:absolute;background:inherit;background-color:inherit}[data-vaul-drawer][data-vaul-drawer-direction=top]::after{top:initial;bottom:100%;left:0;right:0;height:200%}[data-vaul-drawer][data-vaul-drawer-direction=bottom]::after{top:100%;bottom:initial;left:0;right:0;height:200%}[data-vaul-drawer][data-vaul-drawer-direction=left]::after{left:initial;right:100%;top:0;bottom:0;width:200%}[data-vaul-drawer][data-vaul-drawer-direction=right]::after{left:100%;right:initial;top:0;bottom:0;width:200%}[data-vaul-overlay][data-vaul-snap-points=true]:not([data-vaul-snap-points-overlay=true]):not(\n[data-state=closed]\n){opacity:0}[data-vaul-overlay][data-vaul-snap-points-overlay=true]{opacity:1}[data-vaul-handle]{display:block;position:relative;opacity:.7;background:#e2e2e4;margin-left:auto;margin-right:auto;height:5px;width:32px;border-radius:1rem;touch-action:pan-y}[data-vaul-handle]:active,[data-vaul-handle]:hover{opacity:1}[data-vaul-handle-hitarea]{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:max(100%,2.75rem);height:max(100%,2.75rem);touch-action:inherit}@media (hover:hover) and (pointer:fine){[data-vaul-drawer]{user-select:none}}@media (pointer:fine){[data-vaul-handle-hitarea]:{width:100%;height:100%}}@keyframes fadeIn{from{opacity:0}to{opacity:1}}@keyframes fadeOut{to{opacity:0}}@keyframes slideFromBottom{from{transform:translate3d(0,var(--initial-transform,100%),0)}to{transform:translate3d(0,0,0)}}@keyframes slideToBottom{to{transform:translate3d(0,var(--initial-transform,100%),0)}}@keyframes slideFromTop{from{transform:translate3d(0,calc(var(--initial-transform,100%) * -1),0)}to{transform:translate3d(0,0,0)}}@keyframes slideToTop{to{transform:translate3d(0,calc(var(--initial-transform,100%) * -1),0)}}@keyframes slideFromLeft{from{transform:translate3d(calc(var(--initial-transform,100%) * -1),0,0)}to{transform:translate3d(0,0,0)}}@keyframes slideToLeft{to{transform:translate3d(calc(var(--initial-transform,100%) * -1),0,0)}}@keyframes slideFromRight{from{transform:translate3d(var(--initial-transform,100%),0,0)}to{transform:translate3d(0,0,0)}}@keyframes slideToRight{to{transform:translate3d(var(--initial-transform,100%),0,0)}}");
function isMobileFirefox() {
  const userAgent = navigator.userAgent;
  return typeof window !== "undefined" && (/Firefox/.test(userAgent) && /Mobile/.test(userAgent) || // Android Firefox
  /FxiOS/.test(userAgent));
}
function isMac() {
  return testPlatform(/^Mac/);
}
function isIPhone() {
  return testPlatform(/^iPhone/);
}
function isSafari() {
  return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
}
function isIPad() {
  return testPlatform(/^iPad/) || // iPadOS 13 lies and says it's a Mac, but we can distinguish by detecting touch support.
  isMac() && navigator.maxTouchPoints > 1;
}
function isIOS() {
  return isIPhone() || isIPad();
}
function testPlatform(re) {
  return typeof window !== "undefined" && window.navigator != null ? re.test(window.navigator.platform) : void 0;
}
const KEYBOARD_BUFFER = 24;
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? reactExports.useLayoutEffect : reactExports.useEffect;
function chain$1(...callbacks) {
  return (...args) => {
    for (let callback of callbacks) {
      if (typeof callback === "function") {
        callback(...args);
      }
    }
  };
}
const visualViewport = typeof document !== "undefined" && window.visualViewport;
function isScrollable(node) {
  let style = window.getComputedStyle(node);
  return /(auto|scroll)/.test(style.overflow + style.overflowX + style.overflowY);
}
function getScrollParent(node) {
  if (isScrollable(node)) {
    node = node.parentElement;
  }
  while (node && !isScrollable(node)) {
    node = node.parentElement;
  }
  return node || document.scrollingElement || document.documentElement;
}
const nonTextInputTypes = /* @__PURE__ */ new Set([
  "checkbox",
  "radio",
  "range",
  "color",
  "file",
  "image",
  "button",
  "submit",
  "reset"
]);
let preventScrollCount = 0;
let restore;
function usePreventScroll(options = {}) {
  let { isDisabled } = options;
  useIsomorphicLayoutEffect(() => {
    if (isDisabled) {
      return;
    }
    preventScrollCount++;
    if (preventScrollCount === 1) {
      if (isIOS()) {
        restore = preventScrollMobileSafari();
      }
    }
    return () => {
      preventScrollCount--;
      if (preventScrollCount === 0) {
        restore == null ? void 0 : restore();
      }
    };
  }, [
    isDisabled
  ]);
}
function preventScrollMobileSafari() {
  let scrollable;
  let lastY = 0;
  let onTouchStart = (e) => {
    scrollable = getScrollParent(e.target);
    if (scrollable === document.documentElement && scrollable === document.body) {
      return;
    }
    lastY = e.changedTouches[0].pageY;
  };
  let onTouchMove = (e) => {
    if (!scrollable || scrollable === document.documentElement || scrollable === document.body) {
      e.preventDefault();
      return;
    }
    let y = e.changedTouches[0].pageY;
    let scrollTop = scrollable.scrollTop;
    let bottom = scrollable.scrollHeight - scrollable.clientHeight;
    if (bottom === 0) {
      return;
    }
    if (scrollTop <= 0 && y > lastY || scrollTop >= bottom && y < lastY) {
      e.preventDefault();
    }
    lastY = y;
  };
  let onTouchEnd = (e) => {
    let target = e.target;
    if (isInput(target) && target !== document.activeElement) {
      e.preventDefault();
      target.style.transform = "translateY(-2000px)";
      target.focus();
      requestAnimationFrame(() => {
        target.style.transform = "";
      });
    }
  };
  let onFocus = (e) => {
    let target = e.target;
    if (isInput(target)) {
      target.style.transform = "translateY(-2000px)";
      requestAnimationFrame(() => {
        target.style.transform = "";
        if (visualViewport) {
          if (visualViewport.height < window.innerHeight) {
            requestAnimationFrame(() => {
              scrollIntoView(target);
            });
          } else {
            visualViewport.addEventListener("resize", () => scrollIntoView(target), {
              once: true
            });
          }
        }
      });
    }
  };
  let onWindowScroll = () => {
    window.scrollTo(0, 0);
  };
  let scrollX = window.pageXOffset;
  let scrollY = window.pageYOffset;
  let restoreStyles = chain$1(setStyle(document.documentElement, "paddingRight", `${window.innerWidth - document.documentElement.clientWidth}px`));
  window.scrollTo(0, 0);
  let removeEvents = chain$1(addEvent(document, "touchstart", onTouchStart, {
    passive: false,
    capture: true
  }), addEvent(document, "touchmove", onTouchMove, {
    passive: false,
    capture: true
  }), addEvent(document, "touchend", onTouchEnd, {
    passive: false,
    capture: true
  }), addEvent(document, "focus", onFocus, true), addEvent(window, "scroll", onWindowScroll));
  return () => {
    restoreStyles();
    removeEvents();
    window.scrollTo(scrollX, scrollY);
  };
}
function setStyle(element, style, value) {
  let cur = element.style[style];
  element.style[style] = value;
  return () => {
    element.style[style] = cur;
  };
}
function addEvent(target, event, handler, options) {
  target.addEventListener(event, handler, options);
  return () => {
    target.removeEventListener(event, handler, options);
  };
}
function scrollIntoView(target) {
  let root = document.scrollingElement || document.documentElement;
  while (target && target !== root) {
    let scrollable = getScrollParent(target);
    if (scrollable !== document.documentElement && scrollable !== document.body && scrollable !== target) {
      let scrollableTop = scrollable.getBoundingClientRect().top;
      let targetTop = target.getBoundingClientRect().top;
      let targetBottom = target.getBoundingClientRect().bottom;
      const keyboardHeight = scrollable.getBoundingClientRect().bottom + KEYBOARD_BUFFER;
      if (targetBottom > keyboardHeight) {
        scrollable.scrollTop += targetTop - scrollableTop;
      }
    }
    target = scrollable.parentElement;
  }
}
function isInput(target) {
  return target instanceof HTMLInputElement && !nonTextInputTypes.has(target.type) || target instanceof HTMLTextAreaElement || target instanceof HTMLElement && target.isContentEditable;
}
function setRef(ref, value) {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref !== null && ref !== void 0) {
    ref.current = value;
  }
}
function composeRefs(...refs) {
  return (node) => refs.forEach((ref) => setRef(ref, node));
}
function useComposedRefs(...refs) {
  return reactExports.useCallback(composeRefs(...refs), refs);
}
const cache$1 = /* @__PURE__ */ new WeakMap();
function set(el, styles, ignoreCache = false) {
  if (!el || !(el instanceof HTMLElement)) return;
  let originalStyles = {};
  Object.entries(styles).forEach(([key, value]) => {
    if (key.startsWith("--")) {
      el.style.setProperty(key, value);
      return;
    }
    originalStyles[key] = el.style[key];
    el.style[key] = value;
  });
  if (ignoreCache) return;
  cache$1.set(el, originalStyles);
}
function reset(el, prop) {
  if (!el || !(el instanceof HTMLElement)) return;
  let originalStyles = cache$1.get(el);
  if (!originalStyles) {
    return;
  }
  {
    el.style[prop] = originalStyles[prop];
  }
}
const isVertical = (direction) => {
  switch (direction) {
    case "top":
    case "bottom":
      return true;
    case "left":
    case "right":
      return false;
    default:
      return direction;
  }
};
function getTranslate(element, direction) {
  if (!element) {
    return null;
  }
  const style = window.getComputedStyle(element);
  const transform = (
    // @ts-ignore
    style.transform || style.webkitTransform || style.mozTransform
  );
  let mat = transform.match(/^matrix3d\((.+)\)$/);
  if (mat) {
    return parseFloat(mat[1].split(", ")[isVertical(direction) ? 13 : 12]);
  }
  mat = transform.match(/^matrix\((.+)\)$/);
  return mat ? parseFloat(mat[1].split(", ")[isVertical(direction) ? 5 : 4]) : null;
}
function dampenValue(v) {
  return 8 * (Math.log(v + 1) - 2);
}
function assignStyle(element, style) {
  if (!element) return () => {
  };
  const prevStyle = element.style.cssText;
  Object.assign(element.style, style);
  return () => {
    element.style.cssText = prevStyle;
  };
}
function chain(...fns) {
  return (...args) => {
    for (const fn of fns) {
      if (typeof fn === "function") {
        fn(...args);
      }
    }
  };
}
const TRANSITIONS = {
  DURATION: 0.5,
  EASE: [
    0.32,
    0.72,
    0,
    1
  ]
};
const VELOCITY_THRESHOLD = 0.4;
const CLOSE_THRESHOLD = 0.25;
const SCROLL_LOCK_TIMEOUT = 100;
const BORDER_RADIUS = 8;
const NESTED_DISPLACEMENT = 16;
const WINDOW_TOP_OFFSET = 26;
const DRAG_CLASS = "vaul-dragging";
function useCallbackRef(callback) {
  const callbackRef = React__default.useRef(callback);
  React__default.useEffect(() => {
    callbackRef.current = callback;
  });
  return React__default.useMemo(() => (...args) => callbackRef.current == null ? void 0 : callbackRef.current.call(callbackRef, ...args), []);
}
function useUncontrolledState({ defaultProp, onChange }) {
  const uncontrolledState = React__default.useState(defaultProp);
  const [value] = uncontrolledState;
  const prevValueRef = React__default.useRef(value);
  const handleChange = useCallbackRef(onChange);
  React__default.useEffect(() => {
    if (prevValueRef.current !== value) {
      handleChange(value);
      prevValueRef.current = value;
    }
  }, [
    value,
    prevValueRef,
    handleChange
  ]);
  return uncontrolledState;
}
function useControllableState({ prop, defaultProp, onChange = () => {
} }) {
  const [uncontrolledProp, setUncontrolledProp] = useUncontrolledState({
    defaultProp,
    onChange
  });
  const isControlled = prop !== void 0;
  const value = isControlled ? prop : uncontrolledProp;
  const handleChange = useCallbackRef(onChange);
  const setValue = React__default.useCallback((nextValue) => {
    if (isControlled) {
      const setter = nextValue;
      const value2 = typeof nextValue === "function" ? setter(prop) : nextValue;
      if (value2 !== prop) handleChange(value2);
    } else {
      setUncontrolledProp(nextValue);
    }
  }, [
    isControlled,
    prop,
    setUncontrolledProp,
    handleChange
  ]);
  return [
    value,
    setValue
  ];
}
function useSnapPoints({ activeSnapPointProp, setActiveSnapPointProp, snapPoints, drawerRef, overlayRef, fadeFromIndex, onSnapPointChange, direction = "bottom", container, snapToSequentialPoint }) {
  const [activeSnapPoint, setActiveSnapPoint] = useControllableState({
    prop: activeSnapPointProp,
    defaultProp: snapPoints == null ? void 0 : snapPoints[0],
    onChange: setActiveSnapPointProp
  });
  const [windowDimensions, setWindowDimensions] = React__default.useState(typeof window !== "undefined" ? {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight
  } : void 0);
  React__default.useEffect(() => {
    function onResize() {
      setWindowDimensions({
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight
      });
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const isLastSnapPoint = React__default.useMemo(() => activeSnapPoint === (snapPoints == null ? void 0 : snapPoints[snapPoints.length - 1]) || null, [
    snapPoints,
    activeSnapPoint
  ]);
  const activeSnapPointIndex = React__default.useMemo(() => {
    var _snapPoints_findIndex;
    return (_snapPoints_findIndex = snapPoints == null ? void 0 : snapPoints.findIndex((snapPoint) => snapPoint === activeSnapPoint)) != null ? _snapPoints_findIndex : null;
  }, [
    snapPoints,
    activeSnapPoint
  ]);
  const shouldFade = snapPoints && snapPoints.length > 0 && (fadeFromIndex || fadeFromIndex === 0) && !Number.isNaN(fadeFromIndex) && snapPoints[fadeFromIndex] === activeSnapPoint || !snapPoints;
  const snapPointsOffset = React__default.useMemo(() => {
    const containerSize = container ? {
      width: container.getBoundingClientRect().width,
      height: container.getBoundingClientRect().height
    } : typeof window !== "undefined" ? {
      width: window.innerWidth,
      height: window.innerHeight
    } : {
      width: 0,
      height: 0
    };
    var _snapPoints_map;
    return (_snapPoints_map = snapPoints == null ? void 0 : snapPoints.map((snapPoint) => {
      const isPx = typeof snapPoint === "string";
      let snapPointAsNumber = 0;
      if (isPx) {
        snapPointAsNumber = parseInt(snapPoint, 10);
      }
      if (isVertical(direction)) {
        const height = isPx ? snapPointAsNumber : windowDimensions ? snapPoint * containerSize.height : 0;
        if (windowDimensions) {
          return direction === "bottom" ? containerSize.height - height : -containerSize.height + height;
        }
        return height;
      }
      const width = isPx ? snapPointAsNumber : windowDimensions ? snapPoint * containerSize.width : 0;
      if (windowDimensions) {
        return direction === "right" ? containerSize.width - width : -containerSize.width + width;
      }
      return width;
    })) != null ? _snapPoints_map : [];
  }, [
    snapPoints,
    windowDimensions,
    container
  ]);
  const activeSnapPointOffset = React__default.useMemo(() => activeSnapPointIndex !== null ? snapPointsOffset == null ? void 0 : snapPointsOffset[activeSnapPointIndex] : null, [
    snapPointsOffset,
    activeSnapPointIndex
  ]);
  const snapToPoint = React__default.useCallback((dimension) => {
    var _snapPointsOffset_findIndex;
    const newSnapPointIndex = (_snapPointsOffset_findIndex = snapPointsOffset == null ? void 0 : snapPointsOffset.findIndex((snapPointDim) => snapPointDim === dimension)) != null ? _snapPointsOffset_findIndex : null;
    onSnapPointChange(newSnapPointIndex);
    set(drawerRef.current, {
      transition: `transform ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`,
      transform: isVertical(direction) ? `translate3d(0, ${dimension}px, 0)` : `translate3d(${dimension}px, 0, 0)`
    });
    if (snapPointsOffset && newSnapPointIndex !== snapPointsOffset.length - 1 && fadeFromIndex !== void 0 && newSnapPointIndex !== fadeFromIndex && newSnapPointIndex < fadeFromIndex) {
      set(overlayRef.current, {
        transition: `opacity ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`,
        opacity: "0"
      });
    } else {
      set(overlayRef.current, {
        transition: `opacity ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`,
        opacity: "1"
      });
    }
    setActiveSnapPoint(snapPoints == null ? void 0 : snapPoints[Math.max(newSnapPointIndex, 0)]);
  }, [
    drawerRef.current,
    snapPoints,
    snapPointsOffset,
    fadeFromIndex,
    overlayRef,
    setActiveSnapPoint
  ]);
  React__default.useEffect(() => {
    if (activeSnapPoint || activeSnapPointProp) {
      var _snapPoints_findIndex;
      const newIndex = (_snapPoints_findIndex = snapPoints == null ? void 0 : snapPoints.findIndex((snapPoint) => snapPoint === activeSnapPointProp || snapPoint === activeSnapPoint)) != null ? _snapPoints_findIndex : -1;
      if (snapPointsOffset && newIndex !== -1 && typeof snapPointsOffset[newIndex] === "number") {
        snapToPoint(snapPointsOffset[newIndex]);
      }
    }
  }, [
    activeSnapPoint,
    activeSnapPointProp,
    snapPoints,
    snapPointsOffset,
    snapToPoint
  ]);
  function onRelease({ draggedDistance, closeDrawer, velocity, dismissible }) {
    if (fadeFromIndex === void 0) return;
    const currentPosition = direction === "bottom" || direction === "right" ? (activeSnapPointOffset != null ? activeSnapPointOffset : 0) - draggedDistance : (activeSnapPointOffset != null ? activeSnapPointOffset : 0) + draggedDistance;
    const isOverlaySnapPoint = activeSnapPointIndex === fadeFromIndex - 1;
    const isFirst = activeSnapPointIndex === 0;
    const hasDraggedUp = draggedDistance > 0;
    if (isOverlaySnapPoint) {
      set(overlayRef.current, {
        transition: `opacity ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`
      });
    }
    if (!snapToSequentialPoint && velocity > 2 && !hasDraggedUp) {
      if (dismissible) closeDrawer();
      else snapToPoint(snapPointsOffset[0]);
      return;
    }
    if (!snapToSequentialPoint && velocity > 2 && hasDraggedUp && snapPointsOffset && snapPoints) {
      snapToPoint(snapPointsOffset[snapPoints.length - 1]);
      return;
    }
    const closestSnapPoint = snapPointsOffset == null ? void 0 : snapPointsOffset.reduce((prev, curr) => {
      if (typeof prev !== "number" || typeof curr !== "number") return prev;
      return Math.abs(curr - currentPosition) < Math.abs(prev - currentPosition) ? curr : prev;
    });
    const dim = isVertical(direction) ? window.innerHeight : window.innerWidth;
    if (velocity > VELOCITY_THRESHOLD && Math.abs(draggedDistance) < dim * 0.4) {
      const dragDirection = hasDraggedUp ? 1 : -1;
      if (dragDirection > 0 && isLastSnapPoint && snapPoints) {
        snapToPoint(snapPointsOffset[snapPoints.length - 1]);
        return;
      }
      if (isFirst && dragDirection < 0 && dismissible) {
        closeDrawer();
      }
      if (activeSnapPointIndex === null) return;
      snapToPoint(snapPointsOffset[activeSnapPointIndex + dragDirection]);
      return;
    }
    snapToPoint(closestSnapPoint);
  }
  function onDrag({ draggedDistance }) {
    if (activeSnapPointOffset === null) return;
    const newValue = direction === "bottom" || direction === "right" ? activeSnapPointOffset - draggedDistance : activeSnapPointOffset + draggedDistance;
    if ((direction === "bottom" || direction === "right") && newValue < snapPointsOffset[snapPointsOffset.length - 1]) {
      return;
    }
    if ((direction === "top" || direction === "left") && newValue > snapPointsOffset[snapPointsOffset.length - 1]) {
      return;
    }
    set(drawerRef.current, {
      transform: isVertical(direction) ? `translate3d(0, ${newValue}px, 0)` : `translate3d(${newValue}px, 0, 0)`
    });
  }
  function getPercentageDragged(absDraggedDistance, isDraggingDown) {
    if (!snapPoints || typeof activeSnapPointIndex !== "number" || !snapPointsOffset || fadeFromIndex === void 0) return null;
    const isOverlaySnapPoint = activeSnapPointIndex === fadeFromIndex - 1;
    const isOverlaySnapPointOrHigher = activeSnapPointIndex >= fadeFromIndex;
    if (isOverlaySnapPointOrHigher && isDraggingDown) {
      return 0;
    }
    if (isOverlaySnapPoint && !isDraggingDown) return 1;
    if (!shouldFade && !isOverlaySnapPoint) return null;
    const targetSnapPointIndex = isOverlaySnapPoint ? activeSnapPointIndex + 1 : activeSnapPointIndex - 1;
    const snapPointDistance = isOverlaySnapPoint ? snapPointsOffset[targetSnapPointIndex] - snapPointsOffset[targetSnapPointIndex - 1] : snapPointsOffset[targetSnapPointIndex + 1] - snapPointsOffset[targetSnapPointIndex];
    const percentageDragged = absDraggedDistance / Math.abs(snapPointDistance);
    if (isOverlaySnapPoint) {
      return 1 - percentageDragged;
    } else {
      return percentageDragged;
    }
  }
  return {
    isLastSnapPoint,
    activeSnapPoint,
    shouldFade,
    getPercentageDragged,
    setActiveSnapPoint,
    activeSnapPointIndex,
    onRelease,
    onDrag,
    snapPointsOffset
  };
}
const noop = () => () => {
};
function useScaleBackground() {
  const { direction, isOpen, shouldScaleBackground, setBackgroundColorOnScale, noBodyStyles } = useDrawerContext();
  const timeoutIdRef = React__default.useRef(null);
  const initialBackgroundColor = reactExports.useMemo(() => document.body.style.backgroundColor, []);
  function getScale() {
    return (window.innerWidth - WINDOW_TOP_OFFSET) / window.innerWidth;
  }
  React__default.useEffect(() => {
    if (isOpen && shouldScaleBackground) {
      if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current);
      const wrapper = document.querySelector("[data-vaul-drawer-wrapper]") || document.querySelector("[vaul-drawer-wrapper]");
      if (!wrapper) return;
      chain(setBackgroundColorOnScale && !noBodyStyles ? assignStyle(document.body, {
        background: "black"
      }) : noop, assignStyle(wrapper, {
        transformOrigin: isVertical(direction) ? "top" : "left",
        transitionProperty: "transform, border-radius",
        transitionDuration: `${TRANSITIONS.DURATION}s`,
        transitionTimingFunction: `cubic-bezier(${TRANSITIONS.EASE.join(",")})`
      }));
      const wrapperStylesCleanup = assignStyle(wrapper, {
        borderRadius: `${BORDER_RADIUS}px`,
        overflow: "hidden",
        ...isVertical(direction) ? {
          transform: `scale(${getScale()}) translate3d(0, calc(env(safe-area-inset-top) + 14px), 0)`
        } : {
          transform: `scale(${getScale()}) translate3d(calc(env(safe-area-inset-top) + 14px), 0, 0)`
        }
      });
      return () => {
        wrapperStylesCleanup();
        timeoutIdRef.current = window.setTimeout(() => {
          if (initialBackgroundColor) {
            document.body.style.background = initialBackgroundColor;
          } else {
            document.body.style.removeProperty("background");
          }
        }, TRANSITIONS.DURATION * 1e3);
      };
    }
  }, [
    isOpen,
    shouldScaleBackground,
    initialBackgroundColor
  ]);
}
let previousBodyPosition = null;
function usePositionFixed({ isOpen, modal, nested, hasBeenOpened, preventScrollRestoration, noBodyStyles }) {
  const [activeUrl, setActiveUrl] = React__default.useState(() => typeof window !== "undefined" ? window.location.href : "");
  const scrollPos = React__default.useRef(0);
  const setPositionFixed = React__default.useCallback(() => {
    if (!isSafari()) return;
    if (previousBodyPosition === null && isOpen && !noBodyStyles) {
      previousBodyPosition = {
        position: document.body.style.position,
        top: document.body.style.top,
        left: document.body.style.left,
        height: document.body.style.height,
        right: "unset"
      };
      const { scrollX, innerHeight } = window;
      document.body.style.setProperty("position", "fixed", "important");
      Object.assign(document.body.style, {
        top: `${-scrollPos.current}px`,
        left: `${-scrollX}px`,
        right: "0px",
        height: "auto"
      });
      window.setTimeout(() => window.requestAnimationFrame(() => {
        const bottomBarHeight = innerHeight - window.innerHeight;
        if (bottomBarHeight && scrollPos.current >= innerHeight) {
          document.body.style.top = `${-(scrollPos.current + bottomBarHeight)}px`;
        }
      }), 300);
    }
  }, [
    isOpen
  ]);
  const restorePositionSetting = React__default.useCallback(() => {
    if (!isSafari()) return;
    if (previousBodyPosition !== null && !noBodyStyles) {
      const y = -parseInt(document.body.style.top, 10);
      const x = -parseInt(document.body.style.left, 10);
      Object.assign(document.body.style, previousBodyPosition);
      window.requestAnimationFrame(() => {
        if (preventScrollRestoration && activeUrl !== window.location.href) {
          setActiveUrl(window.location.href);
          return;
        }
        window.scrollTo(x, y);
      });
      previousBodyPosition = null;
    }
  }, [
    activeUrl
  ]);
  React__default.useEffect(() => {
    function onScroll() {
      scrollPos.current = window.scrollY;
    }
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  React__default.useEffect(() => {
    if (!modal) return;
    return () => {
      if (typeof document === "undefined") return;
      const hasDrawerOpened = !!document.querySelector("[data-vaul-drawer]");
      if (hasDrawerOpened) return;
      restorePositionSetting();
    };
  }, [
    modal,
    restorePositionSetting
  ]);
  React__default.useEffect(() => {
    if (nested || !hasBeenOpened) return;
    if (isOpen) {
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
      !isStandalone && setPositionFixed();
      if (!modal) {
        window.setTimeout(() => {
          restorePositionSetting();
        }, 500);
      }
    } else {
      restorePositionSetting();
    }
  }, [
    isOpen,
    hasBeenOpened,
    activeUrl,
    modal,
    nested,
    setPositionFixed,
    restorePositionSetting
  ]);
  return {
    restorePositionSetting
  };
}
function Root({ open: openProp, onOpenChange, children, onDrag: onDragProp, onRelease: onReleaseProp, snapPoints, shouldScaleBackground = false, setBackgroundColorOnScale = true, closeThreshold = CLOSE_THRESHOLD, scrollLockTimeout = SCROLL_LOCK_TIMEOUT, dismissible = true, handleOnly = false, fadeFromIndex = snapPoints && snapPoints.length - 1, activeSnapPoint: activeSnapPointProp, setActiveSnapPoint: setActiveSnapPointProp, fixed, modal = true, onClose, nested, noBodyStyles = false, direction = "bottom", defaultOpen = false, disablePreventScroll = true, snapToSequentialPoint = false, preventScrollRestoration = false, repositionInputs = true, onAnimationEnd, container, autoFocus = false }) {
  var _drawerRef_current, _drawerRef_current1;
  const [isOpen = false, setIsOpen] = useControllableState({
    defaultProp: defaultOpen,
    prop: openProp,
    onChange: (o) => {
      onOpenChange == null ? void 0 : onOpenChange(o);
      if (!o && !nested) {
        restorePositionSetting();
      }
      setTimeout(() => {
        onAnimationEnd == null ? void 0 : onAnimationEnd(o);
      }, TRANSITIONS.DURATION * 1e3);
      if (o && !modal) {
        if (typeof window !== "undefined") {
          window.requestAnimationFrame(() => {
            document.body.style.pointerEvents = "auto";
          });
        }
      }
      if (!o) {
        document.body.style.pointerEvents = "auto";
      }
    }
  });
  const [hasBeenOpened, setHasBeenOpened] = React__default.useState(false);
  const [isDragging, setIsDragging] = React__default.useState(false);
  const [justReleased, setJustReleased] = React__default.useState(false);
  const overlayRef = React__default.useRef(null);
  const openTime = React__default.useRef(null);
  const dragStartTime = React__default.useRef(null);
  const dragEndTime = React__default.useRef(null);
  const lastTimeDragPrevented = React__default.useRef(null);
  const isAllowedToDrag = React__default.useRef(false);
  const nestedOpenChangeTimer = React__default.useRef(null);
  const pointerStart = React__default.useRef(0);
  const keyboardIsOpen = React__default.useRef(false);
  const shouldAnimate = React__default.useRef(!defaultOpen);
  const previousDiffFromInitial = React__default.useRef(0);
  const drawerRef = React__default.useRef(null);
  const drawerHeightRef = React__default.useRef(((_drawerRef_current = drawerRef.current) == null ? void 0 : _drawerRef_current.getBoundingClientRect().height) || 0);
  const drawerWidthRef = React__default.useRef(((_drawerRef_current1 = drawerRef.current) == null ? void 0 : _drawerRef_current1.getBoundingClientRect().width) || 0);
  const initialDrawerHeight = React__default.useRef(0);
  const onSnapPointChange = React__default.useCallback((activeSnapPointIndex2) => {
    if (snapPoints && activeSnapPointIndex2 === snapPointsOffset.length - 1) openTime.current = /* @__PURE__ */ new Date();
  }, []);
  const { activeSnapPoint, activeSnapPointIndex, setActiveSnapPoint, onRelease: onReleaseSnapPoints, snapPointsOffset, onDrag: onDragSnapPoints, shouldFade, getPercentageDragged: getSnapPointsPercentageDragged } = useSnapPoints({
    snapPoints,
    activeSnapPointProp,
    setActiveSnapPointProp,
    drawerRef,
    fadeFromIndex,
    overlayRef,
    onSnapPointChange,
    direction,
    container,
    snapToSequentialPoint
  });
  usePreventScroll({
    isDisabled: !isOpen || isDragging || !modal || justReleased || !hasBeenOpened || !repositionInputs || !disablePreventScroll
  });
  const { restorePositionSetting } = usePositionFixed({
    isOpen,
    modal,
    nested: nested != null ? nested : false,
    hasBeenOpened,
    preventScrollRestoration,
    noBodyStyles
  });
  function getScale() {
    return (window.innerWidth - WINDOW_TOP_OFFSET) / window.innerWidth;
  }
  function onPress(event) {
    var _drawerRef_current2, _drawerRef_current12;
    if (!dismissible && !snapPoints) return;
    if (drawerRef.current && !drawerRef.current.contains(event.target)) return;
    drawerHeightRef.current = ((_drawerRef_current2 = drawerRef.current) == null ? void 0 : _drawerRef_current2.getBoundingClientRect().height) || 0;
    drawerWidthRef.current = ((_drawerRef_current12 = drawerRef.current) == null ? void 0 : _drawerRef_current12.getBoundingClientRect().width) || 0;
    setIsDragging(true);
    dragStartTime.current = /* @__PURE__ */ new Date();
    if (isIOS()) {
      window.addEventListener("touchend", () => isAllowedToDrag.current = false, {
        once: true
      });
    }
    event.target.setPointerCapture(event.pointerId);
    pointerStart.current = isVertical(direction) ? event.pageY : event.pageX;
  }
  function shouldDrag(el, isDraggingInDirection) {
    var _window_getSelection;
    let element = el;
    const highlightedText = (_window_getSelection = window.getSelection()) == null ? void 0 : _window_getSelection.toString();
    const swipeAmount = drawerRef.current ? getTranslate(drawerRef.current, direction) : null;
    const date = /* @__PURE__ */ new Date();
    if (element.tagName === "SELECT") {
      return false;
    }
    if (element.hasAttribute("data-vaul-no-drag") || element.closest("[data-vaul-no-drag]")) {
      return false;
    }
    if (direction === "right" || direction === "left") {
      return true;
    }
    if (openTime.current && date.getTime() - openTime.current.getTime() < 500) {
      return false;
    }
    if (swipeAmount !== null) {
      if (direction === "bottom" ? swipeAmount > 0 : swipeAmount < 0) {
        return true;
      }
    }
    if (highlightedText && highlightedText.length > 0) {
      return false;
    }
    if (lastTimeDragPrevented.current && date.getTime() - lastTimeDragPrevented.current.getTime() < scrollLockTimeout && swipeAmount === 0) {
      lastTimeDragPrevented.current = date;
      return false;
    }
    if (isDraggingInDirection) {
      lastTimeDragPrevented.current = date;
      return false;
    }
    while (element) {
      if (element.scrollHeight > element.clientHeight) {
        if (element.scrollTop !== 0) {
          lastTimeDragPrevented.current = /* @__PURE__ */ new Date();
          return false;
        }
        if (element.getAttribute("role") === "dialog") {
          return true;
        }
      }
      element = element.parentNode;
    }
    return true;
  }
  function onDrag(event) {
    if (!drawerRef.current) {
      return;
    }
    if (isDragging) {
      const directionMultiplier = direction === "bottom" || direction === "right" ? 1 : -1;
      const draggedDistance = (pointerStart.current - (isVertical(direction) ? event.pageY : event.pageX)) * directionMultiplier;
      const isDraggingInDirection = draggedDistance > 0;
      const noCloseSnapPointsPreCondition = snapPoints && !dismissible && !isDraggingInDirection;
      if (noCloseSnapPointsPreCondition && activeSnapPointIndex === 0) return;
      const absDraggedDistance = Math.abs(draggedDistance);
      const wrapper = document.querySelector("[data-vaul-drawer-wrapper]");
      const drawerDimension = direction === "bottom" || direction === "top" ? drawerHeightRef.current : drawerWidthRef.current;
      let percentageDragged = absDraggedDistance / drawerDimension;
      const snapPointPercentageDragged = getSnapPointsPercentageDragged(absDraggedDistance, isDraggingInDirection);
      if (snapPointPercentageDragged !== null) {
        percentageDragged = snapPointPercentageDragged;
      }
      if (noCloseSnapPointsPreCondition && percentageDragged >= 1) {
        return;
      }
      if (!isAllowedToDrag.current && !shouldDrag(event.target, isDraggingInDirection)) return;
      drawerRef.current.classList.add(DRAG_CLASS);
      isAllowedToDrag.current = true;
      set(drawerRef.current, {
        transition: "none"
      });
      set(overlayRef.current, {
        transition: "none"
      });
      if (snapPoints) {
        onDragSnapPoints({
          draggedDistance
        });
      }
      if (isDraggingInDirection && !snapPoints) {
        const dampenedDraggedDistance = dampenValue(draggedDistance);
        const translateValue = Math.min(dampenedDraggedDistance * -1, 0) * directionMultiplier;
        set(drawerRef.current, {
          transform: isVertical(direction) ? `translate3d(0, ${translateValue}px, 0)` : `translate3d(${translateValue}px, 0, 0)`
        });
        return;
      }
      const opacityValue = 1 - percentageDragged;
      if (shouldFade || fadeFromIndex && activeSnapPointIndex === fadeFromIndex - 1) {
        onDragProp == null ? void 0 : onDragProp(event, percentageDragged);
        set(overlayRef.current, {
          opacity: `${opacityValue}`,
          transition: "none"
        }, true);
      }
      if (wrapper && overlayRef.current && shouldScaleBackground) {
        const scaleValue = Math.min(getScale() + percentageDragged * (1 - getScale()), 1);
        const borderRadiusValue = 8 - percentageDragged * 8;
        const translateValue = Math.max(0, 14 - percentageDragged * 14);
        set(wrapper, {
          borderRadius: `${borderRadiusValue}px`,
          transform: isVertical(direction) ? `scale(${scaleValue}) translate3d(0, ${translateValue}px, 0)` : `scale(${scaleValue}) translate3d(${translateValue}px, 0, 0)`,
          transition: "none"
        }, true);
      }
      if (!snapPoints) {
        const translateValue = absDraggedDistance * directionMultiplier;
        set(drawerRef.current, {
          transform: isVertical(direction) ? `translate3d(0, ${translateValue}px, 0)` : `translate3d(${translateValue}px, 0, 0)`
        });
      }
    }
  }
  React__default.useEffect(() => {
    window.requestAnimationFrame(() => {
      shouldAnimate.current = true;
    });
  }, []);
  React__default.useEffect(() => {
    var _window_visualViewport;
    function onVisualViewportChange() {
      if (!drawerRef.current || !repositionInputs) return;
      const focusedElement = document.activeElement;
      if (isInput(focusedElement) || keyboardIsOpen.current) {
        var _window_visualViewport2;
        const visualViewportHeight = ((_window_visualViewport2 = window.visualViewport) == null ? void 0 : _window_visualViewport2.height) || 0;
        const totalHeight = window.innerHeight;
        let diffFromInitial = totalHeight - visualViewportHeight;
        const drawerHeight = drawerRef.current.getBoundingClientRect().height || 0;
        const isTallEnough = drawerHeight > totalHeight * 0.8;
        if (!initialDrawerHeight.current) {
          initialDrawerHeight.current = drawerHeight;
        }
        const offsetFromTop = drawerRef.current.getBoundingClientRect().top;
        if (Math.abs(previousDiffFromInitial.current - diffFromInitial) > 60) {
          keyboardIsOpen.current = !keyboardIsOpen.current;
        }
        if (snapPoints && snapPoints.length > 0 && snapPointsOffset && activeSnapPointIndex) {
          const activeSnapPointHeight = snapPointsOffset[activeSnapPointIndex] || 0;
          diffFromInitial += activeSnapPointHeight;
        }
        previousDiffFromInitial.current = diffFromInitial;
        if (drawerHeight > visualViewportHeight || keyboardIsOpen.current) {
          const height = drawerRef.current.getBoundingClientRect().height;
          let newDrawerHeight = height;
          if (height > visualViewportHeight) {
            newDrawerHeight = visualViewportHeight - (isTallEnough ? offsetFromTop : WINDOW_TOP_OFFSET);
          }
          if (fixed) {
            drawerRef.current.style.height = `${height - Math.max(diffFromInitial, 0)}px`;
          } else {
            drawerRef.current.style.height = `${Math.max(newDrawerHeight, visualViewportHeight - offsetFromTop)}px`;
          }
        } else if (!isMobileFirefox()) {
          drawerRef.current.style.height = `${initialDrawerHeight.current}px`;
        }
        if (snapPoints && snapPoints.length > 0 && !keyboardIsOpen.current) {
          drawerRef.current.style.bottom = `0px`;
        } else {
          drawerRef.current.style.bottom = `${Math.max(diffFromInitial, 0)}px`;
        }
      }
    }
    (_window_visualViewport = window.visualViewport) == null ? void 0 : _window_visualViewport.addEventListener("resize", onVisualViewportChange);
    return () => {
      var _window_visualViewport2;
      return (_window_visualViewport2 = window.visualViewport) == null ? void 0 : _window_visualViewport2.removeEventListener("resize", onVisualViewportChange);
    };
  }, [
    activeSnapPointIndex,
    snapPoints,
    snapPointsOffset
  ]);
  function closeDrawer(fromWithin) {
    cancelDrag();
    onClose == null ? void 0 : onClose();
    if (!fromWithin) {
      setIsOpen(false);
    }
    setTimeout(() => {
      if (snapPoints) {
        setActiveSnapPoint(snapPoints[0]);
      }
    }, TRANSITIONS.DURATION * 1e3);
  }
  function resetDrawer() {
    if (!drawerRef.current) return;
    const wrapper = document.querySelector("[data-vaul-drawer-wrapper]");
    const currentSwipeAmount = getTranslate(drawerRef.current, direction);
    set(drawerRef.current, {
      transform: "translate3d(0, 0, 0)",
      transition: `transform ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`
    });
    set(overlayRef.current, {
      transition: `opacity ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`,
      opacity: "1"
    });
    if (shouldScaleBackground && currentSwipeAmount && currentSwipeAmount > 0 && isOpen) {
      set(wrapper, {
        borderRadius: `${BORDER_RADIUS}px`,
        overflow: "hidden",
        ...isVertical(direction) ? {
          transform: `scale(${getScale()}) translate3d(0, calc(env(safe-area-inset-top) + 14px), 0)`,
          transformOrigin: "top"
        } : {
          transform: `scale(${getScale()}) translate3d(calc(env(safe-area-inset-top) + 14px), 0, 0)`,
          transformOrigin: "left"
        },
        transitionProperty: "transform, border-radius",
        transitionDuration: `${TRANSITIONS.DURATION}s`,
        transitionTimingFunction: `cubic-bezier(${TRANSITIONS.EASE.join(",")})`
      }, true);
    }
  }
  function cancelDrag() {
    if (!isDragging || !drawerRef.current) return;
    drawerRef.current.classList.remove(DRAG_CLASS);
    isAllowedToDrag.current = false;
    setIsDragging(false);
    dragEndTime.current = /* @__PURE__ */ new Date();
  }
  function onRelease(event) {
    if (!isDragging || !drawerRef.current) return;
    drawerRef.current.classList.remove(DRAG_CLASS);
    isAllowedToDrag.current = false;
    setIsDragging(false);
    dragEndTime.current = /* @__PURE__ */ new Date();
    const swipeAmount = getTranslate(drawerRef.current, direction);
    if (!event || !shouldDrag(event.target, false) || !swipeAmount || Number.isNaN(swipeAmount)) return;
    if (dragStartTime.current === null) return;
    const timeTaken = dragEndTime.current.getTime() - dragStartTime.current.getTime();
    const distMoved = pointerStart.current - (isVertical(direction) ? event.pageY : event.pageX);
    const velocity = Math.abs(distMoved) / timeTaken;
    if (velocity > 0.05) {
      setJustReleased(true);
      setTimeout(() => {
        setJustReleased(false);
      }, 200);
    }
    if (snapPoints) {
      const directionMultiplier = direction === "bottom" || direction === "right" ? 1 : -1;
      onReleaseSnapPoints({
        draggedDistance: distMoved * directionMultiplier,
        closeDrawer,
        velocity,
        dismissible
      });
      onReleaseProp == null ? void 0 : onReleaseProp(event, true);
      return;
    }
    if (direction === "bottom" || direction === "right" ? distMoved > 0 : distMoved < 0) {
      resetDrawer();
      onReleaseProp == null ? void 0 : onReleaseProp(event, true);
      return;
    }
    if (velocity > VELOCITY_THRESHOLD) {
      closeDrawer();
      onReleaseProp == null ? void 0 : onReleaseProp(event, false);
      return;
    }
    var _drawerRef_current_getBoundingClientRect_height;
    const visibleDrawerHeight = Math.min((_drawerRef_current_getBoundingClientRect_height = drawerRef.current.getBoundingClientRect().height) != null ? _drawerRef_current_getBoundingClientRect_height : 0, window.innerHeight);
    var _drawerRef_current_getBoundingClientRect_width;
    const visibleDrawerWidth = Math.min((_drawerRef_current_getBoundingClientRect_width = drawerRef.current.getBoundingClientRect().width) != null ? _drawerRef_current_getBoundingClientRect_width : 0, window.innerWidth);
    const isHorizontalSwipe = direction === "left" || direction === "right";
    if (Math.abs(swipeAmount) >= (isHorizontalSwipe ? visibleDrawerWidth : visibleDrawerHeight) * closeThreshold) {
      closeDrawer();
      onReleaseProp == null ? void 0 : onReleaseProp(event, false);
      return;
    }
    onReleaseProp == null ? void 0 : onReleaseProp(event, true);
    resetDrawer();
  }
  React__default.useEffect(() => {
    if (isOpen) {
      set(document.documentElement, {
        scrollBehavior: "auto"
      });
      openTime.current = /* @__PURE__ */ new Date();
    }
    return () => {
      reset(document.documentElement, "scrollBehavior");
    };
  }, [
    isOpen
  ]);
  function onNestedOpenChange(o) {
    const scale = o ? (window.innerWidth - NESTED_DISPLACEMENT) / window.innerWidth : 1;
    const initialTranslate = o ? -NESTED_DISPLACEMENT : 0;
    if (nestedOpenChangeTimer.current) {
      window.clearTimeout(nestedOpenChangeTimer.current);
    }
    set(drawerRef.current, {
      transition: `transform ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`,
      transform: isVertical(direction) ? `scale(${scale}) translate3d(0, ${initialTranslate}px, 0)` : `scale(${scale}) translate3d(${initialTranslate}px, 0, 0)`
    });
    if (!o && drawerRef.current) {
      nestedOpenChangeTimer.current = setTimeout(() => {
        const translateValue = getTranslate(drawerRef.current, direction);
        set(drawerRef.current, {
          transition: "none",
          transform: isVertical(direction) ? `translate3d(0, ${translateValue}px, 0)` : `translate3d(${translateValue}px, 0, 0)`
        });
      }, 500);
    }
  }
  function onNestedDrag(_event, percentageDragged) {
    if (percentageDragged < 0) return;
    const initialScale = (window.innerWidth - NESTED_DISPLACEMENT) / window.innerWidth;
    const newScale = initialScale + percentageDragged * (1 - initialScale);
    const newTranslate = -NESTED_DISPLACEMENT + percentageDragged * NESTED_DISPLACEMENT;
    set(drawerRef.current, {
      transform: isVertical(direction) ? `scale(${newScale}) translate3d(0, ${newTranslate}px, 0)` : `scale(${newScale}) translate3d(${newTranslate}px, 0, 0)`,
      transition: "none"
    });
  }
  function onNestedRelease(_event, o) {
    const dim = isVertical(direction) ? window.innerHeight : window.innerWidth;
    const scale = o ? (dim - NESTED_DISPLACEMENT) / dim : 1;
    const translate = o ? -NESTED_DISPLACEMENT : 0;
    if (o) {
      set(drawerRef.current, {
        transition: `transform ${TRANSITIONS.DURATION}s cubic-bezier(${TRANSITIONS.EASE.join(",")})`,
        transform: isVertical(direction) ? `scale(${scale}) translate3d(0, ${translate}px, 0)` : `scale(${scale}) translate3d(${translate}px, 0, 0)`
      });
    }
  }
  React__default.useEffect(() => {
    if (!modal) {
      window.requestAnimationFrame(() => {
        document.body.style.pointerEvents = "auto";
      });
    }
  }, [
    modal
  ]);
  return /* @__PURE__ */ React__default.createElement(Dialog, {
    defaultOpen,
    onOpenChange: (open) => {
      if (!dismissible && !open) return;
      if (open) {
        setHasBeenOpened(true);
      } else {
        closeDrawer(true);
      }
      setIsOpen(open);
    },
    open: isOpen
  }, /* @__PURE__ */ React__default.createElement(DrawerContext.Provider, {
    value: {
      activeSnapPoint,
      snapPoints,
      setActiveSnapPoint,
      drawerRef,
      overlayRef,
      onOpenChange,
      onPress,
      onRelease,
      onDrag,
      dismissible,
      shouldAnimate,
      handleOnly,
      isOpen,
      isDragging,
      shouldFade,
      closeDrawer,
      onNestedDrag,
      onNestedOpenChange,
      onNestedRelease,
      keyboardIsOpen,
      modal,
      snapPointsOffset,
      activeSnapPointIndex,
      direction,
      shouldScaleBackground,
      setBackgroundColorOnScale,
      noBodyStyles,
      container,
      autoFocus
    }
  }, children));
}
const Overlay = /* @__PURE__ */ React__default.forwardRef(function({ ...rest }, ref) {
  const { overlayRef, snapPoints, onRelease, shouldFade, isOpen, modal, shouldAnimate } = useDrawerContext();
  const composedRef = useComposedRefs(ref, overlayRef);
  const hasSnapPoints = snapPoints && snapPoints.length > 0;
  if (!modal) {
    return null;
  }
  const onMouseUp = React__default.useCallback((event) => onRelease(event), [
    onRelease
  ]);
  return /* @__PURE__ */ React__default.createElement(DialogOverlay, {
    onMouseUp,
    ref: composedRef,
    "data-vaul-overlay": "",
    "data-vaul-snap-points": isOpen && hasSnapPoints ? "true" : "false",
    "data-vaul-snap-points-overlay": isOpen && shouldFade ? "true" : "false",
    "data-vaul-animate": (shouldAnimate == null ? void 0 : shouldAnimate.current) ? "true" : "false",
    ...rest
  });
});
Overlay.displayName = "Drawer.Overlay";
const Content = /* @__PURE__ */ React__default.forwardRef(function({ onPointerDownOutside, style, onOpenAutoFocus, ...rest }, ref) {
  const { drawerRef, onPress, onRelease, onDrag, keyboardIsOpen, snapPointsOffset, activeSnapPointIndex, modal, isOpen, direction, snapPoints, container, handleOnly, shouldAnimate, autoFocus } = useDrawerContext();
  const [delayedSnapPoints, setDelayedSnapPoints] = React__default.useState(false);
  const composedRef = useComposedRefs(ref, drawerRef);
  const pointerStartRef = React__default.useRef(null);
  const lastKnownPointerEventRef = React__default.useRef(null);
  const wasBeyondThePointRef = React__default.useRef(false);
  const hasSnapPoints = snapPoints && snapPoints.length > 0;
  useScaleBackground();
  const isDeltaInDirection = (delta, direction2, threshold = 0) => {
    if (wasBeyondThePointRef.current) return true;
    const deltaY = Math.abs(delta.y);
    const deltaX = Math.abs(delta.x);
    const isDeltaX = deltaX > deltaY;
    const dFactor = [
      "bottom",
      "right"
    ].includes(direction2) ? 1 : -1;
    if (direction2 === "left" || direction2 === "right") {
      const isReverseDirection = delta.x * dFactor < 0;
      if (!isReverseDirection && deltaX >= 0 && deltaX <= threshold) {
        return isDeltaX;
      }
    } else {
      const isReverseDirection = delta.y * dFactor < 0;
      if (!isReverseDirection && deltaY >= 0 && deltaY <= threshold) {
        return !isDeltaX;
      }
    }
    wasBeyondThePointRef.current = true;
    return true;
  };
  React__default.useEffect(() => {
    if (hasSnapPoints) {
      window.requestAnimationFrame(() => {
        setDelayedSnapPoints(true);
      });
    }
  }, []);
  function handleOnPointerUp(event) {
    pointerStartRef.current = null;
    wasBeyondThePointRef.current = false;
    onRelease(event);
  }
  return /* @__PURE__ */ React__default.createElement(DialogContent, {
    "data-vaul-drawer-direction": direction,
    "data-vaul-drawer": "",
    "data-vaul-delayed-snap-points": delayedSnapPoints ? "true" : "false",
    "data-vaul-snap-points": isOpen && hasSnapPoints ? "true" : "false",
    "data-vaul-custom-container": container ? "true" : "false",
    "data-vaul-animate": (shouldAnimate == null ? void 0 : shouldAnimate.current) ? "true" : "false",
    ...rest,
    ref: composedRef,
    style: snapPointsOffset && snapPointsOffset.length > 0 ? {
      "--snap-point-height": `${snapPointsOffset[activeSnapPointIndex != null ? activeSnapPointIndex : 0]}px`,
      ...style
    } : style,
    onPointerDown: (event) => {
      if (handleOnly) return;
      rest.onPointerDown == null ? void 0 : rest.onPointerDown.call(rest, event);
      pointerStartRef.current = {
        x: event.pageX,
        y: event.pageY
      };
      onPress(event);
    },
    onOpenAutoFocus: (e) => {
      onOpenAutoFocus == null ? void 0 : onOpenAutoFocus(e);
      if (!autoFocus) {
        e.preventDefault();
      }
    },
    onPointerDownOutside: (e) => {
      onPointerDownOutside == null ? void 0 : onPointerDownOutside(e);
      if (!modal || e.defaultPrevented) {
        e.preventDefault();
        return;
      }
      if (keyboardIsOpen.current) {
        keyboardIsOpen.current = false;
      }
    },
    onFocusOutside: (e) => {
      if (!modal) {
        e.preventDefault();
        return;
      }
    },
    onPointerMove: (event) => {
      lastKnownPointerEventRef.current = event;
      if (handleOnly) return;
      rest.onPointerMove == null ? void 0 : rest.onPointerMove.call(rest, event);
      if (!pointerStartRef.current) return;
      const yPosition = event.pageY - pointerStartRef.current.y;
      const xPosition = event.pageX - pointerStartRef.current.x;
      const swipeStartThreshold = event.pointerType === "touch" ? 10 : 2;
      const delta = {
        x: xPosition,
        y: yPosition
      };
      const isAllowedToSwipe = isDeltaInDirection(delta, direction, swipeStartThreshold);
      if (isAllowedToSwipe) onDrag(event);
      else if (Math.abs(xPosition) > swipeStartThreshold || Math.abs(yPosition) > swipeStartThreshold) {
        pointerStartRef.current = null;
      }
    },
    onPointerUp: (event) => {
      rest.onPointerUp == null ? void 0 : rest.onPointerUp.call(rest, event);
      pointerStartRef.current = null;
      wasBeyondThePointRef.current = false;
      onRelease(event);
    },
    onPointerOut: (event) => {
      rest.onPointerOut == null ? void 0 : rest.onPointerOut.call(rest, event);
      handleOnPointerUp(lastKnownPointerEventRef.current);
    },
    onContextMenu: (event) => {
      rest.onContextMenu == null ? void 0 : rest.onContextMenu.call(rest, event);
      if (lastKnownPointerEventRef.current) {
        handleOnPointerUp(lastKnownPointerEventRef.current);
      }
    }
  });
});
Content.displayName = "Drawer.Content";
const LONG_HANDLE_PRESS_TIMEOUT = 250;
const DOUBLE_TAP_TIMEOUT = 120;
const Handle = /* @__PURE__ */ React__default.forwardRef(function({ preventCycle = false, children, ...rest }, ref) {
  const { closeDrawer, isDragging, snapPoints, activeSnapPoint, setActiveSnapPoint, dismissible, handleOnly, isOpen, onPress, onDrag } = useDrawerContext();
  const closeTimeoutIdRef = React__default.useRef(null);
  const shouldCancelInteractionRef = React__default.useRef(false);
  function handleStartCycle() {
    if (shouldCancelInteractionRef.current) {
      handleCancelInteraction();
      return;
    }
    window.setTimeout(() => {
      handleCycleSnapPoints();
    }, DOUBLE_TAP_TIMEOUT);
  }
  function handleCycleSnapPoints() {
    if (isDragging || preventCycle || shouldCancelInteractionRef.current) {
      handleCancelInteraction();
      return;
    }
    handleCancelInteraction();
    if (!snapPoints || snapPoints.length === 0) {
      if (!dismissible) {
        closeDrawer();
      }
      return;
    }
    const isLastSnapPoint = activeSnapPoint === snapPoints[snapPoints.length - 1];
    if (isLastSnapPoint && dismissible) {
      closeDrawer();
      return;
    }
    const currentSnapIndex = snapPoints.findIndex((point) => point === activeSnapPoint);
    if (currentSnapIndex === -1) return;
    const nextSnapPoint = snapPoints[currentSnapIndex + 1];
    setActiveSnapPoint(nextSnapPoint);
  }
  function handleStartInteraction() {
    closeTimeoutIdRef.current = window.setTimeout(() => {
      shouldCancelInteractionRef.current = true;
    }, LONG_HANDLE_PRESS_TIMEOUT);
  }
  function handleCancelInteraction() {
    if (closeTimeoutIdRef.current) {
      window.clearTimeout(closeTimeoutIdRef.current);
    }
    shouldCancelInteractionRef.current = false;
  }
  return /* @__PURE__ */ React__default.createElement("div", {
    onClick: handleStartCycle,
    onPointerCancel: handleCancelInteraction,
    onPointerDown: (e) => {
      if (handleOnly) onPress(e);
      handleStartInteraction();
    },
    onPointerMove: (e) => {
      if (handleOnly) onDrag(e);
    },
    // onPointerUp is already handled by the content component
    ref,
    "data-vaul-drawer-visible": isOpen ? "true" : "false",
    "data-vaul-handle": "",
    "aria-hidden": "true",
    ...rest
  }, /* @__PURE__ */ React__default.createElement("span", {
    "data-vaul-handle-hitarea": "",
    "aria-hidden": "true"
  }, children));
});
Handle.displayName = "Drawer.Handle";
function Portal(props) {
  const context = useDrawerContext();
  const { container = context.container, ...portalProps } = props;
  return /* @__PURE__ */ React__default.createElement(DialogPortal, {
    container,
    ...portalProps
  });
}
const Drawer$1 = {
  Root,
  Content,
  Overlay,
  Portal,
  Title: DialogTitle,
  Description: DialogDescription
};
function Drawer({
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Drawer$1.Root, { "data-slot": "drawer", ...props });
}
function DrawerContent({
  children,
  className,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(DrawerPortal, { "data-slot": "drawer-portal", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(DrawerOverlay, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Drawer$1.Content, { className: cn("group/drawer-content bg-background fixed z-50 flex h-auto flex-col", "data-[vaul-drawer-direction=top]:inset-x-0 data-[vaul-drawer-direction=top]:top-0 data-[vaul-drawer-direction=top]:mb-24 data-[vaul-drawer-direction=top]:max-h-[80vh] data-[vaul-drawer-direction=top]:rounded-b-lg data-[vaul-drawer-direction=top]:border-b", "data-[vaul-drawer-direction=bottom]:inset-x-0 data-[vaul-drawer-direction=bottom]:bottom-0 data-[vaul-drawer-direction=bottom]:mt-24 data-[vaul-drawer-direction=bottom]:max-h-[80vh] data-[vaul-drawer-direction=bottom]:rounded-t-lg data-[vaul-drawer-direction=bottom]:border-t", "data-[vaul-drawer-direction=right]:inset-y-0 data-[vaul-drawer-direction=right]:right-0 data-[vaul-drawer-direction=right]:w-3/4 data-[vaul-drawer-direction=right]:border-l data-[vaul-drawer-direction=right]:sm:max-w-sm", "data-[vaul-drawer-direction=left]:inset-y-0 data-[vaul-drawer-direction=left]:left-0 data-[vaul-drawer-direction=left]:w-3/4 data-[vaul-drawer-direction=left]:border-r data-[vaul-drawer-direction=left]:sm:max-w-sm", className), "data-slot": "drawer-content", ...props, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-muted mx-auto mt-4 hidden h-2 w-[100px] shrink-0 rounded-full group-data-[vaul-drawer-direction=bottom]/drawer-content:block" }),
      children
    ] })
  ] });
}
function DrawerDescription({
  className,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Drawer$1.Description, { className: cn("text-text-secondary text-ui-control", className), "data-slot": "drawer-description", ...props });
}
function DrawerHeader({
  className,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("flex flex-col gap-0.5 p-4 group-data-[vaul-drawer-direction=bottom]/drawer-content:text-center group-data-[vaul-drawer-direction=top]/drawer-content:text-center md:gap-1.5 md:text-left", className), "data-slot": "drawer-header", ...props });
}
function DrawerOverlay({
  className,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Drawer$1.Overlay, { className: cn("data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50", className), "data-slot": "drawer-overlay", ...props });
}
function DrawerPortal({
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Drawer$1.Portal, { "data-slot": "drawer-portal", ...props });
}
function DrawerTitle({
  className,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Drawer$1.Title, { className: cn("text-text-primary text-ui-title", className), "data-slot": "drawer-title", ...props });
}
function EditPageControl() {
  const eligible = useDesktopDevOnly();
  const enabled = useSeparateAudioVideoTracksFlag();
  if (!eligible) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary flex items-center gap-2 text-sm font-medium", children: [
        i18n._(
          /*i18n*/
          {
            id: "r0ayHU"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx(DevBadge, {})
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: i18n._(
        /*i18n*/
        {
          id: "vsvgoG"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { "aria-label": i18n._(
      /*i18n*/
      {
        id: "r0ayHU"
      }
    ), checked: enabled, className: "shrink-0", onCheckedChange: setSeparateAudioVideoTracksFlag })
  ] }) });
}
function ExperimentChoices() {
  useLingui();
  const {
    enabled: previewEnabled,
    hasAccess
  } = useDevMode();
  const preview = useSkillPreviewMode(previewEnabled);
  const homeHero = useExperiment("homeHero");
  const homeComposer = useExperiment("homeComposer");
  const homeUpload = useExperiment("homeUpload");
  const homeBlankEntry = useExperiment("homeBlankEntry");
  const homeCards = useExperiment("homeCards");
  const homeSkillAutoplay = useExperiment("homeSkillAutoplay");
  const homeSkillCategories = useExperiment("homeSkillCategories");
  const homeSkillRowSizing = useExperiment("homeSkillRowSizing");
  const homeSkillHeight = useExperimentRange("homeSkillHeight");
  const homeSkillRowSpacing = useExperimentRange("homeSkillRowSpacing");
  const skillPageLayout = useExperiment("skillPageLayout");
  const resultPageLayout = useExperiment("resultPageLayout");
  const visualDirection = useExperiment("visualDirection");
  const looksPicker = useExperiment("looksPicker");
  const skillFormRenderer = useExperiment("skillFormRenderer");
  if (!hasAccess) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-4", children: [
    previewEnabled && /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex items-center gap-1.5", children: [
      i18n._(
        /*i18n*/
        {
          id: "rdUucN"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(DevBadge, {})
    ] }), onPick: preview.setMode, options: [{
      label: "GOAL",
      value: "goal"
    }, {
      label: "OURS",
      value: "ours"
    }, {
      label: "OFF",
      value: "off"
    }], value: preview.mode }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "1L8TeM"
      }
    ), onPick: (choice) => setExperiment("skillFormRenderer", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "yJwaXz"
        }
      ),
      value: "reference"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "OWdZt2"
        }
      ),
      value: "prefab"
    }], value: skillFormRenderer }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "AwtUJI"
      }
    ), onPick: (choice) => setExperiment("visualDirection", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "2zVesb"
        }
      ),
      value: "refined"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "lCD2dT"
        }
      ),
      value: "original"
    }], value: visualDirection }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "wdtyzf"
      }
    ), onPick: (choice) => setExperiment("homeHero", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "UwCe0e"
        }
      ),
      value: "composer"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "-0B-ue"
        }
      ),
      value: "projects"
    }], value: homeHero }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(
      Choice,
      {
        disabled: homeHero !== "composer",
        label: i18n._(
          /*i18n*/
          {
            id: "WwNANS"
          }
        ),
        onPick: (choice) => setExperiment("homeComposer", choice),
        options: [{
          label: i18n._(
            /*i18n*/
            {
              id: "f703nh"
            }
          ),
          value: "bottom"
        }, {
          label: i18n._(
            /*i18n*/
            {
              id: "a2_x75"
            }
          ),
          value: "top"
        }, {
          label: i18n._(
            /*i18n*/
            {
              id: "qvQog4"
            }
          ),
          value: "studio"
        }],
        value: homeComposer
      }
    ),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { disabled: visualDirection !== "refined", label: i18n._(
      /*i18n*/
      {
        id: "dODkX2"
      }
    ), onPick: (choice) => setExperiment("homeUpload", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "WaHOXS"
        }
      ),
      value: "plus"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "ZhUB52"
        }
      ),
      value: "button"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "HXFLTr"
        }
      ),
      value: "circle"
    }], value: homeUpload }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { disabled: homeHero !== "composer" || visualDirection !== "refined", label: i18n._(
      /*i18n*/
      {
        id: "p6oHQh"
      }
    ), onPick: (choice) => setExperiment("homeBlankEntry", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "OyBkiO"
        }
      ),
      value: "newPage"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "o38Igt"
        }
      ),
      value: "adaptive"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "VxOIi7"
        }
      ),
      value: "link"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "sT3f9i"
        }
      ),
      value: "header"
    }], value: homeBlankEntry }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { disabled: visualDirection !== "refined", label: i18n._(
      /*i18n*/
      {
        id: "e1yro9"
      }
    ), onPick: (choice) => setExperiment("homeCards", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "NNazfX"
        }
      ),
      value: "lovart"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "EmSrGB"
        }
      ),
      value: "current"
    }], value: homeCards }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { disabled: visualDirection !== "refined", label: i18n._(
      /*i18n*/
      {
        id: "WLJZAK"
      }
    ), onPick: (choice) => setExperiment("homeSkillCategories", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "9T75P9"
        }
      ),
      value: "shelves"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "38Or-7"
        }
      ),
      value: "tabs"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "JwPodH"
        }
      ),
      value: "index"
    }], value: homeSkillCategories }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "gsxG-c"
      }
    ), onPick: (choice) => setExperiment("homeSkillAutoplay", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "Z5HWHd"
        }
      ),
      value: "on"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "az8lvo"
        }
      ),
      value: "off"
    }], value: homeSkillAutoplay }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "U3BkmA"
      }
    ), onPick: (choice) => setExperiment("homeSkillRowSizing", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "Z5HWHd"
        }
      ),
      value: "on"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "az8lvo"
        }
      ),
      value: "off"
    }], value: homeSkillRowSizing }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(RangeChoice, { label: i18n._(
      /*i18n*/
      {
        id: "w7wOQR"
      }
    ), onChange: (value) => setExperimentRange("homeSkillHeight", value), range: EXPERIMENT_RANGES.homeSkillHeight, value: homeSkillHeight }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(RangeChoice, { label: i18n._(
      /*i18n*/
      {
        id: "-VAlgt"
      }
    ), onChange: (value) => setExperimentRange("homeSkillRowSpacing", value), range: EXPERIMENT_RANGES.homeSkillRowSpacing, value: homeSkillRowSpacing }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "qigBxC"
      }
    ), onPick: (choice) => setExperiment("resultPageLayout", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "TRwodg"
        }
      ),
      value: "panel"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "r0QU1o"
        }
      ),
      value: "column"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "rjghpy"
        }
      ),
      value: "immersive"
    }], value: resultPageLayout }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "QlwDaq"
      }
    ), onPick: (choice) => setExperiment("looksPicker", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "oR_JXB"
        }
      ),
      value: "strip"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "3PRxO3"
        }
      ),
      value: "stage"
    }], value: looksPicker }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Choice, { label: i18n._(
      /*i18n*/
      {
        id: "qy8ARn"
      }
    ), onPick: (choice) => setExperiment("skillPageLayout", choice), options: [{
      label: i18n._(
        /*i18n*/
        {
          id: "TRwodg"
        }
      ),
      value: "panel"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "U-kFad"
        }
      ),
      value: "gallery"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "_K2CvV"
        }
      ),
      value: "template"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "Uy4iQO"
        }
      ),
      value: "side"
    }, {
      label: i18n._(
        /*i18n*/
        {
          id: "oLT3os"
        }
      ),
      value: "stacked"
    }], value: skillPageLayout })
  ] });
}
function Choice({
  disabled = false,
  label,
  onPick,
  options,
  value
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-disabled": disabled || void 0, className: cn("flex flex-col gap-2", disabled && "pointer-events-none opacity-40"), children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary text-ui-label font-medium", children: label }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint flex flex-wrap gap-0.5 rounded-lg p-0.5", children: options.map((option) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-pressed": option.value === value, className: cn("h-7 flex-1 rounded-md px-2 text-ui-body whitespace-nowrap transition-colors", option.value === value ? "bg-surface-raised text-text-primary ring-divider ring-1" : "text-text-tertiary hover:text-text-primary"), onClick: () => onPick(option.value), type: "button", children: option.label }, option.value)) })
  ] });
}
function RangeChoice({
  disabled = false,
  label,
  onChange,
  range,
  value
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: cn("flex flex-col gap-2", disabled && "opacity-40"), children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-secondary text-ui-label flex justify-between font-medium", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: label }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "tabular-nums", children: [
        value,
        " px"
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("input", { className: "w-full accent-[var(--primary)]", disabled, max: range.max, min: range.min, onChange: (event) => onChange(Number(event.currentTarget.value)), step: range.step, type: "range", value })
  ] });
}
function LocalProjectToolPanel() {
  const projectId = useProjectId();
  const navigate = useNavigate();
  const location = useLocation();
  function handleCloseLocalProject() {
    const returnTo = typeof location.state === "object" && location.state !== null && "returnTo" in location.state && typeof location.state.returnTo === "string" ? location.state.returnTo : "/";
    void clearLocalProjectSession(projectId).then(async (closed) => {
      if (!closed) return;
      await getDesktopBridge().project.close(projectId);
      navigate(returnTo, {
        replace: true
      });
    }).catch((error) => toast.error(error instanceof Error ? error.message : "Could not close Project"));
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-tint space-y-3 rounded-lg border border-white/8 p-3", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-background flex size-9 shrink-0 items-center justify-center rounded-md border border-white/8", children: /* @__PURE__ */ jsxRuntimeExports.jsx(FolderOutput, { className: "size-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: "Local Project" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: "The editor is reading and writing this Project directly on disk." }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-tertiary text-ui-caption font-mono", children: [
      "Current project: ",
      projectId
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-2 border-t border-white/8 pt-3", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { onClick: handleCloseLocalProject, size: "sm", type: "button", variant: "outline", children: "Close Project" }) })
  ] });
}
const motionGraphicExportTool = {
  icon: /* @__PURE__ */ jsxRuntimeExports.jsx(CodeXml, { className: "size-4" }),
  id: "motion-graphic-code-export",
  label: "Motion-graphic code export"
};
function MotionGraphicExportToolPanel() {
  const assets = useProjectStore((project) => project.assets);
  const [query, setQuery] = reactExports.useState("");
  const [selectedAssetId, setSelectedAssetId] = reactExports.useState("");
  const motionGraphicAssets = reactExports.useMemo(() => {
    return Object.values(assets).filter((asset) => asset.type === "motion-graphic").sort((a, b) => {
      const orderDiff = b.sortOrder - a.sortOrder;
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name);
    });
  }, [assets]);
  const filteredAssets = reactExports.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return motionGraphicAssets;
    return motionGraphicAssets.filter((asset) => asset.name.toLowerCase().includes(normalizedQuery) || asset.description.toLowerCase().includes(normalizedQuery) || asset.id.toLowerCase().includes(normalizedQuery));
  }, [motionGraphicAssets, query]);
  reactExports.useEffect(() => {
    if (filteredAssets.length === 0) {
      setSelectedAssetId("");
      return;
    }
    if (!filteredAssets.some((a) => a.id === selectedAssetId)) {
      setSelectedAssetId(filteredAssets[0].id);
    }
  }, [filteredAssets, selectedAssetId]);
  const selectedAsset = filteredAssets.find((a) => a.id === selectedAssetId) ?? motionGraphicAssets.find((a) => a.id === selectedAssetId) ?? null;
  const [selectedCode, setSelectedCode] = reactExports.useState("");
  reactExports.useEffect(() => {
    let active = true;
    setSelectedCode("");
    if (selectedAsset) {
      void getDesktopBridge().file.readCodeAssetSource({
        assetId: selectedAsset.id,
        kind: "motion-graphic",
        projectId: selectedAsset.projectId
      }).then((code) => {
        if (active) setSelectedCode(code);
      }).catch(() => {
        if (active) setSelectedCode("");
      });
    }
    return () => {
      active = false;
    };
  }, [selectedAsset]);
  const handleCopyCode = async () => {
    if (!selectedAsset) return;
    try {
      await navigator.clipboard.writeText(selectedCode);
      toast.success(`Copied code for "${selectedAsset.name}"`);
    } catch {
      toast.error("Failed to copy motion-graphic code");
    }
  };
  async function handleDownloadCode() {
    if (!selectedAsset) return;
    try {
      const result = await saveTextWithNativeDialog({
        contents: selectedCode,
        filename: `${sanitizeFileName(selectedAsset.name)}.tsx`
      });
      if (result) toast.success(`Downloaded code for "${selectedAsset.name}"`);
    } catch (error) {
      showNativeFileSaveError(error, {
        onRetry: () => void handleDownloadCode()
      });
    }
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-[minmax(0,1fr)_220px] gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "space-y-1.5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs font-medium", children: "Filter assets" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { className: "text-text-quaternary pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { className: "pl-8", onChange: (e) => setQuery(e.target.value), placeholder: "Search by name, description, or asset ID", value: query })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "space-y-1.5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs font-medium", children: "Motion-graphic asset" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: setSelectedAssetId, value: selectedAssetId, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { className: "w-full", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, { placeholder: "Choose a motion-graphic asset" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectContent, { children: filteredAssets.map((asset) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: asset.id, children: asset.name }, asset.id)) })
        ] })
      ] })
    ] }),
    selectedAsset ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-tint grid grid-cols-4 gap-3 rounded-lg border border-white/8 p-3 text-xs", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Name" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mt-1 truncate", children: selectedAsset.name })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Size" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary mt-1", children: [
            selectedAsset.width,
            " x ",
            selectedAsset.height
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Duration" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary mt-1", children: [
            convertMicrosecondsToSeconds(selectedAsset.duration),
            "s"
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Updated" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mt-1", children: selectedAsset.id })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-tertiary text-xs", children: [
          filteredAssets.length,
          " / ",
          motionGraphicAssets.length,
          " ",
          "motion-graphic assets"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { onClick: handleCopyCode, size: "sm", type: "button", variant: "ghost", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Copy, { className: "size-3.5" }),
            "Copy"
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { onClick: handleDownloadCode, size: "sm", type: "button", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Download, { className: "size-3.5" }),
            "Download .tsx"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Textarea, { className: "text-ui-caption h-[min(68vh,760px)] min-h-[560px] resize-y overflow-auto font-mono leading-5 whitespace-pre", readOnly: true, spellCheck: false, value: selectedCode, wrap: "off" })
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-tertiary flex flex-1 items-center justify-center rounded-lg border border-dashed border-white/10 text-sm", children: "No motion-graphic assets matched the current filter." })
  ] });
}
const shaderCodeExportTool = {
  icon: /* @__PURE__ */ jsxRuntimeExports.jsx(CodeXml, { className: "size-4" }),
  id: "shader-code-export",
  label: "Effect / Transition code export"
};
function ShaderCodeExportToolPanel() {
  const assets = useProjectStore((project) => project.assets);
  const [query, setQuery] = reactExports.useState("");
  const [selectedAssetId, setSelectedAssetId] = reactExports.useState("");
  const shaderAssets = reactExports.useMemo(() => {
    return Object.values(assets).filter((asset) => (asset.type === "pixel-effect" || asset.type === "pixel-transition") && Boolean(asset.path) && !asset.id.startsWith("builtin:")).sort((a, b) => {
      const orderDiff = b.sortOrder - a.sortOrder;
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name);
    });
  }, [assets]);
  const filteredAssets = reactExports.useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return shaderAssets;
    return shaderAssets.filter((asset) => asset.name.toLowerCase().includes(normalizedQuery) || asset.description.toLowerCase().includes(normalizedQuery) || asset.id.toLowerCase().includes(normalizedQuery) || asset.type.toLowerCase().includes(normalizedQuery));
  }, [shaderAssets, query]);
  reactExports.useEffect(() => {
    if (filteredAssets.length === 0) {
      setSelectedAssetId("");
      return;
    }
    if (!filteredAssets.some((a) => a.id === selectedAssetId)) {
      setSelectedAssetId(filteredAssets[0].id);
    }
  }, [filteredAssets, selectedAssetId]);
  const selectedAsset = filteredAssets.find((a) => a.id === selectedAssetId) ?? shaderAssets.find((a) => a.id === selectedAssetId) ?? null;
  const [selectedCode, setSelectedCode] = reactExports.useState("");
  reactExports.useEffect(() => {
    let active = true;
    setSelectedCode("");
    if (selectedAsset) {
      void getDesktopBridge().file.readCodeAssetSource({
        assetId: selectedAsset.id,
        kind: selectedAsset.type,
        projectId: selectedAsset.projectId
      }).then((code) => {
        if (active) setSelectedCode(code);
      }).catch(() => {
        if (active) setSelectedCode("");
      });
    }
    return () => {
      active = false;
    };
  }, [selectedAsset]);
  const handleCopyCode = async () => {
    if (!selectedAsset || !selectedCode) return;
    try {
      await navigator.clipboard.writeText(selectedCode);
      toast.success(`Copied code for "${selectedAsset.name}"`);
    } catch {
      toast.error("Failed to copy shader code");
    }
  };
  async function handleDownloadCode() {
    if (!selectedAsset || !selectedCode) return;
    try {
      const result = await saveTextWithNativeDialog({
        contents: selectedCode,
        filename: `${sanitizeFileName(selectedAsset.name)}.glsl`
      });
      if (result) toast.success(`Downloaded code for "${selectedAsset.name}"`);
    } catch (error) {
      showNativeFileSaveError(error, {
        onRetry: () => void handleDownloadCode()
      });
    }
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid grid-cols-[minmax(0,1fr)_220px] gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "space-y-1.5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs font-medium", children: "Filter assets" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { className: "text-text-quaternary pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { className: "pl-8", onChange: (e) => setQuery(e.target.value), placeholder: "Search by name, description, type, or asset ID", value: query })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "space-y-1.5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs font-medium", children: "Shader asset" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: setSelectedAssetId, value: selectedAssetId, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { className: "w-full", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, { placeholder: "Choose an effect or transition" }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectContent, { children: filteredAssets.map((asset) => /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectItem, { value: asset.id, children: [
            "[",
            asset.type,
            "] ",
            asset.name
          ] }, asset.id)) })
        ] })
      ] })
    ] }),
    selectedAsset ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-tint grid grid-cols-4 gap-3 rounded-lg border border-white/8 p-3 text-xs", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Name" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mt-1 truncate", children: selectedAsset.name })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Type" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary mt-1 capitalize", children: [
            selectedAsset.type,
            selectedAsset.type === "pixel-effect" && ` (${getMemoryPixelEffectCategory(selectedAsset)})`
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Description" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mt-1 truncate", children: selectedAsset.description || "—" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-quaternary", children: "Updated" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mt-1", children: selectedAsset.id })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-tertiary text-xs", children: [
          filteredAssets.length,
          " / ",
          shaderAssets.length,
          " shader assets"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { onClick: handleCopyCode, size: "sm", type: "button", variant: "ghost", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Copy, { className: "size-3.5" }),
            "Copy"
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { onClick: handleDownloadCode, size: "sm", type: "button", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(Download, { className: "size-3.5" }),
            "Download .glsl"
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Textarea, { className: "text-ui-caption h-[min(68vh,760px)] min-h-[560px] resize-y overflow-auto font-mono leading-5 whitespace-pre", readOnly: true, spellCheck: false, value: selectedCode, wrap: "off" })
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-tertiary flex flex-1 items-center justify-center rounded-lg border border-dashed border-white/10 text-sm", children: "No effect or transition assets with code matched the current filter." })
  ] });
}
const phrase = "你好，我是你的剪辑助手，我们一起把想法变成画面。";
const cache = /* @__PURE__ */ new Map();
async function getVoicePreview(provider, voice, signal) {
  const key = `${provider}:${voice}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(25e3)]);
  const audio = await (provider === "gemini" ? geminiPreview(voice, bounded) : openaiPreview(voice, bounded));
  if (!signal.aborted) cache.set(key, audio);
  return audio;
}
async function geminiPreview(voice, signal) {
  const {
    model,
    token
  } = await fetchApi("api/live-voice/gemini-sessions", {
    body: "{}",
    method: "POST",
    signal
  });
  const client = new GoogleGenAI({
    apiKey: token,
    httpOptions: {
      apiVersion: "v1alpha"
    }
  });
  let session;
  const chunks = [];
  let settled = false;
  try {
    return await new Promise((resolve, reject) => {
      const fail = (error) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener("abort", abort);
        reject(error);
      };
      const abort = () => fail(signal.reason ?? new Error("Preview cancelled"));
      signal.addEventListener("abort", abort, {
        once: true
      });
      if (signal.aborted) {
        abort();
        return;
      }
      const finish = () => {
        if (settled) return;
        try {
          const samples = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
          let offset = 0;
          for (const chunk of chunks) {
            samples.set(chunk, offset);
            offset += chunk.length;
          }
          const audio = wav(samples, 24e3);
          settled = true;
          signal.removeEventListener("abort", abort);
          resolve(audio);
        } catch (error) {
          fail(error);
        }
      };
      void client.live.connect({
        callbacks: {
          onclose: (event) => fail(new Error(`Gemini preview disconnected (${event.code}): ${event.reason}`)),
          onerror: fail,
          onmessage: (message) => {
            if (settled) return;
            try {
              for (const part of message.serverContent?.modelTurn?.parts ?? []) {
                if (!part.inlineData?.data) continue;
                const bytes = Uint8Array.from(atob(part.inlineData.data), (c) => c.charCodeAt(0));
                const view = new DataView(bytes.buffer);
                const samples = new Float32Array(bytes.length / 2);
                for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
                chunks.push(samples);
              }
              if (message.serverContent?.turnComplete) finish();
            } catch (error) {
              fail(error);
            }
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          ...voice ? {
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: voice
                }
              }
            }
          } : {},
          systemInstruction: "Read only the requested sentence once. Do not add anything."
        },
        model
      }).then((connected) => {
        if (settled || signal.aborted) {
          connected.close();
          return;
        }
        session = connected;
        connected.sendClientContent({
          turnComplete: true,
          turns: [{
            parts: [{
              text: phrase
            }],
            role: "user"
          }]
        });
      }).catch(fail);
    });
  } finally {
    session?.close();
  }
}
async function openaiPreview(voice, signal) {
  const name = voice || "marin";
  if (!voiceOptions.openai.includes(name)) throw new Error("Unknown preview voice");
  const response = await fetch(new URL(`/voice-previews/gpt-live-1/${name}-zh.mp3`, document.baseURI), {
    signal
  });
  if (!response.ok) throw new Error("Voice preview is unavailable");
  return response.blob();
}
function wav(samples, rate) {
  let end = samples.length, start = 0;
  while (start < end && Math.abs(samples[start]) < 1e-3) start++;
  while (end > start && Math.abs(samples[end - 1]) < 1e-3) end--;
  start = Math.max(0, start - Math.round(rate * 0.08));
  end = Math.min(samples.length, end + Math.round(rate * 0.15));
  if (end <= start) throw new Error("No preview audio received");
  const data = new ArrayBuffer(44 + (end - start) * 2);
  const view = new DataView(data);
  const text = (offset, value) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, data.byteLength - 8, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, data.byteLength - 44, true);
  for (let i = start; i < end; i++) view.setInt16(44 + (i - start) * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Blob([data], {
    type: "audio/wav"
  });
}
let cancelActivePreview;
function VoicePreviewButton({
  provider,
  voice
}) {
  const [state, setState] = reactExports.useState("idle");
  const [error, setError] = reactExports.useState("");
  const active = reactExports.useRef(null);
  const cancelRef = reactExports.useRef(void 0);
  const stop = () => {
    if (cancelActivePreview === cancelRef.current) cancelActivePreview = void 0;
    const previous = active.current;
    active.current = null;
    previous?.abort.abort();
    previous?.audio?.pause();
    if (previous?.url) URL.revokeObjectURL(previous.url);
  };
  reactExports.useEffect(() => {
    stop();
    setState("idle");
    setError("");
    return stop;
  }, [provider, voice]);
  const label = state === "idle" ? i18n._(
    /*i18n*/
    {
      id: "ZuBYCT"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "QaQc0P"
    }
  );
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex shrink-0 items-center gap-1", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-busy": state === "loading", "aria-label": `${label} · ${voice || i18n._(
      /*i18n*/
      {
        id: "ovBPCi"
      }
    )}`, className: "text-icon hover:bg-surface-tint grid size-7 place-items-center rounded-md", onClick: async () => {
      if (state !== "idle") {
        stop();
        setState("idle");
        return;
      }
      cancelActivePreview?.();
      cancelRef.current = () => {
        stop();
        setState("idle");
      };
      cancelActivePreview = cancelRef.current;
      const current = {
        abort: new AbortController()
      };
      active.current = current;
      setState("loading");
      setError("");
      try {
        const blob = await getVoicePreview(provider, voice, current.abort.signal);
        if (active.current !== current) return;
        current.url = URL.createObjectURL(blob);
        current.audio = new Audio(current.url);
        current.audio.onended = () => {
          if (active.current === current) {
            stop();
            setState("idle");
          }
        };
        current.audio.onerror = () => {
          if (active.current === current) {
            stop();
            setState("idle");
            setError(i18n._(
              /*i18n*/
              {
                id: "Mjt3rQ"
              }
            ));
          }
        };
        await current.audio.play();
        if (active.current === current) setState("playing");
      } catch (cause) {
        if (!current.abort.signal.aborted) console.warn("Voice preview failed", cause);
        if (active.current === current) {
          stop();
          setState("idle");
          setError(cause instanceof Error ? cause.message : i18n._(
            /*i18n*/
            {
              id: "Mjt3rQ"
            }
          ));
        }
      }
    }, title: error || label, type: "button", children: state === "loading" ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-3.5 animate-spin" }) : state === "playing" ? /* @__PURE__ */ jsxRuntimeExports.jsx(Square, { className: "size-3.5" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Play, { className: "size-3.5" }) }),
    error && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary text-ui-label", role: "alert", children: i18n._(
      /*i18n*/
      {
        id: "KDw4GX"
      }
    ) })
  ] });
}
function AiPanelToggle() {
  useWorkspaceStore((state) => state.layoutVersion);
  const api = useWorkspaceStore((state) => state.api);
  const available = api !== null;
  const panel = api?.getPanel("ai");
  const visible = isPanelVisible("ai") && panel?.group.activePanel?.id === "ai";
  const label = visible ? i18n._(
    /*i18n*/
    {
      id: "sZZpHC"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "DiQ6Rx"
    }
  );
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex items-center gap-0.5", "data-testid": "ai-panel-controls", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(Tooltip, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(TooltipTrigger, { asChild: true, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-label": label, "aria-pressed": visible, className: cn("text-icon hover:bg-surface-tint flex h-7 items-center gap-1.5 rounded-md px-1.5 text-xs transition-colors", visible && "bg-surface-tint text-foreground"), disabled: !available, onClick: () => {
      if (visible || !revealPanel("ai")) {
        togglePanel("ai", getPanelLabels());
      } else {
        useWorkspaceStore.getState().bumpLayout();
      }
    }, type: "button", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(IconGlyph, { className: "size-3.5", icon: PanelLeft }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: label })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(TooltipContent, { side: "bottom", children: label })
  ] }) });
}
function VoiceDevSettings({
  inProject = false
}) {
  const [voiceMode, setVoiceMode] = useAtom(voiceModeAtom);
  const [voiceNames, setVoiceNames] = useAtom(voiceNamesAtom);
  const [direct, setDirect] = useAtom(geminiDirectAtom);
  const [storedProvider, setProvider] = useAtom(voiceProviderAtom);
  const provider = "openai";
  const [mode, setMode] = useAtom(voiceDisplayModeAtom);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "bg-surface-tint space-y-3 rounded-lg border border-white/8 p-3", "data-testid": "voice-dev-settings", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
        /*i18n*/
        {
          id: "5T2YvC"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { "aria-label": i18n._(
        /*i18n*/
        {
          id: "5T2YvC"
        }
      ), checked: voiceMode, className: "shrink-0 data-[state=checked]:bg-yellow-500", onCheckedChange: setVoiceMode })
    ] }),
    voiceMode && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      inProject && /* @__PURE__ */ jsxRuntimeExports.jsx(AiPanelToggle, {}),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "flex items-center justify-between gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs", children: i18n._(
          /*i18n*/
          {
            id: "rXc7TW"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: (value) => {
          setDirect(value === "gemini-direct");
          setProvider(value === "gemini-direct" ? "gemini" : value);
        }, value: provider, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-label": i18n._(
            /*i18n*/
            {
              id: "rXc7TW"
            }
          ), className: "w-[260px]", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: "openai", children: "GPT Live" }),
            false,
            false
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "flex items-center justify-between gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs", children: i18n._(
          /*i18n*/
          {
            id: "11UcJA"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: (value) => setMode(value), value: mode, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-label": i18n._(
            /*i18n*/
            {
              id: "11UcJA"
            }
          ), className: "w-[260px]", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: "none", children: i18n._(
              /*i18n*/
              {
                id: "iMmY0g"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: "status", children: i18n._(
              /*i18n*/
              {
                id: "s2w8Gf"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: "progress", children: i18n._(
              /*i18n*/
              {
                id: "niX_pr"
              }
            ) })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("details", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("summary", { className: "text-text-secondary flex cursor-pointer list-none items-center justify-between py-1 text-xs", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: i18n._(
            /*i18n*/
            {
              id: "KAXSwC"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex items-center gap-1", children: [
            voiceNames[provider] || i18n._(
              /*i18n*/
              {
                id: "ovBPCi"
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronDown, { className: "size-3" })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "KAXSwC"
          }
        ), className: "mt-1 max-h-52 overflow-y-auto", role: "group", children: ["", ...voiceOptions[provider]].map((name) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("flex items-center rounded-md", (voiceNames[provider] ?? "") === name && "bg-surface-tint"), children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-pressed": (voiceNames[provider] ?? "") === name, className: "text-foreground hover:bg-surface-tint min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-xs", onClick: () => setVoiceNames((previous) => ({
            ...previous,
            [provider]: name
          })), type: "button", children: name ? name.charAt(0).toUpperCase() + name.slice(1) : i18n._(
            /*i18n*/
            {
              id: "ovBPCi"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(VoicePreviewButton, { provider, voice: name })
        ] }, `${provider}:${name}`)) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-caption", children: i18n._(
        /*i18n*/
        {
          id: "dt62Vr"
        }
      ) })
    ] })
  ] });
}
const tools = [motionGraphicExportTool, shaderCodeExportTool];
function DevtoolsPanel({
  showTrigger = true
}) {
  useLingui();
  const {
    enabled: devEnabled,
    hasAccess,
    localToggle,
    setLocalToggle
  } = useDevMode();
  const canUseDesktopExperiments = useDesktopDevOnly();
  const canOpenPanel = hasAccess || canUseDesktopExperiments;
  const onDemandTranscriptionEnabled = useOnDemandTranscriptionFlag();
  const tieredPaywall = useTieredPaywallFlagRaw();
  const agentLight = useAgentLight();
  const agentWindowGlow = useAgentWindowGlow();
  const reactScanEnabled = useReactScanToggle();
  const transcriptionOverlayEnabled = useTranscriptionOverlayFlag();
  const {
    model: selectedAgentModel,
    setModel: setSelectedAgentModel
  } = useAgentInferenceSettings();
  const [activeTool, setActiveTool] = reactExports.useState(tools[0].id);
  const inProject = !!useOptionalProjectStoreApi();
  const [isOpen, setIsOpen] = reactExports.useState(false);
  reactExports.useEffect(() => {
    if (!canOpenPanel) return;
    const openDevtools = () => setIsOpen(true);
    window.chatcutOpenDevtools = openDevtools;
    return () => {
      if (window.chatcutOpenDevtools === openDevtools) {
        delete window.chatcutOpenDevtools;
      }
    };
  }, [canOpenPanel]);
  if (!canOpenPanel) return null;
  const active = tools.find((tool) => tool.id === activeTool) ?? tools[0];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    showTrigger && /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: "h-6 gap-1.5 px-2.5", onClick: () => setIsOpen(true), size: "sm", type: "button", variant: "outline", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(EditorIcon, { className: "size-3.5", name: "devtools" }),
      i18n._(
        /*i18n*/
        {
          id: "nPHeE0"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx(DevBadge, {})
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Drawer, { direction: "right", onOpenChange: setIsOpen, open: isOpen, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DrawerContent, { className: "w-full max-w-3xl overflow-hidden", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(DrawerHeader, { className: "border-b border-white/8 pb-4", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-w-0 items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(DrawerTitle, { children: i18n._(
            /*i18n*/
            {
              id: "nPHeE0"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(DevBadge, {}),
          /* @__PURE__ */ jsxRuntimeExports.jsx(DrawerDescription, { className: "sr-only", children: i18n._(
            /*i18n*/
            {
              id: "w8kKRF"
            }
          ) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "size-8 shrink-0", onClick: () => setIsOpen(false), size: "icon", type: "button", variant: "ghost", children: /* @__PURE__ */ jsxRuntimeExports.jsx(EditorIcon, { className: "size-4", name: "close" }) })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
            /*i18n*/
            {
              id: "srQ2w0"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { checked: localToggle, className: "data-[state=checked]:bg-yellow-500", onCheckedChange: setLocalToggle })
        ] }) }),
        devEnabled && /* @__PURE__ */ jsxRuntimeExports.jsx(VoiceDevSettings, { inProject }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mb-3 text-sm font-medium", children: i18n._(
            /*i18n*/
            {
              id: "ivdhsq"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(ExperimentChoices, {})
        ] }),
        inProject && /* @__PURE__ */ jsxRuntimeExports.jsx(LocalProjectToolPanel, {}),
        /* @__PURE__ */ jsxRuntimeExports.jsx(EditPageControl, {}),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
              /*i18n*/
              {
                id: "k7R_ll"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: i18n._(
              /*i18n*/
              {
                id: "n2YqBZ"
              }
            ) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { "aria-label": i18n._(
            /*i18n*/
            {
              id: "k7R_ll"
            }
          ), checked: agentLight, className: "shrink-0 data-[state=checked]:bg-yellow-500", onCheckedChange: setAgentLight })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
              /*i18n*/
              {
                id: "c6AoPd"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: i18n._(
              /*i18n*/
              {
                id: "LEIyJt"
              }
            ) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { "aria-label": i18n._(
            /*i18n*/
            {
              id: "c6AoPd"
            }
          ), checked: agentWindowGlow, className: "shrink-0 data-[state=checked]:bg-yellow-500", disabled: !agentLight, onCheckedChange: setAgentWindowGlow })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-between gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
            /*i18n*/
            {
              id: "Q1fLA5"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { checked: reactScanEnabled, className: "data-[state=checked]:bg-yellow-500", onCheckedChange: setReactScanToggle })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
              /*i18n*/
              {
                id: "neGhV0"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: i18n._(
              /*i18n*/
              {
                id: "C-wjb_"
              }
            ) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { checked: transcriptionOverlayEnabled, className: "data-[state=checked]:bg-yellow-500", onCheckedChange: setTranscriptionOverlayFlag })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
              /*i18n*/
              {
                id: "Hrl_Qf"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: i18n._(
              /*i18n*/
              {
                id: "H6EYtr"
              }
            ) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { checked: tieredPaywall, className: "data-[state=checked]:bg-yellow-500", onCheckedChange: setTieredPaywallFlag })
        ] }) }),
        canUseDesktopExperiments && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary flex items-center gap-2 text-sm font-medium", children: [
              i18n._(
                /*i18n*/
                {
                  id: "6W-kO5"
                }
              ),
              /* @__PURE__ */ jsxRuntimeExports.jsx(DevBadge, {})
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: i18n._(
              /*i18n*/
              {
                id: "OuRtc8"
              }
            ) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Switch, { "aria-label": i18n._(
            /*i18n*/
            {
              id: "6W-kO5"
            }
          ), checked: onDemandTranscriptionEnabled, className: "shrink-0 data-[state=checked]:bg-yellow-500", onCheckedChange: setOnDemandTranscriptionFlag })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(AcpStateMockSection, {}),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "space-y-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs font-medium", children: i18n._(
            /*i18n*/
            {
              id: "ltI3C7"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: (value) => setSelectedAgentModel(value), value: selectedAgentModel, children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { className: "w-[320px]", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(SelectContent, { children: SUPPORTED_MODELS.map((model) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: model.value, children: model.label }, model.value)) })
          ] })
        ] }),
        inProject && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "space-y-1.5", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-xs font-medium", children: i18n._(
              /*i18n*/
              {
                id: "LYzbQ2"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: setActiveTool, value: activeTool, children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { className: "w-[320px]", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
              /* @__PURE__ */ jsxRuntimeExports.jsx(SelectContent, { children: tools.map((tool) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { value: tool.id, children: tool.label }, tool.id)) })
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-surface-tint rounded-lg border border-white/8 p-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start gap-3", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "bg-background flex size-9 shrink-0 items-center justify-center rounded-md border border-white/8", children: active.icon }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-w-0", children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: active.label }) })
          ] }) }),
          activeTool === motionGraphicExportTool.id && /* @__PURE__ */ jsxRuntimeExports.jsx(MotionGraphicExportToolPanel, {}),
          activeTool === shaderCodeExportTool.id && /* @__PURE__ */ jsxRuntimeExports.jsx(ShaderCodeExportToolPanel, {})
        ] })
      ] })
    ] }) })
  ] });
}
function AcpStateMockSection() {
  useLingui();
  const activeId = useAcpMockScenarioId();
  useDesktopDevOnly();
  const [fixtureRunning, setFixtureRunning] = reactExports.useState(false);
  const [fixtureTrace, setFixtureTrace] = reactExports.useState(null);
  [{
    id: "credit-unknown",
    label: i18n._(
      /*i18n*/
      {
        id: "x1pG7N"
      }
    )
  }, {
    id: "credit-result",
    label: i18n._(
      /*i18n*/
      {
        id: "eG5vlP"
      }
    )
  }, {
    id: "billing-provider",
    label: i18n._(
      /*i18n*/
      {
        id: "qsUjj7"
      }
    )
  }, {
    id: "billing-status",
    label: i18n._(
      /*i18n*/
      {
        id: "3ddCE0"
      }
    )
  }, {
    id: "next-request",
    label: i18n._(
      /*i18n*/
      {
        id: "EhwFFW"
      }
    )
  }];
  const groups = [...new Set(ACP_MOCK_SCENARIOS.map((entry) => entry.group))];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-tint space-y-3 rounded-lg border border-white/8 p-3", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start justify-between gap-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-sm font-medium", children: i18n._(
          /*i18n*/
          {
            id: "fXHust"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs leading-relaxed", children: i18n._(
          /*i18n*/
          {
            id: "rhneVd"
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "h-7 shrink-0 px-2.5", disabled: !activeId, onClick: () => setAcpMockScenario(null), size: "sm", type: "button", variant: "outline", children: i18n._(
        /*i18n*/
        {
          id: "xCJdfg"
        }
      ) })
    ] }),
    groups.map((group) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1.5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs font-medium", children: group }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-1.5", children: ACP_MOCK_SCENARIOS.filter((entry) => entry.group === group).map((entry) => /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "h-7 px-2.5 text-xs", onClick: () => setAcpMockScenario(activeId === entry.id ? null : entry.id), size: "sm", type: "button", variant: activeId === entry.id ? "default" : "outline", children: entry.label }, entry.id)) })
    ] }, group)),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-1.5 border-t border-white/8 pt-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-xs font-medium", children: i18n._(
        /*i18n*/
        {
          id: "7Ha9xA"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-caption leading-4", children: i18n._(
        /*i18n*/
        {
          id: "62F5oa"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-1.5", children: CHAT_ERROR_MOCKS.map((entry) => /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "h-7 px-2.5 text-xs", onClick: () => {
        if (!pushChatErrorMock(entry.id)) {
          toast.error(i18n._(
            /*i18n*/
            {
              id: "BVH15K"
            }
          ));
        }
      }, size: "sm", type: "button", variant: "outline", children: entry.label }, entry.id)) })
    ] }),
    false
  ] });
}
export {
  DevtoolsPanel
};
