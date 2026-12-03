import { app as y } from "electron";
import h from "path";
import D from "os";
import Y from "node:crypto";
import i from "node:fs";
import K from "node:os";
import a from "node:path";
import L from "fs";
import _ from "crypto";
function H(e, t = process.platform) {
  if (e === null) return null;
  const r = t === "win32" ? h.win32 : h.posix;
  if (!e || e.includes("\0") || !r.isAbsolute(e))
    throw new Error("--adudir-profile-directory requires an absolute directory");
  return r.normalize(e);
}
const O = "ADuDir";
function N() {
  if (process.platform === "win32") {
    const t = process.env.LOCALAPPDATA || h.join(D.homedir(), "AppData", "Local");
    return h.join(t, O);
  }
  if (process.platform === "darwin") return h.join(D.homedir(), "Library", "Application Support", O);
  const e = process.env.XDG_DATA_HOME || h.join(D.homedir(), ".local", "share");
  return h.join(e, O);
}
function Ie() {
  return h.resolve(y.getPath("userData")) === h.resolve(N());
}
function J(e, t = {}) {
  const r = t.home ?? K.homedir(), n = t.deviceOf ?? X, o = n(a.resolve(e)), c = n(r);
  if (o === null || c === null || o === c) return null;
  const s = Y.createHash("sha256").update(a.resolve(e)).digest("hex").slice(0, 16);
  return a.join(q(r, t.platform ?? process.platform, t.env ?? process.env), "ADuDir", "chromium-profiles", s);
}
function q(e, t, r) {
  return t === "darwin" ? a.join(e, "Library", "Caches") : t === "win32" ? r.LOCALAPPDATA || a.join(e, "AppData", "Local") : r.XDG_CACHE_HOME || a.join(e, ".cache");
}
function X(e) {
  for (let t = e; ; t = a.dirname(t)) {
    try {
      return i.statSync(t).dev;
    } catch {
    }
    if (a.dirname(t) === t) return null;
  }
}
let S = null;
const Z = 64 * 1024 * 1024;
let A = 0;
function Pe(e) {
  S = e;
  try {
    A = L.statSync(e).size;
  } catch {
    A = 0;
  }
}
function W(e) {
  if (!(!S || A + e <= Z)) {
    try {
      L.renameSync(S, S.replace(/\.log$/, "") + ".1.log");
    } catch {
    }
    A = 0;
  }
}
function Q() {
  const e = /* @__PURE__ */ new Date(), t = (r, n = 2) => String(r).padStart(n, "0");
  return `${e.getFullYear()}-${t(e.getMonth() + 1)}-${t(e.getDate())} ${t(e.getHours())}:${t(e.getMinutes())}:${t(e.getSeconds())},${t(e.getMilliseconds(), 3)}`;
}
function ee(e, t, r) {
  if (!S)
    return;
  const n = `${Q()} - ${e} - [${t}] ${r}
`;
  try {
    const o = Buffer.byteLength(n, "utf-8");
    W(o), L.appendFileSync(S, n, "utf-8"), A += o;
  } catch {
  }
}
let $ = !1;
for (const e of [process.stdout, process.stderr]) e?.on?.("error", () => {
  $ = !0;
});
function U(e, t, r) {
  if (!$)
    try {
      console[t](r);
    } catch {
      $ = !0;
    }
  ee(e, "Electron", r);
}
const De = {
  info: (e) => U("INFO", "log", e),
  warn: (e) => U("WARNING", "warn", e),
  error: (e) => U("ERROR", "error", e),
  debug: (e) => U("DEBUG", "log", e)
};
function te() {
  const e = H(
    y.commandLine.hasSwitch("adudir-profile-directory") ? y.commandLine.getSwitchValue("adudir-profile-directory") : null
  );
  if (e) return e;
  if (!y.isPackaged) {
    const t = process.env.ADUDIR_APP_DATA_DIR;
    if (t) return h.resolve(t);
  }
  return N();
}
y.setPath("userData", te());
y.commandLine.hasSwitch("adudir-profile-directory") && y.setPath("sessionData", y.getPath("userData"));
const R = J(y.getPath("userData"));
R && y.setPath("sessionData", R);
function Oe() {
  return y.getPath("userData");
}
const $e = "https://www.adudir.com/update", re = "https://www.adudir.com/", je = [
  "hot-update",
  "hot-update-pending",
  "hot-update-previous",
  "hot-update-tmp",
  "hot-update-failed",
  "hot-update-pending-failed",
  "hot-update-pending-previous",
  "hot-update-patch.tar.gz"
];
function g(e) {
  return typeof e != "string" || e.length > 128 || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(e) ? !1 : !e.split("+")[0].split("-").slice(1).join("-").split(".").some((r) => /^0\d+$/.test(r));
}
function w(e, t) {
  if (!g(e) || !g(t)) throw new Error("Invalid update version");
  const r = (l) => l.split("+")[0].split(/-(.*)/s).filter(Boolean), [n, o] = r(e), [c, s] = r(t), u = n.split(".").map(BigInt), m = c.split(".").map(BigInt);
  for (let l = 0; l < 3; l++) if (u[l] !== m[l]) return u[l] > m[l] ? 1 : -1;
  if (o === s) return 0;
  if (!o || !s) return o ? -1 : 1;
  const p = o.split("."), v = s.split(".");
  for (let l = 0; l < Math.max(p.length, v.length); l++) {
    if (p[l] === v[l]) continue;
    if (p[l] === void 0 || v[l] === void 0) return p[l] === void 0 ? -1 : 1;
    const P = /^\d+$/.test(p[l]), F = /^\d+$/.test(v[l]);
    return P && F ? BigInt(p[l]) > BigInt(v[l]) ? 1 : -1 : P !== F ? P ? -1 : 1 : p[l] > v[l] ? 1 : -1;
  }
  return 0;
}
function Le(e = process.platform, t = process.arch) {
  return `${e}-${t}`;
}
function _e(e, t) {
  if (!e || typeof e != "object" || !g(e.version) || !g(e.minNativeVersion)) throw new Error("Invalid update manifest version");
  if (t !== void 0 && e.platform !== t) throw new Error(`Update manifest is for ${e.platform ?? "no platform"}, not ${t}`);
  const r = (n) => n && typeof n.url == "string" && Number.isSafeInteger(n.size) && n.size > 0;
  if (!e.hotUpdate && !e.fullUpdate) throw new Error("Update manifest has no artifacts");
  if (e.fullUpdate && !r(e.fullUpdate)) throw new Error("Invalid full update artifact");
  if (e.hotUpdate) {
    const n = e.hotUpdate;
    if (!r(n) || !/^[a-f0-9]{64}$/.test(n.sha256) || !Array.isArray(n.components) || n.components.length !== 3 || !["dist", "dist-electron", "backend"].every((o) => n.components.includes(o)))
      throw new Error("Invalid hot update artifact or components");
  }
}
function be(e) {
  return e.fullUpdate?.url || re;
}
function B(e) {
  try {
    i.unlinkSync(e);
  } catch {
    i.rmdirSync(e);
  }
}
function d(e) {
  let t;
  try {
    t = i.lstatSync(e);
  } catch {
    return;
  }
  if (t.isSymbolicLink()) {
    B(e);
    return;
  }
  if (!t.isDirectory()) {
    i.rmSync(e, { force: !0 });
    return;
  }
  for (const r of i.readdirSync(e)) d(a.join(e, r));
  i.rmdirSync(e);
}
function ne(e) {
  let t;
  try {
    t = i.lstatSync(e);
  } catch {
    return 0;
  }
  if (t.isSymbolicLink())
    return B(e), 1;
  if (!t.isDirectory()) return 0;
  let r = 0;
  for (const n of i.readdirSync(e)) r += ne(a.join(e, n));
  return r;
}
const T = /* @__PURE__ */ new Set(["EPERM", "EACCES", "EBUSY"]);
function f(e, t, r = {}) {
  const n = r.rename ?? i.renameSync;
  if ((r.platform ?? process.platform) !== "win32") {
    n(e, t);
    return;
  }
  const o = r.wait ?? ((c) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, c));
  for (let c = 0; ; c++)
    try {
      n(e, t);
      return;
    } catch (s) {
      if (c >= 9 || !T.has(
        /** @type {NodeJS.ErrnoException} */
        s?.code ?? ""
      )) throw s;
      o(Math.min(50 * 2 ** c, 500));
    }
}
const ie = ["dist/index.html", "dist-electron/main.js", "dist-electron/preload.js", "backend/pyproject.toml", "backend/app_factory.py"];
function k(e) {
  for (const r of ie) {
    const n = i.lstatSync(a.join(e, r));
    if (!n.isFile() || n.isSymbolicLink() || n.size === 0) throw new Error(`Incomplete update: ${r}`);
  }
  const t = JSON.parse(i.readFileSync(a.join(e, "version.json"), "utf8"));
  if (!g(t.version) || !g(t.minNativeVersion)) throw new Error("Invalid overlay version");
  return t;
}
function I(e) {
  return {
    active: a.join(e, "hot-update"),
    pending: a.join(e, "hot-update-pending"),
    previous: a.join(e, "hot-update-previous")
  };
}
function oe(e) {
  const t = I(e);
  !i.existsSync(t.active) && i.existsSync(t.previous) && f(t.previous, t.active);
  const r = `${t.previous}-parked`;
  if (!(process.platform !== "win32" || !i.existsSync(r))) {
    if (!i.existsSync(t.active) && !i.existsSync(t.previous)) f(r, t.active);
    else if (!i.existsSync(t.pending))
      try {
        i.existsSync(t.previous) ? d(r) : f(r, t.previous);
      } catch {
      }
  }
}
function j(e) {
  const t = `${e.previous}-parked`;
  !i.existsSync(e.previous) && i.existsSync(t) && f(t, e.previous);
}
function se(e) {
  if (process.platform !== "win32") return M(e.pending, e.active, e.previous);
  j(e);
  const t = `${e.previous}-parked`;
  i.existsSync(e.active) && i.existsSync(e.previous) && (i.existsSync(t) && d(t), f(e.previous, t));
  let r = !1;
  try {
    i.existsSync(e.active) && (f(e.active, e.previous), r = !0), f(e.pending, e.active);
  } catch (n) {
    try {
      r && f(e.previous, e.active), j(e);
    } catch (o) {
      n.overlayRecoveryOperation = z(o, e);
    }
    throw n;
  }
  try {
    d(t);
  } catch {
  }
}
function z(e, t) {
  const r = { ...t, parked: `${t.previous}-parked` }, n = (s) => typeof s != "string" ? null : Object.keys(r).find((u) => s === r[u] || s.startsWith(r[u] + a.sep)), o = n(e.path), c = n(e.dest);
  return e.syscall === "rename" && o && c ? `rename ${o} to ${c}` : o === "parked" ? "clean obsolete rollback copy" : "promote pending update";
}
function M(e, t, r) {
  let n = !1;
  i.existsSync(t) && (i.existsSync(r) && d(r), f(t, r), n = !0);
  try {
    f(e, t);
  } catch (o) {
    throw n && f(r, t), o;
  }
}
function xe(e, t) {
  k(e), i.writeFileSync(a.join(e, "package.json"), `{"type":"module"}
`);
  const r = I(t), n = `${r.pending}-previous`;
  !i.existsSync(r.pending) && i.existsSync(n) && f(n, r.pending), M(e, r.pending, n);
  try {
    d(n);
  } catch (o) {
    console.warn("[hot-update] old pending overlay cleanup deferred", o);
  }
}
function ae(e, t, r) {
  oe(e);
  const n = I(e), o = `${n.pending}-previous`;
  if (!i.existsSync(n.pending) && i.existsSync(o) && f(o, n.pending), i.existsSync(n.pending)) {
    let s;
    try {
      s = k(n.pending);
    } catch (u) {
      console.error("[hot-update] rejected incomplete pending overlay", u), C(n.pending, `incomplete: ${u instanceof Error ? u.message : String(u)}`);
    }
    if (s) {
      if (w(s.version, t) <= 0) d(n.pending);
      else if (w(s.minNativeVersion, t) <= 0) {
        let u = t;
        try {
          u = k(n.active).version;
        } catch {
        }
        if (w(s.version, u) > 0)
          try {
            se(n);
          } catch (m) {
            const p = (
              /** @type {NodeJS.ErrnoException} */
              m?.code
            );
            if (process.platform !== "win32" || !p || !T.has(p)) throw m;
            const v = z(m, n);
            r?.(s.version, p, m.overlayRecoveryOperation ? `${v}, recovery failed at ${m.overlayRecoveryOperation}` : v);
          }
        else d(n.pending);
      }
    }
  }
  if (!i.existsSync(n.active)) return null;
  let c;
  try {
    c = k(n.active);
  } catch (s) {
    return console.error("[hot-update] rejected incomplete active overlay", s), ce(e, `incomplete: ${s instanceof Error ? s.message : String(s)}`), i.existsSync(n.active) ? ae(e, t, r) : null;
  }
  return w(c.version, t) <= 0 ? (d(n.active), i.existsSync(n.previous) && d(n.previous), null) : w(c.minNativeVersion, t) > 0 ? null : n.active;
}
function ce(e, t = "rolled back") {
  const r = I(e);
  process.platform === "win32" && j(r), i.existsSync(r.active) && C(r.active, t), i.existsSync(r.previous) && f(r.previous, r.active);
}
function Fe(e) {
  const t = a.join(e, ".starting");
  if (i.existsSync(t)) throw new Error("Previous update startup did not complete");
  i.writeFileSync(t, "", { flag: "wx" });
}
function Re(e) {
  i.rmSync(a.join(e, ".starting"), { force: !0 });
}
function C(e, t) {
  let r = null;
  try {
    r = JSON.parse(i.readFileSync(a.join(e, "version.json"), "utf8")).version;
  } catch {
  }
  const n = `${e}-failed`;
  if (i.existsSync(n) && d(n), f(e, n), typeof r == "string" && g(r))
    try {
      ue(a.dirname(e), r, t);
    } catch (o) {
      console.error("[hot-update] could not remember the failed update", o);
    }
}
const V = "hot-update-failures.json", le = 2;
function b(e) {
  try {
    const t = JSON.parse(i.readFileSync(a.join(e, V), "utf8"));
    return Array.isArray(t) ? t.filter((r) => r && typeof r.version == "string" && Number.isInteger(r.count)) : [];
  } catch {
    return [];
  }
}
function G(e, t) {
  const r = a.join(e, V), n = `${r}.tmp`;
  i.writeFileSync(n, `${JSON.stringify(t.slice(-20), null, 2)}
`), i.renameSync(n, r);
}
function ue(e, t, r, n = /* @__PURE__ */ new Date()) {
  const o = b(e), c = o.find((u) => u.version === t), s = { version: t, count: (c?.count ?? 0) + 1, at: n.toISOString(), reason: String(r).replace(/\s+/g, " ").slice(0, 400), reported: !1 };
  return G(e, [...o.filter((u) => u.version !== t), s]), s;
}
function Ne(e) {
  return new Set(b(e).filter((t) => t.count >= le).map((t) => t.version));
}
function Be(e) {
  const t = b(e), r = t.filter((n) => !n.reported);
  return r.length && G(e, t.map((n) => ({ ...n, reported: !0 }))), r;
}
function E(e) {
  return Array.isArray(e) ? `[${e.map(E).join(",")}]` : e !== null && typeof e == "object" ? `{${Object.keys(e).sort().map((r) => `${JSON.stringify(r)}:${E(e[r])}`).join(",")}}` : JSON.stringify(e) ?? "null";
}
function fe(e) {
  const t = {
    version: e.version ?? "",
    minNativeVersion: e.minNativeVersion ?? "",
    hotUpdate: e.hotUpdate ? {
      url: e.hotUpdate.url,
      sha256: e.hotUpdate.sha256,
      size: e.hotUpdate.size,
      components: e.hotUpdate.components ?? []
    } : null,
    fullUpdate: e.fullUpdate ? { url: e.fullUpdate.url, size: e.fullUpdate.size } : null,
    // F2: cover releaseNotes so a MITM can't alter the user-shown "what's new"
    // text on an otherwise validly-signed manifest.
    releaseNotes: e.releaseNotes ?? "",
    // 总指挥 11-15: a per-platform manifest names its platform (darwin-arm64, win32-x64), signed with the rest so it
    // cannot be served to the other platform. Absent on the legacy manifest.json: those bytes, and the clients already
    // installed that read it, are unchanged.
    ...e.platform !== void 0 ? { platform: e.platform } : {}
  };
  return Buffer.from(E(t), "utf8");
}
function pe(e) {
  return Buffer.from(E({ profile: e.profile ?? "", version: e.version ?? "", minNativeVersion: e.minNativeVersion ?? "", files: e.files ?? {} }), "utf8");
}
function de(e) {
  return Buffer.from(E({ profile: "adudir.full-update/1", platform: e.platform, version: e.version, sha512: e.sha512, size: e.size }), "utf8");
}
const ye = [
  "adudir.com",
  "aduhelper.com",
  "openaicut.com"
];
function Te(e) {
  let t;
  try {
    t = new URL(e);
  } catch {
    return !1;
  }
  if (t.protocol !== "https:" || t.username || t.password) return !1;
  const r = t.hostname.toLowerCase();
  return ye.some(
    (n) => r === n || r.endsWith(`.${n}`)
  );
}
const x = [
  {
    keyId: "adudir-2026a",
    publicKeyPem: `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAyeSc55qyjyBcpUKZBsY+LHoXaXOTAGIs0LtgC9Gb8cU=
-----END PUBLIC KEY-----
`
  }
];
function he(e) {
  return e === "packaged" ? !0 : process.env.ADUDIR_REQUIRE_UPDATE_SIGNATURE === "1";
}
function ze(e, t = x) {
  if (t.length === 0) return "no_keys";
  if (!e.sig || !e.keyId) return "missing";
  const r = t.find((n) => n.keyId === e.keyId);
  if (!r) return "unknown_key";
  try {
    return _.verify(
      null,
      fe(e),
      r.publicKeyPem,
      Buffer.from(e.sig, "base64")
    ) ? "valid" : "invalid";
  } catch {
    return "invalid";
  }
}
function Me(e, t, r = x) {
  const n = e.fullUpdate;
  if (!n || typeof n.sig != "string" || typeof n.sha512 != "string" || typeof n.version != "string" || !Number.isSafeInteger(n.size)) return null;
  const o = r.find((c) => c.keyId === e.keyId);
  if (!o) return null;
  try {
    return _.verify(null, de({ platform: t, version: n.version, sha512: n.sha512, size: n.size }), o.publicKeyPem, Buffer.from(n.sig, "base64")) ? { version: n.version, sha512: n.sha512, size: n.size } : null;
  } catch {
    return null;
  }
}
function Ce(e, t) {
  return e === "valid" ? !0 : !he(t);
}
function Ve(e, t = x) {
  if (t.length === 0) return "no_keys";
  if (!e.sig || !e.keyId) return "missing";
  const r = t.find((n) => n.keyId === e.keyId);
  if (!r) return "unknown_key";
  try {
    return _.verify(null, pe(e), r.publicKeyPem, Buffer.from(e.sig, "base64")) ? "valid" : "invalid";
  } catch {
    return "invalid";
  }
}
export {
  Oe as A,
  re as F,
  le as O,
  $e as U,
  ae as a,
  Fe as b,
  Re as c,
  N as d,
  w as e,
  k as f,
  d as g,
  _e as h,
  Ie as i,
  ze as j,
  Ce as k,
  De as l,
  Ne as m,
  Te as n,
  I as o,
  Me as p,
  be as q,
  ce as r,
  xe as s,
  Be as t,
  Le as u,
  Ve as v,
  je as w,
  ne as x,
  ee as y,
  Pe as z
};
//# sourceMappingURL=update-trust-DnrPwQlR.js.map
