// ADuDir: a clip's picture mirrored (翻转): `data-adudir-flip` h (left to right), v (top to bottom) or hv, about the
// middle of its own box, inside its place (timeline.mjs place) so its moves and animations go on as they were.
// Pure: `node --test` runs it.
export const FLIP_ATTR = 'data-adudir-flip';
const FLIPS = new Set(['h', 'v', 'hv']);

/** A clip's mirroring as scales, [x, y] (1 or −1); an unknown value mirrors nothing (the reader lists it). */
export function clipFlip(clip) {
  const value = clip?.attrs?.[FLIP_ATTR];
  if (!value || !FLIPS.has(value)) return [1, 1];
  return [value.includes('h') ? -1 : 1, value.includes('v') ? -1 : 1];
}
/** The attribute's value for these mirrorings, or null for none. */
export const flipValue = (h, v) => (h && v ? 'hv' : h ? 'h' : v ? 'v' : null);

/** Every problem of the film's flips: an unknown value, or one on a clip with no picture. */
export function flipProblems(tracks, kindOf) {
  const problems = [];
  tracks.forEach((track, ti) => track.clips.forEach((clip, ci) => {
    const value = clip.attrs?.[FLIP_ATTR];
    if (value === undefined) return;
    const where = `tracks[${ti}].clips[${ci}] (${clip.id}): `;
    if (!FLIPS.has(value)) problems.push(where + '翻转只能是 h、v 或 hv');
    else if (kindOf(clip) === 'sound') problems.push(where + '声音片段没有画面可翻转');
  }));
  return problems;
}
