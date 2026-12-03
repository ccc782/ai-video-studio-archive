import { gH as object, gF as _enum, gC as string, gI as number, h9 as boolean, gE as array, gG as literal, jh as getDesktopAuthUserId, mO as getDesktopAuthVersion, h as fetchApi, qC as openCheckoutUrl, g as convertNumberToMilliseconds, s as subtract, s$ as getCheckoutReturnUrls, k as getBackendUrl, e2 as ApiError, s_ as getChatcutRuntimeSourceSuperProperties } from "./index-B3mT3MQl.js";
const invoiceLinkSchema = string().url().refine((value) => /^https:\/\//iu.test(value));
const billingRelationshipSchema = object({
  state: _enum(["current", "ended", "unresolved"]),
  planName: string().min(1),
  currentPeriodEnd: string().datetime().nullable(),
  status: string().min(1),
  billingModel: _enum(["recurring", "one_time_period", "admin_grant"])
});
const billingPaymentMethodSchema = object({
  type: _enum(["card", "alipay", "wechat_pay", "unknown"]),
  brand: string().nullable(),
  last4: string().regex(/^\d{4}$/).nullable(),
  expiryMonth: number().int().min(1).max(12).nullable(),
  expiryYear: number().int().min(1).nullable()
});
const billingInvoiceSchema = object({
  id: string().min(1),
  number: string().nullable(),
  description: string().nullable(),
  createdAt: string().datetime(),
  amountCents: number().int(),
  currency: string().regex(/^[a-zA-Z]{3}$/),
  status: _enum(["draft", "open", "paid", "uncollectible", "void"]),
  hostedInvoiceUrl: invoiceLinkSchema.nullable(),
  invoicePdf: invoiceLinkSchema.nullable()
});
const subscriptionPaymentSchema = object({
  amountCents: number().int().nonnegative(),
  currency: string().regex(/^[a-zA-Z]{3}$/),
  kind: _enum(["next_invoice", "last_payment"])
});
const billingOverviewSchema = object({
  success: literal(true),
  relationship: billingRelationshipSchema.nullable(),
  canManageBilling: boolean(),
  // Optional for old-server compatibility. Never substitute a catalog list price
  // for an unavailable provider invoice or a missing linked payment.
  subscriptionPayment: object({
    subscriptionId: string().min(1),
    status: _enum(["available", "unavailable"]),
    payment: subscriptionPaymentSchema.nullable()
  }).optional(),
  paymentDetails: object({
    status: _enum(["available", "unavailable"]),
    method: billingPaymentMethodSchema.nullable(),
    billingName: string().nullable(),
    billingEmail: string().nullable()
  }),
  invoices: object({
    status: _enum(["available", "unavailable"]),
    items: array(billingInvoiceSchema).max(10),
    hasMore: boolean()
  })
});
function getSubscriptionPayment(overview, subscriptionId) {
  const value = overview?.subscriptionPayment;
  return subscriptionId && value?.subscriptionId === subscriptionId && value.status === "available" ? value.payment : null;
}
function parseBillingRelationship(value) {
  return billingRelationshipSchema.nullish().parse(value);
}
function parseBillingOverview(value) {
  return billingOverviewSchema.parse(value);
}
const SUBSCRIPTION_UPGRADE_STATES = ["payment_required", "payment_processing", "payment_failed", "paid_fulfilling", "fulfilled"];
const SUBSCRIPTION_UPGRADE_FAILURE_CODES = ["authentication_required", "card_declined", "expired_card", "incorrect_card_details", "insufficient_funds", "payment_limit_exceeded", "generic_decline", "invoice_uncollectible", "invoice_voided", "invoice_superseded", "payment_canceled", "processing_error", "unknown"];
const SAFE_CODE = /^[a-z0-9_]{1,64}$/u;
function normalizeStripeDeclineCode(value) {
  return typeof value === "string" && SAFE_CODE.test(value) ? value : null;
}
function isSubscriptionUpgradeState(value) {
  return typeof value === "string" && SUBSCRIPTION_UPGRADE_STATES.includes(value);
}
function isSubscriptionUpgradeFailureCode(value) {
  return typeof value === "string" && SUBSCRIPTION_UPGRADE_FAILURE_CODES.includes(value);
}
function isSubscriptionUpgradeSettled(state) {
  return state === "fulfilled" || state === "payment_failed";
}
function getSubscriptionUpgradePollDelayMs(state, elapsedMs) {
  switch (state) {
    case "paid_fulfilling":
      if (elapsedMs < 2e4) return 1500;
      if (elapsedMs < 3 * 6e4) return 5e3;
      return 3e4;
    case "payment_processing":
      if (elapsedMs < 2 * 6e4) return 4e3;
      if (elapsedMs < 15 * 6e4) return 15e3;
      return 6e4;
    case "payment_required":
      return 15e3;
    default:
      return null;
  }
}
function optionalString(value) {
  return typeof value === "string" ? value : null;
}
function parseSubscriptionUpgradeStatus(value) {
  if (!value || typeof value !== "object") return null;
  const v = value;
  if (!isSubscriptionUpgradeState(v.state)) return null;
  return {
    amountCents: typeof v.amountCents === "number" && Number.isFinite(v.amountCents) ? v.amountCents : null,
    currency: optionalString(v.currency),
    billingInterval: optionalString(v.billingInterval),
    actionRequired: v.actionRequired === true,
    actionUrl: optionalString(v.actionUrl),
    billingAttemptId: optionalString(v.billingAttemptId),
    creditsDelta: typeof v.creditsDelta === "number" && Number.isFinite(v.creditsDelta) ? v.creditsDelta : null,
    declineCode: normalizeStripeDeclineCode(v.declineCode),
    failureCode: isSubscriptionUpgradeFailureCode(v.failureCode) ? v.failureCode : null,
    fulfillmentCompletedAt: optionalString(v.fulfillmentCompletedAt),
    invoiceId: optionalString(v.invoiceId),
    invoiceStatus: optionalString(v.invoiceStatus),
    newPlanName: optionalString(v.newPlanName),
    newPlanSku: optionalString(v.newPlanSku),
    paymentConfirmedAt: optionalString(v.paymentConfirmedAt),
    paymentIntentId: optionalString(v.paymentIntentId),
    paymentIntentStatus: optionalString(v.paymentIntentStatus),
    paymentMethodType: optionalString(v.paymentMethodType),
    retryable: v.retryable === true,
    state: v.state
  };
}
function subscriptionUpgradeAnalyticsProperties(status) {
  return {
    action_required: status.actionRequired,
    ...status.billingAttemptId ? {
      billing_attempt_id: status.billingAttemptId
    } : {},
    ...status.declineCode ? {
      decline_code: status.declineCode
    } : {},
    ...status.failureCode ? {
      failure_code: status.failureCode
    } : {},
    ...status.invoiceId ? {
      invoice_id: status.invoiceId
    } : {},
    ...status.invoiceStatus ? {
      invoice_status: status.invoiceStatus
    } : {},
    ...status.newPlanSku ? {
      new_plan_sku: status.newPlanSku
    } : {},
    ...status.paymentIntentId ? {
      payment_intent_id: status.paymentIntentId
    } : {},
    ...status.paymentIntentStatus ? {
      payment_intent_status: status.paymentIntentStatus
    } : {},
    ...status.paymentMethodType ? {
      payment_method_type: status.paymentMethodType
    } : {},
    retryable: status.retryable,
    upgrade_state: status.state
  };
}
const identities = /* @__PURE__ */ new WeakMap();
function bindUpgradeStatusIdentity(status) {
  if (!identities.has(status)) recordVerifiedUpgradeStatus(status, captureUpgradeStatusIdentity());
}
function captureUpgradeStatusIdentity() {
  const userId = getDesktopAuthUserId();
  return userId ? {
    authVersion: getDesktopAuthVersion(),
    userId
  } : null;
}
function isCurrentUpgradeStatus(status) {
  const identity = identities.get(status);
  return !!identity && identity.userId === getDesktopAuthUserId() && identity.authVersion === getDesktopAuthVersion();
}
function recordVerifiedUpgradeStatus(status, identity) {
  if (status && identity) identities.set(status, identity);
  return status;
}
function isOverdueSubscription(status) {
  return status === "past_due" || status === "unpaid";
}
const CREDIT_BALANCE_NETWORK_RETRY = {
  delaysMs: [1e3, 2e3],
  maxRetries: 2
};
function isActiveSubscription(subscription, now = Date.now()) {
  if (!subscription || subscription.status !== "active") return false;
  if (!subscription.currentPeriodEnd) return true;
  const periodEndMs = getSubscriptionPeriodEnd(subscription);
  return periodEndMs !== null && periodEndMs > now;
}
function getSubscriptionPeriodEnd(subscription) {
  if (!subscription?.currentPeriodEnd) return null;
  const periodEnd = new Date(subscription.currentPeriodEnd).getTime();
  return Number.isFinite(periodEnd) ? convertNumberToMilliseconds(periodEnd) : null;
}
function cancelSubscription(feedback, subscriptionId) {
  invalidateSubscriptionCache();
  return fetchApi("api/payment/subscription/cancel-renewals", {
    body: JSON.stringify({
      feedback,
      subscriptionId
    }),
    method: "POST"
  });
}
function getRenewalPayment() {
  return fetchApi("api/payment/subscription/renewal-payment");
}
function retryRenewalPayment(subscriptionId, invoiceId) {
  return fetchApi("api/payment/subscription/renewal-payment/retry", {
    body: JSON.stringify({
      attemptId: crypto.randomUUID(),
      invoiceId,
      subscriptionId
    }),
    method: "POST"
  });
}
async function changeSubscription(newPlanSku, currentPlanId, quoteState, prorationDate, quotedAt, attribution, replacesInvoiceId, upgradeRedirectToken) {
  invalidateSubscriptionCache();
  const statusIdentity = captureUpgradeStatusIdentity();
  const {
    cancelUrl,
    successUrl
  } = getCheckoutReturnUrls(checkoutReturnParams("subscription_change", attribution, {
    planSku: newPlanSku
  }));
  const result = await fetchApi("api/payment/subscription/change", {
    body: JSON.stringify({
      cancelUrl,
      ...getPaymentRuntimeSourceBody(),
      ...attribution,
      currentPlanId,
      newPlanSku,
      prorationDate,
      quoteState,
      quotedAt,
      replacesInvoiceId,
      upgradeRedirectToken,
      successUrl
    }),
    method: "POST"
  });
  return {
    ...result,
    upgrade: recordVerifiedUpgradeStatus(result.success ? parseSubscriptionUpgradeStatus(result.upgrade) : null, statusIdentity)
  };
}
async function getSubscriptionUpgradeStatus(invoiceId) {
  const query = invoiceId ? `?invoiceId=${encodeURIComponent(invoiceId)}` : "";
  const statusIdentity = captureUpgradeStatusIdentity();
  const result = await fetchApi(`api/payment/subscription/upgrade-status${query}`);
  return recordVerifiedUpgradeStatus(result.success ? parseSubscriptionUpgradeStatus(result.upgrade) : null, statusIdentity);
}
function openUpgradeActionUrl(url) {
  return openCheckoutUrl(url);
}
function createAlipayCheckout(planSku, attribution) {
  return createWalletCheckout(planSku, "api/payment/checkout/alipay", attribution);
}
function createCheckout(planSku, projectId, attribution) {
  const {
    cancelUrl,
    successUrl
  } = getCheckoutReturnUrls(checkoutReturnParams("subscription_checkout", attribution, {
    planSku,
    projectId
  }));
  return fetchApi(attribution?.replacesRenewal ? "api/payment/checkout/renewal-replacement" : "api/payment/checkout", {
    body: JSON.stringify({
      cancelUrl,
      ...getPaymentRuntimeSourceBody(),
      ...attribution,
      planSku,
      successUrl
    }),
    method: "POST"
  });
}
function createCreditPackCheckout(packSku, projectId, attribution) {
  const {
    cancelUrl,
    successUrl
  } = getCheckoutReturnUrls(checkoutReturnParams("credit_pack_checkout", attribution, {
    projectId
  }));
  return fetchApi("api/payment/checkout/credit-pack", {
    body: JSON.stringify({
      cancelUrl,
      ...getPaymentRuntimeSourceBody(),
      ...attribution,
      packSku,
      successUrl
    }),
    method: "POST"
  });
}
function createMonthlyAlipayCheckout(planSku, attribution) {
  return createWalletCheckout(planSku, "api/payment/checkout/monthly-alipay", attribution);
}
function createPortalSession() {
  return fetchApi("api/payment/portal", {
    // The backend supplies its HTTPS frontend return; app:// is not a provider return URL.
    body: JSON.stringify({}),
    method: "POST"
  });
}
async function getBillingOverview(options) {
  const userId = getDesktopAuthUserId();
  const authVersion = getDesktopAuthVersion();
  const response = await fetchApi("api/payment/billing-overview", options);
  if (userId !== getDesktopAuthUserId() || authVersion !== getDesktopAuthVersion()) {
    throw new DOMException("Billing account changed", "AbortError");
  }
  return parseBillingOverview(response);
}
function createYearlyCardCheckout(planSku, attribution) {
  const {
    cancelUrl,
    successUrl
  } = getCheckoutReturnUrls(checkoutReturnParams("subscription_checkout", attribution, {
    planSku
  }));
  return fetchApi(attribution?.replacesRenewal ? "api/payment/checkout/renewal-replacement/yearly-card" : "api/payment/checkout/yearly-card", {
    body: JSON.stringify({
      cancelUrl,
      ...getPaymentRuntimeSourceBody(),
      ...attribution,
      planSku,
      successUrl
    }),
    method: "POST"
  });
}
function getCredits(options) {
  return fetchApi("api/payment/credits", options ? {
    signal: options.signal
  } : void 0, CREDIT_BALANCE_NETWORK_RETRY);
}
function getCreditGrants(options) {
  return fetchApi("api/payment/credits/grants", void 0);
}
function getCreditTransactionDaySummary(limit = 50, offset = 0) {
  return fetchApi(`api/payment/credits/transactions/day-summary?limit=${limit}&offset=${offset}`);
}
function getCreditTransactionDetails(limit = 50, offset = 0) {
  return fetchApi(`api/payment/credits/transactions/detail?limit=${limit}&offset=${offset}`);
}
function getCreditTransactionTypeSummary(period) {
  return fetchApi(`api/payment/credits/transactions/type-summary?period=${period}`);
}
function getFeatures(options) {
  return fetchApi("api/payment/features", options);
}
function getPlans(all, locale) {
  const query = new URLSearchParams();
  if (all) query.set("all", "true");
  if (locale) query.set("locale", locale);
  return fetchApi(`api/payment/${locale ? "pricing" : "plans"}${query.size ? `?${query.toString()}` : ""}`);
}
function createWalletCheckout(planSku, path, attribution) {
  const {
    cancelUrl,
    successUrl
  } = getCheckoutReturnUrls(checkoutReturnParams("subscription_checkout", attribution, {
    planSku
  }));
  return fetchApi(attribution?.replacesRenewal ? path.replace("/checkout", "/checkout/renewal-replacement") : path, {
    body: JSON.stringify({
      cancelUrl,
      ...getPaymentRuntimeSourceBody(),
      ...attribution,
      planSku,
      successUrl
    }),
    method: "POST"
  });
}
function getPaymentRuntimeSourceBody() {
  return getChatcutRuntimeSourceSuperProperties();
}
const SUBSCRIPTION_CACHE_TTL_MS = convertNumberToMilliseconds(6e4);
let subscriptionGeneration = 0;
let pendingSubscription = null;
let subscriptionCache = null;
function getSubscription(options) {
  if (options?.signal) return fetchSubscriptionSnapshot(options);
  const identity = `${getDesktopAuthUserId() ?? ""}:${getDesktopAuthVersion()}`;
  const nowMs = convertNumberToMilliseconds(Date.now());
  const cachedPeriodEnd = getSubscriptionPeriodEnd(subscriptionCache?.value.subscription);
  if (subscriptionCache && subscriptionCache.identity === identity && subtract(nowMs, subscriptionCache.fetchedAtMs) < SUBSCRIPTION_CACHE_TTL_MS && (cachedPeriodEnd === null || cachedPeriodEnd > nowMs)) {
    return Promise.resolve(subscriptionCache.value);
  }
  if (pendingSubscription?.identity === identity && pendingSubscription.generation === subscriptionGeneration) return pendingSubscription.promise;
  const generation = subscriptionGeneration;
  const promise = fetchSubscriptionSnapshot().then((value) => {
    if (value.success && generation === subscriptionGeneration && identity === `${getDesktopAuthUserId() ?? ""}:${getDesktopAuthVersion()}`) {
      subscriptionCache = {
        fetchedAtMs: convertNumberToMilliseconds(Date.now()),
        identity,
        value
      };
    }
    return value;
  }).finally(() => {
    if (pendingSubscription?.promise === promise) pendingSubscription = null;
  });
  pendingSubscription = {
    generation,
    identity,
    promise
  };
  return promise;
}
function invalidateSubscriptionCache() {
  subscriptionCache = null;
  subscriptionGeneration++;
}
function isEligibilityError(error) {
  return error instanceof ApiError && error.status === 403 && (error.code === "SUBSCRIPTION_REQUIRED" || error.code === "SUBSCRIBER_NOT_ELIGIBLE");
}
function isFeatureGatedError(error) {
  return error instanceof Error && "status" in error && error.status === 403 && error.code === "FEATURE_NOT_INCLUDED";
}
function isInsufficientCreditsError(error) {
  return error instanceof Error && "status" in error && error.status === 402 && error.code === "INSUFFICIENT_CREDITS";
}
function isProjectOwnerInsufficientCreditsError(error) {
  return error instanceof Error && "status" in error && error.status === 402 && error.code === "PROJECT_OWNER_INSUFFICIENT_CREDITS";
}
function previewSubscriptionChange(newPlanSku) {
  return fetchApi("api/payment/subscription/preview-change", {
    body: JSON.stringify({
      newPlanSku,
      returnUrl: getCheckoutReturnUrls(checkoutReturnParams("subscription_change")).successUrl
    }),
    method: "POST"
  });
}
function upgradeConfirmationUrl(token) {
  const url = new URL("api/payment/subscription/redirect", getBackendUrl());
  url.hash = token;
  return url.href;
}
function resumeSubscription() {
  invalidateSubscriptionCache();
  return fetchApi("api/payment/subscription/resume", {
    method: "POST"
  });
}
function checkoutReturnParams(billingFlow, attribution, params = {}) {
  return {
    ...params,
    billing_attempt_id: attribution?.billingAttemptId,
    billing_flow: billingFlow
  };
}
async function fetchSubscriptionSnapshot(options) {
  options?.signal?.throwIfAborted();
  return fetchApi("api/payment/subscription", options ? {
    signal: options.signal
  } : void 0).then((value) => {
    options?.signal?.throwIfAborted();
    const billingRelationship = parseBillingRelationship(value.billingRelationship);
    const snapshot = {
      ...value,
      ...billingRelationship === void 0 ? {} : {
        billingRelationship
      }
    };
    const periodEnd = getSubscriptionPeriodEnd(value.subscription);
    return value.subscription && !isOverdueSubscription(value.subscription.status) && periodEnd !== null && periodEnd <= convertNumberToMilliseconds(Date.now()) ? {
      ...snapshot,
      subscription: null
    } : snapshot;
  });
}
const paymentApi = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  ApiError,
  cancelSubscription,
  changeSubscription,
  createAlipayCheckout,
  createCheckout,
  createCreditPackCheckout,
  createMonthlyAlipayCheckout,
  createPortalSession,
  createYearlyCardCheckout,
  getBillingOverview,
  getCreditGrants,
  getCreditTransactionDaySummary,
  getCreditTransactionDetails,
  getCreditTransactionTypeSummary,
  getCredits,
  getFeatures,
  getPlans,
  getRenewalPayment,
  getSubscription,
  getSubscriptionPeriodEnd,
  getSubscriptionUpgradeStatus,
  invalidateSubscriptionCache,
  isActiveSubscription,
  isEligibilityError,
  isFeatureGatedError,
  isInsufficientCreditsError,
  isProjectOwnerInsufficientCreditsError,
  openUpgradeActionUrl,
  previewSubscriptionChange,
  resumeSubscription,
  retryRenewalPayment,
  upgradeConfirmationUrl
}, Symbol.toStringTag, { value: "Module" }));
export {
  getSubscriptionUpgradeStatus as A,
  isSubscriptionUpgradeSettled as B,
  getSubscriptionUpgradePollDelayMs as C,
  getCreditTransactionDaySummary as D,
  getCreditTransactionDetails as E,
  parseBillingRelationship as F,
  getBillingOverview as G,
  getCreditGrants as H,
  getCreditTransactionTypeSummary as I,
  createPortalSession as J,
  getSubscriptionPayment as K,
  retryRenewalPayment as L,
  cancelSubscription as M,
  paymentApi as N,
  SUBSCRIPTION_UPGRADE_FAILURE_CODES as S,
  isInsufficientCreditsError as a,
  isFeatureGatedError as b,
  isProjectOwnerInsufficientCreditsError as c,
  isOverdueSubscription as d,
  isCurrentUpgradeStatus as e,
  getFeatures as f,
  getPlans as g,
  invalidateSubscriptionCache as h,
  isActiveSubscription as i,
  getSubscription as j,
  getCredits as k,
  bindUpgradeStatusIdentity as l,
  getRenewalPayment as m,
  getSubscriptionPeriodEnd as n,
  createYearlyCardCheckout as o,
  createCheckout as p,
  createMonthlyAlipayCheckout as q,
  createAlipayCheckout as r,
  changeSubscription as s,
  subscriptionUpgradeAnalyticsProperties as t,
  openUpgradeActionUrl as u,
  previewSubscriptionChange as v,
  upgradeConfirmationUrl as w,
  resumeSubscription as x,
  createCreditPackCheckout as y,
  isEligibilityError as z
};
