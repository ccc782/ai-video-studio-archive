// ADuDir: moving the film's moments when a shot is made longer or shorter (retime), one rule for every part that
// moves with it: the template film's own timeline and subtitles (desktop template-retime.ts, motiongit.film-retime/1)
// and the film's cues (adudir-cues.mjs) alike. An insertion is a pause added at a place of the original film (`delta`
// > 0) or a silent stretch taken out there (`delta` < 0, [atOriginal, atOriginal + |delta|)). Pure.

/**
 * A moment of the original film on the retimed one. An added pause moves everything from its place on; a removed
 * pause [at, at + |delta|) (silent already) closes up: a moment inside it falls to where it began. Insertions add up
 * in their order, each judged against the original time.
 * @param {number} seconds @param {readonly { atOriginal: number, delta: number }[]} insertions
 */
export function retimeMoment(seconds, insertions) {
  let out = seconds;
  for (const insertion of [...insertions].sort((a, b) => a.atOriginal - b.atOriginal)) {
    const at = insertion.atOriginal;
    if (insertion.delta >= 0) { if (seconds >= at) out += insertion.delta; }
    else {
      const gone = -insertion.delta;
      if (seconds >= at + gone) out -= gone;
      else if (seconds > at) out -= seconds - at;
    }
  }
  return Math.round(out * 1000) / 1000;
}

/**
 * A subtitle's place on the retimed film; null when it lay wholly inside a removed pause (it is not said there).
 * @template {{ start: number, end: number }} T @param {T} cue @param {readonly { atOriginal: number, delta: number }[]} insertions
 * @returns {T | null}
 */
export function retimeCue(cue, insertions) {
  const start = retimeMoment(cue.start, insertions), end = retimeMoment(cue.end, insertions);
  return end - start > .001 ? { ...cue, start, end } : null;
}
