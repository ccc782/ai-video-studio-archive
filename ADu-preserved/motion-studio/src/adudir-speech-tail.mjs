// @ts-check
/**
 * ADuDir (EP41 report): where a voice-over line really stops talking. A text-to-speech service's word timings end the
 * last word early on a drawn-out syllable (「也是他」「那个点」): EP41's seven lines cut there lost 60–450 ms of their tail,
 * heard only when the person listened. So a line's out point is the later of its last word's end + 0.14 s and where
 * its sound really goes quiet + 0.06 s, never past the file.
 *
 * Where it goes quiet: from the last word's end, in 10 ms windows, the last loud one (above -42 dBFS) before 150 ms
 * below -48 dBFS (adunext-a4's tail_check.mjs, which found the seven). Decoded by FFmpeg to 16 kHz mono, so any file a
 * voice comes in (WAV, MP3) is read the same way.
 */
import { spawn } from 'node:child_process';

export const TAIL_AFTER_WORD = 0.14;
export const TAIL_AFTER_SOUND = 0.06;
const RATE = 16000;

/** The file's sound as 16 kHz mono samples (-1…1), or null when FFmpeg cannot read it. @param {string} file */
export function monoSamples(file) {
  return new Promise((done) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], { windowsHide: true });
    /** @type {Buffer[]} */
    const chunks = [];
    p.stdout.on('data', (c) => chunks.push(c));
    p.on('error', () => done(null));
    p.on('close', (code) => {
      if (code !== 0) return done(null);
      const b = Buffer.concat(chunks);
      const out = new Float32Array(Math.floor(b.length / 2));
      for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(i * 2) / 32768;
      done(out);
    });
  });
}

/**
 * Where speech ends in `samples` (at `rate`), scanning from `from` seconds: the end of the last loud 10 ms window before
 * `hold` seconds of quiet; `from` itself when nothing after it is loud.
 * @param {Float32Array} samples @param {number} from @param {{ rate?: number, loud?: number, quiet?: number, hold?: number }} [o]
 */
export function speechEndIn(samples, from, { rate = RATE, loud = -42, quiet = -48, hold = 0.15 } = {}) {
  const win = Math.round(rate * 0.01), dur = samples.length / rate;
  const db = (/** @type {number} */ s) => {
    const a = Math.floor(s * rate);
    let acc = 0, k = 0;
    for (let i = a; i < Math.min(samples.length, a + win); i++, k++) acc += samples[i] * samples[i];
    return 20 * Math.log10(Math.sqrt(acc / Math.max(1, k)) + 1e-9);
  };
  let last = Math.max(0, from), q = 0;
  for (let s = Math.max(0, from); s < dur; s += 0.01) {
    const d = db(s);
    if (d > loud) { last = s + 0.01; q = 0; } else if (d < quiet) { q += 0.01; if (q >= hold - 1e-9) break; } else q = 0;
  }
  return Math.min(dur, last);
}

/**
 * A line's tail: where its speech really ends (`speechEnd`) and the out point to cut it at (`out`), both in the file's
 * seconds; `cutEarly`: how much a cut at the last word's end + 0.14 s would have lost (0 when none).
 * @param {string} file @param {number} lastWordEnd @param {number} [dur] the file's length, when known
 * @returns {Promise<{ speechEnd: number, out: number, cutEarly: number } | null>}
 */
export async function speechTail(file, lastWordEnd, dur) {
  const samples = await monoSamples(file);
  if (!samples || !samples.length || !Number.isFinite(lastWordEnd)) return null;
  const length = Number.isFinite(dur) && /** @type {number} */ (dur) > 0 ? /** @type {number} */ (dur) : samples.length / RATE;
  const end = speechEndIn(samples, lastWordEnd);
  const r = (/** @type {number} */ n) => Math.round(n * 1000) / 1000;
  const byWord = lastWordEnd + TAIL_AFTER_WORD;
  const out = Math.min(length, Math.max(byWord, end + TAIL_AFTER_SOUND));
  return { speechEnd: r(end), out: r(out), cutEarly: r(Math.max(0, out - Math.min(length, byWord))) };
}
