import { execFile as k } from "node:child_process";
import { readFile as y, mkdtemp as A, writeFile as h, rm as C, mkdir as I, stat as E } from "node:fs/promises";
import { tmpdir as J } from "node:os";
import { join as x, dirname as V } from "node:path";
const z = String.raw`
ObjC.import('Vision'); ObjC.import('Foundation');
function one(path) {
  const handler = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(path), $({}));
  const text = $.VNRecognizeTextRequest.alloc.init;
  text.recognitionLevel = 0;
  text.recognitionLanguages = $(['zh-Hans', 'en-US']);
  text.usesLanguageCorrection = false;
  const faces = $.VNDetectFaceRectanglesRequest.alloc.init;
  const kinds = $.VNClassifyImageRequest.alloc.init;
  const ok = handler.performRequestsError($([text, faces, kinds]), $());
  const out = { text: [], faces: [], labels: {} };
  if (!ok) { out.error = 'not read'; return out; }
  const box = (b) => [b.origin.x, 1 - b.origin.y - b.size.height, b.size.width, b.size.height].map((v) => Math.round(v * 1000) / 1000);
  const tr = text.results;
  for (let i = 0; i < tr.count; i++) { const o = tr.objectAtIndex(i), c = o.topCandidates(1).objectAtIndex(0); out.text.push({ s: c.string.js, box: box(o.boundingBox) }); }
  const fr = faces.results;
  for (let i = 0; i < fr.count; i++) out.faces.push(box(fr.objectAtIndex(i).boundingBox));
  const kr = kinds.results;
  for (let i = 0; i < kr.count; i++) { const o = kr.objectAtIndex(i); if (o.confidence >= 0.3) out.labels[o.identifier.js] = Math.round(o.confidence * 100) / 100; }
  return out;
}
function run(argv) {
  const list = JSON.parse($.NSString.stringWithContentsOfFileEncodingError(argv[0], 4, $()).js);
  return JSON.stringify(list.map((p) => { try { return one(p); } catch (e) { return { text: [], faces: [], error: String(e) }; } }));
}`, L = () => process.platform === "darwin", $ = 24, q = 2;
async function H(S, { cacheFile: s, say: N, timeoutMs: j = 6e5, vision: l = null } = {}) {
  if (!l && !L()) throw new Error("reading words in pictures needs macOS (its Vision framework)");
  const u = s ? await y(s, "utf8").then((t) => JSON.parse(t)).catch(() => ({})) : {}, R = async (t) => {
    const e = await E(t);
    return `v2:${e.size}:${Math.round(e.mtimeMs)}`;
  }, d = /* @__PURE__ */ new Map(), p = [];
  for (const t of S) {
    const e = await R(t).catch(() => null);
    e && u[t]?.stamp === e ? d.set(t, u[t].seen) : p.push([t, e]);
  }
  if (p.length) {
    const t = await A(x(J(), "adudir-vision-")), e = x(t, "vision.js");
    await h(e, z);
    try {
      let a = p;
      for (let f = 0; f < 1 + q && a.length; f++) {
        const w = [];
        for (let n = 0; n < a.length; n += $) {
          const c = a.slice(n, n + $);
          N?.(`${f ? "reading again" : "reading"} words and faces in pictures ${n + 1}–${n + c.length} of ${a.length}…`);
          const b = x(t, `list-${f}-${n}.json`);
          await h(b, JSON.stringify(c.map(([r]) => r)));
          let g;
          try {
            const r = l ? await l(c.map(([o]) => o)) : await new Promise((o, m) => k(
              "osascript",
              ["-l", "JavaScript", e, b],
              { maxBuffer: 67108864, timeout: j },
              (i, v, O) => i ? m(new Error(`Vision: ${String(O || i.message).trim().slice(0, 300)}`)) : o(v)
            ));
            g = JSON.parse(String(r));
          } catch (r) {
            g = c.map(() => ({ text: [], faces: [], error: (
              /** @type {Error} */
              r.message
            ) }));
          }
          c.forEach(([r, o], m) => {
            const i = g[m] ?? { text: [], faces: [], error: "not read" };
            d.set(r, i), i.error ? w.push([r, o]) : o && (u[r] = { stamp: o, seen: i });
          });
        }
        a = w;
      }
    } finally {
      await C(t, { recursive: !0, force: !0 });
    }
    s && (await I(V(s), { recursive: !0 }), await h(s, JSON.stringify(u)));
  }
  return d;
}
export {
  q as READ_AGAIN,
  H as readPictures,
  L as visionAvailable
};
//# sourceMappingURL=adudir-vision-BSX0iv5j.js.map
