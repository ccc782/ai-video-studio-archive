import { r as reactExports, mV as subscribeDesktopAuth, mO as getDesktopAuthVersion, jh as getDesktopAuthUserId, j as jsxRuntimeExports, o as useEditorI18n, e1 as useQuery, fL as ingest, t as track, i as i18n, B as Button, n as cn, fQ as X, gu as useAtom, E as getDesktopBridge, fV as Dialog, fW as DialogContent, fY as DialogTitle, e as useLingui, L as LoaderCircle, pP as Toaster, e0 as useLocation, pQ as Outlet, pO as Navigate } from "./index-B3mT3MQl.js";
import { x as useAnyUser, R as RequireAuth, u as useUser, s as shouldOfferAgentOnboarding } from "./agent-onboarding-state-D13nu59t.js";
import { u as useBillingBannerDismissal, P as PendingCheckouts, b as billingBannerTransactionId } from "./pending-checkouts-CCB_ozdX.js";
import { d as isOverdueSubscription, i as isActiveSubscription, e as isCurrentUpgradeStatus } from "./payment-api-C__9OIQe.js";
import { bs as useBillingSubscription, lr as useCreditBalance, ls as subscribeUpgradeAttempt, lt as getUpgradeAttempt, lu as useOpenSettings, jZ as Info, ji as TriangleAlert, lv as showUpgradeStatus, lw as getPendingCheckouts, c9 as useEditorPreferences, bD as useRegisterShortcut, lx as matchesBinding, ew as isDispatcherSuspended, ly as SETTINGS_SECTIONS, bE as suspendDispatcher, ca as formatShortcutBinding, aW as IconGlyph, lz as settingsFocusReturnAtom, lA as settingsStateAtom, bZ as useEditorUi, lB as ShortcutDispatcherProvider, lo as isEditorPath, lC as HomePage } from "./app-layout-DcAoVnas.js";
import "./scheduled-tasks-page-B_ZEp2Xx.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./routing-BzS0upAP.js";
import "./source-version-CSYD67P1.js";
function getBillingIssue({
  attempt,
  attemptVerified = false,
  balance,
  billingRelationship,
  subscription,
  hasUnfinishedPayment = false,
  isDismissed
}) {
  const candidates = [];
  const invoiceId = subscription?.pendingUpgrade?.invoiceId;
  const matchingAttempt = attemptVerified && !!attempt?.invoiceId && attempt.status.invoiceId === attempt.invoiceId && (!invoiceId || attempt.invoiceId === invoiceId);
  if (matchingAttempt && attempt && (attempt.status.state === "payment_required" && attempt.status.actionRequired && !!attempt.status.actionUrl || attempt.status.state === "payment_failed" && (attempt.status.retryable || attempt.status.actionRequired && !!attempt.status.actionUrl))) {
    candidates.push({
      destination: "upgrade_status",
      issue: "upgrade_action_required",
      severity: "destructive"
    });
  }
  if (subscription?.billingModel !== "admin_grant" && isOverdueSubscription(subscription?.status) || subscription === null && billingRelationship?.billingModel !== "admin_grant" && (billingRelationship?.status === "past_due" || billingRelationship?.state === "unresolved" && !["incomplete", "incomplete_expired"].includes(billingRelationship.status))) {
    candidates.push({
      destination: "billing",
      issue: "billing_attention",
      severity: "destructive"
    });
  }
  if (hasUnfinishedPayment) candidates.push({
    destination: "checkout",
    issue: "unfinished_payment",
    severity: "info"
  });
  if (balance === 0) candidates.push({
    destination: "credits",
    issue: "credits_depleted",
    severity: "warning"
  });
  if (isActiveSubscription(subscription) && subscription.billingModel === "recurring" && subscription.cancelAtPeriodEnd && subscription.canResume === true) {
    candidates.push({
      destination: "billing",
      issue: "renewal_off",
      severity: "warning"
    });
  }
  if (subscription === null && billingRelationship?.state === "ended" && billingRelationship.billingModel !== "admin_grant" && !["incomplete", "incomplete_expired"].includes(billingRelationship.status)) {
    candidates.push({
      destination: "billing",
      issue: "plan_ended",
      severity: "warning"
    });
  }
  if (matchingAttempt && attempt && ["payment_processing", "paid_fulfilling"].includes(attempt.status.state)) {
    candidates.push({
      destination: "upgrade_status",
      issue: "payment_processing",
      severity: "info"
    });
  }
  return candidates.find((issue) => !isDismissed?.(issue)) ?? null;
}
function isKnownBillingSubscription(value) {
  if (value === null) return true;
  if (!value || typeof value !== "object") return false;
  return typeof value.id === "string" && value.id.length > 0 && ["admin_grant", "one_time_period", "recurring"].includes(value.billingModel) && typeof value.status === "string" && value.status.length > 0 && typeof value.cancelAtPeriodEnd === "boolean" && (value.canResume === void 0 || typeof value.canResume === "boolean") && (value.currentPeriodEnd === null || typeof value.currentPeriodEnd === "string" && Number.isFinite(Date.parse(value.currentPeriodEnd))) && !!value.plan && typeof value.plan.name === "string" && value.plan.name.length > 0 && Number.isFinite(value.plan.creditsAmount) && value.plan.creditsAmount >= 0;
}
function BillingIssueBanner() {
  const {
    user
  } = useAnyUser();
  const authVersion = reactExports.useSyncExternalStore(subscribeDesktopAuth, getDesktopAuthVersion);
  if (!user || user.id !== getDesktopAuthUserId()) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsx(AccountBillingIssueBanner, { authVersion, userId: user.id }, `${user.id}:${authVersion}`);
}
function AccountBillingIssueBanner({
  authVersion,
  userId
}) {
  const dismissal = useBillingBannerDismissal();
  const {
    formatDate
  } = useEditorI18n();
  const subscriptionQuery = useBillingSubscription(true);
  const balanceQuery = useCreditBalance(true);
  const attempt = reactExports.useSyncExternalStore(subscribeUpgradeAttempt, getUpgradeAttempt);
  const openSettings = useOpenSettings();
  const unfinished = useQuery({
    queryFn: ({
      signal
    }) => getPendingCheckouts(signal),
    queryKey: ["pending-checkouts", userId, authVersion],
    refetchOnWindowFocus: true,
    retry: false,
    staleTime: 3e4
  });
  reactExports.useEffect(() => {
    if (unfinished.error) ingest({
      error: unfinished.error,
      errorMessage: unfinished.error.message,
      eventName: "payment.checkout_lookup_failed",
      operation: "read_pending_checkouts",
      outcome: "error"
    });
  }, [unfinished.error]);
  const confirmed = reactExports.useRef({});
  if (!subscriptionQuery.error && isKnownBillingSubscription(subscriptionQuery.subscription)) {
    confirmed.current.subscription = subscriptionQuery.subscription;
    if (subscriptionQuery.billingRelationship !== void 0) {
      confirmed.current.billingRelationship = subscriptionQuery.billingRelationship;
    }
  }
  if (!balanceQuery.error && balanceQuery.data?.success && balanceQuery.data.authVersion === authVersion && balanceQuery.data.userId === userId && Number.isFinite(balanceQuery.data.balance)) {
    confirmed.current.balance = balanceQuery.data.balance;
  }
  const checkout = unfinished.data?.sessions.find((session) => !dismissal.isDismissed({
    severity: "info",
    transactionId: `checkout:${session.id}`,
    userId
  }));
  const identity = (candidate) => ({
    severity: candidate.severity,
    transactionId: billingBannerTransactionId({
      checkoutId: checkout?.id,
      invoiceId: attempt?.invoiceId ?? confirmed.current.subscription?.pendingUpgrade?.invoiceId,
      issue: candidate.issue,
      relationship: confirmed.current.billingRelationship,
      subscription: confirmed.current.subscription
    }),
    userId
  });
  const issue = getBillingIssue({
    ...confirmed.current,
    attempt,
    attemptVerified: !!attempt && isCurrentUpgradeStatus(attempt.status),
    balance: confirmed.current.balance,
    billingRelationship: confirmed.current.billingRelationship,
    hasUnfinishedPayment: Boolean(checkout),
    isDismissed: (candidate) => dismissal.isDismissed(identity(candidate)),
    subscription: confirmed.current.subscription
  });
  const shown = reactExports.useRef(/* @__PURE__ */ new Set());
  reactExports.useEffect(() => {
    if (!issue || shown.current.has(issue.issue)) return;
    shown.current.add(issue.issue);
    track("billing_banner_shown", {
      destination: issue.destination,
      issue: issue.issue,
      severity: issue.severity
    });
  }, [issue]);
  if (!issue) return null;
  if (issue.issue === "unfinished_payment") return /* @__PURE__ */ jsxRuntimeExports.jsx(PendingCheckouts, { enabled: true, presentation: "banner" });
  const failedUpgrade = issue.issue === "upgrade_action_required" && attempt?.status.state === "payment_failed";
  const failedRenewal = issue.issue === "billing_attention" && (isOverdueSubscription(confirmed.current.subscription?.status) || isOverdueSubscription(confirmed.current.billingRelationship?.status));
  const failedPlanName = failedUpgrade ? attempt?.status.newPlanName : confirmed.current.subscription?.plan.name ?? confirmed.current.billingRelationship?.planName;
  const failureMessage = failedUpgrade || failedRenewal ? failedPlanName ? i18n._(
    /*i18n*/
    {
      id: "iXSyV-",
      values: {
        plan: failedPlanName
      }
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "LoGlry"
    }
  ) : null;
  const copy = issueCopy(issue, confirmed.current.subscription, formatDate, failureMessage);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("relative flex shrink-0 flex-col gap-1.5 py-2 pr-12 pl-4 text-xs", issue.severity === "destructive" ? "bg-destructive/10 text-destructive" : issue.severity === "warning" ? "bg-warning/10 text-warning" : "bg-surface-tint text-text-secondary"), "data-billing-banner": issue.issue, "data-billing-severity": issue.severity, role: issue.severity === "destructive" ? "alert" : "status", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
      issue.severity === "info" ? /* @__PURE__ */ jsxRuntimeExports.jsx(Info, { "aria-hidden": "true", className: "size-3.5 shrink-0" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(TriangleAlert, { "aria-hidden": "true", className: "size-3.5 shrink-0" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "min-w-0 flex-1 basis-48 leading-5 font-medium [overflow-wrap:anywhere]", children: copy.message }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: cn("ml-auto h-auto min-h-6 max-w-full bg-transparent px-2 py-1 text-xs whitespace-normal shadow-none focus-visible:ring-2", issue.severity === "destructive" ? "text-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/60" : issue.severity === "warning" ? "text-warning hover:bg-warning/10 hover:text-warning focus-visible:ring-warning/60" : "text-text-secondary hover:bg-foreground/5 hover:text-text-secondary focus-visible:ring-text-secondary/60"), "data-billing-banner-action": issue.destination, "data-keyboard-input-keys": "Enter Space", onClick: () => {
        if (getDesktopAuthUserId() !== userId || getDesktopAuthVersion() !== authVersion) return;
        track("billing_banner_clicked", {
          destination: issue.destination,
          issue: issue.issue,
          severity: issue.severity
        });
        if (issue.destination === "upgrade_status") {
          const current = getUpgradeAttempt();
          if (!current || current !== attempt) return;
          const currentIssue = getBillingIssue({
            attempt: current,
            attemptVerified: isCurrentUpgradeStatus(current.status),
            balance: confirmed.current.balance,
            billingRelationship: confirmed.current.billingRelationship,
            subscription: confirmed.current.subscription
          });
          if (currentIssue?.destination !== "upgrade_status") return;
          showUpgradeStatus();
        } else openSettings({
          billingTab: issue.destination === "credits" ? "credits" : "billing",
          section: "credits",
          source: "billing_banner"
        });
      }, size: "sm", type: "button", variant: "ghost", children: copy.action })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
      /*i18n*/
      {
        id: "dj2xTE"
      }
    ), className: "hover:bg-foreground/5 absolute top-1/2 right-3 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:ring-current", "data-keyboard-input-keys": "Enter Space", onClick: () => {
      if (getDesktopAuthUserId() !== userId || getDesktopAuthVersion() !== authVersion) return;
      dismissal.dismiss(identity(issue));
      track("billing_banner_dismissed", {
        destination: issue.destination,
        issue: issue.issue,
        persistence: issue.severity === "destructive" ? "session" : "persistent",
        severity: issue.severity
      });
    }, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": "true", className: "size-4" }) })
  ] });
}
function issueCopy(issue, subscription, formatDate, failureMessage) {
  switch (issue.issue) {
    case "billing_attention":
      return {
        action: i18n._(
          /*i18n*/
          {
            id: "IJc2TM"
          }
        ),
        message: failureMessage ?? i18n._(
          /*i18n*/
          {
            id: "uiaVNb"
          }
        )
      };
    case "credits_depleted":
      return {
        action: i18n._(
          /*i18n*/
          {
            id: "dmQchn"
          }
        ),
        message: i18n._(
          /*i18n*/
          {
            id: "NlSibs"
          }
        )
      };
    case "payment_processing":
      return {
        action: i18n._(
          /*i18n*/
          {
            id: "T7GVJf"
          }
        ),
        message: i18n._(
          /*i18n*/
          {
            id: "YqmICR"
          }
        )
      };
    case "plan_ended":
      return {
        action: i18n._(
          /*i18n*/
          {
            id: "VnmR3X"
          }
        ),
        message: i18n._(
          /*i18n*/
          {
            id: "yk7mvJ"
          }
        )
      };
    case "renewal_off":
      return {
        action: i18n._(
          /*i18n*/
          {
            id: "VnmR3X"
          }
        ),
        message: subscription?.currentPeriodEnd ? i18n._(
          /*i18n*/
          {
            id: "3axVap",
            values: {
              date: formatDate(subscription.currentPeriodEnd)
            }
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "HMbIB5"
          }
        )
      };
    case "unfinished_payment":
      return {
        action: i18n._(
          /*i18n*/
          {
            id: "Gfpw2K"
          }
        ),
        message: i18n._(
          /*i18n*/
          {
            id: "x13t42"
          }
        )
      };
    case "upgrade_action_required":
      return {
        action: i18n._(
          /*i18n*/
          {
            id: "T7GVJf"
          }
        ),
        message: failureMessage ?? i18n._(
          /*i18n*/
          {
            id: "LQ2vef"
          }
        )
      };
  }
}
const CAPTURE_LISTENER_OPTIONS = {
  capture: true
};
function OpenKeyboardShortcutsShortcut({
  onOpen
}) {
  const {
    resolvedBindings
  } = useEditorPreferences();
  useRegisterShortcut("keyboard-shortcuts", (event) => {
    if (ignoreOpenerEvent(event)) return;
    event.preventDefault();
    onOpen();
  }, {
    textEditingAllowed: true
  });
  reactExports.useEffect(() => {
    let chordState = null;
    const handleKeyDown = (event) => {
      const keyboardEvent = event;
      if (typeof keyboardEvent.key !== "string") return;
      if (ignoreOpenerEvent(keyboardEvent)) {
        chordState = null;
        return;
      }
      for (const binding of resolvedBindings.get("keyboard-shortcuts") ?? []) {
        const result = matchesBinding(keyboardEvent, binding, chordState);
        if (result.matched) {
          chordState = null;
          event.preventDefault();
          event.stopImmediatePropagation();
          event.stopPropagation();
          onOpen();
          return;
        }
        if (result.consumedPrefix) {
          chordState = result.nextChordState ?? null;
        }
      }
    };
    const registeredTargets = /* @__PURE__ */ new Set();
    const watchedFrames = /* @__PURE__ */ new WeakSet();
    const teardowns = [];
    const addListener = (target) => {
      if (!target || registeredTargets.has(target)) return;
      const teardown = registerKeyboardShortcutTarget(target, handleKeyDown);
      if (!teardown) return;
      registeredTargets.add(target);
      teardowns.push(teardown);
    };
    const addFrameListeners = () => {
      for (const iframe of document.querySelectorAll("iframe")) {
        if (!watchedFrames.has(iframe)) {
          watchedFrames.add(iframe);
          iframe.addEventListener("load", addFrameListeners);
          teardowns.push(() => iframe.removeEventListener("load", addFrameListeners));
        }
        try {
          addListener(iframe.contentWindow);
          addListener(iframe.contentDocument);
        } catch {
        }
      }
    };
    addListener(window);
    addListener(document);
    addFrameListeners();
    const observer = new MutationObserver(addFrameListeners);
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
    return () => {
      observer.disconnect();
      for (const teardown of teardowns) {
        teardown();
      }
    };
  }, [onOpen, resolvedBindings]);
  return null;
}
function registerKeyboardShortcutTarget(target, listener) {
  if (!target) return null;
  const addedTypes = [];
  try {
    target.addEventListener("keydown", listener, CAPTURE_LISTENER_OPTIONS);
    addedTypes.push("keydown");
  } catch {
    for (const type of addedTypes) {
      unregisterKeyboardShortcutListener(target, type, listener);
    }
    return null;
  }
  return () => {
    for (const type of addedTypes) {
      unregisterKeyboardShortcutListener(target, type, listener);
    }
  };
}
function ignoreOpenerEvent(event) {
  return event.type !== "keydown" || event.defaultPrevented || isDispatcherSuspended() || event.repeat || event.isComposing || event.key === "Process" || event.keyCode === 229;
}
function unregisterKeyboardShortcutListener(target, type, listener) {
  try {
    target.removeEventListener(type, listener, CAPTURE_LISTENER_OPTIONS);
  } catch {
  }
}
function BillingAttentionIndicator({
  enabled
}) {
  const {
    subscription
  } = useBillingSubscription(enabled);
  const upgrade = reactExports.useSyncExternalStore(subscribeUpgradeAttempt, getUpgradeAttempt);
  const needsVerification = upgrade?.status.actionRequired && upgrade.invoiceId === subscription?.pendingUpgrade?.invoiceId;
  if (subscription?.status !== "past_due" && !needsVerification) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-label": i18n._(
    /*i18n*/
    {
      id: "tyjGno"
    }
  ), className: "bg-destructive absolute top-1 right-1 size-1.5 rounded-full", "data-billing-attention": "action", role: "status" });
}
const INSET_FOCUS = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-text-primary";
const NAV_ITEM = "group/nav-item text-text-secondary hover:bg-surface-tint hover:text-text-primary relative flex h-7 items-center gap-2.5 rounded-control px-2.5 text-left text-ui-body transition-colors motion-reduce:transition-none @max-[47.5rem]:justify-center @max-[47.5rem]:px-0";
const NAV_LABEL = "truncate leading-7 @max-[47.5rem]:pointer-events-none @max-[47.5rem]:invisible @max-[47.5rem]:absolute @max-[47.5rem]:left-full @max-[47.5rem]:z-10 @max-[47.5rem]:ml-1.5 @max-[47.5rem]:rounded-control @max-[47.5rem]:border @max-[47.5rem]:border-divider-strong @max-[47.5rem]:bg-surface-overlay @max-[47.5rem]:px-2 @max-[47.5rem]:py-1 @max-[47.5rem]:text-ui-label @max-[47.5rem]:leading-4 @max-[47.5rem]:text-text-primary @max-[47.5rem]:group-hover/nav-item:visible @max-[47.5rem]:group-focus-visible/nav-item:visible";
const NAV_TEXT = "flex h-7 min-w-0 flex-1 flex-wrap items-center gap-x-2.5 overflow-hidden @max-[47.5rem]:contents";
const NAV_SHORTCUT = "text-text-tertiary ml-auto shrink-0 text-ui-label leading-none tracking-[0.06em] whitespace-nowrap @max-[47.5rem]:hidden";
const NAV_TOOLTIP_KEYS = "text-text-tertiary ml-2 hidden tracking-[0.06em] @max-[47.5rem]:inline";
const NAV_KEYS = {
  ArrowDown: 1,
  ArrowUp: -1,
  End: "end",
  Home: "home"
};
function SettingsDialog() {
  useEditorI18n();
  const sections = SETTINGS_SECTIONS;
  const [state, setState] = useAtom(settingsStateAtom);
  const [focusReturn, setFocusReturn] = useAtom(settingsFocusReturnAtom);
  reactExports.useEffect(() => () => setFocusReturn(null), [setFocusReturn]);
  const openSettings = useOpenSettings();
  const {
    resolvedBindings
  } = useEditorPreferences();
  const [guards] = reactExports.useState(() => /* @__PURE__ */ new Map());
  const [mounted, setMounted] = reactExports.useState([]);
  const [wasOpen, setWasOpen] = reactExports.useState(false);
  const navRef = reactExports.useRef(null);
  const headingId = reactExports.useId();
  reactExports.useEffect(() => {
    if (state.open && state.section === "credits" && state.billingTabRequest) {
      document.getElementById(headingId)?.focus();
    }
  }, [headingId, state.billingTabRequest, state.open, state.section]);
  const [actionHosts, setActionHosts] = reactExports.useState({});
  const hostRefs = reactExports.useRef(/* @__PURE__ */ new Map());
  const hostRef = (id) => {
    let ref = hostRefs.current.get(id);
    if (!ref) {
      ref = (node) => setActionHosts((current) => current[id] === (node ?? void 0) ? current : {
        ...current,
        [id]: node ?? void 0
      });
      hostRefs.current.set(id, ref);
    }
    return ref;
  };
  const active = sections.find((section) => section.id === state.section) ?? sections[0];
  if (state.open !== wasOpen) {
    setWasOpen(state.open);
    if (state.open) setMounted([active.id]);
  } else if (state.open && !mounted.includes(active.id)) {
    setMounted([...mounted, active.id]);
  }
  useRegisterShortcut("open-settings", (event) => {
    event.preventDefault();
    openSettings({
      source: "shortcut"
    });
  });
  reactExports.useEffect(() => getDesktopBridge().window.onOpenSettings(() => openSettings({
    source: "app_menu"
  })), [openSettings]);
  reactExports.useEffect(() => state.open ? suspendDispatcher() : void 0, [state.open]);
  const requestClose = reactExports.useCallback((onClosed) => {
    const approved = /* @__PURE__ */ new Set();
    const attempt = () => {
      for (const [sectionId, guard] of guards) {
        if (approved.has(sectionId)) continue;
        const allowed = guard(() => {
          approved.add(sectionId);
          attempt();
        });
        if (!allowed) {
          setState((current) => ({
            ...current,
            section: sectionId
          }));
          return;
        }
      }
      setState((current) => ({
        ...current,
        open: false
      }));
      onClosed?.();
    };
    attempt();
  }, [guards, setState]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { onOpenChange: (nextOpen) => {
    if (!nextOpen) requestClose();
  }, open: state.open, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { "aria-describedby": void 0, className: "bg-surface-raised border-divider-strong rounded-dialog @container flex h-[min(700px,calc(100vh-64px))] w-[min(1040px,calc(100vw-64px))] max-w-none flex-row overflow-hidden font-sans [--settings-control-radius:var(--radius-control)] [--settings-island-radius:var(--radius-card)] motion-reduce:animate-none sm:max-w-none", "data-settings-section": active.id, "data-ui": "settings", layout: "flush", onCloseAutoFocus: (event) => {
    event.preventDefault();
    if (state.open) return;
    setFocusReturn(null);
    if (document.querySelector('[role="dialog"][data-state="open"]')) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused !== document.body && focused.isConnected && !focused.closest('[data-ui="settings"]')) return;
    const sameAccount = focusReturn?.userId === getDesktopAuthUserId() && focusReturn.authVersion === getDesktopAuthVersion();
    for (const target of [sameAccount ? focusReturn?.opener : null, sameAccount ? focusReturn?.fallback : null, ...document.querySelectorAll("[data-settings-focus-fallback]")]) {
      if (!target?.isConnected || target.matches(":disabled") || target.closest('[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"]')) continue;
      target.focus({
        preventScroll: true
      });
      if (document.activeElement === target) break;
    }
  }, onEscapeKeyDown: (event) => event.stopPropagation(), onOpenAutoFocus: (event) => {
    event.preventDefault();
    if (state.billingTabRequest) {
      document.getElementById(headingId)?.focus();
      return;
    }
    navRef.current?.querySelector("[aria-current='page']")?.focus();
  }, overlayClassName: "bg-black/40", showCloseButton: false, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("aside", { className: "settings-rail bg-surface-default border-divider flex w-[216px] shrink-0 flex-col border-r [--radius:var(--radius-card)] @max-[47.5rem]:w-14", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "settings-name flex h-13 shrink-0 items-center px-4.5 @max-[47.5rem]:sr-only", children: /* @__PURE__ */ jsxRuntimeExports.jsx(DialogTitle, { className: "text-text-tertiary text-ui-label font-medium", children: i18n._(
        /*i18n*/
        {
          id: "Tz0i8g"
        }
      ) }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("nav", { "aria-label": i18n._(
        /*i18n*/
        {
          id: "Tz0i8g"
        }
      ), className: "settings-nav flex flex-col gap-0.5 px-2 pt-1 @max-[47.5rem]:pt-3", onKeyDown: moveNavFocus, ref: navRef, children: sections.map((section) => {
        const isActive = section.id === active.id;
        const title = section.title();
        const binding = section.shortcut ? resolvedBindings.get(section.shortcut)?.[0] : void 0;
        const keys = binding ? formatShortcutBinding(binding) : "";
        return /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-current": isActive ? "page" : void 0, "aria-label": title, className: cn(NAV_ITEM, INSET_FOCUS, isActive && "bg-surface-selected hover:bg-surface-selected text-text-selected"), onClick: () => openSettings({
          section: section.id,
          source: "settings_nav"
        }), type: "button", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(IconGlyph, { "aria-hidden": "true", className: "size-4 shrink-0", icon: section.icon }),
          section.id === "credits" ? /* @__PURE__ */ jsxRuntimeExports.jsx(BillingAttentionIndicator, { enabled: state.open }) : null,
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: NAV_TEXT, children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: NAV_LABEL, children: [
              section.railTitle?.() ?? title,
              keys ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: NAV_TOOLTIP_KEYS, children: keys }) : null
            ] }),
            keys ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": "true", className: NAV_SHORTCUT, children: keys }) : null
          ] })
        ] }, section.id);
      }) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-labelledby": headingId, className: "settings-main flex min-w-0 flex-1 flex-col [--radius:var(--radius-card)] [--settings-inset:1.5rem] @max-[47.5rem]:[--settings-inset:1.25rem]", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("header", { className: "settings-titlebar flex min-h-13 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-[var(--settings-inset)] py-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "text-text-primary text-ui-subtitle mr-auto font-sans font-medium tracking-normal", id: headingId, tabIndex: -1, children: active.title() }),
        sections.filter((section) => mounted.includes(section.id)).map((section) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("flex min-w-0 flex-wrap items-center gap-1.5", section.id !== active.id && "hidden"), ref: hostRef(section.id) }, section.id)),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "yz7wBu"
          }
        ), className: cn("settings-dismiss text-icon hover:bg-surface-tint hover:text-text-primary -mr-1.5 grid size-7 shrink-0 place-items-center rounded-control transition-colors motion-reduce:transition-none", INSET_FOCUS), onClick: () => requestClose(), type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(IconGlyph, { "aria-hidden": "true", className: "size-4", icon: X }) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "settings-content relative min-h-0 flex-1", children: sections.filter((section) => mounted.includes(section.id)).map((section) => /* @__PURE__ */ jsxRuntimeExports.jsx(SettingsPanelSlot, { active: state.open && section.id === active.id, billingTabRequest: section.id === "credits" ? state.billingTabRequest : void 0, guards, headerActions: actionHosts[section.id], requestClose, section }, section.id)) })
    ] })
  ] }) });
}
function moveNavFocus(event) {
  const move = NAV_KEYS[event.key];
  if (move === void 0) return;
  const items = Array.from(event.currentTarget.querySelectorAll("button"));
  const index = items.findIndex((item) => item === document.activeElement);
  if (index < 0) return;
  event.preventDefault();
  const next = move === "home" ? 0 : move === "end" ? items.length - 1 : (index + move + items.length) % items.length;
  items[next]?.focus();
}
function SettingsPanelSlot({
  active,
  billingTabRequest,
  guards,
  headerActions,
  requestClose,
  section
}) {
  useLingui();
  const {
    id,
    Panel
  } = section;
  const setLeaveGuard = reactExports.useCallback((guard) => {
    if (guard) guards.set(id, guard);
    else guards.delete(id);
  }, [guards, id]);
  reactExports.useEffect(() => () => {
    guards.delete(id);
  }, [guards, id]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("absolute inset-0 flex flex-col", !active && "hidden"), children: /* @__PURE__ */ jsxRuntimeExports.jsx(reactExports.Suspense, { fallback: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid flex-1 place-items-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { "aria-label": i18n._(
    /*i18n*/
    {
      id: "yQE2r9"
    }
  ), className: "text-text-tertiary size-5 animate-spin" }) }), children: /* @__PURE__ */ jsxRuntimeExports.jsx(Panel, { active, billingTabRequest, headerActions: headerActions ?? null, requestClose, setLeaveGuard }) }) });
}
function SettingsHost() {
  const {
    resolvedThemeMode
  } = useEditorUi();
  const openKeyboardSettings = useOpenKeyboardSettings();
  const openKeyboardShortcut = reactExports.useCallback(() => openKeyboardSettings("shortcut"), [openKeyboardSettings]);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(Toaster, { position: "bottom-right", theme: resolvedThemeMode }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(OpenKeyboardShortcutsShortcut, { onOpen: openKeyboardShortcut }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SettingsDialog, {})
  ] });
}
function useOpenKeyboardSettings() {
  const openSettings = useOpenSettings();
  return reactExports.useCallback((source) => {
    openSettings({
      section: "keyboard",
      source
    });
  }, [openSettings]);
}
function RequireAuthLayout() {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(RequireAuth, { children: /* @__PURE__ */ jsxRuntimeExports.jsxs(ShortcutDispatcherProvider, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(SettingsHost, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingIssueBanner, {}),
    /* @__PURE__ */ jsxRuntimeExports.jsx(AgentOnboardingGate, {})
  ] }) });
}
function AgentOnboardingGate() {
  const location = useLocation();
  const {
    user
  } = useUser();
  const onboardingPath = "/agent-onboarding";
  const homePath = location.pathname === "/home";
  const [hasVisitedHome, setHasVisitedHome] = reactExports.useState(homePath);
  reactExports.useEffect(() => {
    if (homePath) setHasVisitedHome(true);
  }, [homePath]);
  if (isEditorPath(location.pathname)) return /* @__PURE__ */ jsxRuntimeExports.jsx(Outlet, {});
  if (location.pathname !== onboardingPath && new URLSearchParams(location.search).get("pricing") !== "1" && !["canceled", "success"].includes(new URLSearchParams(location.search).get("payment") ?? "") && shouldOfferAgentOnboarding(user.id)) {
    const redirect = `${location.pathname}${location.search}`;
    return /* @__PURE__ */ jsxRuntimeExports.jsx(Navigate, { replace: true, to: `${onboardingPath}?redirect=${encodeURIComponent(redirect)}` });
  }
  const skillPage = location.pathname.startsWith("/skills/");
  const keepHome = homePath || skillPage && hasVisitedHome;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    keepHome ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": skillPage, className: skillPage ? "hidden" : "flex min-h-0 flex-1 flex-col", inert: skillPage, children: /* @__PURE__ */ jsxRuntimeExports.jsx(HomePage, {}) }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsx(Outlet, {})
  ] });
}
export {
  RequireAuthLayout as default
};
