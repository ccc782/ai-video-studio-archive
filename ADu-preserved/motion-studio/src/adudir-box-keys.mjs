// @ts-check
/**
 * ADuDir (总负责 11-13, 对比窗口 #8 — 用户 11-14：「为什么人物窗几乎固定」): a clip's own box over time. A talking head in a
 * window (`edit box`) moved only by cutting from one place to the next; vertical films want it to glide between its
 * places (0.75 s and more). Its keyframes are written as an element's are (adudir-keyframes.mjs: `{ v: 1, <channel>:
 * [{ id, t, value, ease? }] }`), on the clip as `data-adudir-box-keys`, its channels the box's own — x, y, w, h (stage
 * px), r (degrees) — and `radius` (its corners, px). `t` is seconds from where the clip starts on the film (not its
 * file's: its speed does not change them). A channel without keys keeps the box as `box` says; the timeline places the
 * clip by the keyed box each frame (timeline.mjs moveAt), the same in the preview, look and render.
 */
import { keyframeProgress, KEYFRAME_EASES } from './adudir-keyframes.mjs';

export const BOX_KEY_ATTR = 'data-adudir-box-keys';
export const BOX_KEY_CHANNELS = Object.freeze(['x', 'y', 'w', 'h', 'r', 'radius']);
export const BOX_KEY_LIMITS = Object.freeze({ x: [-100000, 100000], y: [-100000, 100000], w: [1, 100000], h: [1, 100000], r: [-36000, 36000], radius: [0, 100000] });
/** what an `edit box` names each channel (its left / top / …), as the static box's own fields */
export const BOX_KEY_NAMES = Object.freeze({ left: 'x', top: 'y', width: 'w', height: 'h', rotate: 'r', radius: 'radius' });

const object = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const finite = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v);
const validEase = (/** @type {unknown} */ e) => e === undefined || KEYFRAME_EASES.includes(/** @type {any} */ (e))
  || (Array.isArray(e) && e.length === 4 && e.every(finite) && e[0] >= 0 && e[0] <= 1 && e[2] >= 0 && e[2] <= 1 && Math.abs(e[1]) <= 5 && Math.abs(e[3]) <= 5);

/** @typedef {{ id: string, t: number, value: number, ease?: string | number[] }} BoxKey */
/** @typedef {{ v: 1, x?: BoxKey[], y?: BoxKey[], w?: BoxKey[], h?: BoxKey[], r?: BoxKey[], radius?: BoxKey[] }} BoxKeys */

/** How many keyframes, over every channel. @param {any} keys */
export const boxKeyCount = (keys) => BOX_KEY_CHANNELS.reduce((n, k) => n + (Array.isArray(keys?.[k]) ? keys[k].length : 0), 0);

/** Each channel as an edit names it in a pose (left, top…). */
const CHANNEL_NAMES = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(BOX_KEY_NAMES).map(([name, channel]) => [channel, name])));

/** What is wrong with `keys` (as adudir-keyframes.mjs keyframeProblems, the box's channels). @param {unknown} keys */
export function boxKeyProblems(keys, where = 'box keys: ') {
  /** @type {string[]} */
  const problems = [];
  if (!object(keys) || /** @type {any} */ (keys).v !== 1 || Object.keys(/** @type {object} */ (keys)).some((k) => k !== 'v' && !BOX_KEY_CHANNELS.includes(k))) {
    return [`${where}expected {"v":1, …} with channels ${BOX_KEY_CHANNELS.join(', ')}.`];
  }
  const k = /** @type {Record<string, any>} */ (keys);
  if (!boxKeyCount(k)) problems.push(`${where}at least one keyframe is required.`);
  if (boxKeyCount(k) > 2048) problems.push(`${where}at most 2048 keyframes.`);
  for (const channel of BOX_KEY_CHANNELS) {
    const points = k[channel];
    if (points === undefined) continue;
    if (!Array.isArray(points) || !points.length || points.length > 512) { problems.push(`${where}${channel} needs 1–512 keyframes in time order.`); continue; }
    /** @type {any} */
    let previous = null;
    const ids = new Set();
    const [min, max] = BOX_KEY_LIMITS[/** @type {keyof typeof BOX_KEY_LIMITS} */ (channel)];
    /* 总负责 11-14 (对比窗口 #32): which keyframe, and what of it (its id, t and value), not 「a bad id, time or value」 */
    const named = CHANNEL_NAMES[channel] && CHANNEL_NAMES[channel] !== channel ? `${channel} (${CHANNEL_NAMES[channel]})` : channel;
    const show = (/** @type {any} */ p, /** @type {number} */ i) => `${typeof p?.id === 'string' ? `"${p.id}"` : `#${i + 1}`} (t ${JSON.stringify(p?.t)}, value ${JSON.stringify(p?.value)})`;
    for (const [i, p] of points.entries()) {
      let wrong = null;
      if (!object(p) || Object.keys(p).some((f) => !['id', 't', 'value', 'ease'].includes(f))) wrong = `keyframe #${i + 1} ${JSON.stringify(p)?.slice(0, 120)} is {"id", "t", "value", "ease"}`;
      else if (typeof p.id !== 'string' || !/^[-\w]{1,64}$/.test(p.id)) wrong = `keyframe ${show(p, i)}: its id is 1–64 letters, digits, - or _`;
      else if (ids.has(p.id)) wrong = `keyframe ${show(p, i)}: the id "${p.id}" is there twice`;
      else if (!finite(p.t) || p.t < 0 || p.t > 86400) wrong = `keyframe ${show(p, i)}: t is seconds from the clip's start, 0 or more`;
      else if (previous && p.t === previous.p.t) wrong = `keyframes ${show(previous.p, previous.i)} and ${show(p, i)} are at the same time: each t once (rounded times can meet: keep milliseconds)`;
      else if (previous && p.t < previous.p.t) wrong = `keyframe ${show(p, i)} comes before ${show(previous.p, previous.i)}: keyframes in time order`;
      else if (!finite(p.value) || p.value < min || p.value > max) wrong = `keyframe ${show(p, i)}: the value is ${min}–${max}`;
      if (wrong) { problems.push(`${where}${named} ${wrong}.`); break; }
      if (!validEase(p.ease)) { problems.push(`${where}${named} keyframe ${show(p, i)} has an easing that is not ${KEYFRAME_EASES.join(' / ')} or a cubic-bezier [x1, y1, x2, y2].`); break; }
      ids.add(p.id); previous = { p, i };
    }
  }
  return problems;
}

/** The clip's box keys (null without), as its attribute says; throws when they do not read. @param {{ attrs?: Record<string, string> }} row */
export function clipBoxKeys(row) {
  const raw = row?.attrs?.[BOX_KEY_ATTR];
  if (raw === undefined || raw === null || raw === '') return null;
  let keys;
  try { keys = JSON.parse(raw); } catch { throw new Error(`${BOX_KEY_ATTR} is not JSON`); }
  const problems = boxKeyProblems(keys);
  if (problems.length) throw new Error(problems[0]);
  return /** @type {BoxKeys} */ (keys);
}

/** A channel's value at `t` (seconds from the clip's start). @param {BoxKey[]} points @param {number} t */
function sample(points, t) {
  if (t <= points[0].t) return points[0].value;
  const last = points[points.length - 1];
  if (t >= last.t) return last.value;
  let lo = 0, hi = points.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (points[m].t <= t) lo = m; else hi = m; }
  const a = points[lo], b = points[hi];
  return a.value + (b.value - a.value) * keyframeProgress((t - a.t) / (b.t - a.t), /** @type {any} */ (a.ease ?? 'linear'));
}

/**
 * The box at `t` (seconds from the clip's start): the static box with each keyed channel's value, and its corners when
 * keyed. @param {{ x: number, y: number, w?: number, h?: number, r?: number } | undefined} box @param {BoxKeys} keys @param {number} t
 * @returns {{ box: { x: number, y: number, w?: number, h?: number, r?: number }, radius?: number }}
 */
export function boxAt(box, keys, t) {
  const out = { x: box?.x ?? 0, y: box?.y ?? 0, ...(box ?? {}) };
  /** @type {number | undefined} */
  let radius;
  for (const channel of BOX_KEY_CHANNELS) {
    const points = /** @type {BoxKey[] | undefined} */ (/** @type {any} */ (keys)[channel]);
    if (!points?.length) continue;
    const [min, max] = BOX_KEY_LIMITS[/** @type {keyof typeof BOX_KEY_LIMITS} */ (channel)];
    const v = Math.min(max, Math.max(min, sample(points, t)));
    if (channel === 'radius') radius = v; else /** @type {any} */ (out)[channel] = v;
  }
  return { box: out, ...(radius !== undefined ? { radius } : {}) };
}

/**
 * Keys as an edit gives them, made the stored form: the channel form itself (`{ v: 1, x: [...] }`, ids written where
 * missing), or a list of poses `[{ t, left?, top?, width?, height?, rotate?, radius?, ease? }]` — each pose a keyframe in
 * the channels it names, its `ease` how it goes on to the next. @param {unknown} given @returns {BoxKeys}
 */
export function boxKeysFrom(given) {
  /** @type {Record<string, BoxKey[]>} */
  const channels = {};
  if (Array.isArray(given)) {
    given.forEach((pose, i) => {
      if (!object(pose)) throw new Error(`keys[${i}] is { t, left, top, width, height, rotate, radius, ease }`);
      const p = /** @type {Record<string, unknown>} */ (pose);
      const extra = Object.keys(p).filter((k) => k !== 't' && k !== 'ease' && !(k in BOX_KEY_NAMES));
      if (extra.length) throw new Error(`keys[${i}]: ${extra.join(', ')} is not a box channel (left, top, width, height, rotate, radius)`);
      for (const [name, channel] of Object.entries(BOX_KEY_NAMES)) {
        if (p[name] === undefined) continue;
        (channels[channel] ??= []).push({ id: `k${i + 1}`, t: /** @type {number} */ (p.t), value: /** @type {number} */ (p[name]), ...(p.ease !== undefined ? { ease: /** @type {any} */ (p.ease) } : {}) });
      }
    });
    return /** @type {BoxKeys} */ ({ v: 1, ...channels });
  }
  if (!object(given)) throw new Error('keys is {"v":1, "x":[{"t":…,"value":…}], …} or a list of poses [{"t":…,"left":…,"top":…}]');
  const g = /** @type {Record<string, any>} */ (given);
  /** @type {Record<string, any>} */
  const out = { v: g.v ?? 1 };
  for (const [k, v] of Object.entries(g)) {
    if (k === 'v') continue;
    out[k] = Array.isArray(v) ? v.map((p, i) => (object(p) && p.id === undefined ? { id: `${k}${i + 1}`, ...p } : p)) : v;
  }
  return /** @type {BoxKeys} */ (out);
}

/**
 * The keys of a clip cut in two at `cut` seconds from its start: the first part's (its keys before the cut, and the
 * value at the cut kept there) and the second's (the value at the cut at its 0, its keys after, earlier by `cut`).
 * A channel left with one keyframe stays a channel (it holds that value). @param {BoxKeys} keys @param {number} cut
 * @returns {[BoxKeys | null, BoxKeys | null]}
 */
export function splitBoxKeys(keys, cut) {
  /** @type {Record<string, BoxKey[]>} */
  const a = {};
  /** @type {Record<string, BoxKey[]>} */
  const b = {};
  const r3 = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  for (const channel of BOX_KEY_CHANNELS) {
    const points = /** @type {BoxKey[] | undefined} */ (/** @type {any} */ (keys)[channel]);
    if (!points?.length) continue;
    const at = sample(points, cut);
    /* the stretch the cut falls in: how the second part goes on from the cut (its ease) */
    const before = points.filter((p) => p.t < cut - 1e-6), after = points.filter((p) => p.t > cut + 1e-6);
    const onCut = points.find((p) => Math.abs(p.t - cut) <= 1e-6);
    const going = onCut?.ease ?? before.at(-1)?.ease;
    a[channel] = [...before, { id: `${channel}-cut`, t: r3(cut), value: at }].filter((p, i, list) => list.findIndex((q) => q.id === p.id) === i);
    b[channel] = [{ id: `${channel}-from`, t: 0, value: at, ...(going !== undefined ? { ease: going } : {}) }, ...after.map((p) => ({ ...p, t: r3(p.t - cut) })).filter((p) => p.t > 0)];
  }
  const keep = (/** @type {Record<string, BoxKey[]>} */ c) => (Object.keys(c).length ? /** @type {BoxKeys} */ ({ v: 1, ...c }) : null);
  return [keep(a), keep(b)];
}
