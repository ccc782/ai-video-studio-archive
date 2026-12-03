import { ipcMain as U, app as G } from "electron";
import { spawn as J } from "node:child_process";
import L from "node:crypto";
import z from "node:fs";
import F from "node:path";
import { h as X, g as A, q as Z, a as K, f as O } from "./main-runtime-yLvTXQz_.js";
import { l as N } from "./update-trust-DnrPwQlR.js";
const T = 300, C = /* @__PURE__ */ new Map();
let _ = !1;
function Q() {
  _ || (_ = !0, X("app-shot:ready", (r, t, e) => {
    const c = A();
    if (!c || r.sender !== c.webContents || typeof t != "string") return !1;
    const s = C.get(t);
    return s ? (C.delete(t), s(e && typeof e == "object" ? e : { ok: !1, error: "页面没有回答" }), !0) : !1;
  }), U.on("app-shot:switched", (r, t) => {
    const e = A();
    !e || r.sender !== e.webContents || typeof t != "string" || B.add(t);
  }));
}
const B = /* @__PURE__ */ new Set(), I = (r) => {
  try {
    return z.realpathSync(r);
  } catch {
    return F.resolve(r);
  }
};
function V(r) {
  const t = r && typeof r == "object" ? r : {}, e = {};
  if (t.project != null) {
    if (typeof t.project != "string" || !F.isAbsolute(t.project) || !z.existsSync(F.join(t.project, "composition.html"))) throw new Error("要截的工程不是一个工程文件夹（没有 composition.html）");
    e.project = t.project;
  }
  if (t.at != null) {
    if (typeof t.at != "number" || !Number.isFinite(t.at) || t.at < 0) throw new Error("时间点要是不小于 0 的秒数");
    e.at = t.at;
  }
  if (t.clip != null) {
    if (typeof t.clip != "string" || !/^[\w.:-]{1,120}$/.test(t.clip)) throw new Error("片段编号无效");
    e.clip = t.clip;
  }
  if (t.preview === !0 && (e.preview = !0), t.captions === !1 && (e.captions = !1), t.inspect != null) {
    if (typeof t.inspect != "string" || !/^[\w.:-]{1,120}$/.test(t.inspect)) throw new Error("要检查的片段编号无效");
    e.inspect = t.inspect;
  }
  if (t.panel != null) {
    if (t.panel !== "properties" && t.panel !== "assistant") throw new Error("右栏页只能是 properties（属性）或 assistant（阿杜）");
    e.panel = t.panel;
  }
  if (e.inspect && e.panel === "assistant") throw new Error("检查片段要在「属性」页：--inspect 不能和 --panel assistant 一起用");
  if (t.record != null) {
    if (typeof t.record != "number" || !Number.isFinite(t.record) || t.record < 1 || t.record > T) throw new Error(`录屏时长要是 1–${T} 秒`);
    if (e.record = t.record, t.fps != null) {
      if (typeof t.fps != "number" || !Number.isInteger(t.fps) || t.fps < 5 || t.fps > 60) throw new Error("录屏帧率要是 5–60 的整数");
      e.fps = t.fps;
    }
    if (t.scrub != null) {
      if (!Array.isArray(t.scrub) || t.scrub.length !== 2 || !t.scrub.every((c) => typeof c == "number" && Number.isFinite(c) && c >= 0) || t.scrub[0] === t.scrub[1]) throw new Error("拖动范围要是两个不同的、不小于 0 的秒数");
      e.scrub = [t.scrub[0], t.scrub[1]];
    }
    if (t.play === !0 && (e.play = !0), e.scrub && e.play) throw new Error("--scrub 和 --play 只能选一个");
    if (e.scrub && t.at != null) throw new Error("--scrub 从它的起点开始，不和 --at 一起用");
  } else if (t.fps != null || t.scrub != null || t.play != null) throw new Error("帧率、拖动范围和播放只用于录屏（record）");
  if ((e.at != null || e.clip) && !e.project) throw new Error("指定时间点或片段时，也要指定工程");
  return e;
}
let D = !1;
async function Y(r, t, e, c, s, x = () => !1) {
  const S = O();
  if (!S) throw new Error("找不到 ffmpeg，没法编码录屏");
  const i = r.webContents, o = t ?? (() => {
    const [n, p] = r.getContentSize();
    return { x: 0, y: 0, width: n, height: p };
  })(), l = Math.min(2, 1920 / o.width), g = (n) => Math.max(2, Math.floor(n / 2) * 2), d = g(o.width * l), y = g(o.height * l);
  z.mkdirSync(F.dirname(s), { recursive: !0 });
  const f = J(S, [
    "-v",
    "error",
    "-y",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "bgra",
    "-s",
    `${d}x${y}`,
    "-r",
    String(c),
    "-i",
    "pipe:0",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    s
  ], { stdio: ["pipe", "ignore", "pipe"], windowsHide: !0 });
  let a = "";
  f.stderr?.on("data", (n) => {
    a = (a + n.toString()).slice(-2e3);
  });
  const h = new Promise((n, p) => {
    f.on("error", p), f.on("close", ($) => n($ ?? 1));
  });
  let b = null, v = !1, m = null, w = 0, P = 0;
  const j = (n) => {
    const p = n.getSize().width / (r.getContentSize()[0] || 1), M = (t ? n.crop({ x: Math.round(t.x * p), y: Math.round(t.y * p), width: Math.round(t.width * p), height: Math.round(t.height * p) }) : n).resize({ width: d, height: y, quality: "good" }).toBitmap();
    return M.length === d * y * 4 ? M : null;
  };
  i.beginFrameSubscription(!1, (n) => {
    b = n, v = !0;
  }), i.invalidate();
  const k = Math.round(e * c), u = Date.now();
  try {
    await new Promise((n) => {
      const p = () => {
        if (w >= k || x()) {
          n();
          return;
        }
        if (f.stdin.writableLength > 6 * d * y * 4) {
          setTimeout(p, 15);
          return;
        }
        if (b && v && (v = !1, m = j(b) ?? m), m) {
          const $ = Math.min(k, Math.floor((Date.now() - u) / 1e3 * c) + 1);
          let M = 0;
          for (; w < $ && M < 4; )
            f.stdin.write(m), w++, M++;
          M > 1 && (P += M - 1);
        }
        setTimeout(p, Math.max(1, u + w * 1e3 / c - Date.now()));
      };
      p();
    });
  } finally {
    i.endFrameSubscription(), f.stdin?.end();
  }
  const E = await h;
  if (E !== 0) throw new Error(`录屏编码失败：${a.trim().slice(-300) || `ffmpeg 退出码 ${E}`}`);
  return { width: d, height: y, frames: w, late: P, ...w < k ? { stoppedAt: Number((w / c).toFixed(2)) } : {} };
}
async function q(r, t, [e, c], s, x, S, i = () => !1) {
  const o = O();
  if (!o) throw new Error("找不到 ffmpeg，没法编码录屏");
  const l = r.webContents, g = t ?? (() => {
    const [u, E] = r.getContentSize();
    return { x: 0, y: 0, width: u, height: E };
  })(), d = Math.min(2, 1920 / g.width), y = (u) => Math.max(2, Math.floor(u / 2) * 2), f = y(g.width * d), a = y(g.height * d);
  z.mkdirSync(F.dirname(S), { recursive: !0 });
  const h = J(o, [
    "-v",
    "error",
    "-y",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "bgra",
    "-s",
    `${f}x${a}`,
    "-r",
    String(x),
    "-i",
    "pipe:0",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    S
  ], { stdio: ["pipe", "ignore", "pipe"], windowsHide: !0 });
  let b = "";
  h.stderr?.on("data", (u) => {
    b = (b + u.toString()).slice(-2e3);
  });
  const v = new Promise((u, E) => {
    h.on("error", E), h.on("close", (n) => u(n ?? 1));
  }), m = t ? { x: Math.round(t.x), y: Math.round(t.y), width: Math.round(t.width), height: Math.round(t.height) } : void 0, w = Math.max(2, Math.round(s * x));
  let P = 0, j = 0;
  try {
    for (let u = 0; u < w && !i(); u++) {
      const E = e + (c - e) * u / (w - 1), n = await l.executeJavaScript(`window.__adudirShotFrame ? window.__adudirShotFrame(${JSON.stringify(E)}) : null`);
      if (!n) throw new Error("页面没有准备好逐帧拖动（窗口刷新过？）");
      if (n.failed) throw new Error(`预览画不出 ${E.toFixed(2)} 秒（工程本身的问题，不是录屏）：${n.failed}`);
      n.drawn || P++;
      const p = await l.capturePage(m);
      if (p.isEmpty()) throw new Error("窗口被遮挡，未能录屏：把阿杜导演的窗口露出来一点再录（不会自动把它调到最前面）");
      const $ = p.resize({ width: f, height: a, quality: "good" }).toBitmap();
      if ($.length !== f * a * 4) throw new Error("录屏画面尺寸不对");
      h.stdin.write($) || await new Promise((M) => h.stdin.once("drain", M)), j++;
    }
  } finally {
    h.stdin?.end();
  }
  const k = await v;
  if (k !== 0) throw new Error(`录屏编码失败：${b.trim().slice(-300) || `ffmpeg 退出码 ${k}`}`);
  return { width: f, height: a, frames: j, late: 0, unsettled: P, ...j < w ? { stoppedAt: Number((j / x).toFixed(2)) } : {} };
}
async function at(r) {
  Q();
  const t = V(r);
  if (t.record) {
    if (D) throw new Error("已经在录屏了：等这一段录完");
    D = !0;
    try {
      return await H(() => W(t));
    } finally {
      D = !1;
    }
  }
  return H(() => W(t));
}
let R = Promise.resolve();
function H(r) {
  const t = R.then(r, r);
  return R = t.catch(() => {
  }), t;
}
async function W(r) {
  const t = A();
  if (!t || t.isDestroyed()) throw new Error("阿杜导演的窗口没有打开");
  t.isMinimized() && t.restore(), r.project && Z(r.project);
  const e = L.randomUUID(), c = Date.now(), s = t.webContents, x = s.getBackgroundThrottling();
  x && s.setBackgroundThrottling(!1);
  const S = setInterval(() => {
    s.isDestroyed() || s.invalidate();
  }, 250);
  s.invalidate();
  const i = await new Promise((o) => {
    const l = setTimeout(() => {
      C.delete(e), o({ ok: !1, error: "页面 60 秒内没有准备好（工程还没打开？）" });
    }, 6e4);
    C.set(e, (g) => {
      clearTimeout(l), o(g);
    }), t.webContents.send("app-shot:prepare", { id: e, ...r });
  });
  try {
    if (!i.ok) throw new Error(i.error ?? "页面没有准备好");
    if (r.project) {
      const a = i.sessionId ? await K(i.sessionId).catch(() => null) : null;
      if ((a?.workspace ? I(a.workspace) : null) !== I(r.project)) throw new Error("剪辑界面显示的不是要截的工程（用户可能在看别的工程）：没有截图");
    }
    const o = r.preview ? i.previewRect : null;
    if (r.preview && !o) throw new Error("没有找到节目画面（要截画面，先打开一个工程）");
    const l = t.webContents.getZoomFactor() || 1;
    if (r.record) {
      const a = r.fps ?? 30, h = F.join(G.getPath("temp"), "adudir-app-record", `${e}.mp4`), b = o ? { x: o.x * l, y: o.y * l, width: o.width * l, height: o.height * l } : null, v = () => B.has(e);
      try {
        const m = r.scrub ? await q(t, b, r.scrub, r.record, a, h, v) : await Y(t, b, r.record, a, h, v), w = "stoppedAt" in m && m.stoppedAt != null && v();
        return N.info(`[app-shot] recorded ${h} (${m.frames} frames${w ? `, stopped at ${m.stoppedAt} s: the editor switched to another project` : ""})`), { file: h, ...m, fps: a, seconds: r.record, at: i.at ?? null, clip: i.clip ?? null, preview: !!o, ...w ? { stoppedBecause: "project-switched" } : {} };
      } finally {
        B.delete(e);
      }
    }
    const g = o ? { x: Math.round(o.x * l), y: Math.round(o.y * l), width: Math.round(o.width * l), height: Math.round(o.height * l) } : void 0;
    let d = await s.capturePage(g);
    if (d.isEmpty() && (s.invalidate(), await new Promise((a) => setTimeout(a, 400)), d = await s.capturePage(g)), d.isEmpty()) throw new Error("窗口被遮挡，未能截图：把阿杜导演的窗口露出来一点再截（不会自动把它调到最前面）");
    const y = d.getSize(), f = { ...i.took ?? {}, total: Date.now() - c };
    return N.info(`[app-shot] ${JSON.stringify(f)}${i.stalled ? " (frames stalled: window covered?)" : ""}`), {
      png: d.toPNG().toString("base64"),
      width: y.width,
      height: y.height,
      at: i.at ?? null,
      clip: i.clip ?? null,
      preview: !!o,
      timing: f,
      ...r.inspect ? { inspected: i.inspected ?? r.inspect, inspectReady: !!i.inspectReady } : {},
      ...i.stalled ? { stalled: !0 } : {}
    };
  } finally {
    clearInterval(S), t.isDestroyed() || (x && s.setBackgroundThrottling(!0), t.webContents.send("app-shot:done", { id: e }));
  }
}
export {
  T as RECORD_MAX,
  V as shotRequest,
  at as takeShot
};
//# sourceMappingURL=app-shot-CIWC7y5r.js.map
