/* @motiongit/motion-primitives — shared motion behaviour, no looks.
   Every export is a pure function of (t, params, seed): no Date, no Math.random, no state, no DOM.
   Functions return numbers and strings; the caller decides how they become transform, opacity or pixels.
   Names, argument order and defaults of the EP41 kit (lib/kit.js, lib/buddy.js) are kept so pages can switch
   by changing the import; those functions return exactly the same values. MIT licence. */

export const VERSION = '0.1.1';

/* ───────── math & easing (EP41 kit) ───────── */
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, p) => a + (b - a) * p;
export const inv = (a, b, x) => clamp((x - a) / (b - a));
export const E = Object.freeze({
  linear: (x) => x,
  inQuad: (x) => x * x, outQuad: (x) => 1 - (1 - x) * (1 - x), inOutQuad: (x) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2),
  inCubic: (x) => x ** 3, outCubic: (x) => 1 - (1 - x) ** 3, inOutCubic: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  outQuart: (x) => 1 - (1 - x) ** 4, inQuart: (x) => x ** 4, inOutQuart: (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2),
  outQuint: (x) => 1 - (1 - x) ** 5, inOutQuint: (x) => (x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2),
  outExpo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)), inExpo: (x) => (x <= 0 ? 0 : 2 ** (10 * x - 10)),
  inOutExpo: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  outBack: (x, s = 1.70158) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2,
  inBack: (x, s = 1.70158) => (s + 1) * x ** 3 - s * x * x,
  outCirc: (x) => Math.sqrt(1 - (x - 1) ** 2), inOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
});
/** progress 0..1 of t through [a, b] with an ease */
export const tw = (t, a, b, ease = E.outCubic) => ease(inv(a, b, t));
/** under-damped spring step response: 0 → 1 with overshoot; f = Hz, z = damping ratio */
export function spring(t, f = 2.2, z = 0.42) {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * f, wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}
/** spring from time a */
export const sp = (t, a, f, z) => spring(t - a, f, z);
/** start time of the i-th item of a staggered group */
export const stagger = (i, gap = 0.06, start = 0) => start + i * gap;

/* ───────── deterministic randomness ───────── */
/** EP41 hash (sin based): kept so EP41 pages keep every pixel */
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); };
export const hash2 = (a, b) => hash(a * 12.9898 + b * 78.233);
/** integer hash (mulberry32 on a folded key): engine-independent; prefer it in new code. Returns [0, 1). */
export function rand(seed, ...keys) {
  let h = (seed | 0) ^ 0x9e3779b9;
  for (const k of keys) { h = Math.imul(h ^ (Math.round(k * 1000) | 0), 0x85ebca6b); h ^= h >>> 13; }
  h = (h + 0x6d2b79f5) | 0;
  let r = Math.imul(h ^ (h >>> 15), 1 | h);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
}
/** smooth 1-D value noise in [-1, 1] (EP41) */
export function noise(t, seed = 0) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return mix(hash(i + seed * 57.31), hash(i + 1 + seed * 57.31), u) * 2 - 1;
}
/** camera hand-held drift: [x, y, rot] (EP41) */
export const drift = (t, amt = 1, seed = 3) => [noise(t * 0.35, seed) * 8 * amt, noise(t * 0.31, seed + 7) * 6 * amt, noise(t * 0.27, seed + 13) * 0.25 * amt];

/* ───────── 1 · pop ───────── */
/** scale-in with overshoot, optional symmetric exit before `until` → {scale, opacity, p} */
export function pop(t, at, { from = 0.6, dur = 0.45, ease = E.outBack, fade = 0.12, until = null, out = 0.25 } = {}) {
  const p = inv(at, at + dur, t);
  let scale = t < at ? from : mix(from, 1, ease(p)), opacity = fade > 0 ? inv(at, at + fade, t) : (t >= at ? 1 : 0);
  if (until != null) {
    const q = inv(until - out, until, t);
    if (q > 0) { scale = mix(scale, from, E.inCubic(q)); opacity *= 1 - q; }
  }
  return { scale, opacity, p };
}

/* ───────── 2 · count ───────── */
/** number roll from a to b, landing settle, optional jitter → {value, text, landed, settleP, scale, ghost, suffixP} */
export function count(t, a, b, { from = 0, to, dec = 0, ease = E.inOutCubic, sep = ',', suffix = '', snap = 0.5 * 10 ** -dec,
  jitter = null, settle = { peak: 1.45, dur: 0.35 }, ghost = { rolling: 0.3, decay: 7 }, suffixPop = 0.12 } = {}) {
  if (!Number.isFinite(to)) throw new TypeError('count needs a finite `to`');
  const p = inv(a, b, t), landed = t >= b;
  let value = mix(from, to, ease(p));
  if (jitter && !landed && p > 0) value += (hash(Math.floor(t * (jitter.rate ?? 30)) + (jitter.seed ?? 0) * 57.31) - 0.5) * 2 * (jitter.amp ?? 10) * (1 - p);
  const text = Math.abs(value - to) < snap || landed ? fmt(to, dec, sep) : Math.abs(value - from) < snap || p <= 0 ? fmt(from, dec, sep) : fmt(value, dec, sep);
  const settleP = landed ? inv(b, b + settle.dur, t) : 0;
  const scale = landed ? mix(settle.peak, 1, E.outBack(settleP)) : 1;
  const g = landed ? Math.exp(-(t - b) * ghost.decay) : (p > 0 ? ghost.rolling : 0);
  return { value: landed ? to : value, text, landed, settleP, scale, ghost: g, suffixP: suffix ? E.outBack(inv(b, b + suffixPop, t)) * (landed ? 1 : 0) : 0 };
}

/* ───────── 3 · stamp ───────── */
/** slam-in stamp → {scale, rotate, opacity, impact, landAt} */
export function stamp(t, at, { from = 2.4, dur = 0.22, rot = -8, rotFrom = rot, ease = E.inQuart, opacityMax = 1, appear = 'snap', fadeDur = 0.06, fadeEase = E.outCubic, impactRate = 10 } = {}) {
  const landAt = at + dur, p = inv(at, landAt, t), e = ease(p);
  const opacity = t < at ? 0 : opacityMax * (appear === 'fade' ? fadeEase(inv(at, at + fadeDur, t)) : 1);
  return { scale: t < at ? from : mix(from, 1, e), rotate: mix(rotFrom, rot, e), opacity, impact: t < landAt ? 0 : Math.exp(-(t - landAt) * impactRate), landAt };
}

/* ───────── 4 · shake (EP41) ───────── */
/** a short decaying shake (for slams) — deterministic → [x, y] */
export function shake(t, a, amp = 14, dur = 0.45, freq = 28, seed = 1) {
  const x = t - a;
  if (x < 0 || x > dur) return [0, 0];
  const k = (1 - x / dur) ** 2 * amp;
  return [k * Math.sin(x * freq * 6.283 + seed), k * Math.cos(x * freq * 5.1 + seed * 2.3)];
}

/* ───────── 5 · scramble (EP41) ───────── */
/* 0.1.1: neutral glyphs only. 0.1.0's default set held words such as 机密档案泄露 that flashed on screen and a platform
   review rejected a film for such words; no default set here spells a word (Latin letters, digits, symbols, blocks). */
export const GLYPHS = Object.freeze(Object.assign(Object(String('01#%&*+=<>/\\|ABCDEFXYZ░▒▓0123456789')), {
  latin: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '#%&*+=<>/\\|░▒▓',
}));
/** decrypt-style reveal: chars settle left to right as p goes 0 → 1; unsettled ones flicker with t */
export function scramble(final, p, t, seed = 0, glyphs = GLYPHS, { rate = 24, tail = 0.18 } = {}) {
  const set = String(glyphs), cs = [...final], n = cs.length, head = tail === 0.18 ? 0.82 : 1 - tail;   // EP41 literal 0.82
  return cs.map((c, i) => {
    if (c === ' ' || c === '\n') return c;
    const at = (i / Math.max(1, n)) * head;   // the last char settles exactly at p = 1
    if (p >= at + tail) return c;
    if (p < at) return p <= 0 ? '' : (i / n < p + 0.25 ? set[Math.floor(hash2(i + seed, Math.floor(t * rate)) * set.length)] : '');
    return set[Math.floor(hash2(i + seed, Math.floor(t * rate)) * set.length)];
  }).join('');
}

/* ───────── 6 · typing ───────── */
/** typewriter: first round(p·n) chars (EP41) */
export const typed = (final, p) => [...final].slice(0, Math.round(clamp(p) * [...final].length)).join('');
/** per-character start times (page seconds) from [{c, at|null}] or a WebVTT cue with inline timestamps */
export function charTimes(input, { offset = 0 } = {}) {
  let rows;
  if (typeof input === 'string') {
    rows = []; let at = null;
    for (const part of input.split(/(<\d{2}:\d{2}:\d{2}\.\d{3}>)/)) {
      const m = /^<(\d{2}):(\d{2}):(\d{2}\.\d{3})>$/.exec(part);
      if (m) { at = +m[1] * 3600 + +m[2] * 60 + +m[3]; continue; }
      for (const c of part.replace(/<[^>]*>/g, '')) { rows.push({ c, at }); at = null; }
    }
  } else if (Array.isArray(input)) rows = input;
  else throw new TypeError('charTimes needs [{c, at}] or a WebVTT cue string');
  const first = rows.find(r => Number.isFinite(r.at))?.at ?? 0;
  let last = first;
  return rows.map(r => { if (Number.isFinite(r.at)) last = r.at; return last - offset; });
}
/** the characters already spoken at t (punctuation and untimed letters follow the previous character) */
export function spoken(final, t, times) {
  const cs = [...final];
  if (cs.length !== times.length) throw new RangeError(`spoken: ${cs.length} characters but ${times.length} times`);
  let n = 0; while (n < cs.length && times[n] <= t) n++;
  return cs.slice(0, n).join('');
}

/** how many characters have been spoken at t (for pages that lay every character out and only toggle visibility) */
export function spokenCount(t, times) { let n = 0; while (n < times.length && times[n] <= t) n++; return n; }
/** align a voice character table to the on-screen text: screen-only punctuation or spaces get at:null (they follow
    the previous character), voice-only punctuation is dropped; any other difference throws instead of guessing */
export function align(final, rows) {
  const PUNCT = /[\s\p{P}\p{S}]/u, cs = [...final], out = [];
  let j = 0;
  for (const c of cs) {
    while (j < rows.length && rows[j].c !== c && PUNCT.test(rows[j].c)) j++;
    if (j < rows.length && rows[j].c === c) { out.push({ c, at: rows[j].at ?? null }); j++; continue; }
    if (PUNCT.test(c)) { out.push({ c, at: null }); continue; }
    throw new RangeError(`align: on-screen "${c}" has no matching voice character`);
  }
  while (j < rows.length && PUNCT.test(rows[j].c)) j++;
  if (j < rows.length) throw new RangeError(`align: voice has ${rows.length - j} characters left over`);
  return out;
}

/* ───────── 7 · pulse ───────── */
export const pulse = (t, at, rate = 8) => (t < at ? 0 : Math.exp(-(t - at) * rate));
export function pulses(t, ats, rate = 8, mode = 'max') {
  const v = ats.map(a => pulse(t, a, rate));
  return mode === 'sum' ? v.reduce((s, x) => s + x, 0) : Math.max(0, ...v);
}

/* ───────── 8 · sweep ───────── */
/** a scan line through [from, to] over [a, b] → {pos, hit(x), seen(x)} */
export function sweep(t, a, b, { from = 0, to = 1, ease = E.inOutSine, width = 0.06 } = {}) {
  const pos = mix(from, to, ease(inv(a, b, t))), dir = Math.sign(to - from) || 1;
  return {
    pos,
    hit: (x) => (t < a || t > b ? 0 : clamp(1 - Math.abs(pos - x) / width)),   // the line exists only while it sweeps
    seen: (x) => t >= a && (pos - x) * dir >= 0,
  };
}

/* ───────── 9 · wave ───────── */
/** rings travelling out from a centre → (distance) → 0..1 */
export function wave(t, at, { speed = 1400, width = 0.35, rings = 1, gap = 0.5, decay = 0.6 } = {}) {
  return (d) => {
    let v = 0;
    for (let r = 0; r < rings; r++) {
      const local = t - at - r * gap - d / speed;
      if (local < 0 || local > width) continue;
      v = Math.max(v, Math.sin((local / width) * Math.PI) * decay ** r);
    }
    return v;
  };
}
/** stagger delay of grid cell (row, col) */
export function gridDelay(row, col, { by = 'distance', origin = [0, 0], step = 0.05 } = {}) {
  const dr = row - origin[0], dc = col - origin[1];
  const k = by === 'row' ? Math.abs(dr) : by === 'col' ? Math.abs(dc) : by === 'diag' ? Math.abs(dr) + Math.abs(dc) : Math.hypot(dr, dc);
  return k * step;
}

/* ───────── 10 · stroke ───────── */
/** highlighter / strike-through progress from the left */
export const stroke = (t, a, b, ease = E.outCubic) => tw(t, a, b, ease);

/* ───────── numbers (EP41) ───────── */
export const fmt = (n, dec = 0, sep = ',') => {
  const s = Math.abs(n).toFixed(dec), [i, d] = s.split('.');
  return (n < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, sep) + (d ? '.' + d : '');
};

/* ───────── experimental ───────── */
/** glitch exit components → {dx, dy, split, dim, bars:[{y, h, dx}]} */
export function glitch(t, at, dur = 0.35, seed = 1, { bars = 6 } = {}) {
  const p = inv(at, at + dur, t);
  if (p <= 0) return { dx: 0, dy: 0, split: 0, dim: 0, bars: [] };
  const step = Math.floor(t * 30), k = Math.sin(p * Math.PI);
  return {
    dx: (rand(seed, step, 1) - 0.5) * 40 * k, dy: (rand(seed, step, 2) - 0.5) * 12 * k, split: 10 * k, dim: E.inQuad(p),
    bars: Array.from({ length: bars }, (_, i) => ({ y: rand(seed, step, 10 + i), h: 0.01 + 0.05 * rand(seed, step, 30 + i), dx: (rand(seed, step, 50 + i) - 0.5) * 120 * k })),
  };
}
/** a hop from (x0,y0) to (x1,y1) over [a, b] with height hgt → {x, y, sx, sy} incl. take-off and landing squash (EP41 buddy) */
export function hop(t, a, b, x0, y0, x1, y1, hgt = 120) {
  if (t <= a - 0.12) return { x: x0, y: y0, sx: 1, sy: 1 };
  if (t < a) { const k = (t - (a - 0.12)) / 0.12; return { x: x0, y: y0, sx: 1 + 0.18 * Math.sin(k * Math.PI / 2), sy: 1 - 0.2 * Math.sin(k * Math.PI / 2) }; }
  if (t <= b) {
    const p = (t - a) / (b - a);
    const e = E.inOutQuad(p);
    return { x: mix(x0, x1, e), y: mix(y0, y1, e) - Math.sin(p * Math.PI) * hgt, sx: 0.92, sy: 1.1 };
  }
  const k = (t - b);
  if (k < 0.32) { const d = Math.exp(-k * 9) * Math.cos(k * 32); return { x: x1, y: y1, sx: 1 + 0.22 * d, sy: 1 - 0.24 * d }; }
  return { x: x1, y: y1, sx: 1, sy: 1 };
}
