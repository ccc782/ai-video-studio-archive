// @ts-check
// ADuDir F22 (阿杜-模板制作 11-13, P1b 1:06–1:07: the person said 「一条」 twice; the transcript had it once — the first was
// taken into the end of the line before — so the rough cut, which cuts by the words, could not cut it): where a clip has
// sound and no word of its subtitles covers it, for the assistant to listen to and put on the person's check list.
// A word covers from where it starts to where the next one starts, at most WORD_S (a line's end is not its words'); the
// sound is where ffmpeg's silencedetect finds none of silence.
import { spawnSync } from 'node:child_process';

/** how long one word is taken to last at most, from its start */
export const WORD_S = 0.3;
/** a stretch shorter than this is a breath or a word's tail, not one missed */
export const MIN_GAP_S = 0.3;
/** quieter than this is silence (a talking-head clip's room) */
export const SILENCE_DB = -35;

/**
 * Where there is sound, as ffmpeg finds it: the clip's [start, end] stretches between its silences (source seconds).
 * @param {string} file @param {number} duration
 * @returns {[number, number][] | null} null when it cannot be read
 */
export function soundStretches(file, duration) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', `silencedetect=noise=${SILENCE_DB}dB:d=0.15`, '-f', 'null', '-'],
    { encoding: 'utf8', timeout: 120_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) return null;
  const silences = /** @type {[number, number][]} */ ([]);
  let start = null;
  for (const line of String(r.stderr).split('\n')) {
    const s = /silence_start: (-?[\d.]+)/.exec(line), e = /silence_end: ([\d.]+)/.exec(line);
    if (s) start = Math.max(0, Number(s[1]));
    if (e && start !== null) { silences.push([start, Number(e[1])]); start = null; }
  }
  if (start !== null) silences.push([start, duration]);
  const out = /** @type {[number, number][]} */ ([]);
  let at = 0;
  for (const [a, b] of silences) { if (a > at) out.push([at, a]); at = Math.max(at, b); }
  if (at < duration) out.push([at, duration]);
  return out;
}

/**
 * The stretches the words cover (source seconds): each word from its start to the next word's start, at most WORD_S;
 * a line with no word times covers itself whole (nothing better is known of it).
 * @param {{ startMs: number, endMs: number, marks?: { startMs: number }[] }[]} lines
 * @returns {[number, number][]}
 */
export function wordCover(lines) {
  const out = /** @type {[number, number][]} */ ([]);
  for (const line of lines) {
    const s = line.startMs / 1000, e = line.endMs / 1000;
    const starts = [...new Set([s, ...(line.marks ?? []).map((m) => m.startMs / 1000)])].filter((t) => t >= s - 1e-6 && t < e).sort((a, b) => a - b);
    if (!line.marks?.length) { out.push([s, e]); continue; }
    starts.forEach((t, i) => out.push([t, Math.min(starts[i + 1] ?? e, e, t + WORD_S)]));
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/**
 * Sound no word covers, MIN_GAP_S or longer (source seconds).
 * @param {[number, number][]} sound @param {[number, number][]} cover @returns {[number, number][]}
 */
export function uncovered(sound, cover) {
  const out = /** @type {[number, number][]} */ ([]);
  for (const [a, b] of sound) {
    let at = a;
    for (const [c, d] of cover) {
      if (d <= at || c >= b) continue;
      if (c > at && c - at >= MIN_GAP_S) out.push([at, Math.min(c, b)]);
      at = Math.max(at, d);
      if (at >= b) break;
    }
    if (b - at >= MIN_GAP_S) out.push([at, b]);
  }
  return out;
}
