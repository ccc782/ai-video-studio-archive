import { randomUUID } from "node:crypto";
import { app, session, BrowserWindow, ipcMain } from "electron";
import { c as createTokenStore, r as resolveDesktopRuntimeProfile, e as extractErrorDetails } from "./telemetry-sink-CDZW6C-f.js";
import { S as SCREENPLAY_PDF_TIMEOUT_MS } from "./screenplay-pdf-U1rtoYAW.js";
import { r as resolveFeatureAccess } from "./feature-access-XeQejWiK.js";
import { join } from "node:path";
import { l as logMainTelemetry } from "./main-telemetry-logger-BcFjHpl0.js";
const IPC_CHANNEL = {
  screenplay: {
    printPDF: "chatcut:screenplay:print-pdf"
  },
  luts: {
    directory: "chatcut:luts:directory",
    refresh: "chatcut:luts:refresh",
    add: "chatcut:luts:add",
    ensure: "chatcut:luts:ensure",
    list: "chatcut:luts:list",
    remove: "chatcut:luts:remove",
    changed: "chatcut:luts:changed"
  },
  generationGuard: {
    cancelled: "agent:generation-guard-cancelled",
    queued: "agent:generation-guard-queued",
    replay: "agent:generation-guard-replay",
    reply: "agent:generation-guard-reply",
    request: "agent:generation-guard-request",
    shown: "agent:generation-guard-shown"
  },
  appShell: {
    getApplicationMenu: "chatcut:app-shell:get-application-menu",
    popupApplicationMenu: "chatcut:app-shell:popup-application-menu",
    applicationMenuChanged: "chatcut:app-shell:application-menu-changed",
    focusApplicationMenu: "chatcut:app-shell:focus-application-menu",
    setWindowMinimumContentWidth: "chatcut:app-shell:set-window-minimum-content-width",
    setWindowContent: "chatcut:app-shell:set-window-content",
    checkoutReturn: "chatcut:app-shell:checkout-return",
    openPricing: "chatcut:app-shell:open-pricing",
    closeWindow: "chatcut:app-shell:close-window",
    getAppVersion: "chatcut:app-shell:get-app-version",
    windowVisibilityChanged: "chatcut:app-shell:window-visibility-changed",
    windowVisibilityReady: "chatcut:app-shell:window-visibility-ready",
    getPreferredSystemLanguages: "chatcut:app-shell:get-preferred-system-languages",
    openCheckout: "chatcut:app-shell:open-checkout",
    newProject: "chatcut:app-shell:new-project",
    newProjectReady: "chatcut:app-shell:new-project-ready",
    openSettings: "chatcut:app-shell:open-settings",
    openSkill: "chatcut:app-shell:open-skill",
    prepareRendererGone: "chatcut:app-shell:prepare-renderer-gone",
    prepareRendererGoneReady: "chatcut:app-shell:prepare-renderer-gone-ready",
    prepareRendererGoneReply: "chatcut:app-shell:prepare-renderer-gone-reply",
    quit: "chatcut:app-shell:quit",
    reload: "chatcut:app-shell:reload",
    restart: "chatcut:app-shell:restart",
    requestReload: "chatcut:app-shell:request-reload",
    requestHistory: "chatcut:app-shell:request-history"
  },
  telemetry: {
    exportSlow: "chatcut:telemetry:export-slow",
    getSystemTelemetry: "chatcut:telemetry:get-system-telemetry",
    gpuProcessGone: "chatcut:telemetry:gpu-process-gone",
    log: "chatcut:telemetry:log",
    mainEntry: "chatcut:telemetry:main-entry",
    mainEntryInactive: "chatcut:telemetry:main-entry-inactive",
    mainEntryReady: "chatcut:telemetry:main-entry-ready",
    timelineMutationFailure: "chatcut:telemetry:timeline-mutation-failure",
    nativeHostFailure: "chatcut:telemetry:native-host-failure",
    fluxWarning: "chatcut:telemetry:flux-warning",
    playbackSessionFailure: "chatcut:telemetry:playback-session-failure",
    rendererLifecycle: "chatcut:telemetry:renderer-lifecycle"
  },
  installationHealth: {
    event: "chatcut:installation-health:event",
    getStatus: "chatcut:installation-health:get-status",
    openManualDownload: "chatcut:installation-health:open-manual-download",
    repair: "chatcut:installation-health:repair"
  },
  fonts: {
    refresh: "chatcut:fonts:refresh",
    directory: "chatcut:fonts:directory",
    list: "chatcut:fonts:list",
    remove: "chatcut:fonts:remove",
    listSystemFamilies: "chatcut:fonts:list-system-families",
    findUnavailableFamilies: "chatcut:fonts:find-unavailable-families",
    add: "chatcut:fonts:add",
    changed: "chatcut:fonts:changed"
  },
  audioProcessing: {
    scope: "chatcut:audio-processing:scope"
  },
  mediaPermissions: {
    getStatus: "chatcut:media-permissions:get-status",
    openSystemSettings: "chatcut:media-permissions:open-system-settings",
    requestAccess: "chatcut:media-permissions:request-access"
  },
  screenCapture: {
    getPermissionStatus: "chatcut:screen-capture:get-permission-status",
    openSystemSettings: "chatcut:screen-capture:open-system-settings",
    replySourceRequest: "chatcut:screen-capture:reply-source-request",
    sourceRequestExpired: "chatcut:screen-capture:source-request-expired",
    sourceRequest: "chatcut:screen-capture:source-request"
  }
};
const tokenStore = createTokenStore({
  filePath: () => join(app.getPath("userData"), "auth-token.json"),
  scope: () => {
    const profile = resolveDesktopRuntimeProfile({
      allowEnvironmentOverrides: !app.isPackaged || process.env.CHATCUT_DESKTOP_ALLOW_RUNTIME_OVERRIDES === "1"
    });
    return { backendOrigin: profile.backendOrigin, profileId: profile.id };
  }
});
const {
  loadToken,
  loadAuthTokens,
  loadRenewableSession,
  loadAuthIdentity
} = tokenStore;
const recordListeners = /* @__PURE__ */ new Set();
function subscribeAuthRecordChange(listener) {
  recordListeners.add(listener);
  return () => {
    recordListeners.delete(listener);
  };
}
function notifyRecordChange() {
  for (const listener of recordListeners) {
    try {
      listener();
    } catch {
    }
  }
}
const identityListeners = /* @__PURE__ */ new Set();
function subscribeAuthIdentityChange(listener) {
  identityListeners.add(listener);
  return () => {
    identityListeners.delete(listener);
  };
}
function notifyIdentityChange(previousIdentity) {
  const identity = loadAuthIdentity();
  if (identity === previousIdentity) return;
  for (const listener of identityListeners) {
    try {
      listener(identity, previousIdentity);
    } catch {
    }
  }
}
function saveToken(...args) {
  const previousIdentity = loadAuthIdentity();
  const result = tokenStore.saveToken(...args);
  notifyIdentityChange(previousIdentity);
  notifyRecordChange();
  return result;
}
function saveAuthTokens(...args) {
  const previousIdentity = loadAuthIdentity();
  const result = tokenStore.saveAuthTokens(...args);
  notifyIdentityChange(previousIdentity);
  notifyRecordChange();
  return result;
}
function saveAuthUser(...args) {
  const previousIdentity = loadAuthIdentity();
  const result = tokenStore.saveAuthUser(...args);
  notifyIdentityChange(previousIdentity);
  if (result) notifyRecordChange();
  return result;
}
function clearToken(...args) {
  const previousIdentity = loadAuthIdentity();
  const result = tokenStore.clearToken(...args);
  notifyIdentityChange(previousIdentity);
  notifyRecordChange();
  return result;
}
const authTokenStore = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  clearToken,
  loadAuthIdentity,
  loadAuthTokens,
  loadRenewableSession,
  loadToken,
  saveAuthTokens,
  saveAuthUser,
  saveToken,
  subscribeAuthIdentityChange,
  subscribeAuthRecordChange
}, Symbol.toStringTag, { value: "Module" }));
function canUseDesktopDevOnly(feature = "experimental") {
  const environment = {
    stage: "production",
    developmentBuild: false
  };
  if (resolveFeatureAccess(feature, { ...environment, email: void 0 }).available)
    return true;
  const user = (loadAuthTokens() ?? loadRenewableSession())?.user;
  return resolveFeatureAccess(feature, {
    ...environment,
    email: user?.email,
    emailVerified: user?.emailVerified
  }).available;
}
function assertDesktopDevOnly(feature = "experimental") {
  if (!canUseDesktopDevOnly(feature))
    throw new Error(
      "This feature is available to development environments and internal accounts only."
    );
}
const MAX_HTML_BYTES = 96 * 1024 * 1024;
const PRINT_CSP = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; script-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'";
const WAIT_FOR_FONTS = "Promise.all(Array.from(document.fonts, font => font.load())).then(() => document.fonts.ready).then(() => undefined)";
function printErrorDetails(error, html) {
  const redact = (text) => text.replaceAll(html, "[print document omitted]").replace(/\bdata:[^\s"'<>)]*/gi, "data:[print resource omitted]");
  const sanitize = (details) => ({
    name: details.name,
    message: redact(details.message),
    code: details.code,
    ...details.stack ? { stack: redact(details.stack) } : {},
    ...details.cause ? { cause: sanitize(details.cause) } : {}
  });
  return sanitize(extractErrorDetails(error));
}
function describePrintError(error) {
  return `${error.name ?? "Error"}: ${error.message}${error.code === void 0 ? "" : ` (code: ${error.code})`}${error.cause ? `; caused by ${describePrintError(error.cause)}` : ""}`;
}
function readRequest(value) {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid screenplay PDF request");
  }
  const { html, page } = value;
  if (typeof html !== "string" || html.length === 0 || Buffer.byteLength(html, "utf8") > MAX_HTML_BYTES) {
    throw new Error("Screenplay PDF HTML must be nonempty and at most 96 MiB");
  }
  if (!page || typeof page !== "object" || ![page.width, page.height].every(
    (dimension) => typeof dimension === "number" && Number.isFinite(dimension) && dimension >= 1 && dimension <= 30
  )) {
    throw new Error("Screenplay PDF page dimensions must be 1–30 inches");
  }
  return { html, page: { width: page.width, height: page.height } };
}
async function printScreenplayPDF(origin, value) {
  assertDesktopDevOnly();
  if (origin.isDestroyed()) {
    throw new Error("Screenplay PDF originating window is unavailable");
  }
  const owner = BrowserWindow.fromWebContents(origin);
  if (!owner || owner.isDestroyed()) {
    throw new Error("Screenplay PDF originating window is unavailable");
  }
  return printScreenplayDocument(value, { origin, owner });
}
async function printScreenplayDocument(value, context, signal) {
  signal?.throwIfAborted();
  const request = readRequest(value);
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PRINT_CSP}">${request.html}`;
  const correlationId = randomUUID();
  const documentURL = `https://screenplay-print.invalid/${correlationId}`;
  const printSession = session.fromPartition(
    `screenplay-pdf:${correlationId}`,
    {
      cache: false
    }
  );
  printSession.setUserAgent("ChatCut-Screenplay-PDF");
  const window = new BrowserWindow({
    parent: context?.owner,
    show: false,
    focusable: false,
    skipTaskbar: true,
    width: Math.ceil(request.page.width * 96),
    height: Math.ceil(request.page.height * 96),
    webPreferences: {
      session: printSession,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      nodeIntegrationInWorker: false,
      contextIsolation: true,
      webSecurity: true,
      webviewTag: false,
      backgroundThrottling: false
    }
  });
  let rejectCancelled = () => void 0;
  const cancelled = new Promise((_resolve, reject) => {
    rejectCancelled = reject;
  });
  const cancel = (message) => {
    rejectCancelled(new Error(message));
    if (!window.isDestroyed()) window.destroy();
  };
  const onOriginDestroyed = () => cancel("Screenplay PDF originating renderer was destroyed");
  const onAbort = () => {
    rejectCancelled(signal?.reason ?? new Error("Screenplay PDF cancelled"));
    if (!window.isDestroyed()) window.destroy();
  };
  const onPrintClosed = () => cancel("Screenplay PDF print window was closed");
  const onPrintRendererGone = (_event, details) => cancel(`Screenplay PDF print renderer exited (${details.reason})`);
  const preventNavigation = (event) => event.preventDefault();
  const onDownload = (event) => event.preventDefault();
  const timeout = setTimeout(
    () => cancel("Screenplay PDF printing timed out"),
    SCREENPLAY_PDF_TIMEOUT_MS
  );
  timeout.unref();
  let protocolRegistered = false;
  let stage = "serving the print document";
  let handlerEntered = false;
  let responseValidated = false;
  let protocolFailure;
  try {
    context?.origin.once("destroyed", onOriginDestroyed);
    signal?.addEventListener("abort", onAbort, { once: true });
    window.once("closed", onPrintClosed);
    window.webContents.once("render-process-gone", onPrintRendererGone);
    window.webContents.on("will-navigate", preventNavigation);
    window.webContents.on("will-frame-navigate", preventNavigation);
    window.webContents.on("will-redirect", preventNavigation);
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    printSession.setPermissionCheckHandler(() => false);
    printSession.setPermissionRequestHandler(
      (_contents, _permission, reply) => reply(false)
    );
    printSession.on("will-download", onDownload);
    printSession.webRequest.onBeforeRequest((details, reply) => {
      reply({
        cancel: details.url !== documentURL && !(details.resourceType === "font" && details.url.startsWith("data:"))
      });
    });
    printSession.protocol.handle("https", (protocolRequest) => {
      handlerEntered = true;
      try {
        const response = protocolRequest.url !== documentURL ? new Response(null, { status: 403 }) : new Response(html, {
          headers: {
            "Content-Type": "text/html;charset=utf-8",
            "Content-Security-Policy": PRINT_CSP
          }
        });
        if (!(response instanceof Response) || response.type === "error" || typeof response.status !== "number" || typeof response.statusText !== "string" || !(response.headers instanceof Headers) || response.bodyUsed || response.body !== null && (!(response.body instanceof ReadableStream) || response.body.locked)) {
          throw new TypeError("Invalid screenplay print protocol Response");
        }
        responseValidated = true;
        return response;
      } catch (error) {
        protocolFailure ??= { error };
        const safe = printErrorDetails(error, request.html);
        const adapterError = new Error(describePrintError(safe));
        adapterError.name = safe.name ?? "Error";
        throw adapterError;
      }
    });
    protocolRegistered = true;
    const print = async () => {
      signal?.throwIfAborted();
      if (context?.origin.isDestroyed()) {
        throw new Error("Screenplay PDF originating renderer was destroyed");
      }
      await window.loadURL(documentURL);
      stage = "waiting for fonts";
      await window.webContents.executeJavaScript(WAIT_FOR_FONTS);
      stage = "printing";
      const pdf2 = await window.webContents.printToPDF({
        pageSize: request.page,
        preferCSSPageSize: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        printBackground: true,
        displayHeaderFooter: false,
        generateTaggedPDF: true
      });
      if (pdf2.length === 0)
        throw new Error("Screenplay PDF printing was empty");
      return new Uint8Array(pdf2);
    };
    return await Promise.race([print(), cancelled]);
  } catch (error) {
    signal?.throwIfAborted();
    const details = printErrorDetails(error, request.html);
    const inner = protocolFailure ? printErrorDetails(protocolFailure.error, request.html) : void 0;
    const failure = new Error(
      `Screenplay PDF failed while ${stage} [${correlationId}]: ${describePrintError(details)}${inner ? `; print protocol cause: ${describePrintError(inner)}` : ""}`,
      { cause: error }
    );
    logMainTelemetry({
      eventName: "desktop.screenplay_pdf_failed",
      level: "error",
      fields: {
        operation: "screenplay.printPDF",
        outcome: "error",
        stage,
        correlationId,
        error: details,
        errorName: details.name,
        errorMessage: details.message,
        errorCode: details.code,
        ...inner ? { cause: inner } : {},
        electronVersion: process.versions.electron,
        chromiumVersion: process.versions.chrome,
        htmlBytes: Buffer.byteLength(html, "utf8"),
        pageWidth: request.page.width,
        pageHeight: request.page.height,
        handlerEntered,
        responseValidated
      }
    });
    throw failure;
  } finally {
    clearTimeout(timeout);
    context?.origin.removeListener("destroyed", onOriginDestroyed);
    signal?.removeEventListener("abort", onAbort);
    window.removeListener("closed", onPrintClosed);
    window.webContents.removeListener(
      "render-process-gone",
      onPrintRendererGone
    );
    if (!window.isDestroyed()) window.destroy();
    printSession.removeListener("will-download", onDownload);
    printSession.webRequest.onBeforeRequest(null);
    if (protocolRegistered) printSession.protocol.unhandle("https");
  }
}
function registerScreenplayPDFIpc() {
  ipcMain.handle(
    IPC_CHANNEL.screenplay.printPDF,
    (event, request) => printScreenplayPDF(event.sender, request)
  );
}
const pdf = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  printScreenplayDocument,
  printScreenplayPDF,
  registerScreenplayPDFIpc,
  renderScreenplayPdf: printScreenplayDocument
}, Symbol.toStringTag, { value: "Module" }));
export {
  IPC_CHANNEL as I,
  loadAuthIdentity as a,
  authTokenStore as b,
  canUseDesktopDevOnly as c,
  loadRenewableSession as d,
  assertDesktopDevOnly as e,
  subscribeAuthIdentityChange as f,
  clearToken as g,
  saveAuthTokens as h,
  loadToken as i,
  saveToken as j,
  saveAuthUser as k,
  loadAuthTokens as l,
  pdf as m,
  printScreenplayDocument as p,
  registerScreenplayPDFIpc as r,
  subscribeAuthRecordChange as s
};
