// ADuDir: layered rendering, the plan (pure: no files, no processes). A film's footage and stills that FFmpeg can draw
// exactly as the timeline does are decoded, placed and encoded by FFmpeg (VideoToolbox where there is one), so they
// keep their own resolution and dynamic range; everything else (web pages, and pictures with a look FFmpeg cannot
// draw) is drawn by the browser as transparent layers, only where it shows, and laid over them. One film, one
// timeline: this is only how it is rendered, so composition.html says nothing about it.
//
// The plan, bottom to top:
//   · each track is split into its native clips and its browser clips (they never overlap in time on one track, so
//     the two halves can sit at the track's height in either order); consecutive halves of one kind form a band;
//   · a browser band is rendered over the frames where its clips show (`spans`), into transparent PNG frames;
//   · the film is cut into chunks at frames where no fade is under way, each composited by its own FFmpeg (a few at
//     once), and the parts joined without re-encoding.
// Every clip that does not go the native way says why (`fallbacks`), so a slow render can be explained.
import { clipFade, clipSpan, fittedFade, kindOf, pictureRect } from './film-doc.mjs';
import { frameAt, frameSeconds } from './frame-rate.mjs';
import { clipGrade, gradeId, gradeTables, GRADE_ATTR } from './adudir-grade.mjs';
import { clipAnimation, clipTransition, DRIFT_SCALE, isDrift } from './adudir-clip-motion.mjs';
import { SRGB_TO_BT709_YUV } from './adudir-bt709-curve.mjs';

const DISSOLVE_FROM = 'data-adudir-dissolve-from', DISSOLVE_DURATION = 'data-adudir-dissolve-duration';

/** Attributes that say something about a clip but do not change how its picture looks. */
const PICTURE_NEUTRAL_ATTRS = new Set(['data-adudir-track-id', 'data-adudir-role', 'data-adudir-media-origin', 'data-adudir-volume-envelope', 'data-adudir-duck', 'data-adudir-scene',
  'data-adudir-beats', 'data-adudir-bpm', 'data-adudir-scene-root', 'data-adudir-scene-origin', 'data-adudir-scene-instance', 'data-adudir-scene-owner',
  'data-adudir-scene-label', 'data-adudir-scene-boundary', 'data-adudir-scene-bindings']);
/** What each look attribute is called when it sends a clip to the browser. */
const ATTR_NAMES = {
  'data-adudir-grade': '调色', 'data-adudir-key': '抠像', 'data-adudir-flip': '翻转', 'data-adudir-ramp': '曲线变速', 'data-adudir-beatfx': '卡点特效',
  'data-adudir-fill': '画布背景', 'data-adudir-transition': '转场', 'data-adudir-in': '入场动画', 'data-adudir-out': '出场动画', 'data-adudir-loop': '循环动画',
  'data-adudir-dissolve-from': '叠化', 'data-adudir-dissolve-duration': '叠化',
};
const HDR_TRANSFERS = new Set(['arib-std-b67', 'smpte2084']);
const FITS = new Set(['contain', 'cover', 'fill']);
const EPS = 1e-6;

/**
 * @typedef {import('./film-doc.mjs').FilmDoc} FilmDoc
 * @typedef {import('./film-doc.mjs').FilmClip} FilmClip
 * @typedef {import('./frame-rate.mjs').FrameRate} FrameRate
 * @typedef {{ fit?: string, position?: string, radius?: string, opacity?: string, blend?: string, clip?: string, filter?: string,
 *   mask?: string, shadow?: string, border?: string, outline?: string, transform?: string, visibility?: string }} ClipLook
 *   How the film's CSS draws a picture (getComputedStyle; see layered-render.mjs `looksOf`)
 * @typedef {{ id: string, track: number, at: number, end: number, native: number | null, w?: number, h?: number, look?: ClipLook }} FilmSpan
 *   A clip as the timeline places it (timeline.mjs __filmSpans)
 * @typedef {{ w: number, h: number, rotation: number, transfer: string | null, primaries: string | null, matrix: string | null,
 *   pixfmt: string | null, codec: string | null, duration: number | null, fps: number | null, movieStart?: number }} SourceFacts
 *   A picture file's own (ffprobe): w × h as coded, `rotation` its display matrix's degrees as ffprobe reports them
 * @typedef {{ id: string, kind: 'video' | 'still', src: string, track: number, at: number, end: number, from: number, to: number,
 *   speed: number, fade: [number, number] | null, opacity: number, rect: { x: number, y: number, w: number, h: number },
 *   fit: 'contain' | 'cover' | 'fill', position: { x: Offset, y: Offset }, facts: SourceFacts, hdr: boolean,
 *   grade?: { id: string, tables: { r: string, g: string, b: string }, vignette: number },
 *   drift?: { kind: string, at: number, length: number } }} NativeClip
 *   `grade`: its colour grade's tables (adudir-grade.mjs), drawn by FFmpeg as a 1D LUT (layered-render writes it); its
 *   vignette (0–1) multiplied in from a mask (vignetteMask). `drift`: a camera move over the clip's span on the
 *   timeline (adudir-clip-motion.mjs driftPose), drawn by `perspective` (8-bit: photos, and footage in an SDR film)
 * @typedef {{ kind: 'percent' | 'px', value: number }} Offset
 * @typedef {{ mode: 'native' | 'browser', parts: { track: number, clips: string[] }[] }} Band
 *   Tracks' halves of one kind, bottom first
 * @typedef {{ band: number, from: number, to: number }} BrowserSpan  frames [from, to) of a browser band to draw
 * @typedef {{ from: number, to: number, clips: string[], spans: number[] }} Chunk
 *   frames [from, to); the native clips and browser spans (indices into plan.spans) it draws
 * @typedef {{ stage: { w: number, h: number }, frames: number, rate: FrameRate, bands: Band[], native: NativeClip[],
 *   spans: BrowserSpan[], fallbacks: { id: string, reason: string }[], chunks: Chunk[], hdr: boolean }} LayeredPlan
 */

/** A source's dynamic range: HLG or PQ. @param {{ transfer?: string | null } | null | undefined} facts (a SourceFacts, or any facts with its transfer) */
export const isHdr = (facts) => HDR_TRANSFERS.has(String(facts?.transfer ?? ''));

/** The picture's size as shown (a quarter turn swaps it). @param {SourceFacts} facts */
export function shownSize(facts) {
  const quarter = Math.abs(Math.round((facts.rotation ?? 0) / 90)) % 2 === 1;
  return quarter ? { w: facts.h, h: facts.w } : { w: facts.w, h: facts.h };
}

/**
 * One axis of a computed `object-position` ("50% 50%", "0px 12.5px"), or null when it is something else (calc, keywords
 * the browser did not resolve).
 * @param {string | undefined} text @returns {{ x: Offset, y: Offset } | null}
 */
export function readPosition(text) {
  const parts = String(text ?? '50% 50%').trim().split(/\s+/);
  if (parts.length !== 2) return null;
  const one = (/** @type {string} */ v) => {
    const m = /^(-?\d+(?:\.\d+)?)(%|px)$/.exec(v);
    return m ? /** @type {Offset} */ ({ kind: m[2] === '%' ? 'percent' : 'px', value: Number(m[1]) }) : null;
  };
  const x = one(parts[0]), y = one(parts[1]);
  return x && y ? { x, y } : null;
}

/**
 * Whether FFmpeg draws this picture clip as the timeline does, and if not, why (in the person's words).
 * @param {FilmClip} clip @param {{ hidden?: boolean }} track @param {FilmSpan | undefined} span @param {SourceFacts | null | undefined} facts
 * @param {{ hdrOut: boolean, hardware: boolean, zscale?: boolean }} opts
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function nativeReason(clip, track, span, facts, opts) {
  const kind = kindOf(clip);
  if (kind === 'page') return { ok: false, reason: '网页画面' };
  if (kind !== 'video' && kind !== 'still') return { ok: false, reason: '不是画面' };
  if (!facts || !(facts.w > 0 && facts.h > 0)) return { ok: false, reason: '读不出素材的画面尺寸' };
  if (!span) return { ok: false, reason: '时间线没有给出它的位置' };
  /** @type {ReturnType<typeof clipGrade>} */
  let grade = null, drift = false;
  for (const name of Object.keys(clip.attrs ?? {})) {
    if (!name.startsWith('data-adudir-') || PICTURE_NEUTRAL_ATTRS.has(name)) continue;
    /* a dissolve is drawn here when its pair allows (planLayers decides, with both clips in hand) */
    if (name === DISSOLVE_FROM || name === DISSOLVE_DURATION) continue;
    if (name === 'data-adudir-transition' && clip.attrs?.[name] === 'dissolve') continue;
    if (name === GRADE_ATTR) {
      try { grade = clipGrade(clip); } catch { return { ok: false, reason: '调色' }; }
      continue;
    }
    /* a camera move (push in, pull out, pan) across the clip is drawn here; any other loop is the browser's */
    if (name === 'data-adudir-loop') {
      let loop = null;
      try { loop = clipAnimation(clip).loop; } catch { return { ok: false, reason: '循环动画' }; }
      if (loop && isDrift(loop.kind)) { drift = true; continue; }
    }
    return { ok: false, reason: ATTR_NAMES[name] ?? `效果 ${name.slice('data-adudir-'.length)}` };
  }
  if ((clip.overrides ?? []).some((o) => o.at !== undefined || o.keys)) return { ok: false, reason: '画面里有逐元素修改' };
  if (Math.abs(clip.box?.r ?? 0) > EPS) return { ok: false, reason: '旋转' };
  if (Math.abs((facts.rotation ?? 0) % 90) > 0.5) return { ok: false, reason: '素材带非直角旋转' };
  const look = span.look ?? {};
  if (!FITS.has(look.fit ?? 'contain')) return { ok: false, reason: `object-fit: ${look.fit}` };
  if (!readPosition(look.position)) return { ok: false, reason: `object-position: ${look.position}` };
  if (look.radius && !/^0(px)?$/.test(look.radius)) return { ok: false, reason: '圆角' };
  if (look.blend && look.blend !== 'normal') return { ok: false, reason: `混合模式 ${look.blend}` };
  if (look.clip && look.clip !== 'none') return { ok: false, reason: '裁切形状' };
  /* the grade's own filter (gradedCss) is the grade; anything else in `filter` is a look FFmpeg does not draw */
  if (look.filter && look.filter !== 'none' && !(grade && /^url\("?#adudir-grade-[\w-]+"?\)$/.test(look.filter.trim()))) return { ok: false, reason: '滤镜' };
  if (look.mask && look.mask !== 'none') return { ok: false, reason: '遮罩' };
  if (look.shadow && look.shadow !== 'none') return { ok: false, reason: '阴影' };
  if (look.border && !/^0(px)?$/.test(look.border)) return { ok: false, reason: '描边' };
  if (look.outline && look.outline !== 'none') return { ok: false, reason: '外框' };
  if (look.transform && look.transform !== 'none') return { ok: false, reason: '变换' };
  if (!(Number(look.opacity ?? 1) >= 0)) return { ok: false, reason: '透明度' };
  /* no tone mapping without VideoToolbox (the bundled FFmpeg has no zscale): an HDR file drawn into an SDR film, or
     the other way, is the browser's to convert */
  if (!opts.hardware && isHdr(facts) !== opts.hdrOut) return { ok: false, reason: '这台电脑不能转换 HDR' };
  if (process.platform === 'win32' && !opts.hardware && !opts.hdrOut && kind === 'video' && opts.zscale === false && windowsSdrColour(facts).gamut) {
    return { ok: false, reason: '素材色彩由浏览器转换' };
  }
  /* the vignette and a camera move are drawn over the picture's box: a picture that fills it (cover, fill) */
  if (grade?.vignette && (look.fit ?? 'contain') === 'contain') return { ok: false, reason: '暗角' };
  if (drift && (look.fit ?? 'contain') === 'contain') return { ok: false, reason: '循环动画' };
  /* `perspective` is 8-bit: a photo is too, but an HDR film's footage moves in the browser */
  if (drift && opts.hdrOut && kind === 'video') return { ok: false, reason: '循环动画' };
  return { ok: true };
}

/**
 * The plan. `spans` and `facts` come from the film as the timeline reads it and from ffprobe; `frames` is the film's
 * length in frames at `rate`. `hdrOut`: the output keeps HLG (else it is SDR BT.709). `hardware`: VideoToolbox decodes,
 * turns, scales and converts.
 * @param {FilmDoc} doc @param {FilmSpan[]} spans @param {Map<string, SourceFacts | null>} facts (by clip id)
 * `background`: the film's own (#rrggbb), a dissolve is drawn by FFmpeg only over black.
 * @param {{ rate: FrameRate, frames: number, hdrOut?: boolean, hardware?: boolean, zscale?: boolean, chunkSeconds?: number, chunkInputs?: number, spanFrames?: number, background?: string }} opts
 * @returns {LayeredPlan}
 */
export function planLayers(doc, spans, facts, opts) {
  const { rate, frames } = opts;
  const hdrOut = !!opts.hdrOut, hardware = opts.hardware !== false;
  const byId = new Map(spans.map((s) => [s.id, s]));
  /** @type {NativeClip[]} */
  const native = [];
  /** @type {{ id: string, reason: string }[]} */
  const fallbacks = [];
  /** per track (bottom first): its native clip ids and browser clip ids */
  const halves = [];
  for (let ti = doc.tracks.length - 1; ti >= 0; ti--) {
    const track = doc.tracks[ti];
    const half = { track: ti, native: /** @type {string[]} */ ([]), browser: /** @type {string[]} */ ([]) };
    if (!track.hidden) {
      for (const clip of track.clips) {
        const kind = kindOf(clip);
        if (kind === 'sound') continue;
        const span = byId.get(clip.id);
        if (!span || !(span.end > span.at)) continue;
        const f = facts.get(clip.id) ?? null;
        const why = nativeReason(clip, track, span, f, { hdrOut, hardware, zscale: opts.zscale });
        /* a dissolve's partner left to the browser takes this one with it (below) */
        if (!why.ok || !f) {
          half.browser.push(clip.id);
          if (kind === 'video' || kind === 'still') fallbacks.push({ id: clip.id, reason: why.ok ? '读不出素材' : why.reason });
          continue;
        }
        native.push(nativeClip(clip, ti, span, f, doc.stage, hdrOut));
        half.native.push(clip.id);
      }
    }
    halves.push(half);
  }
  /* a dissolve's two clips are drawn together: by FFmpeg when it draws both and the cross is the browser's own (on the
     lowest picture track, over black, one box: the incoming picture fading in over the outgoing one is then exactly
     the browser's sum of the two fades), else both by the browser */
  const lowest = doc.tracks.reduce((low, t, ti) => (!t.hidden && t.clips.some((c) => kindOf(c) !== 'sound') ? ti : low), -1);
  const black = /^#0{6}$/i.test(opts.background ?? '#000000');
  const toBrowser = (/** @type {string} */ id) => {
    const half = halves.find((h) => h.native.includes(id));
    if (!half) return;
    half.native = half.native.filter((x) => x !== id);
    half.browser.push(id);
    native.splice(native.findIndex((n) => n.id === id), 1);
    fallbacks.push({ id, reason: '叠化' });
  };
  doc.tracks.forEach((track, ti) => track.clips.forEach((clip) => {
    const from = clip.attrs?.[DISSOLVE_FROM];
    if (!from) return;
    const d = Number(clip.attrs?.[DISSOLVE_DURATION]);
    const left = native.find((n) => n.id === from), right = native.find((n) => n.id === clip.id);
    const same = left && right && ['x', 'y', 'w', 'h'].every((k) => Math.abs(left.rect[k] - right.rect[k]) < 0.5) && left.fit === right.fit && left.fit !== 'contain';
    const ok = same && d > 0 && ti === lowest && black && clipTransition(clip) === 'dissolve' && !left.fade?.[1] && !right.fade?.[0] && left.opacity === 1 && right.opacity === 1;
    if (!ok) { toBrowser(from); toBrowser(clip.id); return; }
    const half = d / 2;
    /* the cut stays where it is: the outgoing picture runs on half the dissolve, the incoming one starts half before */
    left.end += half;
    if (left.kind === 'video') left.to += half * left.speed;
    right.at -= half;
    if (right.kind === 'video') right.from -= half * right.speed;
    right.fade = [d, right.fade?.[1] ?? 0];
  }));
  const bands = bandsOf(halves);
  const browserSpans = [];
  bands.forEach((band, bi) => {
    if (band.mode !== 'browser') return;
    const ids = band.parts.flatMap((p) => p.clips);
    const most = Math.max(1, opts.spanFrames ?? Math.round(rate.fps * 2));
    for (const [from, to] of frameSpans(ids.map((id) => byId.get(id)).filter(Boolean), doc, rate, frames)) {
      /* long spans in pieces, so several browsers draw them at once */
      for (let a = from; a < to; a += most) browserSpans.push({ band: bi, from: a, to: Math.min(to, a + most) });
    }
  });
  const plan = { stage: doc.stage, frames, rate, bands, native, spans: browserSpans, fallbacks, hdr: hdrOut, chunks: /** @type {Chunk[]} */ ([]) };
  plan.chunks = chunksOf(plan, { seconds: opts.chunkSeconds ?? 8, inputs: opts.chunkInputs ?? 10 });
  return plan;
}

/** @param {FilmClip} clip @param {number} ti @param {FilmSpan} span @param {SourceFacts} facts @param {{ w: number, h: number }} stage @param {boolean} hdrOut @returns {NativeClip} */
function nativeClip(clip, ti, span, facts, stage, hdrOut) {
  const kind = /** @type {'video' | 'still'} */ (kindOf(clip));
  const length = span.end - span.at;
  const { from, to, speed } = kind === 'still' ? { from: 0, to: length, speed: 1 } : clipSpan(clip, span.native ?? facts.duration ?? undefined, clip.id);
  const own = shownSize(facts);
  const rect = pictureRect(kind, own, stage, clip.box);
  const look = span.look ?? {};
  const g = clipGrade(clip);
  const loop = clipAnimation(clip).loop;
  return {
    ...(g ? { grade: { id: gradeId(g), tables: gradeTables(g), vignette: g.vignette ?? 0 } } : {}),
    ...(loop && isDrift(loop.kind) ? { drift: { kind: loop.kind, at: span.at, length } } : {}),
    id: clip.id, kind, src: clip.src, track: ti, at: span.at, end: span.end, from, to, speed,
    fade: fittedFade(clipFade(clip), length), opacity: Math.max(0, Math.min(1, Number(look.opacity ?? 1))),
    rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
    fit: /** @type {'contain' | 'cover' | 'fill'} */ (FITS.has(look.fit ?? 'contain') ? look.fit ?? 'contain' : 'contain'),
    position: /** @type {{ x: Offset, y: Offset }} */ (readPosition(look.position)), facts, hdr: isHdr(facts),
  };
  void hdrOut;
}

/**
 * Tracks' halves (bottom first) into bands: a track with both kinds puts the half of the kind below it first, so as few
 * bands as can be are made.
 * @param {{ track: number, native: string[], browser: string[] }[]} halves @returns {Band[]}
 */
export function bandsOf(halves) {
  /** @type {Band[]} */
  const bands = [];
  const put = (/** @type {'native' | 'browser'} */ mode, /** @type {number} */ track, /** @type {string[]} */ clips) => {
    if (!clips.length) return;
    const last = bands.at(-1);
    if (last?.mode === mode) last.parts.push({ track, clips });
    else bands.push({ mode, parts: [{ track, clips }] });
  };
  for (const h of halves) {
    const below = bands.at(-1)?.mode ?? 'native';
    if (below === 'native') { put('native', h.track, h.native); put('browser', h.track, h.browser); }
    else { put('browser', h.track, h.browser); put('native', h.track, h.native); }
  }
  return bands;
}

/**
 * The frames where clips show, merged: each clip's [at, end) widened by a frame each side (a frame drawn with nothing
 * in it is transparent, a frame missed is a hole), and a dissolve by its own length (its picture runs past its cut).
 * Gaps shorter than half a second are kept in (fewer, longer spans draw faster than many short ones).
 * @param {FilmSpan[]} spans @param {FilmDoc} doc @param {FrameRate} rate @param {number} frames @returns {[number, number][]}
 */
export function frameSpans(spans, doc, rate, frames) {
  const extra = new Map();
  for (const track of doc.tracks) for (const clip of track.clips) {
    const d = Number(clip.attrs?.['data-adudir-dissolve-duration']);
    if (d > 0) {
      extra.set(clip.id, d);
      const from = clip.attrs?.['data-adudir-dissolve-from'];
      if (from) extra.set(from, Math.max(extra.get(from) ?? 0, d));
    }
  }
  const list = spans.map((s) => {
    const pad = extra.get(s.id) ?? 0;
    return /** @type {[number, number]} */ ([Math.max(0, frameAt(s.at - pad, rate) - 1), Math.min(frames, frameAt(s.end + pad, rate) + 1)]);
  }).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  const gap = Math.round(rate.fps / 2);
  /** @type {[number, number][]} */
  const out = [];
  for (const [a, b] of list) {
    const last = out.at(-1);
    if (last && a <= last[1] + gap) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

/**
 * The film cut into chunks of about `seconds`, each drawing at most `inputs` native clips where it can, cut only at
 * frames where no native fade is under way (a fade is drawn whole by one FFmpeg).
 * @param {Pick<LayeredPlan, 'frames' | 'rate' | 'native' | 'spans'>} plan @param {{ seconds: number, inputs: number }} opts @returns {Chunk[]}
 */
export function chunksOf(plan, opts) {
  const { frames, rate } = plan;
  if (frames <= 0) return [];
  const clips = plan.native.map((c) => ({ id: c.id, a: frameAt(c.at, rate), b: frameAt(c.end, rate), fade: c.fade }));
  /** frames a cut may not fall inside: (start, end) of each fade */
  const busy = clips.flatMap((c) => {
    const out = [];
    if (c.fade?.[0]) out.push([c.a, frameAt(clipStartPlus(plan, c.id, c.fade[0]), rate)]);
    if (c.fade?.[1]) out.push([frameAt(clipEndMinus(plan, c.id, c.fade[1]), rate), c.b]);
    return out;
  });
  const free = (/** @type {number} */ f) => !busy.some(([a, b]) => f > a && f < b);
  const target = Math.max(1, Math.round(opts.seconds * rate.fps));
  const cuts = [...new Set([...clips.flatMap((c) => [c.a, c.b]), frames])].filter((f) => f > 0 && f <= frames && free(f)).sort((a, b) => a - b);
  const inputsIn = (/** @type {number} */ a, /** @type {number} */ b) => clips.filter((c) => c.a < b && c.b > a).length;
  /** @type {Chunk[]} */
  const chunks = [];
  let start = 0;
  while (start < frames) {
    let end = 0;
    for (const c of cuts) {
      if (c <= start) continue;
      if (!end) { end = c; continue; }
      if (c - start > target * 1.5 || inputsIn(start, c) > opts.inputs) break;
      end = c;
      if (c - start >= target) break;
    }
    /* one long clip: cut it where nothing fades, about every `target` frames */
    if (!end || end - start > target * 1.5) {
      let f = start + target;
      while (f < frames && !free(f)) f++;
      end = Math.min(frames, end ? Math.min(end, f) : f);
    }
    chunks.push({
      from: start, to: end,
      clips: clips.filter((c) => c.a < end && c.b > start).map((c) => c.id),
      spans: plan.spans.map((s, i) => (s.from < end && s.to > start ? i : -1)).filter((i) => i >= 0),
    });
    start = end;
  }
  return chunks;
}
const clipStartPlus = (/** @type {{ native: NativeClip[] }} */ plan, /** @type {string} */ id, /** @type {number} */ s) => (plan.native.find((c) => c.id === id)?.at ?? 0) + s;
const clipEndMinus = (/** @type {{ native: NativeClip[] }} */ plan, /** @type {string} */ id, /** @type {number} */ s) => (plan.native.find((c) => c.id === id)?.end ?? 0) - s;

/* ── placement ─────────────────────────────────────────────────────────── */

const even = (/** @type {number} */ n) => Math.max(2, 2 * Math.round(n / 2));

/**
 * How a native picture is drawn into its box, in whole pixels: scaled to `scale` (its shown size, turned), cropped to
 * `crop` (cover), placed at `x`, `y` on the stage. Sizes are even (4:2:0 has its colour at half size).
 * @param {NativeClip} clip
 * @returns {{ scale: { w: number, h: number }, crop: { w: number, h: number, x: number, y: number } | null, x: number, y: number }}
 */
export function placement(clip) {
  const own = shownSize(clip.facts);
  const { rect, fit, position } = clip;
  const offset = (/** @type {Offset} */ o, /** @type {number} */ room) => (o.kind === 'percent' ? (room * o.value) / 100 : o.value);
  if (fit === 'fill') return { scale: { w: even(rect.w), h: even(rect.h) }, crop: null, x: Math.round(rect.x), y: Math.round(rect.y) };
  const k = fit === 'cover' ? Math.max(rect.w / own.w, rect.h / own.h) : Math.min(rect.w / own.w, rect.h / own.h);
  const sw = even(own.w * k), sh = even(own.h * k);
  const dx = offset(position.x, rect.w - sw), dy = offset(position.y, rect.h - sh);
  if (fit === 'contain') return { scale: { w: sw, h: sh }, crop: null, x: Math.round(rect.x + dx), y: Math.round(rect.y + dy) };
  /* cover: the box shows the part of the scaled picture from (−dx, −dy); what of the box the picture does not reach (a
     position past its edge) stays empty */
  const cx = Math.max(0, Math.round(-dx)), cy = Math.max(0, Math.round(-dy));
  const cw = even(Math.min(rect.w, sw - cx)), ch = even(Math.min(rect.h, sh - cy));
  return { scale: { w: sw, h: sh }, crop: { w: Math.min(cw, sw - cx), h: Math.min(ch, sh - cy), x: cx, y: cy }, x: Math.round(rect.x + Math.max(0, dx)), y: Math.round(rect.y + Math.max(0, dy)) };
}

/* ── one chunk as an FFmpeg filter graph ───────────────────────────────── */

/** In a pass after the first, the input that is the pass before (the renderer puts its file there). */
export const PREVIOUS_PASS = '\u0000previous-pass';

/**
 * @typedef {{ file: string, from: number, to: number }} LayerFile  a browser span drawn: PNG frames [from, to) in a .mov
 * @typedef {{ hardware: boolean, background: string, lut?: string | null, yuv444?: boolean, grades?: (id: string) => string, vignettes?: (clipId: string) => string,
 *   stills?: { from: number, to: number, file: string }[], display?: string | null, hlg?: string | null }} GraphOptions
 *   `hlg` HLG footage's LUT into an SDR film (hlgChromeCube: as Chrome tone-maps it)
 *   `display` the SDR footage's display curve (displayCube: what Chrome does to a BT.709 video's picture)
 *   `background` the film's own (#rrggbb); `lut` the sRGB → HLG cube for browser layers in an HDR film; `grades` a
 *   grade's 1D LUT file (gradeCube); `vignettes` a clip's vignette mask (vignetteMask); `stills` transparent PNGs over everything, each held on frames [from, to) (the
 *   subtitles: stillRuns)
 */

const num = (/** @type {number} */ n) => String(Number(n.toFixed(6)));

/**
 * One chunk's FFmpeg arguments: its inputs (each native clip from a second before what it shows, each browser layer it
 * crosses) and the graph laying them over the film's background, bottom to top, ending in `[out]`.
 * `paths` turns a clip's src into its file; `layers[i]` is plan.spans[i] drawn.
 *
 * c5 11-12 (a layered render hung 3.5 days in FFmpeg 9.0.1): footage and a browser layer that starts after the chunk's
 * first frame, in one graph, can stop FFmpeg for good a frame or two before the layer comes in (reproduced on two inputs;
 * not VideoToolbox, not the queue sizes, not the input count). `passes` is the same picture made so that no graph holds
 * both: the layers are laid in runs of one kind (footage, or browser layers and stills), each run over the one before,
 * handed on losslessly in the working format (FFV1), so every pixel is the one the single graph makes. It is given
 * (more than one pass) only for a chunk that mixes them; `inputs`/`graph` stay the single graph.
 * @param {LayeredPlan} plan @param {Chunk} chunk @param {(src: string) => string} paths @param {(LayerFile | null)[]} layers @param {GraphOptions} opts
 * @returns {{ inputs: string[], graph: string, seconds: number, passes: { inputs: string[], graph: string }[] }}
 */
export function chunkGraph(plan, chunk, paths, layers, opts) {
  const { rate, stage } = plan;
  const c0 = frameSeconds(chunk.from, rate), c1 = frameSeconds(chunk.to, rate);
  const seconds = c1 - c0;
  const half = frameSeconds(1, rate) / 2;
  const deep = plan.hdr;
  const yuv = opts.yuv444 ? (deep ? 'yuv444p10le' : 'yuv444p') : deep ? 'yuv420p10le' : 'yuv420p';
  const yuva = opts.yuv444 ? (deep ? 'yuva444p10le' : 'yuva444p') : deep ? 'yuva420p10le' : 'yuva420p';
  const overlayFormat = opts.yuv444 ? (deep ? 'yuv444p10' : 'yuv444') : deep ? 'yuv420p10' : 'yuv420';
  const matrix = deep ? 'bt2020' : 'bt709';
  /** one layer laid on: its kind, and its input and chain given the input's index and its label
   * @type {{ kind: 'native' | 'browser', tag: 'v' | 'p' | 's', make: (index: number, label: string) => { input: string[], chain: string }, at: { x: number, y: number } }[]} */
  const steps = [];
  const byId = new Map(plan.native.map((c) => [c.id, c]));
  const order = new Map(plan.spans.map((s, i) => [i, s]));
  plan.bands.forEach((band, bi) => {
    if (band.mode === 'native') {
      for (const part of band.parts) for (const id of part.clips) {
        if (!chunk.clips.includes(id)) continue;
        const clip = /** @type {NativeClip} */ (byId.get(id));
        steps.push({ kind: 'native', tag: 'v', at: placement(clip), make: (index, label) => clipChain(clip, { c0, c1, half, rate, yuva, yuv, matrix, deep, hardware: opts.hardware, file: paths(clip.src), index, label,
          grade: clip.grade ? opts.grades?.(clip.grade.id) ?? null : null, vignette: clip.grade?.vignette ? opts.vignettes?.(clip.id) ?? null : null, display: opts.display ?? null, hlg: opts.hlg ?? null }) });
      }
      return;
    }
    for (const si of chunk.spans) {
      const span = /** @type {BrowserSpan} */ (order.get(si));
      if (span.band !== bi) continue;
      const layer = layers[si];
      if (!layer) continue;
      const a = Math.max(span.from, chunk.from), b = Math.min(span.to, chunk.to);
      if (b <= a) continue;
      const color = opts.lut ? `lut3d=file='${escapeFilterPath(opts.lut)}',` : '';
      steps.push({ kind: 'browser', tag: 'p', at: { x: 0, y: 0 }, make: (index, label) => ({
        /* PNG frames are each a key frame: a seek lands on the frame asked for. c5 11-12 (push transitions black in a
           layered render): Chrome's screenshots are RGB when opaque and RGBA when not, so one layer changes pixel format
           frame to frame; FFmpeg then rebuilds the whole graph, `PTS-STARTPTS` starts again from the frame it was at, and
           the layer from there on lands after the chunk (nothing over the background). The frames are converted in place
           instead (alpha kept: framemd5 the same as the layer made all RGBA). */
        input: ['-reinit_filter', '0', '-ss', num(frameSeconds(a - layer.from, rate)), '-t', num(frameSeconds(b - a, rate)), '-i', layer.file],
        chain: `[${index}:v]setpts=PTS-STARTPTS+${num(frameSeconds(a - chunk.from, rate))}/TB,format=rgba,${color}scale=out_color_matrix=${matrix}:out_range=tv,format=${yuva}[${label}]` }) });
    }
  });
  /* stills over everything (the subtitles): each held for its frames */
  for (const still of opts.stills ?? []) {
    const a = Math.max(still.from, chunk.from), b = Math.min(still.to, chunk.to);
    if (b <= a) continue;
    const color = opts.lut ? `lut3d=file='${escapeFilterPath(opts.lut)}',` : '';
    steps.push({ kind: 'browser', tag: 's', at: { x: 0, y: 0 }, make: (index, label) => ({
      input: ['-loop', '1', '-framerate', rate.ffmpeg, '-t', num(frameSeconds(b - a, rate)), '-i', still.file],
      chain: `[${index}:v]setpts=PTS-STARTPTS+${num(frameSeconds(a - chunk.from, rate))}/TB,format=rgba,${color}scale=out_color_matrix=${matrix}:out_range=tv,format=${yuva}[${label}]` }) });
  }
  /** steps over a base (the background, or the pass before as input 0), labelled as the single graph labels them */
  const lay = (/** @type {typeof steps} */ run, /** @type {number} */ first, /** @type {boolean} */ handed, /** @type {string} */ end, /** @type {boolean} */ last) => {
    /** @type {string[]} */
    const inputs = [];
    const chains = [handed ? `[0:v]format=${yuv}[base0]` : `color=c=${opts.background}:s=${stage.w}x${stage.h}:r=${rate.ffmpeg}:d=${num(seconds)},format=${yuv}[base0]`];
    if (handed) inputs.push('-i', PREVIOUS_PASS);
    let base = 'base0', k = first;
    for (const step of run) {
      const index = inputs.filter((x) => x === '-i').length;
      const label = `${step.tag}${k++}`;
      const { input, chain } = step.make(index, label);
      inputs.push(...input);
      chains.push(chain);
      const next = `b${k}`;
      chains.push(`[${base}][${label}]overlay=x=${step.at.x}:y=${step.at.y}:eof_action=pass:repeatlast=0:format=${overlayFormat}[${next}]`);
      base = next;
    }
    /* 总指挥 11-16 (用户：「换新曲线」): the film as it is written, with BT.709's curve (adudir-bt709-curve.mjs), once,
       on the last pass (a pass handed on stays as laid); HLG keeps its own */
    chains.push(`[${base}]${last && !deep ? `${SRGB_TO_BT709_YUV},` : ''}format=${end}[out]`);
    return { inputs, graph: chains.join(';') };
  };
  const out = deep ? 'yuv420p10le' : 'yuv420p';
  const single = lay(steps, 0, false, out, true);
  /* runs of one kind; one run (or none) is the single graph */
  /** @type {(typeof steps)[]} */
  const runs = [];
  for (const step of steps) { const last = runs.at(-1); if (last && last[0].kind === step.kind) last.push(step); else runs.push([step]); }
  /** @type {{ inputs: string[], graph: string }[]} */
  let passes = [single];
  if (runs.length > 1 && runs.some((r) => r[0].kind === 'native') && runs.some((r) => r[0].kind === 'browser')) {
    passes = []; let first = 0;
    runs.forEach((run, i) => { const last = i === runs.length - 1; passes.push(lay(run, first, i > 0, last ? out : yuv, last)); first += run.length; });
  }
  return { ...single, seconds, passes };
}

/** A path inside an FFmpeg filter option (quoted with ''): its `\`, `'`, `:` escaped. @param {string} p */
export const escapeFilterPath = (p) => p.replace(/\\/g, '/').replace(/'/g, "'\\''").replace(/:/g, '\\:');

/** Windows Chromium replaces an incomplete H.264 colour description using the picture height. @param {SourceFacts} facts */
function windowsSdrColour(facts) {
  const guessed = facts.codec === 'h264' && !(facts.matrix && facts.primaries && facts.transfer)
    ? (facts.h < 720 ? 'smpte170m' : 'bt709') : null;
  const matrix = guessed ?? facts.matrix;
  const primaries = guessed ?? facts.primaries;
  const gamut = (matrix === 'smpte170m' || matrix === 'bt470bg' || matrix === 'bt709')
    && (primaries === 'smpte170m' || primaries === 'bt470bg') ? primaries : null;
  return { guessed, matrix, gamut };
}

/**
 * One native clip's input and chain: decoded from a second before the first frame it shows in the chunk, turned and
 * scaled (on the GPU with VideoToolbox), its colour converted to the film's, cropped, timed onto the chunk's frames as
 * the timeline shows them (the frame on screen at the source second, never the next), cut to the chunk, faded.
 * @param {NativeClip} clip
 * @param {{ c0: number, c1: number, half: number, rate: FrameRate, yuva: string, yuv: string, matrix: string, deep: boolean, hardware: boolean, file: string, index: number, label: string, grade?: string | null, vignette?: string | null, display?: string | null, hlg?: string | null }} o
 * @returns {{ input: string[], chain: string }}
 */
export function clipChain(clip, o) {
  const at = placement(clip);
  const show0 = Math.max(clip.at, o.c0), show1 = Math.min(clip.end, o.c1);
  const filters = [];
  /** @type {string[]} */
  let input;
  let toFilm;
  if (clip.kind === 'still') {
    input = ['-loop', '1', '-framerate', o.rate.ffmpeg, '-t', num(show1 - o.c0 + 1), '-i', o.file];
    toFilm = 'setpts=PTS-STARTPTS';
  } else {
    const src0 = clip.from + (show0 - clip.at) * clip.speed;
    const src1 = clip.from + (show1 - clip.at) * clip.speed;
    const origin = clip.facts.movieStart ?? 0;
    const seek = Math.max(0, Math.floor((src0 - origin - 1) * 1000) / 1000);
    const hw = o.hardware ? ['-hwaccel', 'videotoolbox', '-hwaccel_output_format', 'videotoolbox_vld'] : [];
    input = [...(o.hardware ? ['-noautorotate'] : []), ...hw, '-ss', num(seek), '-t', num(Math.max(.001, src1 - seek - origin + 1)), '-an', '-sn', '-dn', '-i', o.file];
    /* film second (from the chunk's start) of a source frame: at + (source − from) / speed; less the browser's nudge
       into the frame (host.mjs SEEK_INSIDE_FRAME), so a frame that starts on a film frame's time is that frame's */
    const shift = clip.at - o.c0 - 0.001 / clip.speed;
    toFilm = `settb=1/1000000,setpts='((PTS*TB+${num(seek + origin - clip.from)})/${num(clip.speed)}+${num(shift)})/TB'`;
  }
  const turn = transposeOf(clip.facts.rotation, o.hardware && clip.kind === 'video');
  /* c5 11-12: HLG footage in an SDR film is shown as Chrome shows it (its tone mapping, measured: adudir-hlg-chrome.mjs),
     not as VideoToolbox brings it down (about 25 levels darker): kept HLG through the scale, taken to R′G′B′ in 16 bits,
     through the LUT, then the film's */
  const toned = hlgToned(clip, o);
  if (toned && !o.hlg) throw new Error(`${clip.id}: the HLG LUT was not written`);
  const tone = toned ? [`format=gbrp16le`, `lut3d=file='${escapeFilterPath(/** @type {string} */ (o.hlg))}':interp=tetrahedral`, `scale=out_color_matrix=${o.matrix}:out_range=tv`, `format=${o.yuv}`] : [];
  const convert = toned ? '' : colourConversion(clip, o);
  const windowsSdr = process.platform === 'win32' && !o.hardware && !o.deep && clip.kind === 'video' && !isHdr(clip.facts);
  const facts = clip.facts;
  const windowsColour = windowsSdr ? windowsSdrColour(facts) : null;
  const guessed = windowsColour?.guessed;
  const assumed = guessed ? `setparams=colorspace=${guessed}:color_primaries=${guessed}:color_trc=${guessed}` : assumedColour(facts);
  /* timing first, on the decoded frames as they are (on the GPU too): only the frames the film shows are turned,
     scaled and brought down. Each film frame shows the source frame on screen at its time: frames are placed on the
     film's grid rounding up (a frame from t to t′ fills the grid points in [t, t′)), then cut to what the chunk shows
     of the clip (select, not trim: a frame before 0 left in front of a fade stops the fade from ever starting) */
  filters.push(toFilm, `fps=fps=${o.rate.ffmpeg}:round=up`, `select='gte(t,${num(show0 - o.c0 - o.half)})*lt(t,${num(show1 - o.c0 - o.half)})'`);
  if (assumed) filters.push(assumed);
  if (o.hardware && clip.kind === 'video') {
    /* VideoToolbox keeps the source's depth through scale_vt: 10-bit comes down as P010, 8-bit as NV12 */
    const download = /10|12/.test(String(clip.facts.pixfmt ?? '')) ? 'p010le' : 'nv12';
    filters.push(...turn, `scale_vt=w=${at.scale.w}:h=${at.scale.h}${convert}`, 'hwdownload', `format=${download}`,
      ...(toned ? ['scale=in_color_matrix=bt2020:in_range=tv', ...tone] : [`format=${o.yuv}`]));
  } else {
    /* a photo's camera move is drawn in its own 8 bits (perspective has no more) before it is brought to the film's */
    const shallow = clip.drift && clip.kind === 'still' ? (o.yuv.startsWith('yuv444') ? 'yuv444p' : 'yuv420p') : o.yuv;
    if (toned) filters.push(...turn, `scale=${at.scale.w}:${at.scale.h}:flags=lanczos:in_color_matrix=bt2020:in_range=tv`, ...tone);
    // Chromium draws SDR with the sRGB transfer. Decode to bounded RGB before converting the primaries, as it does.
    else if (windowsColour?.gamut) filters.push(...turn, `scale=${at.scale.w}:${at.scale.h}:flags=lanczos:in_color_matrix=${windowsColour.matrix === 'bt709' ? 'bt709' : 'bt601'}:out_range=pc`,
      'format=gbrp16le', `zscale=min=gbr:m=gbr:pin=${windowsColour.gamut}:p=709:tin=iec61966-2-1:t=iec61966-2-1:rin=full:r=full`,
      `scale=out_color_matrix=${o.matrix}:out_range=tv`, `format=${shallow}`);
    else filters.push(...turn, `scale=${at.scale.w}:${at.scale.h}:flags=lanczos:out_color_matrix=${o.matrix}:out_range=tv`, `format=${shallow}`);
  }
  if (at.crop) filters.push(`crop=${at.crop.w}:${at.crop.h}:${at.crop.x}:${at.crop.y}`);
  /* a camera move: each frame shows the part of the picture driftPose puts in its box, resampled (sub-pixel, so a slow
     push does not step), on the film's frames from the first this chunk shows. Before the grade: the vignette stays
     where the lens has it, the picture moving under it. */
  if (clip.drift) {
    if (o.deep && clip.kind === 'video') throw new Error(`${clip.id}: a camera move is drawn in 8 bits, an HDR film's footage moves in the browser`);
    const first = Math.ceil((show0 - o.half) * o.rate.numerator / o.rate.denominator - 1e-6);
    const p = `clip(((${first}+in)*${o.rate.denominator}/${o.rate.numerator}-${num(clip.drift.at)})/${num(Math.max(clip.drift.length, 1e-6))},0,1)`;
    filters.push(`perspective=${driftCorners(clip.drift.kind, p).map((e, i) => `${['x0', 'y0', 'x1', 'y1', 'x2', 'y2', 'x3', 'y3'][i]}='${e}'`).join(':')}:interpolation=cubic:eval=frame`);
    if (clip.kind === 'still') filters.push(`format=${o.yuv}`);
  }
  /* the grade: the browser's per-channel tables on the picture's R′G′B′, as a 1D LUT (linear between its points, as
     feComponentTransfer's `table` is) */
  /* with a vignette the chain is in two: up to the graded picture, then its mask multiplied in and the rest */
  let head = '';
  /* c5 11-12: the picture as Chrome shows it (the preview, and every frame the browser draws): a BT.709 video's R′G′B′
     taken through Apple's BT.709 (a pure 1.961 power) to linear and out as sRGB — 4 to 8 levels lighter in the mid-tones
     than the file's own values. Before the grade, as the browser's filter works on the picture it shows. */
  const display = displayed(clip, o, o.hardware ? 'darwin' : process.platform);
  if (display) {
    if (!o.display) throw new Error(`${clip.id}: the display curve's LUT was not written`);
    filters.push('format=gbrp16le', `lut1d=file='${escapeFilterPath(o.display)}':interp=linear`);
  }
  if (clip.grade) {
    if (!o.grade) throw new Error(`${clip.id}: its grade's LUT was not written`);
    filters.push(...(display ? [] : ['format=gbrp16le']), `lut1d=file='${escapeFilterPath(o.grade)}':interp=linear`);
    /* the vignette: its mask (vignetteMask, at the picture's size) multiplied into R′G′B′, as the browser's feBlend */
    if (clip.grade.vignette > 0) {
      if (!o.vignette) throw new Error(`${clip.id}: its vignette's mask was not written`);
      input.push('-i', o.vignette);
      head = `[${o.index + 1}:v]format=gbrp16le[${o.label}m];[${o.index}:v]${filters.join(',')}[${o.label}g];[${o.label}g][${o.label}m]blend=all_mode=multiply`;
      filters.length = 0;
    }
  }
  if (display || clip.grade) filters.push(`scale=out_color_matrix=${o.matrix}:out_range=tv`, `format=${o.yuv}`);
  const alpha = clip.fade || clip.opacity < 1;
  if (alpha) {
    filters.push(`format=${o.yuva}`);
    if (clip.opacity < 1) filters.push(`colorchannelmixer=aa=${num(clip.opacity)}`);
    /* a chunk is never cut inside a fade (chunksOf): a fade is in this chunk whole, or over before it, or after it */
    if (clip.fade?.[0] && clip.at >= o.c0 - 1e-6) filters.push(`fade=t=in:st=${num(clip.at - o.c0)}:d=${num(clip.fade[0])}:alpha=1`);
    if (clip.fade?.[1] && clip.end <= o.c1 + 1e-6) filters.push(`fade=t=out:st=${num(Math.max(0, clip.end - clip.fade[1] - o.c0))}:d=${num(clip.fade[1])}:alpha=1`);
  }
  return { input, chain: head ? `${head},${filters.join(',')}[${o.label}]` : `[${o.index}:v]${filters.join(',')}[${o.label}]` };
}

/**
 * The corners (x0 y0, x1 y1, x2 y2, x3 y3: top left, top right, bottom left, bottom right) of the part of a W × H
 * picture its box shows `p` (an FFmpeg expression, 0–1) through a camera move: driftPose's scale about the box's middle
 * and shift, as the source points `perspective` sends to the box's corners.
 * @param {string} kind @param {string} p @returns {string[]}
 */
export function driftCorners(kind, p) {
  const big = num(1 + DRIFT_SCALE);
  const [s, fx, fy] = kind === 'push-in' ? [`(1+${DRIFT_SCALE}*${p})`, '0', '0'] : kind === 'pull-out' ? [`(1+${DRIFT_SCALE}*(1-${p}))`, '0', '0']
    : kind === 'pan-left' ? [big, `(2*${p}-1)`, '0'] : kind === 'pan-right' ? [big, `(1-2*${p})`, '0']
    : kind === 'pan-up' ? [big, '0', `(2*${p}-1)`] : kind === 'pan-down' ? [big, '0', `(1-2*${p})`] : ['1', '0', '0'];
  /* shift ox = fx (s − 1) W / 2; a box pixel X shows the picture at W/2 + (X − W/2 − ox) / s */
  const ox = `${fx}*(${s}-1)*W/2`, oy = `${fy}*(${s}-1)*H/2`;
  const left = `(W/2-(W/2+${ox})/${s})`, right = `(W/2+(W/2-${ox})/${s})`;
  const top = `(H/2-(H/2+${oy})/${s})`, bottom = `(H/2+(H/2-${oy})/${s})`;
  return [left, top, right, top, left, bottom, right, bottom];
}

/**
 * The vignette's shade at the picture's size, as the browser draws it (adudir-grade.mjs vignetteImage): white within
 * (55 − 25 v) % of the radius, then towards (1 − 0.75 v) of white at the radius (72 % of the box, an ellipse in a box
 * that is not square) and beyond. A binary PGM (8-bit grey) FFmpeg reads as one frame.
 * @param {number} v 0–1 @param {number} w @param {number} h @returns {Uint8Array}
 */
export function vignetteMask(v, w, h) {
  const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`);
  const out = new Uint8Array(head.length + w * h);
  out.set(head);
  const inner = Math.round(55 - 25 * v) / 100, edge = Math.round((1 - 0.75 * v) * 255);
  for (let y = 0; y < h; y++) {
    const dy = ((y + 0.5) / h - 0.5) / 0.72;
    for (let x = 0; x < w; x++) {
      const dx = ((x + 0.5) / w - 0.5) / 0.72, d = Math.sqrt(dx * dx + dy * dy);
      const t = d <= inner ? 0 : d >= 1 ? 1 : (d - inner) / (1 - inner);
      out[head.length + y * w + x] = Math.round(255 + (edge - 255) * t);
    }
  }
  return out;
}

/** The size a native picture shows at once placed (its crop, or its scaled size). @param {NativeClip} clip */
export function shownPicture(clip) {
  const at = placement(clip);
  return at.crop ? { w: at.crop.w, h: at.crop.h } : { w: at.scale.w, h: at.scale.h };
}

/**
 * The turn a source's display matrix asks for (ffprobe's `rotation`, counter-clockwise degrees: −90 is shown turned a
 * quarter clockwise). In software FFmpeg turns it itself (autorotate) and nothing is added.
 * @param {number} rotation @param {boolean} hardware @returns {string[]}
 */
export function transposeOf(rotation, hardware) {
  if (!hardware) return [];
  const r = ((Math.round((rotation ?? 0) / 90) % 4) + 4) % 4;
  if (r === 3) return ['transpose_vt=dir=clock'];
  if (r === 1) return ['transpose_vt=dir=cclock'];
  if (r === 2) return ['transpose_vt=dir=reversal'];
  return [];
}

/**
 * setparams for a source that leaves its colour unsaid, as the browser takes it; empty when the file says.
 * @param {SourceFacts} f
 */
export function assumedColour(f) {
  if (f.matrix && f.primaries && f.transfer) return '';
  const sd = Math.min(f.w, f.h) < 720;
  const matrix = f.matrix ?? (sd ? 'smpte170m' : 'bt709');
  const primaries = f.primaries ?? (sd ? 'smpte170m' : 'bt709');
  const transfer = f.transfer ?? 'bt709';
  return `setparams=colorspace=${matrix}:color_primaries=${primaries}:color_trc=${transfer}`;
}

/**
 * scale_vt's colour options taking a source to the film's colour: HDR (HLG/PQ, BT.2020) or Display P3 to BT.709 for an SDR
 * film, anything not HLG to HLG for an HDR one. Empty when it is already the film's.
 * @param {NativeClip} clip @param {{ deep: boolean, hardware: boolean }} o
 */
export function colourConversion(clip, o) {
  if (!o.hardware || clip.kind !== 'video') return '';
  const f = clip.facts;
  if (o.deep) {
    return f.transfer === 'arib-std-b67' && f.primaries === 'bt2020' ? '' : ':color_matrix=bt2020:color_primaries=bt2020:color_transfer=arib-std-b67';
  }
  const sdr709 = (f.transfer == null || f.transfer === 'bt709' || f.transfer === 'smpte170m' || f.transfer === 'iec61966-2-1')
    && (f.primaries == null || f.primaries === 'bt709' || f.primaries === 'smpte170m' || f.primaries === 'bt470bg');
  return sdr709 ? '' : ':color_matrix=bt709:color_primaries=bt709:color_transfer=bt709';
}

/**
 * Whether Chrome (macOS) shows a clip's picture through the display curve, in an SDR film: measured 11-12 on the same
 * frames in both renderers (38-color, each 6–10 levels lighter in Chrome when it does):
 * - a file that says BT.709 or SMPTE 170M as its transfer: yes;
 * - one that says no transfer: yes when its matrix is BT.709 or unsaid too (read as BT.709; an SD picture saying nothing
 *   read as BT.601, as assumedColour), no when its matrix says BT.601 (a page capture's full-range BT.601 film: shown as
 *   it is);
 * - sRGB: no (shown as it is); HLG / PQ: tone-mapped, another conversion; a still: no.
 * @param {NativeClip} clip @param {{ deep: boolean }} o @param {NodeJS.Platform} [platform]
 */
export function displayed(clip, o, platform = process.platform) {
  if (platform === 'win32' || o.deep || clip.kind !== 'video') return false;
  const f = clip.facts, unsaid = (/** @type {string | null | undefined} */ v) => v == null || v === 'unknown' || v === 'unspecified' || v === 'reserved';
  if (f.transfer === 'bt709' || f.transfer === 'smpte170m') return true;
  if (!unsaid(f.transfer)) return false;
  if (f.matrix === 'bt709') return true;
  return unsaid(f.matrix) && Math.min(f.w ?? 0, f.h ?? 0) >= 720;
}

/** Whether a clip is HLG footage in an SDR film, tone-mapped as Chrome shows it (hlgChromeCube). @param {NativeClip} clip @param {{ deep: boolean }} o */
export function hlgToned(clip, o) {
  return !o.deep && clip.kind === 'video' && clip.facts.transfer === 'arib-std-b67';
}

/** Apple's BT.709 to linear: a pure power (CoreVideo's 1.961), as Chromium's BT709_APPLE. */
export const APPLE_709_GAMMA = 1.961;

/** The display curve as a 1D .cube (R′G′B′ in, sRGB out, the same on every channel): x^1.961, sRGB-encoded. @param {number} [size] */
export function displayCube(size = 4096) {
  const srgb = (/** @type {number} */ l) => (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055);
  const rows = Array.from({ length: size }, (_, i) => { const v = Math.min(1, Math.max(0, srgb((i / (size - 1)) ** APPLE_709_GAMMA))).toFixed(6); return `${v} ${v} ${v}`; });
  return [`TITLE "ADuDir display (Apple BT.709 to sRGB)"`, `LUT_1D_SIZE ${size}`, ...rows].join('\n') + '\n';
}

/**
 * Runs of frames [f0, f1) that look alike: `look(f)` is a frame's picture as text ('' for nothing), consecutive frames
 * with the same text one run. The subtitles' frames are a function of time (film-subtitle.mjs filmSubtitleFrameHtml), so
 * a line is drawn once for as long as it shows (a karaoke line once per word), not once a frame.
 * @param {number} f0 @param {number} f1 @param {(frame: number) => string} look
 * @returns {{ from: number, to: number, look: string }[]}
 */
export function stillRuns(f0, f1, look) {
  /** @type {{ from: number, to: number, look: string }[]} */
  const runs = [];
  for (let f = f0; f < f1; f++) {
    const text = look(f);
    const last = runs.at(-1);
    if (last && last.to === f && last.look === text) last.to = f + 1;
    else if (text) runs.push({ from: f, to: f + 1, look: text });
  }
  return runs;
}

/** A grade's tables (gradeTables: three lists of 33 values) as a 1D .cube. @param {{ r: string, g: string, b: string }} tables */
export function gradeCube(tables) {
  const [r, g, b] = [tables.r, tables.g, tables.b].map((t) => t.trim().split(/\s+/).map(Number));
  if (r.length !== g.length || r.length !== b.length || r.length < 2) throw new Error('a grade has three tables of the same length');
  return [`TITLE "ADuDir grade"`, `LUT_1D_SIZE ${r.length}`, ...r.map((_, i) => `${r[i].toFixed(6)} ${g[i].toFixed(6)} ${b[i].toFixed(6)}`)].join('\n') + '\n';
}

/* ── HDR: browser layers into HLG ──────────────────────────────────────── */

/**
 * A 3D LUT (.cube) taking an sRGB picture (the browser's) into BT.2020 HLG, its white at HLG's reference white (75 %,
 * 203 cd/m², BT.2408), so titles and subtitles sit in an HDR film at the brightness a graphics white is meant to have.
 * @param {number} [size] points per axis
 */
export function srgbToHlgCube(size = 33) {
  const toLinear = (/** @type {number} */ v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  /* BT.709 → BT.2020 primaries (BT.2087) */
  const M = [[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0114], [0.0164, 0.0880, 0.8956]];
  /* HLG OETF (BT.2100) of scene light; reference white 0.75 signal is scene light 0.2647 */
  const a = 0.17883277, b = 1 - 4 * a, c = 0.5 - a * Math.log(4 * a);
  const oetf = (/** @type {number} */ e) => (e <= 1 / 12 ? Math.sqrt(3 * e) : a * Math.log(12 * e - b) + c);
  const white = 0.2647;
  const lines = [`TITLE "ADuDir sRGB to HLG"`, `LUT_3D_SIZE ${size}`, 'DOMAIN_MIN 0 0 0', 'DOMAIN_MAX 1 1 1'];
  for (let bi = 0; bi < size; bi++) for (let gi = 0; gi < size; gi++) for (let ri = 0; ri < size; ri++) {
    const rgb = [ri, gi, bi].map((i) => toLinear(i / (size - 1)));
    const out = M.map((row) => oetf(Math.max(0, white * (row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]))));
    lines.push(out.map((v) => v.toFixed(6)).join(' '));
  }
  return lines.join('\n') + '\n';
}
