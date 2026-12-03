// @ts-check
/**
 * What Studio works out from media files, with ffmpeg and ffprobe: a video's poster, a frame at a moment (timeline
 * thumbnails), a sound's waveform, the loudness of a part of it, and any media's length and size. Each is cached in `.adudir-motion/cache/`, keyed by the
 * file's content and this derivation profile. Timestamp-only changes reuse the result; same-name replacements do not.
 *
 * ffmpeg runs a few at a time: a project opened with fifty clips must not start fifty decoders. The editor's sound of
 * each file (soundOf) is made a few at a time of its own, so a long recording's does not hold up the thumbnails.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { mkdir, open, readFile, realpath, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { readable } from './files.mjs';
import { TOOL_DIR } from './projects.mjs';
import { writeAtomic } from './atomic.mjs';
import { runMediaWork, runMediaTool, mediaSlots, checkMediaWork, isMediaAbort } from './adudir-media-tools.mjs';
import { positiveMovieClock } from '../../src/adudir-movie-clock.mjs';

export class MediaError extends Error {
  /** @param {string} message @param {number} status */
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

const SLOTS = mediaSlots(3), SOUND_SLOTS = mediaSlots(2);
/** @param {'ffmpeg'|'ffprobe'} name @param {string[]} args @param {import('./adudir-media-tools.mjs').MediaSlots} [slots] @param {boolean} [stderrOut]
 * @param {Parameters<typeof runMediaTool>[4]} [options] */
async function tool(name, args, slots = SLOTS, stderrOut = false, options) {
  try { return await runMediaTool(name, args, slots, stderrOut, options); }
  catch (error) {
    if (isMediaAbort(error)) throw error;
    const failure = /** @type {NodeJS.ErrnoException} */ (error);
    if (failure.code === 'ENOENT') throw new MediaError(`${name} is not installed (macOS: brew install ffmpeg · Debian/Ubuntu: sudo apt install ffmpeg · Windows: winget install ffmpeg)`, 501);
    throw new MediaError(error instanceof Error ? error.message : String(error));
  }
}

/** Content hashes are memoized only while the complete filesystem identity is unchanged. */
/** @type {Map<string, {stamp:string, key:string}>} */
const sourceHashes = new Map();
/** @param {import('node:fs').BigIntStats} info */
const stampOf = info => [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');

/** The source bytes identify all derivatives; no timestamp is accepted as the persistent cache key. */
export async function source(/** @type {string} */ root, /** @type {string} */ rel) {
  checkMediaWork();
  const abs = readable(root, rel);
  const canonical = await realpath(abs).catch(() => null);
  if (!canonical) throw new MediaError(`${rel} is not there`, 404);
  const handle = await open(canonical, 'r');
  try {
    const info = await handle.stat({ bigint: true }), stamp = stampOf(info);
    if (!info.isFile()) throw new MediaError(`${rel} is not there`, 404);
    const assertCurrent = async () => {
      checkMediaWork();
      const current = await stat(abs, { bigint: true }).catch(() => null);
      if (!current || stampOf(current) !== stamp || await realpath(readable(root, rel)).catch(() => null) !== canonical)
        throw new MediaError(`${rel} changed during media processing; retry with its current version`, 409);
      checkMediaWork();
    };
    let key = sourceHashes.get(canonical)?.stamp === stamp ? sourceHashes.get(canonical)?.key : undefined;
    if (!key) {
      const digest = createHash('sha256').update('adudir.derived/4\0'), buffer = Buffer.allocUnsafe(1 << 20);
      while (true) {
        checkMediaWork();
        const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
        if (!bytesRead) break;
        digest.update(buffer.subarray(0, bytesRead));
      }
      if (stampOf(await handle.stat({ bigint: true })) !== stamp) throw new MediaError(`${rel} changed while reading media`, 409);
      key = digest.digest('hex');
    }
    await assertCurrent();
    sourceHashes.delete(canonical); sourceHashes.set(canonical, { stamp, key });
    while (sourceHashes.size > 256) { const oldest = sourceHashes.keys().next().value; if (oldest === undefined) break; sourceHashes.delete(oldest); }
    return { abs, key, assertCurrent };
  } finally { await handle.close(); }
}

/** A preview request cannot hash a large video synchronously. Use only a digest already proved by `source()` and
 * invalidate it on the full filesystem identity, including ctime when size and mtime were restored. */
export function knownSourceContent(/** @type {string} */ root, /** @type {string} */ rel) {
  try {
    const abs = readable(root, rel), canonical = realpathSync.native(abs);
    const info = statSync(canonical, { bigint: true }), entry = sourceHashes.get(canonical);
    return info.isFile() && entry?.stamp === stampOf(info) ? { abs, key: entry.key, stamp: entry.stamp } : null;
  } catch { return null; }
}

/** A cache hit must carry a receipt for its actual bytes, not merely exist at the expected name. */
const cacheProof = (/** @type {Buffer} */ bytes, schema = 'adudir.derived-cache/1') =>
  `${schema}\n${createHash('sha256').update(bytes).digest('hex')}\n`;

/** A cached result: the file in `.adudir-motion/cache/<kind>/`, made by `make` (written whole, through a temporary name). */
async function cached(/** @type {string} */ root, /** @type {string} */ kind, /** @type {string} */ name, /** @type {() => Promise<Buffer>} */ make, /** @type {() => Promise<void>} */ assertCurrent) {
  const dir = join(root, TOOL_DIR, 'cache', kind);
  const file = join(dir, name);
  const receipt = `${file}.sha256`;
  checkMediaWork();
  if (existsSync(file)) {
    const [bytes, proof] = await Promise.all([readFile(file).catch(() => null), readFile(receipt, 'utf8').catch(() => null)]);
    if (bytes && proof === cacheProof(bytes)) { await assertCurrent(); return bytes; }
  }
  const bytes = await make();
  checkMediaWork();
  await mkdir(dir, { recursive: true });
  checkMediaWork();
  await assertCurrent();
  await writeAtomic(file, bytes);
  await writeAtomic(receipt, cacheProof(bytes));
  return bytes;
}

/**
 * Length and picture size of a media file: `{ duration (s), width, height, fps, audio, codec, pixfmt }`; a still has no
 * duration. The size is the picture as it is shown: a video turned a quarter (a phone's portrait video) has its sides
 * swapped. `codec` and `pixfmt` are its picture's (proxies.mjs tells heavy footage by them).
 * @param {string} root @param {string} rel @param {{fresh?:boolean,signal?:AbortSignal}} [options]
 */
export async function probe(root, rel, { fresh = false, signal = undefined } = {}) {
  return runMediaWork(async () => {
  const { abs, key, assertCurrent } = await source(root, rel);
  // v5 includes the playable end of sources whose ISO movie clock starts after zero.
  // ADuDir: replacement confirmation probes real bytes, not an mtime-based thumbnail cache.
  const make = async () => {
    const out = JSON.parse((await tool('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', abs], SLOTS, false)).toString());
    const video = out.streams?.find((/** @type {{ codec_type: string }} */ s) => s.codec_type === 'video');
    const audio = out.streams?.some((/** @type {{ codec_type: string }} */ s) => s.codec_type === 'audio');
    const [n, d] = String(video?.avg_frame_rate ?? '0/1').split('/').map(Number);
    const duration = positiveMovieClock(out)?.end ?? Number(out.format?.duration);
    const turn = Number(video?.side_data_list?.find((/** @type {{ rotation?: number }} */ s) => s.rotation != null)?.rotation ?? video?.tags?.rotate ?? 0);
    const quarter = Math.abs(Math.round(turn / 90)) % 2 === 1;
    return Buffer.from(JSON.stringify({
      ...(Number.isFinite(duration) && duration > 0 && !/image|png|mjpeg/.test(String(out.format?.format_name)) ? { duration } : {}),
      ...(video ? (quarter ? { width: video.height, height: video.width } : { width: video.width, height: video.height }) : {}),
      ...(d && n ? { fps: Math.round((n / d) * 100) / 100 } : {}),
      ...(video?.codec_name ? { codec: String(video.codec_name), pixfmt: String(video.pix_fmt ?? '') } : {}),
      ...(video ? { turn: Number.isFinite(turn) ? turn : 0, transfer: known(video.color_transfer), primaries: known(video.color_primaries), matrix: known(video.color_space) } : {}),
      audio: Boolean(audio),
    }));
  };
  const bytes = await (fresh ? make() : cached(root, 'probe', `${key}.5.json`, make, assertCurrent));
  await assertCurrent();
  return JSON.parse(bytes.toString());
  }, { signal, timeout: fresh ? 15000 : undefined, priority: 'interactive' });
}

/** A colour tag ffprobe says, or null for none (`unknown`, `reserved`). @param {unknown} v */
const known = (v) => (typeof v === 'string' && v && v !== 'unknown' && v !== 'reserved' ? v : null);

/** A video's poster: one frame a second in (or its first), 480 px wide, as JPEG. */
export async function poster(/** @type {string} */ root, /** @type {string} */ rel) {
  return runMediaWork(async () => {
  const { abs, key, assertCurrent } = await source(root, rel);
  return cached(root, 'posters', `${key}.jpg`, async () => {
    const grab = (/** @type {string} */ at) => tool('ffmpeg', ['-v', 'error', '-ss', at, '-i', abs, '-frames:v', '1', '-vf', 'scale=480:-2', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '4', '-']);
    const frame = await grab('1').catch(() => Buffer.alloc(0));
    return frame.length ? frame : grab('0');
  }, assertCurrent);
  });
}

/** The frame of a video at `ms`, `width` px wide (the timeline's thumbnails). */
export async function frame(/** @type {string} */ root, /** @type {string} */ rel, /** @type {number} */ ms, /** @type {number} */ width) {
  return runMediaWork(async () => {
  if (!(Number.isFinite(ms) && ms >= 0)) throw new MediaError('which moment?', 400);
  const w = Math.max(32, Math.min(640, Math.round(width / 2) * 2 || 160));
  const { abs, key, assertCurrent } = await source(root, rel);
  return cached(root, 'frames', `${key}-${Math.round(ms)}-${w}.jpg`, () => tool('ffmpeg', [
    '-v', 'error', '-ss', String(ms / 1000), '-i', abs, '-frames:v', '1', '-vf', `scale=${w}:-2`, '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '5', '-',
  ]), assertCurrent);
  }, { priority: 'interactive' });
}

/** Peaks per second of waveform: enough to see a word, few enough to send for an hour of sound. */
const PEAKS_PER_SECOND = 40;
const RATE = 8000;

/**
 * A sound's waveform (or a video's sound): `{ duration (s), peaks }`, `peaks` between 0 and 1, PEAKS_PER_SECOND of them
 * a second.
 * @param {string} root @param {string} rel
 */
export async function waveform(root, rel) {
  return runMediaWork(async () => {
  const { abs, key, assertCurrent } = await source(root, rel);
  const bytes = await cached(root, 'waves', `${key}.json`, async () => {
    /* upstream #447: the samples are counted as they come, never held whole (a 70-minute recording's passed 64 MB) */
    const peaks = peakCounter();
    await tool('ffmpeg', ['-v', 'error', '-i', abs, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], SLOTS, false, { stream: true, onStdout: peaks.add });
    return Buffer.from(JSON.stringify(peaks.done()));
  }, assertCurrent);
  return JSON.parse(bytes.toString());
  });
}

/**
 * Mono 16-bit samples at RATE, taken a piece at a time (`add`) → `{ duration (s), peaks }` (`done`): the loudest
 * sample of each 1/PEAKS_PER_SECOND s, between 0 and 1. A piece may end inside a sample: its byte waits for the next.
 * (Upstream #447.)
 */
export function peakCounter() {
  const per = RATE / PEAKS_PER_SECOND;
  /** @type {number[]} */
  const peaks = [];
  let max = 0, inWindow = 0, count = 0;
  /** @type {Buffer | null} */
  let half = null;
  const peak = () => peaks.push(Math.round((max / 32768) * 1000) / 1000);
  return {
    add: (/** @type {Buffer} */ piece) => {
      const bytes = half ? Buffer.concat([half, piece]) : piece;
      const n = bytes.length >> 1;
      half = bytes.length & 1 ? bytes.subarray(bytes.length - 1) : null;
      for (let i = 0; i < n; i++) {
        const v = Math.abs(bytes.readInt16LE(i * 2));
        if (v > max) max = v;
        if (++inWindow === per) { peak(); max = 0; inWindow = 0; }
      }
      count += n;
    },
    done: () => {
      if (inWindow) peak();
      return { duration: count / RATE, peaks };
    },
  };
}

/** Sound files small and compressed enough to be played as they are. */
const COMPACT = /\.(mp3|m4a|aac|ogg|oga|opus)$/i;
const COMPACT_BYTES = 16 << 20;
const SOUND_CACHE_SCHEMA = 'adudir.sound-cache/2';
/** @type {Map<string, Promise<string | null>>} copies being made, by where they go */
const makingSound = new Map();

/**
 * The sound of a media file as the editor plays it, small: a compressed sound file of up to COMPACT_BYTES is its
 * own; any other (a video, a WAV, a long recording) gets a copy of its sound in `.adudir-motion/cache/audio/`, AAC in .m4a:
 * time-aligned AAC with up to two channels can be copied. Other sound is encoded at 128 kb/s, stereo at most.
 * Made once per version of the file. Returns the path to play, or null when there is no sound. Exports mix the original files.
 * @param {string} root @param {string} rel
 */
export async function soundOf(root, rel) {
  return runMediaWork(async () => {
  const { abs, key, assertCurrent } = await source(root, rel);
  if (COMPACT.test(rel) && (await stat(abs)).size <= COMPACT_BYTES) { await assertCurrent(); return abs; }
  const out = join(root, TOOL_DIR, 'cache', 'audio', `${key}.m4a`);
  const receipt = `${out}.sha256`;
  if (existsSync(out)) {
    const [bytes, proof] = await Promise.all([readFile(out).catch(() => null), readFile(receipt, 'utf8').catch(() => null)]);
    if (bytes && proof === cacheProof(bytes, SOUND_CACHE_SCHEMA)) { await assertCurrent(); return out; }
  }
  let made = makingSound.get(out);
  if (!made) {
    made = (async () => {
      if (!(await probe(root, rel)).audio) { await assertCurrent(); return null; }
      const info = JSON.parse((await tool('ffprobe', ['-v', 'error', '-show_entries',
        'stream=codec_type,codec_name,channels,start_time:stream_disposition=attached_pic:format=start_time', '-of', 'json', abs])).toString());
      const streams = info.streams ?? [];
      const stream = streams.find(/** @param {{codec_type?: string}} item */ item => item.codec_type === 'audio') ?? {};
      const hasPicture = streams.some(/** @param {{codec_type?: string, disposition?: {attached_pic?: number}}} item */
        item => item.codec_type === 'video' && !item.disposition?.attached_pic);
      const channels = Number(stream.channels) || 2;
      // Video seeks use the movie clock, including an initial offset. Standalone sound starts at its own first sample.
      // Web Audio discards the timestamp on the first decoded sample, so a delayed track needs real leading silence.
      const offset = Number(stream.start_time ?? NaN) - (hasPicture ? 0 : Number(info.format?.start_time ?? NaN));
      const aligned = Number.isFinite(offset) && Math.abs(offset) < 0.001;
      const filter = aligned ? [] : ['-af', 'aresample=async=1:first_pts=0'];
      const inputClock = !aligned && hasPicture ? ['-copyts'] : [];
      const codec = aligned && stream.codec_name === 'aac' && channels <= 2
        ? ['-c:a', 'copy']
        : ['-c:a', 'aac', '-b:a', '128k', '-ac', String(Math.min(2, channels))];
      await mkdir(join(root, TOOL_DIR, 'cache', 'audio'), { recursive: true });
      const part = `${out}.${randomUUID()}.part`;
      try {
        await tool('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...inputClock, '-i', abs, '-map', '0:a:0', '-vn', '-sn', '-dn',
          ...filter, ...codec, '-f', 'mp4', part], SOUND_SLOTS);
        await assertCurrent();
        await rename(part, out);
        await writeAtomic(receipt, cacheProof(await readFile(out), SOUND_CACHE_SCHEMA));
      } catch (e) {
        await rm(part, { force: true });
        throw e;
      }
      return out;
    })().finally(() => makingSound.delete(out));
    makingSound.set(out, made);
  }
  const result = await made;
  await assertCurrent();
  return result;
  }, { priority: 'interactive' });
}

/**
 * The loudness of the part of a media file's sound from `from` to `to` (its own seconds; no `to`: to its end), as
 * EBU R128 measures it: `{ lufs, peak }`, the integrated loudness (LUFS) and the true peak (dBTP); `lufs` is null when
 * there is no sound in it. What the timeline's "Normalize loudness" sets a clip's volume by.
 * @param {string} root @param {string} rel @param {number} from @param {number} [to]
 * @returns {Promise<{ lufs: number | null, peak: number | null }>}
 */
export async function loudness(root, rel, from = 0, to) {
  return runMediaWork(async () => {
  if (!(Number.isFinite(from) && from >= 0) || (to != null && !(Number.isFinite(to) && to > from))) throw new MediaError('which part? from < to, in seconds', 400);
  const { abs, key, assertCurrent } = await source(root, rel);
  const span = `${Math.round(from * 1000)}-${to == null ? 'end' : Math.round(to * 1000)}`;
  const bytes = await cached(root, 'loudness', `${key}-${span}.json`, async () => {
    if (!(await probe(root, rel)).audio) return Buffer.from(JSON.stringify({ lufs: null, peak: null }));
    const part = ['-ss', String(from), ...(to == null ? [] : ['-t', String(to - from)])];
    const log = (await tool('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', ...part, '-i', abs, '-map', '0:a:0', '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], SLOTS, true)).toString();
    return Buffer.from(JSON.stringify(loudnessOf(log)));
  }, assertCurrent);
  return JSON.parse(bytes.toString());
  });
}

/**
 * ADuDir: where a video cuts from one shot to the next, in its own seconds and in order: the frames whose picture differs
 * from the one before by more than `threshold` (ffmpeg's scene score, 0–1; 0.3 finds hard cuts, not a moving camera),
 * on a small copy of the picture (decoding is the cost, not the comparison). Kept with the file's other derivatives.
 */
export async function shots(/** @type {string} */ root, /** @type {string} */ rel, threshold = 0.3) {
  return runMediaWork(async () => {
  if (!(Number.isFinite(threshold) && threshold >= 0.05 && threshold <= 0.95)) throw new MediaError('threshold: 0.05–0.95', 400);
  const { abs, key, assertCurrent } = await source(root, rel);
  const bytes = await cached(root, 'shots', `${key}-${Math.round(threshold * 100)}.1.json`, async () => {
    const facts = await probe(root, rel);
    if (!(Number(facts.width) > 0 && Number(facts.duration) > 0)) return Buffer.from(JSON.stringify({ cuts: [] }));
    const log = (await tool('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-i', abs, '-map', '0:v:0', '-an', '-sn', '-dn',
      '-vf', `scale=192:-2,select='gt(scene,${threshold})',showinfo`, '-f', 'null', '-'], SLOTS, true)).toString();
    return Buffer.from(JSON.stringify({ cuts: shotsOf(log, Number(facts.duration)) }));
  }, assertCurrent);
  return JSON.parse(bytes.toString());
  }, { priority: 'interactive' });
}

/**
 * ADuDir (阿杜-模板制作 11-13, F22 in the rough cut): where a file's sound has a voice, in its own seconds: the stretches
 * between ffmpeg's silences (−35 dB, at least 0.15 s: a pause between words, not only between sentences). The rough cut
 * reads these to see speech its transcript has no words for (a short phrase said twice is often written once). Kept
 * with the file's other derivatives.
 */
export async function voiced(/** @type {string} */ root, /** @type {string} */ rel) {
  return runMediaWork(async () => {
  const { abs, key, assertCurrent } = await source(root, rel);
  const bytes = await cached(root, 'voiced', `${key}.1.json`, async () => {
    const facts = await probe(root, rel);
    const duration = Number(facts.duration);
    if (!(duration > 0)) return Buffer.from(JSON.stringify({ duration: 0, sound: [] }));
    const log = (await tool('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-i', abs, '-map', '0:a:0', '-vn', '-sn', '-dn',
      '-af', 'silencedetect=noise=-35dB:d=0.15', '-f', 'null', '-'], SOUND_SLOTS, true)).toString();
    return Buffer.from(JSON.stringify({ duration, sound: voicedOf(log, duration) }));
  }, assertCurrent);
  return JSON.parse(bytes.toString());
  }, { priority: 'interactive' });
}

/** silencedetect's lines → the stretches between the silences (seconds, rounded to ms). @param {string} log */
export function voicedOf(log, duration = Infinity) {
  /** @type {[number, number][]} */ const silences = [];
  let open = null;
  for (const m of log.matchAll(/silence_(start|end):\s*(-?[\d.]+)/g)) {
    const t = Math.max(0, Number(m[2]));
    if (!Number.isFinite(t)) continue;
    if (m[1] === 'start') open = t;
    else if (open !== null) { silences.push([open, t]); open = null; }
  }
  if (open !== null && Number.isFinite(duration)) silences.push([open, duration]);
  const r = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
  /** @type {[number, number][]} */ const out = [];
  let at = 0;
  for (const [a, b] of silences.sort((x, y) => x[0] - y[0])) { if (a > at + 0.01) out.push([r(at), r(a)]); at = Math.max(at, b); }
  if (Number.isFinite(duration) && duration > at + 0.01) out.push([r(at), r(duration)]);
  return out.slice(0, 20000);
}

/** showinfo's lines → the cut times (seconds), in order, inside the video and at least `gap` apart. @param {string} log */
export function shotsOf(log, duration = Infinity, gap = 0.4) {
  const times = [...log.matchAll(/Parsed_showinfo[^\n]*?\bpts_time:\s*(-?[\d.]+)/g)].map(m => Number(m[1])).filter(t => Number.isFinite(t) && t > gap && t < duration - gap).sort((a, b) => a - b);
  /** @type {number[]} */ const cuts = [];
  for (const t of times) if (!cuts.length || t - cuts[cuts.length - 1] >= gap) cuts.push(Math.round(t * 1000) / 1000);
  return cuts;
}

/** ebur128's summary → `{ lufs, peak }`; silence (−70 LUFS, the gate) has no loudness. @param {string} log */
export function loudnessOf(log) {
  const summary = log.slice(log.lastIndexOf('Summary:'));
  const number = (/** @type {RegExp} */ re) => {
    const m = re.exec(summary);
    const v = m ? Number(m[1]) : NaN;
    return Number.isFinite(v) ? v : null;
  };
  const lufs = number(/\bI:\s+(-?[\d.]+|-inf) LUFS/);
  return { lufs: lufs != null && lufs > -70 ? lufs : null, peak: number(/\bPeak:\s+(-?[\d.]+|-inf) dBFS/) };
}
