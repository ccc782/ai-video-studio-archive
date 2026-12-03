// @ts-check
/**
 * Proxies: light copies of heavy footage for the preview to play, as editors make them (CapCut's, Premiere's). Footage
 * past 1080p, or in a form slow to decode (ProRes, HEVC, 10-bit…), from a NAS most of all, stutters when played and
 * scrubbed; its proxy is an H.264 copy `height` px on its short side, its picture only, with the same frames at the
 * same times (passthrough: none added or dropped) and a key frame every half second, so a scrub lands at once. Made in
 * the background, one at a time.
 *
 * ADuDir: kept in one store for every project (`proxyStore()`, in Studio's home), named by the footage's content and
 * how the proxy is made: a .motion opened again (a new workspace), or the same footage in another film, plays from the
 * proxy made before instead of making it again. The store is held under a size (PROXY_STORE_BYTES), the proxies used
 * longest ago given up first; `proxyStoreUsage` says what it holds, `clearProxyStore` empties it.
 *
 * Only the preview plays them (pages.mjs swaps a file for its proxy): the film's sound is mixed from the original, and
 * an export or a render reads the originals. Nothing in composition.html changes.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { readdir, rm, stat, utimes } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';
import { clipKind } from '../../src/film-doc.mjs';
import { artifactDigest } from '../../src/artifact-publication.mjs';
import { probe, source, knownSourceContent } from './derived.mjs';
import { writeAtomic } from './atomic.mjs';
import { studioHome } from './projects.mjs';
import { runMediaWork, runMediaTool, mediaSlots, checkMediaWork, isMediaAbort } from './adudir-media-tools.mjs';
import { escapeFilterPath, isHdr, transposeOf } from '../../src/adudir-layered-plan.mjs';
import { HLG_CHROME_SIZE, hlgChromeCube } from '../../src/adudir-hlg-chrome.mjs';
import { ffmpegAbilities } from '../../src/adudir-layered-render.mjs';

/** Changing how proxies are made makes new ones. 3 (ADuDir): HDR footage is converted to SDR as a layered render
    converts it (the preview browser shows HLG and PQ as they are coded, bright and grey). 4 (c5 11-12): HLG is tone-mapped as
    Chrome shows it (adudir-hlg-chrome.mjs, as a layered render now does), not VideoToolbox's (about 25 levels darker).
    5 preserves the source presentation origin when the picture-only proxy replaces the original. */
const VERSION = 5;
/** Decoded at full speed by every browser, 8-bit: light enough as it is, up to 1080p. */
const LIGHT_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1']);
const LIGHT_PIXFMTS = new Set(['yuv420p', 'yuvj420p']);
/** A key frame every half second. */
const GOP_S = 0.5;

/** ADuDir: where every project's proxies are kept. */
export function proxyStore() {
  const custom = process.env.ADUDIR_MOTION_PROXY_DIR;
  if (custom && isAbsolute(custom)) {
    const parent = dirname(custom);
    try {
      if (realpathSync(parent) === parent && lstatSync(join(parent, '.adudir-cache-owner')).isFile()) {
        const info = lstatSync(custom, { throwIfNoEntry: false });
        if (!info || (info.isDirectory() && realpathSync(custom) === custom)) return custom;
      }
    } catch { /* Removable disk or cache folder no longer available. */ }
  }
  return join(studioHome(), 'cache', 'proxies');
}
/** How much the store may hold: 20 GB (ADUDIR_PROXY_STORE_GB to change it, 1–2000). */
export const PROXY_STORE_BYTES = (() => {
  const gb = Number(process.env.ADUDIR_PROXY_STORE_GB);
  return Math.round((gb >= 1 && gb <= 2000 ? gb : 20) * 1024 ** 3);
})();
/** How HDR is converted on this computer (proxyPicture): a proxy made one way is not another's. */
const conversionOf = (/** @type {{ hardware: boolean, zscale: boolean }} */ can) => (can.hardware ? 'vt' : can.zscale ? 'zscale' : 'none');

/**
 * Whether footage is heavy to play: past 1080p (its long side over 1920 or its short over 1080), or not 8-bit H.264,
 * VP8/9 or AV1 4:2:0.
 * @param {{ width?: number, height?: number, codec?: string, pixfmt?: string, transfer?: string | null }} facts
 */
export function heavy(facts) {
  const w = Number(facts.width), h = Number(facts.height);
  if (!(w > 0 && h > 0) || !facts.codec) return false;
  return Math.max(w, h) > 1920 || Math.min(w, h) > 1080 || !LIGHT_CODECS.has(facts.codec) || !LIGHT_PIXFMTS.has(String(facts.pixfmt)) || isHdr(facts);
}

/**
 * The proxy's picture filters, as shown: turned upright and scaled to `size`, HDR (HLG, PQ) converted to SDR BT.709.
 * With VideoToolbox the conversion is VideoToolbox's (what a layered render and Apple's own export do); without it,
 * zscale's tone map when this FFmpeg has zscale; else the picture as coded (what the preview showed before).
 * @param {{ turn?: number, transfer?: string | null, primaries?: string | null, pixfmt?: string }} facts
 * @param {{ w: number, h: number }} size @param {{ hardware: boolean, zscale: boolean }} can
 * @returns {{ input: string[], vf: string, tags: string[] }}
 */
export function proxyPicture(facts, size, can) {
  const tags = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
  if (!isHdr(facts)) return { input: [], vf: `scale=${size.w}:${size.h}`, tags: [] };
  /* HLG (an iPhone's): as Chrome shows it — the preview, the browser's frames and a layered render alike */
  if (facts.transfer === 'arib-std-b67') {
    const lut = `lut3d=file='${escapeFilterPath(hlgLut())}':interp=tetrahedral`;
    if (can.hardware) {
      const turn = transposeOf(Number(facts.turn ?? 0), true);
      const down = /10|12/.test(String(facts.pixfmt ?? '')) ? 'p010le' : 'nv12';
      return { input: ['-display_rotation', '0', '-hwaccel', 'videotoolbox', '-hwaccel_output_format', 'videotoolbox_vld'],
        vf: [...turn, `scale_vt=w=${size.w}:h=${size.h}`, 'hwdownload', `format=${down}`, 'scale=in_color_matrix=bt2020:in_range=tv', 'format=gbrp16le', lut, 'scale=out_color_matrix=bt709:out_range=tv', 'format=yuv420p', SDR_FRAMES].join(','), tags };
    }
    return { input: [], vf: [`scale=${size.w}:${size.h}:in_color_matrix=bt2020:in_range=tv`, 'format=gbrp16le', lut, 'scale=out_color_matrix=bt709:out_range=tv', 'format=yuv420p', SDR_FRAMES].join(','), tags };
  }
  if (can.hardware) {
    const turn = transposeOf(Number(facts.turn ?? 0), true);
    const down = /10|12/.test(String(facts.pixfmt ?? '')) ? 'p010le' : 'nv12';
    /* the file's turn is done here (transpose_vt) and said to be none, or the proxy would carry it and be turned twice */
    return { input: ['-display_rotation', '0', '-hwaccel', 'videotoolbox', '-hwaccel_output_format', 'videotoolbox_vld'],
      vf: [...turn, `scale_vt=w=${size.w}:h=${size.h}:color_matrix=bt709:color_primaries=bt709:color_transfer=bt709`, 'hwdownload', `format=${down}`, 'format=yuv420p'].join(','), tags };
  }
  if (can.zscale) {
    return { input: [], vf: `scale=${size.w}:${size.h},zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p`, tags };
  }
  return { input: [], vf: `scale=${size.w}:${size.h}`, tags: [] };
}

/** The frames said to be what they now are (the decoded HLG's own tags would otherwise reach the file). */
const SDR_FRAMES = 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv';

/** The HLG LUT (hlgChromeCube), written once into the store. */
function hlgLut() {
  const file = join(proxyStore(), `hlg-chrome-${HLG_CHROME_SIZE}.cube`);
  if (!existsSync(file)) { mkdirSync(proxyStore(), { recursive: true }); const part = `${file}.${randomUUID()}.part`; writeFileSync(part, hlgChromeCube()); renameSync(part, file); }
  return file;
}

/** The proxy's size: `height` px on the short side (never larger than the footage), even, the shape kept. */
export function proxySize(/** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ height) {
  const k = Math.min(1, height / Math.min(w, h));
  const even = (/** @type {number} */ n) => Math.max(2, Math.round(n / 2) * 2);
  return { w: even(w * k), h: even(h * k) };
}

/**
 * Where `rel`'s proxy at `height` is kept: named by the proven content and recipe (VERSION, the height, how HDR is
 * converted here), in the store every project shares. The preview lookup never hashes a large source synchronously;
 * the normal proxy request first asks `probe` to establish its current content identity.
 */
function proxyFile(/** @type {string} */ root, /** @type {string} */ rel, /** @type {number} */ height) {
  const content = knownSourceContent(root, rel);
  if (!content) return null;
  const name = createHash('sha256').update(`${VERSION}\0${content.key}\0${height}\0${conversionOf(ffmpegAbilities())}`).digest('hex').slice(0, 24);
  return { abs: content.abs, key: content.key, stamp: content.stamp, out: join(proxyStore(), `${name}.mp4`) };
}

/** A damaged or half-published proxy is treated as missing and rebuilt by the next normal request. */
function proxyProof(/** @type {string} */ out) {
  try {
    const info = statSync(out, { bigint: true });
    const proof = JSON.parse(readFileSync(`${out}.proof.json`, 'utf8'));
    const stamp = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(':');
    return info.isFile() && proof.profile === 'adudir.proxy-cache/1' && proof.stamp === stamp &&
      proof.bytes === Number(info.size) && /^[a-f0-9]{64}$/.test(proof.sha256) ? proof : null;
  } catch { return null; }
}

/** The proxy of `rel` at `height`, when it is made; else null. */
export function readyProxy(/** @type {string} */ root, /** @type {string} */ rel, /** @type {number} */ height, hevcOnly = false) {
  try {
    const file = proxyFile(root, rel, height);
    if (!file) return null;
    const proof = proxyProof(file.out);
    if (!proof || (hevcOnly && proof.sourceCodec !== 'hevc')) return null;
    const current = knownSourceContent(root, rel);
    return current?.key === file.key && current.stamp === file.stamp ? file.out : null;
  } catch { return null; }
}

/** @typedef {{ state: 'waiting' | 'making' | 'ready' | 'failed', ratio?: number }} ProxyState */

let storeChecked = false;
/** Proxies asked for and not made yet, and what became of each (by its file). @type {Map<string, ProxyState>} */
const jobs = new Map();
const proxySlots = mediaSlots(1);

/**
 * What the preview needs for the project's videos `rels` at `height`: a proxy made for each heavy one (asked for when
 * it is not made yet). Returns the state of each heavy one; light footage is left out.
 * @param {string} root @param {string[]} rels @param {number} height
 * @param {{hevcOnly?:boolean}} [options] Windows compatibility pictures with optional proxies switched off.
 * @returns {Promise<Record<string, ProxyState>>}
 */
export async function ensureProxies(root, rels, height, { hevcOnly = false } = {}) {
  /** @type {Record<string, ProxyState>} */
  const states = {};
  /* the store held under its size once a launch too (it may have been made larger before) */
  if (!storeChecked) { storeChecked = true; void keepStoreUnder(PROXY_STORE_BYTES); }
  for (const rel of rels) {
    if (clipKind(rel) !== 'video') continue;
    let facts, probedSource;
    try {
      probedSource = await source(root, rel);
      facts = await probe(root, rel);
    } catch { continue; }
    if (!heavy(facts) || (hevcOnly && facts.codec !== 'hevc')) continue;
    let file;
    try { file = proxyFile(root, rel, height); } catch { continue; }
    // A source replaced between the two reads must not pair old video facts with new bytes.
    if (!file || file.key !== probedSource.key) continue;
    const { abs, key, stamp, out } = file;
    const stillCurrent = () => {
      const current = knownSourceContent(root, rel);
      return current?.key === key && current.stamp === stamp;
    };
    const proof = proxyProof(out);
    if (proof && stillCurrent()) {
      // A previously verified proxy already has the same picture and clock. Record the freshly probed source
      // codec in its receipt when necessary, without decoding and encoding the original again.
      if (hevcOnly && proof.sourceCodec !== facts.codec) {
        await writeAtomic(`${out}.proof.json`, JSON.stringify({ ...proof, sourceCodec: facts.codec })).catch(() => {});
        if (!stillCurrent() || proxyProof(out)?.sourceCodec !== 'hevc') continue;
      }
      states[rel] = { state: 'ready' }; used(out); continue;
    }
    /* asked for once; one that failed (footage ffmpeg cannot read) is said, not tried again and again */
    let job = jobs.get(out);
    if (!job) {
      const size = proxySize(Number(facts.width), Number(facts.height), height);
      const fps = Number(facts.fps) > 0 ? Number(facts.fps) : 30;
      const seconds = Number(facts.duration) > 0 ? Number(facts.duration) : 0;
      /** @type {ProxyState} */
      const fresh = { state: 'waiting' };
      jobs.set(out, fresh);
      job = fresh;
      // Start the owned task now so waiting jobs retain their own Studio's cancellation domain.
      const picture = proxyPicture(facts, size, ffmpegAbilities());
      void runMediaWork(() => make(abs, out, picture, fps, seconds, facts.codec, stillCurrent,
        () => { fresh.state = 'making'; fresh.ratio = 0; }, ratio => { fresh.ratio = ratio; }), { timeout: 600_000 })
        .then(() => { fresh.state = 'ready'; jobs.delete(out); used(out); void keepStoreUnder(PROXY_STORE_BYTES); }, error => {
          fresh.state = 'failed'; if (isMediaAbort(error) || error?.code === 'MEDIA_SOURCE_CHANGED') jobs.delete(out);
        });
    }
    states[rel] = { state: job.state, ...(job.state === 'making' ? { ratio: job.ratio ?? 0 } : {}) };
  }
  return states;
}

/** When each proxy was last asked for, kept as its proof's time (a proxy's own file is never touched: its proof names
 * its time). At most once a minute each. @type {Map<string, number>} */
const touched = new Map();
function used(/** @type {string} */ out) {
  const now = Date.now();
  if (now - (touched.get(out) ?? 0) < 60_000) return;
  touched.set(out, now);
  const at = new Date(now);
  void utimes(`${out}.proof.json`, at, at).catch(() => {});
}

/** The proxies in the store: each one's file, size and when it was last used. */
async function storeEntries() {
  const dir = proxyStore();
  const names = await readdir(dir).catch(() => /** @type {string[]} */ ([]));
  const entries = [];
  for (const name of names) {
    if (!/^[a-f0-9]{24}\.mp4$/.test(name)) continue;
    const out = join(dir, name);
    const [video, proof] = await Promise.all([stat(out).catch(() => null), stat(`${out}.proof.json`).catch(() => null)]);
    if (video?.isFile()) entries.push({ out, bytes: video.size + (proof?.size ?? 0), used: (proof ?? video).mtimeMs });
  }
  return { dir, names, entries };
}

/** What the store holds: `{ dir, files, bytes, limit }`. */
export async function proxyStoreUsage() {
  const { dir, entries } = await storeEntries();
  return { dir, files: entries.length, bytes: entries.reduce((sum, e) => sum + e.bytes, 0), limit: PROXY_STORE_BYTES };
}

/** A proxy being made (or about to be) is never given up. */
const busy = (/** @type {string} */ out) => jobs.has(out);

/** The proxies used longest ago given up until the store holds no more than `limit`; leftovers of a stopped making
 * (`.part.mp4` a day old) too. Returns how many were given up. */
let pruning = /** @type {Promise<number> | null} */ (null);
export function keepStoreUnder(/** @type {number} */ limit) {
  pruning ??= (async () => {
    const { dir, names, entries } = await storeEntries();
    const day = Date.now() - 86_400_000;
    for (const name of names) {
      if (!name.endsWith('.part.mp4')) continue;
      const info = await stat(join(dir, name)).catch(() => null);
      if (info && info.mtimeMs < day) await rm(join(dir, name), { force: true });
    }
    let total = entries.reduce((sum, e) => sum + e.bytes, 0), gone = 0;
    for (const e of entries.sort((a, b) => a.used - b.used)) {
      if (total <= limit) break;
      if (busy(e.out)) continue;
      await rm(`${e.out}.proof.json`, { force: true });
      await rm(e.out, { force: true });
      total -= e.bytes; gone++;
    }
    return gone;
  })().finally(() => { pruning = null; });
  return pruning;
}

/** Every proxy not being made given up (a preview playing one plays its footage instead). Returns how many. */
export async function clearProxyStore() {
  const { entries } = await storeEntries();
  let gone = 0;
  for (const e of entries) {
    if (busy(e.out)) continue;
    await rm(`${e.out}.proof.json`, { force: true });
    await rm(e.out, { force: true });
    gone++;
  }
  return gone;
}

/**
 * Make one proxy: through a hidden name, renamed once whole. ffmpeg turns a turned video upright (as it is shown),
 * which is the size asked for (with VideoToolbox, `picture` turns it).
 * @param {string} abs @param {string} out @param {{ input: string[], vf: string, tags: string[] }} picture @param {number} fps @param {number} seconds @param {string} sourceCodec
 * @param {()=>boolean} current @param {()=>void} started @param {(ratio: number) => void} progress
 */
async function make(abs, out, picture, fps, seconds, sourceCodec, current, started, progress) {
  const dir = dirname(out);
  if (dir !== proxyStore()) throw new Error('Preview cache location is unavailable');
  if (dir === process.env.ADUDIR_MOTION_PROXY_DIR) {
    try { mkdirSync(dir, { mode: 0o700 }); }
    catch (error) { if ((/** @type {NodeJS.ErrnoException} */ (error)).code !== 'EEXIST' || dir !== proxyStore()) throw error; }
  } else mkdirSync(dir, { recursive: true });
  const part = `${out}.${randomUUID()}.part.mp4`;
  const gop = String(Math.max(1, Math.round(fps * GOP_S)));
  let pending = '';
  try {
    await runMediaTool('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-copyts', ...picture.input, '-i', abs,
      '-map', '0:v:0', '-an', '-sn', '-dn', '-fps_mode', 'passthrough', '-vf', picture.vf,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-g', gop, '-keyint_min', gop, '-pix_fmt', 'yuv420p', ...picture.tags,
      /* 用户 11-13: a proxy is made while the person works: four of the machine's cores at most, at the lowest priority */
      '-threads', '4',
      '-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', part], proxySlots, false, { background: true, onStart: started, onStdout: bytes => {
        const lines = (pending + bytes.toString()).split('\n'); pending = lines.pop() ?? '';
        for (const line of lines) { const at = /^out_time_us=(\d+)$/.exec(line); if (at && seconds > 0) progress(Math.min(.99, Number(at[1]) / 1e6 / seconds)); }
      } });
    checkMediaWork();
    if (!current()) throw Object.assign(new Error('Source changed while making its proxy'), { code: 'MEDIA_SOURCE_CHANGED' });
    renameSync(part, out);
    const proof = await artifactDigest(out);
    checkMediaWork();
    if (!current()) throw Object.assign(new Error('Source changed while checking its proxy'), { code: 'MEDIA_SOURCE_CHANGED' });
    await writeAtomic(`${out}.proof.json`, JSON.stringify({ profile: 'adudir.proxy-cache/1',
      sha256: proof.sha256, bytes: proof.bytes, stamp: proof.identity, sourceCodec }));
  } finally { rmSync(part, { force: true }); }
}
