// ADuDir: a clip's speed curve (曲线变速): its time shared out unevenly over the same part of its file — fast, then slow,
// then fast — the clip as long on the film and showing the same file seconds from its first frame to its last, so a
// trim, a move, a cut beside it and an export keep their times. Worked out from the film's time alone (seek-safe):
// the frame at t is the file's second at t, wherever the playhead came from. A curved clip is not heard (its sound
// would be stretched and squeezed unevenly); preview and export both leave it out. Pure: `node --test` runs it.
export const RAMP_ATTR = 'data-adudir-ramp';

/** Each curve's relative speed along the clip (u from 0 to 1), as points joined by straight lines. */
const CURVES = Object.freeze({
  montage: [[0, 3], [0.3, 0.45], [0.7, 0.45], [1, 3]],
  hero: [[0, 1], [0.35, 1], [0.5, 0.18], [0.65, 1], [1, 1]],
  bullet: [[0, 1.6], [0.3, 1.6], [0.4, 0.12], [0.7, 0.12], [0.8, 1.6], [1, 1.6]],
  'flash-in': [[0, 4], [0.3, 4], [0.45, 1], [1, 1]],
  'flash-out': [[0, 1], [0.55, 1], [0.7, 4], [1, 4]],
});
export const RAMP_KINDS = Object.freeze(Object.keys(CURVES));
export const rampPoints = kind => CURVES[kind] ?? null;

const STEPS = 512;
/** @type {Map<string, Float64Array>} the curve's running share of the file (0 to 1) at STEPS + 1 even steps */
const tables = new Map();
const speedAt = (points, u) => {
  for (let i = 1; i < points.length; i++) {
    const [u0, s0] = points[i - 1], [u1, s1] = points[i];
    if (u <= u1) return u1 > u0 ? s0 + ((s1 - s0) * (u - u0)) / (u1 - u0) : s1;
  }
  return points[points.length - 1][1];
};
function table(kind) {
  let t = tables.get(kind);
  if (t) return t;
  const points = CURVES[kind];
  t = new Float64Array(STEPS + 1);
  for (let i = 1; i <= STEPS; i++) t[i] = t[i - 1] + (speedAt(points, (i - 0.5) / STEPS) / STEPS);
  const total = t[STEPS];
  for (let i = 1; i <= STEPS; i++) t[i] /= total;
  t[STEPS] = 1;
  tables.set(kind, t);
  return t;
}
const clamp01 = u => (u < 0 ? 0 : u > 1 ? 1 : u);

/** How far through its file's part a curved clip is (0 to 1) `u` of the way through its time on the film. */
export function rampShare(kind, u) {
  const t = table(kind), x = clamp01(u) * STEPS, i = Math.min(STEPS - 1, Math.floor(x));
  return t[i] + (t[i + 1] - t[i]) * (x - i);
}
/**
 * ADuDir: the other way: how far through its time on the film a curved clip is when it shows `v` of the way through
 * its file's part (0 to 1). Where a moment of a page falls on the film (adudir-page-sfx.mjs).
 */
export function rampUnshare(kind, v) {
  const t = table(kind), want = clamp01(v);
  let lo = 0, hi = STEPS;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid] <= want) lo = mid; else hi = mid; }
  const span = t[hi] - t[lo];
  return (lo + (span > 0 ? (want - t[lo]) / span : 0)) / STEPS;
}
/** Its pace there against its even pace (2: twice as fast as the clip would play without the curve). */
export function rampRate(kind, u) {
  const t = table(kind), i = Math.min(STEPS - 1, Math.floor(clamp01(u) * STEPS));
  return (t[i + 1] - t[i]) * STEPS;
}

/** A clip's curve, when it has one (an unknown one throws, as the reader lists it). */
export function clipRamp(clip) {
  const kind = clip?.attrs?.[RAMP_ATTR];
  if (kind === undefined) return null;
  if (!CURVES[kind]) throw new Error(`未知的曲线变速「${kind}」`);
  return kind;
}

/** Every problem of the film's speed curves: an unknown one, or one on a clip with no time of its own to bend. */
export function speedRampProblems(tracks, kindOf) {
  const problems = [];
  tracks.forEach((track, ti) => track.clips.forEach((clip, ci) => {
    if (clip.attrs?.[RAMP_ATTR] === undefined) return;
    const where = `tracks[${ti}].clips[${ci}] (${clip.id}): `;
    try { clipRamp(clip); } catch (error) { problems.push(where + error.message); return; }
    const kind = kindOf(clip);
    if (kind !== 'video' && kind !== 'page') problems.push(where + '曲线变速只用于视频和代码场景');
  }));
  return problems;
}
