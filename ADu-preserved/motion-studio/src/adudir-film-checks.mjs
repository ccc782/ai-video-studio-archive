// @ts-check
// ADuDir (总负责 11-14): what the assistant skill's checks ask of a film, measured on the film as rendered rather than
// guessed from a few frames — `adu-motion look --checks`:
//
//   动态     the picture small and grey, ten frames a second, the subtitle band (while a line is up) and the presenter's
//            window left out: a picture that stops (定格), one that creeps (缓慢漂移), one move that takes too long
//            (单次运动过长), a page scrolled for too long (纯滚动过长); the share of still time, and the lines said over a
//            picture that does not move (死句)
//   画面     on the same frames, a frame that is two pictures mixed (叠化, 总指挥 11-21); a colour frame a second, the
//            film's dominant colour switching for good (主色突变)
//   可读性    a frame a second read by Vision: many words, few of them big enough to read, for seconds on end (密字); words
//            that keep moving and never settle long enough to read (字不停)
//   数字     a number said in a line and nowhere in the picture around it
//
// Each finding a candidate for the assistant to look at, not a verdict: a stretch the project's look-exempt.json lists
// (a closing hold, a readout meant to scroll) is said as exempt and no longer as a finding.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Frames a second looked at for motion; the thresholds below are per step at this rate. */
export const CHECK_FPS = 10;
/** The grey pictures' long side, px. */
export const GREY_LONG = 128;
/**
 * Mean grey difference (0–255, over what is looked at) of one step under which the picture counts as still. Calibrated
 * (commit message) on the films rendered on this machine: a still page through the H.264 encoder 0.05–0.25 a step, a
 * slow Ken Burns on a photo 0.6 and up, a caption swapping in the band left out.
 */
export const STILL_STEP = 0.4;
/** Under this a step is small: a run of only small steps whose net change is small too creeps (缓慢漂移). */
export const SLOW_STEP = 1.2;
/** Net change (mean grey difference first to last) under which a creeping run went nowhere. */
export const DRIFT_NET = 6;
/** A step this large is a cut, not motion. */
export const CUT_STEP = 40;
/** A shift or a scale explains a step when what is left after it is under this share of the step. */
export const EXPLAINS = 0.75;
/**
 * A run of still steps creeps (缓慢漂移) rather than holds when the picture went somewhere (net change at least
 * CREEP_NET) step by step: its middle step above the encoder's noise (CREEP_STEP). Calibrated: still pages through the
 * encoder 0.00–0.12 a step in the middle, a word or two coming in a jump or two (net 3–5) — a hold, not a creep.
 */
export const CREEP_NET = 3, CREEP_STEP = 0.15;
/**
 * 总负责 11-14 (the skill lets a held shot breathe: a 1–2 % slow push, a slow sway of some tens of px): a stretch whose
 * every frame is its first one moved at most BREATH_SHIFT of the picture's long side (a sway's whole swing, side to side:
 * ±57 px at 1920), or scaled by at most BREATH_SCALE,
 * and nothing else changed, holds (定格 by its length), whatever its steps. Further than that is a move or a drift.
 */
export const BREATH_SHIFT = 0.06, BREATH_SCALE = 0.025;
/** A move is measured between frames up to this far apart (at CHECK_FPS: a second): a push of 15 % over 6 s moves under a pixel a step. */
export const MOVE_STRIDE = 10;
/** Seconds: a still picture this long is noted (~), this long is a finding (!). */
export const HOLD_NOTE = 2, HOLD_BAD = 3;
/** Seconds of creeping before it is said; past HOLD_BAD it is a finding. */
export const DRIFT_MIN = 1.5;
/** Seconds: one move (a push, a pull, a pan) longer than this never lands; past MOVE_BAD it is a finding. */
export const MOVE_MAX = 1.4, MOVE_BAD = 2.5;
/** Seconds of a page moving mostly up or down. */
export const SCROLL_MAX = 2;
/** Seconds of words on screen that keep moving. */
export const NONSTOP_MAX = 3;
/** Words big enough to read: a box this tall, as a share of the picture's height (24 px of 1080). */
export const BIG_TEXT = 24 / 1080;
/** A dense second: at least this many word boxes, and the big ones under this share of their area. */
export const DENSE_BOXES = 8, DENSE_BIG_SHARE = 0.45;
/** The skill's checks: still time at most this share of the film, lines over a still picture at most this share. */
export const STILL_LIMIT = 0.3, DEAD_LIMIT = 0.1;
/** 总指挥 11-21: judged for less than this share of the film, the totals are not said to pass (the rest was never measured) */
export const JUDGED_ENOUGH = 0.5;
/** A line is dead when the picture is still for this share of it. */
export const DEAD_SHARE = 0.9;
/** Under this share of the picture left to look at (a presenter filling the frame), a step is not judged. */
export const JUDGED_MIN = 0.15;
/** project_kind whose footage moves by itself: no finding for one long move or a scroll. */
export const FOOTAGE_KINDS = new Set(['vlog', 'visual-creative']);
/** The project's exemptions, beside composition.html. */
export const EXEMPT_FILE = 'look-exempt.json';
/** The checks' names, as said and as an exemption names them. */
export const CHECK_NAMES = Object.freeze({ hold: '定格', drift: '缓慢漂移', move: '单次运动过长', scroll: '纯滚动过长', nonstop: '字不停', dense: '密字', number: '数字', blend: '叠化', palette: '主色突变' });

/** @typedef {{ x: number, y: number, w: number, h: number }} Rect a box as shares (0–1) of the picture, from its top left */
/** @typedef {{ check: keyof typeof CHECK_NAMES, level: '!' | '~', from: number, to: number, said: string, exempt?: string }} Finding */
/** @typedef {{ from: number, to: number, why: string, checks: string[] | null }} Exemption */

/**
 * The film's frames, small and grey, `fps` a second (frame i is the film at i / fps).
 * @param {string} file @param {{ fps?: number, long?: number, signal?: AbortSignal }} [o]
 * @returns {Promise<{ w: number, h: number, fps: number, frames: Uint8Array[], width: number, height: number, duration: number }>}
 */
export async function greyFrames(file, { fps = CHECK_FPS, long = GREY_LONG, signal } = {}) {
  return rawFrames(file, { fps, long, format: 'gray', depth: 1, signal });
}

/** The colour pictures' long side, px (主色). */
export const COLOUR_LONG = 64;
/**
 * The film's frames, small and in colour (rgb24: three bytes a pixel), `fps` a second — for its dominant colour (主色).
 * @param {string} file @param {{ fps?: number, long?: number, signal?: AbortSignal }} [o]
 */
export async function colourFrames(file, { fps = 1, long = COLOUR_LONG, signal } = {}) {
  return rawFrames(file, { fps, long, format: 'rgb24', depth: 3, signal });
}

/**
 * @param {string} file @param {{ fps: number, long: number, format: string, depth: number, signal?: AbortSignal }} o
 * @returns {Promise<{ w: number, h: number, fps: number, frames: Uint8Array[], width: number, height: number, duration: number }>}
 */
async function rawFrames(file, { fps, long, format, depth, signal }) {
  const probe = await exec('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], signal);
  const info = JSON.parse(probe.toString('utf8'));
  const width = Number(info.streams?.[0]?.width), height = Number(info.streams?.[0]?.height), duration = Number(info.format?.duration);
  if (!(width > 0 && height > 0)) throw new Error(`${file}: no picture to read`);
  const even = (/** @type {number} */ v) => Math.max(2, Math.round(v / 2) * 2);
  const [w, h] = width >= height ? [long, even((long * height) / width)] : [even((long * width) / height), long];
  const raw = await exec('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-an', '-vf', `fps=${fps},scale=${w}:${h}:flags=area,format=${format}`, '-f', 'rawvideo', '-'], signal);
  const px = w * h * depth, frames = [];
  for (let at = 0; at + px <= raw.length; at += px) frames.push(new Uint8Array(raw.buffer, raw.byteOffset + at, px));
  return { w, h, fps, frames, width, height, duration: Number.isFinite(duration) ? duration : frames.length / fps };
}

/** @param {string} cmd @param {string[]} args @param {AbortSignal} [signal] @returns {Promise<Buffer>} */
function exec(cmd, args, signal) {
  return new Promise((done, fail) => execFile(cmd, args, { encoding: 'buffer', maxBuffer: 2 ** 31 - 1, signal, windowsHide: true }, (e, out, err) => (
    e ? fail(new Error(`${cmd}: ${String(err ?? '').trim().split('\n').slice(-2).join(' ') || e.message}`)) : done(out))));
}

/**
 * What of a w × h grey picture is looked at: 1, except inside the boxes left out.
 * @param {number} w @param {number} h @param {Rect[]} out
 */
export function keepMask(w, h, out) {
  const keep = new Uint8Array(w * h).fill(1);
  for (const r of out) {
    const x0 = Math.max(0, Math.floor(r.x * w)), x1 = Math.min(w, Math.ceil((r.x + r.w) * w));
    const y0 = Math.max(0, Math.floor(r.y * h)), y1 = Math.min(h, Math.ceil((r.y + r.h) * h));
    for (let y = y0; y < y1; y++) keep.fill(0, y * w + x0, y * w + x1);
  }
  return keep;
}
/**
 * What of step i (frame i to i + 1) is looked at: all but the presenter's window (where it is at either frame) and, while
 * a subtitle line is up at either frame, the subtitle band; null when too little is left to judge (the presenter fills
 * the frame). One mask per different set of boxes, kept.
 * @param {{ w: number, h: number, fps: number, bandTop: number | null, lineUp: (t: number) => boolean, presenter: (t: number) => Rect[] }} o
 * @returns {(i: number) => Uint8Array | null}
 */
export function keepAtFor({ w, h, fps, bandTop, lineUp, presenter }) {
  const maskOf = masksFor(w, h);
  return (i) => {
    const t = i / fps, out = [...presenter(t), ...presenter(t + 1 / fps)];
    if (bandTop != null && (lineUp(t) || lineUp(t + 1 / fps))) out.push({ x: 0, y: bandTop, w: 1, h: 1 - bandTop });
    return maskOf(out);
  };
}
/**
 * What of a w × h picture of the film at t is looked at (one frame, not a step: 主色's colour frames): all but the
 * presenter's window then and, a line up then, the subtitle band; null when too little is left.
 * @param {{ w: number, h: number, bandTop: number | null, lineUp: (t: number) => boolean, presenter: (t: number) => Rect[] }} o
 * @returns {(t: number) => Uint8Array | null}
 */
export function keepAtTime({ w, h, bandTop, lineUp, presenter }) {
  const maskOf = masksFor(w, h);
  return (t) => {
    const out = [...presenter(t)];
    if (bandTop != null && lineUp(t)) out.push({ x: 0, y: bandTop, w: 1, h: 1 - bandTop });
    return maskOf(out);
  };
}
/** One mask per different set of boxes, kept; null where too little is left. @param {number} w @param {number} h */
function masksFor(w, h) {
  /** @type {Map<string, Uint8Array | null>} */
  const masks = new Map();
  return (/** @type {Rect[]} */ out) => {
    const key = JSON.stringify(out.map((r) => [r.x, r.y, r.w, r.h].map((v) => Math.round(v * 100))));
    if (!masks.has(key)) { const keep = keepMask(w, h, out); masks.set(key, kept(keep) / keep.length < JUDGED_MIN ? null : keep); }
    return masks.get(key) ?? null;
  };
}

/** @param {Uint8Array} keep */
const kept = (keep) => { let n = 0; for (let i = 0; i < keep.length; i++) n += keep[i]; return n; };

/** Mean grey difference of two pictures over what is looked at. @param {Uint8Array} a @param {Uint8Array} b @param {Uint8Array} [keep] */
export function stepOf(a, b, keep) {
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i++) if (!keep || keep[i]) { s += Math.abs(a[i] - b[i]); n++; }
  return n ? s / n : 0;
}

/**
 * How the picture moved from a to b, whole: the shift (in grey px, within ±r) that best lays a over b, and how far apart
 * they still are after it (a pan or a scroll: much closer than unshifted).
 * @param {Uint8Array} a @param {Uint8Array} b @param {number} w @param {number} h @param {Uint8Array} [keep] @param {number} [r]
 */
export function shiftOf(a, b, w, h, keep, r = 4) {
  let best = { dx: 0, dy: 0, res: Infinity };
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    let s = 0, n = 0;
    for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y++) {
      const row = y * w, from = (y - dy) * w - dx;
      for (let x = Math.max(0, dx); x < Math.min(w, w + dx); x++) if (!keep || keep[row + x]) { s += Math.abs(a[from + x] - b[row + x]); n++; }
    }
    const res = n ? s / n : Infinity;
    if (res < best.res - 1e-9 || (Math.abs(res - best.res) <= 1e-9 && Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy))) best = { dx, dy, res };
  }
  return best;
}

/**
 * How the picture grew or shrank from a to b, whole, about its middle: the scale (of a few around 1) that best lays a
 * over b, and how far apart they still are after it (a push or a pull: much closer than unscaled).
 * @param {Uint8Array} a @param {Uint8Array} b @param {number} w @param {number} h @param {Uint8Array} [keep]
 */
export function zoomOf(a, b, w, h, keep) {
  let best = { scale: 1, res: Infinity };
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (const scale of [0.95, 0.97, 0.975, 0.98, 0.985, 0.99, 0.9925, 0.995, 0.9975, 1.0025, 1.005, 1.0075, 1.01, 1.015, 1.02, 1.025, 1.03, 1.05]) {
    let s = 0, n = 0;
    for (let y = 0; y < h; y++) {
      const fy = cy + (y - cy) / scale, y0 = Math.floor(fy), ty = fy - y0;
      if (y0 < 0 || y0 + 1 >= h) continue;
      for (let x = 0; x < w; x++) {
        if (keep && !keep[y * w + x]) continue;
        const fx = cx + (x - cx) / scale, x0 = Math.floor(fx), tx = fx - x0;
        if (x0 < 0 || x0 + 1 >= w) continue;
        /* read between pixels: a scale of a percent moves the middle less than a pixel */
        const i = y0 * w + x0;
        const v = (a[i] * (1 - tx) + a[i + 1] * tx) * (1 - ty) + (a[i + w] * (1 - tx) + a[i + w + 1] * tx) * ty;
        s += Math.abs(v - b[y * w + x]); n++;
      }
    }
    const res = n ? s / n : Infinity;
    if (res < best.res) best = { scale, res };
  }
  return best;
}

/** Runs of true in a list: [start, end) pairs. @param {boolean[]} list */
export function runsOf(list) {
  /** @type {[number, number][]} */
  const out = [];
  let a = -1;
  list.forEach((v, i) => { if (v && a < 0) a = i; if (!v && a >= 0) { out.push([a, i]); a = -1; } });
  if (a >= 0) out.push([a, list.length]);
  return out;
}

/**
 * How many separate pushes a run of steps holds: peaks of the smoothed curve that stand out (at least 40 % of the
 * highest), told apart when the curve between two falls under half the lower one. One ease in and out is one.
 * @param {number[]} steps
 */
export function burstsOf(steps) {
  if (steps.length < 3) return 1;
  const v = steps.map((_, i) => (steps[Math.max(0, i - 1)] + steps[i] + steps[Math.min(steps.length - 1, i + 1)]) / 3);
  const top = Math.max(...v);
  const peaks = v.flatMap((x, i) => (i > 0 && i < v.length - 1 && x >= v[i - 1] && x > v[i + 1] && x >= 0.4 * top ? [i] : []));
  if (peaks.length < 2) return 1;
  let n = 1, last = peaks[0];
  for (const p of peaks.slice(1)) {
    if (Math.min(...v.slice(last, p + 1)) < 0.5 * Math.min(v[last], v[p])) { n++; last = p; }
    else if (v[p] > v[last]) last = p;
  }
  return n;
}

/**
 * Whether the picture stays where it was from frame a to frame b: each frame (some across the stretch) its first one
 * shifted at most BREATH_SHIFT of the long side or scaled at most BREATH_SCALE, little left after that (a breathing
 * push, a slow sway), or no different at all.
 * @param {Uint8Array[]} frames @param {number} a @param {number} b @param {number} w @param {number} h @param {Uint8Array} [keep]
 */
export function staysPut(frames, a, b, w, h, keep) {
  const r = Math.max(1, Math.round(BREATH_SHIFT * Math.max(w, h)));
  const every = Math.max(1, Math.floor((b - a) / 12));
  const far = [];
  for (let j = a + every; j <= b; j += every) far.push({ j, raw: stepOf(frames[a], frames[j], keep) });
  /* how far it goes is what is bounded: the frames furthest from the first (a frame a fraction of a pixel off is no
     shift a whole-pixel search can name, and goes nowhere) */
  const most = Math.max(0, ...far.map((x) => x.raw));
  for (const { j, raw } of far) {
    if (raw < Math.max(2 * STILL_STEP, 0.5 * most)) continue;
    const enough = Math.max(2 * STILL_STEP, EXPLAINS * raw);
    /* looked for a little further than allowed: a shift found at the edge of the search went further still */
    const s = shiftOf(frames[a], frames[j], w, h, keep, r + 2);
    if (Math.abs(s.dx) <= r && Math.abs(s.dy) <= r && s.res < enough) continue;
    const z = zoomOf(frames[a], frames[j], w, h, keep);
    if (Math.abs(z.scale - 1) <= BREATH_SCALE + 1e-9 && z.res < enough) continue;
    return false;
  }
  return true;
}

/**
 * 动态: what the picture does, step by step. `keepAt(i)` what of frame i is looked at (null: the frame is not judged, a
 * presenter fills it); `kind` the project's kind (footage moving by itself: no long-move or scroll finding).
 * @param {{ frames: Uint8Array[], w: number, h: number, fps: number, keepAt: (i: number) => Uint8Array | null, kind?: string | null }} o
 */
export function motionOf({ frames, w, h, fps, keepAt, kind = null }) {
  /** @type {Finding[]} */
  const found = [];
  const n = Math.max(0, frames.length - 1);
  /** step i: frame i to i + 1; NaN where not judged */
  const steps = Array.from({ length: n }, (_, i) => { const keep = keepAt(i); return keep ? stepOf(frames[i], frames[i + 1], keep) : NaN; });
  const judged = steps.map((s) => Number.isFinite(s));
  const t = (/** @type {number} */ i) => Number((i / fps).toFixed(2));
  const still = steps.map((s) => Number.isFinite(s) && s < STILL_STEP);
  /* a twitch of a frame or two in a still picture (a cursor, the encoder) does not end it */
  for (const [a, b] of runsOf(steps.map((s, i) => judged[i] && !still[i]))) {
    if (a > 0 && b < n && still[a - 1] && still[b] && b - a <= 2 && Math.max(...steps.slice(a, b)) < SLOW_STEP) still.fill(true, a, b);
  }
  /** the stretches of motion, a cut splitting one (each side its own motion); one still step inside does not end it */
  const piecesOf = () => {
    const moving = steps.map((s, i) => judged[i] && !still[i]);
    for (let i = 1; i < n - 1; i++) if (!moving[i] && judged[i] && moving[i - 1] && moving[i + 1]) moving[i] = true;
    /** @type {[number, number][]} */
    const pieces = [];
    for (const [a, b] of runsOf(moving)) {
      let from = a;
      for (let i = a; i < b; i++) if (steps[i] >= CUT_STEP) { if (i - from >= 2) pieces.push([from, i]); from = i + 1; }
      if (b - from >= 2) pieces.push([from, b]);
    }
    return pieces;
  };
  /* a held shot that breathes or sways and goes nowhere holds: its steps are still ones (footage moves by itself: not) */
  const footage = FOOTAGE_KINDS.has(String(kind));
  if (!footage) for (const [x, y] of piecesOf()) {
    /* judged with the hold around it: where the picture stood when the hold began, to where it stands when it ends */
    let a = x, b = y;
    while (a > 0 && still[a - 1]) a--;
    while (b < n && still[b]) b++;
    if (staysPut(frames, a, b, w, h, keepAt(x) ?? undefined)) still.fill(true, x, y);
  }
  for (const [a, b] of runsOf(still)) {
    const long = (b - a) / fps;
    if (long < HOLD_NOTE) continue;
    /* every step too small to see, yet the picture went somewhere (further than a breath): it creeps */
    const net = stepOf(frames[a], frames[b], keepAt(a) ?? undefined);
    const middle = [...steps.slice(a, b)].sort((x, y) => x - y)[(b - a) >> 1];
    if (net >= CREEP_NET && middle >= CREEP_STEP && !staysPut(frames, a, b, w, h, keepAt(a) ?? undefined)) found.push({ check: 'drift', level: long >= HOLD_BAD ? '!' : '~', from: t(a), to: t(b), said: `${long.toFixed(1)} 秒里每一步都几乎看不出动，净变化 ${net.toFixed(1)}：慢到像没动` });
    else found.push({ check: 'hold', level: long >= HOLD_BAD ? '!' : '~', from: t(a), to: t(b), said: `内容区 ${long.toFixed(1)} 秒几乎没有变化（轻微呼吸、晃动也算停留）` });
  }
  for (const [x, y] of piecesOf()) {
    const long = (y - x) / fps, part = steps.slice(x, y);
    const net = stepOf(frames[x], frames[y], keepAt(x) ?? undefined);
    if (long >= DRIFT_MIN && Math.max(...part) < SLOW_STEP && net < DRIFT_NET) {
      found.push({ check: 'drift', level: long >= HOLD_BAD ? '!' : '~', from: t(x), to: t(y), said: `一直在动但每步都很小（平均 ${mean(part).toFixed(2)}），${long.toFixed(1)} 秒净变化只有 ${net.toFixed(1)}` });
      continue;
    }
    if (footage || long <= MOVE_MAX) continue;
    /* how the picture moved, a second at a time (a slow push moves under a pixel a step): a shift or a scale that explains
       most of the change is a pan, a scroll, a push or a pull; what neither explains is things changing in it (a person
       talking, footage), not one move */
    let vertical = 0, panned = 0, zoomed = 0, looked = 0;
    for (let i = x; i < y;) {
      /* frames far enough apart to show the move (a fast one: the next; a slow push, under a pixel a step: up to a second
         on), the stride lengthened until a shift or a scale explains the change, or a second */
      const keep = keepAt(i) ?? undefined;
      let stride = 1, how = /** @type {'pan' | 'zoom' | null} */ (null), dx = 0, dy = 0, changed = false;
      for (;;) {
        const j = Math.min(y, i + stride), raw = stepOf(frames[i], frames[j], keep);
        if (raw >= 2 * STILL_STEP) {
          changed = true;
          const s = shiftOf(frames[i], frames[j], w, h, keep, 6);
          if ((s.dx || s.dy) && s.res < EXPLAINS * raw) { how = 'pan'; dx = s.dx; dy = s.dy; break; }
          if (zoomOf(frames[i], frames[j], w, h, keep).res < EXPLAINS * raw) { how = 'zoom'; break; }
        }
        if (stride >= MOVE_STRIDE || j >= y) break;
        stride = Math.min(MOVE_STRIDE, stride * 2);
      }
      i += Math.max(1, stride >> 1);
      looked++;
      if (!changed) continue;
      if (how === 'pan') { panned++; if (Math.abs(dy) >= 1 && Math.abs(dy) >= 2 * Math.abs(dx)) vertical++; }
      else if (how === 'zoom') zoomed++;
    }
    if (!looked) continue;
    if (long > SCROLL_MAX && vertical / looked >= 0.5) {
      found.push({ check: 'scroll', level: '!', from: t(x), to: t(y), said: `画面以上下平移为主连续 ${long.toFixed(1)} 秒` });
    } else if ((panned + zoomed) / looked >= 0.5 && burstsOf(part) === 1) {
      found.push({ check: 'move', level: long > MOVE_BAD ? '!' : '~', from: t(x), to: t(y), said: `一次${panned >= zoomed ? '平移' : '推拉'}持续 ${long.toFixed(1)} 秒没停` });
    }
  }
  return { steps, still, judged, findings: found };
}

/** @param {number[]} v */
const mean = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);

/*
 * 叠化 (总指挥 11-21, 动效评测: two titles crossfading inside one page — two layers of words on top of each other for a
 * moment — were never seen: look --seams looks only at the cuts between clips, and a dissolve's middle over similar
 * backgrounds, or between a light page and a dark one, is not flatter than its sides). Here, on the same grey frames as
 * 动态 and within what it judges: a frame that is a mix of the frames either side of it, those two being two pictures.
 */
/** Frames either side looked at as the two pictures (at CHECK_FPS: 0.2–0.4 s, a short crossfade and a long one). */
export const BLEND_K = Object.freeze([2, 3, 4]);
/**
 * The two pictures differ: mean grey difference over what is looked at, at least this. Low on purpose (the tiles below
 * decide): on 270 × 480 renders read 72 × 128, a still page through the encoder stays under 0.3; two lines of 40 px title
 * changing over a plain page 3.4–4.3, a light page and a dark one 40 and up.
 */
export const BLEND_DIFF = 1;
/** The frame is a mix: the share of the first picture in it (α) between these — not the one side or the other. */
export const BLEND_MIX = Object.freeze([0.25, 0.75]);
/**
 * The mix explains the frame: what is left after it at most this share of the two pictures' difference (L2).
 * Calibrated: two titles crossfading 0.12–0.31 (where their letters cross, layers over layers do not add up exactly),
 * a title sliding in 0.6 and up.
 */
export const BLEND_FIT = 0.4;
/** Where the two pictures differ is looked at in tiles this many px a side (at 72 × 128: a letter of a 40 px title is one or two). */
export const BLEND_TILE = 8;
/**
 * A tile holds two pictures when each of a and b has structure there the other does not explain — neither by its grey
 * scaled and lifted (a dim, a background changing colour under the same words), nor moved by up to BLEND_REACH px about
 * the whole picture's move (a pan, a push, a person turning) — at least this much of it (RMS grey levels left) …
 */
export const BLEND_STRUCT = 6;
/**
 * … at least this share of that picture's own spread there: gone, not moved. Calibrated: a pan or a push over a
 * detailed picture leaves at most 0.51 of a tile (fine detail read small cannot be moved exactly); two titles
 * crossfading 0.65–0.97 in seven tiles or more …
 */
export const BLEND_GONE = 0.65;
/**
 * … and this many times the structure that picture has around and elsewhere (the larger of the tiles up to two away,
 * three in four of them, and of all the others, four in five): its own, not a textured background a layer fades in over
 * (a photo under a title fading in is as busy beside the title as under it). Calibrated: a title with a shadow fading in
 * over a detailed picture leaves 1 tile of 12, a white card 0.
 */
export const BLEND_OWN = 2;
/** How far (px of the grey picture, each way) about the whole picture's move a tile's structure may have moved and still be the same picture (a person turning, a hand). */
export const BLEND_REACH = 4;
/** Two pictures on top of each other: at least this many such tiles … */
export const BLEND_TILES = 3;
/**
 * … of the tiles where each picture has structure, at least this share gone from a and new in b (replaced, not moving)
 * … Calibrated on 417 s of the AI-generated shots the app ships as demos: people and cameras moving 0.03–0.17; two
 * titles crossfading 0.28–0.44, a picture dissolving into another 0.37–0.92.
 */
export const BLEND_REPLACED = 0.25;
/**
 * … and the frame is the mix there: in those tiles, what is left after the mix at most this share of the two pictures'
 * difference (median). Calibrated: dissolves 0.01–0.24; comments scrolling over a face in the demo shots 0.36.
 */
export const BLEND_TILE_FIT = 0.3;
/** A pixel whose grey differs between the two pictures by this much is where they differ; a tile with a few of them is. */
const BLEND_PIXEL = 16;
/**
 * Frames in a row (at CHECK_FPS) a mix takes to be said: a dissolve of half a second shows in three or four; one frame
 * alone was, in the demo shots, a hard cut with the light changing after it.
 */
export const BLEND_FRAMES = 2;

/**
 * Whether frame f is a mix of a and b, two different pictures (叠化): f ≈ α·a + (1 − α)·b over what is looked at, the
 * two differ a lot, α in BLEND_MIX, little left after the mix, and a and b two pictures on top of each other where they
 * differ (twoPictures). `why` says which test it failed.
 * @param {Uint8Array} a @param {Uint8Array} f @param {Uint8Array} b @param {number} w @param {number} h @param {Uint8Array} [keep]
 * @returns {{ blend: boolean, why: string, diff: number, alpha: number, fit: number }}
 */
export function blendAt(a, f, b, w, h, keep) {
  let n = 0, sum = 0, dd = 0, rd = 0;
  for (let p = 0; p < a.length; p++) {
    if (keep && !keep[p]) continue;
    const d = a[p] - b[p], r = f[p] - b[p];
    sum += Math.abs(d); dd += d * d; rd += r * d; n++;
  }
  const diff = n ? sum / n : 0;
  if (diff < BLEND_DIFF || !dd) return { blend: false, why: 'alike', diff, alpha: NaN, fit: NaN };
  const alpha = rd / dd;
  if (alpha < BLEND_MIX[0] || alpha > BLEND_MIX[1]) return { blend: false, why: 'one side', diff, alpha, fit: NaN };
  let res = 0;
  for (let p = 0; p < a.length; p++) {
    if (keep && !keep[p]) continue;
    const e = f[p] - b[p] - alpha * (a[p] - b[p]);
    res += e * e;
  }
  const fit = Math.sqrt(res / dd);
  const said = { diff, alpha, fit };
  if (fit > BLEND_FIT) return { blend: false, why: 'no mix', ...said };
  if (!twoPictures(a, f, b, alpha, w, h, keep).two) return { blend: false, why: 'one picture', ...said };
  return { blend: true, why: '', ...said };
}

/**
 * Whether a and b, the frames either side of f (f ≈ alpha·a + (1 − alpha)·b), are two pictures on top of each other
 * where they differ: of the tiles (BLEND_TILE) where they differ, at least BLEND_TILES where a has structure b does not
 * explain and b structure a does not (explained: by the other's grey scaled and lifted, or by the other moved up to
 * BLEND_REACH px about the whole picture's move) — at least BLEND_STRUCT, BLEND_GONE of the tile's own spread, and
 * BLEND_OWN times that picture's structure around and elsewhere (none: the whole picture changed); of each picture's
 * structure there BLEND_REPLACED gone or new; and f the mix in those tiles (BLEND_TILE_FIT).
 * A title fading in or out over a plain page: the plain side has nothing the other does not explain. A layer fading in
 * over a photo: the photo it hides is no busier than beside it. A pan, a push, a dim, a background changing colour under
 * the same words: explained. Two titles apart, one fading out as the other fades in: each tile holds only one of them.
 * @param {Uint8Array} a @param {Uint8Array} f @param {Uint8Array} b @param {number} alpha @param {number} w @param {number} h @param {Uint8Array} [keep]
 * @returns {{ tiles: number, zone: number, replaced: number, mixed: number, two: boolean }}
 */
export function twoPictures(a, f, b, alpha, w, h, keep) {
  const S = BLEND_TILE, tw = Math.ceil(w / S), th = Math.ceil(h / S), full = (S * S) / 2;
  /** @type {{ px: number[], zone: boolean, sdA: number, sdB: number }[]} */
  const tiles = [];
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    const px = [];
    let changed = 0;
    for (let y = ty * S; y < Math.min(h, ty * S + S); y++) for (let x = tx * S; x < Math.min(w, tx * S + S); x++) {
      const p = y * w + x;
      if (keep && !keep[p]) continue;
      px.push(p);
      if (Math.abs(a[p] - b[p]) >= BLEND_PIXEL) changed++;
    }
    tiles.push({ px, zone: px.length >= full && changed >= 3, sdA: sdOf(a, px), sdB: sdOf(b, px) });
  }
  /* the structure each picture has around where they differ (tiles up to two away) and elsewhere */
  const ringA = [], ringB = [], elseA = [], elseB = [];
  for (let k = 0; k < tiles.length; k++) {
    const t = tiles[k];
    if (t.zone || t.px.length < full) continue;
    elseA.push(t.sdA); elseB.push(t.sdB);
    const x = k % tw, y = Math.floor(k / tw);
    let near = false;
    for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < tw && yy < th && tiles[yy * tw + xx].zone) { near = true; break; }
    }
    if (near) { ringA.push(t.sdA); ringB.push(t.sdB); }
  }
  const part = (/** @type {number[]} */ v, /** @type {number} */ q) => (v.length >= 3 ? [...v].sort((x, y) => x - y)[Math.min(v.length - 1, Math.floor(q * v.length))] : 0);
  const needA = Math.max(BLEND_STRUCT, BLEND_OWN * Math.max(part(ringA, 0.75), part(elseA, 0.8)));
  const needB = Math.max(BLEND_STRUCT, BLEND_OWN * Math.max(part(ringB, 0.75), part(elseB, 0.8)));
  /* the whole picture's move, a to b (a pan): the tiles are moved about it */
  const move = coarseShift(a, b, w, h, keep, 6);
  let two = 0, zone = 0, ownA = 0, goneA = 0, ownB = 0, newB = 0;
  /** how well the mix explains the frame in each tile holding two pictures */
  const fits = [];
  for (const t of tiles) {
    if (!t.zone) continue;
    zone++;
    let gone = false, fresh = false;
    if (t.sdA >= needA) { ownA++; const enough = Math.max(needA, BLEND_GONE * t.sdA); gone = unexplained(b, a, t.px, w, h, -move.dx, -move.dy, enough) >= enough; goneA += Number(gone); }
    if (t.sdB >= needB) { ownB++; const enough = Math.max(needB, BLEND_GONE * t.sdB); fresh = unexplained(a, b, t.px, w, h, move.dx, move.dy, enough) >= enough; newB += Number(fresh); }
    if (gone && fresh) {
      two++;
      let e = 0, d = 0;
      for (const p of t.px) { const x = a[p] - b[p], y = f[p] - b[p] - alpha * x; d += x * x; e += y * y; }
      fits.push(d ? Math.sqrt(e / d) : 0);
    }
  }
  /* replaced, not moving: of each picture's structure where they differ, most is gone (a) or new (b) */
  const replaced = Math.min(ownA ? goneA / ownA : 0, ownB ? newB / ownB : 0);
  /* the frame the mix there, tile by tile: a thing moved further than BLEND_REACH (words scrolling, a mouth opening) is
     one copy between its two places, where the mix would show two ghosts */
  const mixed = fits.length ? [...fits].sort((x, y) => x - y)[fits.length >> 1] : Infinity;
  return { tiles: two, zone, replaced, mixed, two: two >= BLEND_TILES && replaced >= BLEND_REPLACED && mixed <= BLEND_TILE_FIT };
}

/** The whole picture's shift a to b in whole px within ±r (shiftOf's), read on every other pixel each way (a quarter of the work). */
function coarseShift(/** @type {Uint8Array} */ a, /** @type {Uint8Array} */ b, /** @type {number} */ w, /** @type {number} */ h, /** @type {Uint8Array | undefined} */ keep, /** @type {number} */ r) {
  let best = { dx: 0, dy: 0, res: Infinity };
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    let s = 0, n = 0;
    for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y += 2) {
      const row = y * w, from = (y - dy) * w - dx;
      for (let x = Math.max(0, dx); x < Math.min(w, w + dx); x += 2) if (!keep || keep[row + x]) { s += Math.abs(a[from + x] - b[row + x]); n++; }
    }
    const res = n ? s / n : Infinity;
    if (res < best.res - 1e-9 || (Math.abs(res - best.res) <= 1e-9 && Math.abs(dx) + Math.abs(dy) < Math.abs(best.dx) + Math.abs(best.dy))) best = { dx, dy, res };
  }
  return best;
}

/** The spread (standard deviation) of a picture's grey over some of its pixels. @param {Uint8Array} f @param {number[]} px */
function sdOf(f, px) {
  let s = 0, q = 0;
  for (const p of px) { s += f[p]; q += f[p] * f[p]; }
  return px.length ? Math.sqrt(Math.max(0, q / px.length - (s / px.length) ** 2)) : 0;
}

/**
 * What of y over the pixels `px` its other picture x does not explain (RMS grey levels left): the least of x's grey
 * scaled and lifted (least squares, either sign) and x moved by (dx, dy) and up to BLEND_REACH px more (whole pixels,
 * then a half pixel about the best), read between pixels. Under `enough` it stops looking: explained.
 * @param {Uint8Array} x @param {Uint8Array} y @param {number[]} px @param {number} w @param {number} h @param {number} dx @param {number} dy @param {number} enough
 */
function unexplained(x, y, px, w, h, dx, dy, enough) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (const p of px) { n++; sx += x[p]; sy += y[p]; sxx += x[p] * x[p]; sxy += x[p] * y[p]; syy += y[p] * y[p]; }
  const vx = sxx / n - (sx / n) ** 2, vy = syy / n - (sy / n) ** 2, cov = sxy / n - (sx / n) * (sy / n);
  let best = Math.sqrt(Math.max(0, vx > 1e-9 ? vy - (cov * cov) / vx : vy));
  if (best < enough) return best;
  const moved = (/** @type {number} */ mx, /** @type {number} */ my) => {
    let s = 0, m = 0;
    for (const p of px) {
      const fx = (p % w) - mx, fy = Math.floor(p / w) - my, x0 = Math.floor(fx), y0 = Math.floor(fy);
      if (x0 < 0 || y0 < 0 || x0 + 1 >= w || y0 + 1 >= h) continue;
      const tx = fx - x0, ty = fy - y0, i = y0 * w + x0;
      const v = (x[i] * (1 - tx) + x[i + 1] * tx) * (1 - ty) + (x[i + w] * (1 - tx) + x[i + w + 1] * tx) * ty;
      s += (v - y[p]) ** 2; m++;
    }
    return m >= px.length / 2 ? Math.sqrt(s / m) : Infinity;
  };
  let at = { mx: dx, my: dy, res: Infinity };
  for (let oy = -BLEND_REACH; oy <= BLEND_REACH; oy++) for (let ox = -BLEND_REACH; ox <= BLEND_REACH; ox++) {
    const res = moved(dx + ox, dy + oy);
    if (res < at.res) at = { mx: dx + ox, my: dy + oy, res };
  }
  best = Math.min(best, at.res);
  for (let oy = -1; oy <= 1 && best >= enough; oy++) for (let ox = -1; ox <= 1 && best >= enough; ox++) if (ox || oy) best = Math.min(best, moved(at.mx + ox / 2, at.my + oy / 2));
  return best;
}

/**
 * 叠化: the frames that are a mix of two pictures (blendAt, the pictures BLEND_K frames either side), within what
 * `keepAt` judges at every step between them; one finding a stretch of them (a frame between two not one does not split
 * it) of BLEND_FRAMES or more. `skip(from, to)`: seconds not looked at (a dissolve the film says it means: an author's
 * 叠化 between clips).
 * @param {{ frames: Uint8Array[], w: number, h: number, fps: number, keepAt: (i: number) => Uint8Array | null, skip?: (from: number, to: number) => boolean }} o
 * @returns {{ at: number[], findings: Finding[] }}
 */
export function blendsOf({ frames, w, h, fps, keepAt, skip = () => false }) {
  const n = frames.length;
  const flagged = new Array(n).fill(false);
  /** what every step from a to b judges */
  const keepFor = (/** @type {number} */ a, /** @type {number} */ b) => {
    const seen = new Set();
    /** @type {Uint8Array | null} */
    let out = null;
    for (let j = a; j < b; j++) {
      const m = keepAt(j);
      if (!m) return null;
      if (seen.has(m)) continue;
      seen.add(m);
      if (!out) { out = m; continue; }
      /** @type {Uint8Array} */
      const both = Uint8Array.from(out);
      for (let p = 0; p < both.length; p++) both[p] &= m[p];
      out = both;
    }
    return out;
  };
  for (let i = 1; i < n - 1; i++) {
    for (const k of BLEND_K) {
      const a = i - k, b = i + k;
      if (a < 0 || b >= n || skip(a / fps, b / fps)) continue;
      const keep = keepFor(a, b);
      if (keep && blendAt(frames[a], frames[i], frames[b], w, h, keep).blend) { flagged[i] = true; break; }
    }
  }
  for (let i = 1; i < n - 1; i++) if (!flagged[i] && flagged[i - 1] && flagged[i + 1]) flagged[i] = true;
  const t = (/** @type {number} */ i) => Number((i / fps).toFixed(2));
  /** @type {Finding[]} */
  const findings = runsOf(flagged).filter(([a, b]) => b - a >= BLEND_FRAMES).map(([a, b]) => ({ check: 'blend', level: '~', from: t(a), to: t(b - 1), said: '两层画面叠在一起（标题切换请硬切）' }));
  return { at: flagged.flatMap((x, i) => (x ? [i] : [])), findings };
}

/*
 * 主色突变 (总指挥 11-21, 动效评测: a film's dominant colour switched from dark green to bright lime around 18 s and
 * stayed; the skill asks for one palette a film). A second at a time, the dominant colour of what is judged (the
 * presenter's window and, a line up, the subtitle band left out), in OKLab.
 */
/** Seconds: the old palette held at least this long before the switch, the new one at least this long after it. */
export const PALETTE_HOLD = 3;
/** A change of palette: lightness (OKLab L, 0–1) by this much … */
export const PALETTE_L = 0.2;
/** … or hue by this many degrees, both colours colourful enough (chroma at least PALETTE_CHROMA) to have one … */
export const PALETTE_HUE = 40, PALETTE_CHROMA = 0.04;
/** … or chroma by this much (a grey page turning a strong colour). */
export const PALETTE_CHROMA_STEP = 0.1;
/** A colour within this (OKLab distance) of another is that colour. */
export const PALETTE_NEAR = 0.1;
/** Gone: the old colour on less than this share of the picture after the switch, the new one on less before it. */
export const PALETTE_GONE = 0.1;
/** At most this many switches said. */
export const PALETTE_MAX = 3;
/**
 * A plain card (black, white or grey: chroma under PALETTE_CHROMA) the film opens or ends on, held at most this many
 * seconds, is a title or an end card, not a palette: no switch is said into or out of it.
 */
export const PALETTE_CARD = 6;

/** sRGB 0–255 to linear light, by value */
const LINEAR = Float64Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** @typedef {{ L: number, a: number, b: number }} Lab an OKLab colour */
/** OKLab of an sRGB colour, 0–255 a channel. @param {number} r @param {number} g @param {number} b @returns {Lab} */
export function oklab(r, g, b) {
  const R = LINEAR[r], G = LINEAR[g], B = LINEAR[b];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s };
}
const labDistance = (/** @type {Lab} */ x, /** @type {Lab} */ y) => Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);

/**
 * A picture's palette (rgb24, three bytes a pixel), over what is looked at: its colours by share (OKLab bins of 0.05 L ×
 * 0.04 a × 0.04 b, those on at least half a percent of it), and the dominant one — the most taken bin with the bins
 * around it, averaged. null when nothing is looked at.
 * @param {Uint8Array} rgb @param {Uint8Array | null} [keep]
 * @returns {{ colour: Lab, share: number, bins: (Lab & { share: number })[] } | null}
 */
export function paletteOf(rgb, keep) {
  const N = 21, size = N * N * N;
  const count = new Uint32Array(size), sL = new Float64Array(size), sa = new Float64Array(size), sb = new Float64Array(size);
  const bin = (/** @type {number} */ v, /** @type {number} */ from, /** @type {number} */ step) => Math.min(N - 1, Math.max(0, Math.floor((v - from) / step)));
  let n = 0;
  for (let p = 0; p * 3 + 2 < rgb.length; p++) {
    if (keep && !keep[p]) continue;
    const c = oklab(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]);
    const k = (bin(c.L, 0, 0.05) * N + bin(c.a, -0.42, 0.04)) * N + bin(c.b, -0.42, 0.04);
    count[k]++; sL[k] += c.L; sa[k] += c.a; sb[k] += c.b; n++;
  }
  if (!n) return null;
  let top = 0;
  for (let k = 1; k < size; k++) if (count[k] > count[top]) top = k;
  const tl = Math.floor(top / (N * N)), ta = Math.floor(top / N) % N, tb = top % N;
  let c = 0, L = 0, A = 0, B = 0;
  for (let dl = -1; dl <= 1; dl++) for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
    const l = tl + dl, a = ta + da, b = tb + db;
    if (l < 0 || a < 0 || b < 0 || l >= N || a >= N || b >= N) continue;
    const k = (l * N + a) * N + b;
    c += count[k]; L += sL[k]; A += sa[k]; B += sb[k];
  }
  /** @type {(Lab & { share: number })[]} */
  const bins = [];
  for (let k = 0; k < size; k++) if (count[k] >= 0.005 * n) bins.push({ L: sL[k] / count[k], a: sa[k] / count[k], b: sb[k] / count[k], share: count[k] / n });
  return { colour: { L: L / c, a: A / c, b: B / c }, share: c / n, bins };
}

/** The share of a palette within PALETTE_NEAR of a colour. @param {{ bins: (Lab & { share: number })[] }} p @param {Lab} c */
export function shareNear(p, c) {
  return p.bins.reduce((s, x) => s + (labDistance(x, c) <= PALETTE_NEAR ? x.share : 0), 0);
}

/** Whether two dominant colours are two palettes: lightness, hue (both colourful) or chroma apart. @param {Lab} x @param {Lab} y */
export function paletteChanged(x, y) {
  const cx = Math.hypot(x.a, x.b), cy = Math.hypot(y.a, y.b);
  if (Math.abs(x.L - y.L) >= PALETTE_L || Math.abs(cx - cy) >= PALETTE_CHROMA_STEP) return true;
  if (cx < PALETTE_CHROMA || cy < PALETTE_CHROMA) return false;
  const turn = Math.abs(Math.atan2(x.b, x.a) - Math.atan2(y.b, y.a)) * (180 / Math.PI);
  return Math.min(turn, 360 - turn) >= PALETTE_HUE;
}

/**
 * A colour said in words (深绿, 亮黄绿, 浅灰): a neutral by its lightness, else its hue (OKLCH degrees) with 深 / 亮.
 * @param {Lab} c
 */
export function colourName(c) {
  const chroma = Math.hypot(c.a, c.b);
  if (chroma < 0.035) return c.L < 0.25 ? '黑' : c.L < 0.45 ? '深灰' : c.L < 0.7 ? '灰' : c.L < 0.9 ? '浅灰' : '白';
  const h = ((Math.atan2(c.b, c.a) * 180) / Math.PI + 360) % 360;
  const hue = h < 15 || h >= 345 ? '玫红' : h < 50 ? '红' : h < 80 ? '橙' : h < 115 ? '黄' : h < 138 ? '黄绿' : h < 175 ? '绿' : h < 220 ? '青' : h < 285 ? '蓝' : h < 320 ? '紫' : '品红';
  if (c.L > 0.75 && (hue === '玫红' || hue === '红' || hue === '品红')) return '粉';
  return `${c.L < 0.45 ? '深' : c.L > 0.75 ? '亮' : ''}${hue}`;
}

/**
 * 主色突变: where the film's dominant colour switches for good. `seconds[s]` the palette of the film at s (null: not
 * judged). Seconds of one dominant colour make a run (a second of another between two of one does not split it); a
 * switch between two runs is said when the old one held PALETTE_HOLD seconds and the new one holds as long after, the
 * switch is abrupt (the colours either side of it apart, not a slow drift), and it lasts: the old colour hardly on the
 * picture after it, the new one hardly before it — a scene of another colour that the film comes back from, or two
 * colours taken in turn, is no switch. At most PALETTE_MAX. `cutAt(last, first)`: the moment between the old
 * palette's last second and the new one's first that it changed (the grey frames' largest step), else the first.
 * @param {(ReturnType<typeof paletteOf>)[]} seconds @param {{ cutAt?: (last: number, first: number) => number | null }} [o]
 * @returns {Finding[]}
 */
export function paletteJumps(seconds, { cutAt = () => null } = {}) {
  /** @typedef {{ list: number[], colour: Lab }} Run */
  /** @type {Run[]} */
  let runs = [];
  const colourOf = (/** @type {number[]} */ list) => {
    const cs = list.map((s) => /** @type {NonNullable<typeof seconds[number]>} */ (seconds[s]).colour);
    return { L: mean(cs.map((c) => c.L)), a: mean(cs.map((c) => c.a)), b: mean(cs.map((c) => c.b)) };
  };
  seconds.forEach((p, s) => {
    if (!p) return;
    const last = runs.at(-1);
    if (last && !paletteChanged(last.colour, p.colour)) { last.list.push(s); last.colour = colourOf(last.list); } else runs.push({ list: [s], colour: p.colour });
  });
  for (let merged = true; merged;) {
    merged = false;
    for (let j = 1; j < runs.length - 1; j++) {
      if (runs[j].list.length > 1 || paletteChanged(runs[j - 1].colour, runs[j + 1].colour)) continue;
      const list = [...runs[j - 1].list, ...runs[j].list, ...runs[j + 1].list];
      runs = [...runs.slice(0, j - 1), { list, colour: colourOf(list) }, ...runs.slice(j + 2)];
      merged = true;
      break;
    }
  }
  const held = (/** @type {Run} */ r) => r.list[r.list.length - 1] - r.list[0] + 1;
  const judged = seconds.flatMap((p, s) => (p ? [s] : []));
  const shareOver = (/** @type {number[]} */ list, /** @type {Lab} */ c) => mean(list.map((s) => shareNear(/** @type {NonNullable<typeof seconds[number]>} */ (seconds[s]), c)));
  /** @type {Finding[]} */
  const found = [];
  /* an opening or end card of no colour, short: a title or an outro (a black end card is the film ending, not its palette) */
  const card = (/** @type {Run} */ r) => held(r) <= PALETTE_CARD && Math.hypot(r.colour.a, r.colour.b) < PALETTE_CHROMA;
  for (let j = 0; j + 1 < runs.length; j++) {
    const x = runs[j], y = runs[j + 1];
    if (held(x) < PALETTE_HOLD || held(y) < PALETTE_HOLD || !paletteChanged(x.colour, y.colour)) continue;
    if ((j === 0 && card(x)) || (j + 2 === runs.length && card(y))) continue;
    const last = x.list[x.list.length - 1], first = y.list[0];
    const before = /** @type {Lab} */ (seconds[last]?.colour), after = [y.list[0], y.list[1]].filter((s) => s != null).map((s) => /** @type {Lab} */ (seconds[s]?.colour));
    if (!after.some((c) => paletteChanged(before, c))) continue;
    if (shareOver(judged.filter((s) => s >= first), x.colour) >= PALETTE_GONE || shareOver(judged.filter((s) => s < first), y.colour) >= PALETTE_GONE) continue;
    const at = cutAt(last, first) ?? first;
    found.push({ check: 'palette', level: '~', from: at, to: at, said: `整片从${colourName(x.colour)}换成${colourName(y.colour)}（整片一套主色，换场不换主题色）` });
  }
  return found.slice(0, PALETTE_MAX);
}

/**
 * The still share of the film and its dead lines (a line said over a still picture), on what was judged and not exempt.
 * @param {{ still: boolean[], judged: boolean[], fps: number, lines: { from: number, to: number }[], exempt?: (from: number, to: number) => boolean }} o
 */
export function stillShare({ still, judged, fps, lines, exempt = () => false }) {
  let looked = 0, stillCount = 0;
  still.forEach((s, i) => { if (!judged[i] || exempt(i / fps, (i + 1) / fps)) return; looked++; if (s) stillCount++; });
  let counted = 0;
  /** @type {number[]} */
  const dead = [];
  lines.forEach((line, k) => {
    if (exempt(line.from, line.to)) return;
    const a = Math.max(0, Math.round(line.from * fps)), b = Math.min(still.length, Math.round(line.to * fps));
    let n = 0, s = 0;
    for (let i = a; i < b; i++) if (judged[i]) { n++; if (still[i]) s++; }
    if (!n) return;
    counted++;
    if (s / n >= DEAD_SHARE) dead.push(k);
  });
  return { share: looked ? stillCount / looked : 0, seconds: looked / fps, dead, lines: counted };
}

/**
 * 可读性 · 密字: each second's word boxes (Vision, boxes as [x, y, w, h] shares of the picture), the subtitle band left out:
 * many boxes, few of them big enough to read.
 * @param {{ t: number, text: { s: string, box: number[] }[] }[]} seconds @param {{ outside?: (t: number, box: number[]) => boolean }} [o]
 */
export function denseOf(seconds, { outside = () => true } = {}) {
  const per = seconds.map(({ t, text }) => {
    const boxes = text.filter((x) => x.s?.trim() && outside(t, x.box));
    const area = boxes.reduce((s, x) => s + x.box[2] * x.box[3], 0);
    const big = boxes.filter((x) => x.box[3] >= BIG_TEXT).reduce((s, x) => s + x.box[2] * x.box[3], 0);
    const share = area ? big / area : 1;
    return { t, count: boxes.length, share, dense: boxes.length >= DENSE_BOXES && share < DENSE_BIG_SHARE };
  });
  /** @type {Finding[]} */
  const found = [];
  /* runs of dense seconds; a second not read (a gap in t) splits one */
  /** @type {[number, number][]} */
  const runs = [];
  let start = -1;
  per.forEach((x, i) => {
    if (start >= 0 && !(x.dense && x.t - per[i - 1].t <= 1 + 1e-6)) { runs.push([start, i]); start = -1; }
    if (x.dense && start < 0) start = i;
  });
  if (start >= 0) runs.push([start, per.length]);
  for (const [a, b] of runs) {
    const long = b - a;
    if (long < 2) continue;
    const part = per.slice(a, b), most = Math.max(...part.map((x) => x.count)), share = Math.min(...part.map((x) => x.share));
    found.push({ check: 'dense', level: long >= 3 ? '!' : '~', from: per[a].t, to: per[b - 1].t + 1, said: `${long} 秒里一屏 ${most} 个字块，够大的字（高 ≥ 画面 ${(BIG_TEXT * 100).toFixed(1)}%）只占字面积 ${Math.round(share * 100)}%` });
  }
  return { per, findings: found };
}

/**
 * 字不停: words on screen that never stay put for a second, for longer than NONSTOP_MAX: of the words a second shows, less
 * than 70 % of their area is at the same place the next second (new words coming in do not count against it).
 * @param {{ t: number, text: { s: string, box: number[] }[] }[]} seconds @param {{ outside?: (t: number, box: number[]) => boolean }} [o]
 */
export function nonstopOf(seconds, { outside = () => true } = {}) {
  const boxes = seconds.map(({ t, text }) => text.filter((x) => x.s?.trim() && outside(t, x.box)).map((x) => x.box));
  const same = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.abs(a[0] + a[2] / 2 - b[0] - b[2] / 2) < 0.015 && Math.abs(a[1] + a[3] / 2 - b[1] - b[3] / 2) < 0.015 && Math.abs(a[3] - b[3]) < 0.25 * Math.max(a[3], b[3]);
  /** settled[k]: second k's words are where they were at second k - 1 (or there are none) */
  const unsettled = boxes.map((now, k) => {
    if (!now.length || k === 0 || seconds[k].t - seconds[k - 1].t > 1 + 1e-6) return false;
    const before = boxes[k - 1];
    if (!before.length) return false;
    const area = before.reduce((s, b) => s + b[2] * b[3], 0);
    const stay = before.filter((b) => now.some((x) => same(b, x))).reduce((s, b) => s + b[2] * b[3], 0);
    return stay < 0.7 * area;
  });
  /** @type {Finding[]} */
  const found = [];
  for (const [a, b] of runsOf(unsettled)) {
    /* from the second before the first that moved */
    const from = seconds[a - 1].t, to = seconds[b - 1].t, long = to - from;
    if (long > NONSTOP_MAX) found.push({ check: 'nonstop', level: '!', from, to, said: `画面上有字，${long.toFixed(0)} 秒里字一直在动，没停下来让人读` });
  }
  return found;
}

const DIGITS = /** @type {Record<string, number>} */ ({ 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 });
const CN = /[零〇一二两三四五六七八九十百千万亿点]{2,}/g;
/**
 * A number written in Chinese (八十二, 三点五, 一千零五, 三千五, 二零二六), or null when it is not one (三四十: three or
 * four tens; 一一: one by one).
 * @param {string} s
 */
export function chineseNumber(s) {
  const parts = s.split('点');
  if (parts.length > 2 || parts[0] === '') return null;
  const [whole, frac] = parts;
  const digit = (/** @type {string} */ c) => (Object.hasOwn(DIGITS, c) ? DIGITS[c] : -1);
  let value;
  if (!/[十百千万亿]/.test(whole)) {
    /* written digit by digit (二零二六, 三点五): three digits or more, else a word (一一), unless a decimal point follows */
    if (whole.length < (frac === undefined ? 3 : 1) || [...whole].some((c) => digit(c) < 0)) return null;
    value = Number([...whole].map(digit).join(''));
  } else {
    let yi = 0, wan = 0, section = 0, num = -1, unit = 0;
    for (const c of whole) {
      const d = digit(c);
      if (d >= 0) { if (num > 0) return null; num = d; unit = d === 0 ? 0 : unit; continue; }
      const small = { 十: 10, 百: 100, 千: 1000 }[/** @type {'十'} */ (c)];
      if (small) {
        if (num < 0 && c !== '十') return null;
        section += (num < 0 ? 1 : num) * small; num = -1; unit = small; continue;
      }
      if (c === '万') { wan = (section + Math.max(0, num)) * 1e4; section = 0; num = -1; unit = 1e4; continue; }
      yi = (wan + section + Math.max(0, num)) * 1e8; wan = 0; section = 0; num = -1; unit = 1e8;
    }
    /* 三千五, 两百五, 一万二: the digit after a unit is the next unit down */
    const last = num > 0 && unit >= 100 && digit(whole.at(-2) ?? '') < 0 ? num * (unit / 10) : Math.max(0, num);
    value = yi + wan + section + last;
  }
  if (frac !== undefined) {
    if (!frac || [...frac].some((c) => digit(c) < 0)) return null;
    value = Number(`${value}.${[...frac].map(digit).join('')}`);
  }
  return Number.isFinite(value) ? value : null;
}

/**
 * The numbers a text says, as values: 82, 3.5, 1,000, 2.5万, 八十二, 百分之六十. Small whole numbers in Chinese (一, 两, 三:
 * 一起, 两个) are words more than numbers: left out.
 * @param {string} text @returns {number[]}
 */
export function numbersIn(text) {
  const out = [];
  const s = String(text ?? '').replace(/百分之/g, '');
  for (const m of s.matchAll(/(\d+(?:,\d{3})*(?:\.\d+)?)\s*([万亿])?/g)) {
    const v = Number(m[1].replace(/,/g, '')) * (m[2] === '万' ? 1e4 : m[2] === '亿' ? 1e8 : 1);
    if (Number.isFinite(v)) out.push(v);
  }
  for (const m of s.matchAll(CN)) {
    const v = chineseNumber(m[0]);
    if (v != null && (v >= 10 || !Number.isInteger(v))) out.push(v);
  }
  return out;
}

/**
 * 数字: each line's numbers looked for in the picture's words from a second before it to a second after.
 * @param {{ from: number, to: number, text: string }[]} lines @param {{ t: number, text: { s: string }[] }[]} seconds
 */
export function numbersOf(lines, seconds) {
  /** @type {Finding[]} */
  const found = [];
  let said = 0;
  lines.forEach((line, k) => {
    const wanted = [...new Set(numbersIn(line.text))];
    if (!wanted.length) return;
    said++;
    const around = seconds.filter((x) => x.t >= line.from - 1 - 1e-6 && x.t <= line.to + 1 + 1e-6);
    if (!around.length) return;
    const screen = around.flatMap((x) => x.text.map((w) => w.s ?? '')).join(' ');
    const shown = new Set(numbersIn(screen));
    const digits = screen.replace(/[^\d]/g, ' ');
    for (const v of wanted) {
      const seen = shown.has(v) || [...shown].some((x) => Math.abs(x - v) < 1e-9) || (Number.isInteger(v) && new RegExp(`(^|\\D)${v}(\\D|$)`).test(digits));
      if (!seen) found.push({ check: 'number', level: '~', from: line.from, to: line.to, said: `第 ${k + 1} 句说到 ${v}，画面上没看到` });
    }
  });
  return { findings: found, said };
}

/**
 * The project's exemptions (look-exempt.json beside composition.html): stretches the assistant judged right as they are,
 * with why — `[{ "from": 56, "to": 60, "why": "片尾收束", "checks": ["定格"] }]` (no checks: every check).
 * @param {string} dir @returns {{ list: Exemption[], problem: string | null }}
 */
export function readExemptions(dir) {
  const file = join(dir, EXEMPT_FILE);
  if (!existsSync(file)) return { list: [], problem: null };
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    const items = Array.isArray(raw) ? raw : raw?.exempt;
    if (!Array.isArray(items)) return { list: [], problem: `${EXEMPT_FILE} 应是一个列表` };
    const names = new Map(Object.entries(CHECK_NAMES).flatMap(([k, v]) => [[k, k], [v, k]]));
    const list = [];
    for (const x of items) {
      const from = Number(x?.from), to = Number(x?.to), why = String(x?.why ?? '').trim();
      if (!(Number.isFinite(from) && Number.isFinite(to) && to > from) || !why) return { list: [], problem: `${EXEMPT_FILE}：每一项要有 from、to（秒，to 大于 from）和 why（理由）` };
      const checks = Array.isArray(x.checks) && x.checks.length ? x.checks.map((c) => names.get(String(c))).filter(Boolean) : null;
      list.push({ from, to, why, checks });
    }
    return { list, problem: null };
  } catch (e) { return { list: [], problem: `${EXEMPT_FILE} 读不了：${/** @type {Error} */ (e).message}` }; }
}

/** The exemption that covers a finding, if any. @param {Finding} f @param {Exemption[]} list */
export function exemptionFor(f, list) {
  return list.find((x) => f.from >= x.from - 0.25 && f.to <= x.to + 0.25 && (!x.checks || x.checks.includes(f.check))) ?? null;
}

/**
 * What look prints of the checks: the findings by kind (exempt ones as `·`), then one line of the totals against the
 * skill's limits.
 * With a motion tier (adudir-film-motion.mjs: what the person chose for a film the built-in assistant makes), the totals are
 * held to the tier's limits instead, and the cuts a minute are counted against it too.
 * 叠化 (two pictures mixed, `blend`) and 主色突变 (`palette`) are said in a block of their own only when found (a film with
 * neither prints as before); a blend not exempt is held against the totals as a seam's grey frame is (withSeamGreys).
 * @param {{ film: string, motion: Finding[], read: Finding[], numbers: Finding[], exempt: Exemption[], share: ReturnType<typeof stillShare> | null,
 *   numbersSaid: number, notes?: string[], kind?: string | null, read_on: boolean, blend?: Finding[], palette?: Finding[],
 *   tier?: { label: string, still: number, dead: number, cutsPerMinute: number } | null, cuts?: { count: number, minutes: number } | null, duration?: number }} r
 */
export function checksLines(r) {
  const s = (/** @type {number} */ v) => `${Number(v.toFixed(1))}`;
  /* a moment (主色突变) by itself, to a tenth; a stretch from–to */
  const when = (/** @type {Finding} */ f) => (f.from === f.to ? `${f.from.toFixed(1)} s` : `${s(f.from)}–${s(f.to)} s`);
  const line = (/** @type {Finding} */ f) => {
    const x = exemptionFor(f, r.exempt);
    return x ? `· 豁免（${x.why}）${CHECK_NAMES[f.check]} ${when(f)}` : `${f.level} ${CHECK_NAMES[f.check]} ${when(f)}：${f.said}`;
  };
  const order = (/** @type {Finding[]} */ list) => [...list].sort((a, b) => (exemptionFor(a, r.exempt) ? 1 : 0) - (exemptionFor(b, r.exempt) ? 1 : 0) || (a.level === b.level ? a.from - b.from : a.level === '!' ? -1 : 1));
  const lines = [`检查（成片 ${r.film}）`];
  lines.push(`  动态（每秒 ${CHECK_FPS} 帧，去掉字幕带和口播窗${FOOTAGE_KINDS.has(String(r.kind)) ? `；${r.kind} 的实拍素材自己在动，不报单次运动和滚动` : ''}）`);
  for (const f of order(r.motion)) lines.push(`  ${line(f)}`);
  if (!r.motion.length) lines.push('  ✓ 没有定格、缓慢漂移、过长的单次运动或滚动');
  const picture = [...(r.blend ?? []), ...(r.palette ?? [])];
  if (picture.length) {
    lines.push(`  画面（叠化每秒 ${CHECK_FPS} 帧、主色每秒 1 帧，同样去掉字幕带和口播窗）`);
    for (const f of order(picture)) lines.push(`  ${line(f)}`);
  }
  const blends = (r.blend ?? []).filter((f) => !exemptionFor(f, r.exempt)).length;
  const blendSaid = blends ? `· 叠化 ${blends} 处` : '';
  lines.push(r.read_on ? '  可读性（每秒一帧，Vision 读字）' : '  可读性：没有量（需要 macOS 的 Vision）');
  for (const f of order(r.read)) lines.push(`  ${line(f)}`);
  if (r.read_on && !r.read.length) lines.push('  ✓ 没有连续几秒的密字，字都有停下来让人读的时候');
  if (r.read_on) {
    lines.push(`  口播兑现（数字；${r.numbersSaid} 句说到数字）`);
    for (const f of order(r.numbers)) lines.push(`  ${line(f)}`);
    if (!r.numbers.length) lines.push(r.numbersSaid ? '  ✓ 说到的数字画面上都有' : '  ✓ 字幕里没有说到数字');
  }
  for (const n of r.notes ?? []) lines.push(`  · ${n}`);
  if (r.share) {
    const still = r.share.share, dead = r.share.dead.length, of = r.share.lines;
    const stillLimit = r.tier?.still ?? STILL_LIMIT, deadLimit = r.tier?.dead ?? DEAD_LIMIT;
    const okStill = still <= stillLimit, okDead = !of || dead / of <= deadLimit;
    const perMinute = r.tier && r.cuts && r.cuts.minutes > 0 ? r.cuts.count / r.cuts.minutes : null;
    const okCuts = perMinute === null || !r.tier || perMinute >= r.tier.cutsPerMinute - 1e-9;
    const cutsSaid = perMinute === null || !r.tier ? '' : `· 切点 ${Number(perMinute.toFixed(1))} 次/分钟（门槛 ≥${r.tier.cutsPerMinute} ${okCuts ? '通过' : '未通过'}）`;
    /* 总指挥 11-21: a film judged for less than half its length (a presenter filling the picture, nothing drawn over them,
       or frames not read) is not said to pass: how much was judged, and why the rest was not */
    const thin = Number.isFinite(r.duration) && Number(r.duration) > 0 && r.share.seconds < JUDGED_ENOUGH * Number(r.duration);
    if (thin) {
      lines.push(`~ 汇总${r.tier ? `（${r.tier.label}）` : ''}：只评到 ${Number(r.share.seconds.toFixed(1))} 秒（共 ${Number(Number(r.duration).toFixed(1))} 秒）。其余时间是整屏口播、上面没有叠页面，或者画面没读到，没有量，不算通过。评到的部分静止秒占比 ${Math.round(still * 100)}%${cutsSaid}${blendSaid}`);
      return lines;
    }
    lines.push(`${okStill && okDead && okCuts && !blends ? '✓' : '!'} 汇总${r.tier ? `（${r.tier.label}）` : ''}：静止秒占比 ${Math.round(still * 100)}%（门槛 ≤${Math.round(stillLimit * 100)}% ${okStill ? '通过' : '未通过'}）· 死句 ${dead}/${of}${of ? `（门槛 ≤${Math.round(deadLimit * 100)}% ${okDead ? '通过' : '未通过'}）` : ''}${dead ? `：第 ${r.share.dead.slice(0, 8).map((k) => k + 1).join('、')}${dead > 8 ? ' …' : ''} 句` : ''}${cutsSaid}${blendSaid}`);
  }
  return lines;
}

/** look --seams' line for a cut that dissolves (a grey frame after it) */
export const SEAM_GREY_LINE = /^~ 接缝 [\d.]+ s.*发灰/;
/**
 * The seams' grey lines that are not a 叠化 the checks already hold against the summary (the same two layers at the same
 * cut, counted once: within 0.6 s of a blend).
 * @param {string[]} greys SEAM_GREY_LINE lines @param {{ from: number, to: number }[]} blends
 */
export function greysBesideBlends(greys, blends) {
  return greys.filter((l) => {
    const t = Number(/^~ 接缝 ([\d.]+) s/.exec(l)?.[1]);
    return !Number.isFinite(t) || !blends.some((b) => t >= b.from - 0.6 && t <= b.to + 0.6);
  });
}
/**
 * 总指挥 11-21: the checks' summary with the cuts that dissolve held against it — said, and not a pass.
 * @param {string[]} lines what checksLines printed @param {number} greys the cuts with a grey frame after them
 */
export function withSeamGreys(lines, greys) {
  if (!greys) return lines;
  const at = lines.findLastIndex((l) => /^[✓!~] 汇总/.test(l));
  if (at < 0) return lines;
  const out = [...lines];
  out[at] = `${out[at].replace(/^✓/, '!')}· 接缝发灰 ${greys} 处（切点后像溶解帧，两层画面叠在一起；改成硬切）`;
  return out;
}

/** Seconds after a cut whose frames are looked at for grey (look --seams). */
export const SEAM_AFTER = [0.1, 0.2, 0.3];
/** A frame this much flatter than the flatter side, and by at least SEAM_FLAT_BY levels, is grey. */
export const SEAM_FLAT = 0.75, SEAM_FLAT_BY = 4;

/** The mean and spread (standard deviation) of a grey picture, 0–255. @param {Uint8Array} grey */
export function greyStats(grey) {
  let s = 0, q = 0;
  for (let i = 0; i < grey.length; i++) { s += grey[i]; q += grey[i] * grey[i]; }
  const mean = grey.length ? s / grey.length : 0;
  return { mean, sd: Math.sqrt(Math.max(0, (grey.length ? q / grey.length : 0) - mean * mean)) };
}

/**
 * A seam's grey frame: of the frames SEAM_AFTER the cut, one flatter than both the outgoing shot's last frame and the
 * incoming shot settled (two shots mixed, or a dissolve's middle where a cut was meant). A dip to black is not grey: a
 * frame under 25 of brightness is a fade, said by render --verify.
 * @param {{ mean: number, sd: number }} before @param {{ mean: number, sd: number }[]} after @param {{ mean: number, sd: number }} settled
 * @returns {{ at: number, low: number, before: number, after: number } | null}
 */
export function seamGrey(before, after, settled) {
  const side = Math.min(before.sd, settled.sd);
  let worst = null;
  after.forEach((x, k) => {
    if (x.mean < 25 || !(x.sd < SEAM_FLAT * side && side - x.sd >= SEAM_FLAT_BY)) return;
    if (!worst || x.sd < worst.low) worst = { at: SEAM_AFTER[k], low: x.sd, before: before.sd, after: settled.sd };
  });
  return worst;
}
