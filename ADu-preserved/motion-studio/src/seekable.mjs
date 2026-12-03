// Videos that seek fast, for a render. A render seeks each video to every frame, and a browser decodes from the key
// frame before the one asked: footage from cameras, phones and stock sites has one every 1 to 4 s, so each frame costs
// the decoding of up to a few hundred. Before rendering, such a video gets a copy with a key frame every quarter
// second, all but lossless, made once and kept in the project's cache; the render's pages are served the copy, and
// the sound is still mixed from the original.
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ffmpeg, movieStartOf, outDir } from './shared.mjs';
import { artifactDigest } from './artifact-publication.mjs';
import { listClosedCopy, listShownCopy, shownDimensions } from './adudir-video-display.mjs';
import { frameShape } from './adudir-frame-shape.mjs';

/** A key frame further apart than this is slow to seek to frame by frame. */
const SLOW_GOP_S = 0.5;
/** The copy's key frames: four a second. */
const COPY_GOP_S = 0.25;
/** A longer video is left as it is: copying it all could take longer than the render it would speed up. */
const MAX_SECONDS = 10 * 60;
/** Bigger than this is left as it is (H.264 stops at 4096 on a side in most decoders). */
const MAX_SIDE = 4096;
/** Changing how copies are made makes new ones (4: an alpha was not seen and its copy lost it; 5: a video the browser cannot decode is copied too;
    6: an HDR or 10-bit video's copy is 10-bit HEVC with its colours, not 8-bit H.264; an open-GOP HEVC is copied). */
const VERSION = 6;

/** A copy without a matching byte receipt is regenerated before it can enter a render. */
async function verifiedCopy(out, signal) {
  try {
    const proof = JSON.parse(readFileSync(`${out}.proof.json`, 'utf8'));
    if (proof.profile !== 'adudir.seek-cache/1' || !/^[a-f0-9]{64}$/.test(proof.sha256)) return false;
    const actual = await artifactDigest(out, signal);
    return proof.sha256 === actual.sha256 && proof.bytes === actual.bytes;
  } catch { return false; }
}

/** @param {string} file @returns {Promise<string>} */
const probe = (file, args) => new Promise((done, fail) => {
  execFile('ffprobe', ['-v', 'error', ...args, file], { maxBuffer: 16 << 20, windowsHide: true }, (error, stdout) => (error ? fail(error) : done(String(stdout))));
});

/** What ffprobe is asked of a video stream to tell whether it has an alpha (hasAlpha). */
const ALPHA_ENTRIES = 'pix_fmt,view_ids_available:stream_tags=alpha_mode';

/**
 * Whether a video stream (as ffprobe tells it, ALPHA_ENTRIES) has an alpha: in its pixel format (ProRes 4444, PNG,
 * QuickTime Animation…), beside its picture as a VP9's is (its `alpha_mode` tag), or as a second layer, as Apple's HEVC
 * with alpha has it, its pixel format plain yuv420p (ffprobe 7.1 and later list the layers). An older ffprobe ignores
 * the entry it does not know. ADuDir: an H.264 copy of such a video would lose its alpha.
 * @param {{ pix_fmt?: string, view_ids_available?: string, tags?: { alpha_mode?: string } }} stream
 */
export function hasAlpha(stream) {
  return /^(yuva|rgba|bgra|argb|abgr|gbrap|ya)/.test(String(stream.pix_fmt))
    || stream.tags?.alpha_mode === '1'
    || String(stream.view_ids_available ?? '').includes(',');
}

/**
 * What a copy of `file` would be made from: its first video stream, when it is one worth copying (8-bit 4:2:0, no
 * alpha, not too big or long, key frames far apart). Null when it is better left alone.
 * @param {string} file
 */
export async function slowSeeking(file) {
  let info;
  try {
    info = JSON.parse(await probe(file, ['-select_streams', 'v:0', '-show_entries', `stream=width,height,avg_frame_rate,${ALPHA_ENTRIES}:format=duration`, '-of', 'json']));
  } catch { return null; }
  const stream = info.streams?.[0];
  const seconds = Number(info.format?.duration);
  if (!stream || !['yuv420p', 'yuvj420p'].includes(String(stream.pix_fmt)) || hasAlpha(stream)) return null;
  if (!(seconds > 0) || seconds > MAX_SECONDS || stream.width > MAX_SIDE || stream.height > MAX_SIDE) return null;
  const [n, d] = String(stream.avg_frame_rate).split('/').map(Number);
  const fps = n > 0 && d > 0 ? n / d : 30;
  /* the key frames among the packets of its first 20 s (read, not decoded) */
  let keys = 0, span = 0;
  try {
    const lines = (await probe(file, ['-select_streams', 'v:0', '-read_intervals', '%+20', '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0'])).trim().split('\n');
    let first = null, last = null;
    for (const line of lines) {
      const [pts, flags] = line.split(',');
      const t = Number(pts);
      if (!Number.isFinite(t)) continue;
      first ??= t;
      last = t;
      if (flags?.startsWith('K')) keys++;
    }
    span = first == null || last == null ? 0 : last - first;
  } catch { return null; }
  if (keys === 0 || span <= 0) return null;
  return span / keys > SLOW_GOP_S ? { fps, seconds } : null;
}

/**
 * Whether an HEVC file has leading pictures that cannot be decoded from their key frame (RASL: an open GOP, as every
 * iPhone HEVC has, three before each CRA key frame). c5 11-12 (IMG_4129, IMG_4041): sought to one of them, Chromium starts
 * at the CRA, whose decode time is before it, drops the RASL frames and presents the CRA instead; the frame asked for
 * never comes (video_frame_not_presented) and the render stops. Its first 10 s's NAL headers are read (not decoded).
 * @param {string} file
 */
export function leadingPictures(file) {
  return new Promise((done) => {
    execFile('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'debug', '-t', '10', '-i', file, '-map', '0:v:0', '-c', 'copy', '-bsf:v', 'trace_headers', '-f', 'null', '-'],
      { maxBuffer: 256 << 20, windowsHide: true, timeout: 60_000 },
      (error, _stdout, stderr) => done(!error && /nal_unit_type +[0-9]+ = (8|9)\b/.test(String(stderr))));
  });
}

/** The colours of a video stream a copy keeps: HDR (HLG / PQ) or deeper than 8 bits is copied as 10-bit HEVC with them. @param {Record<string, any>} s */
export function deepColour(s) {
  const hdr = s.color_transfer === 'arib-std-b67' || s.color_transfer === 'smpte2084';
  const deep = hdr || /p1[0-6]|10le|12le/.test(String(s.pix_fmt));
  if (!deep) return null;
  const tag = (/** @type {unknown} */ v) => (typeof v === 'string' && v && v !== 'unknown' ? v : null);
  return { primaries: tag(s.color_primaries), transfer: tag(s.color_transfer), matrix: tag(s.color_space), range: s.color_range === 'pc' ? 'pc' : 'tv' };
}

/** @type {boolean | null} */
let videotoolboxHevc = null;
/** Whether this FFmpeg has VideoToolbox's HEVC encoder (closed GOPs, 10-bit, fast); else libx265. */
function hasVideotoolboxHevc() {
  if (videotoolboxHevc === null) {
    try { videotoolboxHevc = process.platform === 'darwin' && /hevc_videotoolbox/.test(String(execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }))); } catch { videotoolboxHevc = false; }
  }
  return videotoolboxHevc;
}

/** Every Chromium decodes these by itself, with its own decoders, on any machine: no need to ask it. */
export const decodedAnywhere = (/** @type {{ codec_name?: string, pix_fmt?: string }} */ s) =>
  (s.codec_name === 'h264' && ['yuv420p', 'yuvj420p'].includes(String(s.pix_fmt))) || ['vp8', 'vp9', 'av1'].includes(String(s.codec_name));

/**
 * What a render needs of a video: a copy because its browser does not decode it here (`unplayable`: ProRes in any
 * browser, HEVC without a chip for it, 10-bit H.264…, asked of the browser itself with `plays`; `alpha` when its picture
 * has one to keep), or because it seeks slowly (`slow`); null for neither. `w` and `h` are the copy's size, `scaled`
 * when that is smaller than the video's. ADuDir: software encoding only.
 * @param {string} file @param {{ plays?: (file: string) => Promise<boolean>, slow?: boolean }} [options]
 * @returns {Promise<{ why: 'unplayable' | 'slow' | 'open-gop', fps: number, w: number, h: number, alpha: boolean, scaled?: true } | null>}
 */
export async function copyNeed(file, { plays, slow = true } = {}) {
  let info;
  try {
    info = JSON.parse(await probe(file, ['-select_streams', 'v:0', '-show_entries', `stream=codec_name,width,height,avg_frame_rate,${ALPHA_ENTRIES},rotate:stream_side_data=rotation`, '-of', 'json']));
  } catch { return null; }
  const stream = info.streams?.[0];
  if (!stream) return null;
  /* c5 11-12 (竖拍原片被压扁): as shown, its rotation applied — FFmpeg turns the frames upright before `scale` */
  const { w, h } = shownDimensions(stream);
  if (plays && !decodedAnywhere(stream) && !(await plays(file))) {
    const [n, d] = String(stream.avg_frame_rate).split('/').map(Number);
    const need = { why: /** @type {const} */ ('unplayable'), fps: n > 0 && d > 0 ? n / d : 30, w, h, alpha: hasAlpha(stream) };
    /* too big to copy at its size: scaled down to fit, its sides even. The film draws a video scaled to its clip's box,
       which the original's size sets, so it is placed the same; left out, it would draw nothing at all */
    const fit = MAX_SIDE / Math.max(w, h);
    if (fit >= 1) return need;
    const even = (/** @type {number} */ side) => Math.max(2, Math.round((side * fit) / 2) * 2);
    return { ...need, w: even(w), h: even(h), scaled: /** @type {const} */ (true) };
  }
  if (w > MAX_SIDE || h > MAX_SIDE) return null;
  /* an open-GOP HEVC (every iPhone's): some frames never come when sought (leadingPictures), so it is always copied */
  if (stream.codec_name === 'hevc' && !hasAlpha(stream) && await leadingPictures(file)) {
    const [n, d] = String(stream.avg_frame_rate).split('/').map(Number);
    return { why: 'open-gop', fps: n > 0 && d > 0 ? n / d : 30, w, h, alpha: false };
  }
  const slowly = slow ? await slowSeeking(file) : null;
  return slowly ? { why: 'slow', fps: slowly.fps, w, h, alpha: false } : null;
}

/**
 * In a page: whether the browser shows the first frame of the video at `url`. One it does not decode (ProRes; HEVC
 * without a chip for it) fails at once, or loads it and shows nothing: a file it can read but not decode has no
 * picture, and a film drawn from it is black.
 * @param {string} url
 */
export const firstFrame = (url) => new Promise((done) => {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  const end = (/** @type {boolean} */ shown) => { clearTimeout(timer); video.removeAttribute('src'); video.load(); done(shown); };
  const timer = setTimeout(() => end(false), 10_000);
  video.addEventListener('loadeddata', () => end(video.videoWidth > 0), { once: true });
  video.addEventListener('error', () => end(false), { once: true });
  video.src = url;
});

/**
 * The copies `browser` needs of `files` to show them (seekableCopies, kept in `root`'s cache), each file asked of the
 * browser itself through a page that loads it from the site at `origin`, which serves `root`. It never fails: a video
 * that cannot be copied stays as it is, and is told to `failed`.
 * @param {import('playwright-core').Browser} browser @param {string} origin @param {string} root @param {string[]} files
 * @param {{ signal?: AbortSignal, slow?: boolean, failed?: (file: string) => void, cacheRoot?: string }} [options]
 */
export async function browserCopies(browser, origin, root, files, { signal, slow = false, failed, cacheRoot = root, sizes } = {}) {
  if (!files.length) return new Map();
  /** @type {Promise<import('playwright-core').Page> | null} */
  let tester = null;
  const plays = async (/** @type {string} */ file) => {
    tester ??= browser.newPage();
    const url = `${origin.replace(/\/$/, '')}/${relative(root, file).split(sep).map(encodeURIComponent).join('/')}`;
    return (await tester).evaluate(firstFrame, url).catch(() => false);
  };
  try {
    return await seekableCopies(files, cacheRoot, { signal, plays, slow, failed, sizes });
  } catch {
    return new Map();
  } finally {
    if (tester) await (await tester).close().catch(() => {});
  }
}

/**
 * The fast-seeking copy of each of `files` that needs one, made in `root`'s cache (or found there from before): a map
 * from a file to its copy. A file that is fine as it is, or whose copy fails, is not in it.
 * `plays`: whether the render's browser decodes a file (then one it does not gets a copy it plays); `slow`: whether
 * slow-seeking ones get a copy too; `failed`: told of a file whose copy could not be made.
 * @param {string[]} files @param {string} root
 * @param {{ signal?: AbortSignal, plays?: (file: string) => Promise<boolean>, slow?: boolean, failed?: (file: string) => void }} [options]
 */
/* ADuDir (EP41, c5): `sizes`, the size a large video is shown at (adudir-video-display.mjs copySize): its copy is made
   that size with a key frame at every frame, so each frame of the film decodes one small frame of it */
export async function seekableCopies(files, root, { signal, plays, slow = true, failed, sizes } = {}) {
  const copies = new Map();
  const dir = outDir(root, 'seek');
  /* two at a time: each one already keeps several cores busy */
  const queue = [...new Set(files)];
  const worker = async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      if (signal?.aborted) return;
      let source, digest;
      try { source = realpathSync.native(file); digest = await artifactDigest(source, signal); } catch { continue; }
      const current = () => {
        try {
          const info = statSync(source, { bigint: true });
          return realpathSync.native(file) === source && `${info.dev}:${info.ino}:${info.size}:${info.mtimeNs}:${info.ctimeNs}` === digest.identity;
        } catch { return false; }
      };
      if (!current() || signal?.aborted) continue;
      const shown = sizes?.get(file) ?? null;
      /* 对比窗口 #42: a copy for the picture (everyFrame false) keeps key frames a quarter second apart; both lanczos */
      const every = shown ? shown.everyFrame !== false : false;
      /* vfr-mid-frame 11-16: an uneven video's copy (a frame missing, or frames a quarter of a frame off the grid:
         adudir-frame-shape.mjs) has no B-frames. With them, a key frame after a gap is decoded earlier, relative to when
         it is shown, than the stream's first frame says (its pts minus dts is larger); the demuxer finds a key frame by
         its decode time shifted by that first delay, so a seek to the frame just before such a key frame lands on the
         key frame and skips it (Chromium showed 4.0667 for 4.0333, whatever the seek). Without B-frames every frame is
         decoded in the order it is shown. Its key says so, so a copy made before with them is made again; a video of
         even frames (nearly every phone's, their average rate a hair off the nominal one) is copied as before, and a
         copy with a key frame at every frame has no B-frames either way. Its shape is kept beside the copies, by its
         digest (<digest>.shape.json): an export does not read every video's packets again */
      /* seek-enc-timebase 11-16 (W0009): an uneven video's copy keeps its frames' own times too (its source's time
         base, see below) */
      const uneven = Boolean((await frameShape(file, { dir, name: digest.sha256.slice(0, 24) }))?.uneven);
      const noB = !(shown && every) && uneven;
      const movieStart = movieStartOf(file);
      const key = createHash('sha256').update(`${VERSION}\0${digest.sha256}${shown ? `\0shown:${shown.w}x${shown.h}:${every ? 'every-frame-key' : 'quarter-key'}:lanczos` : ''}${noB ? '\0no-b-frames' : ''}${uneven ? '\0source-timebase' : ''}${movieStart ? '\0movie-clock' : ''}`).digest('hex').slice(0, 24);
      const mp4 = join(dir, `${key}.mp4`), webm = join(dir, `${key}.webm`);
      const made = [mp4, webm].find((f) => existsSync(f));
      if (made && await verifiedCopy(made, signal)) { if (current()) { copies.set(file, made); if (shown) listShownCopy(dir, source, made, shown); else listClosedCopy(dir, source, made); } continue; }
      let need = await copyNeed(file, { plays, slow });
      if (shown) {
        /* shown smaller than it is: a copy that size, whether or not it needed one */
        let info = null;
        try { info = JSON.parse(await probe(file, ['-select_streams', 'v:0', '-show_entries', `stream=codec_name,width,height,avg_frame_rate,${ALPHA_ENTRIES}`, '-of', 'json'])).streams?.[0]; } catch { /* as it is */ }
        if (info) {
          const [n, d] = String(info.avg_frame_rate).split('/').map(Number);
          need = { why: 'shown', fps: n > 0 && d > 0 ? n / d : 30, w: shown.w, h: shown.h, alpha: hasAlpha(info), scaled: true, everyFrame: every };
        }
      }
      if (!need || !current() || signal?.aborted) continue;
      /* with an alpha to keep: VP9, which every Chromium decodes with its alpha; else H.264 */
      const out = need.alpha ? webm : mp4;
      const gop = /** @type {any} */ (need).everyFrame ? '1' : String(Math.max(1, Math.round(need.fps * COPY_GOP_S)));
      const part = `${out}.${randomUUID()}.part${need.alpha ? '.webm' : '.mp4'}`;
      /* the same frames at the same times (passthrough: no frame is added or dropped), the picture only; one the
         browser could not decode comes out in a form it plays, scaled down when it is too big to copy at its size */
      /* 对比窗口 #42: one made the size it is shown at is scaled with lanczos (the browser's one step frays hair and edges) */
      const size = need.scaled ? `scale=${need.w}:${need.h}:flags=${/** @type {any} */ (need).why === 'shown' ? 'lanczos' : 'bicubic'},` : '';
      /* c5 11-12: an HDR or 10-bit video's copy keeps its colours (the browser shows it as it shows the original: an HLG
         one tone-mapped, not read as 8-bit BT.709), as 10-bit HEVC in closed GOPs, its colour tags said */
      let colour = null;
      /* (not one the browser could not decode: an HEVC copy of it may not play either; that one stays 8-bit H.264) */
      if (!need.alpha && need.why !== 'unplayable') { try { colour = deepColour(JSON.parse(await probe(file, ['-select_streams', 'v:0', '-show_entries', 'stream=pix_fmt,color_transfer,color_primaries,color_space,color_range', '-of', 'json'])).streams?.[0] ?? {}); } catch { /* 8-bit */ } }
      const tags = colour ? [...(colour.primaries ? ['-color_primaries', colour.primaries] : []), ...(colour.transfer ? ['-color_trc', colour.transfer] : []),
        ...(colour.matrix ? ['-colorspace', colour.matrix] : []), '-color_range', colour.range] : [];
      const hevc = colour ? (hasVideotoolboxHevc()
        ? ['-vf', `${size}format=p010le`, '-c:v', 'hevc_videotoolbox', '-profile:v', 'main10', '-q:v', '70', '-g', gop, '-allow_sw', '1']
        : ['-vf', `${size}format=yuv420p10le`, '-c:v', 'libx265', '-preset', 'superfast', '-profile:v', 'main10', '-x265-params', `crf=14:open-gop=0:keyint=${gop}:min-keyint=${gop}:log-level=error`])
        : null;
      const run = ffmpeg([...(movieStart ? ['-copyts'] : []), '-i', file, '-map', '0:v:0', '-an', '-sn', '-dn', '-fps_mode', 'passthrough',
        ...(need.alpha
          ? ['-vf', `${size}format=yuva420p`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '16', '-g', gop, '-row-mt', '1', '-deadline', 'realtime', '-cpu-used', '8', '-auto-alt-ref', '0']
          : hevc ? [...hevc, '-tag:v', 'hvc1', ...tags]
          : ['-vf', `${size}format=yuv420p`, '-c:v', 'libx264', '-preset', 'superfast', '-crf', '16', '-g', gop, '-keyint_min', gop]),
        ...(noB && !need.alpha ? ['-bf', '0'] : []),
        /* seek-enc-timebase 11-16 (W0009, JAWN0110.MOV): `-fps_mode passthrough` keeps every frame, but the encoder's
           time base is one over the nominal frame rate unless told otherwise: each frame's time was rounded to the
           1/30 s grid, the copy up to half a frame off its original (0.0083 s at its end: the copy ended before it).
           The source's own time base keeps them as they are, whatever it is (1/600 for a phone's, 1/90000, 1001/30000
           steps: a fixed 1/600 would round those) */
        ...(uneven ? ['-enc_time_base', 'demux'] : []),
        part]);
      const stop = () => run.proc.kill('SIGKILL');
      signal?.addEventListener('abort', stop, { once: true });
      try {
        await run.done;
        if (!current() || signal?.aborted) throw new Error('source changed while making its seekable copy');
        renameSync(part, out);
        const proof = await artifactDigest(out, signal);
        if (!current() || signal?.aborted) throw new Error('source changed while checking its seekable copy');
        const receipt = `${out}.proof.json`, receiptPart = `${receipt}.${randomUUID()}.part`;
        try {
          writeFileSync(receiptPart, JSON.stringify({ profile: 'adudir.seek-cache/1', sha256: proof.sha256, bytes: proof.bytes }));
          renameSync(receiptPart, receipt);
        } finally { rmSync(receiptPart, { force: true }); }
        if (!current() || signal?.aborted) throw new Error('source changed while publishing its seekable copy');
        copies.set(file, out);
        /* ADuDir (EP41): one made the size it is shown at, listed for Studio's preview (adudir-video-display.mjs shownCopyOf) */
        if (/** @type {any} */ (need).why === 'shown') listShownCopy(dir, source, out, need);
        /* c5 11-12 P2: a full-size one is the preview's too (closedCopyOf) */
        else if (!need.scaled) listClosedCopy(dir, source, out);
      } catch {
        rmSync(part, { force: true });
        if (!signal?.aborted) failed?.(file);
      } finally {
        signal?.removeEventListener('abort', stop);
      }
    }
  };
  await Promise.all([worker(), worker()]);
  return copies;
}
