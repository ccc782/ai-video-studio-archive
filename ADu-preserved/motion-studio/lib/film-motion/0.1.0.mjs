/* film-motion — a page's motion from a few attributes, one call in frame(t). MIT licence.
   paint(root, t, opts) sets transform, opacity, filter and clip-path of the marked elements (and the words of text ones)
   from t alone: the same t draws the same picture, whatever was drawn before. Nothing is kept between calls but each text
   element's own words, read once from the page as written (or from data-say).

   Marks (seconds are the page's own):
     data-in="rise|drop|left|right|pop|zoom|blur|fade|wipe"  data-at="1.2"  [data-out="6.5"]   entrance (and exit)
     data-each="rise|…"  data-at="1.2"                       the children enter one after another
     data-text="word|char|typed|scramble"  data-at  [data-dur]  [data-say="…"]                 text revealed
     data-emph="pulse|shake|glow|tilt"  data-hit="2.1,3.4" | data-hit="beats"                  emphasis on hits
     data-cam="push|pull|pan-l|pan-r|tilt"  data-hit="…" | "beats"                             camera steps on hits
     data-amb="float|breathe|spin|shimmer"                                                     ambient (texture only)
     data-beat                                                                                 a bump on every beat
   Camera steps are short (≤0.9 s) and stop: look --checks reports a move longer than 1.4 s; an ambient layer is texture,
   it does not count as change (a still picture with a breathing layer is still still). Put marks on wrappers: paint owns
   those four properties of a marked element. */

export const VERSION = '0.1.0';

export const TIERS = Object.freeze({
  standard: Object.freeze({ amp: 1, stagger: 0.07, beat: 0.035, step: 0.04 }),
  ultra: Object.freeze({ amp: 1.7, stagger: 0.04, beat: 0.07, step: 0.07 }),
});

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, p) => a + (b - a) * p;
const inv = (a, b, x) => (b === a ? (x >= b ? 1 : 0) : clamp((x - a) / (b - a)));
const outCubic = (x) => 1 - (1 - x) ** 3;
const inCubic = (x) => x ** 3;
const outBack = (x, s = 1.70158) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
const inOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return x - Math.floor(x); };
const noise = (t, seed = 0) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return mix(hash(i + seed * 57.31), hash(i + 1 + seed * 57.31), u) * 2 - 1; };
const kick = (t, at, rate = 8) => (t < at ? 0 : Math.exp(-(t - at) * rate));

export const IN_DUR = 0.5, OUT_DUR = 0.35, STEP_DUR = 0.9;

/** An entrance at progress p (0 → 1): { x, y, s, r, o, blur, clip } (unset: neutral). */
export function enter(kind, p, amp = 1) {
  const e = outCubic(clamp(p)), d = 1 - e;
  switch (kind) {
    case 'rise': return { o: e, y: d * 60 * amp };
    case 'drop': return { o: e, y: -d * 60 * amp };
    case 'left': return { o: e, x: -d * 120 * amp };
    case 'right': return { o: e, x: d * 120 * amp };
    case 'pop': return { o: clamp(p * 3), s: mix(0.6, 1, outBack(clamp(p))) };
    case 'zoom': return { o: e, s: mix(1 + 0.25 * amp, 1, e) };
    case 'blur': return { o: e, blur: d * 16 * amp };
    case 'wipe': return { clip: d * 100 };
    default: return { o: e };
  }
}

/** The entrance (and exit) of an element at t. */
export function inOut(kind, t, at, out = null, amp = 1) {
  if (out != null && t >= out) return enter(kind, 1 - inCubic(inv(out, out + OUT_DUR, t)), amp);
  return enter(kind, kind === 'pop' ? inv(at, at + 0.45, t) : inv(at, at + IN_DUR, t), amp);
}

/** Emphasis on hits: { x, y, s, r, glow }. */
export function emphasis(kind, t, hits, amp = 1) {
  let k = 0, last = -Infinity;
  for (const h of hits) if (h <= t) { k = Math.max(k, kick(t, h, kind === 'shake' ? 6 : 7)); last = Math.max(last, h); }
  if (!k) return {};
  switch (kind) {
    case 'shake': { const x = t - last; return { x: k * 14 * amp * Math.sin(x * 28 * 6.283), y: k * 10 * amp * Math.cos(x * 23 * 6.283) }; }
    case 'glow': return { glow: k * amp };
    case 'tilt': return { r: k * 6 * amp * Math.sin((t - last) * 18) };
    default: return { s: 1 + 0.14 * amp * k };
  }
}

/** Camera steps on hits, each a short eased move that stops: { x, y, s, r }. */
export function camera(kind, t, hits, step = 0.04) {
  let n = 0;
  for (const h of hits) n += inOutSine(inv(h, h + STEP_DUR, t));
  switch (kind) {
    case 'pull': return { s: Math.max(0.7, 1 + step * hits.length - step * n) };
    case 'pan-l': return { x: -n * step * 800 };
    case 'pan-r': return { x: n * step * 800 };
    case 'tilt': return { r: (n % 2 ? 1 : -1) * Math.min(n, 1) * step * 40, s: 1 + step * n * 0.5 };
    default: return { s: 1 + step * n };
  }
}

/** Ambient texture (always moving, small): { x, y, s, r, o }. */
export function ambient(kind, t, amp = 1, seed = 0) {
  switch (kind) {
    case 'breathe': return { s: 1 + 0.02 * amp * Math.sin(t * 1.3 + seed) };
    case 'spin': return { r: (t * 8 * amp + seed * 37) % 360 };
    case 'shimmer': return { o: 0.75 + 0.25 * Math.sin(t * 2.1 + seed) };
    default: return { x: noise(t * 0.4, seed) * 10 * amp, y: noise(t * 0.35, seed + 7) * 8 * amp };
  }
}

const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const times = (v, beats) => (v === 'beats' ? beats : String(v ?? '').split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite));
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fix = (v) => Number(v.toFixed(3));

/** One look for an element from several parts (moves add, scales and opacities multiply). */
export function combine(...parts) {
  const v = { x: 0, y: 0, s: 1, r: 0, o: 1, blur: 0, glow: 0, clip: 0 };
  for (const p of parts) {
    if (!p) continue;
    v.x += p.x ?? 0; v.y += p.y ?? 0; v.r += p.r ?? 0; v.s *= p.s ?? 1; v.o *= p.o ?? 1;
    v.blur += p.blur ?? 0; v.glow += p.glow ?? 0; v.clip = Math.max(v.clip, p.clip ?? 0);
  }
  return v;
}

/** The CSS of a combined look. */
export function css(v) {
  const filter = [v.blur > 0.01 ? `blur(${fix(v.blur)}px)` : '', v.glow > 0.01 ? `brightness(${fix(1 + 0.45 * v.glow)}) drop-shadow(0 0 ${fix(14 * v.glow)}px currentColor)` : ''].filter(Boolean).join(' ');
  return {
    transform: `translate(${fix(v.x)}px, ${fix(v.y)}px) rotate(${fix(v.r)}deg) scale(${fix(v.s)})`,
    opacity: String(fix(clamp(v.o))),
    filter: filter || 'none',
    clipPath: v.clip > 0.01 ? `inset(0 ${fix(v.clip)}% 0 0)` : 'none',
  };
}

const GLYPHS = '01#%&*+=<>/|ABCDEFXYZ░▒▓0123456789';

/** The text of a text element at t, as HTML (word/char: one span a piece; typed/scramble: plain). */
export function textAt(kind, words, t, at, dur, amp = 1) {
  const cs = [...words], p = inv(at, at + dur, t);
  if (kind === 'typed') return esc(cs.slice(0, Math.round(p * cs.length)).join(''));
  if (kind === 'scramble') {
    return esc(cs.map((c, i) => {
      if (/\s/.test(c)) return c;
      const a = (i / Math.max(1, cs.length)) * 0.82;
      if (p >= a + 0.18) return c;
      if (p < a && p <= 0) return '';
      return GLYPHS[Math.floor(hash(i * 12.9898 + Math.floor(t * 24) * 78.233) * GLYPHS.length)];
    }).join(''));
  }
  const pieces = kind === 'char' || !/\s/.test(words) ? cs : words.split(/(\s+)/);
  const solid = pieces.filter((x) => !/^\s+$/.test(x)).length;
  let k = 0;
  return pieces.map((x) => {
    if (/^\s+$/.test(x)) return esc(x);
    const q = outCubic(inv(at + (k++ / Math.max(1, solid)) * Math.max(0, dur - 0.3), at + (k / Math.max(1, solid)) * Math.max(0, dur - 0.3) + 0.3, t));
    return `<span style="display:inline-block;opacity:${fix(q)};transform:translateY(${fix((1 - q) * 18 * amp)}px)">${esc(x)}</span>`;
  }).join('');
}

const MARKS = '[data-in],[data-each],[data-text],[data-emph],[data-cam],[data-amb],[data-beat]';

/**
 * Paint every marked element under root for page time t. opts: { tier: 'standard' | 'ultra', beats: [seconds] }.
 * Returns what was painted: { marked, kinds } (kinds: the classes of motion on this page — in, text, emph, cam, amb, beat).
 */
export function paint(root, t, { tier = 'standard', beats = [] } = {}) {
  const T = TIERS[tier] ?? TIERS.standard, kinds = new Set();
  /** @type {Map<any, object[]>} */
  const looks = new Map();
  const add = (el, part) => { if (!looks.has(el)) looks.set(el, []); looks.get(el).push(part); };
  const els = [...root.querySelectorAll(MARKS)];
  els.forEach((el, n) => {
    const d = el.dataset, at = num(d.at), out = d.out != null ? num(d.out) : null;
    if (d.in) { kinds.add('in'); add(el, inOut(d.in, t, at, out, T.amp)); }
    if (d.each) {
      kinds.add('in');
      [...el.children].forEach((c, i) => { if (!c.dataset?.in) add(c, inOut(d.each, t, at + i * T.stagger * 2, out, T.amp)); });
    }
    if (d.text) {
      kinds.add('text');
      if (d.say == null && d.fmSrc == null) d.fmSrc = el.textContent ?? '';
      const words = d.say ?? d.fmSrc ?? '';
      const dur = d.dur != null ? num(d.dur, 1) : clamp([...words].length * (d.text === 'typed' ? 0.05 : 0.06), 0.4, 2.4);
      el.innerHTML = textAt(d.text, words, t, at, dur, T.amp);
    }
    if (d.emph) { kinds.add('emph'); add(el, emphasis(d.emph, t, times(d.hit, beats), T.amp)); }
    if (d.cam) { kinds.add('cam'); add(el, camera(d.cam, t, times(d.hit ?? 'beats', beats), T.step)); }
    if (d.amb) { kinds.add('amb'); add(el, ambient(d.amb, t, T.amp, n)); }
    if (d.beat != null) { kinds.add('beat'); let k = 0; for (const b of beats) if (b <= t) k = Math.max(k, kick(t, b, 10)); add(el, { s: 1 + T.beat * k }); }
  });
  for (const [el, parts] of looks) Object.assign(el.style, css(combine(...parts)));
  return { marked: els.length, kinds: [...kinds] };
}
