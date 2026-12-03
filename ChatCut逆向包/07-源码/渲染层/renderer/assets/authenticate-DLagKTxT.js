const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./altcha-BnAorQ-4.js","./index-B3mT3MQl.js","./index-DvCr_hJU.css"])))=>i.map(i=>d[i]);
import { f as createLucideIcon, g as convertNumberToMilliseconds, s as subtract, r as reactExports, j as jsxRuntimeExports, h as fetchApi, k as getBackendUrl, e as useLingui, T as Tooltip, l as TooltipTrigger, i as i18n, m as TooltipContent, B as Button, L as LoaderCircle, n as cn, o as useEditorI18n, p as email, _ as __vitePreload, t as track, I as INSTANT_DELIVERY, q as prepareRendererGone, v as ingestAuth, w as flush, x as add, u as useNavigate, a as useSearchParams, y as subscribeDesktopAuthHandoff, z as getDesktopAuthHandoffState, A as Trans, C as signInDesktopWithSessionToken, D as resetDesktopAuthHandoffState, E as getDesktopBridge } from "./index-B3mT3MQl.js";
import { b as authClient, d as consumePendingUtm, e as useOptionalUser, s as shouldOfferAgentOnboarding, l as loadAgentOnboardingPresence } from "./agent-onboarding-state-D13nu59t.js";
import { A as ArrowLeft, l as localizeExternalUrl } from "./routing-BzS0upAP.js";
import { A as AuthShell } from "./links-oebO_N5l.js";
import { I as Input } from "./input-ChuHWlkp.js";
import { s as safeRedirect } from "./authenticate-safe-redirect-DiAJL3Mg.js";
import "./payment-api-C__9OIQe.js";
const __iconNode = [
  ["path", { d: "m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7", key: "132q7q" }],
  ["rect", { x: "2", y: "4", width: "20", height: "16", rx: "2", key: "izxlao" }]
];
const Mail = createLucideIcon("mail", __iconNode);
const RECENT_SIGNUP_WINDOW_MS = convertNumberToMilliseconds(3e5);
function isRecentlyCreated(user) {
  if (!user.createdAt) return false;
  const nowMs = convertNumberToMilliseconds(Date.now());
  const createdAt = new Date(user.createdAt).getTime();
  if (!Number.isFinite(createdAt)) return false;
  return subtract(nowMs, convertNumberToMilliseconds(createdAt)) < RECENT_SIGNUP_WINDOW_MS;
}
const STORAGE_KEY = "chatcut.auth.attempt";
const LAST_AUTH_METHOD_STORAGE_KEY = "chatcut.auth.last-method.v1";
const STORAGE_BACKUP_PREFIX = "chatcut.auth.attempt.backup:";
const STORAGE_MAX_AGE_MS = 10 * 60 * 1e3;
const AUTH_BACKUP_PARAM = "chatcut_auth_backup";
const PRIMARY_TARGET = {
  area: "session",
  key: STORAGE_KEY
};
function authEventName(intent) {
  return intent === "signup" ? "register.editor" : "login.editor";
}
function clearAuthAttempt() {
  removeStoredAttempt(PRIMARY_TARGET);
  sweepExpiredBackups();
}
function newAuthAttemptId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `auth-${Date.now()}`;
}
function readLastAuthMethod() {
  try {
    const method = localStorage.getItem(LAST_AUTH_METHOD_STORAGE_KEY);
    return method === "email_otp" || method === "google" ? method : null;
  } catch {
    return null;
  }
}
function rememberCompletedAuthMethod(method) {
  try {
    localStorage.setItem(LAST_AUTH_METHOD_STORAGE_KEY, method);
  } catch {
  }
}
function readAuthAttempt(backupNonce) {
  const primary = readValidAttemptFromTarget(PRIMARY_TARGET);
  if (primary) return primary;
  return null;
}
function withAuthBackupNonce(url, attemptId) {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set(AUTH_BACKUP_PARAM, attemptId);
    return parsed.toString();
  } catch {
    return url;
  }
}
function writeAuthAttempt(attempt) {
  const persistedAttempt = {
    ...attempt,
    createdAt: attempt.createdAt ?? Date.now()
  };
  const serialized = JSON.stringify(persistedAttempt);
  writeStoredAttempt(PRIMARY_TARGET, serialized);
  if (attempt.method === "google") {
    writeStoredAttempt(backupTarget(persistedAttempt.attemptId), serialized);
    sweepExpiredBackups();
  }
}
function backupTarget(attemptId) {
  return {
    area: "local",
    key: `${STORAGE_BACKUP_PREFIX}${attemptId}`
  };
}
function getStorage(area) {
  return area === "session" ? sessionStorage : localStorage;
}
function readValidAttemptFromTarget(target) {
  let raw;
  try {
    raw = getStorage(target.area).getItem(target.key);
  } catch {
    return null;
  }
  if (!raw) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    removeStoredAttempt(target);
    return null;
  }
  if (!isAuthAttempt(parsed)) {
    removeStoredAttempt(target);
    return null;
  }
  if (isExpiredAttempt(parsed)) {
    removeStoredAttempt(target);
    return null;
  }
  return parsed;
}
function removeStoredAttempt(target) {
  try {
    getStorage(target.area).removeItem(target.key);
  } catch {
  }
}
function sweepExpiredBackups() {
  let store;
  try {
    store = localStorage;
  } catch {
    return;
  }
  const staleKeys = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith(STORAGE_BACKUP_PREFIX)) continue;
    if (isExpiredBackup(store.getItem(key))) staleKeys.push(key);
  }
  for (const key of staleKeys) {
    try {
      store.removeItem(key);
    } catch {
    }
  }
}
function isExpiredBackup(raw) {
  if (!raw) return true;
  try {
    const parsed = JSON.parse(raw);
    if (!isAuthAttempt(parsed)) return true;
    return isExpiredAttempt(parsed);
  } catch {
    return true;
  }
}
function isExpiredAttempt(attempt) {
  return typeof attempt.createdAt === "number" && Date.now() - attempt.createdAt > STORAGE_MAX_AGE_MS;
}
function writeStoredAttempt(target, serialized) {
  try {
    getStorage(target.area).setItem(target.key, serialized);
  } catch {
  }
}
function isAuthAttempt(value) {
  if (!value || typeof value !== "object") return false;
  const record = value;
  return typeof record.attemptId === "string" && (record.createdAt === void 0 || typeof record.createdAt === "number") && (record.intent === "login" || record.intent === "signup") && (record.method === "email_otp" || record.method === "google") && (record.stage === "oauth_redirect" || record.stage === "otp_send" || record.stage === "otp_verify" || record.stage === "session_established");
}
function Slider({
  activeIndex,
  className,
  panels
}) {
  const panelRefs = reactExports.useRef([]);
  const [height, setHeight] = reactExports.useState(void 0);
  reactExports.useEffect(() => {
    const active = panelRefs.current[activeIndex];
    if (!active) return;
    const measure = () => setHeight(active.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(active);
    return () => observer.disconnect();
  }, [activeIndex]);
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: `relative overflow-hidden ${className ?? ""}`, style: {
    height
  }, children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "flex transition-transform duration-300 ease-in-out", style: {
    transform: `translateX(-${activeIndex * 100}%)`
  }, children: panels.map((panel, i) => /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "w-full shrink-0 self-start p-2", inert: i !== activeIndex || void 0, ref: (el) => {
    panelRefs.current[i] = el;
  }, children: panel }, i)) }) });
}
function buildAuthCallbackUrl(params) {
  const callbackUrl = new URL("/", params.origin);
  return callbackUrl.toString();
}
var __assign = function() {
  __assign = Object.assign || function __assign2(t) {
    for (var s, i = 1, n = arguments.length; i < n; i++) {
      s = arguments[i];
      for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p)) t[p] = s[p];
    }
    return t;
  };
  return __assign.apply(this, arguments);
};
function __awaiter(thisArg, _arguments, P, generator) {
  function adopt(value) {
    return value instanceof P ? value : new P(function(resolve) {
      resolve(value);
    });
  }
  return new (P || (P = Promise))(function(resolve, reject) {
    function fulfilled(value) {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    }
    function rejected(value) {
      try {
        step(generator["throw"](value));
      } catch (e) {
        reject(e);
      }
    }
    function step(result) {
      result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
    }
    step((generator = generator.apply(thisArg, _arguments || [])).next());
  });
}
function __generator(thisArg, body) {
  var _ = { label: 0, sent: function() {
    if (t[0] & 1) throw t[1];
    return t[1];
  }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
  return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() {
    return this;
  }), g;
  function verb(n) {
    return function(v) {
      return step([n, v]);
    };
  }
  function step(op) {
    if (f) throw new TypeError("Generator is already executing.");
    while (g && (g = 0, op[0] && (_ = 0)), _) try {
      if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
      if (y = 0, t) op = [op[0] & 2, t.value];
      switch (op[0]) {
        case 0:
        case 1:
          t = op;
          break;
        case 4:
          _.label++;
          return { value: op[1], done: false };
        case 5:
          _.label++;
          y = op[1];
          op = [0];
          continue;
        case 7:
          op = _.ops.pop();
          _.trys.pop();
          continue;
        default:
          if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) {
            _ = 0;
            continue;
          }
          if (op[0] === 3 && (!t || op[1] > t[0] && op[1] < t[3])) {
            _.label = op[1];
            break;
          }
          if (op[0] === 6 && _.label < t[1]) {
            _.label = t[1];
            t = op;
            break;
          }
          if (t && _.label < t[2]) {
            _.label = t[2];
            _.ops.push(op);
            break;
          }
          if (t[2]) _.ops.pop();
          _.trys.pop();
          continue;
      }
      op = body.call(thisArg, _);
    } catch (e) {
      op = [6, e];
      y = 0;
    } finally {
      f = t = 0;
    }
    if (op[0] & 5) throw op[1];
    return { value: op[0] ? op[1] : void 0, done: true };
  }
}
function __spreadArray(to, from, pack) {
  if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
    if (ar || !(i in from)) {
      if (!ar) ar = Array.prototype.slice.call(from, 0, i);
      ar[i] = from[i];
    }
  }
  return to.concat(ar || Array.prototype.slice.call(from));
}
typeof SuppressedError === "function" ? SuppressedError : function(error, suppressed, message) {
  var e = new Error(message);
  return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
};
var version = "4.6.2";
function wait(durationMs, resolveWith) {
  return new Promise(function(resolve) {
    return setTimeout(resolve, durationMs, resolveWith);
  });
}
function releaseEventLoop() {
  return new Promise(function(resolve) {
    var channel = new MessageChannel();
    channel.port1.onmessage = function() {
      return resolve();
    };
    channel.port2.postMessage(null);
  });
}
function requestIdleCallbackIfAvailable(fallbackTimeout, deadlineTimeout) {
  if (deadlineTimeout === void 0) {
    deadlineTimeout = Infinity;
  }
  var requestIdleCallback = window.requestIdleCallback;
  if (requestIdleCallback) {
    return new Promise(function(resolve) {
      return requestIdleCallback.call(window, function() {
        return resolve();
      }, { timeout: deadlineTimeout });
    });
  } else {
    return wait(Math.min(fallbackTimeout, deadlineTimeout));
  }
}
function isPromise(value) {
  return !!value && typeof value.then === "function";
}
function awaitIfAsync(action, callback) {
  try {
    var returnedValue = action();
    if (isPromise(returnedValue)) {
      returnedValue.then(function(result) {
        return callback(true, result);
      }, function(error) {
        return callback(false, error);
      });
    } else {
      callback(true, returnedValue);
    }
  } catch (error) {
    callback(false, error);
  }
}
function mapWithBreaks(items, callback, loopReleaseInterval) {
  if (loopReleaseInterval === void 0) {
    loopReleaseInterval = 16;
  }
  return __awaiter(this, void 0, void 0, function() {
    var results, lastLoopReleaseTime, i, now;
    return __generator(this, function(_a) {
      switch (_a.label) {
        case 0:
          results = Array(items.length);
          lastLoopReleaseTime = Date.now();
          i = 0;
          _a.label = 1;
        case 1:
          if (!(i < items.length)) return [3, 4];
          results[i] = callback(items[i], i);
          now = Date.now();
          if (!(now >= lastLoopReleaseTime + loopReleaseInterval)) return [3, 3];
          lastLoopReleaseTime = now;
          return [4, releaseEventLoop()];
        case 2:
          _a.sent();
          _a.label = 3;
        case 3:
          ++i;
          return [3, 1];
        case 4:
          return [2, results];
      }
    });
  });
}
function suppressUnhandledRejectionWarning(promise) {
  promise.then(void 0, function() {
    return void 0;
  });
  return promise;
}
function includes(haystack, needle) {
  for (var i = 0, l = haystack.length; i < l; ++i) {
    if (haystack[i] === needle) {
      return true;
    }
  }
  return false;
}
function excludes(haystack, needle) {
  return !includes(haystack, needle);
}
function toInt(value) {
  return parseInt(value);
}
function toFloat(value) {
  return parseFloat(value);
}
function replaceNaN(value, replacement) {
  return typeof value === "number" && isNaN(value) ? replacement : value;
}
function countTruthy(values) {
  return values.reduce(function(sum, value) {
    return sum + (value ? 1 : 0);
  }, 0);
}
function round(value, base) {
  if (base === void 0) {
    base = 1;
  }
  if (Math.abs(base) >= 1) {
    return Math.round(value / base) * base;
  } else {
    var counterBase = 1 / base;
    return Math.round(value * counterBase) / counterBase;
  }
}
function parseSimpleCssSelector(selector) {
  var _a, _b;
  var errorMessage = "Unexpected syntax '".concat(selector, "'");
  var tagMatch = /^\s*([a-z-]*)(.*)$/i.exec(selector);
  var tag = tagMatch[1] || void 0;
  var attributes = {};
  var partsRegex = /([.:#][\w-]+|\[.+?\])/gi;
  var addAttribute = function(name, value) {
    attributes[name] = attributes[name] || [];
    attributes[name].push(value);
  };
  for (; ; ) {
    var match = partsRegex.exec(tagMatch[2]);
    if (!match) {
      break;
    }
    var part = match[0];
    switch (part[0]) {
      case ".":
        addAttribute("class", part.slice(1));
        break;
      case "#":
        addAttribute("id", part.slice(1));
        break;
      case "[": {
        var attributeMatch = /^\[([\w-]+)([~|^$*]?=("(.*?)"|([\w-]+)))?(\s+[is])?\]$/.exec(part);
        if (attributeMatch) {
          addAttribute(attributeMatch[1], (_b = (_a = attributeMatch[4]) !== null && _a !== void 0 ? _a : attributeMatch[5]) !== null && _b !== void 0 ? _b : "");
        } else {
          throw new Error(errorMessage);
        }
        break;
      }
      default:
        throw new Error(errorMessage);
    }
  }
  return [tag, attributes];
}
function getUTF8Bytes(input) {
  var result = new Uint8Array(input.length);
  for (var i = 0; i < input.length; i++) {
    var charCode = input.charCodeAt(i);
    if (charCode > 127) {
      return new TextEncoder().encode(input);
    }
    result[i] = charCode;
  }
  return result;
}
function x64Add(m, n) {
  var m0 = m[0] >>> 16, m1 = m[0] & 65535, m2 = m[1] >>> 16, m3 = m[1] & 65535;
  var n0 = n[0] >>> 16, n1 = n[0] & 65535, n2 = n[1] >>> 16, n3 = n[1] & 65535;
  var o0 = 0, o1 = 0, o2 = 0, o3 = 0;
  o3 += m3 + n3;
  o2 += o3 >>> 16;
  o3 &= 65535;
  o2 += m2 + n2;
  o1 += o2 >>> 16;
  o2 &= 65535;
  o1 += m1 + n1;
  o0 += o1 >>> 16;
  o1 &= 65535;
  o0 += m0 + n0;
  o0 &= 65535;
  m[0] = o0 << 16 | o1;
  m[1] = o2 << 16 | o3;
}
function x64Multiply(m, n) {
  var m0 = m[0] >>> 16, m1 = m[0] & 65535, m2 = m[1] >>> 16, m3 = m[1] & 65535;
  var n0 = n[0] >>> 16, n1 = n[0] & 65535, n2 = n[1] >>> 16, n3 = n[1] & 65535;
  var o0 = 0, o1 = 0, o2 = 0, o3 = 0;
  o3 += m3 * n3;
  o2 += o3 >>> 16;
  o3 &= 65535;
  o2 += m2 * n3;
  o1 += o2 >>> 16;
  o2 &= 65535;
  o2 += m3 * n2;
  o1 += o2 >>> 16;
  o2 &= 65535;
  o1 += m1 * n3;
  o0 += o1 >>> 16;
  o1 &= 65535;
  o1 += m2 * n2;
  o0 += o1 >>> 16;
  o1 &= 65535;
  o1 += m3 * n1;
  o0 += o1 >>> 16;
  o1 &= 65535;
  o0 += m0 * n3 + m1 * n2 + m2 * n1 + m3 * n0;
  o0 &= 65535;
  m[0] = o0 << 16 | o1;
  m[1] = o2 << 16 | o3;
}
function x64Rotl(m, bits) {
  var m0 = m[0];
  bits %= 64;
  if (bits === 32) {
    m[0] = m[1];
    m[1] = m0;
  } else if (bits < 32) {
    m[0] = m0 << bits | m[1] >>> 32 - bits;
    m[1] = m[1] << bits | m0 >>> 32 - bits;
  } else {
    bits -= 32;
    m[0] = m[1] << bits | m0 >>> 32 - bits;
    m[1] = m0 << bits | m[1] >>> 32 - bits;
  }
}
function x64LeftShift(m, bits) {
  bits %= 64;
  if (bits === 0) {
    return;
  } else if (bits < 32) {
    m[0] = m[1] >>> 32 - bits;
    m[1] = m[1] << bits;
  } else {
    m[0] = m[1] << bits - 32;
    m[1] = 0;
  }
}
function x64Xor(m, n) {
  m[0] ^= n[0];
  m[1] ^= n[1];
}
var F1 = [4283543511, 3981806797];
var F2 = [3301882366, 444984403];
function x64Fmix(h) {
  var shifted = [0, h[0] >>> 1];
  x64Xor(h, shifted);
  x64Multiply(h, F1);
  shifted[1] = h[0] >>> 1;
  x64Xor(h, shifted);
  x64Multiply(h, F2);
  shifted[1] = h[0] >>> 1;
  x64Xor(h, shifted);
}
var C1 = [2277735313, 289559509];
var C2 = [1291169091, 658871167];
var M$1 = [0, 5];
var N1 = [0, 1390208809];
var N2 = [0, 944331445];
function x64hash128(input, seed) {
  var key = getUTF8Bytes(input);
  seed = seed || 0;
  var length = [0, key.length];
  var remainder = length[1] % 16;
  var bytes = length[1] - remainder;
  var h1 = [0, seed];
  var h2 = [0, seed];
  var k1 = [0, 0];
  var k2 = [0, 0];
  var i;
  for (i = 0; i < bytes; i = i + 16) {
    k1[0] = key[i + 4] | key[i + 5] << 8 | key[i + 6] << 16 | key[i + 7] << 24;
    k1[1] = key[i] | key[i + 1] << 8 | key[i + 2] << 16 | key[i + 3] << 24;
    k2[0] = key[i + 12] | key[i + 13] << 8 | key[i + 14] << 16 | key[i + 15] << 24;
    k2[1] = key[i + 8] | key[i + 9] << 8 | key[i + 10] << 16 | key[i + 11] << 24;
    x64Multiply(k1, C1);
    x64Rotl(k1, 31);
    x64Multiply(k1, C2);
    x64Xor(h1, k1);
    x64Rotl(h1, 27);
    x64Add(h1, h2);
    x64Multiply(h1, M$1);
    x64Add(h1, N1);
    x64Multiply(k2, C2);
    x64Rotl(k2, 33);
    x64Multiply(k2, C1);
    x64Xor(h2, k2);
    x64Rotl(h2, 31);
    x64Add(h2, h1);
    x64Multiply(h2, M$1);
    x64Add(h2, N2);
  }
  k1[0] = 0;
  k1[1] = 0;
  k2[0] = 0;
  k2[1] = 0;
  var val = [0, 0];
  switch (remainder) {
    case 15:
      val[1] = key[i + 14];
      x64LeftShift(val, 48);
      x64Xor(k2, val);
    // fallthrough
    case 14:
      val[1] = key[i + 13];
      x64LeftShift(val, 40);
      x64Xor(k2, val);
    // fallthrough
    case 13:
      val[1] = key[i + 12];
      x64LeftShift(val, 32);
      x64Xor(k2, val);
    // fallthrough
    case 12:
      val[1] = key[i + 11];
      x64LeftShift(val, 24);
      x64Xor(k2, val);
    // fallthrough
    case 11:
      val[1] = key[i + 10];
      x64LeftShift(val, 16);
      x64Xor(k2, val);
    // fallthrough
    case 10:
      val[1] = key[i + 9];
      x64LeftShift(val, 8);
      x64Xor(k2, val);
    // fallthrough
    case 9:
      val[1] = key[i + 8];
      x64Xor(k2, val);
      x64Multiply(k2, C2);
      x64Rotl(k2, 33);
      x64Multiply(k2, C1);
      x64Xor(h2, k2);
    // fallthrough
    case 8:
      val[1] = key[i + 7];
      x64LeftShift(val, 56);
      x64Xor(k1, val);
    // fallthrough
    case 7:
      val[1] = key[i + 6];
      x64LeftShift(val, 48);
      x64Xor(k1, val);
    // fallthrough
    case 6:
      val[1] = key[i + 5];
      x64LeftShift(val, 40);
      x64Xor(k1, val);
    // fallthrough
    case 5:
      val[1] = key[i + 4];
      x64LeftShift(val, 32);
      x64Xor(k1, val);
    // fallthrough
    case 4:
      val[1] = key[i + 3];
      x64LeftShift(val, 24);
      x64Xor(k1, val);
    // fallthrough
    case 3:
      val[1] = key[i + 2];
      x64LeftShift(val, 16);
      x64Xor(k1, val);
    // fallthrough
    case 2:
      val[1] = key[i + 1];
      x64LeftShift(val, 8);
      x64Xor(k1, val);
    // fallthrough
    case 1:
      val[1] = key[i];
      x64Xor(k1, val);
      x64Multiply(k1, C1);
      x64Rotl(k1, 31);
      x64Multiply(k1, C2);
      x64Xor(h1, k1);
  }
  x64Xor(h1, length);
  x64Xor(h2, length);
  x64Add(h1, h2);
  x64Add(h2, h1);
  x64Fmix(h1);
  x64Fmix(h2);
  x64Add(h1, h2);
  x64Add(h2, h1);
  return ("00000000" + (h1[0] >>> 0).toString(16)).slice(-8) + ("00000000" + (h1[1] >>> 0).toString(16)).slice(-8) + ("00000000" + (h2[0] >>> 0).toString(16)).slice(-8) + ("00000000" + (h2[1] >>> 0).toString(16)).slice(-8);
}
function errorToObject(error) {
  var _a;
  return __assign({ name: error.name, message: error.message, stack: (_a = error.stack) === null || _a === void 0 ? void 0 : _a.split("\n") }, error);
}
function isFunctionNative(func) {
  return /^function\s.*?\{\s*\[native code]\s*}$/.test(String(func));
}
function isFinalResultLoaded(loadResult) {
  return typeof loadResult !== "function";
}
function loadSource(source, sourceOptions) {
  var sourceLoadPromise = suppressUnhandledRejectionWarning(new Promise(function(resolveLoad) {
    var loadStartTime = Date.now();
    awaitIfAsync(source.bind(null, sourceOptions), function() {
      var loadArgs = [];
      for (var _i = 0; _i < arguments.length; _i++) {
        loadArgs[_i] = arguments[_i];
      }
      var loadDuration = Date.now() - loadStartTime;
      if (!loadArgs[0]) {
        return resolveLoad(function() {
          return { error: loadArgs[1], duration: loadDuration };
        });
      }
      var loadResult = loadArgs[1];
      if (isFinalResultLoaded(loadResult)) {
        return resolveLoad(function() {
          return { value: loadResult, duration: loadDuration };
        });
      }
      resolveLoad(function() {
        return new Promise(function(resolveGet) {
          var getStartTime = Date.now();
          awaitIfAsync(loadResult, function() {
            var getArgs = [];
            for (var _i2 = 0; _i2 < arguments.length; _i2++) {
              getArgs[_i2] = arguments[_i2];
            }
            var duration = loadDuration + Date.now() - getStartTime;
            if (!getArgs[0]) {
              return resolveGet({ error: getArgs[1], duration });
            }
            resolveGet({ value: getArgs[1], duration });
          });
        });
      });
    });
  }));
  return function getComponent() {
    return sourceLoadPromise.then(function(finalizeSource) {
      return finalizeSource();
    });
  };
}
function loadSources(sources2, sourceOptions, excludeSources, loopReleaseInterval) {
  var includedSources = Object.keys(sources2).filter(function(sourceKey) {
    return excludes(excludeSources, sourceKey);
  });
  var sourceGettersPromise = suppressUnhandledRejectionWarning(mapWithBreaks(includedSources, function(sourceKey) {
    return loadSource(sources2[sourceKey], sourceOptions);
  }, loopReleaseInterval));
  return function getComponents() {
    return __awaiter(this, void 0, void 0, function() {
      var sourceGetters, componentPromises, componentArray, components, index2;
      return __generator(this, function(_a) {
        switch (_a.label) {
          case 0:
            return [4, sourceGettersPromise];
          case 1:
            sourceGetters = _a.sent();
            return [4, mapWithBreaks(sourceGetters, function(sourceGetter) {
              return suppressUnhandledRejectionWarning(sourceGetter());
            }, loopReleaseInterval)];
          case 2:
            componentPromises = _a.sent();
            return [
              4,
              Promise.all(componentPromises)
              // Keeping the component keys order the same as the source keys order
            ];
          case 3:
            componentArray = _a.sent();
            components = {};
            for (index2 = 0; index2 < includedSources.length; ++index2) {
              components[includedSources[index2]] = componentArray[index2];
            }
            return [2, components];
        }
      });
    });
  };
}
function isTrident() {
  var w = window;
  var n = navigator;
  return countTruthy([
    "MSCSSMatrix" in w,
    "msSetImmediate" in w,
    "msIndexedDB" in w,
    "msMaxTouchPoints" in n,
    "msPointerEnabled" in n
  ]) >= 4;
}
function isEdgeHTML() {
  var w = window;
  var n = navigator;
  return countTruthy(["msWriteProfilerMark" in w, "MSStream" in w, "msLaunchUri" in n, "msSaveBlob" in n]) >= 3 && !isTrident();
}
function isChromium() {
  var w = window;
  var n = navigator;
  return countTruthy([
    "webkitPersistentStorage" in n,
    "webkitTemporaryStorage" in n,
    (n.vendor || "").indexOf("Google") === 0,
    "webkitResolveLocalFileSystemURL" in w,
    "BatteryManager" in w,
    "webkitMediaStream" in w,
    "webkitSpeechGrammar" in w
  ]) >= 5;
}
function isWebKit() {
  var w = window;
  var n = navigator;
  return countTruthy([
    "ApplePayError" in w,
    "CSSPrimitiveValue" in w,
    "Counter" in w,
    n.vendor.indexOf("Apple") === 0,
    "RGBColor" in w,
    "WebKitMediaKeys" in w
  ]) >= 4;
}
function isDesktopWebKit() {
  var w = window;
  var HTMLElement = w.HTMLElement, Document = w.Document;
  return countTruthy([
    "safari" in w,
    !("ongestureend" in w),
    !("TouchEvent" in w),
    !("orientation" in w),
    HTMLElement && !("autocapitalize" in HTMLElement.prototype),
    Document && "pointerLockElement" in Document.prototype
  ]) >= 4;
}
function isSafariWebKit() {
  var w = window;
  return (
    // Filters-out Chrome, Yandex, DuckDuckGo (macOS and iOS), Edge
    isFunctionNative(w.print) && // Doesn't work in Safari < 15.4
    String(w.browser) === "[object WebPageNamespace]"
  );
}
function isGecko() {
  var _a, _b;
  var w = window;
  return countTruthy([
    "buildID" in navigator,
    "MozAppearance" in ((_b = (_a = document.documentElement) === null || _a === void 0 ? void 0 : _a.style) !== null && _b !== void 0 ? _b : {}),
    "onmozfullscreenchange" in w,
    "mozInnerScreenX" in w,
    "CSSMozDocumentRule" in w,
    "CanvasCaptureMediaStream" in w
  ]) >= 4;
}
function isChromium86OrNewer() {
  var w = window;
  return countTruthy([
    !("MediaSettingsRange" in w),
    "RTCEncodedAudioFrame" in w,
    "" + w.Intl === "[object Intl]",
    "" + w.Reflect === "[object Reflect]"
  ]) >= 3;
}
function isChromium122OrNewer() {
  var w = window;
  var URLPattern = w.URLPattern;
  return countTruthy([
    "union" in Set.prototype,
    "Iterator" in w,
    URLPattern && "hasRegExpGroups" in URLPattern.prototype,
    "RGB8" in WebGLRenderingContext.prototype
  ]) >= 3;
}
function isWebKit606OrNewer() {
  var w = window;
  return countTruthy([
    "DOMRectList" in w,
    "RTCPeerConnectionIceEvent" in w,
    "SVGGeometryElement" in w,
    "ontransitioncancel" in w
  ]) >= 3;
}
function isWebKit616OrNewer() {
  var w = window;
  var n = navigator;
  var CSS = w.CSS, HTMLButtonElement = w.HTMLButtonElement;
  return countTruthy([
    !("getStorageUpdates" in n),
    HTMLButtonElement && "popover" in HTMLButtonElement.prototype,
    "CSSCounterStyleRule" in w,
    CSS.supports("font-size-adjust: ex-height 0.5"),
    CSS.supports("text-transform: full-width")
  ]) >= 4;
}
function isIPad() {
  if (navigator.platform === "iPad") {
    return true;
  }
  var s = screen;
  var screenRatio = s.width / s.height;
  return countTruthy([
    // Since iOS 13. Doesn't work in Chrome on iPadOS <15, but works in desktop mode.
    "MediaSource" in window,
    // Since iOS 12. Doesn't work in Chrome on iPadOS.
    !!Element.prototype.webkitRequestFullscreen,
    // iPhone 4S that runs iOS 9 matches this, but it is not supported
    // Doesn't work in incognito mode of Safari ≥17 with split screen because of tracking prevention
    screenRatio > 0.65 && screenRatio < 1.53
  ]) >= 2;
}
function getFullscreenElement() {
  var d = document;
  return d.fullscreenElement || d.msFullscreenElement || d.mozFullScreenElement || d.webkitFullscreenElement || null;
}
function exitFullscreen() {
  var d = document;
  return (d.exitFullscreen || d.msExitFullscreen || d.mozCancelFullScreen || d.webkitExitFullscreen).call(d);
}
function isAndroid() {
  var isItChromium = isChromium();
  var isItGecko = isGecko();
  var w = window;
  var n = navigator;
  var c = "connection";
  if (isItChromium) {
    return countTruthy([
      !("SharedWorker" in w),
      // `typechange` is deprecated, but it's still present on Android (tested on Chrome Mobile 117)
      // Removal proposal https://bugs.chromium.org/p/chromium/issues/detail?id=699892
      // Note: this expression returns true on ChromeOS, so additional detectors are required to avoid false-positives
      n[c] && "ontypechange" in n[c],
      !("sinkId" in new Audio())
    ]) >= 2;
  } else if (isItGecko) {
    return countTruthy(["onorientationchange" in w, "orientation" in w, /android/i.test(n.appVersion)]) >= 2;
  } else {
    return false;
  }
}
function isSamsungInternet() {
  var n = navigator;
  var w = window;
  var audioPrototype = Audio.prototype;
  var visualViewport = w.visualViewport;
  return countTruthy([
    "srLatency" in audioPrototype,
    "srChannelCount" in audioPrototype,
    "devicePosture" in n,
    visualViewport && "segments" in visualViewport,
    "getTextInformation" in Image.prototype
    // Not available in Samsung Internet 21
  ]) >= 3;
}
function getAudioFingerprint() {
  if (doesBrowserPerformAntifingerprinting$1()) {
    return -4;
  }
  return getUnstableAudioFingerprint();
}
function getUnstableAudioFingerprint() {
  var w = window;
  var AudioContext2 = w.OfflineAudioContext || w.webkitOfflineAudioContext;
  if (!AudioContext2) {
    return -2;
  }
  if (doesBrowserSuspendAudioContext()) {
    return -1;
  }
  var hashFromIndex = 4500;
  var hashToIndex = 5e3;
  var context = new AudioContext2(1, hashToIndex, 44100);
  var oscillator = context.createOscillator();
  oscillator.type = "triangle";
  oscillator.frequency.value = 1e4;
  var compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -50;
  compressor.knee.value = 40;
  compressor.ratio.value = 12;
  compressor.attack.value = 0;
  compressor.release.value = 0.25;
  oscillator.connect(compressor);
  compressor.connect(context.destination);
  oscillator.start(0);
  var _a = startRenderingAudio(context), renderPromise = _a[0], finishRendering = _a[1];
  var fingerprintPromise = suppressUnhandledRejectionWarning(renderPromise.then(function(buffer) {
    return getHash(buffer.getChannelData(0).subarray(hashFromIndex));
  }, function(error) {
    if (error.name === "timeout" || error.name === "suspended") {
      return -3;
    }
    throw error;
  }));
  return function() {
    finishRendering();
    return fingerprintPromise;
  };
}
function doesBrowserSuspendAudioContext() {
  return isWebKit() && !isDesktopWebKit() && !isWebKit606OrNewer();
}
function doesBrowserPerformAntifingerprinting$1() {
  return (
    // Safari ≥17
    isWebKit() && isWebKit616OrNewer() && isSafariWebKit() || // Samsung Internet ≥26
    isChromium() && isSamsungInternet() && isChromium122OrNewer()
  );
}
function startRenderingAudio(context) {
  var renderTryMaxCount = 3;
  var renderRetryDelay = 500;
  var runningMaxAwaitTime = 500;
  var runningSufficientTime = 5e3;
  var finalize = function() {
    return void 0;
  };
  var resultPromise = new Promise(function(resolve, reject) {
    var isFinalized = false;
    var renderTryCount = 0;
    var startedRunningAt = 0;
    context.oncomplete = function(event) {
      return resolve(event.renderedBuffer);
    };
    var startRunningTimeout = function() {
      setTimeout(function() {
        return reject(makeInnerError(
          "timeout"
          /* InnerErrorName.Timeout */
        ));
      }, Math.min(runningMaxAwaitTime, startedRunningAt + runningSufficientTime - Date.now()));
    };
    var tryRender = function() {
      try {
        var renderingPromise = context.startRendering();
        if (isPromise(renderingPromise)) {
          suppressUnhandledRejectionWarning(renderingPromise);
        }
        switch (context.state) {
          case "running":
            startedRunningAt = Date.now();
            if (isFinalized) {
              startRunningTimeout();
            }
            break;
          // Sometimes the audio context doesn't start after calling `startRendering` (in addition to the cases where
          // audio context doesn't start at all). A known case is starting an audio context when the browser tab is in
          // background on iPhone. Retries usually help in this case.
          case "suspended":
            if (!document.hidden) {
              renderTryCount++;
            }
            if (isFinalized && renderTryCount >= renderTryMaxCount) {
              reject(makeInnerError(
                "suspended"
                /* InnerErrorName.Suspended */
              ));
            } else {
              setTimeout(tryRender, renderRetryDelay);
            }
            break;
        }
      } catch (error) {
        reject(error);
      }
    };
    tryRender();
    finalize = function() {
      if (!isFinalized) {
        isFinalized = true;
        if (startedRunningAt > 0) {
          startRunningTimeout();
        }
      }
    };
  });
  return [resultPromise, finalize];
}
function getHash(signal) {
  var hash = 0;
  for (var i = 0; i < signal.length; ++i) {
    hash += Math.abs(signal[i]);
  }
  return hash;
}
function makeInnerError(name) {
  var error = new Error(name);
  error.name = name;
  return error;
}
function withIframe(action, initialHtml, domPollInterval) {
  var _a, _b, _c;
  if (domPollInterval === void 0) {
    domPollInterval = 50;
  }
  return __awaiter(this, void 0, void 0, function() {
    var d, iframe;
    return __generator(this, function(_d) {
      switch (_d.label) {
        case 0:
          d = document;
          _d.label = 1;
        case 1:
          if (!!d.body) return [3, 3];
          return [4, wait(domPollInterval)];
        case 2:
          _d.sent();
          return [3, 1];
        case 3:
          iframe = d.createElement("iframe");
          _d.label = 4;
        case 4:
          _d.trys.push([4, , 10, 11]);
          return [4, new Promise(function(_resolve, _reject) {
            var isComplete = false;
            var resolve = function() {
              isComplete = true;
              _resolve();
            };
            var reject = function(error) {
              isComplete = true;
              _reject(error);
            };
            iframe.onload = resolve;
            iframe.onerror = reject;
            var style = iframe.style;
            style.setProperty("display", "block", "important");
            style.position = "absolute";
            style.top = "0";
            style.left = "0";
            style.visibility = "hidden";
            if (initialHtml && "srcdoc" in iframe) {
              iframe.srcdoc = initialHtml;
            } else {
              iframe.src = "about:blank";
            }
            d.body.appendChild(iframe);
            var checkReadyState = function() {
              var _a2, _b2;
              if (isComplete) {
                return;
              }
              if (((_b2 = (_a2 = iframe.contentWindow) === null || _a2 === void 0 ? void 0 : _a2.document) === null || _b2 === void 0 ? void 0 : _b2.readyState) === "complete") {
                resolve();
              } else {
                setTimeout(checkReadyState, 10);
              }
            };
            checkReadyState();
          })];
        case 5:
          _d.sent();
          _d.label = 6;
        case 6:
          if (!!((_b = (_a = iframe.contentWindow) === null || _a === void 0 ? void 0 : _a.document) === null || _b === void 0 ? void 0 : _b.body)) return [3, 8];
          return [4, wait(domPollInterval)];
        case 7:
          _d.sent();
          return [3, 6];
        case 8:
          return [4, action(iframe, iframe.contentWindow)];
        case 9:
          return [2, _d.sent()];
        case 10:
          (_c = iframe.parentNode) === null || _c === void 0 ? void 0 : _c.removeChild(iframe);
          return [
            7
            /*endfinally*/
          ];
        case 11:
          return [
            2
            /*return*/
          ];
      }
    });
  });
}
function selectorToElement(selector) {
  var _a = parseSimpleCssSelector(selector), tag = _a[0], attributes = _a[1];
  var element = document.createElement(tag !== null && tag !== void 0 ? tag : "div");
  for (var _i = 0, _b = Object.keys(attributes); _i < _b.length; _i++) {
    var name_1 = _b[_i];
    var value = attributes[name_1].join(" ");
    if (name_1 === "style") {
      addStyleString(element.style, value);
    } else {
      element.setAttribute(name_1, value);
    }
  }
  return element;
}
function addStyleString(style, source) {
  for (var _i = 0, _a = source.split(";"); _i < _a.length; _i++) {
    var property = _a[_i];
    var match = /^\s*([\w-]+)\s*:\s*(.+?)(\s*!([\w-]+))?\s*$/.exec(property);
    if (match) {
      var name_2 = match[1], value = match[2], priority = match[4];
      style.setProperty(name_2, value, priority || "");
    }
  }
}
function isAnyParentCrossOrigin() {
  var currentWindow = window;
  for (; ; ) {
    var parentWindow = currentWindow.parent;
    if (!parentWindow || parentWindow === currentWindow) {
      return false;
    }
    try {
      if (parentWindow.location.origin !== currentWindow.location.origin) {
        return true;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "SecurityError") {
        return true;
      }
      throw error;
    }
    currentWindow = parentWindow;
  }
}
var testString = "mmMwWLliI0O&1";
var textSize = "48px";
var baseFonts = ["monospace", "sans-serif", "serif"];
var fontList = [
  // This is android-specific font from "Roboto" family
  "sans-serif-thin",
  "ARNO PRO",
  "Agency FB",
  "Arabic Typesetting",
  "Arial Unicode MS",
  "AvantGarde Bk BT",
  "BankGothic Md BT",
  "Batang",
  "Bitstream Vera Sans Mono",
  "Calibri",
  "Century",
  "Century Gothic",
  "Clarendon",
  "EUROSTILE",
  "Franklin Gothic",
  "Futura Bk BT",
  "Futura Md BT",
  "GOTHAM",
  "Gill Sans",
  "HELV",
  "Haettenschweiler",
  "Helvetica Neue",
  "Humanst521 BT",
  "Leelawadee",
  "Letter Gothic",
  "Levenim MT",
  "Lucida Bright",
  "Lucida Sans",
  "Menlo",
  "MS Mincho",
  "MS Outlook",
  "MS Reference Specialty",
  "MS UI Gothic",
  "MT Extra",
  "MYRIAD PRO",
  "Marlett",
  "Meiryo UI",
  "Microsoft Uighur",
  "Minion Pro",
  "Monotype Corsiva",
  "PMingLiU",
  "Pristina",
  "SCRIPTINA",
  "Segoe UI Light",
  "Serifa",
  "SimHei",
  "Small Fonts",
  "Staccato222 BT",
  "TRAJAN PRO",
  "Univers CE 55 Medium",
  "Vrinda",
  "ZWAdobeF"
];
function getFonts() {
  var _this = this;
  return withIframe(function(_, _a) {
    var document2 = _a.document;
    return __awaiter(_this, void 0, void 0, function() {
      var holder, spansContainer, defaultWidth, defaultHeight, createSpan, createSpanWithFonts, initializeBaseFontsSpans, initializeFontsSpans, isFontAvailable, baseFontsSpans, fontsSpans, index2;
      return __generator(this, function(_b) {
        holder = document2.body;
        holder.style.fontSize = textSize;
        spansContainer = document2.createElement("div");
        spansContainer.style.setProperty("visibility", "hidden", "important");
        defaultWidth = {};
        defaultHeight = {};
        createSpan = function(fontFamily) {
          var span = document2.createElement("span");
          var style = span.style;
          style.position = "absolute";
          style.top = "0";
          style.left = "0";
          style.fontFamily = fontFamily;
          span.textContent = testString;
          spansContainer.appendChild(span);
          return span;
        };
        createSpanWithFonts = function(fontToDetect, baseFont) {
          return createSpan("'".concat(fontToDetect, "',").concat(baseFont));
        };
        initializeBaseFontsSpans = function() {
          return baseFonts.map(createSpan);
        };
        initializeFontsSpans = function() {
          var spans = {};
          var _loop_1 = function(font2) {
            spans[font2] = baseFonts.map(function(baseFont) {
              return createSpanWithFonts(font2, baseFont);
            });
          };
          for (var _i = 0, fontList_1 = fontList; _i < fontList_1.length; _i++) {
            var font = fontList_1[_i];
            _loop_1(font);
          }
          return spans;
        };
        isFontAvailable = function(fontSpans) {
          return baseFonts.some(function(baseFont, baseFontIndex) {
            return fontSpans[baseFontIndex].offsetWidth !== defaultWidth[baseFont] || fontSpans[baseFontIndex].offsetHeight !== defaultHeight[baseFont];
          });
        };
        baseFontsSpans = initializeBaseFontsSpans();
        fontsSpans = initializeFontsSpans();
        holder.appendChild(spansContainer);
        for (index2 = 0; index2 < baseFonts.length; index2++) {
          defaultWidth[baseFonts[index2]] = baseFontsSpans[index2].offsetWidth;
          defaultHeight[baseFonts[index2]] = baseFontsSpans[index2].offsetHeight;
        }
        return [2, fontList.filter(function(font) {
          return isFontAvailable(fontsSpans[font]);
        })];
      });
    });
  });
}
function getPlugins() {
  var rawPlugins = navigator.plugins;
  if (!rawPlugins) {
    return void 0;
  }
  var plugins = [];
  for (var i = 0; i < rawPlugins.length; ++i) {
    var plugin = rawPlugins[i];
    if (!plugin) {
      continue;
    }
    var mimeTypes = [];
    for (var j = 0; j < plugin.length; ++j) {
      var mimeType = plugin[j];
      mimeTypes.push({
        type: mimeType.type,
        suffixes: mimeType.suffixes
      });
    }
    plugins.push({
      name: plugin.name,
      description: plugin.description,
      mimeTypes
    });
  }
  return plugins;
}
function getCanvasFingerprint() {
  return getUnstableCanvasFingerprint(doesBrowserPerformAntifingerprinting());
}
function getUnstableCanvasFingerprint(skipImages) {
  var _a;
  var winding = false;
  var geometry;
  var text;
  var _b = makeCanvasContext(), canvas = _b[0], context = _b[1];
  if (!isSupported(canvas, context)) {
    geometry = text = "unsupported";
  } else {
    winding = doesSupportWinding(context);
    if (skipImages) {
      geometry = text = "skipped";
    } else {
      _a = renderImages(canvas, context), geometry = _a[0], text = _a[1];
    }
  }
  return { winding, geometry, text };
}
function makeCanvasContext() {
  var canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  return [canvas, canvas.getContext("2d")];
}
function isSupported(canvas, context) {
  return !!(context && canvas.toDataURL);
}
function doesSupportWinding(context) {
  context.rect(0, 0, 10, 10);
  context.rect(2, 2, 6, 6);
  return !context.isPointInPath(5, 5, "evenodd");
}
function renderImages(canvas, context) {
  renderTextImage(canvas, context);
  var textImage1 = canvasToString(canvas);
  var textImage2 = canvasToString(canvas);
  if (textImage1 !== textImage2) {
    return [
      "unstable",
      "unstable"
      /* ImageStatus.Unstable */
    ];
  }
  renderGeometryImage(canvas, context);
  var geometryImage = canvasToString(canvas);
  return [geometryImage, textImage1];
}
function renderTextImage(canvas, context) {
  canvas.width = 240;
  canvas.height = 60;
  context.textBaseline = "alphabetic";
  context.fillStyle = "#f60";
  context.fillRect(100, 1, 62, 20);
  context.fillStyle = "#069";
  context.font = '11pt "Times New Roman"';
  var printedText = "Cwm fjordbank gly ".concat(
    String.fromCharCode(55357, 56835)
    /* 😃 */
  );
  context.fillText(printedText, 2, 15);
  context.fillStyle = "rgba(102, 204, 0, 0.2)";
  context.font = "18pt Arial";
  context.fillText(printedText, 4, 45);
}
function renderGeometryImage(canvas, context) {
  canvas.width = 122;
  canvas.height = 110;
  context.globalCompositeOperation = "multiply";
  for (var _i = 0, _a = [
    ["#f2f", 40, 40],
    ["#2ff", 80, 40],
    ["#ff2", 60, 80]
  ]; _i < _a.length; _i++) {
    var _b = _a[_i], color = _b[0], x = _b[1], y = _b[2];
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, 40, 0, Math.PI * 2, true);
    context.closePath();
    context.fill();
  }
  context.fillStyle = "#f9c";
  context.arc(60, 60, 60, 0, Math.PI * 2, true);
  context.arc(60, 60, 20, 0, Math.PI * 2, true);
  context.fill("evenodd");
}
function canvasToString(canvas) {
  return canvas.toDataURL();
}
function doesBrowserPerformAntifingerprinting() {
  return isWebKit() && isWebKit616OrNewer() && isSafariWebKit();
}
function getTouchSupport() {
  var n = navigator;
  var maxTouchPoints = 0;
  var touchEvent;
  if (n.maxTouchPoints !== void 0) {
    maxTouchPoints = toInt(n.maxTouchPoints);
  } else if (n.msMaxTouchPoints !== void 0) {
    maxTouchPoints = n.msMaxTouchPoints;
  }
  try {
    document.createEvent("TouchEvent");
    touchEvent = true;
  } catch (_a) {
    touchEvent = false;
  }
  var touchStart = "ontouchstart" in window;
  return {
    maxTouchPoints,
    touchEvent,
    touchStart
  };
}
function getOsCpu() {
  return navigator.oscpu;
}
function getLanguages() {
  var n = navigator;
  var result = [];
  var language = n.language || n.userLanguage || n.browserLanguage || n.systemLanguage;
  if (language !== void 0) {
    result.push([language]);
  }
  if (Array.isArray(n.languages)) {
    if (!(isChromium() && isChromium86OrNewer())) {
      result.push(n.languages);
    }
  } else if (typeof n.languages === "string") {
    var languages = n.languages;
    if (languages) {
      result.push(languages.split(","));
    }
  }
  return result;
}
function getColorDepth() {
  return window.screen.colorDepth;
}
function getDeviceMemory() {
  return replaceNaN(toFloat(navigator.deviceMemory), void 0);
}
function getScreenResolution() {
  if (isWebKit() && isWebKit616OrNewer() && isSafariWebKit()) {
    return void 0;
  }
  return getUnstableScreenResolution();
}
function getUnstableScreenResolution() {
  var s = screen;
  var parseDimension = function(value) {
    return replaceNaN(toInt(value), null);
  };
  var dimensions = [parseDimension(s.width), parseDimension(s.height)];
  dimensions.sort().reverse();
  return dimensions;
}
var screenFrameCheckInterval = 2500;
var roundingPrecision = 10;
var screenFrameBackup;
var screenFrameSizeTimeoutId;
function watchScreenFrame() {
  if (screenFrameSizeTimeoutId !== void 0) {
    return;
  }
  var checkScreenFrame = function() {
    var frameSize = getCurrentScreenFrame();
    if (isFrameSizeNull(frameSize)) {
      screenFrameSizeTimeoutId = setTimeout(checkScreenFrame, screenFrameCheckInterval);
    } else {
      screenFrameBackup = frameSize;
      screenFrameSizeTimeoutId = void 0;
    }
  };
  checkScreenFrame();
}
function getUnstableScreenFrame() {
  var _this = this;
  watchScreenFrame();
  return function() {
    return __awaiter(_this, void 0, void 0, function() {
      var frameSize;
      return __generator(this, function(_a) {
        switch (_a.label) {
          case 0:
            frameSize = getCurrentScreenFrame();
            if (!isFrameSizeNull(frameSize)) return [3, 2];
            if (screenFrameBackup) {
              return [2, __spreadArray([], screenFrameBackup, true)];
            }
            if (!getFullscreenElement()) return [3, 2];
            return [4, exitFullscreen()];
          case 1:
            _a.sent();
            frameSize = getCurrentScreenFrame();
            _a.label = 2;
          case 2:
            if (!isFrameSizeNull(frameSize)) {
              screenFrameBackup = frameSize;
            }
            return [2, frameSize];
        }
      });
    });
  };
}
function getScreenFrame() {
  var _this = this;
  if (isWebKit() && isWebKit616OrNewer() && isSafariWebKit()) {
    return function() {
      return Promise.resolve(void 0);
    };
  }
  var screenFrameGetter = getUnstableScreenFrame();
  return function() {
    return __awaiter(_this, void 0, void 0, function() {
      var frameSize, processSize;
      return __generator(this, function(_a) {
        switch (_a.label) {
          case 0:
            return [4, screenFrameGetter()];
          case 1:
            frameSize = _a.sent();
            processSize = function(sideSize) {
              return sideSize === null ? null : round(sideSize, roundingPrecision);
            };
            return [2, [processSize(frameSize[0]), processSize(frameSize[1]), processSize(frameSize[2]), processSize(frameSize[3])]];
        }
      });
    });
  };
}
function getCurrentScreenFrame() {
  var s = screen;
  return [
    replaceNaN(toFloat(s.availTop), null),
    replaceNaN(toFloat(s.width) - toFloat(s.availWidth) - replaceNaN(toFloat(s.availLeft), 0), null),
    replaceNaN(toFloat(s.height) - toFloat(s.availHeight) - replaceNaN(toFloat(s.availTop), 0), null),
    replaceNaN(toFloat(s.availLeft), null)
  ];
}
function isFrameSizeNull(frameSize) {
  for (var i = 0; i < 4; ++i) {
    if (frameSize[i]) {
      return false;
    }
  }
  return true;
}
function getHardwareConcurrency() {
  return replaceNaN(toInt(navigator.hardwareConcurrency), void 0);
}
function getTimezone() {
  var _a;
  var DateTimeFormat = (_a = window.Intl) === null || _a === void 0 ? void 0 : _a.DateTimeFormat;
  if (DateTimeFormat) {
    var timezone = new DateTimeFormat().resolvedOptions().timeZone;
    if (timezone) {
      return timezone;
    }
  }
  var offset = -getTimezoneOffset();
  return "UTC".concat(offset >= 0 ? "+" : "").concat(offset);
}
function getTimezoneOffset() {
  var currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  return Math.max(
    // `getTimezoneOffset` returns a number as a string in some unidentified cases
    toFloat(new Date(currentYear, 0, 1).getTimezoneOffset()),
    toFloat(new Date(currentYear, 6, 1).getTimezoneOffset())
  );
}
function getSessionStorage() {
  try {
    return !!window.sessionStorage;
  } catch (error) {
    return true;
  }
}
function getLocalStorage() {
  try {
    return !!window.localStorage;
  } catch (e) {
    return true;
  }
}
function getIndexedDB() {
  if (isTrident() || isEdgeHTML()) {
    return void 0;
  }
  try {
    return !!window.indexedDB;
  } catch (e) {
    return true;
  }
}
function getOpenDatabase() {
  return !!window.openDatabase;
}
function getCpuClass() {
  return navigator.cpuClass;
}
function getPlatform() {
  var platform = navigator.platform;
  if (platform === "MacIntel") {
    if (isWebKit() && !isDesktopWebKit()) {
      return isIPad() ? "iPad" : "iPhone";
    }
  }
  return platform;
}
function getVendor() {
  return navigator.vendor || "";
}
function getVendorFlavors() {
  var flavors = [];
  for (var _i = 0, _a = [
    // Blink and some browsers on iOS
    "chrome",
    // Safari on macOS
    "safari",
    // Chrome on iOS (checked in 85 on 13 and 87 on 14)
    "__crWeb",
    "__gCrWeb",
    // Yandex Browser on iOS, macOS and Android (checked in 21.2 on iOS 14, macOS and Android)
    "yandex",
    // Yandex Browser on iOS (checked in 21.2 on 14)
    "__yb",
    "__ybro",
    // Firefox on iOS (checked in 32 on 14)
    "__firefox__",
    // Edge on iOS (checked in 46 on 14)
    "__edgeTrackingPreventionStatistics",
    "webkit",
    // Opera Touch on iOS (checked in 2.6 on 14)
    "oprt",
    // Samsung Internet on Android (checked in 11.1)
    "samsungAr",
    // UC Browser on Android (checked in 12.10 and 13.0)
    "ucweb",
    "UCShellJava",
    // Puffin on Android (checked in 9.0)
    "puffinDevice"
    // UC on iOS and Opera on Android have no specific global variables
    // Edge for Android isn't checked
  ]; _i < _a.length; _i++) {
    var key = _a[_i];
    var value = window[key];
    if (value && typeof value === "object") {
      flavors.push(key);
    }
  }
  return flavors.sort();
}
function areCookiesEnabled() {
  var d = document;
  try {
    d.cookie = "cookietest=1; SameSite=Strict;";
    var result = d.cookie.indexOf("cookietest=") !== -1;
    d.cookie = "cookietest=1; SameSite=Strict; expires=Thu, 01-Jan-1970 00:00:01 GMT";
    return result;
  } catch (e) {
    return false;
  }
}
function getFilters() {
  var fromB64 = atob;
  return {
    abpIndo: [
      "#Iklan-Melayang",
      "#Kolom-Iklan-728",
      "#SidebarIklan-wrapper",
      '[title="ALIENBOLA" i]',
      fromB64("I0JveC1CYW5uZXItYWRz")
    ],
    abpvn: [".quangcao", "#mobileCatfish", fromB64("LmNsb3NlLWFkcw=="), '[id^="bn_bottom_fixed_"]', "#pmadv"],
    adBlockFinland: [
      ".mainostila",
      fromB64("LnNwb25zb3JpdA=="),
      ".ylamainos",
      fromB64("YVtocmVmKj0iL2NsaWNrdGhyZ2guYXNwPyJd"),
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9hcHAucmVhZHBlYWsuY29tL2FkcyJd")
    ],
    adBlockPersian: [
      "#navbar_notice_50",
      ".kadr",
      'TABLE[width="140px"]',
      "#divAgahi",
      fromB64("YVtocmVmXj0iaHR0cDovL2cxLnYuZndtcm0ubmV0L2FkLyJd")
    ],
    adBlockWarningRemoval: [
      "#adblock-honeypot",
      ".adblocker-root",
      ".wp_adblock_detect",
      fromB64("LmhlYWRlci1ibG9ja2VkLWFk"),
      fromB64("I2FkX2Jsb2NrZXI=")
    ],
    adGuardAnnoyances: [
      ".hs-sosyal",
      "#cookieconsentdiv",
      'div[class^="app_gdpr"]',
      ".as-oil",
      '[data-cypress="soft-push-notification-modal"]'
    ],
    adGuardBase: [
      ".BetterJsPopOverlay",
      fromB64("I2FkXzMwMFgyNTA="),
      fromB64("I2Jhbm5lcmZsb2F0MjI="),
      fromB64("I2NhbXBhaWduLWJhbm5lcg=="),
      fromB64("I0FkLUNvbnRlbnQ=")
    ],
    adGuardChinese: [
      fromB64("LlppX2FkX2FfSA=="),
      fromB64("YVtocmVmKj0iLmh0aGJldDM0LmNvbSJd"),
      "#widget-quan",
      fromB64("YVtocmVmKj0iLzg0OTkyMDIwLnh5eiJd"),
      fromB64("YVtocmVmKj0iLjE5NTZobC5jb20vIl0=")
    ],
    adGuardFrench: [
      "#pavePub",
      fromB64("LmFkLWRlc2t0b3AtcmVjdGFuZ2xl"),
      ".mobile_adhesion",
      ".widgetadv",
      fromB64("LmFkc19iYW4=")
    ],
    adGuardGerman: ['aside[data-portal-id="leaderboard"]'],
    adGuardJapanese: [
      "#kauli_yad_1",
      fromB64("YVtocmVmXj0iaHR0cDovL2FkMi50cmFmZmljZ2F0ZS5uZXQvIl0="),
      fromB64("Ll9wb3BJbl9pbmZpbml0ZV9hZA=="),
      fromB64("LmFkZ29vZ2xl"),
      fromB64("Ll9faXNib29zdFJldHVybkFk")
    ],
    adGuardMobile: [
      fromB64("YW1wLWF1dG8tYWRz"),
      fromB64("LmFtcF9hZA=="),
      'amp-embed[type="24smi"]',
      "#mgid_iframe1",
      fromB64("I2FkX2ludmlld19hcmVh")
    ],
    adGuardRussian: [
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9hZC5sZXRtZWFkcy5jb20vIl0="),
      fromB64("LnJlY2xhbWE="),
      'div[id^="smi2adblock"]',
      fromB64("ZGl2W2lkXj0iQWRGb3hfYmFubmVyXyJd"),
      "#psyduckpockeball"
    ],
    adGuardSocial: [
      fromB64("YVtocmVmXj0iLy93d3cuc3R1bWJsZXVwb24uY29tL3N1Ym1pdD91cmw9Il0="),
      fromB64("YVtocmVmXj0iLy90ZWxlZ3JhbS5tZS9zaGFyZS91cmw/Il0="),
      ".etsy-tweet",
      "#inlineShare",
      ".popup-social"
    ],
    adGuardSpanishPortuguese: ["#barraPublicidade", "#Publicidade", "#publiEspecial", "#queTooltip", ".cnt-publi"],
    adGuardTrackingProtection: [
      "#qoo-counter",
      fromB64("YVtocmVmXj0iaHR0cDovL2NsaWNrLmhvdGxvZy5ydS8iXQ=="),
      fromB64("YVtocmVmXj0iaHR0cDovL2hpdGNvdW50ZXIucnUvdG9wL3N0YXQucGhwIl0="),
      fromB64("YVtocmVmXj0iaHR0cDovL3RvcC5tYWlsLnJ1L2p1bXAiXQ=="),
      "#top100counter"
    ],
    adGuardTurkish: [
      "#backkapat",
      fromB64("I3Jla2xhbWk="),
      fromB64("YVtocmVmXj0iaHR0cDovL2Fkc2Vydi5vbnRlay5jb20udHIvIl0="),
      fromB64("YVtocmVmXj0iaHR0cDovL2l6bGVuemkuY29tL2NhbXBhaWduLyJd"),
      fromB64("YVtocmVmXj0iaHR0cDovL3d3dy5pbnN0YWxsYWRzLm5ldC8iXQ==")
    ],
    bulgarian: [fromB64("dGQjZnJlZW5ldF90YWJsZV9hZHM="), "#ea_intext_div", ".lapni-pop-over", "#xenium_hot_offers"],
    easyList: [
      ".yb-floorad",
      fromB64("LndpZGdldF9wb19hZHNfd2lkZ2V0"),
      fromB64("LnRyYWZmaWNqdW5reS1hZA=="),
      ".textad_headline",
      fromB64("LnNwb25zb3JlZC10ZXh0LWxpbmtz")
    ],
    easyListChina: [
      fromB64("LmFwcGd1aWRlLXdyYXBbb25jbGljayo9ImJjZWJvcy5jb20iXQ=="),
      fromB64("LmZyb250cGFnZUFkdk0="),
      "#taotaole",
      "#aafoot.top_box",
      ".cfa_popup"
    ],
    easyListCookie: [
      ".ezmob-footer",
      ".cc-CookieWarning",
      "[data-cookie-number]",
      fromB64("LmF3LWNvb2tpZS1iYW5uZXI="),
      ".sygnal24-gdpr-modal-wrap"
    ],
    easyListCzechSlovak: [
      "#onlajny-stickers",
      fromB64("I3Jla2xhbW5pLWJveA=="),
      fromB64("LnJla2xhbWEtbWVnYWJvYXJk"),
      ".sklik",
      fromB64("W2lkXj0ic2tsaWtSZWtsYW1hIl0=")
    ],
    easyListDutch: [
      fromB64("I2FkdmVydGVudGll"),
      fromB64("I3ZpcEFkbWFya3RCYW5uZXJCbG9jaw=="),
      ".adstekst",
      fromB64("YVtocmVmXj0iaHR0cHM6Ly94bHR1YmUubmwvY2xpY2svIl0="),
      "#semilo-lrectangle"
    ],
    easyListGermany: [
      "#SSpotIMPopSlider",
      fromB64("LnNwb25zb3JsaW5rZ3J1ZW4="),
      fromB64("I3dlcmJ1bmdza3k="),
      fromB64("I3Jla2xhbWUtcmVjaHRzLW1pdHRl"),
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9iZDc0Mi5jb20vIl0=")
    ],
    easyListItaly: [
      fromB64("LmJveF9hZHZfYW5udW5jaQ=="),
      ".sb-box-pubbliredazionale",
      fromB64("YVtocmVmXj0iaHR0cDovL2FmZmlsaWF6aW9uaWFkcy5zbmFpLml0LyJd"),
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9hZHNlcnZlci5odG1sLml0LyJd"),
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9hZmZpbGlhemlvbmlhZHMuc25haS5pdC8iXQ==")
    ],
    easyListLithuania: [
      fromB64("LnJla2xhbW9zX3RhcnBhcw=="),
      fromB64("LnJla2xhbW9zX251b3JvZG9z"),
      fromB64("aW1nW2FsdD0iUmVrbGFtaW5pcyBza3lkZWxpcyJd"),
      fromB64("aW1nW2FsdD0iRGVkaWt1b3RpLmx0IHNlcnZlcmlhaSJd"),
      fromB64("aW1nW2FsdD0iSG9zdGluZ2FzIFNlcnZlcmlhaS5sdCJd")
    ],
    estonian: [fromB64("QVtocmVmKj0iaHR0cDovL3BheTRyZXN1bHRzMjQuZXUiXQ==")],
    fanboyAnnoyances: ["#ac-lre-player", ".navigate-to-top", "#subscribe_popup", ".newsletter_holder", "#back-top"],
    fanboyAntiFacebook: [".util-bar-module-firefly-visible"],
    fanboyEnhancedTrackers: [
      ".open.pushModal",
      "#issuem-leaky-paywall-articles-zero-remaining-nag",
      "#sovrn_container",
      'div[class$="-hide"][zoompage-fontsize][style="display: block;"]',
      ".BlockNag__Card"
    ],
    fanboySocial: ["#FollowUs", "#meteored_share", "#social_follow", ".article-sharer", ".community__social-desc"],
    frellwitSwedish: [
      fromB64("YVtocmVmKj0iY2FzaW5vcHJvLnNlIl1bdGFyZ2V0PSJfYmxhbmsiXQ=="),
      fromB64("YVtocmVmKj0iZG9rdG9yLXNlLm9uZWxpbmsubWUiXQ=="),
      "article.category-samarbete",
      fromB64("ZGl2LmhvbGlkQWRz"),
      "ul.adsmodern"
    ],
    greekAdBlock: [
      fromB64("QVtocmVmKj0iYWRtYW4ub3RlbmV0LmdyL2NsaWNrPyJd"),
      fromB64("QVtocmVmKj0iaHR0cDovL2F4aWFiYW5uZXJzLmV4b2R1cy5nci8iXQ=="),
      fromB64("QVtocmVmKj0iaHR0cDovL2ludGVyYWN0aXZlLmZvcnRobmV0LmdyL2NsaWNrPyJd"),
      "DIV.agores300",
      "TABLE.advright"
    ],
    hungarian: [
      "#cemp_doboz",
      ".optimonk-iframe-container",
      fromB64("LmFkX19tYWlu"),
      fromB64("W2NsYXNzKj0iR29vZ2xlQWRzIl0="),
      "#hirdetesek_box"
    ],
    iDontCareAboutCookies: [
      '.alert-info[data-block-track*="CookieNotice"]',
      ".ModuleTemplateCookieIndicator",
      ".o--cookies--container",
      "#cookies-policy-sticky",
      "#stickyCookieBar"
    ],
    icelandicAbp: [fromB64("QVtocmVmXj0iL2ZyYW1ld29yay9yZXNvdXJjZXMvZm9ybXMvYWRzLmFzcHgiXQ==")],
    latvian: [
      fromB64("YVtocmVmPSJodHRwOi8vd3d3LnNhbGlkemluaS5sdi8iXVtzdHlsZT0iZGlzcGxheTogYmxvY2s7IHdpZHRoOiAxMjBweDsgaGVpZ2h0OiA0MHB4OyBvdmVyZmxvdzogaGlkZGVuOyBwb3NpdGlvbjogcmVsYXRpdmU7Il0="),
      fromB64("YVtocmVmPSJodHRwOi8vd3d3LnNhbGlkemluaS5sdi8iXVtzdHlsZT0iZGlzcGxheTogYmxvY2s7IHdpZHRoOiA4OHB4OyBoZWlnaHQ6IDMxcHg7IG92ZXJmbG93OiBoaWRkZW47IHBvc2l0aW9uOiByZWxhdGl2ZTsiXQ==")
    ],
    listKr: [
      fromB64("YVtocmVmKj0iLy9hZC5wbGFuYnBsdXMuY28ua3IvIl0="),
      fromB64("I2xpdmVyZUFkV3JhcHBlcg=="),
      fromB64("YVtocmVmKj0iLy9hZHYuaW1hZHJlcC5jby5rci8iXQ=="),
      fromB64("aW5zLmZhc3R2aWV3LWFk"),
      ".revenue_unit_item.dable"
    ],
    listeAr: [
      fromB64("LmdlbWluaUxCMUFk"),
      ".right-and-left-sponsers",
      fromB64("YVtocmVmKj0iLmFmbGFtLmluZm8iXQ=="),
      fromB64("YVtocmVmKj0iYm9vcmFxLm9yZyJd"),
      fromB64("YVtocmVmKj0iZHViaXp6bGUuY29tL2FyLz91dG1fc291cmNlPSJd")
    ],
    listeFr: [
      fromB64("YVtocmVmXj0iaHR0cDovL3Byb21vLnZhZG9yLmNvbS8iXQ=="),
      fromB64("I2FkY29udGFpbmVyX3JlY2hlcmNoZQ=="),
      fromB64("YVtocmVmKj0id2Vib3JhbWEuZnIvZmNnaS1iaW4vIl0="),
      ".site-pub-interstitiel",
      'div[id^="crt-"][data-criteo-id]'
    ],
    officialPolish: [
      "#ceneo-placeholder-ceneo-12",
      fromB64("W2hyZWZePSJodHRwczovL2FmZi5zZW5kaHViLnBsLyJd"),
      fromB64("YVtocmVmXj0iaHR0cDovL2Fkdm1hbmFnZXIudGVjaGZ1bi5wbC9yZWRpcmVjdC8iXQ=="),
      fromB64("YVtocmVmXj0iaHR0cDovL3d3dy50cml6ZXIucGwvP3V0bV9zb3VyY2UiXQ=="),
      fromB64("ZGl2I3NrYXBpZWNfYWQ=")
    ],
    ro: [
      fromB64("YVtocmVmXj0iLy9hZmZ0cmsuYWx0ZXgucm8vQ291bnRlci9DbGljayJd"),
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9ibGFja2ZyaWRheXNhbGVzLnJvL3Ryay9zaG9wLyJd"),
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9ldmVudC4ycGVyZm9ybWFudC5jb20vZXZlbnRzL2NsaWNrIl0="),
      fromB64("YVtocmVmXj0iaHR0cHM6Ly9sLnByb2ZpdHNoYXJlLnJvLyJd"),
      'a[href^="/url/"]'
    ],
    ruAd: [
      fromB64("YVtocmVmKj0iLy9mZWJyYXJlLnJ1LyJd"),
      fromB64("YVtocmVmKj0iLy91dGltZy5ydS8iXQ=="),
      fromB64("YVtocmVmKj0iOi8vY2hpa2lkaWtpLnJ1Il0="),
      "#pgeldiz",
      ".yandex-rtb-block"
    ],
    thaiAds: [
      "a[href*=macau-uta-popup]",
      fromB64("I2Fkcy1nb29nbGUtbWlkZGxlX3JlY3RhbmdsZS1ncm91cA=="),
      fromB64("LmFkczMwMHM="),
      ".bumq",
      ".img-kosana"
    ],
    webAnnoyancesUltralist: [
      "#mod-social-share-2",
      "#social-tools",
      fromB64("LmN0cGwtZnVsbGJhbm5lcg=="),
      ".zergnet-recommend",
      ".yt.btn-link.btn-md.btn"
    ]
  };
}
function getDomBlockers(_a) {
  var _b = _a === void 0 ? {} : _a, debug = _b.debug;
  return __awaiter(this, void 0, void 0, function() {
    var filters, filterNames, allSelectors, blockedSelectors, activeBlockers;
    var _c;
    return __generator(this, function(_d) {
      switch (_d.label) {
        case 0:
          if (!isApplicable()) {
            return [2, void 0];
          }
          filters = getFilters();
          filterNames = Object.keys(filters);
          allSelectors = (_c = []).concat.apply(_c, filterNames.map(function(filterName) {
            return filters[filterName];
          }));
          return [4, getBlockedSelectors(allSelectors)];
        case 1:
          blockedSelectors = _d.sent();
          if (debug) {
            printDebug(filters, blockedSelectors);
          }
          activeBlockers = filterNames.filter(function(filterName) {
            var selectors = filters[filterName];
            var blockedCount = countTruthy(selectors.map(function(selector) {
              return blockedSelectors[selector];
            }));
            return blockedCount > selectors.length * 0.6;
          });
          activeBlockers.sort();
          return [2, activeBlockers];
      }
    });
  });
}
function isApplicable() {
  return isWebKit() || isAndroid();
}
function getBlockedSelectors(selectors) {
  var _a;
  return __awaiter(this, void 0, void 0, function() {
    var d, root, elements, blockedSelectors, i, element, holder, i;
    return __generator(this, function(_b) {
      switch (_b.label) {
        case 0:
          d = document;
          root = d.createElement("div");
          elements = new Array(selectors.length);
          blockedSelectors = {};
          forceShow(root);
          for (i = 0; i < selectors.length; ++i) {
            element = selectorToElement(selectors[i]);
            if (element.tagName === "DIALOG") {
              element.show();
            }
            holder = d.createElement("div");
            forceShow(holder);
            holder.appendChild(element);
            root.appendChild(holder);
            elements[i] = element;
          }
          _b.label = 1;
        case 1:
          if (!!d.body) return [3, 3];
          return [4, wait(50)];
        case 2:
          _b.sent();
          return [3, 1];
        case 3:
          d.body.appendChild(root);
          try {
            for (i = 0; i < selectors.length; ++i) {
              if (!elements[i].offsetParent) {
                blockedSelectors[selectors[i]] = true;
              }
            }
          } finally {
            (_a = root.parentNode) === null || _a === void 0 ? void 0 : _a.removeChild(root);
          }
          return [2, blockedSelectors];
      }
    });
  });
}
function forceShow(element) {
  element.style.setProperty("visibility", "hidden", "important");
  element.style.setProperty("display", "block", "important");
}
function printDebug(filters, blockedSelectors) {
  var message = "DOM blockers debug:\n```";
  for (var _i = 0, _a = Object.keys(filters); _i < _a.length; _i++) {
    var filterName = _a[_i];
    message += "\n".concat(filterName, ":");
    for (var _b = 0, _c = filters[filterName]; _b < _c.length; _b++) {
      var selector = _c[_b];
      message += "\n  ".concat(blockedSelectors[selector] ? "🚫" : "➡️", " ").concat(selector);
    }
  }
  console.log("".concat(message, "\n```"));
}
function getColorGamut() {
  for (var _i = 0, _a = ["rec2020", "p3", "srgb"]; _i < _a.length; _i++) {
    var gamut = _a[_i];
    if (matchMedia("(color-gamut: ".concat(gamut, ")")).matches) {
      return gamut;
    }
  }
  return void 0;
}
function areColorsInverted() {
  if (doesMatch$5("inverted")) {
    return true;
  }
  if (doesMatch$5("none")) {
    return false;
  }
  return void 0;
}
function doesMatch$5(value) {
  return matchMedia("(inverted-colors: ".concat(value, ")")).matches;
}
function areColorsForced() {
  if (doesMatch$4("active")) {
    return true;
  }
  if (doesMatch$4("none")) {
    return false;
  }
  return void 0;
}
function doesMatch$4(value) {
  return matchMedia("(forced-colors: ".concat(value, ")")).matches;
}
var maxValueToCheck = 100;
function getMonochromeDepth() {
  if (!matchMedia("(min-monochrome: 0)").matches) {
    return void 0;
  }
  for (var i = 0; i <= maxValueToCheck; ++i) {
    if (matchMedia("(max-monochrome: ".concat(i, ")")).matches) {
      return i;
    }
  }
  throw new Error("Too high value");
}
function getContrastPreference() {
  if (doesMatch$3("no-preference")) {
    return 0;
  }
  if (doesMatch$3("high") || doesMatch$3("more")) {
    return 1;
  }
  if (doesMatch$3("low") || doesMatch$3("less")) {
    return -1;
  }
  if (doesMatch$3("forced")) {
    return 10;
  }
  return void 0;
}
function doesMatch$3(value) {
  return matchMedia("(prefers-contrast: ".concat(value, ")")).matches;
}
function isMotionReduced() {
  if (doesMatch$2("reduce")) {
    return true;
  }
  if (doesMatch$2("no-preference")) {
    return false;
  }
  return void 0;
}
function doesMatch$2(value) {
  return matchMedia("(prefers-reduced-motion: ".concat(value, ")")).matches;
}
function isTransparencyReduced() {
  if (doesMatch$1("reduce")) {
    return true;
  }
  if (doesMatch$1("no-preference")) {
    return false;
  }
  return void 0;
}
function doesMatch$1(value) {
  return matchMedia("(prefers-reduced-transparency: ".concat(value, ")")).matches;
}
function isHDR() {
  if (doesMatch("high")) {
    return true;
  }
  if (doesMatch("standard")) {
    return false;
  }
  return void 0;
}
function doesMatch(value) {
  return matchMedia("(dynamic-range: ".concat(value, ")")).matches;
}
var M = Math;
var fallbackFn = function() {
  return 0;
};
function getMathFingerprint() {
  var acos = M.acos || fallbackFn;
  var acosh = M.acosh || fallbackFn;
  var asin = M.asin || fallbackFn;
  var asinh = M.asinh || fallbackFn;
  var atanh = M.atanh || fallbackFn;
  var atan = M.atan || fallbackFn;
  var sin = M.sin || fallbackFn;
  var sinh = M.sinh || fallbackFn;
  var cos = M.cos || fallbackFn;
  var cosh = M.cosh || fallbackFn;
  var tan = M.tan || fallbackFn;
  var tanh = M.tanh || fallbackFn;
  var exp = M.exp || fallbackFn;
  var expm1 = M.expm1 || fallbackFn;
  var log1p = M.log1p || fallbackFn;
  var powPI = function(value) {
    return M.pow(M.PI, value);
  };
  var acoshPf = function(value) {
    return M.log(value + M.sqrt(value * value - 1));
  };
  var asinhPf = function(value) {
    return M.log(value + M.sqrt(value * value + 1));
  };
  var atanhPf = function(value) {
    return M.log((1 + value) / (1 - value)) / 2;
  };
  var sinhPf = function(value) {
    return M.exp(value) - 1 / M.exp(value) / 2;
  };
  var coshPf = function(value) {
    return (M.exp(value) + 1 / M.exp(value)) / 2;
  };
  var expm1Pf = function(value) {
    return M.exp(value) - 1;
  };
  var tanhPf = function(value) {
    return (M.exp(2 * value) - 1) / (M.exp(2 * value) + 1);
  };
  var log1pPf = function(value) {
    return M.log(1 + value);
  };
  return {
    acos: acos(0.12312423423423424),
    acosh: acosh(1e308),
    acoshPf: acoshPf(1e154),
    asin: asin(0.12312423423423424),
    asinh: asinh(1),
    asinhPf: asinhPf(1),
    atanh: atanh(0.5),
    atanhPf: atanhPf(0.5),
    atan: atan(0.5),
    sin: sin(-1e300),
    sinh: sinh(1),
    sinhPf: sinhPf(1),
    cos: cos(10.000000000123),
    cosh: cosh(1),
    coshPf: coshPf(1),
    tan: tan(-1e300),
    tanh: tanh(1),
    tanhPf: tanhPf(1),
    exp: exp(1),
    expm1: expm1(1),
    expm1Pf: expm1Pf(1),
    log1p: log1p(10),
    log1pPf: log1pPf(10),
    powPI: powPI(-100)
  };
}
var defaultText = "mmMwWLliI0fiflO&1";
var presets = {
  /**
   * The default font. User can change it in desktop Chrome, desktop Firefox, IE 11,
   * Android Chrome (but only when the size is ≥ than the default) and Android Firefox.
   */
  default: [],
  /** OS font on macOS. User can change its size and weight. Applies after Safari restart. */
  apple: [{ font: "-apple-system-body" }],
  /** User can change it in desktop Chrome and desktop Firefox. */
  serif: [{ fontFamily: "serif" }],
  /** User can change it in desktop Chrome and desktop Firefox. */
  sans: [{ fontFamily: "sans-serif" }],
  /** User can change it in desktop Chrome and desktop Firefox. */
  mono: [{ fontFamily: "monospace" }],
  /**
   * Check the smallest allowed font size. User can change it in desktop Chrome, desktop Firefox and desktop Safari.
   * The height can be 0 in Chrome on a retina display.
   */
  min: [{ fontSize: "1px" }],
  /** Tells one OS from another in desktop Chrome. */
  system: [{ fontFamily: "system-ui" }]
};
function getFontPreferences() {
  return withNaturalFonts(function(document2, container) {
    var elements = {};
    var sizes = {};
    for (var _i = 0, _a = Object.keys(presets); _i < _a.length; _i++) {
      var key = _a[_i];
      var _b = presets[key], _c = _b[0], style = _c === void 0 ? {} : _c, _d = _b[1], text = _d === void 0 ? defaultText : _d;
      var element = document2.createElement("span");
      element.textContent = text;
      element.style.whiteSpace = "nowrap";
      for (var _e = 0, _f = Object.keys(style); _e < _f.length; _e++) {
        var name_1 = _f[_e];
        var value = style[name_1];
        if (value !== void 0) {
          element.style[name_1] = value;
        }
      }
      elements[key] = element;
      container.append(document2.createElement("br"), element);
    }
    for (var _g = 0, _h = Object.keys(presets); _g < _h.length; _g++) {
      var key = _h[_g];
      sizes[key] = elements[key].getBoundingClientRect().width;
    }
    return sizes;
  });
}
function withNaturalFonts(action, containerWidthPx) {
  if (containerWidthPx === void 0) {
    containerWidthPx = 4e3;
  }
  return withIframe(function(_, iframeWindow) {
    var iframeDocument = iframeWindow.document;
    var iframeBody = iframeDocument.body;
    var bodyStyle = iframeBody.style;
    bodyStyle.width = "".concat(containerWidthPx, "px");
    bodyStyle.webkitTextSizeAdjust = bodyStyle.textSizeAdjust = "none";
    if (isChromium()) {
      iframeBody.style.zoom = "".concat(1 / iframeWindow.devicePixelRatio);
    } else if (isWebKit()) {
      iframeBody.style.zoom = "reset";
    }
    var linesOfText = iframeDocument.createElement("div");
    linesOfText.textContent = __spreadArray([], Array(containerWidthPx / 20 << 0), true).map(function() {
      return "word";
    }).join(" ");
    iframeBody.appendChild(linesOfText);
    return action(iframeDocument, iframeBody);
  }, '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">');
}
function isPdfViewerEnabled() {
  return navigator.pdfViewerEnabled;
}
function getArchitecture() {
  var f = new Float32Array(1);
  var u8 = new Uint8Array(f.buffer);
  f[0] = Infinity;
  f[0] = f[0] - f[0];
  return u8[3];
}
function getApplePayState() {
  var ApplePaySession = window.ApplePaySession;
  if (typeof (ApplePaySession === null || ApplePaySession === void 0 ? void 0 : ApplePaySession.canMakePayments) !== "function") {
    return -1;
  }
  if (willPrintConsoleError()) {
    return -3;
  }
  try {
    return ApplePaySession.canMakePayments() ? 1 : 0;
  } catch (error) {
    return getStateFromError(error);
  }
}
var willPrintConsoleError = isAnyParentCrossOrigin;
function getStateFromError(error) {
  if (error instanceof Error && error.name === "InvalidAccessError" && /\bfrom\b.*\binsecure\b/i.test(error.message)) {
    return -2;
  }
  throw error;
}
function getPrivateClickMeasurement() {
  var _a;
  var link = document.createElement("a");
  var sourceId = (_a = link.attributionSourceId) !== null && _a !== void 0 ? _a : link.attributionsourceid;
  return sourceId === void 0 ? void 0 : String(sourceId);
}
var STATUS_NO_GL_CONTEXT = -1;
var STATUS_GET_PARAMETER_NOT_A_FUNCTION = -2;
var validContextParameters = /* @__PURE__ */ new Set([
  10752,
  2849,
  2884,
  2885,
  2886,
  2928,
  2929,
  2930,
  2931,
  2932,
  2960,
  2961,
  2962,
  2963,
  2964,
  2965,
  2966,
  2967,
  2968,
  2978,
  3024,
  3042,
  3088,
  3089,
  3106,
  3107,
  32773,
  32777,
  32777,
  32823,
  32824,
  32936,
  32937,
  32938,
  32939,
  32968,
  32969,
  32970,
  32971,
  3317,
  33170,
  3333,
  3379,
  3386,
  33901,
  33902,
  34016,
  34024,
  34076,
  3408,
  3410,
  3411,
  3412,
  3413,
  3414,
  3415,
  34467,
  34816,
  34817,
  34818,
  34819,
  34877,
  34921,
  34930,
  35660,
  35661,
  35724,
  35738,
  35739,
  36003,
  36004,
  36005,
  36347,
  36348,
  36349,
  37440,
  37441,
  37443,
  7936,
  7937,
  7938
  // SAMPLE_ALPHA_TO_COVERAGE (32926) and SAMPLE_COVERAGE (32928) are excluded because they trigger a console warning
  // in IE, Chrome ≤ 59 and Safari ≤ 13 and give no entropy.
]);
var validExtensionParams = /* @__PURE__ */ new Set([
  34047,
  35723,
  36063,
  34852,
  34853,
  34854,
  34229,
  36392,
  36795,
  38449
  // MAX_VIEWS_OVR
]);
var shaderTypes = ["FRAGMENT_SHADER", "VERTEX_SHADER"];
var precisionTypes = ["LOW_FLOAT", "MEDIUM_FLOAT", "HIGH_FLOAT", "LOW_INT", "MEDIUM_INT", "HIGH_INT"];
var rendererInfoExtensionName = "WEBGL_debug_renderer_info";
var polygonModeExtensionName = "WEBGL_polygon_mode";
function getWebGlBasics(_a) {
  var _b, _c, _d, _e, _f, _g;
  var cache = _a.cache;
  var gl = getWebGLContext(cache);
  if (!gl) {
    return STATUS_NO_GL_CONTEXT;
  }
  if (!isValidParameterGetter(gl)) {
    return STATUS_GET_PARAMETER_NOT_A_FUNCTION;
  }
  var debugExtension = shouldAvoidDebugRendererInfo() ? null : gl.getExtension(rendererInfoExtensionName);
  return {
    version: ((_b = gl.getParameter(gl.VERSION)) === null || _b === void 0 ? void 0 : _b.toString()) || "",
    vendor: ((_c = gl.getParameter(gl.VENDOR)) === null || _c === void 0 ? void 0 : _c.toString()) || "",
    vendorUnmasked: debugExtension ? (_d = gl.getParameter(debugExtension.UNMASKED_VENDOR_WEBGL)) === null || _d === void 0 ? void 0 : _d.toString() : "",
    renderer: ((_e = gl.getParameter(gl.RENDERER)) === null || _e === void 0 ? void 0 : _e.toString()) || "",
    rendererUnmasked: debugExtension ? (_f = gl.getParameter(debugExtension.UNMASKED_RENDERER_WEBGL)) === null || _f === void 0 ? void 0 : _f.toString() : "",
    shadingLanguageVersion: ((_g = gl.getParameter(gl.SHADING_LANGUAGE_VERSION)) === null || _g === void 0 ? void 0 : _g.toString()) || ""
  };
}
function getWebGlExtensions(_a) {
  var cache = _a.cache;
  var gl = getWebGLContext(cache);
  if (!gl) {
    return STATUS_NO_GL_CONTEXT;
  }
  if (!isValidParameterGetter(gl)) {
    return STATUS_GET_PARAMETER_NOT_A_FUNCTION;
  }
  var extensions = gl.getSupportedExtensions();
  var contextAttributes = gl.getContextAttributes();
  var unsupportedExtensions = [];
  var attributes = [];
  var parameters = [];
  var extensionParameters = [];
  var shaderPrecisions = [];
  if (contextAttributes) {
    for (var _i = 0, _b = Object.keys(contextAttributes); _i < _b.length; _i++) {
      var attributeName = _b[_i];
      attributes.push("".concat(attributeName, "=").concat(contextAttributes[attributeName]));
    }
  }
  var constants = getConstantsFromPrototype(gl);
  for (var _c = 0, constants_1 = constants; _c < constants_1.length; _c++) {
    var constant = constants_1[_c];
    var code = gl[constant];
    parameters.push("".concat(constant, "=").concat(code).concat(validContextParameters.has(code) ? "=".concat(gl.getParameter(code)) : ""));
  }
  if (extensions) {
    for (var _d = 0, extensions_1 = extensions; _d < extensions_1.length; _d++) {
      var name_1 = extensions_1[_d];
      if (name_1 === rendererInfoExtensionName && shouldAvoidDebugRendererInfo() || name_1 === polygonModeExtensionName && shouldAvoidPolygonModeExtensions()) {
        continue;
      }
      var extension = gl.getExtension(name_1);
      if (!extension) {
        unsupportedExtensions.push(name_1);
        continue;
      }
      for (var _e = 0, _f = getConstantsFromPrototype(extension); _e < _f.length; _e++) {
        var constant = _f[_e];
        var code = extension[constant];
        extensionParameters.push("".concat(constant, "=").concat(code).concat(validExtensionParams.has(code) ? "=".concat(gl.getParameter(code)) : ""));
      }
    }
  }
  for (var _g = 0, shaderTypes_1 = shaderTypes; _g < shaderTypes_1.length; _g++) {
    var shaderType = shaderTypes_1[_g];
    for (var _h = 0, precisionTypes_1 = precisionTypes; _h < precisionTypes_1.length; _h++) {
      var precisionType = precisionTypes_1[_h];
      var shaderPrecision = getShaderPrecision(gl, shaderType, precisionType);
      shaderPrecisions.push("".concat(shaderType, ".").concat(precisionType, "=").concat(shaderPrecision.join(",")));
    }
  }
  extensionParameters.sort();
  parameters.sort();
  return {
    contextAttributes: attributes,
    parameters,
    shaderPrecisions,
    extensions,
    extensionParameters,
    unsupportedExtensions
  };
}
function getWebGLContext(cache) {
  if (cache.webgl) {
    return cache.webgl.context;
  }
  var canvas = document.createElement("canvas");
  var context;
  canvas.addEventListener("webglCreateContextError", function() {
    return context = void 0;
  });
  for (var _i = 0, _a = ["webgl", "experimental-webgl"]; _i < _a.length; _i++) {
    var type = _a[_i];
    try {
      context = canvas.getContext(type);
    } catch (_b) {
    }
    if (context) {
      break;
    }
  }
  cache.webgl = { context };
  return context;
}
function getShaderPrecision(gl, shaderType, precisionType) {
  var shaderPrecision = gl.getShaderPrecisionFormat(gl[shaderType], gl[precisionType]);
  return shaderPrecision ? [shaderPrecision.rangeMin, shaderPrecision.rangeMax, shaderPrecision.precision] : [];
}
function getConstantsFromPrototype(obj) {
  var keys = Object.keys(obj.__proto__);
  return keys.filter(isConstantLike);
}
function isConstantLike(key) {
  return typeof key === "string" && !key.match(/[^A-Z0-9_x]/);
}
function shouldAvoidDebugRendererInfo() {
  return isGecko();
}
function shouldAvoidPolygonModeExtensions() {
  return isChromium() || isWebKit();
}
function isValidParameterGetter(gl) {
  return typeof gl.getParameter === "function";
}
function getAudioContextBaseLatency() {
  var isAllowedPlatform = isAndroid() || isWebKit();
  if (!isAllowedPlatform) {
    return -2;
  }
  if (!window.AudioContext) {
    return -1;
  }
  var latency = new AudioContext().baseLatency;
  if (latency === null || latency === void 0) {
    return -1;
  }
  if (!isFinite(latency)) {
    return -3;
  }
  return latency;
}
function getDateTimeLocale() {
  if (!window.Intl) {
    return -1;
  }
  var DateTimeFormat = window.Intl.DateTimeFormat;
  if (!DateTimeFormat) {
    return -2;
  }
  var locale = DateTimeFormat().resolvedOptions().locale;
  if (!locale && locale !== "") {
    return -3;
  }
  return locale;
}
var sources = {
  // READ FIRST:
  // See https://github.com/fingerprintjs/fingerprintjs/blob/master/contributing.md#how-to-add-an-entropy-source
  // to learn how entropy source works and how to make your own.
  // The sources run in this exact order.
  // The asynchronous sources are at the start to run in parallel with other sources.
  fonts: getFonts,
  domBlockers: getDomBlockers,
  fontPreferences: getFontPreferences,
  audio: getAudioFingerprint,
  screenFrame: getScreenFrame,
  canvas: getCanvasFingerprint,
  osCpu: getOsCpu,
  languages: getLanguages,
  colorDepth: getColorDepth,
  deviceMemory: getDeviceMemory,
  screenResolution: getScreenResolution,
  hardwareConcurrency: getHardwareConcurrency,
  timezone: getTimezone,
  sessionStorage: getSessionStorage,
  localStorage: getLocalStorage,
  indexedDB: getIndexedDB,
  openDatabase: getOpenDatabase,
  cpuClass: getCpuClass,
  platform: getPlatform,
  plugins: getPlugins,
  touchSupport: getTouchSupport,
  vendor: getVendor,
  vendorFlavors: getVendorFlavors,
  cookiesEnabled: areCookiesEnabled,
  colorGamut: getColorGamut,
  invertedColors: areColorsInverted,
  forcedColors: areColorsForced,
  monochrome: getMonochromeDepth,
  contrast: getContrastPreference,
  reducedMotion: isMotionReduced,
  reducedTransparency: isTransparencyReduced,
  hdr: isHDR,
  math: getMathFingerprint,
  pdfViewerEnabled: isPdfViewerEnabled,
  architecture: getArchitecture,
  applePay: getApplePayState,
  privateClickMeasurement: getPrivateClickMeasurement,
  audioBaseLatency: getAudioContextBaseLatency,
  dateTimeLocale: getDateTimeLocale,
  // Some sources can affect other sources (e.g. WebGL can affect canvas), so it's important to run these sources
  // after other sources.
  webGlBasics: getWebGlBasics,
  webGlExtensions: getWebGlExtensions
};
function loadBuiltinSources(options) {
  return loadSources(sources, options, []);
}
var commentTemplate = "$ if upgrade to Pro: https://fpjs.dev/pro";
function getConfidence(components) {
  var openConfidenceScore = getOpenConfidenceScore(components);
  var proConfidenceScore = deriveProConfidenceScore(openConfidenceScore);
  return { score: openConfidenceScore, comment: commentTemplate.replace(/\$/g, "".concat(proConfidenceScore)) };
}
function getOpenConfidenceScore(components) {
  if (isAndroid()) {
    return 0.4;
  }
  if (isWebKit()) {
    return isDesktopWebKit() && !(isWebKit616OrNewer() && isSafariWebKit()) ? 0.5 : 0.3;
  }
  var platform = "value" in components.platform ? components.platform.value : "";
  if (/^Win/.test(platform)) {
    return 0.6;
  }
  if (/^Mac/.test(platform)) {
    return 0.5;
  }
  return 0.7;
}
function deriveProConfidenceScore(openConfidenceScore) {
  return round(0.99 + 0.01 * openConfidenceScore, 1e-4);
}
function componentsToCanonicalString(components) {
  var result = "";
  for (var _i = 0, _a = Object.keys(components).sort(); _i < _a.length; _i++) {
    var componentKey = _a[_i];
    var component = components[componentKey];
    var value = "error" in component ? "error" : JSON.stringify(component.value);
    result += "".concat(result ? "|" : "").concat(componentKey.replace(/([:|\\])/g, "\\$1"), ":").concat(value);
  }
  return result;
}
function componentsToDebugString(components) {
  return JSON.stringify(components, function(_key, value) {
    if (value instanceof Error) {
      return errorToObject(value);
    }
    return value;
  }, 2);
}
function hashComponents(components) {
  return x64hash128(componentsToCanonicalString(components));
}
function makeLazyGetResult(components) {
  var visitorIdCache;
  var confidence = getConfidence(components);
  return {
    get visitorId() {
      if (visitorIdCache === void 0) {
        visitorIdCache = hashComponents(this.components);
      }
      return visitorIdCache;
    },
    set visitorId(visitorId) {
      visitorIdCache = visitorId;
    },
    confidence,
    components,
    version
  };
}
function prepareForSources(delayFallback) {
  if (delayFallback === void 0) {
    delayFallback = 50;
  }
  return requestIdleCallbackIfAvailable(delayFallback, delayFallback * 2);
}
function makeAgent(getComponents, debug) {
  var creationTime = Date.now();
  return {
    get: function(options) {
      return __awaiter(this, void 0, void 0, function() {
        var startTime, components, result;
        return __generator(this, function(_a) {
          switch (_a.label) {
            case 0:
              startTime = Date.now();
              return [4, getComponents()];
            case 1:
              components = _a.sent();
              result = makeLazyGetResult(components);
              if (debug || (options === null || options === void 0 ? void 0 : options.debug)) {
                console.log("Copy the text below to get the debug data:\n\n```\nversion: ".concat(result.version, "\nuserAgent: ").concat(navigator.userAgent, "\ntimeBetweenLoadAndGet: ").concat(startTime - creationTime, "\nvisitorId: ").concat(result.visitorId, "\ncomponents: ").concat(componentsToDebugString(components), "\n```"));
              }
              return [2, result];
          }
        });
      });
    }
  };
}
function monitor() {
  if (window.__fpjs_d_m || Math.random() >= 1e-3) {
    return;
  }
  try {
    var request = new XMLHttpRequest();
    request.open("get", "https://m1.openfpcdn.io/fingerprintjs/v".concat(version, "/npm-monitoring"), true);
    request.send();
  } catch (error) {
    console.error(error);
  }
}
function load(options) {
  var _a;
  if (options === void 0) {
    options = {};
  }
  return __awaiter(this, void 0, void 0, function() {
    var delayFallback, debug, getComponents;
    return __generator(this, function(_b) {
      switch (_b.label) {
        case 0:
          if ((_a = options.monitoring) !== null && _a !== void 0 ? _a : true) {
            monitor();
          }
          delayFallback = options.delayFallback, debug = options.debug;
          return [4, prepareForSources(delayFallback)];
        case 1:
          _b.sent();
          getComponents = loadBuiltinSources({ cache: {}, debug });
          return [2, makeAgent(getComponents, debug)];
      }
    });
  });
}
var index = { load, hashComponents, componentsToDebugString };
const FINGERPRINT_COOKIE = "cc_dfp";
const COOKIE_MAX_AGE_DAYS = 365;
let cached = null;
function getDeviceFingerprint() {
  if (cached) return cached;
  cached = (async () => {
    const fromCookie = readCookie(FINGERPRINT_COOKIE);
    if (fromCookie) return fromCookie;
    const agent = await index.load();
    const result = await agent.get();
    writeCookie(FINGERPRINT_COOKIE, result.visitorId, COOKIE_MAX_AGE_DAYS);
    return result.visitorId;
  })();
  return cached;
}
function readCookie(name) {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const [cookieName, ...rest] = part.trim().split("=");
    if (cookieName === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}
function writeCookie(name, value, maxAgeDays) {
  if (typeof document === "undefined") return;
  const maxAge = maxAgeDays * 24 * 60 * 60;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const domain = inferCookieDomain();
  const domainPart = domain ? `; Domain=${domain}` : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}${domainPart}`;
}
function inferCookieDomain() {
  if (typeof window === "undefined") return null;
  return cookieDomainForHost(window.location.hostname);
}
function cookieDomainForHost(host) {
  for (const root of ["chatcut.io", "preview.chatcut.dev", "chatcut.dev", "chatcut.org"]) {
    if (host === root || host.endsWith(`.${root}`)) {
      return `.${root}`;
    }
  }
  return null;
}
const backendAuthUrl = `${getBackendUrl()}auth`;
async function buildAuthHeaders(captchaHeaders) {
  const headers = {
    "Content-Type": "application/json"
  };
  if (captchaHeaders) {
    Object.assign(headers, captchaHeaders);
  }
  try {
    headers["x-device-fingerprint"] = await getDeviceFingerprint();
  } catch {
  }
  return headers;
}
async function checkEmailExists(email2, captchaHeaders) {
  const headers = await buildAuthHeaders(captchaHeaders);
  const res = await fetch(`${backendAuthUrl}/check-email`, {
    body: JSON.stringify({
      email: email2
    }),
    credentials: "include",
    headers,
    method: "POST"
  });
  if (!res.ok) return true;
  const data = await res.json();
  return data.exists;
}
async function requestEmailOtp(email2, captchaHeaders, locale) {
  const headers = await buildAuthHeaders(captchaHeaders);
  return fetchApi("auth/request-otp", {
    body: JSON.stringify({
      email: email2,
      locale
    }),
    headers,
    method: "POST"
  });
}
function GoogleIcon({
  className
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("svg", { className, height: 262, viewBox: "0 0 256 262", width: 256, xmlns: "http://www.w3.org/2000/svg", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M255.878 133.451c0-10.734-.871-18.567-2.756-26.69H130.55v48.448h71.947c-1.45 12.04-9.283 30.172-26.69 42.356l-.244 1.622l38.755 30.023l2.685.268c24.659-22.774 38.875-56.282 38.875-96.027", fill: "#4285F4" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M130.55 261.1c35.248 0 64.839-11.605 86.453-31.622l-41.196-31.913c-11.024 7.688-25.82 13.055-45.257 13.055c-34.523 0-63.824-22.773-74.269-54.25l-1.531.13l-40.298 31.187l-.527 1.465C35.393 231.798 79.49 261.1 130.55 261.1", fill: "#34A853" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M56.281 156.37c-2.756-8.123-4.351-16.827-4.351-25.82c0-8.994 1.595-17.697 4.206-25.82l-.073-1.73L15.26 71.312l-1.335.635C5.077 89.644 0 109.517 0 130.55s5.077 40.905 13.925 58.602z", fill: "#FBBC05" }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("path", { d: "M130.55 50.479c24.514 0 41.05 10.589 50.479 19.438l36.844-35.974C195.245 12.91 165.798 0 130.55 0C79.49 0 35.393 29.301 13.925 71.947l42.211 32.783c10.59-31.477 39.891-54.251 74.414-54.251", fill: "#EB4335" })
  ] });
}
const primaryButtonClassName = "bg-foreground text-background hover:bg-foreground/90 hover:text-background relative h-11 w-full rounded-control border border-transparent text-ui-control shadow-none transition-colors";
const secondaryButtonClassName = "border-divider bg-surface-raised text-text-primary hover:bg-surface-tint-hover relative h-11 w-full rounded-control border text-ui-control shadow-none transition-colors";
const inputClassName = "border-divider bg-surface-raised h-11 w-full rounded-control border text-ui-control shadow-none";
const lastUsedBadgeClassName = "pointer-events-none absolute right-3 rounded-full px-2 py-0.5 text-ui-caption font-normal";
function EmailForm({
  email: email2,
  emailInputRef,
  errorMessage,
  googleNotice,
  googlePending,
  isEmailValid,
  isLoading,
  lastUsedMethod,
  layout = "progressive",
  onDismissError,
  onEmailChange,
  onGoogleSignIn,
  onSubmit,
  revealEmail
}) {
  useLingui();
  const [showEmailInput, setShowEmailInput] = reactExports.useState(layout === "stacked");
  reactExports.useEffect(() => {
    if (revealEmail) setShowEmailInput(true);
  }, [revealEmail]);
  reactExports.useEffect(() => {
    if (layout === "progressive" && showEmailInput) {
      emailInputRef.current?.focus();
    }
  }, [layout, showEmailInput, emailInputRef]);
  const googleIsPrimary = !showEmailInput;
  const emailFields = /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Tooltip, { open: !!errorMessage, children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(TooltipTrigger, { asChild: true, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Input, { autoComplete: "email", className: inputClassName, disabled: isLoading, onBlur: onDismissError, onChange: (e) => {
        onDismissError();
        onEmailChange(e.target.value);
      }, placeholder: i18n._(
        /*i18n*/
        {
          id: "C3nD_1"
        }
      ), ref: emailInputRef, type: "email", value: email2 }) }),
      /* @__PURE__ */ jsxRuntimeExports.jsx(TooltipContent, { side: "bottom", children: errorMessage })
    ] }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: primaryButtonClassName, disabled: !isEmailValid || isLoading, size: "lg", type: "submit", variant: "default", children: [
      isLoading && /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-4.5 animate-spin" }),
      i18n._(
        /*i18n*/
        {
          id: "3gCD-B"
        }
      ),
      lastUsedMethod === "email_otp" ? /* @__PURE__ */ jsxRuntimeExports.jsx(LastUsedBadge, { onPrimary: true }) : null
    ] })
  ] });
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("form", { className: "space-y-3", onSubmit, children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: googleIsPrimary ? primaryButtonClassName : secondaryButtonClassName, disabled: isLoading || googlePending, onClick: onGoogleSignIn, size: "lg", type: "button", variant: googleIsPrimary ? "default" : "outline", children: googlePending ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "size-4.5 animate-spin" }),
      i18n._(
        /*i18n*/
        {
          id: "Z3FXyt"
        }
      )
    ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(GoogleIcon, { className: "size-5" }),
      i18n._(
        /*i18n*/
        {
          id: "oZyG4C"
        }
      ),
      lastUsedMethod === "google" ? /* @__PURE__ */ jsxRuntimeExports.jsx(LastUsedBadge, { onPrimary: googleIsPrimary }) : null
    ] }) }),
    googleNotice ? /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-label text-center text-balance", role: "status", children: googleNotice }) : null,
    layout === "stacked" ? /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-text-tertiary text-center text-xs tracking-[0.14em]", children: i18n._(
        /*i18n*/
        {
          id: "Qm1NmK"
        }
      ) }),
      emailFields
    ] }) : showEmailInput ? emailFields : /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: secondaryButtonClassName, disabled: isLoading, onClick: () => setShowEmailInput(true), size: "lg", type: "button", variant: "outline", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(Mail, { className: "size-5" }),
      i18n._(
        /*i18n*/
        {
          id: "3gCD-B"
        }
      ),
      lastUsedMethod === "email_otp" ? /* @__PURE__ */ jsxRuntimeExports.jsx(LastUsedBadge, {}) : null
    ] })
  ] });
}
function LastUsedBadge({
  onPrimary = false
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("span", { className: cn(lastUsedBadgeClassName, onPrimary ? "bg-background/15 text-background/85" : "bg-surface-tint text-text-secondary"), children: i18n._(
    /*i18n*/
    {
      id: "JGvwnU"
    }
  ) });
}
var Bt = Object.defineProperty, At = Object.defineProperties;
var kt = Object.getOwnPropertyDescriptors;
var Y = Object.getOwnPropertySymbols;
var gt = Object.prototype.hasOwnProperty, Et = Object.prototype.propertyIsEnumerable;
var vt = (r, s, e) => s in r ? Bt(r, s, { enumerable: true, configurable: true, writable: true, value: e }) : r[s] = e, St = (r, s) => {
  for (var e in s || (s = {})) gt.call(s, e) && vt(r, e, s[e]);
  if (Y) for (var e of Y(s)) Et.call(s, e) && vt(r, e, s[e]);
  return r;
}, bt = (r, s) => At(r, kt(s));
var Pt = (r, s) => {
  var e = {};
  for (var u in r) gt.call(r, u) && s.indexOf(u) < 0 && (e[u] = r[u]);
  if (r != null && Y) for (var u of Y(r)) s.indexOf(u) < 0 && Et.call(r, u) && (e[u] = r[u]);
  return e;
};
function ht(r) {
  let s = setTimeout(r, 0), e = setTimeout(r, 10), u = setTimeout(r, 50);
  return [s, e, u];
}
function _t(r) {
  let s = reactExports.useRef();
  return reactExports.useEffect(() => {
    s.current = r;
  }), s.current;
}
var Ot = 18, wt = 40, Gt = `${wt}px`, xt = ["[data-lastpass-icon-root]", "com-1password-button", "[data-dashlanecreated]", '[style$="2147483647 !important;"]'].join(",");
function Tt({ containerRef: r, inputRef: s, pushPasswordManagerStrategy: e, isFocused: u }) {
  let [P, D] = reactExports.useState(false), [G, H] = reactExports.useState(false), [F, W] = reactExports.useState(false), Z = reactExports.useMemo(() => e === "none" ? false : (e === "increase-width" || e === "experimental-no-flickering") && P && G, [P, G, e]), T = reactExports.useCallback(() => {
    let f = r.current, h = s.current;
    if (!f || !h || F || e === "none") return;
    let a = f, B = a.getBoundingClientRect().left + a.offsetWidth, A = a.getBoundingClientRect().top + a.offsetHeight / 2, z = B - Ot, q = A;
    document.querySelectorAll(xt).length === 0 && document.elementFromPoint(z, q) === f || (D(true), W(true));
  }, [r, s, F, e]);
  return reactExports.useEffect(() => {
    let f = r.current;
    if (!f || e === "none") return;
    function h() {
      let A = window.innerWidth - f.getBoundingClientRect().right;
      H(A >= wt);
    }
    h();
    let a = setInterval(h, 1e3);
    return () => {
      clearInterval(a);
    };
  }, [r, e]), reactExports.useEffect(() => {
    let f = u || document.activeElement === s.current;
    if (e === "none" || !f) return;
    let h = setTimeout(T, 0), a = setTimeout(T, 2e3), B = setTimeout(T, 5e3), A = setTimeout(() => {
      W(true);
    }, 6e3);
    return () => {
      clearTimeout(h), clearTimeout(a), clearTimeout(B), clearTimeout(A);
    };
  }, [s, u, e, T]), { hasPWMBadge: P, willPushPWMBadge: Z, PWM_BADGE_SPACE_WIDTH: Gt };
}
var jt = reactExports.createContext({}), Lt = reactExports.forwardRef((A, B) => {
  var z = A, { value: r, onChange: s, maxLength: e, textAlign: u = "left", pattern: P, placeholder: D, inputMode: G = "numeric", onComplete: H, pushPasswordManagerStrategy: F = "increase-width", pasteTransformer: W, containerClassName: Z, noScriptCSSFallback: T = Nt, render: f, children: h } = z, a = Pt(z, ["value", "onChange", "maxLength", "textAlign", "pattern", "placeholder", "inputMode", "onComplete", "pushPasswordManagerStrategy", "pasteTransformer", "containerClassName", "noScriptCSSFallback", "render", "children"]);
  var X, lt, ut, dt, ft;
  let [q, nt] = reactExports.useState(typeof a.defaultValue == "string" ? a.defaultValue : ""), i = r != null ? r : q, I = _t(i), x = reactExports.useCallback((t) => {
    s == null || s(t), nt(t);
  }, [s]), m = reactExports.useMemo(() => P ? typeof P == "string" ? new RegExp(P) : P : null, [P]), l = reactExports.useRef(null), K = reactExports.useRef(null), J = reactExports.useRef({ value: i, onChange: x, isIOS: typeof window != "undefined" && ((lt = (X = window == null ? void 0 : window.CSS) == null ? void 0 : X.supports) == null ? void 0 : lt.call(X, "-webkit-touch-callout", "none")) }), V = reactExports.useRef({ prev: [(ut = l.current) == null ? void 0 : ut.selectionStart, (dt = l.current) == null ? void 0 : dt.selectionEnd, (ft = l.current) == null ? void 0 : ft.selectionDirection] });
  reactExports.useImperativeHandle(B, () => l.current, []), reactExports.useEffect(() => {
    let t = l.current, o = K.current;
    if (!t || !o) return;
    J.current.value !== t.value && J.current.onChange(t.value), V.current.prev = [t.selectionStart, t.selectionEnd, t.selectionDirection];
    function d() {
      if (document.activeElement !== t) {
        L(null), N(null);
        return;
      }
      let c = t.selectionStart, b = t.selectionEnd, mt = t.selectionDirection, v = t.maxLength, C = t.value, _ = V.current.prev, g = -1, E = -1, w;
      if (C.length !== 0 && c !== null && b !== null) {
        let Dt = c === b, Ht = c === C.length && C.length < v;
        if (Dt && !Ht) {
          let y = c;
          if (y === 0) g = 0, E = 1, w = "forward";
          else if (y === v) g = y - 1, E = y, w = "backward";
          else if (v > 1 && C.length > 1) {
            let et = 0;
            if (_[0] !== null && _[1] !== null) {
              w = y < _[1] ? "backward" : "forward";
              let Wt = _[0] === _[1] && _[0] < v;
              w === "backward" && !Wt && (et = -1);
            }
            g = et + y, E = et + y + 1;
          }
        }
        g !== -1 && E !== -1 && g !== E && l.current.setSelectionRange(g, E, w);
      }
      let pt = g !== -1 ? g : c, Rt = E !== -1 ? E : b, yt = w != null ? w : mt;
      L(pt), N(Rt), V.current.prev = [pt, Rt, yt];
    }
    if (document.addEventListener("selectionchange", d, { capture: true }), d(), document.activeElement === t && Q(true), !document.getElementById("input-otp-style")) {
      let c = document.createElement("style");
      if (c.id = "input-otp-style", document.head.appendChild(c), c.sheet) {
        let b = "background: transparent !important; color: transparent !important; border-color: transparent !important; opacity: 0 !important; box-shadow: none !important; -webkit-box-shadow: none !important; -webkit-text-fill-color: transparent !important;";
        $(c.sheet, "[data-input-otp]::selection { background: transparent !important; color: transparent !important; }"), $(c.sheet, `[data-input-otp]:autofill { ${b} }`), $(c.sheet, `[data-input-otp]:-webkit-autofill { ${b} }`), $(c.sheet, "@supports (-webkit-touch-callout: none) { [data-input-otp] { letter-spacing: -.6em !important; font-weight: 100 !important; font-stretch: ultra-condensed; font-optical-sizing: none !important; left: -1px !important; right: 1px !important; } }"), $(c.sheet, "[data-input-otp] + * { pointer-events: all !important; }");
      }
    }
    let R = () => {
      o && o.style.setProperty("--root-height", `${t.clientHeight}px`);
    };
    R();
    let p = new ResizeObserver(R);
    return p.observe(t), () => {
      document.removeEventListener("selectionchange", d, { capture: true }), p.disconnect();
    };
  }, []);
  let [ot, rt] = reactExports.useState(false), [j, Q] = reactExports.useState(false), [M2, L] = reactExports.useState(null), [k, N] = reactExports.useState(null);
  reactExports.useEffect(() => {
    ht(() => {
      var R, p, c, b;
      (R = l.current) == null || R.dispatchEvent(new Event("input"));
      let t = (p = l.current) == null ? void 0 : p.selectionStart, o = (c = l.current) == null ? void 0 : c.selectionEnd, d = (b = l.current) == null ? void 0 : b.selectionDirection;
      t !== null && o !== null && (L(t), N(o), V.current.prev = [t, o, d]);
    });
  }, [i, j]), reactExports.useEffect(() => {
    I !== void 0 && i !== I && I.length < e && i.length === e && (H == null || H(i));
  }, [e, H, I, i]);
  let O = Tt({ containerRef: K, inputRef: l, pushPasswordManagerStrategy: F, isFocused: j }), st = reactExports.useCallback((t) => {
    let o = t.currentTarget.value.slice(0, e);
    if (o.length > 0 && m && !m.test(o)) {
      t.preventDefault();
      return;
    }
    typeof I == "string" && o.length < I.length && document.dispatchEvent(new Event("selectionchange")), x(o);
  }, [e, x, I, m]), at = reactExports.useCallback(() => {
    var t;
    if (l.current) {
      let o = Math.min(l.current.value.length, e - 1), d = l.current.value.length;
      (t = l.current) == null || t.setSelectionRange(o, d), L(o), N(d);
    }
    Q(true);
  }, [e]), ct = reactExports.useCallback((t) => {
    var g, E;
    let o = l.current;
    if (!W && (!J.current.isIOS || !t.clipboardData || !o)) return;
    let d = t.clipboardData.getData("text/plain"), R = W ? W(d) : d;
    t.preventDefault();
    let p = (g = l.current) == null ? void 0 : g.selectionStart, c = (E = l.current) == null ? void 0 : E.selectionEnd, v = (p !== c ? i.slice(0, p) + R + i.slice(c) : i.slice(0, p) + R + i.slice(p)).slice(0, e);
    if (v.length > 0 && m && !m.test(v)) return;
    o.value = v, x(v);
    let C = Math.min(v.length, e - 1), _ = v.length;
    o.setSelectionRange(C, _), L(C), N(_);
  }, [e, x, m, i]), It = reactExports.useMemo(() => ({ position: "relative", cursor: a.disabled ? "default" : "text", userSelect: "none", WebkitUserSelect: "none", pointerEvents: "none" }), [a.disabled]), it = reactExports.useMemo(() => ({ position: "absolute", inset: 0, width: O.willPushPWMBadge ? `calc(100% + ${O.PWM_BADGE_SPACE_WIDTH})` : "100%", clipPath: O.willPushPWMBadge ? `inset(0 ${O.PWM_BADGE_SPACE_WIDTH} 0 0)` : void 0, height: "100%", display: "flex", textAlign: u, opacity: "1", color: "transparent", pointerEvents: "all", background: "transparent", caretColor: "transparent", border: "0 solid transparent", outline: "0 solid transparent", boxShadow: "none", lineHeight: "1", letterSpacing: "-.5em", fontSize: "var(--root-height)", fontFamily: "monospace", fontVariantNumeric: "tabular-nums" }), [O.PWM_BADGE_SPACE_WIDTH, O.willPushPWMBadge, u]), Mt = reactExports.useMemo(() => reactExports.createElement("input", bt(St({ autoComplete: a.autoComplete || "one-time-code" }, a), { "data-input-otp": true, "data-input-otp-placeholder-shown": i.length === 0 || void 0, "data-input-otp-mss": M2, "data-input-otp-mse": k, inputMode: G, pattern: m == null ? void 0 : m.source, "aria-placeholder": D, style: it, maxLength: e, value: i, ref: l, onPaste: (t) => {
    var o;
    ct(t), (o = a.onPaste) == null || o.call(a, t);
  }, onChange: st, onMouseOver: (t) => {
    var o;
    rt(true), (o = a.onMouseOver) == null || o.call(a, t);
  }, onMouseLeave: (t) => {
    var o;
    rt(false), (o = a.onMouseLeave) == null || o.call(a, t);
  }, onFocus: (t) => {
    var o;
    at(), (o = a.onFocus) == null || o.call(a, t);
  }, onBlur: (t) => {
    var o;
    Q(false), (o = a.onBlur) == null || o.call(a, t);
  } })), [st, at, ct, G, it, e, k, M2, a, m == null ? void 0 : m.source, i]), tt = reactExports.useMemo(() => ({ slots: Array.from({ length: e }).map((t, o) => {
    var c;
    let d = j && M2 !== null && k !== null && (M2 === k && o === M2 || o >= M2 && o < k), R = i[o] !== void 0 ? i[o] : null, p = i[0] !== void 0 ? null : (c = D == null ? void 0 : D[o]) != null ? c : null;
    return { char: R, placeholderChar: p, isActive: d, hasFakeCaret: d && R === null };
  }), isFocused: j, isHovering: !a.disabled && ot }), [j, ot, e, k, M2, a.disabled, i]), Ct = reactExports.useMemo(() => f ? f(tt) : reactExports.createElement(jt.Provider, { value: tt }, h), [h, tt, f]);
  return reactExports.createElement(reactExports.Fragment, null, T !== null && reactExports.createElement("noscript", null, reactExports.createElement("style", null, T)), reactExports.createElement("div", { ref: K, "data-input-otp-container": true, style: It, className: Z }, Ct, reactExports.createElement("div", { style: { position: "absolute", inset: 0, pointerEvents: "none" } }, Mt)));
});
Lt.displayName = "Input";
function $(r, s) {
  try {
    r.insertRule(s);
  } catch (e) {
    console.error("input-otp could not insert CSS rule:", s);
  }
}
var Nt = `
[data-input-otp] {
  --nojs-bg: white !important;
  --nojs-fg: black !important;

  background-color: var(--nojs-bg) !important;
  color: var(--nojs-fg) !important;
  caret-color: var(--nojs-fg) !important;
  letter-spacing: .25em !important;
  text-align: center !important;
  border: 1px solid var(--nojs-fg) !important;
  border-radius: 4px !important;
  width: 100% !important;
}
@media (prefers-color-scheme: dark) {
  [data-input-otp] {
    --nojs-bg: black !important;
    --nojs-fg: white !important;
  }
}`;
function InputOTP({
  className,
  containerClassName,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx(Lt, { className: cn("disabled:cursor-not-allowed", className), containerClassName: cn("flex items-center gap-2 has-disabled:opacity-50", containerClassName), "data-slot": "input-otp", ...props });
}
function InputOTPGroup({
  className,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: cn("flex items-center", className), "data-slot": "input-otp-group", ...props });
}
function InputOTPSlot({
  className,
  index: index2,
  ...props
}) {
  const inputOTPContext = reactExports.useContext(jt);
  const {
    char,
    hasFakeCaret,
    isActive
  } = inputOTPContext?.slots[index2] ?? {};
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: cn("data-[active=true]:border-ring data-[active=true]:ring-ring/50 data-[active=true]:aria-invalid:ring-destructive/20 dark:data-[active=true]:aria-invalid:ring-destructive/40 aria-invalid:border-destructive data-[active=true]:aria-invalid:border-destructive dark:bg-input/30 border-input text-ui-control relative flex h-9 w-9 items-center justify-center border-y border-r transition-all outline-none first:rounded-l-md first:border-l last:rounded-r-md data-[active=true]:z-10 data-[active=true]:ring-[3px]", className), "data-active": isActive, "data-slot": "input-otp-slot", ...props, children: [
    char,
    hasFakeCaret && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "pointer-events-none absolute inset-0 flex items-center justify-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "animate-caret-blink bg-foreground h-4 w-px duration-1000" }) })
  ] });
}
const slotClassName = "border-divider bg-surface-raised rounded-control border shadow-none";
function OtpForm({
  devOtp,
  email: email2,
  errorMessage,
  isLoading,
  onBack,
  onChange,
  onResend,
  onVerify,
  value
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-5", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-ui-control text-center font-medium break-all text-[#dc7036]", children: email2 }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex items-center justify-center gap-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(InputOTP, { disabled: isLoading, maxLength: 6, onChange, onComplete: onVerify, value, children: /* @__PURE__ */ jsxRuntimeExports.jsxs(InputOTPGroup, { className: "gap-2 rounded-none", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(InputOTPSlot, { className: slotClassName, index: 0 }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(InputOTPSlot, { className: slotClassName, index: 1 }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(InputOTPSlot, { className: slotClassName, index: 2 }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(InputOTPSlot, { className: slotClassName, index: 3 }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(InputOTPSlot, { className: slotClassName, index: 4 }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(InputOTPSlot, { className: slotClassName, index: 5 })
      ] }) }),
      isLoading && /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "text-text-secondary size-5 animate-spin" })
    ] }),
    errorMessage && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-destructive text-ui-body text-center", children: errorMessage }),
    false,
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-quaternary text-ui-body text-center", children: [
        i18n._(
          /*i18n*/
          {
            id: "g9XqYv"
          }
        ),
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-tertiary hover:text-text-primary text-ui-body h-auto px-0 py-0 underline-offset-[3px] hover:underline", disabled: isLoading, onClick: onResend, size: "sm", type: "button", variant: "link", children: i18n._(
          /*i18n*/
          {
            id: "JnDjc3"
          }
        ) })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs(Button, { className: "text-text-tertiary hover:text-text-primary text-ui-body mx-auto flex h-11 items-center gap-1.5 bg-transparent px-3 shadow-none hover:bg-transparent disabled:opacity-40", disabled: isLoading, onClick: onBack, type: "button", variant: "ghost", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ArrowLeft, { className: "size-4" }),
        i18n._(
          /*i18n*/
          {
            id: "xOUCt3"
          }
        )
      ] })
    ] })
  ] });
}
const CAPTCHA_WIDGET_POLL_INTERVAL_MS = convertNumberToMilliseconds(50);
const ALTCHA_WIDGET_READY_TIMEOUT_MS = convertNumberToMilliseconds(5e3);
const OTP_FOCUS_DELAY_MS = convertNumberToMilliseconds(300);
const SESSION_LOOKUP_DEADLINE_MS = convertNumberToMilliseconds(2e3);
const TELEMETRY_FLUSH_DEADLINE_MS = convertNumberToMilliseconds(1e3);
const Altcha = reactExports.lazy(() => __vitePreload(() => import("./altcha-BnAorQ-4.js"), true ? __vite__mapDeps([0,1,2]) : void 0, import.meta.url));
function AuthStep({
  compact,
  emailLayout,
  googleNotice,
  googlePending,
  intent,
  lastUsedMethod,
  oauthCallbackURL,
  onAuthSuccess,
  onGoogleSignIn,
  onOtpVerified,
  onStepChange,
  revealEmail
}) {
  const {
    locale
  } = useEditorI18n();
  const [step, setStep] = reactExports.useState("email");
  const [email$1, setEmail] = reactExports.useState("");
  const [otpValue, setOtpValue] = reactExports.useState("");
  const [devOtp, setDevOtp] = reactExports.useState(null);
  const [errorMessage, setErrorMessage] = reactExports.useState(null);
  const [isLoading, setIsLoading] = reactExports.useState(false);
  const [showConfirmPopover, setShowConfirmPopover] = reactExports.useState(false);
  const [captchaConfig, setCaptchaConfig] = reactExports.useState(null);
  const [captchaFailed, setCaptchaFailed] = reactExports.useState(false);
  const [shouldRenderCaptcha, setShouldRenderCaptcha] = reactExports.useState(false);
  const emailInputRef = reactExports.useRef(null);
  const createButtonRef = reactExports.useRef(null);
  const otpContainerRef = reactExports.useRef(null);
  const altchaRef = reactExports.useRef(null);
  const isEmailValid = email().safeParse(email$1).success;
  const stepToIndex = {
    email: 0,
    otp: 1
  };
  const activeIndex = stepToIndex[step];
  const effectiveIntent = intent === "signup" ? "signup" : "login";
  const ensureAuthAttempt = (input) => {
    const existing = readAuthAttempt();
    if (existing && existing.intent === input.intent && existing.method === input.method) {
      return existing;
    }
    const attempt = {
      attemptId: newAuthAttemptId(),
      intent: input.intent,
      method: input.method,
      stage: input.stage
    };
    writeAuthAttempt(attempt);
    ingestAuth({
      authAttemptId: attempt.attemptId,
      authIntent: attempt.intent,
      authMethod: attempt.method,
      authStage: attempt.stage,
      eventName: authEventName(attempt.intent),
      eventPhase: "started"
    });
    return attempt;
  };
  const updateAuthStage = (stage) => {
    const existing = readAuthAttempt();
    if (!existing) return;
    writeAuthAttempt({
      ...existing,
      stage
    });
  };
  const completeAuthAttempt = (input) => {
    const attempt = readAuthAttempt();
    if (!attempt) return;
    clearAuthAttempt();
    ingestAuth({
      authAttemptId: attempt.attemptId,
      authIntent: attempt.intent,
      authMethod: attempt.method,
      authStage: input.stage,
      eventName: authEventName(attempt.intent),
      eventPhase: "completed",
      outcome: input.outcome,
      ...input.reason ? {
        reason: input.reason
      } : {},
      ...input.reasonDetail ? {
        reasonDetail: input.reasonDetail
      } : {}
    });
  };
  const resolveCompletionUser = async (knownUser) => {
    if (knownUser?.id) return knownUser;
    const lookup = authClient.getSession().then((session) => session.data?.user ?? null).catch(() => null);
    const deadline = new Promise((resolve) => {
      setTimeout(() => resolve(null), SESSION_LOOKUP_DEADLINE_MS);
    });
    return Promise.race([lookup, deadline]);
  };
  const flushTelemetryBeforeRedirect = async () => {
    const flushed = flush().catch(() => {
    });
    const deadline = new Promise((resolve) => {
      setTimeout(resolve, TELEMETRY_FLUSH_DEADLINE_MS);
    });
    await Promise.race([flushed, deadline]);
  };
  const emitAuthCompletionTelemetry = async (knownUser) => {
    const attempt = readAuthAttempt();
    if (!attempt) return;
    try {
      const user = await resolveCompletionUser(knownUser);
      if (!user?.id) return;
      clearAuthAttempt();
      ingestAuth({
        authAttemptId: attempt.attemptId,
        authIntent: attempt.intent,
        authMethod: attempt.method,
        authStage: "session_established",
        eventName: authEventName(attempt.intent),
        eventPhase: "completed",
        outcome: "success",
        userId: user.id
      });
      const pendingUtm = consumePendingUtm();
      const isSignup = attempt.intent === "signup" || isRecentlyCreated(user);
      if (isSignup) {
        const setOnce = {
          ...pendingUtm && {
            initial_utm_campaign: pendingUtm.utmCampaign,
            initial_utm_content: pendingUtm.utmContent,
            initial_utm_medium: pendingUtm.utmMedium,
            initial_utm_source: pendingUtm.utmSource
          }
        };
        track("auth_signup_context_captured", {
          auth_method: attempt.method,
          user_id: user.id,
          ...pendingUtm && {
            utm_campaign: pendingUtm.utmCampaign,
            utm_content: pendingUtm.utmContent,
            utm_medium: pendingUtm.utmMedium,
            utm_source: pendingUtm.utmSource
          },
          ...Object.keys(setOnce).length > 0 && {
            $set_once: setOnce
          }
        }, INSTANT_DELIVERY);
        track("auth_flow_completed", {
          flow_type: "signup",
          outcome: "success",
          user_id: user.id
        }, INSTANT_DELIVERY);
        return;
      }
      track("auth_login_completed", {
        auth_method: attempt.method,
        is_new_user: false,
        status: "success",
        user_id: user.id,
        ...pendingUtm && {
          utm_campaign: pendingUtm.utmCampaign,
          utm_content: pendingUtm.utmContent,
          utm_medium: pendingUtm.utmMedium,
          utm_source: pendingUtm.utmSource
        }
      }, INSTANT_DELIVERY);
      track("auth_flow_completed", {
        flow_type: "login",
        outcome: "success",
        user_id: user.id
      }, INSTANT_DELIVERY);
    } catch {
    }
  };
  reactExports.useEffect(() => {
    getDeviceFingerprint().catch(() => {
    });
  }, []);
  reactExports.useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);
  reactExports.useEffect(() => {
    if (!showConfirmPopover) return;
    createButtonRef.current?.focus();
  }, [showConfirmPopover]);
  reactExports.useEffect(() => {
    if (step !== "otp") return;
    let raf = 0;
    let attempts = 0;
    const focusOtp = () => {
      const input = otpContainerRef.current?.querySelector("input");
      input?.focus();
      if (input && document.activeElement === input) return;
      if (attempts++ < 40) raf = requestAnimationFrame(focusOtp);
    };
    const timer = setTimeout(focusOtp, OTP_FOCUS_DELAY_MS);
    return () => {
      clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [step]);
  const getDevCaptchaOverride = () => {
    return null;
  };
  const fetchCaptchaConfig = async () => {
    if (captchaConfig) return captchaConfig;
    const devOverride = getDevCaptchaOverride();
    if (devOverride) {
      setCaptchaConfig(devOverride);
      return devOverride;
    }
    const fallback = {
      provider: "none"
    };
    try {
      const response = await fetch(`${getBackendUrl()}auth/captcha-config`, {
        credentials: "include"
      });
      if (!response.ok) return fallback;
      const config = await response.json();
      if (config.provider === "altcha" && typeof config.altchaChallengeUrl === "string") {
        setCaptchaConfig(config);
        return config;
      }
      if (config.provider === "none") {
        setCaptchaConfig(config);
        return config;
      }
    } catch {
    }
    setCaptchaConfig(fallback);
    return fallback;
  };
  const resetAltcha = () => {
    altchaRef.current?.reset();
  };
  const resetCaptcha = () => {
    resetAltcha();
  };
  const getAltchaHeaders = async (config, options) => {
    setCaptchaConfig(config);
    setShouldRenderCaptcha(true);
    const mountDeadlineMs = add(convertNumberToMilliseconds(Date.now()), ALTCHA_WIDGET_READY_TIMEOUT_MS);
    while (!altchaRef.current && convertNumberToMilliseconds(Date.now()) < mountDeadlineMs) {
      await new Promise((resolve) => setTimeout(resolve, CAPTCHA_WIDGET_POLL_INTERVAL_MS));
    }
    const widget = altchaRef.current;
    if (!widget) return null;
    if (options?.forceFreshCaptcha) widget.reset();
    let token = options?.forceFreshCaptcha ? null : widget.value;
    if (!token) {
      try {
        token = await widget.verify();
      } catch {
        token = null;
      }
    }
    if (!token) {
      setCaptchaFailed(true);
      return null;
    }
    setCaptchaFailed(false);
    setErrorMessage(null);
    return {
      "x-altcha-token": token
    };
  };
  const getCaptchaHeaders = async (options) => {
    const config = await fetchCaptchaConfig();
    if (config.provider === "altcha") {
      return getAltchaHeaders(config, options);
    }
    return {};
  };
  const isResendRef = reactExports.useRef(false);
  const isSubmittingRef = reactExports.useRef(false);
  const sendOtpAndProceed = async (targetEmail, options) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    ensureAuthAttempt({
      intent: effectiveIntent,
      method: "email_otp",
      stage: "otp_send"
    });
    setIsLoading(true);
    const captchaRequestHeaders = await getCaptchaHeaders(options);
    if (!captchaRequestHeaders) {
      setIsLoading(false);
      setCaptchaFailed(true);
      setErrorMessage(i18n._(
        /*i18n*/
        {
          id: "hPVphu"
        }
      ));
      completeAuthAttempt({
        outcome: "blocked",
        reason: "captcha_failed",
        stage: "otp_send"
      });
      isSubmittingRef.current = false;
      return;
    }
    try {
      const otpResponse = await requestEmailOtp(targetEmail, captchaRequestHeaders, locale);
      setDevOtp(otpResponse.devOtp ?? null);
      track("auth_otp_requested", {
        email: targetEmail,
        is_resend: isResendRef.current
      });
      updateAuthStage("otp_verify");
      isResendRef.current = true;
      setOtpValue("");
      setStep("otp");
      resetCaptcha();
      setShouldRenderCaptcha(false);
    } catch (err) {
      completeAuthAttempt({
        outcome: "error",
        reason: "otp_send_failed",
        reasonDetail: err instanceof Error ? err.message : i18n._(
          /*i18n*/
          {
            id: "gHexys"
          }
        ),
        stage: "otp_send"
      });
      setCaptchaFailed(true);
      resetCaptcha();
      setErrorMessage(err instanceof Error ? err.message : i18n._(
        /*i18n*/
        {
          id: "gHexys"
        }
      ));
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };
  const handleSubmitEmail = async (e) => {
    e.preventDefault();
    if (!isEmailValid) return;
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    track("auth_method_selected", {
      auth_method: "email_otp",
      auth_type: intent ?? "login"
    });
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const exists = await checkEmailExists(email$1);
      if (exists) {
        isSubmittingRef.current = false;
        setIsLoading(false);
        await sendOtpAndProceed(email$1);
        return;
      }
      setShowConfirmPopover(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : i18n._(
        /*i18n*/
        {
          id: "gHexys"
        }
      ));
    } finally {
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };
  const handleVerifyOtp = async () => {
    if (otpValue.length !== 6) return;
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    ensureAuthAttempt({
      intent: effectiveIntent,
      method: "email_otp",
      stage: "otp_verify"
    });
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const result = await authClient.signIn.emailOtp({
        email: email$1,
        otp: otpValue
      });
      if (result.error) {
        completeAuthAttempt({
          outcome: "error",
          reason: "otp_verify_failed",
          reasonDetail: result.error.message ?? i18n._(
            /*i18n*/
            {
              id: "gM4eh9"
            }
          ),
          stage: "otp_verify"
        });
        track("auth_otp_verified", {
          email: email$1,
          error_code: result.error.code,
          error_message: result.error.message,
          status: "failed"
        });
        setErrorMessage(result.error.message ?? i18n._(
          /*i18n*/
          {
            id: "gM4eh9"
          }
        ));
        setIsLoading(false);
        isSubmittingRef.current = false;
        return;
      }
      track("auth_otp_verified", {
        email: email$1,
        status: "success"
      }, INSTANT_DELIVERY);
      if (onOtpVerified) {
        const completed = await onOtpVerified({
          token: result.data?.token?.trim() || null
        });
        if (!completed) {
          setIsLoading(false);
          isSubmittingRef.current = false;
        }
        return;
      }
      const oauthContinuation = mcpOAuthAuthorizeContinuation();
      if (oauthContinuation) {
        try {
          await emitAuthCompletionTelemetry(result.data?.user);
          await flushTelemetryBeforeRedirect();
          await prepareRendererGone();
        } finally {
          window.location.href = oauthContinuation;
        }
        return;
      }
      onAuthSuccess();
    } catch (err) {
      if (isMcpOAuthContinuationFetchFailure(err)) {
        track("auth_otp_verified", {
          email: email$1,
          status: "success",
          transport_recovered: "mcp_oauth_redirect_fetch_failed"
        }, INSTANT_DELIVERY);
        const oauthContinuation = mcpOAuthAuthorizeContinuation();
        if (oauthContinuation) {
          try {
            await emitAuthCompletionTelemetry();
            await flushTelemetryBeforeRedirect();
            await prepareRendererGone();
          } finally {
            window.location.href = oauthContinuation;
          }
          return;
        }
        onAuthSuccess();
        return;
      }
      completeAuthAttempt({
        outcome: "error",
        reason: "otp_verify_failed",
        reasonDetail: err instanceof Error ? err.message : i18n._(
          /*i18n*/
          {
            id: "gM4eh9"
          }
        ),
        stage: "otp_verify"
      });
      track("auth_otp_verified", {
        email: email$1,
        error_message: err instanceof Error ? err.message : String(err),
        status: "failed"
      });
      setErrorMessage(err instanceof Error ? err.message : i18n._(
        /*i18n*/
        {
          id: "gM4eh9"
        }
      ));
      setIsLoading(false);
      isSubmittingRef.current = false;
    }
  };
  const handleResendOtp = async () => {
    if (isSubmittingRef.current) return;
    if (isLoading) return;
    setErrorMessage(null);
    await sendOtpAndProceed(email$1, {
      forceFreshCaptcha: true
    });
  };
  const handleConfirmNewAccount = async () => {
    if (isSubmittingRef.current) return;
    if (isLoading) return;
    setShowConfirmPopover(false);
    await sendOtpAndProceed(email$1, {
      forceFreshCaptcha: true
    });
  };
  const handleBackToEmail = () => {
    if (isLoading) return;
    setErrorMessage(null);
    setOtpValue("");
    setStep("email");
  };
  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    const attempt = ensureAuthAttempt({
      intent: effectiveIntent,
      method: "google",
      stage: "oauth_redirect"
    });
    track("auth_method_selected", {
      auth_method: "google",
      auth_type: intent ?? "login"
    });
    if (onGoogleSignIn) {
      onGoogleSignIn();
      return;
    }
    try {
      const callbackURL = withAuthBackupNonce(oauthCallbackURL ?? buildAuthCallbackUrl({
        origin: window.location.origin
      }), attempt.attemptId);
      await flushTelemetryBeforeRedirect();
      const result = await authClient.signIn.social({
        callbackURL,
        provider: "google"
      });
      if (result?.error) {
        const message = result.error.message ?? i18n._(
          /*i18n*/
          {
            id: "MeOzna"
          }
        );
        completeAuthAttempt({
          outcome: "error",
          reason: "oauth_failed",
          reasonDetail: message,
          stage: "oauth_redirect"
        });
        setErrorMessage(message);
      }
    } catch (err) {
      completeAuthAttempt({
        outcome: "error",
        reason: "oauth_failed",
        reasonDetail: err instanceof Error ? err.message : i18n._(
          /*i18n*/
          {
            id: "MeOzna"
          }
        ),
        stage: "oauth_redirect"
      });
      setErrorMessage(err instanceof Error ? err.message : i18n._(
        /*i18n*/
        {
          id: "MeOzna"
        }
      ));
    }
  };
  const retryCaptcha = () => {
    setErrorMessage(null);
    setCaptchaFailed(false);
    resetCaptcha();
  };
  const altchaChallengeUrl = captchaConfig?.provider === "altcha" ? new URL(captchaConfig.altchaChallengeUrl, getBackendUrl()).href : null;
  const emailHeading = /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-text-primary text-ui-display", children: i18n._(
      /*i18n*/
      {
        id: "6jfS51"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-tertiary tracking-tight", children: i18n._(
      /*i18n*/
      {
        id: "2A27L7"
      }
    ) })
  ] });
  const otpHeading = /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-text-primary text-ui-display", children: i18n._(
      /*i18n*/
      {
        id: "_jtijH"
      }
    ) }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-tertiary tracking-tight", children: [
      i18n._(
        /*i18n*/
        {
          id: "UzJq7E"
        }
      ),
      " ",
      email$1
    ] })
  ] });
  const headingPanels = [emailHeading, otpHeading];
  const formPanels = [/* @__PURE__ */ jsxRuntimeExports.jsx(EmailForm, { email: email$1, emailInputRef, errorMessage: step === "email" ? errorMessage : null, googleNotice, googlePending, isEmailValid, isLoading, lastUsedMethod, layout: emailLayout, onDismissError: () => setErrorMessage(null), onEmailChange: (value) => {
    setShowConfirmPopover(false);
    setEmail(value);
  }, onGoogleSignIn: handleGoogleSignIn, onSubmit: handleSubmitEmail, revealEmail }, "email"), /* @__PURE__ */ jsxRuntimeExports.jsx("div", { ref: otpContainerRef, children: /* @__PURE__ */ jsxRuntimeExports.jsx(OtpForm, { devOtp, email: email$1, errorMessage: step === "otp" ? errorMessage : null, isLoading, onBack: handleBackToEmail, onChange: setOtpValue, onResend: handleResendOtp, onVerify: handleVerifyOtp, value: otpValue }) }, "otp")];
  return /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: `w-full ${compact ? "" : "pb-8"}`, children: [
    !compact && /* @__PURE__ */ jsxRuntimeExports.jsx(Slider, { activeIndex, className: "text-center", panels: headingPanels }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(Slider, { activeIndex, panels: formPanels }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: `overflow-hidden transition-all duration-300 ease-in-out ${showConfirmPopover ? "max-h-40 opacity-100" : "max-h-0 opacity-0"} ${compact ? "" : "relative z-20"}`, children: /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: compact ? "px-2 pt-3" : "px-4 pt-2", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "bg-surface-tint space-y-3 rounded-lg p-3", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-ui-control", children: [
        i18n._(
          /*i18n*/
          {
            id: "qd55ra"
          }
        ),
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx("strong", { className: "break-all", children: email$1 }),
        "?"
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "flex gap-2", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "rounded-control flex-1", disabled: isLoading, onClick: () => {
          setShowConfirmPopover(false);
          setEmail("");
          setTimeout(() => emailInputRef.current?.focus(), 0);
        }, type: "button", variant: "ghost", children: i18n._(
          /*i18n*/
          {
            id: "7uJvRa"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "rounded-control flex-1 bg-[#dc7036] text-white shadow-none hover:bg-[#dc7036]/90", disabled: isLoading, onClick: handleConfirmNewAccount, ref: createButtonRef, type: "button", children: i18n._(
          /*i18n*/
          {
            id: "hYgDIe"
          }
        ) })
      ] })
    ] }) }) }),
    shouldRenderCaptcha && captchaConfig?.provider === "altcha" && altchaChallengeUrl && // px-2 matches the Slider panel padding so the widget's edges line
    // up with the form controls above it.
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mt-3 flex flex-col items-center gap-2 px-2", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(reactExports.Suspense, { fallback: null, children: /* @__PURE__ */ jsxRuntimeExports.jsx(Altcha, { challengeUrl: altchaChallengeUrl, onError: () => setCaptchaFailed(true), onVerified: () => {
        setCaptchaFailed(false);
        setErrorMessage(null);
      }, ref: altchaRef }) }),
      captchaFailed && /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-tertiary hover:text-text-primary h-auto px-0 py-0 text-xs", onClick: retryCaptcha, size: "sm", type: "button", variant: "link", children: i18n._(
        /*i18n*/
        {
          id: "ak4q13"
        }
      ) })
    ] })
  ] });
}
function isMcpOAuthContinuationFetchFailure(err) {
  if (!(err instanceof TypeError)) return false;
  return !!mcpOAuthAuthorizeContinuation() && /fetch/i.test(err.message);
}
function mcpOAuthAuthorizeContinuation() {
  const params = new URLSearchParams(window.location.search);
  if (params.get("response_type") !== "code") return null;
  if (!params.get("client_id") || !params.get("redirect_uri")) return null;
  return `${getBackendUrl()}auth/mcp/authorize?${params.toString()}`;
}
const authSectionClassName = "relative flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6";
const BROWSER_HANDOFF_TIMEOUT_MS = 12e4;
const BROWSER_RETURN_HINT_MS = 15e3;
function Authenticate() {
  const {
    locale
  } = useEditorI18n();
  const navigate = useNavigate();
  const {
    user
  } = useOptionalUser();
  const [searchParams] = useSearchParams();
  const [authStep, setAuthStep] = reactExports.useState("email");
  const authTrackedRef = reactExports.useRef(false);
  const transitionToAgentOnboarding = Boolean(user && shouldOfferAgentOnboarding(user.id));
  reactExports.useEffect(() => {
    if (user) return;
    void loadAgentOnboardingPresence().catch(() => void 0);
  }, [user]);
  reactExports.useEffect(() => {
    if (!user) return;
    if (!authTrackedRef.current) {
      authTrackedRef.current = true;
      completePendingAuthAttempt(user);
    }
    const redirect = safeRedirect(searchParams.get("redirect")) ?? "/";
    if (!transitionToAgentOnboarding) {
      navigate(redirect, {
        replace: true
      });
      return;
    }
    navigate(`${"/agent-onboarding"}?redirect=${encodeURIComponent(redirect)}`, {
      replace: true
    });
  }, [navigate, searchParams, transitionToAgentOnboarding, user]);
  if (user) return null;
  return /* @__PURE__ */ jsxRuntimeExports.jsx(AuthShell, { header: "language-only", children: /* @__PURE__ */ jsxRuntimeExports.jsx("section", { className: authSectionClassName, children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "animate-in fade-in slide-in-from-bottom-2 w-full max-w-[26rem] duration-500 ease-out", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx(WelcomePanel, { authStep }),
    /* @__PURE__ */ jsxRuntimeExports.jsx(SignInCard, { authStep, locale, onStepChange: setAuthStep })
  ] }) }) });
}
function completePendingAuthAttempt(user) {
  const attempt = readAuthAttempt();
  if (!attempt) return;
  rememberCompletedAuthMethod(attempt.method);
  clearAuthAttempt();
  ingestAuth({
    authAttemptId: attempt.attemptId,
    authIntent: attempt.intent,
    authMethod: attempt.method,
    authStage: "session_established",
    eventName: authEventName(attempt.intent),
    eventPhase: "completed",
    outcome: "success",
    userId: user.id
  });
  if (attempt.intent === "signup" || isRecentlyCreated(user)) {
    track("auth_signup_context_captured", {
      auth_method: attempt.method,
      user_id: user.id
    }, INSTANT_DELIVERY);
    track("auth_flow_completed", {
      flow_type: "signup",
      outcome: "success",
      user_id: user.id
    }, INSTANT_DELIVERY);
    return;
  }
  track("auth_login_completed", {
    auth_method: attempt.method,
    is_new_user: false,
    status: "success",
    user_id: user.id
  }, INSTANT_DELIVERY);
  track("auth_flow_completed", {
    flow_type: "login",
    outcome: "success",
    user_id: user.id
  }, INSTANT_DELIVERY);
}
function desktopHandoffErrorMessage(error) {
  if (error === "invalid_or_expired") {
    return i18n._(
      /*i18n*/
      {
        id: "s0rkwd"
      }
    );
  }
  return i18n._(
    /*i18n*/
    {
      id: "9zKIfT"
    }
  );
}
function SignInCard({
  authStep,
  locale,
  onStepChange
}) {
  useLingui();
  const handoff = reactExports.useSyncExternalStore(subscribeDesktopAuthHandoff, getDesktopAuthHandoffState, getDesktopAuthHandoffState);
  const [browserStatus, setBrowserStatus] = reactExports.useState("idle");
  const [googleUnreachable, setGoogleUnreachable] = reactExports.useState(false);
  const [returnHintVisible, setReturnHintVisible] = reactExports.useState(false);
  const browserOpenedAtRef = reactExports.useRef(null);
  const emailExchangeRef = reactExports.useRef(false);
  const mountedRef = reactExports.useRef(false);
  const browserAttemptRef = reactExports.useRef(0);
  const landingUrl = "https://chatcut.io";
  const [lastUsedMethod] = reactExports.useState(readLastAuthMethod);
  reactExports.useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeDesktopAuthHandoff(() => {
      if (getDesktopAuthHandoffState().status === "idle") return;
      browserAttemptRef.current += 1;
      setBrowserStatus("idle");
      setGoogleUnreachable(false);
    });
    return () => {
      mountedRef.current = false;
      browserAttemptRef.current += 1;
      unsubscribe();
    };
  }, []);
  reactExports.useEffect(() => {
    if (handoff.status !== "verifying" || emailExchangeRef.current) return;
    const openedAt = browserOpenedAtRef.current;
    track("auth_desktop_handoff_received", {
      ms_since_browser_opened: openedAt === null ? null : Math.round(performance.now() - openedAt)
    }, INSTANT_DELIVERY);
  }, [handoff.status]);
  reactExports.useEffect(() => {
    if (browserStatus !== "waiting") return;
    const timer = setTimeout(() => {
      setBrowserStatus("timeout");
    }, BROWSER_HANDOFF_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [browserStatus]);
  reactExports.useEffect(() => {
    if (browserStatus !== "waiting") {
      setReturnHintVisible(false);
      return;
    }
    const timer = setTimeout(() => {
      setReturnHintVisible(true);
      track("auth_browser_fallback_shown", {
        reason: "no_return"
      });
    }, BROWSER_RETURN_HINT_MS);
    return () => clearTimeout(timer);
  }, [browserStatus]);
  const beginBrowserAttempt = () => {
    const status = getDesktopAuthHandoffState().status;
    if (!mountedRef.current || status === "verifying" || status === "authenticated") {
      return null;
    }
    resetDesktopAuthHandoffState();
    browserAttemptRef.current += 1;
    return browserAttemptRef.current;
  };
  const isCurrentBrowserAttempt = (attempt) => mountedRef.current && browserAttemptRef.current === attempt && getDesktopAuthHandoffState().status === "idle";
  const openBrowser = (attempt) => {
    if (!isCurrentBrowserAttempt(attempt)) return;
    setBrowserStatus("opening");
    const electron = getDesktopBridge();
    if (!electron) {
      setBrowserStatus("error");
      return;
    }
    browserOpenedAtRef.current = performance.now();
    electron.auth.signIn({
      flow: "google",
      locale
    }).then(() => {
      if (isCurrentBrowserAttempt(attempt)) setBrowserStatus("waiting");
    }).catch(() => {
      if (isCurrentBrowserAttempt(attempt)) setBrowserStatus("error");
    });
  };
  const probeThenOpenBrowser = async (attempt) => {
    setBrowserStatus("probing");
    const result = await getDesktopBridge()?.auth.probeGoogle?.().catch(() => null);
    if (!isCurrentBrowserAttempt(attempt)) return;
    if (result) {
      track("auth_google_reachability_checked", {
        duration_ms: result.durationMs,
        reachable: result.reachable,
        ...!result.reachable && {
          error_class: result.errorClass,
          error_message: result.errorMessage
        }
      });
    }
    if (result && !result.reachable) {
      setBrowserStatus("idle");
      setGoogleUnreachable(true);
      track("auth_browser_fallback_shown", {
        reason: "google_unreachable"
      });
      return;
    }
    openBrowser(attempt);
  };
  const openBrowserSignIn = () => {
    const attempt = beginBrowserAttempt();
    if (attempt === null) return;
    if (googleUnreachable) {
      track("auth_browser_fallback_clicked", {
        action: "google_anyway"
      });
      setGoogleUnreachable(false);
      openBrowser(attempt);
      return;
    }
    void probeThenOpenBrowser(attempt);
  };
  const reopenBrowser = () => {
    const attempt = beginBrowserAttempt();
    if (attempt === null) return;
    track("auth_browser_fallback_clicked", {
      action: "reopen_browser"
    });
    openBrowser(attempt);
  };
  const completeEmailSignIn = async ({
    token
  }) => {
    emailExchangeRef.current = true;
    try {
      return await signInDesktopWithSessionToken(token ?? "");
    } finally {
      emailExchangeRef.current = false;
    }
  };
  const handoffError = handoff.status === "error" ? desktopHandoffErrorMessage(handoff.error) : null;
  const googlePending = handoff.status === "verifying" || handoff.status === "authenticated" || handoff.status !== "error" && (browserStatus === "opening" || browserStatus === "probing" || browserStatus === "waiting");
  const errorMessage = handoffError ?? (browserStatus === "error" ? i18n._(
    /*i18n*/
    {
      id: "HTpp9o"
    }
  ) : null) ?? (browserStatus === "timeout" ? i18n._(
    /*i18n*/
    {
      id: "hmyKsI"
    }
  ) : null);
  return /* @__PURE__ */ jsxRuntimeExports.jsxs(jsxRuntimeExports.Fragment, { children: [
    errorMessage && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "text-destructive text-ui-control mt-2 mb-4 text-center", role: "alert", children: errorMessage }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "border-divider/70 bg-auth-panel relative rounded-lg border px-5 py-5 shadow-none sm:px-6 sm:py-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsx(AuthStep, { compact: true, googleNotice: googleUnreachable ? i18n._(
        /*i18n*/
        {
          id: "7Z8Q8h"
        }
      ) : null, googlePending, intent: null, lastUsedMethod, onAuthSuccess: () => {
      }, onGoogleSignIn: openBrowserSignIn, onOtpVerified: completeEmailSignIn, onStepChange, revealEmail: googleUnreachable }),
      authStep === "email" && returnHintVisible && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-text-secondary text-ui-label mt-3 text-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(Trans, { .../*i18n*/
      {
        id: "Nwq2DH",
        components: {
          0: /* @__PURE__ */ jsxRuntimeExports.jsx(Button, { className: "text-text-primary text-ui-label h-auto px-0 py-0 underline underline-offset-[3px]", onClick: reopenBrowser, size: "sm", type: "button", variant: "link" })
        }
      } }) }),
      authStep === "email" && /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "text-text-tertiary text-ui-label mt-5 text-center whitespace-nowrap", children: [
        i18n._(
          /*i18n*/
          {
            id: "Eyl-XW"
          }
        ),
        " ",
        /* @__PURE__ */ jsxRuntimeExports.jsx("a", { className: "text-text-secondary hover:text-text-primary underline-offset-[3px] transition-colors duration-150 hover:underline", href: localizeExternalUrl(landingUrl, "/terms", locale), children: i18n._(
          /*i18n*/
          {
            id: "CQGeGr"
          }
        ) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("span", { "aria-hidden": true, className: "mx-1.5", children: "·" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("a", { className: "text-text-secondary hover:text-text-primary underline-offset-[3px] transition-colors duration-150 hover:underline", href: localizeExternalUrl(landingUrl, "/privacy", locale), children: i18n._(
          /*i18n*/
          {
            id: "LcET2C"
          }
        ) })
      ] })
    ] })
  ] });
}
function WelcomePanel({
  authStep
}) {
  useLingui();
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "mb-7 flex flex-col items-center text-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "font-display text-text-primary text-ui-display text-balance", children: authStep === "otp" ? i18n._(
    /*i18n*/
    {
      id: "v4fiSg"
    }
  ) : i18n._(
    /*i18n*/
    {
      id: "klH6ct"
    }
  ) }) });
}
export {
  BROWSER_RETURN_HINT_MS,
  Authenticate as default
};
