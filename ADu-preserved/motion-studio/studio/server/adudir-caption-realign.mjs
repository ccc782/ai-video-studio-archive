// @ts-check
/**
 * aicode-22 11-15 (D: 「只重新对时间、保留文字」), 总指挥 P2 #10: after a recording is cut shorter (a few sentences taken out
 * of the narration), its subtitles keep their words — the person's corrections, the assistant's fixes — and only their
 * times are made again, from the recording heard again (`get asr --keep-words`).
 *
 * The words as they are now are matched, letter by letter (Han characters, letters and digits; marks and spaces are not
 * heard), with what was heard (a diff: the most letters in order). Each line takes the times of its matched letters;
 * letters not heard (a word the recognizer heard otherwise) share the time between their neighbours. A line most of whose
 * letters were not heard at all was cut out with its sentence: it goes. A translation line goes with its line.
 */
import { diffArrays } from 'diff';

const WORDY = /[\p{L}\p{N}]/u, HAN = /\p{Script=Han}/u;
const norm = (/** @type {string} */ c) => c.normalize('NFKC').toLowerCase();
/** at least this share of a line's letters heard again, or it was cut out */
export const KEPT_SHARE = 0.4;

/** @typedef {{ startMs: number, endMs: number, text: string, marks?: { index: number, startMs: number }[] }} Line */

/** What was heard, letter by letter, with when each starts and ends (source ms). @param {Line[]} heard */
function heardLetters(heard) {
  /** @type {{ c: string, start: number, end: number }[]} */
  const out = [];
  for (const line of heard) {
    const at = new Map((line.marks ?? []).map((m) => [m.index, m.startMs]));
    /** @type {{ c: string, u: number, t: number | null }[]} */
    const cs = [];
    let u = 0;
    for (const c of line.text) { if (WORDY.test(c)) cs.push({ c, u, t: at.get(u) ?? (cs.length === 0 ? line.startMs : null) }); u += c.length; }
    /* letters with no time of their own share the time between the timed ones around them */
    for (let k = 0; k < cs.length;) {
      if (cs[k].t !== null) { k++; continue; }
      let e = k; while (e < cs.length && cs[e].t === null) e++;
      const left = /** @type {number} */ (cs[k - 1]?.t ?? line.startMs), right = e < cs.length ? /** @type {number} */ (cs[e].t) : line.endMs;
      for (let r = k; r < e; r++) cs[r].t = left + ((right - left) * (r - k + 1)) / (e - k + 1);
      k = e;
    }
    cs.forEach((x, k) => out.push({ c: norm(x.c), start: /** @type {number} */ (x.t), end: k + 1 < cs.length ? /** @type {number} */ (cs[k + 1].t) : line.endMs }));
  }
  return out;
}

/**
 * The lines as they are, timed by what was heard. `moves`: each kept line's old times and new (a remembered person's
 * line, a translation move with it); `dropped`: the lines whose words were not heard (cut out).
 * @param {Line[]} lines the subtitles now (their words kept) @param {Line[]} heard the recording heard again
 * @returns {{ lines: Line[], moves: { from: { startMs: number, endMs: number }, to: { startMs: number, endMs: number } }[], dropped: Line[] }}
 */
export function realignLines(lines, heard) {
  const letters = heardLetters(heard);
  /** @type {{ c: string, line: number, u: number, n: number }[]} */
  const kept = [];
  lines.forEach((l, i) => { let u = 0; for (const c of l.text) { if (WORDY.test(c)) kept.push({ c: norm(c), line: i, u, n: c.length }); u += c.length; } });
  /** @type {({ start: number, end: number } | null)[]} */
  const at = new Array(kept.length).fill(null);
  let i = 0, j = 0;
  for (const part of diffArrays(kept.map((k) => k.c), letters.map((h) => h.c))) {
    const n = part.value.length;
    if (part.added) j += n;
    else if (part.removed) i += n;
    else { for (let k = 0; k < n; k++) at[i + k] = letters[j + k]; i += n; j += n; }
  }
  /** @type {Line[]} */
  const out = [];
  /** @type {{ from: { startMs: number, endMs: number }, to: { startMs: number, endMs: number } }[]} */
  const moves = [];
  /** @type {Line[]} */
  const dropped = [];
  lines.forEach((line, li) => {
    const mine = kept.map((k, ki) => ({ ...k, t: at[ki] })).filter((k) => k.line === li);
    const heardOnes = mine.filter((k) => k.t);
    if (!mine.length || heardOnes.length / mine.length < KEPT_SHARE) { dropped.push(line); return; }
    const startMs = Math.round(/** @type {{ start: number }} */ (heardOnes[0].t).start);
    let endMs = Math.round(/** @type {{ end: number }} */ (heardOnes.at(-1)?.t).end);
    /* each letter's time: its own, else shared between the heard ones around it (the line's edges at its ends) */
    const times = mine.map((k) => (k.t ? k.t.start : null));
    for (let k = 0; k < times.length;) {
      if (times[k] !== null) { k++; continue; }
      let e = k; while (e < times.length && times[e] === null) e++;
      const left = k > 0 ? /** @type {number} */ (times[k - 1]) : startMs, right = e < times.length ? /** @type {number} */ (times[e]) : endMs;
      for (let r = k; r < e; r++) times[r] = left + ((right - left) * (r - k + 1)) / (e - k + 1);
      k = e;
    }
    endMs = Math.max(endMs, startMs + 1);
    /* the marks a .vtt keeps: each Han character and the first letter of a word */
    /** @type {{ index: number, startMs: number }[]} */
    const marks = [];
    let last = -Infinity;
    mine.forEach((k, idx) => {
      const prev = idx > 0 ? mine[idx - 1] : null;
      /* a Han character, or the first letter of a run (after a space, a mark or a Han character) */
      if (!(HAN.test(k.c) || !prev || HAN.test(prev.c) || prev.u + prev.n < k.u)) return;
      const t = Math.round(Math.min(endMs - 1, Math.max(startMs, /** @type {number} */ (times[idx]))));
      if (t > last) { marks.push({ index: k.u, startMs: t }); last = t; }
    });
    const { marks: _old, ...rest } = line;
    out.push({ ...rest, startMs, endMs, ...(line.marks?.length ? { marks } : {}) });
    moves.push({ from: { startMs: line.startMs, endMs: line.endMs }, to: { startMs, endMs } });
  });
  /* one after another: a line that would start before the last one ended starts where it ends */
  for (let k = 1; k < out.length; k++) {
    if (out[k].startMs < out[k - 1].endMs) out[k - 1] = { ...out[k - 1], endMs: Math.max(out[k - 1].startMs + 1, out[k].startMs) };
  }
  moves.forEach((m, k) => { m.to = { startMs: out[k].startMs, endMs: out[k].endMs }; });
  return { lines: out, moves, dropped };
}

/**
 * A translation's lines moved with the lines they translate: each goes where the line it overlapped most went; one whose
 * line was cut out goes too. @param {Line[]} translated @param {{ from: { startMs: number, endMs: number }, to: { startMs: number, endMs: number } }[]} moves
 */
export function moveTranslation(translated, moves) {
  /** @type {Line[]} */
  const out = [];
  for (const line of translated) {
    let best = null, most = 0;
    for (const m of moves) {
      const overlap = Math.min(line.endMs, m.from.endMs) - Math.max(line.startMs, m.from.startMs);
      if (overlap > most) { most = overlap; best = m; }
    }
    if (!best || most < (line.endMs - line.startMs) / 2) continue;
    const { marks: _m, ...rest } = line;
    out.push({ ...rest, startMs: best.to.startMs, endMs: best.to.endMs });
  }
  return out;
}
