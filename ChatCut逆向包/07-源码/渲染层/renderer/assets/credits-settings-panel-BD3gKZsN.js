import { f as createLucideIcon, j as jsxRuntimeExports, A as Trans, e as useLingui, i as i18n, n as cn, r as reactExports, o as useEditorI18n, L as LoaderCircle, qC as openCheckoutUrl, t as track, em as toast, jh as getDesktopAuthUserId, mO as getDesktopAuthVersion, B as Button, qX as ChatCutLogo, h as fetchApi, e2 as ApiError, fr as reactDomExports, fV as Dialog, fW as DialogContent, fY as DialogTitle, fX as DialogHeader, g8 as DialogBody } from "./index-B3mT3MQl.js";
import { aO as Skeleton, a8 as Tabs, a9 as TabsList, aa as TabsTrigger, c1 as TabsContent, mX as useCreditDaySummary, mY as useCreditTypeSummary, mZ as useCreditTransactions, mN as OUTLINE_BUTTON, m_ as usePricing, m$ as PricingPlaceholder, n0 as CreditPacksSection, n1 as useBillingOverview, mi as PanelNotice, n2 as CreditCard, mn as QUIET_BUTTON, gm as ExternalLink, lr as useCreditBalance, n3 as useCreditGrants, n4 as useRefreshCredits, bs as useBillingSubscription, mQ as SOLID_BUTTON, n5 as planUpgradeTitle, mk as ISLAND, n6 as catalogDiscounts, n7 as discountedAmountMinor, l3 as Undo2, ls as subscribeUpgradeAttempt, lt as getUpgradeAttempt, ji as TriangleAlert, jZ as Info, n8 as upgradeFailureMessage, n9 as PanelRow, na as readStoredUpgradeAttempt, nb as updateUpgradeAttemptStatus, lv as showUpgradeStatus, nc as startUpgradeAttempt, nd as useReloadCreditsOnBillingChange, mj as SETTINGS_PAGE, bv as PricingDialog } from "./app-layout-DcAoVnas.js";
import { C as Check, o as ChevronRight, x as useAnyUser } from "./agent-onboarding-state-D13nu59t.js";
import { P as PendingCheckouts } from "./pending-checkouts-CCB_ozdX.js";
import { C as ChevronDown, ac as ChevronUp } from "./scheduled-tasks-page-B_ZEp2Xx.js";
import { J as createPortalSession, i as isActiveSubscription, g as getPlans, v as previewSubscriptionChange, s as changeSubscription, h as invalidateSubscriptionCache, K as getSubscriptionPayment, d as isOverdueSubscription, e as isCurrentUpgradeStatus, B as isSubscriptionUpgradeSettled, m as getRenewalPayment, L as retryRenewalPayment, A as getSubscriptionUpgradeStatus, x as resumeSubscription, M as cancelSubscription } from "./payment-api-C__9OIQe.js";
import { C as CircleCheck } from "./circle-check-jBe9Kk7y.js";
import { A as ArrowLeft } from "./routing-BzS0upAP.js";
import "./agent-onboarding-loading-Bj2qwwno.js";
import "./links-oebO_N5l.js";
import "./source-version-CSYD67P1.js";
import "./input-ChuHWlkp.js";
import "./agent-presentation-BcZdD8E3.js";
const __iconNode$1 = [
  ["path", { d: "M8 2v4", key: "1cmpym" }],
  ["path", { d: "M16 2v4", key: "4m81vk" }],
  ["rect", { width: "18", height: "18", x: "3", y: "4", rx: "2", key: "1hopcy" }],
  ["path", { d: "M3 10h18", key: "8toen8" }],
  ["path", { d: "M8 14h.01", key: "6423bh" }],
  ["path", { d: "M12 14h.01", key: "1etili" }],
  ["path", { d: "M16 14h.01", key: "1gbofw" }],
  ["path", { d: "M8 18h.01", key: "lrp35t" }],
  ["path", { d: "M12 18h.01", key: "mhygvu" }],
  ["path", { d: "M16 18h.01", key: "kzsmim" }]
];
const CalendarDays = createLucideIcon("calendar-days", __iconNode$1);
const __iconNode = [
  ["path", { d: "M13 16H8", key: "wsln4y" }],
  ["path", { d: "M14 8H8", key: "1l3xfs" }],
  ["path", { d: "M16 12H8", key: "1fr5h0" }],
  [
    "path",
    {
      d: "M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z",
      key: "ycz6yz"
    }
  ]
];
const ReceiptText = createLucideIcon("receipt-text", __iconNode);
function CreditActivityDescription({
  description
}) {
  return description === "Web Scrape" ? /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
  {
    id: "74IdKZ"
  } }) : description;
}
function BillingLoading({
  children,
  className,
  label,
  section
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-busy": "true", "aria-label": label, className, "data-billing-loading": section, role: "group", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "sr-only", children: i18n._(
      /*i18n*/
      {
        id: "yQE2r9"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": "true", children })
  ] });
}
function BillingPlaceholder({
  className
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Skeleton, { "aria-hidden": "true", className: cn("bg-foreground/[0.08] max-w-full rounded-control motion-reduce:animate-none dark:bg-white/[0.12]", className) });
}
function CreditSourcesSkeleton({
  compact = false
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx(BillingLoading, { label: i18n._(
    /*i18n*/
    {
      id: "2OYV2V"
    }
  ), section: "grants", children: compact ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-col gap-2 py-1", children: [0, 1].map((row) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "size-1.5 shrink-0" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 flex-1" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-7" })
  ] }, row)) }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "divide-divider divide-y", children: [0, 1, 2].map((row) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-3 py-3.5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 min-w-0 flex-[1.6]" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 min-w-0 flex-[1.2]" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 min-w-0 flex-1" })
  ] }, row)) }) });
}
function PaymentDetailsSkeleton() {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
      /*i18n*/
      {
        id: "RhQWz_"
      }
    ), className: "border-divider border-b py-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-4 flex flex-wrap items-center justify-between gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-ui-subtitle font-medium", children: i18n._(
          /*i18n*/
          {
            id: "RhQWz_"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-7 w-20 shrink-0" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(BillingLoading, { label: i18n._(
        /*i18n*/
        {
          id: "RhQWz_"
        }
      ), section: "payment-details", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-start gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-8 w-9 shrink-0" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 space-y-2 py-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-4 w-40" }),
            /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-24" })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-divider mt-4 flex items-center justify-between gap-3 border-t pt-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 space-y-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-4 w-32" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-48" })
        ] }) })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
      /*i18n*/
      {
        id: "F7nA5_"
      }
    ), className: "py-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-3 flex flex-wrap items-center justify-between gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-ui-subtitle font-medium", children: i18n._(
          /*i18n*/
          {
            id: "F7nA5_"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-7 w-20 shrink-0" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(BillingLoading, { label: i18n._(
        /*i18n*/
        {
          id: "F7nA5_"
        }
      ), section: "invoices", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "divide-divider divide-y", children: [0, 1, 2].map((row) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center gap-3 py-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "size-4 shrink-0" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 basis-24 space-y-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-28" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-24" })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-12" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-5 w-10" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-5 w-9" })
      ] }, row)) }) })
    ] })
  ] });
}
function PlanSummarySkeleton() {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
    /*i18n*/
    {
      id: "f4DO_O"
    }
  ), children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-3 flex items-center justify-between gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-text-secondary text-ui-body leading-7 font-medium", children: i18n._(
        /*i18n*/
        {
          id: "f4DO_O"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-7 w-28 shrink-0" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(BillingLoading, { label: i18n._(
      /*i18n*/
      {
        id: "f4DO_O"
      }
    ), section: "plan", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-8 w-44" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-5 w-16" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "mt-3 h-4 w-56" }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-4 flex flex-wrap items-center justify-between gap-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-5 w-24" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-36" })
      ] })
    ] })
  ] });
}
const AMOUNT = {
  maximumFractionDigits: 2
};
const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const NO_DAYS = [];
const NO_TRANSACTIONS = [];
const NO_TYPE_SUMMARY = [];
function UsageHistory({
  enabled
}) {
  useLingui();
  const [view, setView] = reactExports.useState("day");
  const [period, setPeriod] = reactExports.useState("week");
  const headingId = reactExports.useId();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-labelledby": headingId, className: "credit-history", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { id: headingId, children: i18n._(
      /*i18n*/
      {
        id: "YI_C-m"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Tabs, { className: "credit-history-tabs-root", onValueChange: (value) => setView(value), value: view, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsList, { "aria-label": i18n._(
        /*i18n*/
        {
          id: "YI_C-m"
        }
      ), className: "credit-history-tabs", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(TabsTrigger, { className: "credit-history-tab", value: "day", children: i18n._(
          /*i18n*/
          {
            id: "X_Cep-"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(TabsTrigger, { className: "credit-history-tab", value: "type", children: i18n._(
          /*i18n*/
          {
            id: "xXfqYU"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(TabsTrigger, { className: "credit-history-tab", value: "detail", children: i18n._(
          /*i18n*/
          {
            id: "rRDi3Y"
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsContent, { className: "credit-history-panel", "data-credit-history-view": "day", forceMount: true, hidden: view !== "day", value: "day", children: /* @__PURE__ */ jsxRuntimeExports.jsx(DayUsage, { enabled: enabled && view === "day" }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsContent, { className: "credit-history-panel", "data-credit-history-view": "type", forceMount: true, hidden: view !== "type", value: "type", children: /* @__PURE__ */ jsxRuntimeExports.jsx(TypeUsage, { enabled: enabled && view === "type", onPeriodChange: setPeriod, period }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsContent, { className: "credit-history-panel", "data-credit-history-view": "detail", forceMount: true, hidden: view !== "detail", value: "detail", children: /* @__PURE__ */ jsxRuntimeExports.jsx(TransactionUsage, { enabled: enabled && view === "detail" }) })
    ] })
  ] });
}
function DayRow({
  day
}) {
  const {
    formatDate,
    formatNumber
  } = useEditorI18n();
  const [expanded, setExpanded] = reactExports.useState(false);
  const breakdownId = reactExports.useId();
  const breakdown = reactExports.useMemo(() => Object.entries(day.breakdown).toSorted((a, b) => a[1] - b[1]), [day.breakdown]);
  const columns = /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "credit-history-description", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "credit-history-primary", children: formatDay(day.date, formatDate) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "credit-history-secondary", children: [
        day.txCount,
        " ",
        i18n._(
          /*i18n*/
          {
            id: "TI16n6"
          }
        )
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "credit-history-amounts", children: [
      day.spent < 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: formatNumber(day.spent, AMOUNT) }) : null,
      day.added > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "credit-history-added", children: [
        "+",
        formatNumber(day.added, AMOUNT)
      ] }) : null,
      breakdown.length > 0 ? expanded ? /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronUp, { "aria-hidden": "true", className: "size-3" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronDown, { "aria-hidden": "true", className: "size-3" }) : null
    ] })
  ] });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "credit-history-day", "data-credit-history-day": day.date, children: [
    breakdown.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { "aria-controls": breakdownId, "aria-expanded": expanded, className: "credit-history-day-toggle", onClick: () => setExpanded((open) => !open), type: "button", children: columns }) : /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "credit-history-day-toggle", children: columns }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "credit-history-breakdown", hidden: !expanded, id: breakdownId, children: breakdown.map(([description, amount]) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "credit-history-breakdown-row", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: /* @__PURE__ */ jsxRuntimeExports.jsx(CreditActivityDescription, { description }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: formatNumber(amount, AMOUNT) })
    ] }, description)) })
  ] });
}
function DayUsage({
  enabled
}) {
  useLingui();
  const query = useCreditDaySummary(enabled);
  const days = reactExports.useMemo(() => query.data?.pages.flatMap((page) => page.summary) ?? NO_DAYS, [query.data]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryReadState, { error: query.error, fetching: query.isFetching, loading: enabled && query.isPending, onRetry: () => void (query.isFetchNextPageError ? query.fetchNextPage({
    cancelRefetch: false
  }) : query.refetch()), children: /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryScrollArea, { enabled, failed: query.isError, fetching: query.isFetching, fetchingMore: query.isFetchingNextPage, hasMore: query.hasNextPage, onLoad: () => query.fetchNextPage({
    cancelRefetch: false
  }), children: days.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-hidden": "true", className: "credit-history-columns", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: i18n._(
        /*i18n*/
        {
          id: "mYGY3B"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: i18n._(
        /*i18n*/
        {
          id: "lDIOek"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { children: days.map((day) => /* @__PURE__ */ jsxRuntimeExports.jsx(DayRow, { day }, day.date)) })
  ] }) : !query.isError && !query.isPending ? /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryEmpty, { children: i18n._(
    /*i18n*/
    {
      id: "eYdurp"
    }
  ) }) : null }) });
}
function formatDay(date, formatDate) {
  const match = CALENDAR_DAY.exec(date);
  if (!match) return date;
  return formatDate(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])), {
    dateStyle: "medium"
  });
}
function HistoryEmpty({
  children
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "credit-history-empty", children });
}
function HistoryLoading() {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx(BillingLoading, { label: i18n._(
    /*i18n*/
    {
      id: "YI_C-m"
    }
  ), section: "usage", children: [0, 1, 2].map((row) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "credit-history-skeleton-row", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-36" }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "mt-2 h-3 w-20" })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-3 w-12" })
  ] }, row)) });
}
function HistoryReadState({
  children,
  error,
  fetching,
  loading,
  onRetry
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-busy": loading, className: "credit-history-read-state", children: loading ? /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryLoading, {}) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    error ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "credit-history-error", role: "alert", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { children: i18n._(
          /*i18n*/
          {
            id: "cknkij"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("details", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("summary", { children: i18n._(
            /*i18n*/
            {
              id: "URmyfc"
            }
          ) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: error.message })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: OUTLINE_BUTTON, disabled: fetching, onClick: onRetry, type: "button", children: i18n._(
        /*i18n*/
        {
          id: "6gRgw8"
        }
      ) })
    ] }) : null,
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-h-0 flex-1", children })
  ] }) });
}
function HistoryScrollArea({
  children,
  enabled = false,
  failed = false,
  fetching = false,
  fetchingMore = false,
  hasMore = false,
  onLoad
}) {
  useLingui();
  const contentRef = reactExports.useRef(null);
  const scrollRef = reactExports.useRef(null);
  const loadingRef = reactExports.useRef(false);
  const [canScrollDown, setCanScrollDown] = reactExports.useState(false);
  const updateScrollState = reactExports.useCallback(() => {
    const element = scrollRef.current;
    if (element) setCanScrollDown(element.scrollHeight - element.scrollTop - element.clientHeight > 1);
  }, []);
  reactExports.useEffect(() => {
    updateScrollState();
    if (typeof ResizeObserver === "undefined" || !scrollRef.current || !contentRef.current) return;
    const observer = new ResizeObserver(updateScrollState);
    observer.observe(scrollRef.current);
    observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, [updateScrollState]);
  const loadMore = () => {
    if (!enabled || failed || fetching || !hasMore || !onLoad || loadingRef.current) return;
    loadingRef.current = true;
    void onLoad().then(() => {
      loadingRef.current = false;
    }, () => {
      loadingRef.current = false;
    });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "credit-history-scroll-area", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-label": i18n._(
      /*i18n*/
      {
        id: "YI_C-m"
      }
    ), className: "credit-history-scroll", "data-credit-history-scroll": true, onScroll: (event) => {
      updateScrollState();
      const element = event.currentTarget;
      if (element.scrollTop + element.clientHeight >= element.scrollHeight - 24) loadMore();
    }, ref: scrollRef, tabIndex: 0, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { ref: contentRef, children }),
      fetchingMore ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "credit-history-loading", role: "status", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { "aria-hidden": "true", className: "size-3.5 animate-spin" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "sr-only", children: i18n._(
          /*i18n*/
          {
            id: "Z3FXyt"
          }
        ) })
      ] }) : null,
      hasMore && !failed ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: "sr-only focus:not-sr-only", disabled: !enabled || fetching, onClick: loadMore, type: "button", children: i18n._(
        /*i18n*/
        {
          id: "yQ2kGp"
        }
      ) }) : null
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": "true", className: cn("credit-history-scroll-hint", canScrollDown ? "opacity-100" : "opacity-0"), children: /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronDown, { className: "size-3.5" }) })
  ] });
}
function transactionTypeLabel(type) {
  switch (type) {
    case "admin_free_grant":
    case "admin_grant":
    case "admin_paid_grant":
    case "retention_grant":
      return i18n._(
        /*i18n*/
        {
          id: "nE5VAt"
        }
      );
    case "pack_purchase":
      return i18n._(
        /*i18n*/
        {
          id: "rf1K4B"
        }
      );
    case "subscription_grant":
      return i18n._(
        /*i18n*/
        {
          id: "WVzGc2"
        }
      );
    case "usage_deduction":
      return i18n._(
        /*i18n*/
        {
          id: "7FaY4u"
        }
      );
    default:
      return type;
  }
}
function TransactionUsage({
  enabled
}) {
  const {
    formatDate,
    formatNumber
  } = useEditorI18n();
  const query = useCreditTransactions(enabled);
  const transactions = reactExports.useMemo(() => query.data?.pages.flatMap((page) => page.transactions) ?? NO_TRANSACTIONS, [query.data]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryReadState, { error: query.error, fetching: query.isFetching, loading: enabled && query.isPending, onRetry: () => void (query.isFetchNextPageError ? query.fetchNextPage({
    cancelRefetch: false
  }) : query.refetch()), children: /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryScrollArea, { enabled, failed: query.isError, fetching: query.isFetching, fetchingMore: query.isFetchingNextPage, hasMore: query.hasNextPage, onLoad: () => query.fetchNextPage({
    cancelRefetch: false
  }), children: transactions.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "credit-history-table", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("th", { scope: "col", children: i18n._(
        /*i18n*/
        {
          id: "XJOV1Y"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("th", { scope: "col", children: i18n._(
        /*i18n*/
        {
          id: "lDIOek"
        }
      ) })
    ] }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("tbody", { children: transactions.map((transaction) => {
      const kind = transactionTypeLabel(transaction.type);
      return /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { "data-credit-history-transaction": transaction.id, children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("td", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "credit-history-description", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "credit-history-primary", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CreditActivityDescription, { description: transaction.description || kind }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "credit-history-secondary credit-history-detail-meta", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: formatDate(transaction.createdAt, {
              dateStyle: "medium",
              timeStyle: "short"
            }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "credit-history-type-label", children: kind })
          ] })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("td", { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: transaction.amount > 0 ? "credit-history-added" : void 0, children: [
            transaction.amount > 0 ? "+" : "",
            formatNumber(transaction.amount, AMOUNT)
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "credit-history-secondary", children: i18n._(
            /*i18n*/
            {
              id: "I02mF2",
              values: {
                amount: formatNumber(transaction.balanceAfter, AMOUNT)
              }
            }
          ) })
        ] })
      ] }, transaction.id);
    }) })
  ] }) : !query.isError && !query.isPending ? /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryEmpty, { children: i18n._(
    /*i18n*/
    {
      id: "eYdurp"
    }
  ) }) : null }) });
}
function TypeUsage({
  enabled,
  onPeriodChange,
  period
}) {
  const {
    formatNumber
  } = useEditorI18n();
  const query = useCreditTypeSummary(enabled, period);
  const groups = query.data?.summary ?? NO_TYPE_SUMMARY;
  const largest = reactExports.useMemo(() => groups.reduce((max, group) => Number.isFinite(group.amount) ? Math.max(max, Math.abs(group.amount)) : max, 0), [groups]);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(Tabs, { className: "credit-history-periods", onValueChange: (value) => onPeriodChange(value), value: period, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsList, { "aria-label": i18n._(
      /*i18n*/
      {
        id: "NtQvjo"
      }
    ), className: "credit-history-period-tabs", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsTrigger, { className: "credit-history-period-tab", value: "week", children: i18n._(
        /*i18n*/
        {
          id: "j9tmna"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsTrigger, { className: "credit-history-period-tab", value: "month", children: i18n._(
        /*i18n*/
        {
          id: "rTwgPH"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsTrigger, { className: "credit-history-period-tab", value: "all", children: i18n._(
        /*i18n*/
        {
          id: "XOJDc9"
        }
      ) })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(TabsContent, { className: "min-h-0 flex-1 overflow-hidden", value: period, children: /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryReadState, { error: query.error, fetching: query.isFetching, loading: enabled && query.isPending, onRetry: () => void query.refetch(), children: /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryScrollArea, { children: groups.length > 0 ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "aria-hidden": "true", className: "credit-history-columns", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: i18n._(
          /*i18n*/
          {
            id: "7FaY4u"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: i18n._(
          /*i18n*/
          {
            id: "lDIOek"
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { children: groups.map((group) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "credit-history-type-row", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "credit-history-type-summary", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "credit-history-description", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "credit-history-primary", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CreditActivityDescription, { description: group.description }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "credit-history-secondary", children: [
              group.txCount,
              "x"
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "credit-history-type-amount", children: formatNumber(group.amount, AMOUNT) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "aria-hidden": "true", className: "credit-history-type-track", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { style: {
          width: `${largest > 0 && Number.isFinite(group.amount) ? Math.min(100, Math.max(0, Math.abs(group.amount) / largest * 100)) : 0}%`
        } }) })
      ] }, group.description)) })
    ] }) : !query.isError && !query.isPending ? /* @__PURE__ */ jsxRuntimeExports.jsx(HistoryEmpty, { children: i18n._(
      /*i18n*/
      {
        id: "mycrJ9"
      }
    ) }) : null }) }) })
  ] });
}
function CreditPacksContent({
  open
}) {
  useLingui();
  const {
    canPurchasePack,
    creditPacks,
    handleBuyPack,
    loading,
    pricingStatus,
    reloadPricing
  } = usePricing(open);
  if (pricingStatus !== "ready" || creditPacks.length === 0) return /* @__PURE__ */ jsxRuntimeExports.jsx(PricingPlaceholder, { emptyMessage: i18n._(
    /*i18n*/
    {
      id: "sBIRjc"
    }
  ), errorMessage: i18n._(
    /*i18n*/
    {
      id: "pE7tqv"
    }
  ), onRetry: reloadPricing, status: pricingStatus });
  return /* @__PURE__ */ jsxRuntimeExports.jsx(CreditPacksSection, { canPurchasePack, creditPacks, loading, onBuyPack: handleBuyPack });
}
function useBillingPortal() {
  const [pending, setPending] = reactExports.useState(false);
  const busy = reactExports.useRef(false);
  const mounted = reactExports.useRef(true);
  reactExports.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const openPortal = async (source) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    const userId = getDesktopAuthUserId();
    const version = getDesktopAuthVersion();
    const current = () => mounted.current && userId === getDesktopAuthUserId() && version === getDesktopAuthVersion();
    try {
      const response = await createPortalSession();
      if (!current()) return;
      if (!response.success || !response.url) throw new Error(i18n._(
        /*i18n*/
        {
          id: "Vt4oJJ"
        }
      ));
      await openCheckoutUrl(response.url);
      if (current()) track("billing_portal_opened", {
        source
      });
    } catch (error) {
      if (current()) toast.error(i18n._(
        /*i18n*/
        {
          id: "Vt4oJJ"
        }
      ), {
        description: error instanceof Error ? error.message : String(error)
      });
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  };
  return {
    openPortal,
    pending
  };
}
function BillingPaymentDetails({
  enabled
}) {
  const overview = useBillingOverview(enabled);
  const {
    formatCurrencyFromCents,
    formatDate
  } = useEditorI18n();
  const {
    openPortal,
    pending
  } = useBillingPortal();
  const data = overview.data;
  const retry = (section) => {
    track("billing_overview_retried", {
      section
    });
    void overview.refetch();
  };
  const manage = (source, label) => data?.canManageBilling ? /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: OUTLINE_BUTTON, disabled: pending || !!overview.error, onClick: () => void openPortal(source), type: "button", children: [
    pending ? i18n._(
      /*i18n*/
      {
        id: "Z3FXyt"
      }
    ) : label,
    /* @__PURE__ */ jsxRuntimeExports.jsx(ExternalLink, { "aria-hidden": "true", className: "size-3.5" })
  ] }) : null;
  const viewInvoice = async (invoice) => {
    const url = invoice.hostedInvoiceUrl ?? invoice.invoicePdf;
    if (!url) return;
    const userId = getDesktopAuthUserId();
    const version = getDesktopAuthVersion();
    try {
      await openCheckoutUrl(url);
      if (userId === getDesktopAuthUserId() && version === getDesktopAuthVersion()) track("billing_invoice_opened", {
        invoice_status: invoice.status
      });
    } catch (error) {
      if (userId !== getDesktopAuthUserId() || version !== getDesktopAuthVersion()) return;
      toast.error(i18n._(
        /*i18n*/
        {
          id: "oICpED"
        }
      ), {
        description: error instanceof Error ? error.message : String(error)
      });
    }
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "data-billing-overview": overview.error ? "unavailable" : data ? "available" : "loading", children: [
    overview.error ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "py-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { detail: overview.error.message, onRetry: () => retry("overview"), children: i18n._(
      /*i18n*/
      {
        id: "XT0Odg"
      }
    ) }) }) : null,
    !data ? overview.error ? null : /* @__PURE__ */ jsxRuntimeExports.jsx(PaymentDetailsSkeleton, {}) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
        /*i18n*/
        {
          id: "RhQWz_"
        }
      ), className: "border-divider border-b py-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-4 flex flex-wrap items-center justify-between gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-ui-subtitle font-medium", children: i18n._(
            /*i18n*/
            {
              id: "RhQWz_"
            }
          ) }),
          manage("payment_details", i18n._(
            /*i18n*/
            {
              id: "wckWOP"
            }
          ))
        ] }),
        data.paymentDetails.status === "unavailable" ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { onRetry: () => retry("payment_details"), children: i18n._(
          /*i18n*/
          {
            id: "_ACdN1"
          }
        ) }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-ui-body flex items-start gap-3", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx(CreditCard, { "aria-hidden": "true", className: "text-text-secondary mt-0.5 size-5 shrink-0" }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-medium", children: paymentMethodLabel(data.paymentDetails.method) }),
              data.paymentDetails.method?.expiryMonth && data.paymentDetails.method.expiryYear ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-label", children: i18n._(
                /*i18n*/
                {
                  id: "CVA5gU",
                  values: {
                    date: `${data.paymentDetails.method.expiryMonth}/${data.paymentDetails.method.expiryYear}`
                  }
                }
              ) }) : null
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-divider text-ui-body mt-4 border-t pt-3", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-medium", children: i18n._(
              /*i18n*/
              {
                id: "2FXSLB"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-label break-words", children: [data.paymentDetails.billingName, data.paymentDetails.billingEmail].filter(Boolean).join(" · ") || i18n._(
              /*i18n*/
              {
                id: "RY4PJR"
              }
            ) })
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
        /*i18n*/
        {
          id: "F7nA5_"
        }
      ), className: "py-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mb-3 flex flex-wrap items-center justify-between gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-ui-subtitle font-medium", children: i18n._(
            /*i18n*/
            {
              id: "F7nA5_"
            }
          ) }),
          manage("invoices", i18n._(
            /*i18n*/
            {
              id: "N6Pxr9"
            }
          ))
        ] }),
        data.invoices.status === "unavailable" ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { onRetry: () => retry("invoices"), children: i18n._(
          /*i18n*/
          {
            id: "JyyOul"
          }
        ) }) : data.invoices.items.length === 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body py-3", children: i18n._(
          /*i18n*/
          {
            id: "j15EWL"
          }
        ) }) : /* @__PURE__ */ jsxRuntimeExports.jsx("ul", { className: "divide-divider divide-y", children: data.invoices.items.slice(0, 3).map((invoice) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "text-ui-label flex flex-wrap items-center gap-x-3 gap-y-1 py-3", "data-invoice-status": invoice.status, children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(ReceiptText, { "aria-hidden": "true", className: "text-text-tertiary size-4 shrink-0" }),
          /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 basis-28", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-primary font-medium", children: formatDate(invoice.createdAt, {
              dateStyle: "medium"
            }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary break-words", children: invoice.description ?? invoice.number })
          ] }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "tabular-nums", children: formatCurrencyFromCents(invoice.amountCents, invoice.currency) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "border-divider text-text-secondary text-ui-label rounded-control border px-1.5 py-0.5", children: invoiceStatusLabel(invoice.status) }),
          invoice.hostedInvoiceUrl || invoice.invoicePdf ? /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-label": i18n._(
            /*i18n*/
            {
              id: "_OCGwU",
              values: {
                date: formatDate(invoice.createdAt, {
                  dateStyle: "medium"
                })
              }
            }
          ), className: QUIET_BUTTON, onClick: () => void viewInvoice(invoice), type: "button", children: [
            i18n._(
              /*i18n*/
              {
                id: "VpCTNk"
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(ExternalLink, { "aria-hidden": "true", className: "size-3.5" })
          ] }) : null
        ] }, invoice.id)) })
      ] })
    ] })
  ] });
}
function invoiceStatusLabel(status) {
  switch (status) {
    case "draft":
      return i18n._(
        /*i18n*/
        {
          id: "ia8YsC"
        }
      );
    case "open":
      return i18n._(
        /*i18n*/
        {
          id: "BlMBWa"
        }
      );
    case "paid":
      return i18n._(
        /*i18n*/
        {
          id: "v4nCHK"
        }
      );
    case "uncollectible":
      return i18n._(
        /*i18n*/
        {
          id: "oZBPYz"
        }
      );
    case "void":
      return i18n._(
        /*i18n*/
        {
          id: "ILtd3V"
        }
      );
  }
}
function paymentMethodLabel(method) {
  if (!method) return i18n._(
    /*i18n*/
    {
      id: "ylRvmU"
    }
  );
  if (method.type === "alipay") return i18n._(
    /*i18n*/
    {
      id: "bPugaQ"
    }
  );
  if (method.type === "wechat_pay") return i18n._(
    /*i18n*/
    {
      id: "CtiDOL"
    }
  );
  if (method.type === "card") return method.last4 ? i18n._(
    /*i18n*/
    {
      id: "UONx7I",
      values: {
        brand: method.brand ?? i18n._(
          /*i18n*/
          {
            id: "kryGs-"
          }
        ),
        last4: method.last4
      }
    }
  ) : method.brand ?? i18n._(
    /*i18n*/
    {
      id: "kryGs-"
    }
  );
  return i18n._(
    /*i18n*/
    {
      id: "5V_wsO"
    }
  );
}
const MAX_LABELLED_STEPS = 4;
function RetentionBonusSteps({
  celebrate = false,
  retention,
  stopping = false
}) {
  const {
    formatDate,
    formatNumber
  } = useEditorI18n();
  const credits = retention?.credits;
  if (!credits) return null;
  const steps = credits.schedule;
  const granted = steps.filter((step) => step.granted).reduce((sum, step) => sum + step.credits, 0);
  const ended = retention.endReason !== null;
  const upcomingIndex = steps.findIndex((step) => !step.granted);
  const willStop = stopping && !ended && upcomingIndex >= 0;
  const nextIndex = willStop || ended ? -1 : upcomingIndex;
  const stopped = ended && retention.endReason !== "completed";
  const labelEveryStep = steps.length <= MAX_LABELLED_STEPS;
  const shortDate = (value) => (
    // The shared formatter adds the year unless it is explicitly cleared.
    formatDate(value, {
      day: "numeric",
      month: "short",
      year: void 0
    })
  );
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-divider border-t pt-3", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-baseline justify-between gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary text-xs font-semibold", children: i18n._(
        /*i18n*/
        {
          id: "XVwVFh"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-text-secondary text-xs tabular-nums", children: [
        formatNumber(granted),
        " / ",
        formatNumber(credits.total),
        stopped && /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          " · ",
          i18n._(
            /*i18n*/
            {
              id: "NnvXp5"
            }
          )
        ] })
      ] })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("ol", { className: "mt-3 flex items-start", children: steps.map((step, index) => {
      const done = step.granted;
      const next = index === nextIndex;
      const justLanded = celebrate && done && index === nextIndex - 1;
      const nowNext = celebrate && next && nextIndex > 0;
      return /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: cn("relative min-w-0 flex-1 text-center text-ui-label", next ? "text-text-primary font-semibold" : "text-text-tertiary"), children: [
        index > 0 && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "bg-border absolute top-3 right-[calc(50%+1rem)] left-[calc(-50%+1rem)] h-px" }),
        nowNext && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "bg-primary retention-celebrate__travel absolute top-[11px] right-[calc(50%+1rem)] left-[calc(-50%+1rem)] h-0.5" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: cn("bg-background relative mx-auto mb-1 grid size-6 place-items-center rounded-full border-2 text-ui-caption font-semibold badge-numerals", done && "border-primary bg-primary text-primary-foreground", next && "border-primary text-primary", !done && !next && "border-border text-text-tertiary", justLanded && "retention-celebrate__dot"), children: [
          done ? /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: cn("size-3", justLanded && "retention-celebrate__check") }) : index + 1,
          nowNext && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "border-primary retention-celebrate__ring absolute -inset-0.5 rounded-full border-2" })
        ] }),
        (next || labelEveryStep) && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "block truncate tabular-nums", children: formatNumber(step.credits) }),
        next && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("text-text-tertiary block truncate font-normal", nowNext && "retention-celebrate__next"), children: shortDate(step.dueAt) })
      ] }, step.dueAt);
    }) }),
    willStop && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary mt-2 text-xs", children: i18n._(
      /*i18n*/
      {
        id: "Lo5hnX"
      }
    ) })
  ] });
}
function applySpendableBalanceToCreditGrants(grants, spendableBalance) {
  if (spendableBalance === null) return [...grants];
  const ledgerBalance = grants.reduce((total, grant) => total + grant.remainingBalance, 0);
  let heldCredits = Math.max(0, ledgerBalance - spendableBalance);
  return grants.map((grant) => {
    const heldFromGrant = Math.min(heldCredits, grant.remainingBalance);
    heldCredits -= heldFromGrant;
    return {
      ...grant,
      remainingBalance: Math.max(0, grant.remainingBalance - heldFromGrant)
    };
  });
}
const NO_GRANTS = [];
function useSettingsCreditBalance(enabled) {
  const balanceQuery = useCreditBalance(enabled);
  const grantsQuery = useCreditGrants(enabled);
  const refresh = useRefreshCredits();
  const [expiryVersion, setExpiryVersion] = reactExports.useState(0);
  const balance = balanceQuery.data?.success ? balanceQuery.data.balance : null;
  const grantRows = grantsQuery.data?.success ? grantsQuery.data.grants : NO_GRANTS;
  const now = Date.now();
  const grants = balance === null ? NO_GRANTS : applySpendableBalanceToCreditGrants(grantRows.filter((grant) => grant.remainingBalance > 0 && grant.expiresAt > now).toSorted((a, b) => a.expiresAt - b.expiresAt), balance).filter((grant) => grant.remainingBalance > 0);
  reactExports.useEffect(() => {
    if (!enabled) return;
    const scheduledAt = Date.now();
    const next = grantRows.reduce((expiry, grant) => grant.remainingBalance > 0 && grant.expiresAt > scheduledAt ? Math.min(expiry, grant.expiresAt) : expiry, Number.POSITIVE_INFINITY);
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setExpiryVersion((version) => version + 1), Math.min(2147483647, next - scheduledAt));
    return () => clearTimeout(timer);
  }, [enabled, expiryVersion, grantRows]);
  return {
    balance,
    balanceError: balanceQuery.error,
    balanceLoading: balanceQuery.data === void 0 && !balanceQuery.error,
    grants,
    grantsError: grantsQuery.error,
    grantsLoading: grantsQuery.data === void 0 && !grantsQuery.error,
    error: balanceQuery.error ?? grantsQuery.error,
    refresh
  };
}
function creditRefreshSchedule(subscription, now = Date.now()) {
  if (subscription === void 0) return {
    state: "unknown"
  };
  if (subscription === null) return {
    state: "none"
  };
  const start = parseDate(subscription.currentPeriodStart);
  const end = parseDate(subscription.currentPeriodEnd);
  if (end !== null && end <= now) return {
    state: "none"
  };
  if (subscription.status === "canceled") return {
    state: "none"
  };
  if (subscription.status !== "active") return {
    state: "unknown"
  };
  if (subscription.plan.interval === "month" && (subscription.billingModel !== "recurring" || subscription.cancelAtPeriodEnd || subscription.autoRenews === false)) return {
    state: "none"
  };
  if (start === null || end === null || start > now || start >= end) return {
    state: "unknown"
  };
  const renews = subscription.billingModel === "recurring" && !subscription.cancelAtPeriodEnd && subscription.autoRenews === true;
  if (subscription.plan.interval === "month") {
    if (renews) return {
      at: new Date(end).toISOString(),
      state: "scheduled"
    };
    return {
      state: "unknown"
    };
  }
  if (subscription.plan.interval !== "year") return {
    state: "unknown"
  };
  if (subscription.creditsRefreshedAt === void 0) return {
    state: "unknown"
  };
  const refreshed = parseDate(subscription.creditsRefreshedAt);
  if (subscription.creditsRefreshedAt != null && (refreshed === null || refreshed < start || refreshed > now)) return {
    state: "unknown"
  };
  const due = refreshed === null ? now : addUtcMonth(refreshed);
  const nextRun = new Date(Math.max(due, now));
  const runTime = nextRun.getTime();
  nextRun.setUTCHours(0, 0, 0, 0);
  if (nextRun.getTime() < runTime) nextRun.setUTCDate(nextRun.getUTCDate() + 1);
  if (nextRun.getTime() < end) return {
    at: nextRun.toISOString(),
    state: "scheduled"
  };
  if (renews) return {
    at: new Date(end).toISOString(),
    state: "scheduled"
  };
  return {
    state: subscription.billingModel !== "recurring" || subscription.cancelAtPeriodEnd || subscription.autoRenews === false ? "none" : "unknown"
  };
}
function addUtcMonth(timestamp) {
  const date = new Date(timestamp);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}
function parseDate(value) {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}
function CreditBalanceCard({
  celebrateRewards = false,
  compact = false,
  enabled,
  onBuyCredits,
  onOpenPricing,
  onViewBilling,
  onViewCredits
}) {
  const {
    formatDate,
    formatNumber
  } = useEditorI18n();
  const {
    balance,
    balanceError,
    balanceLoading,
    error,
    grants,
    grantsError,
    grantsLoading,
    refresh
  } = useSettingsCreditBalance(enabled);
  const {
    error: subscriptionError,
    reload: reloadSubscription,
    subscription
  } = useBillingSubscription(enabled);
  const overview = useBillingOverview(enabled);
  const canBuy = !subscriptionError && isActiveSubscription(subscription);
  const relationship = overview.data?.relationship;
  const noCurrentPlan = subscription === null && overview.data !== void 0 && (relationship === null || relationship?.state === "ended");
  const canExplore = !subscriptionError && !overview.error && noCurrentPlan;
  const planName = subscription?.plan.name ?? relationship?.planName;
  const planLabel = planName ?? (subscription === null && relationship === null ? i18n._(
    /*i18n*/
    {
      id: "2POOFK"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "PS2Itk"
    }
  ));
  const planStale = !!subscriptionError || !subscription && !!overview.error;
  const canViewPlans = !subscriptionError && subscription?.canChangePlan && !subscription.pendingUpgrade;
  const schedule = subscription === void 0 || subscription === null && !noCurrentPlan ? {
    state: "unknown"
  } : creditRefreshSchedule(subscription);
  const sourcesLoading = !balanceError && !grantsError && (balanceLoading || grantsLoading);
  const scheduleLoading = !subscriptionError && (subscription === void 0 || subscription === null && overview.data === void 0 && !overview.error);
  const format = (value) => formatNumber(value, {
    maximumFractionDigits: 2
  });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
    /*i18n*/
    {
      id: "mfyH0B"
    }
  ), className: cn("min-w-0", !compact && "flex flex-col gap-5"), "data-billing-balance": error ? balance === null ? "unavailable" : "stale" : balanceLoading ? "loading" : "available", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn(!compact && ISLAND, !compact && "p-5"), children: [
      error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { className: "mb-4", compact: true, detail: error.message, onRetry: () => {
        track("billing_overview_retried", {
          section: "credits"
        });
        void refresh();
      }, children: i18n._(
        /*i18n*/
        {
          id: "815KsI"
        }
      ) }) : null,
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: compact ? "flex flex-col gap-4" : "flex flex-wrap items-center justify-between gap-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-start gap-3", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-text-secondary text-ui-label font-medium", children: error && balance !== null ? i18n._(
            /*i18n*/
            {
              id: "19ihfy"
            }
          ) : compact ? i18n._(
            /*i18n*/
            {
              id: "vyQbk4"
            }
          ) : i18n._(
            /*i18n*/
            {
              id: "mfyH0B"
            }
          ) }),
          balanceLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx(BillingLoading, { label: i18n._(
            /*i18n*/
            {
              id: "mfyH0B"
            }
          ), section: "balance", children: /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-9 w-32" }) }) : balance === null ? null : /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-primary flex flex-wrap items-baseline gap-2", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { className: "font-display text-ui-display shrink-0 [font-weight:var(--font-display-weight)] whitespace-nowrap tabular-nums", children: format(balance) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "UQ4Hjl"
              }
            ) })
          ] }),
          compact ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
            /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-ui-label flex w-full flex-col gap-2", children: [
              sourcesLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx(CreditSourcesSkeleton, { compact: true }) : null,
              grants.map((grant) => /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center gap-2", children: [
                /* @__PURE__ */ jsxRuntimeExports.jsx("i", { "aria-hidden": "true", className: "billing-source size-1.5 rounded-sm", "data-source": grantColor(grant) }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary min-w-0 flex-1", children: grantSourceLabel(grant) }),
                /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { className: "font-medium tabular-nums", children: format(grant.remainingBalance) })
              ] }, grant.id))
            ] }),
            /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: cn(OUTLINE_BUTTON, "w-full justify-between"), onClick: onViewCredits, type: "button", children: [
              i18n._(
                /*i18n*/
                {
                  id: "dmQchn"
                }
              ),
              /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronRight, { "aria-hidden": "true", className: "size-3.5" })
            ] })
          ] }) : null
        ] }),
        !compact ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex flex-wrap gap-2", children: scheduleLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx(BillingLoading, { label: i18n._(
          /*i18n*/
          {
            id: "Fpsoyt"
          }
        ), section: "credit-actions", children: /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-7 w-28" }) }) : canBuy || canExplore ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: SOLID_BUTTON, disabled: !!error, onClick: canBuy ? onBuyCredits : () => onOpenPricing(), type: "button", children: canBuy ? i18n._(
          /*i18n*/
          {
            id: "34-TCH"
          }
        ) : relationship?.state === "ended" ? i18n._(
          /*i18n*/
          {
            id: "y7e9aS"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "4GnMLW"
          }
        ) }) : null }) : null
      ] }),
      !compact ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-divider mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1 basis-40", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "text-text-secondary text-ui-label mb-1 font-medium", children: i18n._(
            /*i18n*/
            {
              id: "f4DO_O"
            }
          ) }),
          scheduleLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx(BillingLoading, { label: i18n._(
            /*i18n*/
            {
              id: "f4DO_O"
            }
          ), section: "plan", children: /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-6 w-40" }) }) : /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-baseline gap-x-2 gap-y-1", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "font-display text-ui-title [font-weight:var(--font-display-weight)] tracking-tight", children: planLabel }),
            subscription ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "Chon1z",
                values: {
                  credits: formatNumber(subscription.plan.creditsAmount)
                }
              }
            ) }) : null,
            planStale ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "wLoNLQ"
              }
            ) }) : relationship?.state === "ended" && !subscription ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "237hSL"
              }
            ) }) : subscription?.status === "past_due" ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-destructive text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "BFjW8X"
              }
            ) }) : subscription?.status === "canceled" ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "GGWsTU"
              }
            ) }) : subscription?.status === "trialing" ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "lhkaAC"
              }
            ) }) : !subscription && relationship ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-tertiary text-ui-label", children: i18n._(
              /*i18n*/
              {
                id: "PS2Itk"
              }
            ) }) : null
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap gap-1.5", children: [
          canViewPlans ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: SOLID_BUTTON, onClick: () => onOpenPricing(planUpgradeTitle(subscription) ?? void 0), type: "button", children: i18n._(
            /*i18n*/
            {
              id: "y7e9aS"
            }
          ) }) : null,
          onViewBilling ? /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: QUIET_BUTTON, onClick: onViewBilling, type: "button", children: [
            i18n._(
              /*i18n*/
              {
                id: "R-w_Va"
              }
            ),
            /* @__PURE__ */ jsxRuntimeExports.jsx(ChevronRight, { "aria-hidden": "true", className: "size-3.5" })
          ] }) : null
        ] })
      ] }) : null,
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("text-text-secondary flex min-w-0 items-start gap-2 text-ui-label", "border-divider mt-4 border-t pt-4"), children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(CalendarDays, { "aria-hidden": "true", className: "mt-0.5 size-3.5 shrink-0" }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0 flex-1", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-medium", children: i18n._(
            /*i18n*/
            {
              id: "bB7LJ7"
            }
          ) }),
          subscriptionError ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { compact: true, detail: subscriptionError.message, onRetry: () => void reloadSubscription(), children: i18n._(
            /*i18n*/
            {
              id: "A4Mlt9"
            }
          ) }) : null,
          !subscription && overview.error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { compact: true, detail: overview.error.message, onRetry: () => void overview.refetch(), children: i18n._(
            /*i18n*/
            {
              id: "XT0Odg"
            }
          ) }) : null,
          scheduleLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx(BillingLoading, { className: "mt-1", label: i18n._(
            /*i18n*/
            {
              id: "bB7LJ7"
            }
          ), section: "credit-refresh", children: /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPlaceholder, { className: "h-4 w-28" }) }) : /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: schedule.state === "scheduled" ? formatDate(schedule.at, {
            dateStyle: "medium",
            timeStyle: "short"
          }) : schedule.state === "none" ? i18n._(
            /*i18n*/
            {
              id: "jnUNbp"
            }
          ) : i18n._(
            /*i18n*/
            {
              id: "_79cmN"
            }
          ) })
        ] })
      ] }),
      !compact && (sourcesLoading || grants.length > 0) ? /* @__PURE__ */ jsxRuntimeExports.jsxs("section", { "aria-label": i18n._(
        /*i18n*/
        {
          id: "2OYV2V"
        }
      ), className: "mt-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("table", { className: "text-ui-label w-full table-fixed border-collapse", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("thead", { children: /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { className: "text-text-tertiary border-divider text-ui-label border-b text-left", children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "w-[42%] pr-3 pb-2 font-medium", scope: "col", children: i18n._(
              /*i18n*/
              {
                id: "wdxz7K"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "w-[32%] pr-3 pb-2 font-medium", scope: "col", children: i18n._(
              /*i18n*/
              {
                id: "KnN1Tu"
              }
            ) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("th", { className: "pb-2 text-right font-medium", scope: "col", children: i18n._(
              /*i18n*/
              {
                id: "lDIOek"
              }
            ) })
          ] }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("tbody", { className: "divide-divider divide-y", children: sourcesLoading ? /* @__PURE__ */ jsxRuntimeExports.jsx("tr", { children: /* @__PURE__ */ jsxRuntimeExports.jsx("td", { colSpan: 3, children: /* @__PURE__ */ jsxRuntimeExports.jsx(CreditSourcesSkeleton, {}) }) }) : grants.map((grant) => /* @__PURE__ */ jsxRuntimeExports.jsxs("tr", { "data-credit-source": grant.type, children: [
            /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "py-3 pr-3 align-top", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "flex items-start gap-2", children: [
              /* @__PURE__ */ jsxRuntimeExports.jsx("i", { "aria-hidden": "true", className: "billing-source mt-1.5 size-1.5 shrink-0 rounded-sm", "data-source": grantColor(grant) }),
              /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "min-w-0 break-words", children: grantSourceLabel(grant) })
            ] }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "text-text-secondary py-3 pr-3 align-top", children: formatDate(new Date(grant.expiresAt), {
              dateStyle: "medium"
            }) }),
            /* @__PURE__ */ jsxRuntimeExports.jsx("td", { className: "py-3 text-right align-top tabular-nums", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: format(grant.remainingBalance) }) })
          ] }, grant.id)) })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-label mt-3", children: i18n._(
          /*i18n*/
          {
            id: "GBLHBR"
          }
        ) })
      ] }) : null
    ] }),
    !compact ? /* @__PURE__ */ jsxRuntimeExports.jsx(RetentionBonusSteps, { celebrate: celebrateRewards, retention: subscription?.retention, stopping: subscription?.cancelAtPeriodEnd === true }) : /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary text-ui-label mt-5", children: i18n._(
      /*i18n*/
      {
        id: "31Y-LN"
      }
    ) })
  ] });
}
function grantColor(grant) {
  return grant.type === "subscription_grant" ? "plan" : grant.type === "pack_purchase" ? "pack" : "bonus";
}
function grantSourceLabel(grant) {
  if (grant.type === "subscription_grant") {
    if (grant.billingInterval === "month") return i18n._(
      /*i18n*/
      {
        id: "OhxXDA"
      }
    );
    if (grant.billingInterval === "year") return i18n._(
      /*i18n*/
      {
        id: "hirn2U"
      }
    );
    return i18n._(
      /*i18n*/
      {
        id: "zPdese"
      }
    );
  }
  if (grant.type === "initial_grant") return i18n._(
    /*i18n*/
    {
      id: "IYKZ2_"
    }
  );
  switch (grant.type) {
    case "admin_free_grant":
    case "admin_grant":
    case "referral_grant":
    case "retention_grant":
      return i18n._(
        /*i18n*/
        {
          id: "DDUxwE"
        }
      );
    case "pack_purchase":
      return i18n._(
        /*i18n*/
        {
          id: "CEG82g"
        }
      );
    case "refund":
      return i18n._(
        /*i18n*/
        {
          id: "f8gRa0"
        }
      );
    default:
      return i18n._(
        /*i18n*/
        {
          id: "QuSnQ8"
        }
      );
  }
}
function FeedbackScreen({
  note,
  onBack,
  onContinue,
  onNoteChange,
  onReasonChange,
  onSkip,
  reason
}) {
  const reasons = [{
    id: "price",
    label: i18n._(
      /*i18n*/
      {
        id: "OHm6P3"
      }
    )
  }, {
    id: "usage",
    label: i18n._(
      /*i18n*/
      {
        id: "Nsb7tM"
      }
    )
  }, {
    id: "quality",
    label: i18n._(
      /*i18n*/
      {
        id: "9_p_3n"
      }
    )
  }, {
    id: "missing_features",
    label: i18n._(
      /*i18n*/
      {
        id: "qAgfCi"
      }
    )
  }, {
    id: "alternative",
    label: i18n._(
      /*i18n*/
      {
        id: "_HsqXq"
      }
    )
  }, {
    id: "other",
    label: i18n._(
      /*i18n*/
      {
        id: "aQyGJc"
      }
    )
  }];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(RetentionHeader, { onBack, title: i18n._(
      /*i18n*/
      {
        id: "9mBf5d"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("fieldset", { className: "space-y-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("legend", { className: "sr-only", children: i18n._(
        /*i18n*/
        {
          id: "VJScHU"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "cancel-retention__reason-grid", children: reasons.map((item) => {
        const selected = reason === item.id;
        return /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-pressed": selected, className: cn("border-border hover:bg-surface-tint flex min-h-10 items-center gap-2 rounded-lg border px-3 text-left text-ui-control transition-colors", selected && "border-primary bg-primary/10"), onClick: () => onReasonChange(item.id), type: "button", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("border-text-tertiary flex size-3.5 shrink-0 items-center justify-center rounded-full border", selected && "border-primary bg-primary text-primary-foreground"), children: selected && /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: "size-2.5" }) }),
          item.label
        ] }, item.id);
      }) })
    ] }),
    reason === "other" && /* @__PURE__ */ jsxRuntimeExports.jsxs("label", { className: "text-ui-control space-y-2 font-medium", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { children: i18n._(
        /*i18n*/
        {
          id: "QlAG4m"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("textarea", { className: "border-border bg-input/30 focus:border-ring min-h-24 w-full resize-y rounded-lg border px-3 py-2 font-normal outline-none", maxLength: 1e3, onChange: (event) => onNoteChange(event.target.value), placeholder: i18n._(
        /*i18n*/
        {
          id: "h1flmt"
        }
      ), value: note })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "w-full", onClick: onContinue, children: i18n._(
        /*i18n*/
        {
          id: "xGVfLh"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-secondary w-full", onClick: onSkip, variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "6Uau97"
        }
      ) })
    ] })
  ] });
}
function OfferLoading({
  onSkip
}) {
  const [slow, setSlow] = reactExports.useState(false);
  reactExports.useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), OFFER_SLOW_MS);
    return () => window.clearTimeout(id);
  }, []);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-text-secondary text-ui-control flex min-h-56 items-center justify-center gap-2", role: "status", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-4 animate-spin" }),
      i18n._(
        /*i18n*/
        {
          id: "Z3FXyt"
        }
      )
    ] }),
    slow && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-secondary w-full", onClick: onSkip, variant: "ghost", children: i18n._(
      /*i18n*/
      {
        id: "IL1ELw"
      }
    ) })
  ] });
}
function OfferScreenView({
  acceptError,
  accepting,
  badge,
  countdown,
  formatNumber,
  onAccept,
  onBack,
  onDecline,
  onRefresh,
  quote
}) {
  const total = formatNumber(quote.totalCredits);
  const each = formatNumber(quote.credits[0] ?? 0);
  const later = quote.credits.length - 1;
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(RetentionHeader, { logo: true, onBack, title: i18n._(
      /*i18n*/
      {
        id: "7LQWhF",
        values: {
          total
        }
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-border flex items-center justify-between gap-4 rounded-xl border p-4", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "cancel-retention__amount", children: [
            "+",
            total
          ] }),
          badge
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-control mt-1.5", children: quote.firstInstallmentNow ? later > 0 ? i18n._(
          /*i18n*/
          {
            id: "yYRHpi",
            values: {
              first: each,
              later: each,
              months: later
            }
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "Nnhd0v",
            values: {
              each
            }
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "poL6aY",
            values: {
              each
            }
          }
        ) })
      ] }),
      countdown
    ] }),
    acceptError && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive text-ui-control", role: "alert", children: acceptError }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-2", children: [
      acceptError && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "w-full", disabled: accepting, onClick: onRefresh, variant: "outline", children: i18n._(
        /*i18n*/
        {
          id: "YRZg9r"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: "w-full", disabled: accepting, onClick: onAccept, children: [
        accepting && /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-4 animate-spin" }),
        i18n._(
          /*i18n*/
          {
            id: "jH52ne",
            values: {
              total
            }
          }
        )
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-secondary w-full", disabled: accepting, onClick: onDecline, variant: "ghost", children: i18n._(
        /*i18n*/
        {
          id: "RzPMaT"
        }
      ) })
    ] })
  ] });
}
function OptionRow({
  amount,
  onSelect,
  selected,
  sub,
  title
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { "aria-checked": selected, className: cn("cancel-retention__option", selected ? "border-primary bg-primary/10" : "border-border hover:bg-surface-tint"), onClick: onSelect, role: "radio", type: "button", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "cancel-retention__option-radio", children: /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("border-text-tertiary flex size-4 items-center justify-center rounded-full border", selected && "border-primary bg-primary text-primary-foreground"), children: selected && /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: "size-3" }) }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "cancel-retention__option-title", children: title }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "cancel-retention__option-sub", children: sub }),
    amount && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "cancel-retention__option-amount", children: amount })
  ] });
}
function ResultHeader({
  title
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("header", { className: "flex flex-col items-center gap-2 pt-2 text-center", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "text-success size-10", strokeWidth: 1.5 }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "font-display text-ui-title", children: title })
  ] });
}
function RetentionHeader({
  logo = false,
  onBack,
  title
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("header", { className: "cancel-retention__header", children: [
    onBack && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { "aria-label": i18n._(
      /*i18n*/
      {
        id: "iH8pgl"
      }
    ), className: "cancel-retention__back size-8", onClick: onBack, size: "icon", variant: "ghost", children: /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowLeft, { className: "size-4" }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col items-center gap-3 text-center", children: [
      logo && /* @__PURE__ */ jsxRuntimeExports.jsx(ChatCutLogo, { size: 40 }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("h2", { className: "font-display text-ui-title text-balance", children: title })
    ] })
  ] });
}
function Timeline({
  items
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("ol", { className: "text-ui-control relative space-y-4", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "bg-border absolute top-2 bottom-2 left-[5px] w-px" }),
    items.map((item) => /* @__PURE__ */ jsxRuntimeExports.jsxs("li", { className: "relative flex gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: cn("border-background relative mt-1 size-[11px] shrink-0 rounded-full border-2", item.tone === "now" ? "bg-primary" : item.tone === "end" ? "bg-destructive" : "bg-text-tertiary") }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "font-medium", children: item.when }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-secondary", children: item.body })
      ] })
    ] }, item.when))
  ] });
}
const OFFER_SLOW_MS = 5e3;
function getRetentionOffer() {
  return fetchApi("api/payment/retention/offer");
}
function acceptRetentionOffer(quoteId, feedback) {
  invalidateSubscriptionCache();
  return fetchApi("api/payment/retention/accept", {
    body: JSON.stringify({
      feedback,
      quoteId
    }),
    method: "POST"
  });
}
async function getRetentionDowngrade(current) {
  const {
    discounts,
    plans
  } = await getPlans();
  const target = plans.filter((plan) => plan.type === "subscription" && plan.interval === current.interval && plan.creditsAmount < current.creditsAmount && plan.stripePriceId).toSorted((a, b) => b.creditsAmount - a.creditsAmount)[0];
  if (!target) return null;
  const preview = await previewSubscriptionChange(target.sku);
  if (preview.changeType !== "downgrade" || !preview.currentPlanId) return null;
  const percents = catalogDiscounts(plans, discounts);
  const price = (plan) => ({
    amountMinor: plan.pricing?.amountMinor ?? discountedAmountMinor(plan.priceCents, percents[plan.sku] ?? 0),
    currency: plan.pricing?.currency ?? plan.currency
  });
  const currentPlan = plans.find((plan) => plan.sku === current.sku);
  const now = currentPlan && price(currentPlan);
  const next = price(target);
  const saved = now && now.currency === next.currency ? now.amountMinor - next.amountMinor : 0;
  return {
    credits: target.creditsAmount,
    currentCredits: current.creditsAmount,
    currentPlanId: preview.currentPlanId,
    effectiveDate: preview.effectiveDate ?? null,
    quoteState: preview.quoteState,
    savings: saved > 0 ? {
      amountMinor: saved,
      currency: next.currency
    } : null,
    sku: target.sku
  };
}
function acceptRetentionDowngrade(downgrade) {
  return changeSubscription(downgrade.sku, downgrade.currentPlanId, downgrade.quoteState);
}
function CancelRetentionDialog({
  bonus = null,
  bonusUnavailable = false,
  downgradeFrom = null,
  onAccepted,
  onBackToBilling,
  onCancel,
  onDowngraded,
  onResume,
  outstandingPayment = false,
  paidThrough,
  scheduledPlanName = null
}) {
  const {
    formatCurrencyFromCents,
    formatDate,
    formatNumber
  } = useEditorI18n();
  const [stage, setStage] = reactExports.useState("feedback");
  const [reason, setReason] = reactExports.useState(null);
  const [note, setNote] = reactExports.useState("");
  const [feedback, setFeedback] = reactExports.useState();
  const [quote, setQuote] = reactExports.useState(null);
  const [downgrade, setDowngrade] = reactExports.useState(null);
  const [downgradeError, setDowngradeError] = reactExports.useState(null);
  const [downgrading, setDowngrading] = reactExports.useState(false);
  const [choice, setChoice] = reactExports.useState("switch");
  const pendingOffer = reactExports.useRef(null);
  const [acceptError, setAcceptError] = reactExports.useState(null);
  const [cancelError, setCancelError] = reactExports.useState(null);
  const [accepting, setAccepting] = reactExports.useState(false);
  const [cancelling, setCancelling] = reactExports.useState(false);
  const [resuming, setResuming] = reactExports.useState(false);
  const requestGeneration = reactExports.useRef(0);
  const mounted = reactExports.useRef(true);
  reactExports.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestGeneration.current += 1;
    };
  }, []);
  const loadOffer = reactExports.useCallback(async (request) => {
    const generation = ++requestGeneration.current;
    setAcceptError(null);
    setStage("offer-loading");
    try {
      const response = await (request ?? getRetentionOffer());
      if (generation !== requestGeneration.current) return;
      setQuote(response.eligible ? response.quote : null);
      setStage(response.eligible ? "offer" : "confirm");
    } catch {
      if (generation === requestGeneration.current) setStage("offer-error");
    }
  }, []);
  const loadOffers = reactExports.useCallback(async (nextFeedback) => {
    if (outstandingPayment) {
      setStage("confirm");
      return;
    }
    if (!downgradeFrom) return loadOffer();
    const generation = ++requestGeneration.current;
    setStage("offer-loading");
    const offer = getRetentionOffer();
    offer.catch(() => void 0);
    const found = await getRetentionDowngrade(downgradeFrom).catch(() => null);
    if (generation !== requestGeneration.current) return;
    if (!found) return loadOffer(offer);
    pendingOffer.current = offer;
    setDowngrade(found);
    setDowngradeError(null);
    setChoice("switch");
    setStage("downgrade");
    track("sub_retention_downgrade_offered", {
      current_credits: downgradeFrom.creditsAmount,
      interval: downgradeFrom.interval,
      new_credits: found.credits,
      reason: nextFeedback?.reason ?? null
    });
  }, [downgradeFrom, loadOffer, outstandingPayment]);
  const leaveFeedback = reactExports.useCallback((skip) => {
    const nextFeedback = skip ? void 0 : getFeedback(reason, note);
    setFeedback(nextFeedback);
    void loadOffers(nextFeedback);
  }, [loadOffers, note, reason]);
  const declineDowngrade = reactExports.useCallback(() => {
    track("sub_retention_downgrade_declined", {
      new_credits: downgrade?.credits ?? null
    });
    const offer = pendingOffer.current;
    pendingOffer.current = null;
    void loadOffer(offer ?? void 0);
  }, [downgrade?.credits, loadOffer]);
  const handleDowngrade = reactExports.useCallback(async () => {
    if (!downgrade) return;
    setDowngrading(true);
    setDowngradeError(null);
    try {
      await acceptRetentionDowngrade(downgrade);
    } catch (error) {
      if (!mounted.current) return;
      setDowngradeError(error instanceof ApiError && error.status === 409 ? i18n._(
        /*i18n*/
        {
          id: "SeTozk"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "niroPX"
        }
      ));
      setDowngrading(false);
      return;
    }
    track("sub_retention_downgrade_accepted", {
      new_credits: downgrade.credits,
      reason: feedback?.reason ?? null
    });
    await onDowngraded?.();
    if (!mounted.current) return;
    setDowngrading(false);
    setStage("downgraded");
  }, [downgrade, feedback?.reason, onDowngraded]);
  const handleAccept = reactExports.useCallback(async () => {
    if (!quote) return;
    setAccepting(true);
    setAcceptError(null);
    try {
      await acceptRetentionOffer(quote.id, feedback);
    } catch (error) {
      if (!mounted.current) return;
      setAcceptError(error instanceof ApiError && error.status === 409 ? i18n._(
        /*i18n*/
        {
          id: "PGX8T_"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "NbAUbh"
        }
      ));
      setAccepting(false);
      return;
    }
    await onAccepted();
  }, [feedback, onAccepted, quote]);
  const handleCancel = reactExports.useCallback(async () => {
    setCancelling(true);
    setCancelError(null);
    const cancelled = await onCancel(feedback);
    if (!mounted.current) return;
    setCancelling(false);
    if (cancelled === true) setStage("cancelled");
    else setCancelError(typeof cancelled === "string" ? cancelled : i18n._(
      /*i18n*/
      {
        id: "O0GWyq"
      }
    ));
  }, [feedback, onCancel]);
  const handleResume = reactExports.useCallback(async () => {
    if (!onResume) return onBackToBilling();
    setResuming(true);
    await onResume().catch(() => void 0);
    if (!mounted.current) return;
    setResuming(false);
    onBackToBilling();
  }, [onBackToBilling, onResume]);
  const goBack = () => {
    requestGeneration.current += 1;
    if (stage === "feedback") return onBackToBilling();
    if (stage === "confirm" && quote) return setStage("offer");
    if (stage !== "downgrade" && stage !== "offer-loading" && downgrade) return setStage("downgrade");
    setStage("feedback");
  };
  const shortDate = (value) => formatDate(value, {
    day: "numeric",
    month: "long",
    year: new Date(value).getFullYear() === (/* @__PURE__ */ new Date()).getFullYear() ? void 0 : "numeric"
  });
  const longDate = (value) => formatDate(value, {
    dateStyle: "medium"
  });
  if (stage === "downgraded" && downgrade) {
    const from = downgrade.effectiveDate ?? paidThrough;
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", "data-narrow": "", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(ResultHeader, { title: i18n._(
        /*i18n*/
        {
          id: "Se7_8R"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-control -mt-3 text-center", children: from ? i18n._(
        /*i18n*/
        {
          id: "gvk5jF",
          values: {
            date: shortDate(from),
            credits: formatNumber(downgrade.credits)
          }
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "LbZS6E",
          values: {
            credits: formatNumber(downgrade.credits)
          }
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "w-full", onClick: onBackToBilling, children: i18n._(
        /*i18n*/
        {
          id: "uSxlCY"
        }
      ) })
    ] });
  }
  if (stage === "downgrade" && downgrade) {
    const from = downgrade.effectiveDate ?? paidThrough;
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(RetentionHeader, { onBack: goBack, title: i18n._(
        /*i18n*/
        {
          id: "9A2LUo"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-2", role: "radiogroup", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(OptionRow, { amount: downgrade.savings && /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { className: "text-primary text-ui-title tabular-nums", children: [
          "−",
          formatCurrencyFromCents(downgrade.savings.amountMinor, downgrade.savings.currency)
        ] }), onSelect: () => setChoice("switch"), selected: choice === "switch", sub: from ? i18n._(
          /*i18n*/
          {
            id: "6lGIze",
            values: {
              date: shortDate(from)
            }
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "Uq2etR"
          }
        ), title: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          i18n._(
            /*i18n*/
            {
              id: "Chon1z",
              values: {
                credits: formatNumber(downgrade.credits)
              }
            }
          ),
          /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "bg-primary text-primary-foreground text-ui-caption rounded-control ml-2 inline-block px-1.5 align-[1px] font-medium whitespace-nowrap", children: i18n._(
            /*i18n*/
            {
              id: "WEYdDv"
            }
          ) })
        ] }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(OptionRow, { onSelect: () => setChoice("cancel"), selected: choice === "cancel", sub: paidThrough ? i18n._(
          /*i18n*/
          {
            id: "INfiGS",
            values: {
              date: shortDate(paidThrough)
            }
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "GAtcJx"
          }
        ), title: i18n._(
          /*i18n*/
          {
            id: "1JGday"
          }
        ) })
      ] }),
      downgradeError && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive text-ui-control", role: "alert", children: downgradeError }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: "w-full", disabled: downgrading, onClick: () => choice === "switch" ? void handleDowngrade() : declineDowngrade(), variant: choice === "switch" ? "default" : "outline", children: [
        downgrading && /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-4 animate-spin" }),
        choice === "switch" ? i18n._(
          /*i18n*/
          {
            id: "wOPJWk",
            values: {
              credits: formatNumber(downgrade.credits)
            }
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "IL1ELw"
          }
        )
      ] })
    ] });
  }
  if (stage === "cancelled") {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", "data-narrow": "", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(ResultHeader, { title: i18n._(
        /*i18n*/
        {
          id: "V7g7Bw"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-ui-control -mt-3 space-y-1 text-center", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-secondary", children: [
        outstandingPayment ? i18n._(
          /*i18n*/
          {
            id: "Z-YdRJ"
          }
        ) : paidThrough ? i18n._(
          /*i18n*/
          {
            id: "3RXd1P",
            values: {
              date: shortDate(paidThrough)
            }
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "iw7dMy"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx("br", {}),
        i18n._(
          /*i18n*/
          {
            id: "KXl-PQ"
          }
        )
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-2", children: [
        !outstandingPayment && /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: "w-full", disabled: resuming, onClick: () => void handleResume(), children: [
          resuming ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-4 animate-spin" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Undo2, { className: "size-4" }),
          i18n._(
            /*i18n*/
            {
              id: "H2UzKT"
            }
          )
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-secondary w-full", onClick: onBackToBilling, variant: "ghost", children: i18n._(
          /*i18n*/
          {
            id: "uSxlCY"
          }
        ) })
      ] })
    ] });
  }
  if (stage === "offer-loading") {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(OfferLoading, { onSkip: () => {
      requestGeneration.current += 1;
      setStage("confirm");
    } });
  }
  if (stage === "offer-error") {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(RetentionHeader, { onBack: goBack, title: i18n._(
        /*i18n*/
        {
          id: "nCCICN"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-border bg-surface-tint text-ui-control rounded-xl border p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary", children: i18n._(
        /*i18n*/
        {
          id: "wr55Yb"
        }
      ) }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "w-full", onClick: () => void loadOffer(), children: i18n._(
          /*i18n*/
          {
            id: "KDw4GX"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-secondary w-full", onClick: () => setStage("confirm"), variant: "ghost", children: i18n._(
          /*i18n*/
          {
            id: "IL1ELw"
          }
        ) })
      ] })
    ] });
  }
  if (stage === "confirm") {
    return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "cancel-retention", "data-narrow": "", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(RetentionHeader, { onBack: goBack, title: i18n._(
        /*i18n*/
        {
          id: "y851nM"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-control", children: i18n._(
        /*i18n*/
        {
          id: "0-muPO"
        }
      ) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "border-border rounded-xl border p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Timeline, { items: [{
        body: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          i18n._(
            /*i18n*/
            {
              id: "spo8EK"
            }
          ),
          scheduledPlanName && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "mt-2 block", children: i18n._(
            /*i18n*/
            {
              id: "sha0iv",
              values: {
                plan: scheduledPlanName
              }
            }
          ) }),
          bonus && /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "border-destructive/30 bg-destructive/5 text-destructive mt-2 block rounded-lg border px-3 py-2", children: bonus.unspent > 0 ? i18n._(
            /*i18n*/
            {
              id: "o_Vi3y",
              values: {
                credits: formatNumber(bonus.unspent),
                installments: bonus.left
              }
            }
          ) : i18n._(
            /*i18n*/
            {
              id: "LumYle",
              values: {
                installments: bonus.left
              }
            }
          ) }),
          !bonus && bonusUnavailable ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "border-destructive/30 bg-destructive/5 text-destructive mt-2 block rounded-lg border px-3 py-2", children: i18n._(
            /*i18n*/
            {
              id: "f9UfJq"
            }
          ) }) : null
        ] }),
        tone: "now",
        when: i18n._(
          /*i18n*/
          {
            id: "ecUA8p"
          }
        )
      }, ...paidThrough && !outstandingPayment ? [{
        body: i18n._(
          /*i18n*/
          {
            id: "ozL8LH"
          }
        ),
        tone: "end",
        when: longDate(paidThrough)
      }] : [], {
        body: i18n._(
          /*i18n*/
          {
            id: "gwlUIG"
          }
        ),
        tone: "plain",
        when: i18n._(
          /*i18n*/
          {
            id: "5eoRCk"
          }
        )
      }] }) }),
      cancelError && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive text-ui-control", role: "alert", children: cancelError }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex flex-col gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "w-full", onClick: onBackToBilling, children: i18n._(
          /*i18n*/
          {
            id: "uHdpk-"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-secondary w-full", disabled: cancelling, onClick: () => void handleCancel(), variant: "ghost", children: cancelling ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-4 animate-spin" }),
          i18n._(
            /*i18n*/
            {
              id: "4J2s8f"
            }
          )
        ] }) : i18n._(
          /*i18n*/
          {
            id: "fHXMPy"
          }
        ) })
      ] })
    ] });
  }
  if (stage === "offer" && quote) {
    return /* @__PURE__ */ jsxRuntimeExports.jsx(OfferScreenView, { acceptError, accepting, formatNumber, onAccept: () => void handleAccept(), onBack: goBack, onDecline: () => setStage("confirm"), onRefresh: () => void loadOffer(), quote });
  }
  return /* @__PURE__ */ jsxRuntimeExports.jsx(FeedbackScreen, { note, onBack: goBack, onContinue: () => leaveFeedback(false), onNoteChange: setNote, onReasonChange: (nextReason) => {
    setReason(nextReason);
    if (nextReason !== "other") setNote("");
  }, onSkip: () => leaveFeedback(true), reason });
}
function getFeedback(reason, note) {
  if (!reason) return void 0;
  const trimmedNote = reason === "other" ? note.trim() : "";
  return {
    reason,
    ...trimmedNote ? {
      note: trimmedNote
    } : {}
  };
}
function PlanSection({
  attentionHost,
  cancelActionHost,
  enabled,
  onOpenPricing,
  onRetentionAccepted
}) {
  const {
    formatCurrencyFromCents,
    formatDate,
    formatNumber
  } = useEditorI18n();
  const {
    error,
    reload,
    subscription
  } = useBillingSubscription(enabled);
  const overview = useBillingOverview(enabled);
  const subscriptionPayment = getSubscriptionPayment(overview.data, subscription?.id);
  const watchedUpgrade = reactExports.useSyncExternalStore(subscribeUpgradeAttempt, getUpgradeAttempt);
  const {
    openPortal,
    pending: portalPending
  } = useBillingPortal();
  const balanceQuery = useCreditBalance(enabled);
  const grantsQuery = useCreditGrants(enabled);
  const refreshCredits = useRefreshCredits();
  const [pending, setPending] = reactExports.useState(null);
  const [cancelFlow, setCancelFlow] = reactExports.useState(false);
  const [renewalResult, setRenewalResult] = reactExports.useState(null);
  const renewalPayment = renewalResult?.subscriptionId === subscription?.id ? renewalResult?.payment ?? null : null;
  const actionPending = reactExports.useRef(false);
  const current = reactExports.useRef(true);
  reactExports.useEffect(() => {
    current.current = true;
    return () => {
      current.current = false;
    };
  }, []);
  const finishAction = () => {
    actionPending.current = false;
    if (current.current) setPending(null);
  };
  const allowance = (credits) => i18n._(
    /*i18n*/
    {
      id: "Chon1z",
      values: {
        credits: formatNumber(credits)
      }
    }
  );
  const balance = balanceQuery.data?.success ? balanceQuery.data.balance : null;
  const grants = grantsQuery.data?.success ? grantsQuery.data.grants : null;
  const retentionBonus = reactExports.useMemo(() => {
    const retention = subscription?.retention;
    if (!retention || retention.endReason) return null;
    if (balance === null || grants === null || balanceQuery.error || grantsQuery.error) return null;
    const now = Date.now();
    const unspent = (grants ?? []).filter((grant) => grant.type === "retention_grant" && grant.remainingBalance > 0 && grant.expiresAt > now).reduce((total, grant) => total + grant.remainingBalance, 0);
    const left = Math.max(0, retention.credits.installments - retention.credits.granted);
    const returnable = Math.min(unspent, Math.max(0, balance ?? 0));
    return returnable > 0 || left > 0 ? {
      left,
      unspent: returnable
    } : null;
  }, [balance, balanceQuery.error, grants, grantsQuery.error, subscription?.retention]);
  const cancel = async (planName, feedback) => {
    if (actionPending.current) return false;
    const userId = getDesktopAuthUserId();
    const authVersion = getDesktopAuthVersion();
    actionPending.current = true;
    setPending("cancel");
    track("sub_cancel_started", {
      plan_name: planName
    });
    try {
      const result = await cancelSubscription(feedback, subscription?.id);
      if (!result.success) throw new Error(i18n._(
        /*i18n*/
        {
          id: "SdgAIW"
        }
      ));
    } catch (cause) {
      if (getDesktopAuthUserId() === userId && getDesktopAuthVersion() === authVersion) {
        track("sub_cancel_completed", {
          error_message: cause instanceof Error ? cause.message : String(cause),
          plan_name: planName,
          status: "failed"
        });
      }
      finishAction();
      if (getDesktopAuthUserId() !== userId || getDesktopAuthVersion() !== authVersion) return true;
      if (cause instanceof ApiError && cause.code?.startsWith("CANCELLATION_")) {
        return cause.code === "CANCELLATION_PAYMENT_PROCESSING" ? i18n._(
          /*i18n*/
          {
            id: "6Q0wpi"
          }
        ) : cause.code === "CANCELLATION_PAYMENT_COMPLETED" ? i18n._(
          /*i18n*/
          {
            id: "CXJ6Wq"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "mFW6KY"
          }
        );
      }
      return false;
    }
    if (getDesktopAuthUserId() !== userId || getDesktopAuthVersion() !== authVersion) {
      finishAction();
      return true;
    }
    track("sub_cancel_completed", {
      plan_name: planName,
      status: "success"
    });
    await reload();
    finishAction();
    return true;
  };
  const retentionAccepted = async () => {
    await Promise.all([reload(), refreshCredits()]);
    if (!current.current) return;
    setCancelFlow(false);
    onRetentionAccepted?.();
  };
  const resume = async () => {
    if (actionPending.current) return;
    const userId = getDesktopAuthUserId();
    const authVersion = getDesktopAuthVersion();
    actionPending.current = true;
    setPending("resume");
    try {
      const result = await resumeSubscription();
      if (!result.success) throw new Error(i18n._(
        /*i18n*/
        {
          id: "pQgJSB"
        }
      ));
    } catch (cause) {
      if (current.current && userId === getDesktopAuthUserId() && authVersion === getDesktopAuthVersion()) toast.error(i18n._(
        /*i18n*/
        {
          id: "pQgJSB"
        }
      ), {
        description: cause instanceof Error ? cause.message : String(cause)
      });
      finishAction();
      return;
    }
    if (getDesktopAuthUserId() !== userId || authVersion !== getDesktopAuthVersion()) {
      finishAction();
      return;
    }
    await reload();
    finishAction();
  };
  const recoverUpgrade = async () => {
    if (actionPending.current) return;
    actionPending.current = true;
    setPending("upgrade");
    const userId = getDesktopAuthUserId();
    const version = getDesktopAuthVersion();
    try {
      const stored = readStoredUpgradeAttempt();
      const invoiceId = subscription?.pendingUpgrade?.invoiceId ?? getUpgradeAttempt()?.invoiceId ?? stored?.invoiceId;
      const status = await getSubscriptionUpgradeStatus(invoiceId);
      if (!current.current || userId !== getDesktopAuthUserId() || version !== getDesktopAuthVersion()) return;
      if (status) {
        if (getUpgradeAttempt()?.invoiceId === status.invoiceId) {
          updateUpgradeAttemptStatus(status);
          showUpgradeStatus();
        } else startUpgradeAttempt({
          source: "recovery",
          startedAt: stored?.invoiceId === status.invoiceId ? stored.startedAt : void 0,
          status
        });
      } else await reload();
    } catch (cause) {
      if (current.current && userId === getDesktopAuthUserId() && version === getDesktopAuthVersion()) toast.error(i18n._(
        /*i18n*/
        {
          id: "i3nQHf"
        }
      ), {
        description: cause instanceof Error ? cause.message : String(cause)
      });
    } finally {
      finishAction();
    }
  };
  const notice = error ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelNotice, { className: "my-1.5", detail: error.message, onRetry: () => {
    track("billing_overview_retried", {
      section: "subscription"
    });
    void reload();
  }, children: i18n._(
    /*i18n*/
    {
      id: "A4Mlt9"
    }
  ) }) : null;
  const isPastDue = isOverdueSubscription(subscription?.status);
  const busy = pending !== null || portalPending;
  const retryRenewal = async () => {
    if (actionPending.current || busy || !subscription || error) return;
    const userId = getDesktopAuthUserId();
    const version = getDesktopAuthVersion();
    const subscriptionId = subscription.id;
    const isCurrent = () => current.current && userId === getDesktopAuthUserId() && version === getDesktopAuthVersion();
    const checkOnly = subscription.cancelAtPeriodEnd || renewalPayment !== null && renewalPayment.state !== "payment_required";
    actionPending.current = true;
    setPending("renewal");
    try {
      let result = await getRenewalPayment();
      if (!isCurrent()) return;
      if (!result.success || result.subscriptionId !== subscriptionId) throw new Error("Renewal payment does not match this subscription");
      if (!checkOnly && result.payment.state === "payment_required") {
        result = await retryRenewalPayment(subscriptionId, result.payment.id);
        if (!isCurrent()) return;
        if (!result.success || result.subscriptionId !== subscriptionId) throw new Error("Renewal payment does not match this subscription");
      }
      setRenewalResult(result);
      track("billing_renewal_recovery_checked", {
        action: checkOnly ? "check_status" : "retry",
        state: result.payment.state
      });
      await reload();
      if (isCurrent() && result.payment.state === "paid") await refreshCredits();
    } catch (cause) {
      if (!isCurrent()) return;
      setRenewalResult({
        payment: {
          actionUrl: null,
          amountCents: 0,
          currency: "usd",
          id: "",
          state: "unavailable"
        },
        subscriptionId,
        success: false
      });
      toast.error(i18n._(
        /*i18n*/
        {
          id: "7RPTGI"
        }
      ), {
        description: cause instanceof Error ? cause.message : String(cause)
      });
    } finally {
      finishAction();
    }
  };
  const completeRenewal = async () => {
    if (!renewalPayment?.actionUrl || actionPending.current || busy) return;
    actionPending.current = true;
    setPending("renewal");
    try {
      const url = new URL(renewalPayment.actionUrl);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error("Renewal payment returned an unsafe URL");
      await openCheckoutUrl(url.href);
    } catch (cause) {
      if (current.current) toast.error(i18n._(
        /*i18n*/
        {
          id: "oICpED"
        }
      ), {
        description: cause instanceof Error ? cause.message : String(cause)
      });
    } finally {
      finishAction();
    }
  };
  const renewalActions = isPastDue && !error && !subscription?.pendingUpgrade ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "billing-payment-actions billing-renewal-actions", children: [
      subscription?.billingModel === "recurring" && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, disabled: busy, onClick: () => void retryRenewal(), type: "button", children: pending === "renewal" ? i18n._(
        /*i18n*/
        {
          id: "pWT04I"
        }
      ) : subscription.cancelAtPeriodEnd || renewalPayment && renewalPayment.state !== "payment_required" ? i18n._(
        /*i18n*/
        {
          id: "l_BNQn"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "OKN1Uo"
        }
      ) }),
      renewalPayment?.actionUrl && /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: OUTLINE_BUTTON, disabled: busy, onClick: () => void completeRenewal(), type: "button", children: [
        i18n._(
          /*i18n*/
          {
            id: "guBeyC"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ExternalLink, { "aria-hidden": "true", className: "size-3.5" })
      ] }),
      overview.data?.canManageBilling && /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: cn(QUIET_BUTTON, "billing-payment-action"), disabled: busy, onClick: () => void openPortal("plan_attention"), type: "button", children: [
        portalPending ? i18n._(
          /*i18n*/
          {
            id: "Z3FXyt"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "XeFxgX"
          }
        ),
        /* @__PURE__ */ jsxRuntimeExports.jsx(ExternalLink, { "aria-hidden": "true", className: "size-3.5" })
      ] })
    ] }),
    subscription?.canCancel && /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: cn(QUIET_BUTTON, "billing-renewal-cancel"), disabled: busy, onClick: () => {
      track("sub_cancel_flow_opened", {
        plan_name: subscription.plan.name
      });
      setCancelFlow(true);
    }, type: "button", children: i18n._(
      /*i18n*/
      {
        id: "fHXMPy"
      }
    ) })
  ] }) : null;
  const canResume = subscription?.canResume === true && !error;
  const upgradeStatus = watchedUpgrade && isCurrentUpgradeStatus(watchedUpgrade.status) && (watchedUpgrade.invoiceId === subscription?.pendingUpgrade?.invoiceId || !subscription?.pendingUpgrade && watchedUpgrade.status.state === "payment_failed") ? watchedUpgrade?.status : null;
  const failedUpgrade = upgradeStatus?.state === "payment_failed";
  const hasPendingUpgrade = !!subscription?.pendingUpgrade && (!upgradeStatus || !isSubscriptionUpgradeSettled(upgradeStatus.state));
  const hasUpgradeAttention = hasPendingUpgrade || failedUpgrade;
  const relationshipNeedsCheck = subscription === null && !overview.error && (overview.data?.relationship?.state === "unresolved" || overview.data?.relationship?.state === "current");
  const attentionState = hasUpgradeAttention ? upgradeStatus?.state ?? "upgrade-pending" : isPastDue ? "past-due" : subscription?.pendingPlan ? "scheduled" : subscription?.cancelAtPeriodEnd ? "canceling" : relationshipNeedsCheck ? "unresolved" : null;
  const severity = isPastDue || failedUpgrade || upgradeStatus?.actionRequired ? "destructive" : attentionState === "canceling" ? "warning" : "info";
  const AttentionIcon = severity === "destructive" ? TriangleAlert : severity === "warning" ? CalendarDays : Info;
  const attention = attentionHost && enabled && !error && attentionState ? reactDomExports.createPortal(/* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("billing-attention", isPastDue && !hasPendingUpgrade && "billing-renewal-attention"), "data-billing-severity": severity, "data-renewal-state": renewalPayment?.state ?? "payment_required", "data-state": attentionState, role: severity === "destructive" ? "alert" : "status", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(AttentionIcon, { "aria-hidden": "true", size: 18 }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { children: failedUpgrade ? i18n._(
        /*i18n*/
        {
          id: "pJxzaT"
        }
      ) : hasPendingUpgrade ? upgradeStatus?.state === "paid_fulfilling" ? i18n._(
        /*i18n*/
        {
          id: "BJiVsB"
        }
      ) : upgradeStatus?.state === "payment_processing" ? i18n._(
        /*i18n*/
        {
          id: "TJzcle"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "BmsBaL"
        }
      ) : isPastDue && renewalPayment ? renewalPayment.state === "payment_processing" ? i18n._(
        /*i18n*/
        {
          id: "TJzcle"
        }
      ) : renewalPayment.state === "paid" ? i18n._(
        /*i18n*/
        {
          id: "1HcO6H"
        }
      ) : renewalPayment.state === "unavailable" ? i18n._(
        /*i18n*/
        {
          id: "7RPTGI"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "ry44ES"
        }
      ) : subscription ? subscriptionNote(subscription, subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : "", allowance)?.text : i18n._(
        /*i18n*/
        {
          id: "fFLVfD"
        }
      ) }),
      failedUpgrade && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: upgradeFailureMessage(upgradeStatus) }),
      isPastDue && subscription?.cancelAtPeriodEnd && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { children: i18n._(
        /*i18n*/
        {
          id: "S-uacr"
        }
      ) })
    ] }),
    hasUpgradeAttention ? /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: cn(QUIET_BUTTON, upgradeStatus?.actionRequired && "billing-payment-action"), disabled: busy, onClick: () => void recoverUpgrade(), type: "button", children: [
      pending === "upgrade" ? i18n._(
        /*i18n*/
        {
          id: "pWT04I"
        }
      ) : failedUpgrade ? i18n._(
        /*i18n*/
        {
          id: "T7GVJf"
        }
      ) : upgradeStatus?.actionRequired ? i18n._(
        /*i18n*/
        {
          id: "guBeyC"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "l_BNQn"
        }
      ),
      upgradeStatus?.actionRequired && /* @__PURE__ */ jsxRuntimeExports.jsx(ExternalLink, { "aria-hidden": "true", className: "size-3.5" })
    ] }) : isPastDue ? renewalActions : canResume ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, disabled: busy, onClick: () => void resume(), type: "button", children: pending === "resume" ? i18n._(
      /*i18n*/
      {
        id: "pow81W"
      }
    ) : i18n._(
      /*i18n*/
      {
        id: "H2UzKT"
      }
    ) }) : relationshipNeedsCheck ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, disabled: overview.isFetching, onClick: () => void reload(), type: "button", children: i18n._(
      /*i18n*/
      {
        id: "l_BNQn"
      }
    ) }) : null
  ] }), attentionHost) : null;
  if (subscription === void 0) {
    return notice ? /* @__PURE__ */ jsxRuntimeExports.jsx(PanelRow, { label: i18n._(
      /*i18n*/
      {
        id: "f4DO_O"
      }
    ), children: notice }) : /* @__PURE__ */ jsxRuntimeExports.jsx(PlanSummarySkeleton, {});
  }
  if (!subscription) {
    if (!overview.data && !overview.error && !error) return /* @__PURE__ */ jsxRuntimeExports.jsx(PlanSummarySkeleton, {});
    const relationship = overview.data?.relationship;
    const unresolved = relationship?.state === "unresolved";
    const ended = relationship?.state === "ended";
    const confirmed = !!overview.data && !overview.error && !error;
    return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      attention,
      /* @__PURE__ */ jsxRuntimeExports.jsxs(PanelRow, { actions: confirmed && (!relationship || ended) ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: SOLID_BUTTON, onClick: () => onOpenPricing(), type: "button", children: ended ? i18n._(
        /*i18n*/
        {
          id: "y7e9aS"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "4GnMLW"
        }
      ) }) : confirmed && attentionHost === void 0 ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: OUTLINE_BUTTON, onClick: () => void reload(), type: "button", children: i18n._(
        /*i18n*/
        {
          id: "l_BNQn"
        }
      ) }) : null, label: i18n._(
        /*i18n*/
        {
          id: "f4DO_O"
        }
      ), children: [
        notice,
        !overview.data && overview.error ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-body", children: i18n._(
          /*i18n*/
          {
            id: "PS2Itk"
          }
        ) }) : null,
        overview.data ? /* @__PURE__ */ jsxRuntimeExports.jsx("div", { "data-billing-state": unresolved ? "unresolved" : ended ? "ended" : relationship ? "current" : "free", children: /* @__PURE__ */ jsxRuntimeExports.jsx(PlanLine, { chip: error || overview.error ? {
          className: "bg-surface-tint text-text-secondary",
          label: i18n._(
            /*i18n*/
            {
              id: "wLoNLQ"
            }
          )
        } : ended ? {
          className: "bg-surface-tint text-text-secondary",
          label: i18n._(
            /*i18n*/
            {
              id: "237hSL"
            }
          )
        } : unresolved ? {
          className: "bg-surface-tint text-text-secondary",
          label: i18n._(
            /*i18n*/
            {
              id: "PS2Itk"
            }
          )
        } : null, name: relationship?.planName ?? i18n._(
          /*i18n*/
          {
            id: "2POOFK"
          }
        ), note: ended ? {
          className: "text-text-secondary",
          text: relationship?.currentPeriodEnd && Date.parse(relationship.currentPeriodEnd) <= Date.now() ? i18n._(
            /*i18n*/
            {
              id: "bfj73U",
              values: {
                date: formatDate(relationship.currentPeriodEnd)
              }
            }
          ) : i18n._(
            /*i18n*/
            {
              id: "htihOX"
            }
          )
        } : unresolved || relationship?.state === "current" ? {
          className: "text-text-secondary",
          text: i18n._(
            /*i18n*/
            {
              id: "fFLVfD"
            }
          )
        } : null }) }) : null
      ] })
    ] });
  }
  const canCancel = subscription.canCancel === true && !error;
  const pricingTitle = planUpgradeTitle(subscription);
  const note = subscriptionNote(subscription, subscription.currentPeriodEnd ? formatDate(subscription.currentPeriodEnd) : "", allowance);
  const cancelButton = /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: QUIET_BUTTON, disabled: busy, onClick: () => {
    track("sub_cancel_flow_opened", {
      plan_name: subscription.plan.name
    });
    setCancelFlow(true);
  }, type: "button", children: pending === "cancel" ? i18n._(
    /*i18n*/
    {
      id: "4J2s8f"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "fHXMPy"
    }
  ) });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    attention,
    /* @__PURE__ */ jsxRuntimeExports.jsxs(PanelRow, { actions: /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      canCancel && !cancelActionHost && !isPastDue ? cancelButton : null,
      attentionHost === void 0 ? renewalActions : null,
      attentionHost === void 0 && canResume ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: SOLID_BUTTON, disabled: busy, onClick: () => void resume(), type: "button", children: pending === "resume" ? i18n._(
        /*i18n*/
        {
          id: "pow81W"
        }
      ) : i18n._(
        /*i18n*/
        {
          id: "H2UzKT"
        }
      ) }) : null,
      attentionHost === void 0 && hasUpgradeAttention ? /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { className: upgradeStatus?.actionRequired ? SOLID_BUTTON : OUTLINE_BUTTON, disabled: busy || !!error, onClick: () => void recoverUpgrade(), type: "button", children: [
        pending === "upgrade" ? i18n._(
          /*i18n*/
          {
            id: "pWT04I"
          }
        ) : failedUpgrade ? i18n._(
          /*i18n*/
          {
            id: "T7GVJf"
          }
        ) : upgradeStatus?.actionRequired ? i18n._(
          /*i18n*/
          {
            id: "guBeyC"
          }
        ) : i18n._(
          /*i18n*/
          {
            id: "l_BNQn"
          }
        ),
        upgradeStatus?.actionRequired && /* @__PURE__ */ jsxRuntimeExports.jsx(ExternalLink, { "aria-hidden": "true", className: "size-3.5" })
      ] }) : null,
      subscription.canChangePlan || isPastDue ? /* @__PURE__ */ jsxRuntimeExports.jsx("button", { className: SOLID_BUTTON, disabled: busy || !!error || hasPendingUpgrade, onClick: () => onOpenPricing(pricingTitle ?? void 0), type: "button", children: i18n._(
        /*i18n*/
        {
          id: "zTaEBP"
        }
      ) }) : null
    ] }), label: i18n._(
      /*i18n*/
      {
        id: "f4DO_O"
      }
    ), children: [
      notice,
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { "data-attention": error ? "unknown" : isPastDue || failedUpgrade || upgradeStatus?.actionRequired ? "action" : hasPendingUpgrade ? "info" : subscription.cancelAtPeriodEnd || subscription.pendingPlan ? "notice" : "quiet", "data-billing-state": subscription.status, role: isPastDue || failedUpgrade || upgradeStatus?.actionRequired ? "alert" : hasPendingUpgrade || subscription.cancelAtPeriodEnd || subscription.pendingPlan ? "status" : void 0, children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(PlanLine, { chip: error ? {
          className: "bg-surface-tint text-text-secondary",
          label: i18n._(
            /*i18n*/
            {
              id: "wLoNLQ"
            }
          )
        } : subscriptionChip(subscription), detail: allowance(subscription.plan.creditsAmount), name: subscription.plan.name, note: attentionHost !== void 0 && attentionState ? null : note }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "text-text-primary text-ui-body mt-3 flex flex-wrap items-baseline justify-between gap-2", children: [
          subscription.billingModel !== "admin_grant" && subscriptionPayment ? /* @__PURE__ */ jsxRuntimeExports.jsxs("span", { children: [
            subscriptionPayment.kind === "next_invoice" ? i18n._(
              /*i18n*/
              {
                id: "s9TnRn"
              }
            ) : i18n._(
              /*i18n*/
              {
                id: "qwU6TW"
              }
            ),
            ": ",
            formatCurrencyFromCents(subscriptionPayment.amountCents, subscriptionPayment.currency)
          ] }) : null,
          attentionHost === void 0 && hasUpgradeAttention ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-label", role: failedUpgrade ? "alert" : "status", children: failedUpgrade ? upgradeFailureMessage(upgradeStatus) : upgradeStatus?.state === "paid_fulfilling" ? i18n._(
            /*i18n*/
            {
              id: "BJiVsB"
            }
          ) : upgradeStatus?.state === "payment_processing" ? i18n._(
            /*i18n*/
            {
              id: "TJzcle"
            }
          ) : i18n._(
            /*i18n*/
            {
              id: "BmsBaL"
            }
          ) }) : null
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { onOpenChange: (open) => {
        if (!open && pending === null) setCancelFlow(false);
      }, open: cancelFlow, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { "aria-describedby": void 0, className: "cancel-retention-dialog", layout: "flush", onEscapeKeyDown: (event) => {
        event.stopPropagation();
        if (pending !== null) event.preventDefault();
      }, onInteractOutside: (event) => {
        if (pending !== null) event.preventDefault();
      }, showCloseButton: pending === null, size: "default", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(DialogTitle, { className: "sr-only", children: i18n._(
          /*i18n*/
          {
            id: "6uPCiN",
            values: {
              plan: subscription.plan.name
            }
          }
        ) }),
        cancelFlow ? /* @__PURE__ */ jsxRuntimeExports.jsx(CancelRetentionDialog, { bonus: retentionBonus, bonusUnavailable: !!subscription.retention && !subscription.retention.endReason && (balance === null || grants === null || !!balanceQuery.error || !!grantsQuery.error), downgradeFrom: (
          // A plan change already scheduled means there is nothing
          // smaller to offer from here.
          (subscription.canChangePlan || isPastDue) && !subscription.pendingPlan ? subscription.plan : null
        ), onAccepted: retentionAccepted, onBackToBilling: () => setCancelFlow(false), onCancel: (feedback) => cancel(subscription.plan.name, feedback), onDowngraded: reload, onResume: isPastDue ? void 0 : resume, outstandingPayment: isPastDue, paidThrough: subscription.currentPeriodEnd, scheduledPlanName: subscription.pendingPlan?.name }) : null
      ] }) })
    ] }),
    canCancel && cancelActionHost && !isPastDue ? reactDomExports.createPortal(/* @__PURE__ */ jsxRuntimeExports.jsxs("section", { className: "border-divider text-ui-body flex flex-wrap items-center justify-between gap-3 border-t py-5", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h3", { className: "font-medium", children: i18n._(
          /*i18n*/
          {
            id: "Bu-BBn"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-label mt-1", children: i18n._(
          /*i18n*/
          {
            id: "JcmWjE"
          }
        ) })
      ] }),
      cancelButton
    ] }), cancelActionHost) : null
  ] });
}
function PlanLine({
  chip,
  detail,
  name,
  note
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-ui-label flex min-h-7 flex-wrap items-center gap-x-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-primary font-display text-ui-title [font-weight:var(--font-display-weight)] tracking-tight", children: name }),
      detail ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "text-text-secondary", children: detail }) : null,
      chip ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn("self-center rounded-full px-2 text-ui-label font-medium", chip.className), children: chip.label }) : null
    ] }),
    note ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: cn("pb-1 text-ui-label", note.className), children: note.text }) : null
  ] });
}
function subscriptionChip(subscription) {
  if (subscription.status === "active" && subscription.pendingPlan) {
    return {
      className: "bg-blue-500/10 text-blue-500 dark:text-blue-400",
      label: i18n._(
        /*i18n*/
        {
          id: "h1SSlL"
        }
      )
    };
  }
  if (subscription.status === "active" && subscription.cancelAtPeriodEnd) {
    return {
      className: "bg-warning/10 text-warning",
      label: i18n._(
        /*i18n*/
        {
          id: "DJ1WK2"
        }
      )
    };
  }
  switch (subscription.status) {
    case "active":
      return null;
    case "canceled":
      return {
        className: "bg-surface-tint text-text-tertiary",
        label: i18n._(
          /*i18n*/
          {
            id: "GGWsTU"
          }
        )
      };
    case "past_due":
    case "unpaid":
      return {
        className: "bg-destructive/10 text-destructive",
        label: i18n._(
          /*i18n*/
          {
            id: "BFjW8X"
          }
        )
      };
    case "trialing":
      return {
        className: "bg-blue-500/10 text-blue-500 dark:text-blue-400",
        label: i18n._(
          /*i18n*/
          {
            id: "lhkaAC"
          }
        )
      };
    default:
      return {
        className: "bg-surface-tint text-text-tertiary",
        label: i18n._(
          /*i18n*/
          {
            id: "PS2Itk"
          }
        )
      };
  }
}
function subscriptionNote(subscription, periodEnd, allowance) {
  if (isOverdueSubscription(subscription.status)) {
    return {
      className: "border-destructive/25 bg-destructive/5 text-destructive mt-3 rounded-md border px-3 py-2",
      text: i18n._(
        /*i18n*/
        {
          id: "ry44ES"
        }
      )
    };
  }
  if (subscription.pendingPlan) {
    return {
      className: "text-text-secondary",
      text: i18n._(
        /*i18n*/
        {
          id: "l5O_0r",
          values: {
            plan: allowance(subscription.pendingPlan.creditsAmount),
            date: periodEnd
          }
        }
      )
    };
  }
  if (subscription.cancelAtPeriodEnd) {
    return {
      className: "text-warning",
      text: i18n._(
        /*i18n*/
        {
          id: "dg2_-T",
          values: {
            date: periodEnd
          }
        }
      )
    };
  }
  if (!periodEnd) return null;
  return {
    className: "text-text-secondary",
    text: subscription.billingModel === "recurring" ? i18n._(
      /*i18n*/
      {
        id: "E1K89M",
        values: {
          date: periodEnd
        }
      }
    ) : i18n._(
      /*i18n*/
      {
        id: "UFdUQC",
        values: {
          date: periodEnd
        }
      }
    )
  };
}
function CreditsSettingsPanel(props) {
  const {
    user
  } = useAnyUser();
  return /* @__PURE__ */ jsxRuntimeExports.jsx(AccountBillingPanel, { ...props }, user?.id);
}
function AccountBillingPanel({
  active,
  billingTabRequest
}) {
  const {
    formatNumber
  } = useEditorI18n();
  useReloadCreditsOnBillingChange();
  const [tab, setTab] = reactExports.useState(billingTabRequest?.tab ?? "credits");
  const [dialog, setDialog] = reactExports.useState(null);
  const [celebrateRewards, setCelebrateRewards] = reactExports.useState(false);
  const [attentionHost, setAttentionHost] = reactExports.useState(null);
  const [cancelActionHost, setCancelActionHost] = reactExports.useState(null);
  const balanceQuery = useCreditBalance(active);
  reactExports.useEffect(() => {
    if (!active) {
      setCelebrateRewards(false);
      setTab("credits");
    }
  }, [active]);
  reactExports.useEffect(() => {
    if (active && billingTabRequest) setTab(billingTabRequest.tab);
  }, [active, billingTabRequest]);
  const openPricing = (title) => setDialog({
    kind: "pricing",
    title
  });
  const changeTab = (value) => {
    setTab(value);
    track("billing_tab_changed", {
      tab: value
    });
  };
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: SETTINGS_PAGE, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "billing-workspace mx-auto flex max-w-[900px] flex-col gap-4 pb-3", children: /* @__PURE__ */ jsxRuntimeExports.jsxs(Tabs, { onValueChange: changeTab, value: tab, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsList, { "aria-label": i18n._(
        /*i18n*/
        {
          id: "Fpsoyt"
        }
      ), className: "border-divider mb-4 w-full justify-start gap-5 border-b", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs(TabsTrigger, { "aria-label": i18n._(
          /*i18n*/
          {
            id: "lDIOek"
          }
        ), className: "text-ui-body h-full rounded-none border-b-2 border-transparent px-0 data-[state=active]:border-current data-[state=active]:bg-transparent", value: "credits", children: [
          i18n._(
            /*i18n*/
            {
              id: "lDIOek"
            }
          ),
          balanceQuery.data?.success ? /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: "bg-surface-tint text-ui-label rounded-control px-1.5 tabular-nums", children: formatNumber(balanceQuery.data.balance, {
            maximumFractionDigits: 2
          }) }) : null
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(TabsTrigger, { "aria-label": i18n._(
          /*i18n*/
          {
            id: "R-w_Va"
          }
        ), className: "text-ui-body h-full rounded-none border-b-2 border-transparent px-0 data-[state=active]:border-current data-[state=active]:bg-transparent", value: "billing", children: i18n._(
          /*i18n*/
          {
            id: "R-w_Va"
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(PendingCheckouts, { enabled: active }),
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { ref: setAttentionHost }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsContent, { forceMount: true, hidden: tab !== "credits", value: "credits", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex w-full min-w-0 flex-col gap-5", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(CreditBalanceCard, { celebrateRewards, enabled: active && tab === "credits", onBuyCredits: () => setDialog({
          kind: "packs"
        }), onOpenPricing: openPricing, onViewBilling: () => changeTab("billing") }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(UsageHistory, { enabled: active && tab === "credits" })
      ] }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TabsContent, { forceMount: true, hidden: tab !== "billing", value: "billing", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "billing-layout", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "min-w-0", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "billing-plan", children: /* @__PURE__ */ jsxRuntimeExports.jsx(PlanSection, { attentionHost, cancelActionHost, enabled: active, onOpenPricing: openPricing, onRetentionAccepted: () => {
            setCelebrateRewards(true);
            changeTab("credits");
          } }) }),
          /* @__PURE__ */ jsxRuntimeExports.jsx(BillingPaymentDetails, { enabled: active && tab === "billing" }),
          /* @__PURE__ */ jsxRuntimeExports.jsx("div", { ref: setCancelActionHost })
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("aside", { className: "billing-companion min-w-0", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CreditBalanceCard, { compact: true, enabled: active && tab === "billing", onBuyCredits: () => setDialog({
          kind: "packs"
        }), onOpenPricing: openPricing, onViewCredits: () => changeTab("credits") }) })
      ] }) })
    ] }) }),
    dialog?.kind === "pricing" ? /* @__PURE__ */ jsxRuntimeExports.jsx(PricingDialog, { onClose: () => setDialog(null), open: true, paywallEntryPoint: "settings", source: "user_menu", title: dialog.title }) : null,
    dialog?.kind === "packs" ? /* @__PURE__ */ jsxRuntimeExports.jsx(CreditPacksDialog, { onClose: () => setDialog(null) }) : null
  ] });
}
function CreditPacksDialog({
  onClose
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Dialog, { onOpenChange: (open) => {
    if (!open) onClose();
  }, open: true, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(DialogContent, { "aria-describedby": void 0, layout: "flush", size: "default", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(DialogHeader, { className: "px-6 pt-5 pb-0", children: /* @__PURE__ */ jsxRuntimeExports.jsx(DialogTitle, { children: i18n._(
      /*i18n*/
      {
        id: "34-TCH"
      }
    ) }) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(DialogBody, { className: "px-6 pt-4 pb-6", children: /* @__PURE__ */ jsxRuntimeExports.jsx(CreditPacksContent, { open: true }) })
  ] }) });
}
export {
  CreditsSettingsPanel
};
