// ADuDir (EP41 P1): the music cut to the story. The music is one file played in pieces: each cut (a film second, or a
// cue) starts playing it from where the story wants it, and the next cut takes over. A cut says what should land
// where: a bar's downbeat on a cue (「火了」 on bar 76), or a quiet stretch from the cut on (before 「老大说」), or a
// second of the file as it is. Worked out from the file's beats (.beats.json: adu-motion beats), as the editor would by
// hand, so moving a line (its cue) moves the cut with it. Pure: the caller reads the beats and the cues.
//
//   hits: [ { at: 0, bar: 5, on: 'burst' },          from the film's start, so that bar 5 lands on cue burst
//           { at: 'sting', bar: 41 },                at cue sting, bar 41 (lands right at the cut)
//           { at: 'f5cut', bar: 76, on: 'fire' },
//           { at: 'boss', quiet: true },             the next quiet stretch of the music from the cut on (or "section": n)
//           { at: 'outro', src: 211.2 },             a second of the file
//           { at: 'endcard', tail: true } ]          so that the music's own end comes as the music stops (its last bars)
//   end: the film second the music stops (default: the film's end); fade: seconds at each cut (0.08), out: at the end (1.6)

const r3 = (n) => Math.round(n * 1000) / 1000;

/** A bar's (or one of its beats') second in the file; throws when the music has no such bar. */
function barSecond(beats, bar, beat = 1) {
  const b = beats.bars?.find((x) => x.n === bar);
  if (!b) throw new Error(`the music has no bar ${bar} (bars 1–${beats.bars?.length ?? 0})`);
  if (beat === 1) return b.at;
  const inBar = (beats.beats ?? []).filter((t) => t >= b.at - 1e-6 && t < b.end - 1e-6);
  if (!inBar[beat - 1]) throw new Error(`bar ${bar} has no beat ${beat}`);
  return inBar[beat - 1];
}

/**
 * The pieces the music plays: one per hit, each from its cut to the next (the last to `end`).
 * @param {{ duration: number, bars: { n: number, at: number, end: number }[], beats?: number[], sections?: { from: number, to: number, level: string, bars: [number, number] }[] }} beats
 * @param {{ at: number | string, bar?: number, beat?: number, on?: number | string, quiet?: boolean, section?: number, src?: number }[]} hits
 * @param {{ end: number, time: (cueOrSecond: number | string) => number, fade?: number, out?: number, first?: number }} o
 *   `time`: a cue's (or a number's) film second
 * @returns {{ at: number, from: number, to: number, fadeIn: number, fadeOut: number, said: string }[]}
 */
export function planMusic(beats, hits, o) {
  if (!Array.isArray(hits) || !hits.length) throw new Error('hits: at least one cut ({"at": 0, "bar": 1})');
  const fade = o.fade ?? 0.08, out = o.out ?? 1.6;
  const cuts = hits.map((h, i) => {
    const at = o.time(h.at);
    if (!Number.isFinite(at) || at < 0) throw new Error(`hit ${i + 1}: at is a film second or a cue`);
    const kinds = [h.bar !== undefined, h.quiet === true || h.section !== undefined, h.src !== undefined, h.tail === true].filter(Boolean).length;
    if (kinds !== 1) throw new Error(`hit ${i + 1}: one of bar (with on, or landing at the cut), quiet / section, src, tail`);
    let from, said;
    if (h.bar !== undefined) {
      const land = h.on !== undefined ? o.time(h.on) : at;
      if (!Number.isFinite(land)) throw new Error(`hit ${i + 1}: on is a film second or a cue`);
      from = barSecond(beats, h.bar, h.beat ?? 1) - (land - at);
      said = `bar ${h.bar}${h.beat > 1 ? ` beat ${h.beat}` : ''} ${h.on === undefined ? 'at the cut' : `on ${typeof h.on === 'string' ? h.on : r3(land)}`}`;
    } else if (h.src !== undefined) {
      from = h.src; said = `the file's ${r3(h.src)} s`;
    } else if (h.tail) {
      if (i + 1 !== hits.length) throw new Error(`hit ${i + 1}: tail is the last cut (the music's end comes as it stops)`);
      from = beats.duration - (o.end - at); said = 'its last bars, to its end';
    } else {
      const sections = (beats.sections ?? []).filter((s) => s.level === 'low');
      const s = h.section !== undefined ? (beats.sections ?? [])[h.section - 1] : sections[0];
      if (!s) throw new Error(`hit ${i + 1}: the music has no ${h.section !== undefined ? `section ${h.section}` : 'quiet stretch'} (adu-motion beats lists its sections)`);
      from = s.from; said = `quiet: section bars ${s.bars[0]}–${s.bars[1]}`;
    }
    if (from < 0) throw new Error(`hit ${i + 1}: ${said} would start ${r3(-from)} s before the music does; cut later, or a later bar`);
    return { at, from, said };
  });
  for (let i = 1; i < cuts.length; i++) if (!(cuts[i].at > cuts[i - 1].at + 0.05)) throw new Error(`hit ${i + 1} cuts at ${r3(cuts[i].at)} s, not after hit ${i} (${r3(cuts[i - 1].at)} s)`);
  if (!(o.end > cuts.at(-1).at)) throw new Error(`the music ends at ${r3(o.end)} s, before the last cut`);
  return cuts.map((c, i) => {
    const until = i + 1 < cuts.length ? cuts[i + 1].at : o.end, to = c.from + (until - c.at);
    if (to > beats.duration + 1e-3) throw new Error(`piece ${i + 1} (${c.said}) runs ${r3(to - beats.duration)} s past the music's end: cut again before ${r3(c.at + beats.duration - c.from)} s`);
    return { at: r3(c.at), from: r3(c.from), to: r3(to), fadeIn: i === 0 ? (o.first ?? 0.3) : 0, fadeOut: i + 1 < cuts.length ? fade : out, said: c.said };
  });
}
