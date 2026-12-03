// A film's sound brought to a loudness target (EBU R128), as delivery asks: measured, raised or lowered as a whole,
// its few loudest peaks caught by a limiter rather than the whole film turned down, measured again as encoded.
// ADuDir: ADuDir uses it in render, the layered render and Studio's exports.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { kill } from './shared.mjs';

/** The targets a film's loudness can be set to, in LUFS. */
export const LOUDNESS_RANGE = /** @type {const} */ ([-70, -5]);
/** The ceiling for true peaks, in dBTP: what delivery specs ask (-1, or lower). */
export const TRUE_PEAK = -1;
/** How far from the target a result may land, in LU. */
export const LOUDNESS_SLACK = 0.5;
/* the limiter works at four times the mix's rate, so it sees the peaks between samples; the encoder adds a little
   (at the mix's own rate, a -1.5 dBFS limit still read -0.4 dBTP after AAC), so it starts 1 dB under the ceiling */
const RATE = 48000;
const OVERSAMPLE = 4;
const HEADROOM = 1;

/** Whether `n` is a loudness target there can be. @param {unknown} n @returns {n is number} */
export const isLoudness = (n) => typeof n === 'number' && Number.isFinite(n) && n >= LOUDNESS_RANGE[0] && n <= LOUDNESS_RANGE[1];

/** @param {string[]} args @param {AbortSignal} [signal] @returns {Promise<string>} ffmpeg's log */
function run(args, signal) {
  return new Promise((done, fail) => {
    if (signal?.aborted) { fail(new Error('cancelled')); return; }
    const p = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-nostats', ...args], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let log = '';
    /* ebur128 says a line every 100 ms of sound: only the end (its summary) is read */
    p.stderr.on('data', (d) => { log = (log + d).slice(-64 * 1024); });
    const stop = () => kill(p);
    signal?.addEventListener('abort', stop, { once: true });
    p.on('error', (e) => fail(new Error(`ffmpeg: ${/** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT' ? 'not found on the PATH' : e.message}`)));
    p.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) fail(new Error('cancelled'));
      else if (code === 0) done(log);
      else fail(new Error(`ffmpeg: ${log.trim().split('\n').at(-1) ?? `exit ${code}`}`));
    });
  });
}

/**
 * How loud a file's sound is: integrated loudness (LUFS) and true peak (dBTP), -Infinity for silence.
 * ADuDir: `{ peak: false }` measures the loudness alone (the true peak's 4× oversampling is two thirds of the time);
 * its peak is then -Infinity.
 * @param {string} file @param {AbortSignal} [signal] @param {{ peak?: boolean }} [o] @returns {Promise<{ lufs: number, peak: number }>}
 */
export async function loudnessOf(file, signal, o = {}) {
  const log = await run(['-i', file, '-vn', '-af', o.peak === false ? 'ebur128' : 'ebur128=peak=true', '-f', 'null', '-'], signal);
  const summary = log.slice(log.lastIndexOf('Summary:'));
  const value = (/** @type {RegExp} */ re) => { const v = re.exec(summary)?.[1]; return v == null || v === '-inf' ? -Infinity : Number(v); };
  /* silence measures -70 LUFS, the gate's floor */
  const lufs = value(/I:\s+(-?[\d.]+|-inf) LUFS/);
  return { lufs: lufs <= -70 ? -Infinity : lufs, peak: value(/Peak:\s+(-?[\d.]+|-inf) dBFS/) };
}

/**
 * The mix `from` (a WAV of the film's sound) at `lufs`, its true peaks under `peak`, encoded with `codec` into `to`:
 * measured, then one gain for the whole and a limiter at four times the rate for the peaks it lifts over the ceiling,
 * then measured as encoded; at most twice more when the limiter took off enough to miss the target, or a peak passed.
 * Silence is encoded as it is. `before` and `after` are as measured.
 * @param {string} from @param {string} to @param {string[]} codec ffmpeg's options for the sound (`-c:a aac -b:a 192k`)
 * @param {{ lufs: number, peak?: number, signal?: AbortSignal }} target
 * @returns {Promise<{ before: { lufs: number, peak: number }, after: { lufs: number, peak: number } }>}
 */
export async function toLoudness(from, to, codec, { lufs, peak = TRUE_PEAK, signal }) {
  const before = await loudnessOf(from, signal);
  const encode = (/** @type {string} */ af) => run(['-v', 'error', '-y', '-i', from, ...(af ? ['-af', af] : []), ...codec, '-ar', String(RATE), to], signal);
  if (!Number.isFinite(before.lufs)) { await encode(''); return { before, after: before }; }
  let gain = lufs - before.lufs;
  let ceiling = peak - HEADROOM;
  let after = before;
  for (let pass = 0; pass < 3; pass += 1) {
    await encode(`aresample=${RATE * OVERSAMPLE},volume=${gain.toFixed(2)}dB,alimiter=limit=${(10 ** (ceiling / 20)).toFixed(4)}:attack=3:release=60:level=false:asc=1:latency=1,aresample=${RATE}`);
    after = await loudnessOf(to, signal);
    if (Math.abs(after.lufs - lufs) <= LOUDNESS_SLACK && after.peak <= peak) break;
    gain += lufs - after.lufs;
    if (after.peak > peak) ceiling -= after.peak - peak + 0.1;
  }
  return { before, after };
}

/** A loudness as a line says it. @param {{ lufs: number, peak: number }} l */
export const loudnessText = (l) => `${Number.isFinite(l.lufs) ? l.lufs.toFixed(1) : '-inf'} LUFS · true peak ${Number.isFinite(l.peak) ? l.peak.toFixed(1) : '-inf'} dBTP`;

/**
 * ADuDir: the film's sound clips mixed into `file` with `codec`, brought to `loudness` LUFS when one is asked (the mix
 * kept as 32-bit float first: sounds added together pass full scale, and the limiter takes what would clip). Without a
 * target this is `mix` itself. Returns what toLoudness measured, or null.
 * @param {(clips: any[], duration: number, file: string, codec: string[], o: { signal?: AbortSignal }) => Promise<unknown>} mix shared.mjs `mix`
 * @param {any[]} clips @param {number} duration @param {string} file @param {string[]} codec
 * @param {{ loudness?: number | null, scratch: string, signal?: AbortSignal }} o `scratch`: where the float mix is kept meanwhile
 */
export async function mixAt(mix, clips, duration, file, codec, { loudness, scratch, signal }) {
  if (loudness == null) { await mix(clips, duration, file, codec, { signal }); return null; }
  const wav = `${scratch}${scratch.endsWith('.wav') ? '' : '.wav'}`;
  try {
    await mix(clips, duration, wav, ['-c:a', 'pcm_f32le'], { signal });
    return await toLoudness(wav, file, codec, { lufs: loudness, signal });
  } finally {
    rmSync(wav, { force: true });
  }
}

/**
 * What a loudness target did, as render's lines: the sound before and after, and whether it landed.
 * @param {number | null | undefined} lufs @param {Awaited<ReturnType<typeof toLoudness>> | null} loud @param {boolean} [silent]
 */
export function loudnessLines(lufs, loud, silent) {
  if (lufs == null || silent) return [];
  if (!loud) return [`! --loudness: the film has no sound to bring to ${lufs} LUFS`];
  if (!Number.isFinite(loud.before.lufs)) return [`! --loudness: the film's sound is silent, left as it is`];
  const landed = Math.abs(loud.after.lufs - lufs) <= LOUDNESS_SLACK && loud.after.peak <= TRUE_PEAK;
  return [`♪ sound at ${lufs} LUFS: ${loudnessText(loud.before)} → ${loudnessText(loud.after)}`,
    ...(landed ? [] : [`! the sound did not land on ${lufs} LUFS under ${TRUE_PEAK} dBTP: a stretch may be clipped or far louder than the rest; look at the mix`])];
}
