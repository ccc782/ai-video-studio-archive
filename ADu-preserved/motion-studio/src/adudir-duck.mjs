// ADuDir: a sound that ducks under others (music under the voice), declared on its clip and worked out by the host when
// it mixes: `data-adudir-duck` on an <audio>:
//
//   <audio id="music" src="assets/audio/music/x.mp3" volume="1"
//          data-adudir-duck='{"v":1,"under":["voice"],"speech":-17,"pause":-13,"ratio":3,"over":[[61.2,66,-9]]}'></audio>
//
//   under      what it follows: sound roles (voice, footage, sfx, music: footage is a video's own sound), track ids
//              (a <section data-adudir-track-id>), or clip ids. Default ["voice"].
//   speech     its gain, dB, while they speak (−17)          pause   its gain between their words (−13)
//   ratio      how hard a voice above `threshold` pushes it down, as a compressor's ratio (3): with a normal voice it
//              reaches `speech`; a voice near the threshold takes it part of the way
//   threshold  dBFS (RMS over 10 ms) that counts as speaking (−40)
//   attack / release / hold   seconds: how fast it goes down (0.04), comes back up (0.35), stays down after a word (0.15)
//   from / to  film seconds it ducks within (default: all of it); outside it plays at 0 dB
//   over       [[from, to, dB], …] film seconds it is set to a level whatever is said (a title, a climax: −9), ramp
//              `ramp` seconds (0.15) in and out
//   loudness   LUFS to bring the sound to first (e.g. −16, as a mix bed), measured once; default as the file is
//
// The levels are its own gain on top of its `volume` and volume envelope. The host turns this into a gain per 10 ms
// (`duckGains`), written beside the mix and multiplied in (shared.mjs mix): render, look and Studio's exports all
// hear it; `adu-motion duck` shows it, and `--bake` writes it as the clip's volume envelope, to drag by hand.
// The same choices as the old AduNext mix (voice RMS > −40 dBFS, hold 150 ms, attack 40 ms, release 350 ms).
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export { DUCK, DUCK_DEFAULTS, parseDuck, duckAttrs, duckWith, followed } from './adudir-duck-spec.mjs';
export { DUCK_RATE, duckCurve } from './adudir-duck-curve.mjs';
import { DUCK_RATE } from './adudir-duck-curve.mjs';

/** The smoothing's blocks and warming (frames): see duckGains. */
const DUCK_BLOCK = 5 * DUCK_RATE, DUCK_WARM = 3 * DUCK_RATE;
/** The first film second the gains of a stretch starting at `t` read the voice from: its block's start, less the warming. */
export const duckLookback = (t) => Math.max(0, Math.floor(Math.floor(t * DUCK_RATE) / DUCK_BLOCK) * DUCK_BLOCK - DUCK_WARM) / DUCK_RATE;
/** How far past a stretch's ends its gain file reaches: the 48 kHz resampling of the curve settles before the stretch
 * and holds after it, so a stretch and the whole film multiply the same values in. */
export const DUCK_MARGIN = 0.1;

/**
 * A file's identity for the measures kept of it: its bytes (all of a file up to 32 MB; else its size, first and last
 * 4 MB), not its path or time, so a copy is the same and a voice made again in place is new.
 * @param {string} file
 */
const identities = new Map();
export function contentIdentity(file) {
  const st = statSync(file), version = `${st.size}:${st.mtimeMs}:${st.ino}`;
  const known = identities.get(file);
  if (known?.version === version) return known.id;
  const size = st.size, h = createHash('sha1').update(String(size));
  const fd = openSync(file, 'r');
  try {
    const read = (at, n) => { const b = Buffer.alloc(n); const got = readSync(fd, b, 0, n, at); h.update(b.subarray(0, got)); };
    if (size <= 32 << 20) read(0, size);
    else { read(0, 4 << 20); read(size - (4 << 20), 4 << 20); }
  } finally { closeSync(fd); }
  const id = h.digest('hex').slice(0, 24);
  identities.set(file, { version, id });
  return id;
}

/** A whole file decoded once at 16 kHz mono: its power (mean square) per 10 ms of its own time. */
function decodePower(file) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-nostdin', '-threads', '1', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { windowsHide: true });
    const chunks = [];
    let err = '';
    p.stdout.on('data', (b) => chunks.push(b));
    p.stderr.on('data', (b) => { err += b; });
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg could not read ${file} for ducking: ${err.trim().split('\n').pop() ?? code}`));
      const b = Buffer.concat(chunks), x = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)), per = 16000 / DUCK_RATE;
      const out = new Float32Array(Math.ceil(x.length / per));
      for (let k = 0; k < out.length; k++) { let s = 0; const a = k * per, z = Math.min(x.length, a + per); for (let i = a; i < z; i++) s += x[i] * x[i]; out[k] = s / per; }
      resolve(out);
    });
  });
}

/**
 * A file's power per 10 ms, from the cache in `dir` (<identity>.f32) when it was read before, else decoded once and
 * kept there. `seen` (in memory) answers a file asked twice in one run.
 * @param {string} file @param {string | null} dir @param {Map<string, Promise<Float32Array>>} [seen]
 * @returns {Promise<{ power: Float32Array, cached: boolean }>}
 */
export async function filePower(file, dir, seen) {
  const id = contentIdentity(file);
  const kept = dir ? join(dir, `${id}.f32`) : null;
  if (seen?.has(id)) return { power: await seen.get(id), cached: true };
  if (kept && existsSync(kept)) {
    const b = readFileSync(kept);
    const power = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4)).slice();
    seen?.set(id, Promise.resolve(power));
    return { power, cached: true };
  }
  const job = decodePower(file);
  seen?.set(id, job);
  const power = await job;
  if (kept) { mkdirSync(dir, { recursive: true }); writeFileSync(kept, Buffer.from(power.buffer, power.byteOffset, power.byteLength)); }
  return { power, cached: false };
}

/**
 * The followed sounds' level, dB per 10 ms of the film, as they play, within `window` (film seconds; elsewhere −120):
 * each file's power (filePower: read once, kept) placed at its time, speed and volume. Returns how many files were
 * read from the cache.
 * @param {{ file: string, at: number, from: number, to?: number | null, speed?: number, volume?: number }[]} sounds
 * @param {number} duration @param {[number, number]} window
 * @param {{ dir: string | null, seen?: Map<string, Promise<Float32Array>>, power?: (file: string) => Promise<Float32Array> }} o
 *   `power`: a file's power per 10 ms given (a test), not read
 */
export async function placedLevel(sounds, duration, window, o) {
  const frames = Math.ceil(duration * DUCK_RATE) + 1, power = new Float64Array(frames);
  const w0 = Math.max(0, Math.floor(window[0] * DUCK_RATE)), w1 = Math.min(frames, Math.ceil(window[1] * DUCK_RATE) + 1);
  let cached = 0, read = 0;
  for (const s of sounds) {
    const speed = s.speed ?? 1, from = s.from ?? 0, at = s.at ?? 0;
    const end = s.to != null ? at + (s.to - from) / speed : Infinity;
    if (at * DUCK_RATE >= w1 || end * DUCK_RATE <= w0) continue;
    const { power: p, cached: hit } = o.power ? { power: await o.power(s.file), cached: false } : await filePower(s.file, o.dir, o.seen);
    if (hit) cached++; else read++;
    const gain = (s.volume ?? 1) ** 2, last = Math.min(p.length, s.to != null ? s.to * DUCK_RATE : p.length);
    /* film frame f is film [f, f+1) / 100 s; where the sound plays in it, it plays source frames S(t) (in frames, from
       its file's start): its power is their mean over the frame, each by how much of it it covers, silence where the
       sound does not play. Exact for any place and speed, the same whichever stretch is asked */
    const S = (t) => (from + (t - at) * speed) * DUCK_RATE;
    for (let f = Math.max(w0, Math.floor(at * DUCK_RATE)); f < Math.min(w1, Math.ceil(end * DUCK_RATE)); f++) {
      const t0 = Math.max(f / DUCK_RATE, at), t1 = Math.min((f + 1) / DUCK_RATE, end);
      if (!(t1 > t0)) continue;
      const s0 = Math.max(0, S(t0)), s1 = Math.min(last, S(t1));
      if (!(s1 > s0)) continue;
      let sum = 0;
      for (let k = Math.floor(s0); k < s1; k++) sum += p[k] * (Math.min(k + 1, s1) - Math.max(k, s0));
      power[f] += gain * sum / speed;
    }
  }
  const out = new Float32Array(frames).fill(-120);
  for (let f = w0; f < w1; f++) out[f] = 10 * Math.log10(power[f] + 1e-12);
  return { level: out, cached, read };
}

/**
 * The gain, dB, of a ducking sound per 10 ms from film second `at` to `end`: down to `speech` while the followed
 * sounds are above the threshold (by the ratio, held, eased by attack and release), `pause` between, its `over`
 * stretches at their level, 0 dB outside from–to, plus `offset` (its loudness brought to `loudness`).
 * @param {ReturnType<typeof parseDuck> & {}} spec @param {Float32Array} level dB per 10 ms of the film
 * @param {{ at: number, end: number, offset?: number }} span
 */
export function duckGains(spec, level, { at, end, offset = 0 }) {
  const f0 = Math.floor(at * DUCK_RATE), n = Math.max(1, Math.ceil((end - at) * DUCK_RATE) + 1);
  const depth = Math.max(0.1, Math.abs(spec.pause - spec.speech));
  const push = 1 - 1 / spec.ratio;
  const holdFrames = Math.round(spec.hold * DUCK_RATE);
  const a = spec.attack > 0 ? 1 - Math.exp(-1 / (spec.attack * DUCK_RATE)) : 1;
  const r = spec.release > 0 ? 1 - Math.exp(-1 / (spec.release * DUCK_RATE)) : 1;
  /* how far down: the voice's excess over the threshold through the ratio, as a share of the way to `speech` */
  const target = (f) => Math.min(1, Math.max(0, ((level[f] ?? -120) - spec.threshold) * push / depth));
  const out = new Float32Array(n);
  /* the smoothing (attack, release, hold) runs over each 5 s block of the film from DUCK_WARM before it, so a frame's
     gain is the same whichever stretch is worked out (a 10 s render and the whole film agree sample for sample), and
     a clip starting mid-sentence starts ducked; 3 s of warming leaves under 0.001 dB at a block's edge */
  for (let b = Math.floor(f0 / DUCK_BLOCK) * DUCK_BLOCK; b < f0 + n; b += DUCK_BLOCK) {
    let m = 0, held = 0, peak = 0;
    for (let f = Math.max(0, b - DUCK_WARM); f < Math.min(b + DUCK_BLOCK, f0 + n); f++) {
    let t = target(f);
    /* hold: a word's level carries on `hold` seconds into the gap after it */
    if (t > 0) { held = holdFrames; peak = t; } else if (held > 0) { t = peak; held--; } else peak = 0;
    m += (t - m) * (t > m ? a : r);
    if (f >= f0 && f >= b) {
      const time = f / DUCK_RATE;
      let g = spec.pause + (spec.speech - spec.pause) * m;
      /* the stretches it ducks within: 0 dB outside, eased over `ramp` */
      if (spec.from != null || spec.to != null) {
        const w = window(time, spec.from ?? -Infinity, spec.to ?? Infinity, spec.ramp);
        g = g * w;
      }
      for (const [o0, o1, v] of spec.over) { const w = window(time, o0, o1, spec.ramp); if (w > 0) g = g * (1 - w) + v * w; }
      out[f - f0] = g + offset;
    }
    }
  }
  return out;
}

/** 1 inside [a, b], easing to 0 over `ramp` seconds outside it. */
function window(t, a, b, ramp) {
  if (t >= a && t <= b) return 1;
  if (ramp <= 0) return 0;
  const d = t < a ? a - t : t - b;
  return Math.max(0, 1 - d / ramp);
}

/** The sample rate of a gain file: 1 kHz, smooth enough to resample to the mix's rate without ringing. */
export const GAIN_FILE_RATE = 1000;
/**
 * Gains (dB per 10 ms) as linear float samples for FFmpeg (f32le, mono, 1 kHz, interpolated between the 10 ms
 * points), held a second past the end.
 */
export function writeGainFile(file, gainsDb) {
  const k = GAIN_FILE_RATE / DUCK_RATE, n = gainsDb.length;
  const out = new Float32Array(n * k + GAIN_FILE_RATE);
  for (let i = 0; i < out.length; i++) {
    const x = i / k, a = Math.min(n - 1, Math.floor(x)), b = Math.min(n - 1, a + 1), f = Math.min(1, x - a);
    out[i] = 10 ** ((gainsDb[a] * (1 - f) + gainsDb[b] * f) / 20);
  }
  writeFileSync(file, Buffer.from(out.buffer));
  return file;
}

/**
 * The volume envelope (source seconds, 0–1 gains: adudir-volume-envelope.mjs) closest to a gain curve within `tol`
 * dB, in at most `max` points: what `adu-motion duck --bake` writes for a person to drag. Gains above 0 dB are kept
 * at 1 (an envelope only lowers).
 * @param {Float32Array} gainsDb from the clip's film start @param {{ from: number, speed?: number }} clip
 */
export function bakeEnvelope(gainsDb, clip, { tol = 0.5, max = 512 } = {}) {
  const speed = clip.speed ?? 1, n = gainsDb.length;
  for (let t = tol; ; t *= 1.5) {
    const keep = simplify(gainsDb, t);
    if (keep.length <= max || t > 12) {
      return keep.slice(0, max).map((i) => [Math.round((clip.from + (i / DUCK_RATE) * speed) * 1000) / 1000, Math.round(Math.min(1, 10 ** (gainsDb[i] / 20)) * 10000) / 10000]);
    }
  }
  function simplify(y, eps) {
    /* Ramer–Douglas–Peucker over (frame, dB) */
    const keep = new Uint8Array(n); keep[0] = 1; keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length) {
      const [i, j] = /** @type {[number, number]} */ (stack.pop());
      let worst = -1, at = -1;
      for (let k = i + 1; k < j; k++) {
        const line = y[i] + ((y[j] - y[i]) * (k - i)) / (j - i), d = Math.abs(y[k] - line);
        if (d > worst) { worst = d; at = k; }
      }
      if (worst > eps) { keep[at] = 1; stack.push([i, at], [at, j]); }
    }
    return [...keep.keys()].filter((k) => keep[k]);
  }
}

/** How a duck worked out, for look and `adu-motion duck`: share of its time down at speech, and its range. */
export function duckReport(spec, gainsDb) {
  let down = 0, lo = Infinity, hi = -Infinity;
  const mid = (spec.speech + spec.pause) / 2;
  for (const g of gainsDb) { if ((spec.speech < spec.pause ? g <= mid : g >= mid)) down++; lo = Math.min(lo, g); hi = Math.max(hi, g); }
  return { under: spec.under, speech: spec.speech, pause: spec.pause, ratio: spec.ratio, downShare: gainsDb.length ? down / gainsDb.length : 0, min: lo, max: hi, over: spec.over.length };
}
