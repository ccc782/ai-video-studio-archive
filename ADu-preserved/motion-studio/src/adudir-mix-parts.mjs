// @ts-check
// ADuDir (EP41, c5 11-09): the film's sound mixed in parts side by side and joined. One ffmpeg mixing EP41's 183 s with
// 467 effects took 20–24 s: every effect, placed by padding silence before it, ran the whole film through the mixer. A
// part mixes only what plays in it (filmSound of the part: a sound cut into is taken from its own sample grid, ducking
// gains as the whole film's), so the parts joined are the whole mix (to the sample in length; a sample's value may
// differ by one step of 16 bits, as the mixer adds fewer sounds in another order). Parts are whole seconds long.
// A loudness target is still applied to the whole mix once it is joined (loudness.mjs mixAt).
import { availableParallelism } from 'node:os';
import { rmSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { ffmpeg, filmSound, mix } from './shared.mjs';

/** Seconds a part is at most. */
export const MIX_PART = 30;

/**
 * Mix the film `s`'s sound of [from, to) film seconds into `file` with `codec`, in parts of at most `part` seconds,
 * up to `lanes` at once. A stretch of one part is mixed as `mix` mixes it.
 * @param {any} s an open film (shared.mjs open) @param {number} from @param {number} to @param {string} file
 * @param {string[]} [codec] @param {{ part?: number, lanes?: number, signal?: AbortSignal }} [o]
 */
export async function mixInParts(s, from, to, file, codec = ['-c:a', 'pcm_s16le'], { part = MIX_PART, lanes, signal } = {}) {
  const span = to - from;
  const count = Math.max(1, Math.ceil(span / part));
  if (count === 1) return mix(await filmSound(s, from, to), span, file, codec, { signal });
  const step = Math.ceil(span / count);
  /* concat reads names beside its list: the parts named whole */
  /* parts as samples of the same kind as the end (16-bit stays 16-bit: joined as they are); else 32-bit float,
     encoded once joined */
  const pcm = codec.includes('pcm_s16le') && extname(file).toLowerCase() === '.wav' ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'pcm_f32le'];
  const asIs = pcm[1] === codec[codec.indexOf('-c:a') + 1] && extname(file).toLowerCase() === '.wav' && codec.length === 2;
  /** @type {{ a: number, b: number, file: string }[]} */
  const parts = [];
  for (let a = 0; a < span - 1e-9; a += step) parts.push({ a, b: Math.min(span, a + step), file: resolve(`${file}.part${parts.length}.wav`) });
  const work = parts.map((p) => async () => {
    signal?.throwIfAborted();
    const clips = await filmSound(s, from + p.a, from + p.b);
    if (clips.length) await mix(clips, p.b - p.a, p.file, pcm, { signal });
    else await ffmpeg(['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-af', `atrim=end_sample=${Math.round((p.b - p.a) * 48000)}`, ...pcm, p.file], { signal }).done;
  });
  const list = `${file}.parts.txt`;
  try {
    /* the voice levels the parts' ducks need are read into the project's cache by the first part, kept for the rest */
    await work[0]();
    let next = 1;
    const n = Math.max(1, Math.min(work.length - 1, lanes ?? Math.min(4, Math.floor(availableParallelism() / 3))));
    await Promise.all(Array.from({ length: n }, async () => { while (next < work.length) await work[next++](); }));
    writeFileSync(list, parts.map((p) => `file '${p.file.replace(/'/g, "'\\''")}'`).join('\n'));
    await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, ...(asIs ? ['-c', 'copy'] : codec), file], { signal, what: 'joining the sound' }).done;
  } finally {
    rmSync(list, { force: true });
    for (const p of parts) rmSync(p.file, { force: true });
  }
}

/**
 * A mixer as shared.mjs `mix` is called (loudness.mjs mixAt), that mixes the film `s`'s [from, to) in parts: the clips
 * it is handed are the whole stretch's (what the mix cache keys), each part takes its own.
 * @param {any} s @param {number} from @param {number} to
 */
export const partsMixer = (s, from, to) => (/** @type {any[]} */ _clips, /** @type {number} */ _duration, /** @type {string} */ file, /** @type {string[]} */ codec, /** @type {{ signal?: AbortSignal }} */ o = {}) =>
  mixInParts(s, from, to, file, codec, { signal: o.signal });
