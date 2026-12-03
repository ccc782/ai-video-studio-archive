import { c as $, a as D, r as v, b as N, v as _ } from "./update-trust-DnrPwQlR.js";
import * as b from "electron";
import { app as n, dialog as R } from "electron";
import c from "node:path";
import { pathToFileURL as j } from "node:url";
import { createHash as E } from "node:crypto";
import l from "node:fs";
const w = [
  /^--inspect(-brk|-port|-publish-uid)?$/,
  /^--debug(-brk|-port)?$/,
  /^--remote-debugging-(port|pipe|address)$/,
  /^--remote-allow-origins$/,
  /^--js-flags$/,
  /^--expose[-_]gc$/,
  /^--allow-natives-syntax$/,
  /^--require$/,
  /^-r$/,
  /^--import$/,
  /^--loader$/,
  /^--experimental-loader$/,
  /^--no-sandbox$/,
  /^--disable-web-security$/,
  /^--auto-open-devtools-for-tabs$/,
  /^--user-data-dir$/
];
function L(r, t, a) {
  if (!a) return null;
  for (const i of r.slice(1)) {
    if (!i.startsWith("-")) continue;
    const o = i.split("=")[0].toLowerCase();
    if (w.some((p) => p.test(o))) return `launch argument ${o}`;
  }
  return typeof t.ELECTRON_RUN_AS_NODE == "string" && t.ELECTRON_RUN_AS_NODE !== "" ? "environment ELECTRON_RUN_AS_NODE" : String(t.NODE_OPTIONS ?? "").split(/\s+/).filter(Boolean).map((i) => i.split("=")[0].toLowerCase()).some((i) => w.some((o) => o.test(i))) ? "environment NODE_OPTIONS" : null;
}
const S = "overlay-inventory.json", I = "adudir.overlay-inventory/1", A = /* @__PURE__ */ new Set(["version.json", "package.json", ".starting", S]), P = `{"type":"module"}
`, x = /\.(png|jpe?g|webp|gif|avif|bmp|ico|mp3|m4a|aac|wav|flac|ogg|oga|opus|aiff?|caf|mp4|mov|m4v|webm|mkv|woff2?|ttf|otf)$/i;
function U(r) {
  return new Promise((t, a) => {
    const e = E("sha256");
    l.createReadStream(r).on("error", a).on("data", (i) => e.update(i)).on("end", () => t(e.digest("hex")));
  });
}
function C(r) {
  const t = [], a = (e) => {
    for (const i of l.readdirSync(c.join(r, e), { withFileTypes: !0 })) {
      const o = e ? `${e}/${i.name}` : i.name;
      i.isSymbolicLink() ? t.push({ rel: o, link: !0 }) : i.isDirectory() ? a(o) : t.push({ rel: o, link: !1 });
    }
  };
  return a(""), t;
}
async function F(r, t, a = {}) {
  const e = a.required !== !1, i = a.log ?? (() => {
  });
  let o;
  try {
    o = JSON.parse(l.readFileSync(c.join(r, S), "utf8"));
  } catch {
    return e ? { ok: !1, why: "no signed file inventory" } : { ok: !0 };
  }
  const p = t(o);
  if (p !== "valid") return e ? { ok: !1, why: `inventory signature ${p}` } : { ok: !0 };
  if (o.profile !== I || !o.files || typeof o.files != "object") return { ok: !1, why: "not an overlay inventory" };
  let d;
  try {
    d = JSON.parse(l.readFileSync(c.join(r, "version.json"), "utf8"));
  } catch {
    return { ok: !1, why: "no version.json" };
  }
  if (d.version !== o.version || d.minNativeVersion !== o.minNativeVersion) return { ok: !1, why: "version.json is not the inventory's" };
  try {
    if (l.readFileSync(c.join(r, "package.json"), "utf8") !== P) return { ok: !1, why: "package.json changed" };
  } catch {
    return { ok: !1, why: "no package.json" };
  }
  const h = new Map(Object.entries(
    /** @type {Record<string, { sha256: string, size: number }>} */
    o.files
  )), m = /* @__PURE__ */ new Set();
  for (const { rel: s, link: O } of C(r)) {
    if (A.has(s)) continue;
    const g = s.split("/");
    if (g.includes("__pycache__") || g.at(-1) === ".DS_Store") {
      l.rmSync(c.join(r, s), { force: !0 }), i(`removed ${s}`);
      continue;
    }
    if (O) return { ok: !1, why: `${s} is a link` };
    const u = h.get(s);
    if (!u) return { ok: !1, why: `${s} is not in the signed inventory` };
    const y = l.statSync(c.join(r, s)).size;
    if (y !== u.size)
      return { ok: !1, why: `${s} is not the signed file (size) expected=${u.size} actual=${y} delta=${y - u.size} bytes` };
    if (!x.test(s) && await U(c.join(r, s)) !== u.sha256) return { ok: !1, why: `${s} is not the signed file` };
    m.add(s);
  }
  for (const s of h.keys()) if (!m.has(s)) return { ok: !1, why: `${s} is missing` };
  return { ok: !0 };
}
const f = process;
{
  const r = L(process.argv, process.env, n.isPackaged === !0);
  r && (console.error(`[launch-guard] refused: ${r}`), n.exit(1), process.exit(1));
}
process.env.ADUDIR_DISPLAY_COLOR !== "system" && n.commandLine?.appendSwitch?.("force-color-profile", "srgb");
n.commandLine?.appendSwitch?.("enable-features", "PlatformHEVCDecoderSupport");
n.whenReady?.().then(() => {
  try {
    console.info("[display] colour space", JSON.stringify(b.screen?.getPrimaryDisplay().colorSpace));
  } catch {
  }
});
async function T() {
  if (f.adudirOverlayMain || !n.isPackaged) {
    await import("./main-runtime-yLvTXQz_.js").then((e) => e.m);
    return;
  }
  const r = n.getPath("userData");
  let t = null;
  try {
    t = D(r, n.getVersion(), (e, i, o) => {
      Object.assign(process, { adudirDeferredHotUpdate: { version: e, code: i, operation: o } });
    });
  } catch (e) {
    console.error("[hot-update] overlay recovery failed; using native application", e);
  }
  if (!t) {
    f.adudirOverlayDisabled = !0, await import("./main-runtime-yLvTXQz_.js").then((e) => e.m);
    return;
  }
  const a = await F(t, (e) => _(e), { log: (e) => console.warn(`[hot-update] ${e}`) }).catch((e) => ({ ok: !1, why: String(e) }));
  if (!a.ok) {
    console.error(`[hot-update] overlay rejected, starting the app's own files: ${a.why}`);
    try {
      v(r, `files are not the signed ones: ${a.why}`);
    } catch (e) {
      console.error("[hot-update] quarantine failed", e);
    }
    f.adudirOverlayDisabled = !0, await import("./main-runtime-yLvTXQz_.js").then((e) => e.m);
    return;
  }
  f.adudirOverlayMain = t;
  try {
    N(t), await import(j(c.join(t, "dist-electron", "main.js")).href);
  } catch (e) {
    console.error("[hot-update] overlay startup failed; restoring previous application", e), v(r, String(e?.message ?? e)), n.relaunch(), n.exit(1);
  }
}
const k = "--force-color-profile=srgb", q = process.platform === "darwin" && n.isPackaged === !0 && process.env.ADUDIR_DISPLAY_COLOR !== "system" && process.env.ADUDIR_SRGB_RELAUNCHED !== "1" && !process.argv.includes(k);
if (!n.requestSingleInstanceLock()) n.quit();
else if (q) {
  const r = [];
  n.on("open-file", (t, a) => {
    t.preventDefault(), r.includes(a) || r.push(a);
  }), n.whenReady().then(() => {
    if (f.adudirOverlayMain)
      try {
        $(f.adudirOverlayMain);
      } catch {
      }
    process.env.ADUDIR_SRGB_RELAUNCHED = "1", n.relaunch({ args: [...process.argv.slice(1).filter((t) => !r.includes(t)), k, ...r] }), n.exit(0);
  });
} else
  try {
    await T();
  } catch (r) {
    console.error("[hot-update] application startup failed", r), R.showErrorBox("阿杜导演启动失败", String(r)), n.exit(1);
  }
//# sourceMappingURL=main.js.map
