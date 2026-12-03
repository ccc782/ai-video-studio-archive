// film render: the deliverable. Frames are rendered in parallel page instances, averaged
// over the shutter for motion blur, encoded with tagged BT.709 color, and muxed with the mix of the film's sounds.
import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, totalmem, getPriority, setPriority } from 'node:os';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { clipKind, kindOf, readFilmFile } from './film-doc.mjs';
import { FilmPage, launch, RENDER_LAUNCH_ARGS, problemSummary, standingProblems } from './host.mjs';
import { browserCopies, seekableCopies } from './seekable.mjs';
import { ffmpeg, fileOf, filmSound, fmt, kill, mix, open, outDir, parseTarget, shown, UsageError, write } from './shared.mjs';
import { createArtifactPublication, inspectProcess, validateVideoArtifact } from './artifact-publication.mjs';
import { frameRate, frameAt, frameSeconds, sampleRate, sampleSeconds } from './frame-rate.mjs';
import { isLoudness, LOUDNESS_RANGE, loudnessLines, mixAt } from './loudness.mjs';
import { partsMixer } from './adudir-mix-parts.mjs';
import { CHUNK_SECONDS, chunksOf, ffmpegIdentity, openChunks, placeNames, settingsOf, signature } from './render-resume.mjs';
import { fileSha256, mixCache, shotCache, shotChunks } from './adudir-shot-cache.mjs';
import { codeDigest, gitCommit, PACKAGE_DIR } from './adudir-code-identity.mjs';
import { acquire as machineLease, holder } from './adudir-machine-queue.mjs';
/** a whole render's priority (nice): below a look's (0); only felt when the CPU is shared */
export const RENDER_NICE = 5;
import { saidSeconds } from './adudir-progress-events.mjs';
import { FILM_FILE } from './film-doc.mjs';
import { defaultFps } from './adudir-film-fps.mjs';
import { cueWarnings } from './adudir-cues-cli.mjs';
import { frameGrids } from './adudir-frame-grid.mjs';
import { footageIn, footageOf, HEAVY_FOOTAGE, stackFor, stackStep } from './adudir-sample-stack.mjs';
import { verifyLines, verifyRender } from './adudir-render-verify.mjs';
import { openShownSizeCache } from './adudir-shown-size-cache.mjs';
import { copyPlan, shownDimensions, shownSizes } from './adudir-video-display.mjs';
import { deliveryReport } from './adudir-delivery-report.mjs';
import { alphaCompositeFilter } from './alpha-composite.mjs';
import { cleanHint, diskOf, outOfSpace, renderBytes, roomFor } from './adudir-disk-space.mjs';
import { SRGB_TO_BT709 } from './adudir-bt709-curve.mjs';

/** The size a frame is written at: even on both sides (4:2:0, upstream #411). @param {number} n */
const evenSize = (n) => n - (n % 2);

const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const TAG_709 = ['-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0'];

/**
 * Output formats: picture codec, pixel format, sound codec. Transparency needs .webm or .mov. R8: x264 `veryfast` at
 * CRF 16 (was `medium`): a 60 fps render's encoders took two thirds of the machine; veryfast takes 30 % less CPU in all,
 * at the same CRF (Studio's exports choose their own encoder and quality: exports.mjs).
 */
const FORMATS = {
  '.mp4': { video: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', ...BT709], pix: 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', audio: ['-c:a', 'aac', '-b:a', '192k'], tag: TAG_709 },
  '.webm': { video: ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '20', '-row-mt', '1'], pix: 'format=yuva420p', audio: ['-c:a', 'libopus', '-b:a', '160k'], tag: [] },
  '.mov': { video: ['-c:v', 'prores_ks', '-profile:v', '4444', '-vendor', 'apl0'], pix: 'format=yuva444p10le', audio: ['-c:a', 'pcm_s16le'], tag: [] },
};

/** The memory (resident) of this process's children and theirs: its browsers and encoders. */
function descendantsBytes() {
  if (process.platform === 'win32') return 0;
  const r = spawnSync('ps', ['-A', '-o', 'pid=,ppid=,rss='], { encoding: 'utf8' });
  const kids = new Map();
  for (const l of String(r.stdout).split('\n')) { const [pid, ppid, rss] = l.trim().split(/\s+/).map(Number); if (pid) kids.set(pid, { ppid, rss }); }
  let total = 0;
  const todo = [process.pid];
  while (todo.length) { const p = todo.pop(); for (const [pid, k] of kids) if (k.ppid === p) { total += k.rss * 1024; todo.push(pid); } }
  return total;
}
const tick = (/** @type {string} */ what, /** @type {number} */ t0) => { if (process.env.ADUDIR_RENDER_SHOTS_DEBUG) console.error(`render: ${what} at ${((Date.now() - t0) / 1000).toFixed(2)} s`); };

export async function render(args, opts = {}) {
  /* ADuDir: footage by FFmpeg, pages by the browser as transparent layers (adudir-layered-render.mjs) */
  if (opts.layered) return (await import('./adudir-layered-render.mjs')).renderLayered(args, opts);
  const started = Date.now();
  const stopping = new AbortController();
  opts = { ...opts, signal: opts.signal ? AbortSignal.any([opts.signal, stopping.signal]) : stopping.signal };
  if (opts.signal.aborted) throw new Error('cancelled');
  /* ADuDir (C16 AD-17): progress events of an assistant's render (adudir-progress-events.mjs): stages as the host's */
  const ev = opts.events ?? null;
  if (ev) {
    const host = opts.onStage;
    opts = { ...opts, onStage: (/** @type {string} */ phase) => { host?.(phase); ev.emit('stage', { stage: phase }, STAGE_SAID[phase] ?? phase); } };
  }
  const { film: target, at, range } = parseTarget(args);
  /* ADuDir: the rate asked for, else the film's own (adudir-film-fps.mjs) */
  const rate = frameRate(opts.fps ?? await defaultFps(target));
  /* said when it starts, so a render at the wrong rate is seen at once (EP41 S1) */
  const rateSaid = `${rate.fps} fps (${opts.fps != null ? opts.fpsSaid ?? 'as asked' : 'the project\'s'})`;
  if (opts.loudness != null && !isLoudness(opts.loudness)) throw new UsageError(`--loudness is a target from ${LOUDNESS_RANGE[0]} to ${LOUDNESS_RANGE[1]} LUFS, e.g. --loudness=-14 for online video`);
  if (at != null) throw new UsageError(`render takes a range (for example ${at}-${at + 2}), not one time; for one frame use adu-motion look ${at}`);
  /* `root`: the folder to serve (a host rendering an edit kept elsewhere in a project serves the project). The videos
     the pages ask for are noted, and served as their fast-seeking copies once there are some (seekable.mjs). */
  const videos = new Set();
  /** @type {Map<string, string>} each file the pages asked for, as it was when first asked: what the chunks are drawn
   * from (render-resume.mjs). One asked for and not there (or refused: a link out of the folder) is '': the page draws
   * otherwise once it is */
  const used = new Map();
  const missed = (/** @type {string} */ file) => { if (!used.has(file)) used.set(file, ''); };
  /** @type {Map<string, string>} */
  let copies = new Map();
  const swap = (/** @type {string} */ file) => {
    if (clipKind(file) === 'video') videos.add(file);
    if (!used.has(file)) used.set(file, signature(file));
    /* ADuDir (track B): a preview render (studio/server/preview-cache.mjs) draws a video from what the preview plays
       (its proxy, its closed-GOP copy), so the render looks as the film drawn live does */
    return copies.get(file) ?? opts.swap?.(file) ?? null;
  };
  /* R8: the render's browsers draw unpaced (host.mjs RENDER_LAUNCH_ARGS) */
  const launching = { ...opts.launch, args: [...(opts.launch?.args ?? []), ...RENDER_LAUNCH_ARGS] };
  /* EP41 (incremental render): each file the pages ask for, and which page asked (adudir-shot-cache.mjs) */
  /** @type {[string, string | null][]} */
  const seenLog = [];
  /** @type {ReturnType<typeof shotCache> | null} */
  let shots = null;
  /** @type {(file: string, referer: string | null) => void} */
  let seenNow = (file, referer) => { seenLog.push([file, referer]); };
  const seen = (/** @type {string} */ file, /** @type {string | null} */ referer) => seenNow(file, referer);
  /* EP41 (c5): the machine's browsers, from its one queue (adudir-machine-queue.mjs): waits while others hold them */
  const machine = opts.check ? null : await machineLease({ label: `render ${basename(String(opts.out ?? target))}`, browsers: opts.preview ? 1 : Math.max(1, Number(opts.workers ?? defaultWorkers())),
    signal: opts.signal, say: (line) => { if (!opts.onProgress) console.error(`  ${line}`); opts.onWaiting?.(line); },
    onWait: ev ? ({ waitedMs, held }) => ev.emit('queued', { waitedMs, heldBy: held.map((l) => ({ label: l.label, pid: l.pid, browsers: l.browsers, started: l.started })) },
      `排队中，等${held.map((l) => `「${l.label}」（占 ${l.browsers} 路）`).join('、')}`) : undefined,
    /* ADuDir (c5 11-09): --wait-for-workers: all of them waited for this long, then what is free (no error) */
    waitMs: Math.max(0, Number(opts.waitForWorkers ?? 0) * 1000),
    /* c5 11-12: a preview render (studio/server/preview-cache.mjs) gives way: only into free room, never queued */
    noWait: Boolean(opts.preview),
    /* 总负责 11-13: a preview render is not heavy work (it gives way to it, render-worker.mjs) */
    kind: opts.preview ? 'preview' : 'render',
    /* 总指挥 11-15 (用户的「准备工程」等在一个标成 test、占 4 路的导出后面): who asked for it. A preview render is the
       editor's idle work: the lowest (background), one browser, and the memory one preview takes; an export says its
       own (the person's from the desktop, an assistant's otherwise: exports.mjs); a command, its environment's */
    ...(opts.preview ? { priority: 'background', perBrowser: 1.5 * 2 ** 30 } : opts.priority ? { priority: opts.priority } : {}) });
  /* 总负责 11-13 (对比窗口 #13): a whole render shares the machine with a look a little behind it — its browsers and encoders
     (started from here on) run at a lower priority, which only matters when the CPU is contended: alone it renders as
     fast; beside a look (normal priority) the look gets the CPU first */
  if (machine && !opts.preview) { try { if (getPriority() < RENDER_NICE) setPriority(RENDER_NICE); } catch { /* left as it is */ } }
  /** @type {ReturnType<typeof setInterval> | null} */
  let sampler = null;
  let probe;
  try { probe = await open(target, { ...(opts.root ? { root: opts.root } : {}), swap, missed, seen, signal: opts.signal, launch: launching }); }
  catch (e) { machine?.release(); throw e; }
  try {
  if (opts.signal.aborted) throw new Error('cancelled');
  const { entry, dir, name, site, browser, isFilm, root } = probe;
  /* ADuDir (EP41 P1): a cue in doubt (its line rewritten) or lost is said before the film is drawn with it */
  if (isFilm) for (const w of cueWarnings(opts.root && !existsSync(join(dir, 'cues.json')) ? opts.root : dir)) console.error(`adu-motion render: ${w}`);
  tick('page open', started);
  const meta = probe.film.meta;
  /* EP41 (incremental render): where every clip is on the film (a page holding a film, the subtitles' burn page, says
     its film's), and its dissolves */
  const placed = await probe.film.page.evaluate(() => ({ spans: window.__filmSpans?.() ?? null, dissolves: window.__filmDissolves?.() ?? [] }))
    .catch(() => ({ spans: null, dissolves: [] }));
  /* EP41 (c5): how big each video is shown in the stretch drawn, for copies of that size (adudir-video-display.mjs
     copyPlan): a large one's to decode fast, not when the frames are to be as before (--frame-quality 95); 对比窗口 #42:
     one shown two times smaller or more, for its picture (lanczos, not the browser's one-step scaling), always */
  /** @type {Map<string, { w: number, h: number, everyFrame: boolean }>} */
  const shownAt = new Map();
  const asBefore = Number(opts.frameQuality ?? 90) >= 95;
  /* 对比窗口 #42: the idle whole-film preview (studio/server/preview-cache.mjs): no copies but these, for the picture,
     made before the person exports, so the preview plays them too (preview-sources.mjs shownCopyOf) */
  const onlyShown = opts.seekable === 'shown';
  if (opts.seekable !== false) {
    try {
      const [lo, hi] = range ? [range[0], Math.min(range[1], meta.duration ?? Infinity)] : [0, meta.duration ?? 0];
      const spans = footageOf(root, entry, (page, src) => fileOf(root, page, src)).filter(([a, b]) => a < hi && b > lo);
      const moments = spans.flatMap(([a, b]) => { const x = Math.max(a, lo), y = Math.min(b, hi); return Number.isFinite(x) && Number.isFinite(y) ? [x + 0.1, (x + y) / 2, y - 0.1].filter((t) => t > x && t < y) : []; });
      if (moments.length) {
        /* the idle preview's (seekable 'shown') measured at the film's own size, so an export finds the same copy */
        const measuring = Date.now();
        /* B261121-17: the moments measured before for this film as it lays out now (adudir-shown-size-cache.mjs) */
        let cache = null;
        if (process.env.ADUDIR_SHOWN_SIZE_CACHE !== '0') { try { cache = openShownSizeCache(root, { filmFile: entry.endsWith('.html') && !entry.includes('/') ? entry : undefined }); } catch { cache = null; } }
        const known = cache ? moments.filter((t) => cache.get(t)).length : 0;
        const sizes = await shownSizes(probe.film.page, (t) => probe.film.seek(t, { layoutOnly: true, timeoutMs: 15_000 }), moments, onlyShown ? 1 : opts.scale ?? 1, { cache });
        cache?.save();
        tick(`shown sizes (${moments.length} moments${known ? `, ${known} known from before` : ''}, ${sizes.size} videos)`, measuring);
        for (const [path, shown] of sizes) {
          const file = join(root, ...path.split('/').filter(Boolean));
          /* ADuDir: as it is shown, its rotation applied (shownDimensions): FFmpeg turns the frames before scaling them */
          const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:stream_tags=rotate', '-of', 'json', file], { encoding: 'utf8' });
          let stream = {};
          try { stream = JSON.parse(String(r.stdout)).streams?.[0] ?? {}; } catch { /* none */ }
          const { w, h } = shownDimensions(stream);
          const plan = copyPlan(shown, w, h);
          if (plan && !(plan.everyFrame && (asBefore || onlyShown))) shownAt.set(file, plan);
        }
      }
    } catch { /* copies as before */ }
  }
  await probe.film.close();

  const fps = rate.fps;
  /* a page without a duration has no end: it is rendered by a range */
  const end = meta.duration ?? Infinity;
  if (!range && meta.duration == null) throw new UsageError('this page has no duration, so it has no end: give a range to render, e.g. adu-motion render 0-6');
  const [from, to] = range ? [range[0], Math.min(range[1], end)] : [0, end];
  const f0 = frameAt(from, rate);
  const f1 = frameAt(to, rate);
  const total = f1 - f0;
  if (total <= 0) throw new UsageError(`nothing to render between ${fmt(from)} and ${fmt(to)}${meta.duration != null ? `: the film is ${fmt(meta.duration)} long` : ''}`);
  if (range && range[1] > end) console.error(`adu-motion render: ${fmt(range[0])}-${fmt(range[1])} runs past the film's end (${fmt(meta.duration)}): rendered to there`);
  const scale = opts.scale ?? (opts['4k'] ? 3840 / meta.width : 1);
  const samples = Math.max(1, Number(opts.samples ?? (opts.blur ? 8 : 1)));
  const shutter = Number(opts.shutter ?? 0.5);
  const alpha = !!opts.alpha;
  /* EP41 (c5): the frames' JPEG quality: 90 (each frame a little less for the browser to make and send, and for ffmpeg
     to read; no eye tells it from 95), 95 as before, the same frame for frame (--frame-quality 95) */
  const frameQuality = Math.max(1, Math.min(100, Math.round(Number(opts.frameQuality ?? 90))));
  /* EP41 report P0: a film of this stretch checked: each cut against its moment drawn afresh (as look draws it, in the
     page the film was drawn from: the subtitles' burn page too), black flashes, decoding, loudness
     (adudir-render-verify.mjs) */
  const verifyStretch = async (/** @type {string} */ film, /** @type {boolean} */ sound, /** @type {boolean | null} */ curve) => {
    opts.onStage?.('verifying');
    if (!opts.onProgress) console.error('  verifying: every cut against its moment drawn afresh, black flashes, decoding, loudness…');
    const look = await FilmPage.open(browser, site.url, entry, { scale, transparent: alpha });
    let verified;
    try {
      /* the film's clips and dissolves (a page holding a film, the subtitles' burn page, says its film's) */
      const { clips, dissolves } = await look.page.evaluate(() => ({ clips: window.__filmCuts?.() ?? [], dissolves: window.__filmDissolves?.() ?? [] }))
        .catch(() => ({ clips: [], dissolves: [] }));
      verified = await verifyRender({ out: film, film: look, clips: clips ?? [], dissolves: dissolves ?? [], f0, f1, rate, loudness: opts.loudness ?? null, hasSound: sound, signal: opts.signal, alpha, curve });
    } finally { await look.close(); }
    return { ok: verified.usable, verified, lines: verifyLines(verified, shown(`${film}.verify.json`)) };
  };
  /* EP41 (--check <film>): draw nothing; a film made before, of this stretch, checked as --verify checks a new one */
  if (opts.check) {
    const film = resolve(opts.check);
    if (!existsSync(film)) throw new UsageError(`--check: ${film} is not there`);
    const sound = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', film], { encoding: 'utf8' }).stdout.trim() !== '';
    /* a film made before (with BT.709's curve or, before 11-16, without): compared to the nearer */
    return { out: film, ...(await verifyStretch(film, sound, null)) };
  }
  /* R8: a blurred frame's moments drawn n at a time in one page, averaged by the compositor (adudir-sample-stack.mjs) */
  const stack = stackFor(samples, { alpha, most: opts.stack ?? 4 });
  /* the whole film is the person's, beside composition.html; a stretch rendered to check something stays in the tool's folder */
  const out = resolve(opts.out ?? (range
    ? join(outDir(dir, 'render'), `${name}-${from}-${to}${alpha ? '.webm' : '.mp4'}`)
    : join(dir, `${name}${alpha ? '.webm' : '.mp4'}`)));
  mkdirSync(dirname(out), { recursive: true });
  /* EP41 F21: a film already there is said before anything is drawn (it was said after the last frame, and the chunks
     went with it); --overwrite replaces it once the new one is whole */
  if (!opts.check && !opts.overwrite && existsSync(out)) throw new UsageError(`${shown(out)} is there already: give another --out, or --overwrite to replace it once the new film is made`);
  const container = FORMATS[extname(out).toLowerCase()];
  if (!container) throw new UsageError(`can't write ${extname(out)}: use .mp4, .webm or .mov`);
  /* a host may encode the container its own way (Studio's export: another codec, a quality, a frame around the film) */
  const format = { ...container, ...opts.format };
  if (alpha && extname(out).toLowerCase() === '.mp4') throw new UsageError('mp4 has no transparency: write .webm or .mov with --alpha');
  // ADuDir: FFmpeg stream-copy drops HEVC auxiliary-layer SPS/PPS from hvcC (even a one-part concat).
  // Encode alpha HEVC once, including its premixed audio, and publish the completed MOV byte-for-byte.
  const singlePass = alpha && extname(out).toLowerCase() === '.mov' && format.video.includes('hevc_videotoolbox') && format.video.includes('-alpha_quality');
  let workers = singlePass ? 1 : Math.max(1, Math.min(Number(opts.workers ?? defaultWorkers()), total, machine?.browsers ?? Infinity));
  if (machine) workers = machine.resize(workers);
  /* ADuDir (c5 11-09): the browsers this render would draw with (what it took may be fewer: others held the rest); it
     takes more as they are let go, while it draws */
  let target = singlePass ? 1 : Math.max(workers, Math.min(Number(opts.workers ?? defaultWorkers()), total, machine?.room() ?? Infinity));
  /* a render's videos play, and one of more than a moment seeks fast (a film's video clips load only when their time
     comes, so they are read from composition.html; a page's own videos are the ones it asked for). A video this
     browser cannot decode (ProRes, HEVC without a chip for it, 10-bit H.264) gets a copy it plays, else it is drawn
     black: */
  if (onlyShown && shownAt.size) {
    copies = await seekableCopies([...shownAt.keys()], opts.root ?? opts.projectRoot ?? dir, { signal: opts.signal, slow: false, sizes: shownAt }).catch(() => new Map());
  } else if (opts.seekable !== false && !onlyShown) {
    if (isFilm) {
      try {
        const doc = readFilmFile(readFileSync(join(root, entry), 'utf8')).doc;
        /* ADuDir: only the videos that play in the stretch drawn (a 10 s part of a film of fifty videos copies none it
           does not show); one whose place or end is not written (placed after the one before it) is taken */
        const plays = (clip) => {
          if (typeof clip.at !== 'number') return true;
          const at = clip.at, t = clip.time, speed = Number(clip.speed) > 0 ? Number(clip.speed) : 1;
          const length = Array.isArray(t) && t.length === 2 && t.every(Number.isFinite) ? (t[1] - t[0]) / speed : Infinity;
          return !(at >= to + 1) && !(at + length <= from - 1);
        };
        for (const track of doc?.tracks ?? []) for (const clip of track.clips) if (kindOf(clip) === 'video' && plays(clip)) videos.add(fileOf(root, entry, clip.src));
      } catch { /* the pages ask for what they need */ }
    }
    /* only ever faster: a copy that could not be made leaves its video as it is */
    if (videos.size) {
      const unplayable = [];
      /* ADuDir: kept with the project's (`root`), not in a folder made for this render (--subtitles draws a page made
         again each time and taken away after: its copies were made again every render, minutes of x264 for 10 s) */
      copies = await browserCopies(browser, site.url, root, [...videos], { signal: opts.signal, slow: total >= fps * 2, cacheRoot: opts.root ?? opts.projectRoot ?? dir, failed: (file) => unplayable.push(file), sizes: shownAt }).catch(() => new Map());
      for (const file of unplayable) console.error(`adu-motion render: could not make a copy of ${basename(file)} that this browser plays: it may be drawn black`);
    }
  }

  tick('copies', started);
  /* R8: each video's frames, so a seek inside the frame it shows is not made again (host.mjs SEEK_INSIDE_FRAME) */
  const grids = await frameGrids(videos, root, (file) => copies.get(file) ?? opts.swap?.(file) ?? file, { signal: opts.signal }).catch(() => ({}));

  /* the film in chunks, kept when the render stops (render-resume.mjs): the next render of the same thing (`out`, or a
     host's `resume.key`) with the same settings, from files as they were, draws only the chunks not there. A render
     whose sound is inside its one part (single-pass HEVC alpha) draws in a folder of its own, never resumed */
  const store = openChunks(opts.resume?.dir ?? outDir(dir, 'render'), outDir(dir, 'render'), opts.resume?.key ?? out, extname(out), {
    places: { here: dir, root }, resume: !singlePass && opts.resume !== false });
  const work = store.folder;
  /* EP41 (incremental render): the film's clips as its chunks are known by: what each is (its attributes but its place),
     its track and order, where it is; a film's from its composition (the burn page's, its film's) */
  const filmFile = isFilm ? join(root, decodeURI(entry)) : opts.burned ? join(root, FILM_FILE) : null;
  const filmEntry = filmFile ? relative(root, filmFile).split(sep).join('/') : null;
  /** @type {{ at: number, end: number, file: string | null, page: boolean, what: unknown }[] | null} */
  let onFilm = null;
  try {
    if (filmFile && placed.spans) {
      const doc = readFilmFile(readFileSync(filmFile, 'utf8')).doc;
      /** @type {Map<string, { track: number, hidden: boolean, clip: any, attrs: unknown }>} */
      const byId = new Map();
      (doc?.tracks ?? []).forEach((track, i) => track.clips.forEach((clip) => byId.set(clip.id, { track: i, hidden: !!track.hidden || !!clip.hidden, clip, attrs: track.attrs ?? null })));
      onFilm = [];
      placed.spans.forEach((/** @type {any} */ sp, order) => {
        const known = byId.get(sp.id);
        if (!known || known.hidden || kindOf(known.clip) === 'sound') return;
        const { at: _at, id: _id, ...what } = known.clip;
        /* a dissolve shows the clip leaving and the one coming at once: each for the dissolve's length */
        const into = (placed.dissolves ?? []).find((/** @type {any} */ d) => d.to === sp.id), out = (placed.dissolves ?? []).find((/** @type {any} */ d) => d.from === sp.id);
        onFilm?.push({ at: Math.min(sp.at, into?.start ?? sp.at), end: Math.max(sp.end, out?.end ?? sp.end), file: fileOf(root, /** @type {string} */ (filmEntry), known.clip.src),
          page: kindOf(known.clip) === 'page', what: { ...what, track: known.track, trackAttrs: known.attrs, order } });
      });
    }
  } catch { onFilm = null; }
  /* chunks start at the film's cuts, so a shot moved whole is cut as it was (adudir-shot-cache.mjs shotChunks) */
  const second = Math.max(1, Math.round(fps));
  const chunkSize = Math.min(CHUNK_SECONDS * second, Math.max(second, Math.ceil(total / 16 / second) * second));
  const cutAt = onFilm ? onFilm.map((c) => Math.ceil((c.at - 1e-6) * rate.numerator / rate.denominator - 1e-9)) : [];
  const chunks = singlePass ? [{ a: f0, b: f1 }] : onFilm ? shotChunks(f0, f1, fps, cutAt, chunkSize) : chunksOf(f0, f1, fps);
  const still = alpha ? 'png' : 'jpeg';
  const names = placeNames({ here: dir, root });
  const settings = settingsOf({ entry: names.name(join(root, decodeURI(entry))), isFilm, frames: [f0, f1], fps: rate.ffmpeg, scale, samples, shutter, alpha, still, ...(still === 'jpeg' ? { frameQuality } : {}),
    duration: Number.isFinite(end) ? end : null, size: { w: meta.width, h: meta.height }, outputSize: opts.outputSize ?? null, ext: extname(out).toLowerCase(),
    format, browser: browser.version(), ffmpeg: ffmpegIdentity(), ...(stack > 1 ? { stack } : {}),
    /* a video drawn from its playable copy draws otherwise than one the browser could not play */
    copies: [...copies.keys()].map((file) => names.name(file)).sort() });
  store.start(settings);
  /* R8: where heavy footage plays a chunk is drawn a moment a capture (each copy would decode its own videos);
     elsewhere `stack` moments a page */
  let footage = [];
  if (stack > 1) {
    footage = footageOf(root, entry, (page, src) => fileOf(root, page, src));
  }
  for (const c of chunks) c.stack = stack > 1 && footageIn(footage, frameSeconds(c.a, rate), frameSeconds(c.b, rate), frameSeconds(1, rate)) <= HEAVY_FOOTAGE ? stack : 1;
  if (!singlePass && chunks.some((c) => c.stack > 1)) {
    if (opts.workers == null) workers = Math.max(1, Math.min(defaultWorkers(undefined, undefined, { gb: STACKED_GB }), total, workers));
    if (opts.workers == null) target = Math.max(workers, Math.min(target, defaultWorkers(undefined, undefined, { gb: STACKED_GB })));
    /* the machine holds these browsers with the memory a page of stacked films takes */
    if (machine) workers = machine.resize(workers, STACKED_GB * 2 ** 30);
  }
  /* EP41 (incremental render): the project's shot cache; a chunk whose key is kept there is joined as it is */
  if (!singlePass && opts.shots !== false) {
    try {
      shots = shotCache(opts.shotsDir ?? outDir(root, 'shots'), root, extname(out).toLowerCase());
      const origin = site.url, fileAt = (/** @type {string} */ path) => join(root, ...path.split('/').filter(Boolean));
      seenNow = (file, referer) => shots?.seen(file, referer, origin, fileAt);
      for (const [file, referer] of seenLog) seenNow(file, referer);
    } catch { shots = null; }
  }
  const globalKey = (() => {
    try {
      const g = JSON.parse(settings);
      delete g.frames; delete g.entry; delete g.duration;
      /* a page drawn as the film (not a composition, not the CLI's burn page): all it takes is in every chunk */
      const whole = filmFile ? null : { page: entry };
      return { ...g, code: codeDigest(), whole, subtitleStyle: opts.burnSubtitles ? { style: opts.burnSubtitles.style, size: opts.outputSize ?? null, box: opts.burnSubtitles.box ?? null, frame: opts.burnSubtitles.frame ?? null, fill: opts.burnSubtitles.fill ?? null } : null,
        burned: !!opts.burned && !opts.burnSubtitles };
    } catch { return null; }
  })();
  /** @param {{ a: number, b: number, stack?: number }} c */
  const keyOf = (c) => {
    if (!shots || !globalKey) return null;
    /* the CLI's burn page knows the cues it draws; another page holding the film (an export's) is all one */
    if (globalKey.burned) return null;
    const ta = frameSeconds(c.a, rate), tb = frameSeconds(c.b, rate);
    const inWindow = onFilm ?? [{ at: 0, end: Infinity, file: join(root, decodeURI(entry)), page: true, what: { whole: true } }];
    /* the clips its frames show: a clip shows on a frame whose time is inside it (to a microsecond, timeline.mjs showsAt),
       and a blurred frame's moments stay inside the clips that frame shows (F16): none from the frames either side */
    const last = frameSeconds(c.b - 1, rate);
    const clips = inWindow.filter((x) => x.at - 1e-6 <= last && x.end - 1e-6 > ta).map((x) => ({ file: x.file, page: x.page, what: x.what, from: ta - x.at, to: tb - x.at }));
    const shift = (/** @type {any} */ v) => JSON.parse(JSON.stringify(v, (k, val) => (k === 'startMs' && typeof val === 'number' ? Math.round(val - ta * 1000) : val)));
    const subtitles = opts.burnSubtitles ? shift(opts.burnSubtitles.cues.filter((/** @type {any} */ q) => q.startMs / 1000 <= last + 1e-6 && (q.startMs + q.durMs) / 1000 > ta)) : null;
    const dissolves = (placed.dissolves ?? []).filter((/** @type {any} */ d) => d.start <= last + 1e-6 && d.end > ta)
      .map((/** @type {any} */ d) => ({ ...d, start: Math.round((d.start - ta) * 1e6), end: Math.round((d.end - ta) * 1e6) }));
    return shots.key({ global: { ...globalKey, stack: c.stack ?? 1, dissolves }, clips, subtitles });
  };
  let fromShots = 0;
  /* EP41 (c5): the film's sound kept by what goes into it (adudir-shot-cache.mjs mixCache): a render that changed
     pictures only takes the mix it made before */
  const mixed = shots ? (() => { try { return mixCache(join(dirname(shots.dir), 'mixes'), extname(out).toLowerCase() === '.mp4' ? '.m4a' : extname(out).toLowerCase() === '.webm' ? '.webm' : '.wav'); } catch { return null; } })() : null;
  let mixReused = false;
  const mixedOnce = async (/** @type {any[]} */ clips, /** @type {string} */ sound) => {
    const key = mixed?.keyOf(clips, { duration: frameSeconds(total, rate), codec: format.audio, loudness: opts.loudness ?? null, ext: extname(sound), singlePass });
    const kept = key ? mixed?.take(key, sound) : null;
    if (kept) { mixReused = true; return kept.loud; }
    /* EP41 (c5 11-09): mixed in parts side by side (adudir-mix-parts.mjs: the same mix, 24 s → a few for EP41); the
       loudness target still applied to the whole of it */
    const mixer = process.env.ADUDIR_MIX_WHOLE === '1' ? mix : partsMixer(probe, frameSeconds(f0, rate), frameSeconds(f0 + total, rate));
    const loud = await mixAt(mixer, clips, frameSeconds(total, rate), sound, format.audio, { loudness: opts.loudness, scratch: join(work, 'mix-float'), signal: opts.signal });
    if (key) mixed?.keep(key, sound, loud);
    return loud;
  };
  /** ADuDir (c5 11-09): browsers drawing over time (seconds from the first chunk), and the most at once */
  /** @type {{ t: number, n: number }[]} */
  const workersOverTime = [];
  let peakWorkers = 0;
  /** EP41 (c5): how long each chunk took to draw, and the memory the render's processes took at most (sampled) */
  const timed = /** @type {{ a: number, b: number, seconds: number, stack: number }[]} */ ([]);
  let peakBytes = 0;
  sampler = setInterval(() => { const b = descendantsBytes(); if (b > peakBytes) peakBytes = b; }, 3000);
  sampler.unref();
  /** chunks drawn whole by this render, kept in the shot cache as it ends */
  const drawnWhole = /** @type {{ a: number, b: number, stack?: number }[]} */ ([]);
  /* EP41 (c5): every chunk decoded whole once: a new one as it is made, one kept from before when its bytes are not the
     ones it was decoded with; then the joined film needs decoding only around its joins (artifact-publication.mjs) */
  /** @type {Map<{ a: number, b: number }, { sha256: string, frames: number }>} */
  const proofs = new Map();
  const decodeWhole = async (/** @type {string} */ file, /** @type {number} */ frames) => {
    const r = await inspectProcess('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-xerror', '-err_detect', 'explode', '-i', file,
      '-map', '0:v:0', '-fps_mode', 'passthrough', '-progress', 'pipe:1', '-nostats', '-f', 'null', '-'], { signal: opts.signal, timeoutMs: 600_000 });
    const n = Number([...r.stdout.matchAll(/^frame=(\d+)\s*$/gm)].at(-1)?.[1]);
    if (n !== frames) throw new Error(`a chunk decodes to ${n} frames, not ${frames}`);
    return { sha256: fileSha256(file), frames };
  };
  /** chunks kept from before whose bytes are not known decoded: decoded one after another while the rest is drawn */
  let checking = Promise.resolve();
  const decodeKept = (/** @type {{ a: number, b: number }} */ c) => { checking = checking.then(async () => { proofs.set(c, await decodeWhole(store.file(c), c.b - c.a)); }); checking.catch(() => {}); };
  tick('keys ready', started);
  /* EP41 (c5): a chunk drawn before in parts (to use every browser) is looked for by its parts */
  if (shots) {
    const expanded = [];
    for (const c of chunks) {
      const key = store.done(c) ? null : keyOf(c);
      const parts = key ? shots.parts(key) : null;
      if (parts) for (const [x, y] of parts) expanded.push({ a: c.a + x, b: c.a + y, stack: c.stack, base: c });
      else expanded.push(c);
    }
    chunks.splice(0, chunks.length, ...expanded);
  }
  const left = [];
  for (const c of chunks) {
    if (store.done(c)) { decodeKept(c); continue; }
    const key = keyOf(c);
    const kept = key ? shots?.has(key, c) : null;
    if (process.env.ADUDIR_RENDER_SHOTS_DEBUG) console.error(`shots: chunk ${c.a}-${c.b} ${key ?? 'no key (a page not drawn before)'} ${kept ? 'joined' : 'drawn'}`);
    if (!kept) { left.push(c); continue; }
    try {
      /* the bytes it was decoded with, still: proven; other bytes (damaged since): not used, drawn again */
      const sha = kept.sha256 ? fileSha256(kept.file) : null;
      if (kept.sha256 && sha !== kept.sha256) { rmSync(kept.file, { force: true }); left.push(c); continue; }
      try { linkSync(kept.file, store.drawing(c)); } catch { copyFileSync(kept.file, store.drawing(c)); }
      store.finished(c, used);
      fromShots++;
      if (sha) proofs.set(c, { sha256: sha, frames: c.b - c.a });
      else decodeKept(c);
    } catch { left.push(c); }
  }
  /* EP41 (c5): fewer chunks to draw than browsers (a shot changed in a film otherwise joined): the longest cut in two
     at whole seconds, until every browser has one; kept by their own keys, and how they were cut with the chunk's */
  if (shots && !singlePass) {
    const second = Math.max(1, Math.round(fps));
    while (left.length && left.length < workers) {
      const big = left.reduce((m, c) => (c.b - c.a > m.b - m.a ? c : m));
      const mid = big.a + Math.ceil((big.b - big.a) / 2 / second) * second;
      if (big.b - big.a < 2 * second || mid >= big.b) break;
      const base = big.base ?? big;
      const halves = [{ a: big.a, b: mid, stack: big.stack, base }, { a: mid, b: big.b, stack: big.stack, base }];
      left.splice(left.indexOf(big), 1, ...halves);
      chunks.splice(chunks.indexOf(big), 1, ...halves);
    }
  }
  tick('chunks looked up', started);
  /* 总负责 11-14 (对比窗口 #35): the room it needs (the chunks left in `work`, the film whole at `out`, both there while
     joined) looked at before a frame is drawn: too little is said now, with what to clean, not at frame 244 */
  if (!opts.preview && opts.spaceCheck !== false) {
    const w = opts.outputSize?.w ?? evenSize(Math.round(meta.width * scale)), h = opts.outputSize?.h ?? evenSize(Math.round(meta.height * scale));
    const leftFrames = left.reduce((n, c) => n + c.b - c.a, 0);
    const room = roomFor({ work, out, left: renderBytes({ w, h, fps, frames: leftFrames, alpha }), whole: renderBytes({ w, h, fps, frames: total, alpha }) });
    if (room.refuse) {
      store.close(false);
      /* 23 11-14: the desktop's export (a host: onProgress) says it in the person's words, without commands */
      const person = Boolean(opts.onProgress);
      const hint = cleanHint(opts.projectRoot ?? root, process.env.ADUDIR_MOTION_RUN || 'adu-motion', { person });
      throw new UsageError(person ? `${room.refuse}请先腾出空间再导出${hint ? `（${hint}）` : ''}。`
        : `${room.refuse}${hint ? `\n${hint}` : ''}\n腾出空间后再跑同一条命令；确定够用可以加 --no-space-check。`);
    }
    if (room.warn && !opts.onProgress) console.error(`adu-motion render: ${room.warn}`);
  }
  /* ADuDir (track B): a preview render draws the chunks from where the person is first (`firstAt`, film seconds), then
     the ones before it: the stretch played next is ready first. Only the order they are drawn in; joined in film order */
  if (opts.firstAt != null && Number.isFinite(Number(opts.firstAt))) {
    const at = frameAt(Math.max(0, Number(opts.firstAt)), rate);
    const ahead = left.filter((c) => c.b > at), behind = left.filter((c) => c.b <= at);
    left.splice(0, left.length, ...ahead, ...behind);
  }
  /* ADuDir (track B): where each clip of the film was when it was drawn, for the host keeping the render (a preview
     render: which of its stretches a later edit leaves as they are, preview-cache.mjs) */
  opts.onPlan?.({ spans: (placed.spans ?? []).map((/** @type {any} */ sp) => ({ id: sp.id, at: sp.at, end: sp.end, native: sp.native ?? null })),
    dissolves: placed.dissolves ?? [], frames: [f0, f1], seconds: [frameSeconds(f0, rate), frameSeconds(f1, rate)], fps: rate.ffmpeg, chunks: chunks.map((c) => [c.a, c.b]) });
  const reused = chunks.length - left.length;
  /* ADuDir (c5 11-09): what it asked for and what it took, who holds the rest, and about how long */
  /* Windows 真机 11-16 (总指挥): only a lease holding browsers holds lanes. A memory-only one (深度制作, 1 GB) was named for
     the 5 missing of 6; when no one holds a browser the lanes missing are said by what keeps them (lanesWhy) */
  const browserHolders = () => (machine?.others() ?? []).filter((l) => l.browsers > 0);
  /** @type {string | null} a browser that would not start (or its page not open) while growing: said, not dropped */
  let launchFailed = null;
  const lanesLine = (() => {
    if (!machine || singlePass) return null;
    const held = target > workers ? browserHolders() : [];
    const leftFrames = left.reduce((n, c) => n + c.b - c.a, 0);
    const per = secondsPerFrame(opts.projectRoot ?? root);
    const about = per && leftFrames ? ` · about ${clock(Math.round((leftFrames * per) / Math.max(1, Math.min(workers, left.length))))} at this many` : '';
    return `asked for ${target} browser${target > 1 ? 's' : ''}, took ${workers}${held.length ? ` (the rest held by ${held.map(holder).join(', ')}; more join as they are let go)` : ''}${about}`;
  })();
  if (lanesLine && !opts.onProgress) process.stderr.write(`  ${lanesLine}\n`);
  /* ADuDir (c5 11-09): the same for a host (Studio's export job `lanes`): asked, drawing now, who holds the rest, since when */
  const emitLanes = (/** @type {{ asked: number, current: number, heldBy: { label: string }[], why: string | null, since: number }} */ l) => ev?.emit('lanes', l,
    l.current < l.asked ? `${l.asked} 路中的 ${l.current} 路${lanesShortText(l)}` : `${l.current} 路`);
  /** `drawing`: the chunks taken by the browsers drawing count as theirs (before drawing, only those left) */
  const lanesNow = (/** @type {number} */ current, drawing = false) => {
    if (!machine || current >= target) return { asked: target, current, heldBy: [], why: null, since: Date.now() };
    const heldBy = browserHolders().map((l) => ({ label: l.label, pid: l.pid, browsers: l.browsers, started: l.started }));
    const why = (drawing ? current : 0) + left.length <= current ? 'chunks' : heldBy.length ? 'held' : launchFailed ? 'launch' : 'memory';
    return { asked: target, current, heldBy: why === 'held' ? heldBy : [], why, since: Date.now() };
  };
  if (machine && !singlePass) opts.onLanes?.(lanesNow(Math.min(workers, Math.max(1, left.length))));
  if (ev) {
    const kept = total - left.reduce((n, c) => n + c.b - c.a, 0);
    ev.emit('started', { out, range: range ? [from, to] : null, frames: total, fps: rate.ffmpeg, reused: kept, ...(opts.resumeOf ? { resumeOf: opts.resumeOf } : {}) },
      kept ? `接着渲染：${total} 帧里已有 ${kept} 帧` : `开始渲染 ${total} 帧`);
    if (!singlePass) emitLanes(lanesNow(Math.min(workers, Math.max(1, left.length))));
  }
  if (!process.stderr.isTTY && !opts.onProgress) {
    process.stderr.write(reused
      ? `  ${total - left.reduce((n, c) => n + c.b - c.a, 0)} of ${total} frames were drawn by a render that stopped: drawing the rest at ${rateSaid} with ${workers} browser${workers > 1 ? 's' : ''}…\n`
      : `  rendering ${total} frames at ${rateSaid} with ${workers} browser${workers > 1 ? 's' : ''}…\n`);
  }
  let publication, artifact;
  let hasSound = false;
  /** @type {Awaited<ReturnType<typeof mixAt>>} */
  let loud = null;
  /* what was drawn is joined and checked: a render refused from here (its proof failed) leaves no chunks to join again */
  let joined = false;
  /** EP41 (--report): the sound files the film's mix took */
  const soundFiles = /** @type {string[]} */ ([]);
  let ok = false;
  /* the frames chunks a stopped render drew count as done; the rate is from the first frame drawn now */
  let done = total - left.reduce((n, c) => n + c.b - c.a, 0);
  let drawn = 0;
  // Stages describe work that has actually started; they never imply a percentage or a published output.
  let lastStage;
  const stage = phase => {
    if (phase === lastStage) return;
    lastStage = phase;
    opts.onStage?.(phase);
  };
  /* ADuDir: a step of the sound said on its own line, with its time (the ducking's voice levels); a host showing its
     own progress (Studio) is not written to */
  const say = (/** @type {string} */ line) => { if (!opts.onProgress) process.stderr.write(`${line}\n`); };
  const heard = () => filmSound(probe, frameSeconds(f0, rate), frameSeconds(f0 + total, rate), { say });
  /* a terminal gets a live counter; an agent's shell (no TTY) a line every tenth and at least every 5 s, so a long
     render never looks hung: frames, share, the rate drawn now and the time left */
  let t0 = Date.now();
  let told = Math.floor((done / total) * 10);
  let toldAt = Date.now();
  const status = () => {
    const speed = (drawn - 1) / Math.max(1e-3, (Date.now() - t0) / 1000);
    const remaining = drawn > 1 ? Math.ceil((total - done) / speed) : null;
    return `${done}/${total} frames · ${Math.floor((done / total) * 100)}%${drawn > 1 ? ` · ${speed.toFixed(1)} frames/s · about ${clock(remaining)} left` : ''}`;
  };
  const progress = () => {
    done++;
    drawn++;
    if (drawn === 1) t0 = Date.now(); // the rate from the first frame drawn on: starting the browsers is not a frame's cost
    if (ev) {
      const rate = drawn > 1 ? (drawn - 1) / Math.max(1e-3, (Date.now() - t0) / 1000) : 0;
      const etaS = rate > 0 ? Math.ceil((total - done) / rate) : null;
      ev.emit('progress', { done, total, rate: Number(rate.toFixed(1)), etaS }, `画面 ${done}/${total} 帧${etaS != null ? ` · 约 ${saidSeconds(etaS)}` : ''}`);
    }
    /* a host showing its own progress (Studio's export) is told each frame, and the terminal is left alone */
    if (opts.onProgress) opts.onProgress(done, total);
    else if (process.stderr.isTTY) { if (done === total || drawn % 10 === 0) process.stderr.write(`\r  ${status()}\x1b[K`); }
    else {
      const tenth = Math.floor((done / total) * 10);
      if ((tenth > told || Date.now() - toldAt >= 5000) && done < total && drawn > 1) {
        told = tenth;
        toldAt = Date.now();
        process.stderr.write(`  ${status()}\n`);
      }
    }
    // All frames are in the encoders, whose remaining buffered work still has to finish.
    if (done === total) stage('encoding');
  };
  const problems = [];
  /** what the pages wrote to their console while drawing: said beside the film, not a failure (总指挥 11-15) */
  const pageSaid = [];
  /* cancelled (`signal`): stop now, not once every browser has drawn the frame it is on; the finally closes them */
  const cancelled = opts.signal?.aborted ? Promise.reject(new Error('cancelled'))
    : new Promise((_, fail) => opts.signal?.addEventListener('abort', () => fail(new Error('cancelled')), { once: true }));
  cancelled.catch(() => {});
  /** @type {import('playwright-core').Browser[]} */
  const browsers = [];
  const startups = [], encodes = [], drains = [];
  const closeBrowsers = () => { for (const b of [browser, ...browsers]) void b.close().catch(() => {}); };
  opts.signal.addEventListener('abort', closeBrowsers, { once: true });
  /* what is left of a step given up fails as the browsers close: that is no one's error */
  const unlessCancelled = (/** @type {Promise<any>} */ step) => { step.catch(() => {}); return Promise.race([step, cancelled]); };
  try {
    publication = await createArtifactPublication(out, { signal: opts.signal, ownerId: opts.ownerId, replace: !!opts.overwrite });
    /* a browser for each chunk left at most: a resumed render with a few chunks to draw starts no more */
    const drawers = Math.min(workers, left.length);
    /* a browser each: pages sharing one browser share its GPU process, and stop getting faster after three or four */
    const more = await unlessCancelled(Promise.all(Array.from({ length: Math.max(0, drawers - 1) }, () => {
      const pending = launch(launching).then(async b => { browsers.push(b); if (opts.signal.aborted) { await b.close(); throw new Error('cancelled'); } return b; });
      startups.push(pending); return pending;
    })));
    /* R8: a page of `n` copies of the film (a chunk without footage); one that does not open so (too much to load at
       once) draws one copy */
    /** @type {FilmPage[]} */
    const opened = [];
    const openPage = async (/** @type {import('playwright-core').Browser} */ b, /** @type {number} */ n) => {
      /** @type {any} */
      let film = null;
      if (n > 1) {
        try {
          film = await FilmPage.open(b, site.url, `__film/stack.html?n=${n}&src=${encodeURIComponent(`/${entry}`)}`, { scale, transparent: alpha });
          await film.page.evaluate((s) => { window.film.step = s; }, stackStep(samples, n, shutter, frameSeconds(1, rate)));
          film.stacked = n;
        } catch (error) {
          if (opts.signal.aborted) throw error;
          console.error(`adu-motion render: ${n} moments a page did not open (${String(error?.message ?? error).split('\n')[0].slice(0, 200)}): drawn one at a time`);
          film = null;
        }
      }
      film ??= await FilmPage.open(b, site.url, entry, { scale, transparent: alpha });
      film.wanted = n;
      opened.push(film);
      if (Object.keys(grids).length) await film.page.evaluate((g) => { if (window.filmHost) window.filmHost.frameGrid = g; }, grids);
      /* a film paints its stage behind its clips (black, or its own background): with alpha, only what the clips draw is kept */
      if (alpha && isFilm) await film.page.addStyleTag({ content: 'html, body { background: transparent !important; }' });
      return film;
    };
    /* the next chunk not drawn, in film order, of the kind the page is (a page changes kind once its kind is done) */
    const take = (/** @type {number | undefined} */ kind) => {
      const i = kind === undefined ? 0 : Math.max(0, left.findIndex((c) => c.stack === kind));
      return left.splice(i, 1)[0];
    };
    /* each browser's first page, before drawing starts: a page that fails to open fails the render here, as before */
    const firsts = left.slice(0, drawers).map((c) => c.stack);
    const pages = drawers ? await unlessCancelled(Promise.all([browser, ...more].map((b, i) => openPage(b, firsts[i])))) : [];
    let sound;
    if (singlePass && !opts.silent) {
      stage('audio');
      const clips = await heard();
      hasSound = clips.length > 0;
      soundFiles.push(...clips.map((c) => c.file));
      if (clips.length) {
        sound = join(work, 'sound.wav');
        // Keep this mix awaited: cancellation must not leave its encoder running after work is removed.
        loud = await mixedOnce(clips, sound);
      }
    }
    if (opts.signal?.aborted) throw new Error('cancelled');
    stage('rendering');
    if (reused) opts.onProgress?.(done, total);
    if (!left.length) stage('encoding');
    /* each page takes the next chunk not drawn, in film order; a chunk is kept only when its page drew it without a
       problem (a render that fails for one draws it again) */
    /* R8: a page goes on to its next chunk while the encoder of the last one finishes (x264 holds a few dozen frames):
       the chunk is kept once its file is whole */
    /* ADuDir (c5 11-09): how many browsers draw, as it changes (a browser joins when the machine lets one go; one whose
       chunks are done closes and lets its own go) */
    let active = pages.length;
    let keptChunks = reused, keptFrames = total - left.reduce((n, c) => n + c.b - c.a, 0);
    const drawFrom0 = Date.now();
    workersOverTime.push({ t: 0, n: active });
    peakWorkers = active;
    const lanesChanged = (/** @type {string} */ why) => {
      workersOverTime.push({ t: Number(((Date.now() - drawFrom0) / 1000).toFixed(1)), n: active });
      peakWorkers = Math.max(peakWorkers, active);
      if (!opts.onProgress) process.stderr.write(`${process.stderr.isTTY ? '\n' : ''}  now ${active} browser${active === 1 ? '' : 's'} (${why})\n`);
      opts.onLanes?.(lanesNow(active, true));
      emitLanes(lanesNow(active, true));
    };
    const drawLoop = async (/** @type {FilmPage & { wanted: number, stacked?: number }} */ first) => {
      let film = first;
      for (let c = take(film.wanted); c && !opts.signal.aborted; c = take(film.wanted)) {
        if (c.stack !== film.wanted) {
          const b = film.browser;
          await film.close();
          film = await unlessCancelled(openPage(b, c.stack));
        }
        const drawnFrom = Date.now();
        const { drained } = await encode({ film, a: c.a, b: c.b, file: store.drawing(c) }, { rate, samples, shutter, duration: end, format, onFrame: progress, still, signal: opts.signal, sound, stacked: film.stacked ?? 1, frameQuality });
        timed.push({ a: c.a, b: c.b, seconds: (Date.now() - drawnFrom) / 1000, stack: film.stacked ?? 1 });
        /* a page's own console.error is not a problem of the film (said beside it, 总指挥 11-15) */
        const clean = !standingProblems(film).some((p) => p.kind !== 'console');
        /* ADuDir (EP42): a page problem fails the render whatever else is drawn: stop handing out chunks now (the clean ones
           already drawn are kept for the next render), instead of drawing the rest of the film first */
        if (!clean && left.length) { left.length = 0; say(`  stopped drawing: a page problem at ${problemSummary(standingProblems(film).filter((p) => p.kind !== 'console')).slice(0, 300)}`); }
        if (process.env.ADUDIR_RENDER_SHOTS_DEBUG && !clean) console.error(`shots: chunk ${c.a}-${c.b} not kept: ${film.problems.map((p) => p.message).join('; ').slice(0, 300)}`);
        const kept = drained.then(async () => {
          if (!clean) return;
          /* kept as soon as it is whole (a render stopped now keeps it: its next one decodes it then), then decoded whole
             once (the film is then decoded only around its joins); one that does not decode fails the render */
          store.finished(c, used);
          try { proofs.set(c, await decodeWhole(store.file(c), c.b - c.a)); }
          catch (error) { if (!opts.signal.aborted) rmSync(store.file(c), { force: true }); throw error; }
          /* ADuDir (AD-17): this chunk is safe: a render stopped now draws it no more when run again */
          if (ev) {
            keptChunks++; keptFrames += c.b - c.a;
            ev.emit('checkpoint', { chunksDone: keptChunks, chunksTotal: chunks.length, framesKept: keptFrames, resume: ev.resume }, `已存下 ${keptChunks}/${chunks.length} 段`);
          }
          /* EP41: kept by what it shows once every chunk is drawn (a page asks for some of its files only as it draws
             them: what it took is whole only then) */
          drawnWhole.push(c);
        });
        kept.catch(() => {});
        drains.push(kept);
      }
      /* its chunks done: a browser of its own closes, and the machine has it back */
      active--;
      if (!opts.signal.aborted && active > 0 && film.browser !== browser) {
        await film.close().catch(() => {});
        await film.browser.close().catch(() => {});
        machine?.resize(active);
        lanesChanged('one finished its chunks');
      }
    };
    encodes.push(...pages.map(drawLoop));
    /* ADuDir (c5 11-09): while chunks are left, more browsers from the machine as others let them go, up to the asked */
    let growth = Promise.resolve();
    const growEvery = Number(process.env.ADUDIR_RENDER_GROW_MS) || 15_000;
    const grower = machine && !singlePass && target > active ? setInterval(() => {
      growth = growth.then(async () => {
        if (opts.signal.aborted || !left.length || active >= target || active === 0) return;
        const n = machine.grow(Math.min(target, active + left.length));
        while (active < n && left.length && !opts.signal.aborted) {
          let b;
          try {
            b = await launch(launching); browsers.push(b);
            const page = await openPage(b, left[0].stack);
            active++;
            encodes.push(drawLoop(/** @type {any} */ (page)));
            lanesChanged('the machine let one go');
          } catch (e) {
            if (b) await b.close().catch(() => {});
            /* Windows 真机 11-16: said, and on the job (lanes.why 'launch'), not silently one lane fewer */
            launchFailed = String(/** @type {any} */ (e)?.message ?? e).split('\n')[0].slice(0, 200);
            if (!opts.onProgress) process.stderr.write(`${process.stderr.isTTY ? '\n' : ''}  one more browser did not start: ${launchFailed}\n`);
            opts.onLanes?.(lanesNow(active, true));
            emitLanes(lanesNow(active, true));
            break;
          }
        }
        machine.resize(Math.max(1, active));
      }).catch(() => {});
    }, growEvery) : null;
    try {
      /* every drawer, the ones that joined while the others drew too */
      for (let n = -1; n !== encodes.length;) { n = encodes.length; await unlessCancelled(Promise.all(encodes)); if (n === encodes.length && grower) { clearInterval(grower); await growth; } }
    } finally { if (grower) clearInterval(grower); }
    await unlessCancelled(Promise.all(drains));
    if (process.stderr.isTTY && !opts.onProgress) process.stderr.write('\n');
    for (const p of opened) problems.push(...standingProblems(p));   // 总指挥 11-21: a load cancelled with its page's document is none
    // Page/request failures are production failures, not an apparently successful movie with diagnostic text. A page's own
    // console.error (a library's warning, a retried fetch it handled) is not one: said beside the film (总指挥 11-15)
    const fatal = problems.filter((p) => p.kind !== 'console');
    if (fatal.length) throw new Error(`render content failed: ${problemSummary(fatal).slice(0, 2000)}`);
    pageSaid.push(...problems.filter((p) => p.kind === 'console'));
    const parts = chunks.map((c) => store.file(c));

    if (singlePass) {
      if (opts.signal?.aborted) throw new Error('cancelled');
      copyFileSync(parts[0], publication.file);
    } else {
      /* names, not paths: concat reads them beside the list, and a path can hold a `'` (C:\\Users\\O'Brien) */
      /* each part's length by its frame count, not as the part's file reports it: a part of 2–4 frames reports 0.133008 s
         for 0.133333, and the concat demuxer would add those up (adudir-83 11-11: frames of 0.1 s and ~0 s around very
         short shots, 29.82 fps, media_fps_mismatch). With `duration` the next part starts exactly on its frame. */
      writeFileSync(join(work, 'list.txt'), parts.map((p, i) => `file '${basename(p)}'\nduration ${((chunks[i].b - chunks[i].a) * rate.denominator / rate.numerator).toFixed(9)}`).join('\n'));
      const video = join(work, `video${extname(out)}`);
      /* c5 11-12 (B 线，预览缓存的磁盘峰值): a preview render (picture only) is joined straight into its file, tagged as it
         goes, not joined and then copied again: one copy of the film fewer on the disk at the end. An export is as before */
      const direct = Boolean(opts.preview && opts.silent);
      await ffmpeg(['-f', 'concat', '-safe', '0', '-i', join(work, 'list.txt'), '-c', 'copy',
        ...(direct ? [...format.tag, ...(extname(out) === '.mp4' ? ['-movflags', '+faststart'] : []), publication.file] : [video])], { signal: opts.signal }).done;
      if (!opts.silent) stage('audio');
      const clips = opts.silent ? [] : await heard();
      hasSound = clips.length > 0;
      soundFiles.push(...clips.map((c) => c.file));
      if (opts.signal?.aborted) throw new Error('cancelled');
      if (clips.length) {
        const sound = join(work, `sound${extname(out) === '.mp4' ? '.m4a' : extname(out) === '.webm' ? '.webm' : '.wav'}`);
        /* --loudness: the mix brought to the target as it is encoded; the picture is not touched */
        loud = await mixedOnce(clips, sound);
        stage('encoding');
        await ffmpeg(['-i', video, '-i', sound, '-map', '0:v', '-map', '1:a', '-c', 'copy', ...format.tag, ...(extname(out) === '.mp4' ? ['-movflags', '+faststart'] : []), publication.file], { signal: opts.signal }).done;
      } else if (direct) {
        stage('encoding');
      } else {
        stage('encoding');
        await ffmpeg(['-i', video, '-c', 'copy', ...format.tag, ...(extname(out) === '.mp4' ? ['-movflags', '+faststart'] : []), publication.file], { signal: opts.signal }).done;
      }
    }
    joined = true;
    artifact = await publication.publish(async file => {
      stage('validating');
      await checking;
      /* every chunk decoded whole (or the same bytes as when it was): the film decoded only around its joins; --verify-full
         (or one chunk not known): all of it */
      const incremental = !singlePass && !opts.fullDecode && chunks.every((c) => proofs.has(c));
      const proof = await validateVideoArtifact(file, { signal: opts.signal, joins: incremental ? chunks.slice(1).map((c) => frameSeconds(c.a - f0, rate)) : null,
        expected: { frames: total, duration: frameSeconds(total, rate), fps: rate.ffmpeg, audio: hasSound,
          width: opts.outputSize?.w ?? evenSize(Math.round(meta.width * scale)), height: opts.outputSize?.h ?? evenSize(Math.round(meta.height * scale)) } });
      stage('publishing');
      return proof;
    });
    ok = true;
  } catch (error) {
    stopping.abort();
    await Promise.allSettled(encodes);
    await Promise.allSettled(drains);
    /* EP41 F21: a film made whole that could not be put where it goes (one there already, a folder it cannot write)
       keeps its chunks: the same render again, to another place or with --overwrite, only joins them */
    if (['publication_conflict', 'publication_failed', 'publication_owner_changed'].includes(/** @type {any} */ (error)?.code)) joined = false;
    /* R8: what a stopped render leaves for the next one is said, so an agent runs it again rather than starting over */
    const kept = singlePass || joined ? 0 : chunks.filter((c) => store.done(c)).length;
    /* 总负责 11-14 (对比窗口 #35): a disk that filled up is said as such: which, where the chunks wait, what to clean */
    if (outOfSpace(error) && error instanceof Error) {
      const person = Boolean(opts.onProgress);
      const hint = cleanHint(opts.projectRoot ?? root, process.env.ADUDIR_MOTION_RUN || 'adu-motion', { person });
      error.message = person
        ? `磁盘写满了（${diskOf(work)}），导出停下了。腾出空间后再导出，已经渲好的部分会接着用${hint ? `（${hint}）` : ''}。`
        : `磁盘写满了（${diskOf(work)}）：中间片段在 ${work}，成片写到 ${out}。${hint ? `${hint}。` : ''}腾出空间后再跑同一条命令，已渲好的片段接着用。\n${error.message.slice(0, 600)}`;
    }
    if (kept && error instanceof Error && !opts.onProgress) error.message += !joined && /** @type {any} */ (error).code?.startsWith?.('publication_')
      ? ` (all ${kept} chunks are drawn and kept: the same command with another --out, or --overwrite, only joins them)`
      : ` (${kept} of ${chunks.length} chunks are drawn and kept: the same command again draws only the rest)`;
    throw error;
  } finally {
    opts.signal.removeEventListener('abort', closeBrowsers);
    await Promise.allSettled(startups);
    /* a render that ended takes its chunks away, and so does one whose joined movie was refused; one that stopped
       (cancelled, an error, the app quit) keeps those it finished for the next. Windows lets go of a file a moment
       after ffmpeg exits */
    /* EP41: the chunks drawn, kept in the shot cache by what they show, before their folder goes */
    /* how chunks were cut, with the chunk each came from */
    /** @type {Map<any, [number, number][]>} */
    const cuts = new Map();
    for (const c of chunks) if (/** @type {any} */ (c).base) { const b = /** @type {any} */ (c).base; cuts.set(b, [...(cuts.get(b) ?? []), [c.a - b.a, c.b - b.a]]); }
    if (ok || joined) for (const [b, parts] of cuts) { const key = keyOf(b); if (key) shots?.cut(key, parts); }
    for (const c of drawnWhole) {
      const key = keyOf(c);
      if (process.env.ADUDIR_RENDER_SHOTS_DEBUG) console.error(`shots: chunk ${c.a}-${c.b} drawn, kept as ${key ?? 'nothing (no key)'}`);
      if (key) try { shots?.keep(key, store.file(c), proofs.get(c) ?? null); } catch { /* not kept: drawn again next time */ }
    }
    store.close(ok || joined);
    shots?.save();
    await Promise.allSettled(browsers.map((b) => b.close()));
    await publication?.dispose();
  }
  const seconds = (Date.now() - started) / 1000;
  /* EP41 report P0 (--verify): the film checked as it came out (verifyStretch); a film that does not decode is kept, and
     the render says it is not done; a heuristic check off (a cut, a black flash, the loudness) is only said (总指挥 11-15) */
  const verified = opts.verify || opts.report ? (await verifyStretch(out, hasSound, format.curve !== false)).verified : null;
  /* EP41 (--report): the delivery report beside the film (adudir-delivery-report.mjs) */
  if (sampler) clearInterval(sampler);
  /* EP41 (c5): what this render was, with the project (the one an export draws a copy of): its engine, each chunk's
     time, the memory at most, the slowest shots (by seconds a frame) */
  try {
    const shotOf = (/** @type {{ a: number, b: number }} */ c) => (onFilm ?? []).filter((x) => x.at - 1e-6 <= frameSeconds(c.b - 1, rate) && x.end - 1e-6 > frameSeconds(c.a, rate))
      .map((x) => /** @type {any} */ (x.what)?.src ?? '').filter((src) => src && !/hud/i.test(src));
    /** @type {Map<string, { seconds: number, frames: number }>} */
    const per = new Map();
    for (const c of timed) for (const src of shotOf(c)) { const w = per.get(src) ?? { seconds: 0, frames: 0 }; w.seconds += c.seconds; w.frames += c.b - c.a; per.set(src, w); }
    const git = gitCommit(PACKAGE_DIR);
    const line = { at: new Date().toISOString(), out, range: range ? [from, to] : null, frames: total, fps: rate.ffmpeg, seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
      workers: Math.max(workers, peakWorkers), workersAsked: target, workersOverTime, waitedMs: machine?.waitedMs ?? 0, samples, stack, engine: { commit: git?.commit ?? null, digest: codeDigest() }, peakMB: Math.round(peakBytes / 2 ** 20),
      chunks: { total: chunks.length, joined: fromShots, drawn: timed.length }, timed,
      slowest: [...per.entries()].map(([src, w]) => ({ src, msPerFrame: Math.round((w.seconds * 1000) / Math.max(1, w.frames)) })).sort((a, b) => b.msPerFrame - a.msPerFrame).slice(0, 3) };
    const book = join(opts.projectRoot ?? root, '.adudir-motion', 'renders.jsonl');
    /* ADuDir: a preview render (studio/server/preview-cache.mjs) is the editor's, not one of the project's renders */
    if (!opts.preview) appendFileSync(book, `${JSON.stringify(line)}\n`);
  } catch { /* a record not kept: the film is made all the same */ }
  if (opts.report) ev?.emit('stage', { stage: 'report' }, STAGE_SAID.report);
  const report = opts.report ? await deliveryReport({ out, root, media: artifact, verified, files: [...used.keys(), ...soundFiles], loudness: opts.loudness ?? null,
    made: { seconds, workers: Math.max(workers, peakWorkers), workersAsked: target, workersOverTime, samples, frameQuality: still === 'jpeg' ? frameQuality : null, stack: chunks.some((c) => c.stack > 1) ? stack : 1, fps: rate.ffmpeg, subtitles: !!opts.burned, range: range ? [from, to] : null },
    browser: browser.version(), ffmpeg: ffmpegIdentity() }).catch((e) => ({ error: e })) : null;
  return {
    out,
    artifact,
    seconds, workersOverTime,
    reportFile: report && !('error' in report) ? report.file : null,
    ...(verified ? { ok: verified.usable, verified } : {}),
    lines: [
      `→ ${shown(out)}`,
      `  ${total} frames · ${fmt(to - from)} at ${fps} fps · ${evenSize(Math.round(meta.width * scale))}×${evenSize(Math.round(meta.height * scale))}${samples > 1 ? ` · ${samples} samples/frame` : ''}${alpha ? ' · alpha' : ''} · ${workers} worker${workers > 1 ? 's' : ''} · ${seconds.toFixed(1)} s`,
      ...loudnessLines(opts.loudness, loud, opts.silent),
      ...(pageSaid.length ? [`  ~ the pages wrote errors to their console while drawing (the film is made; look if a picture is off): ${problemSummary(pageSaid).slice(0, 400)}`] : []),
      ...(reused - fromShots ? [`  ${reused - fromShots} of ${chunks.length} chunks were drawn by a render that stopped, and used`] : []),
      ...(fromShots ? [`  ${fromShots} of ${chunks.length} chunks show what an earlier render drew (nothing in them changed): joined as they were`] : []),
      ...(mixReused ? ['  sound: nothing in it changed since an earlier render: its mix used as it was'] : []),
      /* R8: what was drawn several moments a page, and what one at a time for its footage */
      ...(stack > 1 ? [`  motion blur: ${chunks.filter((c) => c.stack > 1).length} of ${chunks.length} chunks drawn ${stack} moments a page; ${chunks.filter((c) => c.stack === 1).length} with heavy footage one at a time`] : []),
      ...problems.map((p) => `✗ ${p.kind === 'request' ? 'request' : 'page'}: ${p.message}`),
      ...(verified ? verifyLines(verified, shown(`${out}.verify.json`)) : []),
      ...(report ? ['error' in report ? `✗ the delivery report could not be written: ${report.error?.message ?? report.error}` : `  delivery report: ${shown(report.file)}`] : []),
    ],
  };
  } finally { if (sampler) clearInterval(sampler); await probe.close(); machine?.release(); }
}

/**
 * One browser per three cores, at most four, and memory to spare (a page with its media takes 1.5 GB or more, and the
 * encoder and the person's own apps need theirs): a render leaves the computer usable while it runs.
 */
/** A browser for every two cores (a core's two threads), with 3 GB of memory each, up to 8. */
/** Windows 真机 11-16: what keeps the lanes an export asked for but does not draw with (after 「6 路中的 1 路」):
 *  'held' another's browsers, 'memory' the machine's memory budget, 'launch' a browser that did not start, 'chunks' no more
 *  chunks left to share. An older engine's lanes have no `why`: who holds them, if anyone. */
export function lanesShortText(/** @type {{ asked: number, current: number, heldBy: { label: string }[], why?: string | null }} */ l) {
  const missing = l.asked - l.current;
  if (missing <= 0) return '';
  if ((l.why === 'held' || l.why == null) && l.heldBy.length) return ` · 另 ${missing} 路被「${l.heldBy[0].label}」${l.heldBy.length > 1 ? '等' : ''}占着`;
  if (l.why === 'memory') return ` · 另 ${missing} 路等内存空出来`;
  if (l.why === 'launch') return ` · 另 ${missing} 路的浏览器没能启动`;
  if (l.why === 'chunks') return ` · 剩下的段只够 ${l.current} 路`;
  return '';
}
export function defaultWorkers(threads = availableParallelism(), memory = totalmem(), { gb = 3 } = {}) {
  return Math.max(1, Math.min(8, Math.floor(threads / 2), Math.floor(memory / (gb * 2 ** 30))));
}
/** R8: a browser drawing 4 moments a page holds 4 films: EP41 measured 3.65 GB against 1.26 GB (phys footprint, its GPU
 * memory counted), so it is given 8 GB as one copy is given 3 (a 24 GB Mac: 3 browsers, not 6; a4's v5 at 4 ran out) */
export const STACKED_GB = 8;

/** Seconds as the person reads them: 42 s, 3 min 05 s. */
/**
 * ADuDir (c5 11-09): seconds a browser took a frame in this project's last render that drew (renders.jsonl): what an
 * estimate of this one is made from; null when none drew yet.
 * @param {string} root
 */
function secondsPerFrame(root) {
  try {
    const lines = readFileSync(join(root, '.adudir-motion', 'renders.jsonl'), 'utf8').trim().split('\n').slice(-30).reverse();
    for (const l of lines) {
      const r = JSON.parse(l);
      const timed = Array.isArray(r.timed) ? r.timed : [];
      const frames = timed.reduce((n, c) => n + (c.b - c.a), 0), seconds = timed.reduce((n, c) => n + c.seconds, 0);
      if (frames > 0 && seconds > 0) return seconds / frames;
    }
  } catch { /* none kept */ }
  return null;
}

/** ADuDir (AD-17): each stage of a render as the panel says it */
const STAGE_SAID = /** @type {Record<string, string>} */ ({ preparing: '准备', rendering: '画面', audio: '声音', encoding: '合成', validating: '校验', publishing: '交付',
  verifying: '出片自检', report: '交付报告' });

const clock = (/** @type {number} */ seconds) => seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`;

/**
 * Frames [a, b) of one page into one file; sub-frames are averaged by ffmpeg (tmix) and every n-th kept. Resolves once
 * every frame is in the encoder, with `drained`: the file being whole (the encoder finishing). The page is free then.
 */
async function encode({ film, a, b, file }, { rate, samples, shutter, duration, format, onFrame, still, signal, sound, stacked = 1, frameQuality = 90 }) {
  /* upstream #411: a 4:2:0 picture wants even dimensions. A page 101 px wide, or a --scale between two pixels (1920 ×
     .667 = 1281), and libx264 refused: `width not divisible by 2`. The odd last column or row is cropped on the way in
     (scaling 1281 to 1280 would resample the whole frame; a crop keeps every pixel as drawn). An even size is left alone */
  const even = 'crop=trunc(iw/2)*2:trunc(ih/2)*2:0:0,';
  /* R8: a page of `stacked` copies shows that many moments averaged in each capture (adudir-sample-stack.mjs) */
  const captures = samples / stacked;
  const blur = captures > 1 ? `tmix=frames=${captures},select='eq(mod(n\\,${captures})\\,${captures - 1})',setpts=N*${rate.denominator}/(${rate.numerator}*TB),` : '';
  /* a JPEG frame is decoded to RGB first: swscale's straight full-range BT.601 → TV BT.709 conversion shifts the
     chroma, a neutral grey 128 coming out 125/127/127 and the darks a few levels down (r44: exports darker than the
     preview); through RGB it is exact to a level */
  const rgb = still === 'png' ? '' : 'format=gbrp,';
  /* upstream 0.3.1: with alpha (PNG frames), sub-frames are averaged in associated colour (no bright fringe at the
     edges); and Chromium leaves a wholly opaque frame's PNG without its alpha plane: ffmpeg would reinitialise its
     filters on that change, tmix and select's count starting again and samples, or a short export's every frame, lost */
  const mixed = still === 'png' && captures > 1;
  /* 总指挥 11-16 (用户：「换新曲线」): a video's pictures written with BT.709's curve, as MotionGit's demos are
     (adudir-bt709-curve.mjs); a host writing pictures (PNG frames) says `curve: false` */
  const curve = format.curve === false ? '' : `${SRGB_TO_BT709},`;
  const enc = ffmpeg(['-f', 'image2pipe', '-framerate', sampleRate(rate, captures), '-c:v', still === 'png' ? 'png' : 'mjpeg',
    ...(mixed ? ['-reinit_filter', '0'] : []), '-i', '-',
    ...(sound ? ['-i', sound, '-map', '0:v:0', '-map', '1:a:0'] : []),
    '-vf', even + rgb + (mixed ? `${alphaCompositeFilter(blur.slice(0, -1))},` : blur) + curve + format.pix, '-r', rate.ffmpeg, ...format.video, ...(sound ? format.audio : []), file], { input: true });
  /* a cancelled render stops its encoder at once: the frames ffmpeg still holds are thrown away, not encoded (a 4K
     encode takes seconds to drain); the parts folder goes with it (see render's finally) */
  const stop = () => kill(enc.proc);
  enc.proc.stdin.on('error', () => {});
  /* an ffmpeg that ends before its last frame (not found, an encoder that fails to start) never drains its input:
     the frame being written fails with ffmpeg's own error instead of waiting for it forever */
  const ended = enc.done.then(() => { throw new Error('ffmpeg ended before the last frame'); });
  ended.catch(() => {});
  signal?.addEventListener('abort', stop, { once: true });
  try {
    for (let f = a; f < b; f++) {
      if (signal?.aborted) {
        stop();
        throw new Error('cancelled');
      }
      for (let k = 0; k < captures; k++) {
        /* stacked, the page draws this moment and the ones `samples / stacked` apart, each inside the film itself */
        const t = sampleSeconds(f, k, samples, shutter, rate);
        await film.seek(stacked > 1 ? t : Math.min(Math.max(0, t), duration - 1e-4), samples > 1 ? { exposure: frameSeconds(f, rate) } : {});
        const frame = await film.capture(still === 'png' ? { format: 'png' } : { format: 'jpeg', quality: frameQuality });
        await Promise.race([write(enc.proc.stdin, frame), ended]);
      }
      onFrame();
    }
  } catch (error) {
    stop();
    signal?.removeEventListener('abort', stop);
    enc.proc.stdin.end();
    await enc.done.catch(() => {});
    throw error;
  }
  enc.proc.stdin.end();
  /* a cancel while it drains still kills it (`stop` stays on the signal until then) */
  return { drained: enc.done.finally(() => signal?.removeEventListener('abort', stop)) };
}
