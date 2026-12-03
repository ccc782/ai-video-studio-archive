import { r as reactExports, e as useLingui, o as useEditorI18n, mV as subscribeDesktopAuth, mO as getDesktopAuthVersion, jh as getDesktopAuthUserId, e1 as useQuery, fL as ingest, j as jsxRuntimeExports, i as i18n, B as Button, fQ as X, t as track } from "./index-B3mT3MQl.js";
import { x as useAnyUser } from "./agent-onboarding-state-D13nu59t.js";
import { jZ as Info, gm as ExternalLink, ne as CancelCheckoutDialog, nf as CheckoutStatusDialog, lw as getPendingCheckouts } from "./app-layout-DcAoVnas.js";
const STORAGE_PREFIX = "chatcut.billing.banner-dismissed:v1:";
function createBillingBannerDismissalStore(storage = () => localStorage) {
  const persistentFallback = /* @__PURE__ */ new Set();
  const transient = /* @__PURE__ */ new Set();
  const listeners = /* @__PURE__ */ new Set();
  let revision = 0;
  const key = (input) => STORAGE_PREFIX + JSON.stringify([input.userId, input.transactionId]);
  const notify = () => {
    revision += 1;
    for (const listener of listeners) listener();
  };
  const onStorage = (event) => {
    if (event.key === null || event.key.startsWith(STORAGE_PREFIX)) notify();
  };
  return {
    subscribe(listener) {
      if (listeners.size === 0 && typeof window !== "undefined") window.addEventListener("storage", onStorage);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      };
    },
    getSnapshot: () => revision,
    getServerSnapshot: () => 0,
    isDismissed(input) {
      const id = key(input);
      if (input.severity === "destructive") return transient.has(id);
      try {
        return storage().getItem(id) === "1" || persistentFallback.has(id);
      } catch {
        return persistentFallback.has(id);
      }
    },
    dismiss(input) {
      const id = key(input);
      if (input.severity === "destructive") transient.add(id);
      else {
        try {
          storage().setItem(id, "1");
        } catch {
          persistentFallback.add(id);
        }
      }
      notify();
    }
  };
}
function billingBannerTransactionId(input) {
  if (input.issue === "unfinished_payment" && input.checkoutId) return `checkout:${input.checkoutId}`;
  if (["upgrade_action_required", "payment_processing"].includes(input.issue) && input.invoiceId) return `invoice:${input.invoiceId}`;
  return JSON.stringify([input.issue, input.subscription?.id ?? null, input.subscription?.currentPeriodStart ?? null, input.subscription?.currentPeriodEnd ?? input.relationship?.currentPeriodEnd ?? null, input.issue === "credits_depleted" ? input.subscription?.creditsRefreshedAt ?? null : null, input.subscription ? null : input.relationship?.planName ?? null]);
}
const store = createBillingBannerDismissalStore();
function useBillingBannerDismissal() {
  reactExports.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  return store;
}
function PendingCheckouts({
  enabled,
  presentation = "settings"
}) {
  useLingui();
  const dismissal = useBillingBannerDismissal();
  const {
    user
  } = useAnyUser();
  const {
    formatCurrencyFromCents
  } = useEditorI18n();
  const authVersion = reactExports.useSyncExternalStore(subscribeDesktopAuth, getDesktopAuthVersion);
  const viewerId = user?.id === getDesktopAuthUserId() ? user?.id ?? null : null;
  const [selected, setSelected] = reactExports.useState(null);
  const [continuing, setContinuing] = reactExports.useState(null);
  const [canceling, setCanceling] = reactExports.useState(null);
  const requestId = reactExports.useRef(0);
  reactExports.useLayoutEffect(() => {
    setSelected(null);
    setContinuing(null);
    setCanceling(null);
  }, [authVersion, enabled, viewerId]);
  const query = useQuery({
    enabled: enabled && viewerId !== null,
    queryFn: ({
      signal
    }) => getPendingCheckouts(signal),
    queryKey: ["pending-checkouts", viewerId, authVersion],
    refetchOnWindowFocus: true,
    retry: false,
    staleTime: 3e4
  });
  reactExports.useEffect(() => {
    if (!enabled || !query.error) return;
    ingest({
      error: query.error,
      errorMessage: query.error.message,
      eventName: "payment.checkout_lookup_failed",
      operation: "read_pending_checkouts",
      outcome: "error"
    });
  }, [enabled, query.error]);
  if (!enabled || !viewerId) return null;
  const banner = presentation === "banner";
  const sessions = (query.data?.sessions ?? []).filter((checkout) => !banner || !dismissal.isDismissed({
    severity: "info",
    transactionId: `checkout:${checkout.id}`,
    userId: viewerId
  }));
  const source = banner ? "banner" : "billing";
  const recordAction = (action) => {
    if (banner) track("billing_banner_clicked", {
      action,
      destination: "checkout",
      issue: "unfinished_payment",
      severity: "info"
    });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    query.error && !banner ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "billing-attention", "data-state": "read-failed", role: "alert", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Info, { "aria-hidden": "true", size: 18 }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { children: i18n._(
          /*i18n*/
          {
            id: "AtemeJ"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: i18n._(
          /*i18n*/
          {
            id: "bMT_nV"
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { disabled: query.isFetching, onClick: () => void query.refetch(), size: "sm", variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "6gRgw8"
        }
      ) })
    ] }) : sessions.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
      /*i18n*/
      {
        id: "x13t42"
      }
    ), "data-pending-checkouts": true, children: [
      (banner ? sessions.slice(0, 1) : sessions).map((checkout) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: banner ? "bg-surface-tint text-text-secondary relative flex shrink-0 flex-wrap items-center gap-2 py-2 pr-12 pl-4 text-xs" : "billing-attention", "data-billing-banner": banner ? "unfinished_payment" : void 0, "data-billing-severity": "info", "data-checkout-session-id": checkout.id, "data-state": "unfinished-payment", role: "status", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Info, { "aria-hidden": "true", size: 18 }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: banner ? "min-w-0 flex-1 basis-48 leading-5" : "min-w-0", children: [
          banner ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "font-medium", children: [
            i18n._(
              /*i18n*/
              {
                id: "x13t42"
              }
            ),
            " ·",
            " "
          ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { children: i18n._(
              /*i18n*/
              {
                id: "x13t42"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: i18n._(
              /*i18n*/
              {
                id: "aFilRz"
              }
            ) })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: banner ? "inline break-words" : "break-words", children: [
            checkout.planName,
            checkout.amountCents !== null && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
              " ",
              "·",
              " ",
              formatCurrencyFromCents(checkout.amountCents, checkout.currency)
            ] })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: banner ? "ml-auto flex min-w-0 flex-wrap items-center gap-1" : "billing-payment-actions", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: "billing-payment-action hover:bg-foreground/5 h-auto min-h-8 max-w-full whitespace-normal text-inherit hover:text-inherit", "data-keyboard-input-keys": "Enter Space", disabled: continuing !== null || canceling !== null, onClick: () => {
            recordAction("continue_payment");
            setContinuing(checkout.id);
            setSelected({
              authVersion,
              checkout,
              requestId: ++requestId.current,
              viewerId
            });
          }, size: "sm", variant: "ghost", children: [
            continuing === checkout.id ? i18n._(
              /*i18n*/
              {
                id: "pWT04I"
              }
            ) : i18n._(
              /*i18n*/
              {
                id: "Gfpw2K"
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(ExternalLink, { "aria-hidden": "true", className: "size-3.5" })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "hover:bg-foreground/5 h-auto min-h-8 max-w-full whitespace-normal text-inherit hover:text-inherit", "data-keyboard-input-keys": "Enter Space", disabled: continuing !== null || canceling !== null, onClick: () => {
            recordAction("cancel_payment");
            setSelected(null);
            setCanceling(checkout);
          }, size: "sm", variant: "ghost", children: i18n._(
            /*i18n*/
            {
              id: "Arjq74"
            }
          ) })
        ] }),
        banner && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-label": i18n._(
          /*i18n*/
          {
            id: "dj2xTE"
          }
        ), className: "hover:bg-foreground/5 absolute top-1/2 right-3 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:ring-current", "data-keyboard-input-keys": "Enter Space", onClick: () => {
          if (getDesktopAuthUserId() !== viewerId || getDesktopAuthVersion() !== authVersion) return;
          dismissal.dismiss({
            severity: "info",
            transactionId: `checkout:${checkout.id}`,
            userId: viewerId
          });
          track("billing_banner_dismissed", {
            destination: "checkout",
            issue: "unfinished_payment",
            persistence: "persistent",
            severity: "info"
          });
        }, type: "button", children: /* @__PURE__ */ jsxRuntimeExports.jsx(X, { "aria-hidden": "true", className: "size-4" }) })
      ] }, checkout.id)),
      query.data?.hasMore && !banner && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary mb-6 text-xs", children: i18n._(
        /*i18n*/
        {
          id: "zP77-6"
        }
      ) })
    ] }) : null,
    selected?.viewerId === viewerId && selected?.authVersion === authVersion && /* @__PURE__ */ jsxRuntimeExports.jsx(CheckoutRecovery, { authVersion, checkout: selected.checkout, onClose: () => {
      setSelected(null);
      setContinuing(null);
    }, onDirectContinue: () => setContinuing(null), onResolved: () => void query.refetch(), source, viewerId }, `${viewerId}:${authVersion}:${selected.checkout.id}:${selected.requestId}`),
    canceling && /* @__PURE__ */ jsxRuntimeExports.jsx(CancelCheckoutDialog, { checkout: canceling, onCanceled: () => {
      setCanceling(null);
      setSelected(null);
      setContinuing(null);
    }, onCheckStatus: () => {
      setSelected({
        authVersion,
        checkout: canceling,
        requestId: ++requestId.current,
        viewerId
      });
      setCanceling(null);
    }, onClose: () => setCanceling(null), source })
  ] });
}
function CheckoutRecovery({
  authVersion,
  checkout,
  onClose,
  onDirectContinue,
  onResolved,
  source,
  viewerId
}) {
  const opener = reactExports.useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const isCurrent = () => viewerId === getDesktopAuthUserId() && authVersion === getDesktopAuthVersion();
  reactExports.useEffect(() => {
    track("checkout_recovery_shown", {
      checkout_session_id: checkout.id,
      kind: checkout.kind,
      source
    });
  }, [checkout.id, checkout.kind, source]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(CheckoutStatusDialog, { continueDirectly: true, onClose, onCloseAutoFocus: (event) => {
    event.preventDefault();
    if (isCurrent() && opener.current?.isConnected) opener.current.focus();
  }, onContinue: () => {
    if (isCurrent()) track("checkout_recovery_continued", {
      checkout_session_id: checkout.id,
      kind: checkout.kind,
      source
    });
  }, onDirectContinue, onResolved, sessionId: checkout.id });
}
export {
  PendingCheckouts as P,
  billingBannerTransactionId as b,
  useBillingBannerDismissal as u
};
