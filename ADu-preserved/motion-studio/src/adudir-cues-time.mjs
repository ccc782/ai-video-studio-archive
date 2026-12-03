// ADuDir (EP41 P1): where a cue falls on the film (adudir-cues.mjs works the facts out; this places them), with nothing
// of node's: the desktop's timeline draws and drags cues with it, from `__film/cues.json` and its own view of the film.
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

/**
 * A cue's film second, given its fact and where its clip plays now (`at`, its `from` in the file, `speed`, `length` on
 * the film); null when the moment is not where the clip plays (a word trimmed off), or its clip is gone: then its
 * last `at`, if it has one.
 * @param {{ source?: number, edge?: 'start' | 'end', at?: number, offset?: number }} fact
 * @param {{ at: number, from: number, speed: number, length: number } | null | undefined} clip
 */
export function cueFilmTime(fact, clip) {
  const off = fact.offset ?? 0;
  if (fact.source === undefined && fact.edge === undefined) return fact.at == null ? null : fact.at + off;
  if (!clip) return fact.at ?? null;
  if (fact.edge === 'start') return clip.at + off;
  if (fact.edge === 'end') return clip.at + clip.length + off;
  const t = clip.at + (fact.source - clip.from) / clip.speed;
  if (t < clip.at - 1e-6 || t > clip.at + clip.length + 1e-6) return fact.at ?? null;
  return t + off;
}

/** A film-doc row's place (cueFilmTime's `clip`), from its `at`, `time` and `speed`. */
export function rowPlace(row, length) {
  const speed = finite(row.speed) && row.speed > 0 ? row.speed : 1, from = row.time?.[0] ?? 0;
  const len = length ?? (Array.isArray(row.time) && row.time.length === 2 ? (row.time[1] - from) / speed : Infinity);
  return { at: row.at ?? 0, from, speed, length: len };
}

/** A film second as cues and lines give it: to the millisecond (the words' own times are). */
export const cueRound = (t) => (t == null ? null : Math.round(t * 1000) / 1000);
