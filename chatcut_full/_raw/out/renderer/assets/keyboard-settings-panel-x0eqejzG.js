import { e as useLingui, r as reactExports, j as jsxRuntimeExports, fV as Dialog, fW as DialogContent, fY as DialogTitle, i as i18n, B as Button, n as cn, fQ as X, T as Tooltip, l as TooltipTrigger, m as TooltipContent, eG as isTimelineFamiliarityEnabled, g0 as isApplePlatform, L as LoaderCircle, o as useEditorI18n, ol as useGeneralPreferences, om as useTimelineFamiliarityEnabled, eF as getTimelineFamiliarity, E as getDesktopBridge, fX as DialogHeader, fZ as DialogDescription, em as toast } from "./index-B3mT3MQl.js";
import { D as DropdownMenu, i as DropdownMenuTrigger, j as DropdownMenuContent, k as DropdownMenuItem, q as DropdownMenuSub, t as DropdownMenuSubTrigger, v as DropdownMenuSubContent } from "./agent-onboarding-state-D13nu59t.js";
import { I as Input } from "./input-ChuHWlkp.js";
import { S as Select, f as SelectTrigger, h as SelectValue, i as SelectContent, j as SelectItem, b0 as SelectSeparator, E as Ellipsis } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { mo as bindingsEqual, mp as isShortcutFallback, mq as shortcutScopeMatches, mr as shortcutWhenMatches, ms as getActionDefinition, bE as suspendDispatcher, mt as formatBindingForPersistence, a$ as Plus, mu as getCanonicalKey, mv as getShortcutExtensions, c9 as useEditorPreferences, mw as useShortcutKeyboardLayout, mx as resolveShortcutPresetId, my as getEffectiveBindingsMap, mz as TIMELINE_FAMILIARITY_SHORTCUT_ACTIONS, mA as SHORTCUT_PRESETS, mB as hasShortcutAction, mg as SELECT_TRIGGER, ml as SELECT_ITEM, mm as choosableShortcutPresets, mC as Keyboard, mh as ICON_BUTTON, mD as HeaderActions, mk as ISLAND, bB as Search, bN as SegmentedControl, mE as SettingsFooter, mF as normalizeShortcutOverrides, mG as isShortcutPresetNameTaken, cC as getShortcutPreferencesState, mH as getEffectiveBindings } from "./app-layout-DcAoVnas.js";
import { c as checkDenylist, a as getShortcutKeys } from "./shortcut-denylist-DU62wi6V.js";
import { s as spokenBinding, B as BindingKeys, p as physicalModifiers, K as Keycap, m as modifierLegend, F as FOCUS_RING, b as bindingKeyTargets, l as layerSignature, o as orderModifiers, k as keyLegend, a as bindingSearchText } from "./shortcut-keycap-BBfvl7RT.js";
import { C as CircleAlert, R as RotateCcw } from "./links-oebO_N5l.js";
import "./payment-api-C__9OIQe.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
function SaveShortcutPresetDialog({
  defaultName,
  errorMessage,
  existingNames,
  isSaving = false,
  mode = "save",
  onCancel,
  onCloseAutoFocus,
  onSave,
  open
}) {
  useLingui();
  const [name, setName] = reactExports.useState(defaultName);
  reactExports.useEffect(() => {
    if (open) setName(defaultName);
  }, [defaultName, open]);
  const trimmed = name.trim();
  const normalizedExistingNames = reactExports.useMemo(() => new Set(existingNames.map(normalizePresetName)), [existingNames]);
  const nameTaken = trimmed.length > 0 && normalizedExistingNames.has(normalizePresetName(trimmed));
  const isValid = trimmed.length > 0 && trimmed.length <= 64 && !nameTaken;
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { onOpenChange: (v) => !v && onCancel(), open, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { "aria-describedby": void 0, className: "w-[340px] font-sans sm:max-w-[340px]", layout: "compact", onCloseAutoFocus, showCloseButton: false, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(DialogTitle, { children: mode === "rename" ? i18n._(
      /*i18n*/
      {
        id: "D75sQI"
      }
    ) : i18n._(
      /*i18n*/
      {
        id: "pwRlHG"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-1.5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { "aria-describedby": nameTaken ? "preset-name-error" : errorMessage ? "preset-save-error" : void 0, "aria-invalid": nameTaken, "aria-label": i18n._(
        /*i18n*/
        {
          id: "V3MCts"
        }
      ), autoFocus: true, className: "border-divider-strong focus-visible:border-primary/60 focus-visible:ring-primary/50 aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/30 text-ui-body md:text-ui-body h-8 rounded-md border px-2.5 shadow-none", onChange: (e) => setName(e.target.value), onKeyDown: (e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing && isValid && !isSaving) onSave(trimmed);
      }, value: name }),
      nameTaken && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive text-ui-label", id: "preset-name-error", children: i18n._(
        /*i18n*/
        {
          id: "74dbLd"
        }
      ) }),
      errorMessage && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-destructive text-ui-label", id: "preset-save-error", role: "alert", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: i18n._(
          /*i18n*/
          {
            id: "UDRTbE"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mt-0.5 break-words", children: errorMessage })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-end gap-1.5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 text-ui-body h-7 px-3", onClick: onCancel, variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "dEgA5A"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 text-ui-body h-7 px-3.5", disabled: !isValid || isSaving, onClick: () => onSave(trimmed), variant: "default", children: isSaving ? i18n._(
        /*i18n*/
        {
          id: "XvjC4F"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "tfDRzk"
        }
      ) })
    ] })
  ] }) });
}
function normalizePresetName(name) {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
function findConflicts(candidate, candidateContext, existing, ignoreActionId, opts) {
  if (isEmptyBinding(candidate)) return null;
  const conflicts = [];
  for (const entry of existing) {
    if (ignoreActionId !== void 0 && entry.actionId === ignoreActionId) {
      continue;
    }
    if (isEmptyBinding(entry.binding)) continue;
    if (!bindingsEqual(candidate, entry.binding, opts)) continue;
    if (isShortcutFallback(candidateContext, entry) || isShortcutFallback(entry, candidateContext)) continue;
    const pairConflicts = pairwiseConflictScopes(candidateContext, entry, ignoreActionId);
    if (pairConflicts.length === 0) continue;
    const first = pairConflicts[0];
    if (conflicts.some((conflict) => conflict.actionIds.includes(entry.actionId))) continue;
    conflicts.push({
      actionIds: [entry.actionId],
      binding: candidate,
      scope: first.scope,
      severity: first.severity
    });
  }
  if (!conflicts.length) return null;
  const primary = conflicts.find((conflict) => conflict.severity === "blocking") ?? conflicts[0];
  return {
    ...primary,
    actionIds: [...new Set(conflicts.flatMap((conflict) => conflict.actionIds))]
  };
}
function isEmptyBinding(binding) {
  if (binding.type === "key") {
    return binding.key.trim() === "";
  }
  if (binding.sequence.length === 0) return true;
  const first = binding.sequence[0];
  return !first || first.key.trim() === "";
}
function pairwiseConflictScopes(contextA, contextB, actionIdA) {
  const setA = new Set(contextA.scopes);
  const setB = new Set(contextB.scopes);
  const aHasGlobal = setA.has("global");
  const bHasGlobal = setB.has("global");
  const out = [];
  for (const s of setA) {
    if (setB.has(s)) {
      out.push({
        scope: s,
        severity: "blocking"
      });
    }
  }
  if (aHasGlobal) {
    for (const s of setB) {
      if (s === "global") continue;
      if (setA.has(s)) continue;
      out.push({
        scope: s,
        severity: "warning"
      });
    }
  }
  if (bHasGlobal) {
    for (const s of setA) {
      if (s === "global") continue;
      if (setB.has(s)) continue;
      if (out.some((c) => c.scope === s)) continue;
      out.push({
        scope: s,
        severity: "warning"
      });
    }
  }
  return out.filter(({
    scope
  }) => {
    const currentScope = scope === "global" ? null : scope;
    return shortcutScopeMatches(contextA.scopes, currentScope, actionIdA) && shortcutScopeMatches(contextB.scopes, currentScope, contextB.actionId) && [false, true].some((hasSelection) => shortcutWhenMatches(contextA.when, currentScope, hasSelection) && shortcutWhenMatches(contextB.when, currentScope, hasSelection));
  });
}
const DECISION_KEYS = /* @__PURE__ */ new Set([" ", "ArrowLeft", "ArrowRight", "Enter", "Tab"]);
const MODIFIER_KEYS = /* @__PURE__ */ new Set(["Alt", "AltGraph", "Control", "Meta", "OS", "Shift"]);
function ShortcutCommandRow({
  actionId,
  armed,
  bindings,
  captureSlot,
  conflicts,
  existing,
  getActionLabel,
  hintId,
  isModified,
  isTabStop,
  label,
  onAssign,
  onBeginCapture,
  onEndCapture,
  onFocusRow,
  onMoveFocus,
  onPreview,
  onRemove,
  onReset,
  scopeLabel
}) {
  useLingui();
  const rowRef = reactExports.useRef(null);
  const reassignRef = reactExports.useRef(null);
  const [pending, setPending] = reactExports.useState(null);
  const [heldModifiers, setHeldModifiers] = reactExports.useState([]);
  const definition = getActionDefinition(actionId);
  const isCapturing = captureSlot !== null;
  const awaitingDecision = Boolean(pending?.conflict);
  const armedIndex = armed ? bindings.findIndex((binding) => bindingsEqual(binding, armed.binding)) : -1;
  const offered = armed?.assignable && armedIndex < 0 && !isCapturing ? armed.binding : null;
  const endCapture = reactExports.useCallback(() => {
    setPending(null);
    setHeldModifiers([]);
    const row = rowRef.current;
    if (row?.contains(document.activeElement)) {
      row.focus({
        preventScroll: true
      });
    }
    onEndCapture();
  }, [onEndCapture]);
  const assign = reactExports.useCallback((binding, reassignFrom) => {
    if (captureSlot === null) return;
    onAssign({
      binding,
      reassignFrom,
      slot: captureSlot
    });
    endCapture();
  }, [captureSlot, endCapture, onAssign]);
  reactExports.useEffect(() => {
    if (isCapturing) return;
    setPending(null);
    setHeldModifiers([]);
  }, [isCapturing]);
  reactExports.useEffect(() => {
    if (!isCapturing) return;
    const handlePointerDown = (event) => {
      const target = event.target;
      if (target instanceof Node && rowRef.current?.contains(target)) return;
      endCapture();
    };
    window.addEventListener("pointerdown", handlePointerDown, {
      capture: true
    });
    return () => window.removeEventListener("pointerdown", handlePointerDown, {
      capture: true
    });
  }, [endCapture, isCapturing]);
  reactExports.useEffect(() => {
    if (!isCapturing) return;
    const resumeDispatcher = suspendDispatcher();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        endCapture();
        return;
      }
      if (awaitingDecision && !event.altKey && !event.ctrlKey && !event.metaKey && DECISION_KEYS.has(event.key)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const canonical = getCanonicalKey(event);
      setHeldModifiers(canonical.modifiers);
      if (MODIFIER_KEYS.has(event.key)) return;
      if (!canonical.key) return;
      const binding = {
        key: canonical.key,
        modifiers: canonical.modifiers,
        type: "key"
      };
      const denylist = checkDenylist(binding);
      if (denylist) {
        setPending({
          binding,
          conflict: null,
          deniedReason: denylist.reason
        });
        return;
      }
      const conflict2 = findConflicts(binding, definition, existing, actionId);
      if (conflict2) {
        setPending({
          binding,
          conflict: conflict2,
          deniedReason: null
        });
        return;
      }
      assign(binding, []);
    };
    const handleKeyUp = (event) => {
      setHeldModifiers(getCanonicalKey(event).modifiers);
    };
    const handleBlur = () => endCapture();
    window.addEventListener("keydown", handleKeyDown, {
      capture: true
    });
    window.addEventListener("keyup", handleKeyUp, {
      capture: true
    });
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, {
        capture: true
      });
      window.removeEventListener("keyup", handleKeyUp, {
        capture: true
      });
      window.removeEventListener("blur", handleBlur);
      resumeDispatcher();
    };
  }, [actionId, assign, awaitingDecision, definition, endCapture, existing, isCapturing]);
  reactExports.useEffect(() => {
    if (awaitingDecision) reassignRef.current?.focus();
  }, [awaitingDecision, pending]);
  const removeAt = (index) => {
    rowRef.current?.focus({
      preventScroll: true
    });
    onPreview(null);
    onRemove(index);
  };
  const assignOffered = (binding) => {
    const found = findConflicts(binding, definition, existing, actionId);
    if (!found) {
      rowRef.current?.focus({
        preventScroll: true
      });
      onAssign({
        binding,
        reassignFrom: [],
        slot: "new"
      });
      return;
    }
    setPending({
      binding,
      conflict: found,
      deniedReason: null
    });
    onBeginCapture("new");
  };
  const handleRowKeyDown = (event) => {
    if (isCapturing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      onMoveFocus(event.currentTarget, event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      onMoveFocus(event.currentTarget, event.key === "Home" ? "first" : "last");
      return;
    }
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault();
      onBeginCapture(bindings.length > 0 ? 0 : "new");
    }
  };
  const rowConflicts = bindings.map((binding) => conflicts?.get(formatBindingForPersistence(binding)) ?? null);
  const sharedWith = [...new Set(rowConflicts.flatMap((conflict2) => conflict2?.actionIds ?? []))].map(getActionLabel).join(", ");
  const spoken = bindings.length > 0 ? bindings.map(spokenBinding).join(", ") : i18n._(
    /*i18n*/
    {
      id: "7BAOFm"
    }
  );
  const conflict = pending?.conflict ?? null;
  const conflictNames = conflict ? conflict.actionIds.map(getActionLabel).join(", ") : "";
  const deniedReason = pending?.deniedReason ?? "";
  const leavesUnassigned = conflict !== null && conflict.actionIds.some((otherId) => !existing.some((entry) => entry.actionId === otherId && !bindingsEqual(entry.binding, conflict.binding)));
  const captureReadout = pending ? /* @__PURE__ */ jsxRuntimeExports.jsx(BindingKeys, { binding: pending.binding, tone: pending.deniedReason ? "denied" : "conflict" }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    physicalModifiers(heldModifiers).map((modifier) => /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { tone: "listening", children: modifierLegend(modifier).glyph }, modifier)),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary text-ui-label px-0.5 font-medium", children: i18n._(
      /*i18n*/
      {
        id: "wirP4l"
      }
    ) })
  ] });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { "aria-label": `${label}: ${spoken}`, className: cn("group/row border-divider relative scroll-mt-7 border-b px-4 outline-none last:border-b-0 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/70", isCapturing ? "bg-foreground/[0.05]" : armedIndex >= 0 ? "bg-primary/[0.07]" : "hover:bg-foreground/[0.03]"), "data-action-id": actionId, "data-on-active-key": armedIndex >= 0 ? "true" : void 0, "data-shortcut-row": "true", onFocus: onFocusRow, onKeyDown: handleRowKeyDown, ref: rowRef, tabIndex: isTabStop ? 0 : -1, children: [
    isModified && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "bg-primary absolute top-[17px] left-1.5 size-1.5 rounded-full", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "sr-only", children: i18n._(
      /*i18n*/
      {
        id: "tgWuMB"
      }
    ) }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid min-h-10 grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_28px] items-center gap-x-4 py-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-primary text-ui-body truncate", children: label }),
        scopeLabel && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-tertiary text-ui-label truncate", children: scopeLabel }),
        sharedWith && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-text-secondary text-ui-label flex items-center gap-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(CircleAlert, { "aria-hidden": "true", className: "text-warning size-3 shrink-0" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "truncate", children: i18n._(
            /*i18n*/
            {
              id: "M15sIO",
              values: {
                sharedWith
              }
            }
          ) })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-w-0 flex-wrap items-center gap-1", children: [
        bindings.map((binding, index) => {
          const capturingHere = captureSlot === index;
          return /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: cn("group/chip inline-flex h-7 items-center rounded-md", capturingHere && "bg-primary/10 ring-primary ring-1"), children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-describedby": hintId, "aria-label": `${i18n._(
              /*i18n*/
              {
                id: "pe1jog"
              }
            )}: ${spokenBinding(binding)}`, className: cn("inline-flex h-7 min-w-7 items-center gap-1 rounded-md px-1", FOCUS_RING, !capturingHere && "hover:bg-surface-tint-hover"), onBlur: () => onPreview(null), onClick: () => capturingHere ? endCapture() : onBeginCapture(index), onFocus: () => onPreview(binding), onKeyDown: (event) => {
              if (isCapturing) return;
              if (event.key !== "Backspace" && event.key !== "Delete") {
                return;
              }
              event.preventDefault();
              removeAt(index);
            }, onMouseEnter: () => onPreview(binding), onMouseLeave: () => onPreview(null), tabIndex: isTabStop ? 0 : -1, type: "button", children: capturingHere ? captureReadout : /* @__PURE__ */ jsxRuntimeExports.jsx(BindingKeys, { binding, tone: rowConflicts[index] ? "conflict" : index === armedIndex ? "listening" : "default" }) }),
            !capturingHere && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
              /*i18n*/
              {
                id: "4kmwuu"
              }
            ), className: "text-text-tertiary hover:text-text-primary mr-0.5 inline-flex size-5 items-center justify-center rounded-sm opacity-0 transition-opacity group-hover/chip:opacity-100", onClick: () => removeAt(index), tabIndex: -1, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": "true", className: "size-3" }) })
          ] }, index);
        }),
        offered && /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-label": `${bindings.length === 0 ? i18n._(
          /*i18n*/
          {
            id: "42jrLz"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "uA30QF"
          }
        )}: ${label}, ${spokenBinding(offered)}`, className: cn("border-primary/60 text-text-secondary hover:bg-primary/10 hover:text-text-primary inline-flex h-7 items-center gap-1 rounded-md border border-dashed pr-1 pl-1.5", FOCUS_RING, bindings.length > 0 && "opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100"), onClick: () => assignOffered(offered), tabIndex: isTabStop ? 0 : -1, type: "button", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { "aria-hidden": "true", className: "size-3.5" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(BindingKeys, { binding: offered, tone: "listening" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": `${bindings.length === 0 ? i18n._(
          /*i18n*/
          {
            id: "42jrLz"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "uA30QF"
          }
        )}: ${label}`, className: cn("inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-ui-label", FOCUS_RING, captureSlot === "new" ? "bg-primary/10 ring-primary ring-1" : bindings.length === 0 ? "border-divider-strong text-text-secondary hover:bg-surface-tint hover:text-text-primary border border-dashed px-2" : "text-text-tertiary hover:bg-surface-tint hover:text-text-primary opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100"), onClick: () => captureSlot === "new" ? endCapture() : onBeginCapture("new"), tabIndex: isTabStop ? 0 : -1, type: "button", children: captureSlot === "new" ? captureReadout : bindings.length === 0 ? i18n._(
          /*i18n*/
          {
            id: "42jrLz"
          }
        ) : /* @__PURE__ */ jsxRuntimeExports.jsx(Plus, { "aria-hidden": "true", className: "size-3.5" }) })
      ] }),
      isModified ? /* @__PURE__ */ jsxRuntimeExports.jsxs(Tooltip, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(TooltipTrigger, { asChild: true, children: /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "L-rMC9"
          }
        ), className: cn("text-text-tertiary hover:bg-surface-tint hover:text-text-primary inline-flex size-7 items-center justify-center rounded-md", FOCUS_RING), onClick: onReset, tabIndex: isTabStop ? 0 : -1, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(RotateCcw, { "aria-hidden": "true", className: "size-3.5" }) }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(TooltipContent, { children: i18n._(
          /*i18n*/
          {
            id: "L-rMC9"
          }
        ) })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": "true" })
    ] }),
    isCapturing && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-ui-label flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-2.5 leading-5", children: [
      deniedReason ? /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "min-w-0 flex-1", role: "alert", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-destructive font-medium", children: i18n._(
          /*i18n*/
          {
            id: "WHOOzR",
            values: {
              deniedReason
            }
          }
        ) }),
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary", children: i18n._(
          /*i18n*/
          {
            id: "otuby0"
          }
        ) })
      ] }) : conflict ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "min-w-0 flex-1", role: "alert", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary font-medium", children: i18n._(
            /*i18n*/
            {
              id: "wPUdDr",
              values: {
                conflictNames
              }
            }
          ) }),
          " ",
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary", children: leavesUnassigned ? i18n._(
            /*i18n*/
            {
              id: "koEKEU"
            }
          ) : i18n._(
            /*i18n*/
            {
              id: "lxBmHf"
            }
          ) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 h-7 px-2.5 text-xs", onClick: () => assign(conflict.binding, conflict.actionIds), ref: reassignRef, size: "sm", children: i18n._(
          /*i18n*/
          {
            id: "9CSaDU"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 h-7 px-2.5 text-xs", onClick: () => assign(conflict.binding, []), size: "sm", variant: "ghost", children: i18n._(
          /*i18n*/
          {
            id: "rnSX0p"
          }
        ) })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary min-w-0 flex-1", role: "status", children: i18n._(
        /*i18n*/
        {
          id: "q9WpdL",
          values: {
            label
          }
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 h-7 px-2.5 text-xs", onClick: endCapture, size: "sm", variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "dEgA5A"
        }
      ) })
    ] })
  ] });
}
function getShortcutGroups(presetId) {
  return [{
    id: "playback",
    label: i18n._(
      /*i18n*/
      {
        id: "gtQk6c"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "WuiqB8"
        }
      ),
      id: "play-pause",
      keys: getShortcutKeys("play-pause", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "0dB9T3"
        }
      ),
      id: "shuttle-back",
      keys: getShortcutKeys("shuttle-back", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "YwS_OT"
        }
      ),
      id: "shuttle-pause",
      keys: getShortcutKeys("shuttle-pause", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "WHDvXj"
        }
      ),
      id: "shuttle-fwd",
      keys: getShortcutKeys("shuttle-fwd", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "hnFyCe"
        }
      ),
      id: "shuttle-jog-back",
      keys: getShortcutKeys("shuttle-jog-back", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "9_ZN6K"
        }
      ),
      id: "shuttle-jog-fwd",
      keys: getShortcutKeys("shuttle-jog-fwd", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "FfzSwY"
        }
      ),
      id: "seek-back",
      keys: getShortcutKeys("seek-back", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "hePHMA"
        }
      ),
      id: "seek-fwd",
      keys: getShortcutKeys("seek-fwd", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "EKsA-w"
        }
      ),
      id: "seek-back-sec",
      keys: getShortcutKeys("seek-back-sec", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "KAAdC-"
        }
      ),
      id: "seek-fwd-sec",
      keys: getShortcutKeys("seek-fwd-sec", presetId)
    }]
  }, {
    id: "canvas",
    label: i18n._(
      /*i18n*/
      {
        id: "Zty_IJ"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "6ANATS"
        }
      ),
      id: "canvas-nudge-left",
      keys: getShortcutKeys("canvas-nudge-left", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "GfWJOe"
        }
      ),
      id: "canvas-nudge-right",
      keys: getShortcutKeys("canvas-nudge-right", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "FcFKXG"
        }
      ),
      id: "canvas-nudge-up",
      keys: getShortcutKeys("canvas-nudge-up", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "-1PzkR"
        }
      ),
      id: "canvas-nudge-down",
      keys: getShortcutKeys("canvas-nudge-down", presetId)
    }]
  }, {
    id: "edit",
    label: i18n._(
      /*i18n*/
      {
        id: "ePK91l"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "9uI_rE"
        }
      ),
      id: "undo",
      keys: getShortcutKeys("undo", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "H3oH0g"
        }
      ),
      id: "redo",
      keys: getShortcutKeys("redo", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "wEIDnq"
        }
      ),
      id: "toggle-clip-enabled",
      keys: getShortcutKeys("toggle-clip-enabled", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "AJiMJz"
        }
      ),
      id: "enable-clips",
      keys: getShortcutKeys("enable-clips", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "Vhcxsi"
        }
      ),
      id: "disable-clips",
      keys: getShortcutKeys("disable-clips", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "d0KtGO"
        }
      ),
      id: "split-all",
      keys: getShortcutKeys("split-all", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "rz1ANd"
        }
      ),
      id: "ripple-trim-start",
      keys: getShortcutKeys("ripple-trim-start", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "4dOd9W"
        }
      ),
      id: "ripple-trim-end",
      keys: getShortcutKeys("ripple-trim-end", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "3yiBOb"
        }
      ),
      id: "trim-start-normal",
      keys: getShortcutKeys("trim-start-normal", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "Q_cGb0"
        }
      ),
      id: "trim-end-normal",
      keys: getShortcutKeys("trim-end-normal", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "r1050Q"
        }
      ),
      id: "ripple-delete",
      keys: getShortcutKeys("ripple-delete", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "duXJll"
        }
      ),
      id: "paste-insert",
      keys: getShortcutKeys("paste-insert", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "I6SWEy"
        }
      ),
      id: "split",
      keys: getShortcutKeys("split", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "EnwVXY"
        }
      ),
      id: "trim-start",
      keys: getShortcutKeys("trim-start", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "IupRq4"
        }
      ),
      id: "trim-end",
      keys: getShortcutKeys("trim-end", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "MWzkNk"
        }
      ),
      id: "select-nearest-edit",
      keys: getShortcutKeys("select-nearest-edit", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "xwFzUT"
        }
      ),
      id: "toggle-edit-side",
      keys: getShortcutKeys("toggle-edit-side", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "S4_Qst"
        }
      ),
      id: "nudge-left",
      keys: getShortcutKeys("nudge-left", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "UfYK84"
        }
      ),
      id: "nudge-right",
      keys: getShortcutKeys("nudge-right", presetId)
    }, {
      description: isTimelineFamiliarityEnabled() ? i18n._(
        /*i18n*/
        {
          id: "NjUHxu"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "6WDgAc"
        }
      ),
      id: "move-left-boundary",
      keys: getShortcutKeys("move-left-boundary", presetId)
    }, {
      description: isTimelineFamiliarityEnabled() ? i18n._(
        /*i18n*/
        {
          id: "YyG12V"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "dvzuJs"
        }
      ),
      id: "move-right-boundary",
      keys: getShortcutKeys("move-right-boundary", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "cnGeoo"
        }
      ),
      id: "delete",
      keys: getShortcutKeys("delete", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "kntDzb"
        }
      ),
      id: "ripple-delete-all-tracks",
      keys: getShortcutKeys("ripple-delete-all-tracks", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "wgNoIs"
        }
      ),
      id: "select-all",
      keys: getShortcutKeys("select-all", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "x5qNzS"
        }
      ),
      id: "select-after",
      keys: getShortcutKeys("select-after", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "euc6Ns"
        }
      ),
      id: "duplicate",
      keys: getShortcutKeys("duplicate", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "he3ygx"
        }
      ),
      id: "copy",
      keys: getShortcutKeys("copy", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "cCd8Bs"
        }
      ),
      id: "cut",
      keys: getShortcutKeys("cut", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "HzVv6g"
        }
      ),
      id: "paste",
      keys: getShortcutKeys("paste", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "AXVgwo"
        }
      ),
      id: "paste-effects",
      keys: getShortcutKeys("paste-effects", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "PvxSVD"
        }
      ),
      id: "save-version",
      keys: getShortcutKeys("save-version", presetId)
    }]
  }, {
    id: "navigation",
    label: i18n._(
      /*i18n*/
      {
        id: "UxKoFf"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "dxR9on"
        }
      ),
      id: "prev-edit",
      keys: getShortcutKeys("prev-edit", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "JU2Ucq"
        }
      ),
      id: "next-edit",
      keys: getShortcutKeys("next-edit", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "x1E32t"
        }
      ),
      id: "move-up",
      keys: getShortcutKeys("move-up", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "ZvdaMB"
        }
      ),
      id: "move-down",
      keys: getShortcutKeys("move-down", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "O04mvg"
        }
      ),
      id: "zone-in",
      keys: getShortcutKeys("zone-in", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "_-5MoC"
        }
      ),
      id: "zone-out",
      keys: getShortcutKeys("zone-out", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "Ag5_SN"
        }
      ),
      id: "zone-clip",
      keys: getShortcutKeys("zone-clip", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "F8RiaS"
        }
      ),
      id: "zone-selection",
      keys: getShortcutKeys("zone-selection", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "-sLvWV"
        }
      ),
      id: "zone-clear",
      keys: getShortcutKeys("zone-clear", presetId)
    }]
  }, {
    id: "markers",
    label: i18n._(
      /*i18n*/
      {
        id: "Rcw29-"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "BtDEld"
        }
      ),
      id: "marker-add",
      keys: getShortcutKeys("marker-add", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "_zXtx6"
        }
      ),
      id: "marker-shortcut-add-and-open",
      keys: getShortcutKeys("marker-shortcut-add-and-open", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "pv14Nz"
        }
      ),
      id: "marker-modify-at-playhead",
      keys: getShortcutKeys("marker-modify-at-playhead", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "SKo8Gj"
        }
      ),
      id: "marker-delete-at-playhead",
      keys: getShortcutKeys("marker-delete-at-playhead", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "bHKNel"
        }
      ),
      id: "marker-prev",
      keys: getShortcutKeys("marker-prev", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "gbEJxa"
        }
      ),
      id: "marker-next",
      keys: getShortcutKeys("marker-next", presetId)
    }]
  }, {
    id: "view",
    label: i18n._(
      /*i18n*/
      {
        id: "jpctdh"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "Tz0i8g"
        }
      ),
      id: "open-settings",
      keys: getShortcutKeys("open-settings", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "HayZue"
        }
      ),
      id: "fullscreen",
      keys: getShortcutKeys("fullscreen", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "77Emn0"
        }
      ),
      id: "keyboard-shortcuts",
      keys: getShortcutKeys("keyboard-shortcuts", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "wNfz9O"
        }
      ),
      id: "toggle-inspector",
      keys: getShortcutKeys("toggle-inspector", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "ujIKEK"
        }
      ),
      id: "zoom-in",
      keys: getShortcutKeys("zoom-in", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "EFRpwH"
        }
      ),
      id: "zoom-out",
      keys: getShortcutKeys("zoom-out", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "_xummz"
        }
      ),
      id: "zoom-fit",
      keys: getShortcutKeys("zoom-fit", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "w-TEqB"
        }
      ),
      id: "snapping",
      keys: getShortcutKeys("snapping", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "9wNIyT"
        }
      ),
      id: "linked-selection",
      keys: getShortcutKeys("linked-selection", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "afNP8t"
        }
      ),
      id: "link-clips",
      keys: getShortcutKeys("link-clips", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "HMfx0X"
        }
      ),
      id: "selection-mode",
      keys: getShortcutKeys("selection-mode", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "egxBpX"
        }
      ),
      id: "ask-ai",
      keys: getShortcutKeys("ask-ai", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "hIQkLb"
        }
      ),
      id: "new-chat",
      keys: getShortcutKeys("new-chat", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "vBiulE"
        }
      ),
      id: "next-chat",
      keys: getShortcutKeys("next-chat", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "RCsICd"
        }
      ),
      id: "prev-chat",
      keys: getShortcutKeys("prev-chat", presetId)
    }]
  }, {
    id: "keyframes",
    label: i18n._(
      /*i18n*/
      {
        id: "_0P3M_"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "1MlbcV"
        }
      ),
      id: "toggle-keyframe-tray",
      keys: getShortcutKeys("toggle-keyframe-tray", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "-abLFP"
        }
      ),
      id: "keyframe-tray-view-toggle",
      keys: getShortcutKeys("keyframe-tray-view-toggle", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "fOvJxu"
        }
      ),
      id: "keyframe-ease-in-out",
      keys: getShortcutKeys("keyframe-ease-in-out", presetId)
    }]
  }, {
    id: "timeline-tools",
    label: i18n._(
      /*i18n*/
      {
        id: "gcBOiq"
      }
    ),
    shortcuts: [{
      description: i18n._(
        /*i18n*/
        {
          id: "9n1iKW"
        }
      ),
      id: "interaction-mode-ripple",
      keys: getShortcutKeys("interaction-mode-ripple", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "kTdN30"
        }
      ),
      id: "interaction-mode-roll",
      keys: getShortcutKeys("interaction-mode-roll", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "oAUkSl"
        }
      ),
      id: "interaction-mode-slip",
      keys: getShortcutKeys("interaction-mode-slip", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "9Dn4-L"
        }
      ),
      id: "interaction-mode-slide",
      keys: getShortcutKeys("interaction-mode-slide", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "wtM6BR"
        }
      ),
      id: "interaction-mode-position",
      keys: getShortcutKeys("interaction-mode-position", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "gradbD"
        }
      ),
      id: "main-track-magnet",
      keys: getShortcutKeys("main-track-magnet", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "VfPnrE"
        }
      ),
      id: "preview-axis",
      keys: getShortcutKeys("preview-axis", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "gW0UXE"
        }
      ),
      id: "interaction-mode-selection",
      keys: getShortcutKeys("interaction-mode-selection", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "1hvGij"
        }
      ),
      id: "interaction-mode-trim",
      keys: getShortcutKeys("interaction-mode-trim", presetId)
    }, {
      description: i18n._(
        /*i18n*/
        {
          id: "apPL1_"
        }
      ),
      id: "interaction-mode-blade",
      keys: getShortcutKeys("interaction-mode-blade", presetId)
    }]
  }, ...pluginShortcutGroups()];
}
function pluginShortcutGroups() {
  const extensions = getShortcutExtensions();
  return extensions.length ? [{
    id: "plugins",
    label: i18n._(
      /*i18n*/
      {
        id: "ohUJJM"
      }
    ),
    shortcuts: extensions.map((entry) => ({
      id: entry.definition.id,
      description: entry.getTitle(),
      keys: entry.defaultKeys.join(" / ")
    }))
  }] : [];
}
const IS_MAC$1 = isApplePlatform();
const KEY_HEIGHT_PX = 22;
const GAP_PX = 2;
const CLUSTER_GAP_PX = 8;
const MIN_UNIT_PX = 30;
const MAX_UNIT_PX = 34;
const KEY_BORDER_PX = 1;
const LEGEND_ADVANCE_EM = 0.6;
const LEGEND_FONT_PX = 12;
const LEGEND_INSET_PX = 3;
const LEGEND_MIN_FONT_PX = 12;
const SYMBOL_FONT_PX = 13;
const NO_ENTRIES = [];
const PUNCTUATION_CODES = {
  "-": "Minus",
  ",": "Comma",
  ";": "Semicolon",
  ".": "Period",
  "'": "Quote",
  "[": "BracketLeft",
  "]": "BracketRight",
  "/": "Slash",
  "\\": "Backslash",
  "=": "Equal"
};
const KEY_BASE = "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-control border font-sans tabular-nums leading-none font-medium whitespace-nowrap transition-colors select-none motion-reduce:transition-none disabled:opacity-40";
const KEY_FOCUS = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text-primary";
const KEY_TONE = {
  assigned: "border-foreground/25 bg-foreground/[0.12] text-text-primary font-semibold hover:bg-foreground/[0.18]",
  conflict: "border-warning bg-warning/20 text-text-primary font-semibold hover:bg-warning/30",
  elsewhere: "border-divider-strong text-text-secondary hover:bg-foreground/[0.06]",
  free: "border-divider text-text-secondary hover:bg-foreground/[0.06]",
  modifierOff: "border-divider-strong bg-foreground/[0.05] text-text-primary hover:bg-foreground/[0.1]",
  modifierOn: "border-primary bg-primary text-primary-foreground font-semibold",
  selected: "border-2 border-primary bg-primary/15 text-text-primary font-semibold"
};
const NUMPAD_ADD = numpadUnit("Add", "+", ["NumpadAdd", "+"]);
const NUMPAD_ENTER = numpadUnit("Enter", IS_MAC$1 ? keyLegend("Enter").glyph : "↵", ["Enter"], 1, `Numpad ${keyLegend("Enter").name}`);
const NUMPAD_SUBTRACT = numpadUnit("Subtract", "−", ["NumpadSubtract", "-"]);
const MAIN_LAYOUT = [[keyUnit("Escape", 1.5), ...Array.from({
  length: 12
}, (_, offset) => keyUnit(`F${offset + 1}`, 1.125))], [...keyUnits("`1234567890-="), keyUnit("Backspace", 2)], [keyUnit("Tab", 1.5), ...keyUnits("QWERTYUIOP[]"), keyUnit("\\", 1.5)], [keyUnit("CapsLock", 1.75), ...keyUnits("ASDFGHJKL;'"), keyUnit("Enter", 2.25)], [modifierUnit("shift", "Left", 2.25), ...keyUnits("ZXCVBNM,./"), modifierUnit("shift", "Right", 2.75)], IS_MAC$1 ? [modifierUnit("ctrl", "Left", 1.5), modifierUnit("alt", "Left", 1.25), modifierUnit("meta", "Left", 1.5), keyUnit("Space", 6.5), modifierUnit("meta", "Right", 1.5), modifierUnit("alt", "Right", 1.25), modifierUnit("ctrl", "Right", 1.5)] : [modifierUnit("ctrl", "Left", 1.5), modifierUnit("meta", "Left", 1.25), modifierUnit("alt", "Left", 1.5), keyUnit("Space", 6.5), modifierUnit("alt", "Right", 1.5), modifierUnit("meta", "Right", 1.25), modifierUnit("ctrl", "Right", 1.5)]];
const NAVIGATION_LAYOUT = [IS_MAC$1 ? [keyUnit("F13"), keyUnit("F14"), keyUnit("F15")] : [spacerUnit(3)], [IS_MAC$1 ? {
  id: "Fn",
  inert: true,
  keys: [],
  legend: "fn",
  name: "Fn",
  width: 1
} : keyUnit("Insert"), keyUnit("Home"), keyUnit("PageUp")], [keyUnit("Delete"), keyUnit("End"), keyUnit("PageDown")], [spacerUnit(3)], [spacerUnit(1), keyUnit("ArrowUp"), spacerUnit(1)], [keyUnit("ArrowLeft"), keyUnit("ArrowDown"), keyUnit("ArrowRight")]];
const NUMPAD_LAYOUT = [IS_MAC$1 ? [keyUnit("F16"), keyUnit("F17"), keyUnit("F18"), keyUnit("F19")] : [spacerUnit(4)], IS_MAC$1 ? [numpadUnit("Clear", keyLegend("Clear").glyph, ["Clear"]), numpadUnit("Equal", "=", ["="]), numpadUnit("Divide", "/", ["/"]), numpadUnit("Multiply", "*", ["*"])] : [numpadUnit("Lock", keyLegend("NumLock").glyph, ["NumLock"]), numpadUnit("Divide", "/", ["/"]), numpadUnit("Multiply", "*", ["*"]), NUMPAD_SUBTRACT], [...numpadDigits("789"), IS_MAC$1 ? NUMPAD_SUBTRACT : NUMPAD_ADD], [...numpadDigits("456"), NUMPAD_ADD], [...numpadDigits("123"), NUMPAD_ENTER], [numpadUnit("0", "0", ["0"], 2), numpadUnit("Decimal", ".", ["."]), NUMPAD_ENTER]];
const CLUSTERS = [MAIN_LAYOUT, NAVIGATION_LAYOUT, NUMPAD_LAYOUT];
const CLUSTER_UNITS = CLUSTERS.map((layout) => Math.max(...layout.map(rowUnits)));
const TOTAL_UNITS = CLUSTER_UNITS.reduce((sum, units) => sum + units, 0);
const TOTAL_KEY_GAPS = CLUSTER_UNITS.reduce((sum, units) => sum + units - 1, 0);
function buildKeyboardFace(layout) {
  const clusters = CLUSTERS.map((cluster) => cluster.map((row) => row.map((unit) => isKeyDescriptor(unit) ? layoutKey(unit, layout) : unit)));
  const rows = MAIN_LAYOUT.map((_, rowIndex) => {
    const placed = [];
    let clusterStart = 0;
    clusters.forEach((cluster, clusterIndex) => {
      let offset = clusterStart;
      (cluster[rowIndex] ?? []).forEach((unit, unitIndex) => {
        if (isKeyDescriptor(unit) && !unit.inert) {
          placed.push({
            center: offset + unit.width / 2,
            descriptor: unit,
            position: positionOf(clusterIndex, rowIndex, unitIndex)
          });
        }
        offset += unit.width;
      });
      clusterStart += CLUSTER_UNITS[clusterIndex] + 0.5;
    });
    return placed;
  });
  const keys = rows.flat();
  const idsByBindingKey = /* @__PURE__ */ new Map();
  for (const {
    descriptor
  } of keys) {
    for (const bindingKey of descriptor.keys) {
      const ids = idsByBindingKey.get(bindingKey) ?? [];
      if (!ids.includes(descriptor.id)) ids.push(descriptor.id);
      idsByBindingKey.set(bindingKey, ids);
    }
  }
  return {
    clusters,
    idsByBindingKey,
    keys,
    read: layout !== null,
    rows
  };
}
function buildKeyboardIndex(entries, face) {
  const index = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    for (const target of bindingKeyTargets(entry.binding)) {
      const signature = layerSignature(target.modifiers);
      for (const keyId of face.idsByBindingKey.get(target.key) ?? []) {
        const layers = index.get(keyId) ?? /* @__PURE__ */ new Map();
        const bound = layers.get(signature) ?? [];
        if (!bound.includes(entry)) bound.push(entry);
        layers.set(signature, bound);
        index.set(keyId, layers);
      }
    }
  }
  return index;
}
function keyboardKeyBinding(keyId, modifiers, face) {
  const key = findById(face, keyId)?.keys[0];
  if (!key) return null;
  const out = [];
  if (modifiers.includes(IS_MAC$1 ? "meta" : "ctrl")) out.push("Mod");
  if (modifiers.includes(IS_MAC$1 ? "ctrl" : "meta")) {
    out.push(IS_MAC$1 ? "Ctrl" : "Meta");
  }
  if (modifiers.includes("alt")) out.push("Alt");
  if (modifiers.includes("shift")) out.push("Shift");
  return {
    key,
    modifiers: out,
    type: "key"
  };
}
function ShortcutKeyboardLayout({
  active = true,
  capturing,
  face,
  highlight,
  index,
  modifiers,
  onModifiersChange,
  onRevealCommand,
  onSelectKey,
  reservedReason,
  selectedKeyId
}) {
  useLingui();
  const mapRef = reactExports.useRef(null);
  const viewportRef = reactExports.useRef(null);
  const [unitPx, setUnitPx] = reactExports.useState(MAX_UNIT_PX);
  const [held, setHeld] = reactExports.useState([]);
  const [pointed, setPointed] = reactExports.useState(null);
  const [focusPosition, setFocusPosition] = reactExports.useState(positionOf(0, 0, 0));
  reactExports.useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const update = (width) => {
      if (width <= 0) return;
      const next = clamp((width - TOTAL_KEY_GAPS * GAP_PX - (CLUSTERS.length - 1) * CLUSTER_GAP_PX) / TOTAL_UNITS, MIN_UNIT_PX, MAX_UNIT_PX);
      setUnitPx((current2) => Math.abs(current2 - next) < 0.25 ? current2 : next);
    };
    update(viewport.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);
  reactExports.useEffect(() => {
    if (!active) {
      setHeld([]);
      return;
    }
    const release = () => setHeld((current2) => current2.length === 0 ? current2 : []);
    const read = (event) => {
      if (!capturing && isTextEntry(event.target)) {
        release();
        return;
      }
      const next = [];
      if (event.altKey) next.push("alt");
      if (event.ctrlKey) next.push("ctrl");
      if (event.metaKey) next.push("meta");
      if (event.shiftKey) next.push("shift");
      setHeld((current2) => layerSignature(current2) === layerSignature(next) ? current2 : next);
    };
    window.addEventListener("keydown", read, {
      capture: true
    });
    window.addEventListener("keyup", read, {
      capture: true
    });
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", read, {
        capture: true
      });
      window.removeEventListener("keyup", read, {
        capture: true
      });
      window.removeEventListener("blur", release);
    };
  }, [active, capturing]);
  const highlighted = reactExports.useMemo(() => {
    const keyIds = /* @__PURE__ */ new Set();
    const modifierKeys = /* @__PURE__ */ new Set();
    if (highlight) {
      for (const target of bindingKeyTargets(highlight)) {
        const ids = face.idsByBindingKey.get(target.key) ?? [];
        if (ids.length === 0) continue;
        for (const id of ids) keyIds.add(id);
        for (const modifier of target.modifiers) modifierKeys.add(modifier);
      }
    }
    return {
      keyIds,
      modifiers: modifierKeys
    };
  }, [face, highlight]);
  const layer = held.length > 0 ? held : modifiers;
  const signature = layerSignature(layer);
  const contentWidth = TOTAL_UNITS * unitPx + TOTAL_KEY_GAPS * GAP_PX + (CLUSTERS.length - 1) * CLUSTER_GAP_PX;
  const selected = selectedKeyId ? findById(face, selectedKeyId) : null;
  const selectedBindingKey = selected?.keys[0];
  const selectedLayers = reactExports.useMemo(() => keyLayers(selected ? index.get(selected.id) : void 0), [index, selected]);
  const latched = layerSignature(modifiers);
  const current = selectedLayers.find((entry) => entry.signature === latched);
  const others = selectedLayers.filter((entry) => entry.signature !== latched);
  const deniedReason = reservedReason;
  const pointedKey = pointed ? face.keys.find((placed) => placed.position === pointed)?.descriptor ?? null : null;
  const readout = pointedKey && pointedKey.id !== selected?.id && (!pointedKey.modifier || pointedKey.legend !== pointedKey.name) ? pointedKey : null;
  const readoutLayers = readout ? index.get(readout.id) : void 0;
  const readoutEntries = readoutLayers?.get(signature) ?? NO_ENTRIES;
  const tabStop = face.keys.some((placed) => placed.position === focusPosition) ? focusPosition : positionOf(0, 0, 0);
  const toggleModifier = (modifier) => onModifiersChange(modifiers.includes(modifier) ? modifiers.filter((entry) => entry !== modifier) : [...modifiers, modifier]);
  const selectKey = (keyId) => {
    if (held.length > 0 && layerSignature(held) !== latched) {
      onModifiersChange(held);
      onSelectKey(keyId);
      return;
    }
    onSelectKey(selectedKeyId === keyId ? null : keyId);
  };
  const clearSelection = () => {
    mapRef.current?.querySelector('[tabindex="0"]')?.focus();
    onSelectKey(null);
  };
  const handleKeyDown = (event) => {
    const origin = event.target.closest("[data-key-position]");
    const position = origin?.dataset.keyPosition;
    if (!position) return;
    const next = neighborPosition(face.rows, position, event.key);
    if (!next) return;
    event.preventDefault();
    setFocusPosition(next);
    event.currentTarget.querySelector(`[data-key-position="${next}"]`)?.focus();
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-1.5", "data-shortcut-keyboard": "true", children: [
    !face.read && /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary text-ui-label flex items-center gap-1.5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(CircleAlert, { "aria-hidden": "true", className: "text-warning size-3.5 shrink-0" }),
      i18n._(
        /*i18n*/
        {
          id: "boZDeh"
        }
      )
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-full overflow-x-auto", ref: viewportRef, children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-label": i18n._(
      /*i18n*/
      {
        id: "hL2wd2"
      }
    ), className: "flex items-start", onKeyDown: handleKeyDown, onMouseLeave: () => setPointed(null), ref: mapRef, role: "group", style: {
      gap: CLUSTER_GAP_PX,
      width: contentWidth
    }, children: face.clusters.map((layout, clusterIndex) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-col", style: {
      gap: GAP_PX
    }, children: layout.map((row, rowIndex) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex", style: {
      gap: GAP_PX
    }, children: row.map((unit, unitIndex) => {
      const width = unit.width * unitPx + (unit.width - 1) * GAP_PX;
      if (!isKeyDescriptor(unit)) {
        return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": "true", style: {
          height: KEY_HEIGHT_PX,
          width
        } }, unitIndex);
      }
      const position = positionOf(clusterIndex, rowIndex, unitIndex);
      const layers = index.get(unit.id);
      const assigned = layers?.get(signature) ?? NO_ENTRIES;
      const usedElsewhere = assigned.length === 0 && (layers?.size ?? 0) > 0;
      const isSelected = !unit.modifier && selectedKeyId === unit.id;
      const pressed = unit.modifier ? layer.includes(unit.modifier) : isSelected;
      const ringed = unit.modifier ? highlighted.modifiers.has(unit.modifier) : highlighted.keyIds.has(unit.id);
      const tone = unit.modifier ? pressed ? "modifierOn" : "modifierOff" : isSelected ? "selected" : assigned.some((entry) => entry.conflict) ? "conflict" : assigned.length > 0 ? "assigned" : usedElsewhere ? "elsewhere" : "free";
      return /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-hidden": unit.legend === "" || void 0, "aria-label": describeKey(unit, layer, assigned, usedElsewhere), "aria-pressed": pressed, className: cn(KEY_BASE, KEY_FOCUS, KEY_TONE[tone], ringed && tone !== "modifierOn" && "border-primary border-2"), "data-key-position": position, disabled: unit.inert, onBlur: () => setPointed(null), onClick: () => unit.modifier ? toggleModifier(unit.modifier) : selectKey(unit.id), onFocus: () => {
        setPointed(position);
        setFocusPosition(position);
      }, onMouseEnter: () => setPointed(position), style: {
        fontSize: fitLegend(unit.legend, width),
        height: KEY_HEIGHT_PX,
        paddingInline: LEGEND_INSET_PX,
        width
      }, tabIndex: position === tabStop ? 0 : -1, type: "button", children: [
        unit.legend,
        usedElsewhere && !isSelected && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": "true", className: "absolute right-[3px] bottom-[3px] size-[3px] rounded-full bg-current opacity-70" })
      ] }, unitIndex);
    }) }, rowIndex)) }, clusterIndex)) }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex min-h-8 items-start justify-between gap-x-4", children: [
      selected && selectedBindingKey ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-label": comboName(selectedBindingKey, modifiers), className: "text-ui-label flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 leading-5", "data-active-key": selectedBindingKey, role: "group", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ComboKeys, { bindingKey: selectedBindingKey, modifiers, tone: "listening" }),
        current && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          current.commands.some((command) => command.conflict) && /* @__PURE__ */ jsxRuntimeExports.jsx(CircleAlert, { "aria-hidden": "true", className: "text-warning size-3.5 shrink-0" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(CommandLinks, { commands: current.commands, onReveal: onRevealCommand })
        ] }),
        deniedReason ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary", children: i18n._(
          /*i18n*/
          {
            id: "WHOOzR",
            values: {
              deniedReason
            }
          }
        ) }) : !current && /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-secondary", children: [
          i18n._(
            /*i18n*/
            {
              id: "EbMPZJ"
            }
          ),
          " · ",
          i18n._(
            /*i18n*/
            {
              id: "s1VH-r"
            }
          )
        ] }),
        others.map((entry) => /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex min-w-0 items-center gap-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(ComboKeys, { bindingKey: selectedBindingKey, modifiers: entry.modifiers }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(CommandLinks, { commands: entry.commands, onReveal: onRevealCommand })
        ] }, entry.signature)),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "FBIuPX"
          }
        ), className: cn("text-text-tertiary hover:bg-surface-tint hover:text-text-primary ml-auto inline-flex size-6 shrink-0 items-center justify-center rounded-sm", FOCUS_RING), onClick: clearSelection, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": "true", className: "size-3.5" }) })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-label flex min-h-8 min-w-0 flex-1 items-center text-pretty", children: i18n._(
        /*i18n*/
        {
          id: "UJEql_"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": "true", className: "text-text-tertiary text-ui-label flex min-h-8 w-[19rem] max-w-[46%] shrink-0 items-center justify-end", children: readout ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-ui-label flex min-w-0 items-center gap-2", children: readout.modifier ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { children: readout.legend }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary truncate", children: readout.name })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex shrink-0 items-center gap-1", children: [
          orderModifiers(layer).map((modifier) => /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { children: modifierLegend(modifier).glyph }, modifier)),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { children: readout.legend })
        ] }),
        readoutEntries.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary truncate font-medium", children: uniqueLabels(readoutEntries).join(", ") }) : /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary truncate", children: (readoutLayers?.size ?? 0) > 0 ? i18n._(
          /*i18n*/
          {
            id: "hqoS5o"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "EbMPZJ"
          }
        ) })
      ] }) }) : /* @__PURE__ */ jsxRuntimeExports.jsxs("ul", { className: "flex flex-wrap items-center justify-end gap-x-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "border-foreground/25 bg-foreground/[0.12] rounded-control size-2.5 border" }),
          i18n._(
            /*i18n*/
            {
              id: "lXGdbb"
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "border-divider-strong rounded-control relative size-2.5 border", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "absolute right-px bottom-px size-[3px] rounded-full bg-current" }) }),
          i18n._(
            /*i18n*/
            {
              id: "vr7qub"
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "flex items-center gap-1.5", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "border-divider rounded-control size-2.5 border" }),
          i18n._(
            /*i18n*/
            {
              id: "EbMPZJ"
            }
          )
        ] })
      ] }) })
    ] })
  ] });
}
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
function ComboKeys({
  bindingKey,
  modifiers,
  tone
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "inline-flex shrink-0 items-center", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "sr-only", children: comboName(bindingKey, modifiers) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { "aria-hidden": "true", className: "inline-flex items-center gap-1", children: [
      orderModifiers(modifiers).map((modifier) => /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { tone, children: modifierLegend(modifier).glyph }, modifier)),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { tone, children: keyLegend(bindingKey).glyph })
    ] })
  ] });
}
function comboName(bindingKey, modifiers) {
  return [...orderModifiers(modifiers).map((modifier) => modifierLegend(modifier).name), keyLegend(bindingKey).name].join(" ");
}
function CommandLinks({
  commands,
  onReveal
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(jsxRuntimeExports.Fragment, { children: commands.map((command) => /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: cn("text-text-primary hover:bg-surface-tint decoration-divider-strong max-w-56 truncate rounded-sm px-1 font-medium underline underline-offset-2", FOCUS_RING), onClick: () => onReveal(command.actionId), type: "button", children: command.label }, command.actionId)) });
}
function describeKey(descriptor, layer, assigned, usedElsewhere) {
  if (descriptor.modifier) return descriptor.name;
  const combo = [...orderModifiers(layer).map((modifier) => modifierLegend(modifier).name), descriptor.name].join(" ");
  const commands = uniqueLabels(assigned);
  const description = commands.length > 0 ? commands.join(", ") : usedElsewhere ? i18n._(
    /*i18n*/
    {
      id: "hqoS5o"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "EbMPZJ"
    }
  );
  return `${combo}: ${description}`;
}
function findById(face, keyId) {
  return face.keys.find((placed) => placed.descriptor.id === keyId)?.descriptor ?? null;
}
function fitLegend(legend, keyWidth) {
  const room = keyWidth - 2 * (KEY_BORDER_PX + LEGEND_INSET_PX);
  const base = legend.length === 1 && legend.charCodeAt(0) >= 128 ? SYMBOL_FONT_PX : LEGEND_FONT_PX;
  return clamp(Math.floor(room / legendEm(legend) * 2) / 2, LEGEND_MIN_FONT_PX, base);
}
function isKeyDescriptor(unit) {
  return !("kind" in unit);
}
function isTextEntry(target) {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLElement && target.isContentEditable;
}
function keyLayers(layers) {
  return [...layers ?? []].map(([signature, entries]) => ({
    commands: uniqueCommands(entries),
    modifiers: orderModifiers(signature ? signature.split("+") : []),
    signature
  })).sort((a, b) => a.modifiers.length - b.modifiers.length);
}
function keyUnit(bindingKey, width = 1) {
  const legend = keyLegend(bindingKey);
  const code = writingCode(bindingKey);
  return {
    code,
    id: code ?? bindingKey,
    keys: [bindingKey],
    legend: legend.glyph,
    name: legend.name,
    width
  };
}
function keyUnits(characters) {
  return characters.split("").map((character) => keyUnit(character));
}
function layoutKey(unit, layout) {
  if (!unit.code || !layout) return unit;
  const typed = layout.get(unit.code);
  if (!typed) return {
    ...unit,
    inert: true,
    keys: [],
    legend: "",
    name: ""
  };
  const key = /^[a-z]$/.test(typed) ? typed.toUpperCase() : typed;
  return {
    ...unit,
    keys: [key],
    legend: key,
    name: key
  };
}
function legendEm(legend) {
  let em = 0;
  for (const character of legend) {
    em += character.charCodeAt(0) < 128 ? LEGEND_ADVANCE_EM : 1;
  }
  return em;
}
function modifierUnit(modifier, side, width) {
  const legend = modifierLegend(modifier);
  return {
    id: `${modifier}${side}`,
    keys: [],
    legend: legend.glyph,
    modifier,
    name: legend.name,
    width
  };
}
function neighborPosition(rows, position, pressedKey) {
  const rowIndex = rows.findIndex((row2) => row2.some((placed) => placed.position === position));
  if (rowIndex < 0) return null;
  const row = rows[rowIndex];
  const columnIndex = row.findIndex((placed) => placed.position === position);
  const current = row[columnIndex];
  if (pressedKey === "ArrowLeft") return row[columnIndex - 1]?.position ?? null;
  if (pressedKey === "ArrowRight") return row[columnIndex + 1]?.position ?? null;
  if (pressedKey === "Home") return row[0].position;
  if (pressedKey === "End") return row[row.length - 1].position;
  if (pressedKey !== "ArrowDown" && pressedKey !== "ArrowUp") return null;
  const target = rows[rowIndex + (pressedKey === "ArrowDown" ? 1 : -1)];
  if (!target || target.length === 0) return null;
  return target.reduce((best, placed) => Math.abs(placed.center - current.center) < Math.abs(best.center - current.center) ? placed : best).position;
}
function numpadDigits(digits) {
  return digits.split("").map((digit) => numpadUnit(digit, digit, [digit]));
}
function numpadUnit(id, legend, produces, width = 1, name = `Numpad ${legend}`) {
  return {
    id: `Numpad${id}`,
    keys: produces,
    legend,
    name,
    width
  };
}
function positionOf(clusterIndex, rowIndex, unitIndex) {
  return `${clusterIndex}-${rowIndex}-${unitIndex}`;
}
function rowUnits(row) {
  return row.reduce((sum, unit) => sum + unit.width, 0);
}
function spacerUnit(width) {
  return {
    kind: "spacer",
    width
  };
}
function uniqueCommands(entries) {
  return entries.filter((entry, position) => entries.findIndex((other) => other.actionId === entry.actionId) === position);
}
function uniqueLabels(entries) {
  return [...new Set(entries.map((entry) => entry.label))];
}
function writingCode(usPrint) {
  if (/^[A-Z]$/.test(usPrint)) return `Key${usPrint}`;
  if (/^[0-9]$/.test(usPrint)) return `Digit${usPrint}`;
  return PUNCTUATION_CODES[usPrint];
}
const ALL_GROUPS = "__all_groups__";
const IS_MAC = isApplePlatform();
const KEYBOARD_VISIBLE_KEY = "chatcut.keyboard-shortcuts-keyboard-visible.v1";
const USER_PRESET_PREFIX = "user:";
function KeyboardShortcutsPanel(props) {
  useLingui();
  const persisted = useEditorPreferences();
  if (persisted.isLoading) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("flex min-h-0 flex-1 items-center justify-center", props.className), children: /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { "aria-label": i18n._(
      /*i18n*/
      {
        id: "yQE2r9"
      }
    ), className: "text-text-tertiary size-5 animate-spin" }) });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx(LoadedKeyboardShortcutsPanel, { ...props, persisted });
}
function bindingListsEqual(a, b) {
  return a.length === b.length && a.every((binding, index) => bindingsEqual(binding, b[index]));
}
function dedupeBindings(bindings) {
  const out = [];
  for (const binding of bindings) {
    if (!out.some((kept) => bindingsEqual(kept, binding))) out.push(binding);
  }
  return out;
}
function DeletePresetDialog({
  isSaving,
  onCancel,
  onCloseAutoFocus,
  onConfirm,
  preset
}) {
  useLingui();
  const presetName = preset?.name ?? "";
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { onOpenChange: (next) => !next && onCancel(), open: preset !== null, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { className: "w-[340px] font-sans sm:max-w-[340px]", layout: "compact", onCloseAutoFocus, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogHeader, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(DialogTitle, { children: i18n._(
        /*i18n*/
        {
          id: "9grWkz",
          values: {
            presetName
          }
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(DialogDescription, { className: "text-text-secondary", children: i18n._(
        /*i18n*/
        {
          id: "lgTbdN"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-end gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-ui-body h-7 px-3", onClick: onCancel, variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "dEgA5A"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-ui-body h-7 px-3", disabled: isSaving, onClick: () => preset && onConfirm(preset), variant: "destructive", children: i18n._(
        /*i18n*/
        {
          id: "cnGeoo"
        }
      ) })
    ] })
  ] }) });
}
function describeScope(scope) {
  switch (scope) {
    case "canvas":
      return i18n._(
        /*i18n*/
        {
          id: "Zty_IJ"
        }
      );
    case "chat":
      return i18n._(
        /*i18n*/
        {
          id: "AHZflp"
        }
      );
    case "global":
      return "";
    case "history":
      return i18n._(
        /*i18n*/
        {
          id: "h4YMLe"
        }
      );
    case "keyframes":
      return i18n._(
        /*i18n*/
        {
          id: "_0P3M_"
        }
      );
    case "media":
      return i18n._(
        /*i18n*/
        {
          id: "xYilR2"
        }
      );
    case "modal":
      return i18n._(
        /*i18n*/
        {
          id: "sojRrY"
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
function describeScopes(scopes) {
  if (scopes.includes("global")) return null;
  const panels = scopes.map(describeScope).join(" · ");
  return i18n._(
    /*i18n*/
    {
      id: "vu6aHK",
      values: {
        panels
      }
    }
  );
}
function draftFromPersisted(persisted) {
  const overrides = normalizeShortcutOverrides(persisted.overrides);
  return {
    activeUserPreset: findMatchingUserPreset(persisted.userPresets, persisted.presetId, overrides),
    overrides,
    presetId: persisted.presetId
  };
}
function findMatchingUserPreset(presets, presetId, overrides) {
  const match = presets.find((preset) => preset.snapshot.basePresetId === presetId && overridesEqual(normalizeShortcutOverrides(preset.snapshot.overrides), overrides));
  return match ?? null;
}
function futureOverrides(overrides) {
  return Object.fromEntries(Object.entries(overrides).filter(([id]) => !hasShortcutAction(id)));
}
function getPresetCopyName(presetLabel, existingNames, copyLabel) {
  const base = `${presetLabel.trim() || i18n._(
    /*i18n*/
    {
      id: "8uA5Jn"
    }
  )} ${copyLabel}`;
  if (!isShortcutPresetNameTaken(base, existingNames)) return base;
  let suffix = 2;
  while (isShortcutPresetNameTaken(`${base} ${suffix}`, existingNames)) {
    suffix += 1;
  }
  return `${base} ${suffix}`;
}
function LoadedKeyboardShortcutsPanel({
  active = true,
  className,
  headerActions,
  onDirtyChange,
  onRequestClose,
  persisted,
  ref
}) {
  const {
    _: translate
  } = useLingui();
  useEditorI18n();
  const keyboardLayout = useShortcutKeyboardLayout();
  const keyboardFace = reactExports.useMemo(() => buildKeyboardFace(keyboardLayout.layout), [keyboardLayout.layout]);
  const hintId = `${reactExports.useId()}-hint`;
  const keyboardId = `${reactExports.useId()}-keyboard`;
  const keyboardRef = reactExports.useRef(null);
  const listRef = reactExports.useRef(null);
  const searchRef = reactExports.useRef(null);
  const moreActionsRef = reactExports.useRef(null);
  const saveAsReturnTargetRef = reactExports.useRef(null);
  const renameReturnTargetRef = reactExports.useRef(null);
  const deleteReturnTargetRef = reactExports.useRef(null);
  const pendingLeaveRef = reactExports.useRef(null);
  const closeAfterSaveAsRef = reactExports.useRef(false);
  const blockedRef = reactExports.useRef(false);
  const keySelectedRef = reactExports.useRef(false);
  const [draft, setDraft] = reactExports.useState(() => draftFromPersisted(persisted));
  const [cleanSnapshot, setCleanSnapshot] = reactExports.useState(() => snapshotFromDraft(draftFromPersisted(persisted)));
  const [committed, setCommitted] = reactExports.useState(() => {
    const initial = draftFromPersisted(persisted);
    return {
      activeUserPreset: initial.activeUserPreset,
      snapshot: snapshotFromDraft(initial)
    };
  });
  const [baseRevision, setBaseRevision] = reactExports.useState(persisted.revision);
  const [isSaving, setIsSaving] = reactExports.useState(false);
  const [search, setSearch] = reactExports.useState("");
  const [selectedKeyId, setSelectedKeyId] = reactExports.useState(null);
  const [keyModifiers, setKeyModifiers] = reactExports.useState([]);
  const [reveal, setReveal] = reactExports.useState(null);
  const [groupFilter, setGroupFilter] = reactExports.useState(ALL_GROUPS);
  const [statusFilter, setStatusFilter] = reactExports.useState("all");
  const [capture, setCapture] = reactExports.useState(null);
  const [activeRowId, setActiveRowId] = reactExports.useState(null);
  const [preview, setPreview] = reactExports.useState(null);
  reactExports.useEffect(() => {
    setCapture(null);
    setPreview(null);
  }, [persisted.commandsRevision]);
  const [keyboardVisible, setKeyboardVisible] = reactExports.useState(readKeyboardVisible);
  const [saveAsOpen, setSaveAsOpen] = reactExports.useState(false);
  const [presetPendingRename, setPresetPendingRename] = reactExports.useState(null);
  const [saveError, setSaveError] = reactExports.useState(null);
  const [discardConfirmOpen, setDiscardConfirmOpen] = reactExports.useState(false);
  const [presetPendingDelete, setPresetPendingDelete] = reactExports.useState(null);
  const [announcement, setAnnouncement] = reactExports.useState("");
  useGeneralPreferences();
  const familiarityEnabled = useTimelineFamiliarityEnabled();
  const timelineMode = getTimelineFamiliarity();
  const effectiveDraftPresetId = resolveShortcutPresetId(draft.presetId, timelineMode, familiarityEnabled);
  const resolved = reactExports.useMemo(
    () => getEffectiveBindingsMap(effectiveDraftPresetId, draft.overrides, familiarityEnabled),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- Registry changes invalidate bindings read by getEffectiveBindingsMap.
    [draft.overrides, effectiveDraftPresetId, familiarityEnabled, persisted.commandsRevision]
  );
  const groups = getShortcutGroups(effectiveDraftPresetId).map((group) => ({
    ...group,
    shortcuts: group.shortcuts.filter(({
      id
    }) => familiarityEnabled || !TIMELINE_FAMILIARITY_SHORTCUT_ACTIONS.includes(id))
  }));
  const labelById = reactExports.useMemo(() => {
    const out = /* @__PURE__ */ new Map();
    for (const group of groups) {
      for (const shortcut of group.shortcuts) {
        out.set(shortcut.id, shortcut.description);
      }
    }
    return out;
  }, [groups]);
  const existing = reactExports.useMemo(() => {
    const out = [];
    for (const [actionId, bindings] of resolved.entries()) {
      const definition = getActionDefinition(actionId);
      for (const binding of bindings) {
        out.push({
          ...definition,
          actionId,
          binding
        });
      }
    }
    return out;
  }, [resolved]);
  const conflictsByAction = reactExports.useMemo(() => {
    const out = /* @__PURE__ */ new Map();
    for (const entry of existing) {
      const conflict = findConflicts(entry.binding, entry, existing, entry.actionId);
      if (!conflict) continue;
      const forAction = out.get(entry.actionId) ?? /* @__PURE__ */ new Map();
      forAction.set(formatBindingForPersistence(entry.binding), conflict);
      out.set(entry.actionId, forAction);
    }
    return out;
  }, [existing]);
  const keyboardIndex = reactExports.useMemo(() => buildKeyboardIndex(existing.map((entry) => ({
    actionId: entry.actionId,
    binding: entry.binding,
    conflict: conflictsByAction.get(entry.actionId)?.has(formatBindingForPersistence(entry.binding)) ?? false,
    label: labelById.get(entry.actionId) ?? ""
  })), keyboardFace), [conflictsByAction, existing, keyboardFace, labelById]);
  const rows = reactExports.useMemo(
    () => groups.flatMap((group) => group.shortcuts.map((shortcut) => {
      const bindings = resolved.get(shortcut.id) ?? [];
      return {
        actionId: shortcut.id,
        bindings,
        groupId: group.id,
        hasConflict: conflictsByAction.has(shortcut.id),
        isModified: Object.hasOwn(draft.overrides, shortcut.id),
        label: shortcut.description,
        scopeLabel: describeScopes(getActionDefinition(shortcut.id).scopes),
        searchText: [shortcut.description, group.label, ...bindings.map(bindingSearchText)].join(" ").toLocaleLowerCase()
      };
    })),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- Localized helpers read the active catalog.
    [translate, conflictsByAction, draft.overrides, groups, resolved]
  );
  const changedCount = reactExports.useMemo(() => {
    const before = getEffectiveBindingsMap(resolveShortcutPresetId(committed.snapshot.basePresetId, timelineMode, familiarityEnabled), committed.snapshot.overrides);
    let count = 0;
    for (const [actionId, bindings] of resolved.entries()) {
      if (!bindingListsEqual(bindings, before.get(actionId) ?? [])) count++;
    }
    return count;
  }, [committed.snapshot, familiarityEnabled, resolved, timelineMode]);
  const presetNames = reactExports.useMemo(() => [...SHORTCUT_PRESETS.map((preset) => preset.label), ...persisted.userPresets.map((preset) => preset.name)], [persisted.userPresets]);
  const hasShortcutEdits = draft.presetId !== cleanSnapshot.basePresetId || !overridesEqual(draft.overrides, cleanSnapshot.overrides);
  const isDirty = draft.presetId !== committed.snapshot.basePresetId || !overridesEqual(draft.overrides, committed.snapshot.overrides);
  const hasCustomizations = Object.keys(draft.overrides).some((id) => hasShortcutAction(id));
  const showEdited = draft.activeUserPreset ? hasShortcutEdits : hasCustomizations;
  const namedPresetChanged = draft.activeUserPreset !== null && persisted.userPresets.find((preset) => preset.id === draft.activeUserPreset?.id)?.revision !== draft.activeUserPreset.revision;
  const externallyChanged = !isSaving && (persisted.revision !== baseRevision || namedPresetChanged);
  const displayError = saveError ? {
    code: "write",
    message: saveError.message
  } : persisted.error;
  const errorFilePath = saveError?.filePath || (persisted.error?.scope === "saved" ? draft.activeUserPreset?.filePath : persisted.filePath) || persisted.filePath;
  const basePresetLabel = draft.presetId === "timeline" ? i18n._(
    /*i18n*/
    {
      id: "4y2Y3J"
    }
  ) : !familiarityEnabled && draft.presetId === "final-cut-7" ? SHORTCUT_PRESETS.find(({
    id
  }) => id === effectiveDraftPresetId).label : SHORTCUT_PRESETS.find((preset) => preset.id === draft.presetId)?.label ?? draft.presetId;
  const currentPresetLabel = draft.activeUserPreset?.name ?? basePresetLabel;
  const selectedPresetValue = draft.activeUserPreset ? `${USER_PRESET_PREFIX}${draft.activeUserPreset.id}` : draft.presetId;
  const counts = {
    all: rows.length,
    conflicts: rows.filter((row) => row.hasConflict).length,
    modified: rows.filter((row) => row.isModified).length,
    unassigned: rows.filter((row) => row.bindings.length === 0).length
  };
  const statusOptions = [{
    id: "all",
    label: i18n._(
      /*i18n*/
      {
        id: "N40H-G"
      }
    )
  }, {
    id: "modified",
    label: i18n._(
      /*i18n*/
      {
        id: "tgWuMB"
      }
    )
  }, {
    id: "unassigned",
    label: i18n._(
      /*i18n*/
      {
        id: "EbMPZJ"
      }
    )
  }, {
    id: "conflicts",
    label: i18n._(
      /*i18n*/
      {
        id: "KGJb9_"
      }
    )
  }];
  const queryTokens = search.toLocaleLowerCase().replace(/(\S)\+(?=\S)/g, "$1 ").replace(/([⌘⌥⇧⌃])/g, " $1 ").split(/\s+/).filter(Boolean);
  const visibleRows = rows.filter((row) => {
    if (groupFilter !== ALL_GROUPS && row.groupId !== groupFilter) return false;
    if (statusFilter === "conflicts" && !row.hasConflict) return false;
    if (statusFilter === "modified" && !row.isModified) return false;
    if (statusFilter === "unassigned" && row.bindings.length > 0) return false;
    return queryTokens.every((token) => row.searchText.includes(token));
  });
  const visibleGroups = groups.map((group) => ({
    id: group.id,
    label: group.label,
    rows: visibleRows.filter((row) => row.groupId === group.id)
  })).filter((group) => group.rows.length > 0);
  const tabStopId = visibleRows.some((row) => row.actionId === activeRowId) ? activeRowId : visibleRows[0]?.actionId ?? null;
  const hasFilters = queryTokens.length > 0 || groupFilter !== ALL_GROUPS || statusFilter !== "all";
  const activeBinding = keyboardVisible && selectedKeyId ? keyboardKeyBinding(selectedKeyId, keyModifiers, keyboardFace) : null;
  const reservedReason = !activeBinding ? null : activeBinding.key === "Escape" ? i18n._(
    /*i18n*/
    {
      id: "dEgA5A"
    }
  ) : checkDenylist(activeBinding)?.reason ?? null;
  const armed = activeBinding ? {
    assignable: reservedReason === null,
    binding: activeBinding
  } : null;
  const activeShortcut = activeBinding ? formatBindingForPersistence(activeBinding) : null;
  blockedRef.current = capture !== null || saveAsOpen || presetPendingRename !== null || discardConfirmOpen || presetPendingDelete !== null;
  keySelectedRef.current = selectedKeyId !== null;
  reactExports.useEffect(() => {
    if (!active) return;
    return suspendDispatcher();
  }, [active]);
  reactExports.useEffect(() => {
    if (active) return;
    setCapture(null);
    setPreview(null);
  }, [active]);
  reactExports.useEffect(() => {
    if (!active) return;
    const handleKeyDown = (event) => {
      if (blockedRef.current) return;
      if (event.key === "Escape" && keySelectedRef.current && keyboardRef.current?.contains(document.activeElement)) {
        event.preventDefault();
        event.stopPropagation();
        keyboardRef.current?.querySelector('[data-key-position][tabindex="0"]')?.focus();
        setSelectedKeyId(null);
        return;
      }
      const searchInput = searchRef.current;
      if (!searchInput) return;
      if (event.key === "Escape" && document.activeElement === searchInput && searchInput.value) {
        event.preventDefault();
        event.stopPropagation();
        setSearch("");
        return;
      }
      const primary = IS_MAC ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (primary && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        event.stopPropagation();
        searchInput.focus();
        searchInput.select();
      }
    };
    window.addEventListener("keydown", handleKeyDown, {
      capture: true
    });
    return () => window.removeEventListener("keydown", handleKeyDown, {
      capture: true
    });
  }, [active]);
  reactExports.useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  reactExports.useEffect(() => {
    if (!activeShortcut) return;
    listRef.current?.querySelector("[data-on-active-key]")?.scrollIntoView({
      block: "nearest"
    });
  }, [activeShortcut]);
  reactExports.useEffect(() => {
    if (!reveal) return;
    listRef.current?.querySelector(`[data-action-id="${reveal.actionId}"]`)?.focus();
  }, [reveal]);
  reactExports.useEffect(() => {
    if (!externallyChanged || isDirty) return;
    const next = draftFromPersisted(persisted);
    setDraft(next);
    setCleanSnapshot(snapshotFromDraft(next));
    setCommitted({
      activeUserPreset: next.activeUserPreset,
      snapshot: snapshotFromDraft(next)
    });
    setBaseRevision(persisted.revision);
  }, [externallyChanged, isDirty, persisted]);
  const adoptPersisted = () => {
    const next = draftFromPersisted(persisted);
    setCapture(null);
    setDraft(next);
    setCleanSnapshot(snapshotFromDraft(next));
    setCommitted({
      activeUserPreset: next.activeUserPreset,
      snapshot: snapshotFromDraft(next)
    });
    setBaseRevision(persisted.revision);
    setSaveError(null);
  };
  const markCommitted = (snapshot, activeUserPreset) => {
    const saved = activeUserPreset ? getShortcutPreferencesState().config.userPresets.find((preset) => preset.id === activeUserPreset.id) ?? activeUserPreset : null;
    setDraft({
      activeUserPreset: saved,
      overrides: snapshot.overrides,
      presetId: snapshot.basePresetId
    });
    setCommitted({
      activeUserPreset: saved,
      snapshot
    });
    setCleanSnapshot(snapshot);
    setBaseRevision(getShortcutPreferencesState().revision);
    setSaveError(null);
  };
  const revertDraft = () => {
    setCapture(null);
    setDraft({
      activeUserPreset: committed.activeUserPreset,
      overrides: committed.snapshot.overrides,
      presetId: committed.snapshot.basePresetId
    });
    setCleanSnapshot(committed.snapshot);
  };
  const requestLeave = (proceed) => {
    if (!isDirty) {
      proceed();
      return;
    }
    pendingLeaveRef.current = proceed;
    setDiscardConfirmOpen(true);
  };
  const confirmDiscard = () => {
    const proceed = pendingLeaveRef.current;
    pendingLeaveRef.current = null;
    setDiscardConfirmOpen(false);
    revertDraft();
    proceed?.();
  };
  reactExports.useImperativeHandle(ref, () => ({
    requestLeave
  }));
  const describeAction = (actionId) => {
    const row = rows.find((entry) => entry.actionId === actionId);
    if (!row) return actionId;
    const ambiguous = rows.some((entry) => entry !== row && entry.label.toLocaleLowerCase() === row.label.toLocaleLowerCase());
    const groupLabel = groups.find((group) => group.id === row.groupId)?.label;
    return ambiguous && groupLabel ? `${row.label} (${groupLabel})` : row.label;
  };
  const setActionBindings = (edits) => {
    setDraft((prevDraft) => {
      let overrides = prevDraft.overrides;
      for (const [actionId, bindings] of edits) {
        const next = dedupeBindings(bindings).map(formatBindingForPersistence);
        const inherited = getEffectiveBindings(actionId, resolveShortcutPresetId(prevDraft.presetId, timelineMode, familiarityEnabled)).map(formatBindingForPersistence);
        if (stringListsEqual(next, inherited)) {
          if (actionId in overrides) {
            const {
              [actionId]: _omit,
              ...rest
            } = overrides;
            overrides = rest;
          }
          continue;
        }
        overrides = {
          ...overrides,
          [actionId]: next.length > 0 ? next : [""]
        };
      }
      return overrides === prevDraft.overrides ? prevDraft : {
        ...prevDraft,
        overrides
      };
    });
  };
  const handleAssign = (row, assignment) => {
    const {
      binding,
      reassignFrom,
      slot
    } = assignment;
    const next = slot === "new" ? [...row.bindings, binding] : row.bindings.map((current, index) => index === slot ? binding : current);
    setActionBindings([[row.actionId, next], ...reassignFrom.map((otherId) => [otherId, (resolved.get(otherId) ?? []).filter((other) => !bindingsEqual(other, binding))])]);
    const label = row.label;
    const spoken = spokenBinding(binding);
    setAnnouncement(i18n._(
      /*i18n*/
      {
        id: "Ww55Bs",
        values: {
          label,
          spoken
        }
      }
    ));
  };
  const handleRemove = (row, index) => {
    setActionBindings([[row.actionId, row.bindings.filter((_, position) => position !== index)]]);
    const label = row.label;
    setAnnouncement(i18n._(
      /*i18n*/
      {
        id: "M9ubtV",
        values: {
          label
        }
      }
    ));
  };
  const handleReset = (row) => {
    setDraft((prevDraft) => {
      if (!(row.actionId in prevDraft.overrides)) return prevDraft;
      const {
        [row.actionId]: _omit,
        ...rest
      } = prevDraft.overrides;
      return {
        ...prevDraft,
        overrides: rest
      };
    });
    const label = row.label;
    setAnnouncement(i18n._(
      /*i18n*/
      {
        id: "Iuj6V1",
        values: {
          label
        }
      }
    ));
  };
  const handlePresetChange = (value) => {
    setCapture(null);
    if (value.startsWith(USER_PRESET_PREFIX)) {
      const userPresetId = value.slice(USER_PRESET_PREFIX.length);
      const preset = persisted.userPresets.find((entry) => entry.id === userPresetId);
      if (!preset) return;
      const snapshot = normalizeSnapshot(preset.snapshot);
      const overrides2 = {
        ...futureOverrides(draft.overrides),
        ...snapshot.overrides
      };
      setDraft({
        activeUserPreset: preset,
        overrides: overrides2,
        presetId: snapshot.basePresetId
      });
      setCleanSnapshot({
        ...snapshot,
        overrides: overrides2
      });
      return;
    }
    const presetId = value;
    const overrides = presetId === "timeline" && draft.presetId !== "timeline" ? draft.overrides : futureOverrides(draft.overrides);
    setDraft({
      activeUserPreset: null,
      overrides,
      presetId
    });
    setCleanSnapshot({
      basePresetId: presetId,
      overrides
    });
  };
  const handleSave = async () => {
    if (isSaving) return;
    const snapshot = snapshotFromDraft(draft);
    if (!draft.activeUserPreset && hasShortcutEdits && hasCustomizations) {
      saveAsReturnTargetRef.current = null;
      closeAfterSaveAsRef.current = true;
      setSaveError(null);
      setSaveAsOpen(true);
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    let saveFilePath = persisted.filePath;
    try {
      if (draft.activeUserPreset && hasShortcutEdits && persisted.revision === baseRevision) {
        saveFilePath = draft.activeUserPreset.filePath ?? persisted.filePath;
        await persisted.updatePresetSnapshot({
          expectedRevision: draft.activeUserPreset.revision ?? null,
          id: draft.activeUserPreset.id,
          name: draft.activeUserPreset.name,
          snapshot
        });
      }
      saveFilePath = persisted.filePath;
      await persisted.commitPreferences(snapshot, baseRevision);
      if (draft.activeUserPreset && hasShortcutEdits) toast.success(i18n._(
        /*i18n*/
        {
          id: "Nj4Hij"
        }
      ));
      markCommitted(snapshot, draft.activeUserPreset);
      onRequestClose?.();
    } catch (error) {
      setSaveError({
        filePath: saveFilePath,
        message: error instanceof Error ? error.message : String(error)
      });
      toast.error(i18n._(
        /*i18n*/
        {
          id: "gqtr8Z"
        }
      ));
    } finally {
      setIsSaving(false);
    }
  };
  const handleSaveAsPreset = async (name) => {
    if (isSaving) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    if (isShortcutPresetNameTaken(trimmed, presetNames)) {
      toast.error(i18n._(
        /*i18n*/
        {
          id: "74dbLd"
        }
      ));
      return;
    }
    const snapshot = snapshotFromDraft(draft);
    setIsSaving(true);
    setSaveError(null);
    try {
      const id = persisted.revision === baseRevision ? await persisted.saveAsPreset(trimmed, snapshot) : null;
      if (id === "") {
        toast.error(i18n._(
          /*i18n*/
          {
            id: "74dbLd"
          }
        ));
        return;
      }
      await persisted.commitPreferences(snapshot, baseRevision);
      if (id === null) return;
      markCommitted(snapshot, getShortcutPreferencesState().config.userPresets.find((preset) => preset.id === id) ?? {
        id,
        name: trimmed,
        snapshot
      });
      setSaveAsOpen(false);
      toast.success(i18n._(
        /*i18n*/
        {
          id: "Nj4Hij"
        }
      ));
      const closeAfter = closeAfterSaveAsRef.current;
      closeAfterSaveAsRef.current = false;
      if (closeAfter) onRequestClose?.();
    } catch (error) {
      setSaveError({
        filePath: persisted.filePath,
        message: error instanceof Error ? error.message : String(error)
      });
      toast.error(i18n._(
        /*i18n*/
        {
          id: "gqtr8Z"
        }
      ));
    } finally {
      setIsSaving(false);
    }
  };
  const handleDeleteUserPreset = async (preset) => {
    if (isSaving) return;
    const {
      id
    } = preset;
    setIsSaving(true);
    setSaveError(null);
    try {
      await persisted.deletePreset(id, preset.revision ?? null);
      setPresetPendingDelete(null);
      setDraft((prev) => prev.activeUserPreset?.id === id ? {
        ...prev,
        activeUserPreset: null
      } : prev);
      setCommitted((prev) => prev.activeUserPreset?.id === id ? {
        ...prev,
        activeUserPreset: null
      } : prev);
    } catch (error) {
      setSaveError({
        filePath: preset.filePath ?? persisted.filePath,
        message: error instanceof Error ? error.message : String(error)
      });
      toast.error(i18n._(
        /*i18n*/
        {
          id: "gqtr8Z"
        }
      ));
    } finally {
      setIsSaving(false);
    }
  };
  const handleRenamePreset = async (name) => {
    const preset = presetPendingRename;
    if (!preset || isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await persisted.updatePresetSnapshot({
        expectedRevision: preset.revision ?? null,
        id: preset.id,
        name,
        snapshot: preset.snapshot
      });
      const renamed = getShortcutPreferencesState().config.userPresets.find((entry) => entry.id === preset.id);
      if (renamed) {
        setDraft((current) => current.activeUserPreset?.id === preset.id ? {
          ...current,
          activeUserPreset: renamed
        } : current);
        setCommitted((current) => current.activeUserPreset?.id === preset.id ? {
          ...current,
          activeUserPreset: renamed
        } : current);
      }
      setPresetPendingRename(null);
    } catch (error) {
      setSaveError({
        filePath: preset.filePath ?? persisted.filePath,
        message: error instanceof Error ? error.message : String(error)
      });
      toast.error(i18n._(
        /*i18n*/
        {
          id: "gqtr8Z"
        }
      ));
    } finally {
      setIsSaving(false);
    }
  };
  const restorePresetMenuFocus = (event, returnTargetRef) => {
    const target = returnTargetRef.current;
    returnTargetRef.current = null;
    if (!target) return;
    event.preventDefault();
    if (active && target.isConnected) target.focus();
  };
  const moveRowFocus = (row, delta) => {
    const all = Array.from(listRef.current?.querySelectorAll("[data-shortcut-row]") ?? []);
    if (all.length === 0) return;
    const nextIndex = delta === "first" ? 0 : delta === "last" ? all.length - 1 : Math.max(0, Math.min(all.length - 1, all.indexOf(row) + delta));
    all[nextIndex]?.focus();
  };
  const clearFilters = () => {
    setSearch("");
    setGroupFilter(ALL_GROUPS);
    setStatusFilter("all");
  };
  const revealCommand = (actionId) => {
    if (!visibleRows.some((row) => row.actionId === actionId)) clearFilters();
    setReveal({
      actionId
    });
  };
  const toggleKeyboard = () => {
    setKeyboardVisible((visible) => {
      writeKeyboardVisible(!visible);
      return !visible;
    });
  };
  const emptyMessage = statusFilter === "conflicts" && counts.conflicts === 0 ? i18n._(
    /*i18n*/
    {
      id: "cQpynM"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "maLUl0"
    }
  );
  const enterKey = keyLegend("Enter").glyph;
  const removeKey = keyLegend("Backspace").glyph;
  const visibleStatusOptions = statusOptions.filter((option) => option.id === "all" || counts[option.id] > 0 || statusFilter === option.id);
  const presetControls = /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary text-ui-label font-medium", children: i18n._(
      /*i18n*/
      {
        id: "6o2Onc"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: handlePresetChange, value: selectedPresetValue, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { "aria-label": i18n._(
        /*i18n*/
        {
          id: "6o2Onc"
        }
      ), className: cn(SELECT_TRIGGER, "shrink-0"), size: "sm", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, { className: "min-w-0", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "min-w-0 truncate", children: currentPresetLabel }) }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { align: "start", position: "popper", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: "timeline", children: i18n._(
          /*i18n*/
          {
            id: "4y2Y3J"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(SelectSeparator, {}),
        choosableShortcutPresets(familiarityEnabled).map((preset) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: preset.id, children: preset.label }, preset.id)),
        persisted.userPresets.length > 0 && /* @__PURE__ */ jsxRuntimeExports.jsx(SelectSeparator, {}),
        persisted.userPresets.map((preset) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: `${USER_PRESET_PREFIX}${preset.id}`, children: preset.name }, preset.id))
      ] })
    ] }),
    showEdited && /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-secondary text-ui-label flex items-center gap-1.5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": "true", className: "bg-primary size-1.5 rounded-full" }),
      i18n._(
        /*i18n*/
        {
          id: "MRZxAn"
        }
      ),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: cn("text-text-primary hover:bg-surface-tint rounded-sm px-1 underline underline-offset-2", FOCUS_RING), onClick: () => handlePresetChange(selectedPresetValue), type: "button", children: i18n._(
        /*i18n*/
        {
          id: "5FOB1h"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "ml-auto flex items-center gap-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-controls": keyboardId, "aria-expanded": keyboardVisible, "aria-label": keyboardVisible ? i18n._(
        /*i18n*/
        {
          id: "po1CV7"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "nyTrvq"
        }
      ), className: cn(ICON_BUTTON, FOCUS_RING), onClick: toggleKeyboard, title: keyboardVisible ? i18n._(
        /*i18n*/
        {
          id: "po1CV7"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "nyTrvq"
        }
      ), type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Keyboard, { "aria-hidden": "true", className: "size-4" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(DropdownMenu, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(DropdownMenuTrigger, { asChild: true, children: /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "JcD7qf"
          }
        ), className: cn(ICON_BUTTON, FOCUS_RING), ref: moreActionsRef, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Ellipsis, { "aria-hidden": "true", className: "size-4" }) }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(DropdownMenuContent, { align: "end", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(DropdownMenuItem, { onSelect: () => {
            saveAsReturnTargetRef.current = moreActionsRef.current;
            closeAfterSaveAsRef.current = false;
            setSaveError(null);
            setSaveAsOpen(true);
          }, children: i18n._(
            /*i18n*/
            {
              id: "7Ea7o9"
            }
          ) }),
          draft.activeUserPreset && /* @__PURE__ */ jsxRuntimeExports.jsx(DropdownMenuItem, { onSelect: () => {
            renameReturnTargetRef.current = moreActionsRef.current;
            setSaveError(null);
            setPresetPendingRename(draft.activeUserPreset);
          }, children: i18n._(
            /*i18n*/
            {
              id: "D75sQI"
            }
          ) }),
          persisted.userPresets.length > 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs(DropdownMenuSub, { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(DropdownMenuSubTrigger, { children: i18n._(
              /*i18n*/
              {
                id: "QjgSyE"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(DropdownMenuSubContent, { children: persisted.userPresets.map((preset) => /* @__PURE__ */ jsxRuntimeExports.jsx(DropdownMenuItem, { onSelect: () => {
              deleteReturnTargetRef.current = moreActionsRef.current;
              setPresetPendingDelete(preset);
            }, variant: "destructive", children: preset.name }, preset.id)) })
          ] })
        ] })
      ] })
    ] })
  ] });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("bg-background flex min-h-0 flex-1 flex-col", className), children: [
    isApplePlatform() && keyboardLayout.error ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-destructive/40 bg-destructive/10 text-ui-body mx-[var(--settings-inset)] mt-3 mb-3 rounded-md border px-3 py-2.5", role: "alert", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: i18n._(
        /*i18n*/
        {
          id: "F3QTYN"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary break-words", children: keyboardLayout.error })
    ] }) : null,
    displayError && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-destructive/40 bg-destructive/10 mx-[var(--settings-inset)] mt-3 mb-3 flex shrink-0 items-start gap-2.5 rounded-md border px-3 py-2.5", role: "alert", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(CircleAlert, { "aria-hidden": "true", className: "text-destructive mt-0.5 size-4 shrink-0" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-ui-body min-w-0 flex-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-primary font-medium", children: displayError.code === "write" || displayError.code === "conflict" ? i18n._(
          /*i18n*/
          {
            id: "UDRTbE"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "kOSFoZ"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary break-words", children: displayError.message })
      ] }),
      errorFilePath && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 h-7 shrink-0 px-2.5 text-xs", onClick: () => {
        void getDesktopBridge().file.revealInFolder(errorFilePath);
      }, size: "sm", variant: "ghost", children: IS_MAC ? i18n._(
        /*i18n*/
        {
          id: "t3gf2s"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "rFTdVq"
        }
      ) })
    ] }),
    externallyChanged && isDirty && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-warning/50 bg-warning/10 mx-[var(--settings-inset)] mt-3 mb-3 flex shrink-0 items-center gap-2.5 rounded-md border px-3 py-2", role: "status", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-primary text-ui-body min-w-0 flex-1", children: i18n._(
        /*i18n*/
        {
          id: "wlvW-Z"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 h-7 shrink-0 px-2.5 text-xs", onClick: adoptPersisted, size: "sm", variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "sBpOmW"
        }
      ) })
    ] }),
    headerActions === void 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-[var(--settings-inset)] pb-2.5", children: presetControls }) : /* @__PURE__ */ jsxRuntimeExports.jsx(HeaderActions, { host: headerActions, children: presetControls }),
    keyboardVisible && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn(ISLAND, "mx-[var(--settings-inset)] mb-4 shrink-0 p-4"), id: keyboardId, ref: keyboardRef, children: /* @__PURE__ */ jsxRuntimeExports.jsx(ShortcutKeyboardLayout, { active, capturing: capture !== null, face: keyboardFace, highlight: preview, index: keyboardIndex, modifiers: keyModifiers, onModifiersChange: setKeyModifiers, onRevealCommand: revealCommand, onSelectKey: setSelectedKeyId, reservedReason, selectedKeyId }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex shrink-0 flex-wrap items-center gap-2 px-[var(--settings-inset)] py-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "relative min-w-[200px] flex-1", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Search, { "aria-hidden": "true", className: "text-text-tertiary pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { "aria-label": i18n._(
          /*i18n*/
          {
            id: "AbNeva"
          }
        ), className: "border-divider-strong focus-visible:border-primary/60 focus-visible:ring-primary/50 text-ui-body md:text-ui-body h-7 rounded-md border pr-14 pl-8 shadow-none", onChange: (event) => setSearch(event.target.value), onKeyDown: (event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          listRef.current?.querySelector("[data-shortcut-row]")?.focus();
        }, placeholder: i18n._(
          /*i18n*/
          {
            id: "Am_dyW"
          }
        ), ref: searchRef, value: search }),
        search ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "V8yTm6"
          }
        ), className: cn("text-text-tertiary hover:text-text-primary absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-sm", FOCUS_RING), onClick: () => {
          setSearch("");
          searchRef.current?.focus();
        }, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": "true", className: "size-3" }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Keycap, { className: "text-ui-label pointer-events-none absolute top-1/2 right-1.5 h-5 -translate-y-1/2 border-b", children: IS_MAC ? "⌘F" : "Ctrl F" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Select, { onValueChange: setGroupFilter, value: groupFilter, children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(SelectTrigger, { className: cn(SELECT_TRIGGER, "w-[156px] shrink-0"), size: "sm", children: /* @__PURE__ */ jsxRuntimeExports.jsx(SelectValue, {}) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs(SelectContent, { align: "start", position: "popper", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: ALL_GROUPS, children: i18n._(
            /*i18n*/
            {
              id: "ab3wto"
            }
          ) }),
          groups.map((group) => /* @__PURE__ */ jsxRuntimeExports.jsx(SelectItem, { className: SELECT_ITEM, value: group.id, children: group.label }, group.id))
        ] })
      ] }),
      visibleStatusOptions.length > 1 ? /* @__PURE__ */ jsxRuntimeExports.jsx(SegmentedControl, { className: "shrink-0", label: i18n._(
        /*i18n*/
        {
          id: "KwybLi"
        }
      ), onChange: setStatusFilter, options: visibleStatusOptions.map((option) => ({
        label: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          option.label,
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary tabular-nums", children: counts[option.id] })
        ] }),
        value: option.id
      })), value: statusFilter }) : null
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-h-0 flex-1 overflow-y-auto bg-inherit", ref: listRef, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "sr-only", id: hintId, children: i18n._(
        /*i18n*/
        {
          id: "84k0_f"
        }
      ) }),
      visibleGroups.length === 0 && /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center gap-2 px-[var(--settings-inset)] py-10", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body", children: emptyMessage }),
        hasFilters && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 h-7 px-2.5 text-xs", onClick: clearFilters, size: "sm", variant: "ghost", children: i18n._(
          /*i18n*/
          {
            id: "u8JHrO"
          }
        ) })
      ] }),
      visibleGroups.map((group) => /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": group.label, className: "bg-inherit px-[var(--settings-inset)] pb-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("h3", { className: "text-text-primary text-ui-subtitle sticky top-0 z-10 flex items-center gap-2 bg-inherit pt-2 pb-2 font-medium", children: [
          group.label,
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary font-normal tabular-nums", children: group.rows.length })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: cn(ISLAND, "overflow-hidden"), children: group.rows.map((row) => /* @__PURE__ */ jsxRuntimeExports.jsx(ShortcutCommandRow, { actionId: row.actionId, armed, bindings: row.bindings, captureSlot: active && capture?.actionId === row.actionId ? capture.slot : null, conflicts: conflictsByAction.get(row.actionId), existing, getActionLabel: describeAction, hintId, isModified: row.isModified, isTabStop: row.actionId === tabStopId, label: row.label, onAssign: (assignment) => handleAssign(row, assignment), onBeginCapture: (slot) => setCapture({
          actionId: row.actionId,
          slot
        }), onEndCapture: () => setCapture((current) => current?.actionId === row.actionId ? null : current), onFocusRow: () => setActiveRowId(row.actionId), onMoveFocus: moveRowFocus, onPreview: setPreview, onRemove: (index) => handleRemove(row, index), onReset: () => handleReset(row), scopeLabel: row.scopeLabel }, row.actionId)) })
      ] }, group.id)),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-label px-[var(--settings-inset)] py-3", children: i18n._(
        /*i18n*/
        {
          id: "77xS4d",
          values: {
            enterKey,
            removeKey
          }
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SettingsFooter, { actions: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      isDirty ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary", children: changedCount > 0 ? i18n._(
        /*i18n*/
        {
          id: "LOahCv",
          values: {
            changedCount
          }
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "sCTlv5"
        }
      ) }) : null,
      (onRequestClose || isDirty) && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 text-ui-body h-7 px-4", onClick: () => requestLeave(() => onRequestClose?.()), variant: "ghost", children: !onRequestClose ? i18n._(
        /*i18n*/
        {
          id: "bzSI52"
        }
      ) : isDirty ? i18n._(
        /*i18n*/
        {
          id: "dEgA5A"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "yz7wBu"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "focus-visible:ring-primary/50 text-ui-body h-7 px-5", disabled: !isDirty || isSaving, onClick: () => {
        void handleSave();
      }, variant: "default", children: isSaving ? i18n._(
        /*i18n*/
        {
          id: "XvjC4F"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "tfDRzk"
        }
      ) })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-live": "polite", className: "sr-only", children: announcement }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SaveShortcutPresetDialog, { defaultName: getPresetCopyName(currentPresetLabel, presetNames, i18n._(
      /*i18n*/
      {
        id: "he3ygx"
      }
    )), errorMessage: saveError?.message, existingNames: presetNames, isSaving, onCancel: () => {
      closeAfterSaveAsRef.current = false;
      setSaveAsOpen(false);
    }, onCloseAutoFocus: (event) => restorePresetMenuFocus(event, saveAsReturnTargetRef), onSave: (name) => {
      void handleSaveAsPreset(name);
    }, open: saveAsOpen }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SaveShortcutPresetDialog, { defaultName: presetPendingRename?.name ?? "", errorMessage: saveError?.message, existingNames: [...SHORTCUT_PRESETS.map((preset) => preset.label), ...persisted.userPresets.filter((preset) => preset.id !== presetPendingRename?.id).map((preset) => preset.name)], isSaving, mode: "rename", onCancel: () => setPresetPendingRename(null), onCloseAutoFocus: (event) => restorePresetMenuFocus(event, renameReturnTargetRef), onSave: (name) => void handleRenamePreset(name), open: presetPendingRename !== null }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { onOpenChange: (next) => {
      if (next) return;
      pendingLeaveRef.current = null;
      setDiscardConfirmOpen(false);
    }, open: discardConfirmOpen, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { className: "w-[340px] font-sans sm:max-w-[340px]", layout: "compact", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogHeader, { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(DialogTitle, { children: i18n._(
          /*i18n*/
          {
            id: "0EcUWz"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(DialogDescription, { className: "text-text-secondary", children: i18n._(
          /*i18n*/
          {
            id: "EQjnRQ"
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex justify-end gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-ui-body h-7 px-3", onClick: () => {
          pendingLeaveRef.current = null;
          setDiscardConfirmOpen(false);
        }, variant: "ghost", children: i18n._(
          /*i18n*/
          {
            id: "dEgA5A"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-ui-body h-7 px-3", onClick: confirmDiscard, variant: "destructive", children: i18n._(
          /*i18n*/
          {
            id: "bzSI52"
          }
        ) })
      ] })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(DeletePresetDialog, { isSaving, onCancel: () => setPresetPendingDelete(null), onCloseAutoFocus: (event) => restorePresetMenuFocus(event, deleteReturnTargetRef), onConfirm: (preset) => {
      void handleDeleteUserPreset(preset);
    }, preset: presetPendingDelete })
  ] });
}
function normalizeSnapshot(snapshot) {
  return {
    ...snapshot,
    overrides: normalizeShortcutOverrides(snapshot.overrides)
  };
}
function overridesEqual(a, b) {
  const keysA = Object.keys(a);
  if (keysA.length !== Object.keys(b).length) return false;
  return keysA.every((id) => {
    const valA = a[id];
    const valB = b[id];
    return Boolean(valA && valB) && stringListsEqual(valA, valB);
  });
}
function readKeyboardVisible() {
  try {
    return window.localStorage.getItem(KEYBOARD_VISIBLE_KEY) === "1";
  } catch {
    return false;
  }
}
function snapshotFromDraft(draft) {
  return {
    ...draft.activeUserPreset?.snapshot,
    basePresetId: draft.presetId,
    overrides: draft.overrides
  };
}
function stringListsEqual(a, b) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}
function writeKeyboardVisible(visible) {
  try {
    window.localStorage.setItem(KEYBOARD_VISIBLE_KEY, visible ? "1" : "0");
  } catch {
  }
}
function KeyboardSettingsPanel({
  active,
  headerActions,
  setLeaveGuard
}) {
  const panelRef = reactExports.useRef(null);
  const dirtyRef = reactExports.useRef(false);
  const onDirtyChange = reactExports.useCallback((dirty) => {
    dirtyRef.current = dirty;
  }, []);
  reactExports.useEffect(() => {
    setLeaveGuard((proceed) => {
      if (!dirtyRef.current) return true;
      panelRef.current?.requestLeave(proceed);
      return false;
    });
    return () => setLeaveGuard(null);
  }, [setLeaveGuard]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(KeyboardShortcutsPanel, { active, className: "bg-surface-raised", headerActions, onDirtyChange, ref: panelRef });
}
export {
  KeyboardSettingsPanel
};
