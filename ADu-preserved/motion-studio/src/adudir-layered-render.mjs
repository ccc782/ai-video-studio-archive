// ADuDir: layered rendering (see adudir-layered-plan.mjs). The footage keeps its own pixels and dynamic range: FFmpeg
// decodes, turns, scales and converts it (VideoToolbox on a Mac) and encodes the film in hardware; the browser draws
// only what only it can draw (web pages, and pictures with a look FFmpeg cannot draw), as transparent PNG frames, only
// where they show. The film's sound is the same mix as `render`. What is made is checked as `render` checks it.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, totalmem } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { FILM_FILE, filmHtml, kindOf, readFilmFile } from './film-doc.mjs';
import { FilmPage, launch, serve, problemSummary, standingProblems } from './host.mjs';
import { browserCopies } from './seekable.mjs';
import { fileOf, filmSound, fmt, isoMovieStart, kill, mix, open, outDir, parseTarget, shown, UsageError } from './shared.mjs';
import { createArtifactPublication, validateVideoArtifact } from './artifact-publication.mjs';
import { frameAt, frameRate, frameSeconds } from './frame-rate.mjs';
import { PREVIOUS_PASS, chunkGraph, displayCube, gradeCube, planLayers, shownPicture, srgbToHlgCube, stillRuns, vignetteMask } from './adudir-layered-plan.mjs';
import { isLoudness, LOUDNESS_RANGE, loudnessLines, mixAt } from './loudness.mjs';
import { chunkStore, ffmpegIdentity, openChunks, placeNames, settingsOf, signature } from './render-resume.mjs';
import { defaultFps } from './adudir-film-fps.mjs';
import { BEATS_ATTR } from './adudir-beat-fx.mjs';
import { hlgChromeCube } from './adudir-hlg-chrome.mjs';
import { SEALED_GATE_HEADER, sealedGate } from './adudir-sealed.mjs';

/**
 * @typedef {import('./adudir-layered-plan.mjs').LayeredPlan} LayeredPlan
 * @typedef {import('./adudir-layered-plan.mjs').SourceFacts} SourceFacts
 * @typedef {import('./adudir-layered-plan.mjs').FilmSpan} FilmSpan
 * @typedef {import('./adudir-layered-plan.mjs').LayerFile} LayerFile
 * @typedef {{ fps?: number | string, out?: string, hdr?: boolean, hardware?: boolean, workers?: number, encoders?: number,
 *   codec?: 'h264' | 'hevc', bitrate?: number, encoder?: 'hardware' | 'software', crf?: number, yuv444?: boolean, root?: string, signal?: AbortSignal, silent?: boolean,
 *   onProgress?: (done: number, total: number) => void, onStage?: (phase: string) => void, onPlan?: (plan: LayeredPlan) => void,
 *   ownerId?: string, keep?: boolean, subtitles?: { cues: import('../studio/server/film-subtitle.mjs').FilmSubtitleCue[], style: import('../studio/server/film-subtitle.mjs').FilmSubtitleStyle, fonts?: Parameters<typeof import('../studio/server/film-subtitle.mjs').filmSubtitleFaceCss>[0] } | null,
 *   loudness?: number, resume?: false | { dir: string, key: string } }} LayeredOptions
 *   `subtitles`: burned in over everything, as the editor draws them (the cues and the person's style; an export's
 *   `burnSubtitles`). `loudness`: the sound at this many LUFS, true peaks under -1 dBTP (loudness.mjs). `resume`:
 *   where the composited parts wait when the render stops, and what names them (render-resume.mjs; `out` by default);
 *   false: never resumed.
 */

/* ── what this machine's FFmpeg can do ─────────────────────────────────── */

/** @type {{ hardware: boolean, zscale: boolean, h264: string, hevc: string } | null} */
let abilities = null;
/** VideoToolbox decoding, turning and scaling, and the encoders, as this FFmpeg has them. */
export function ffmpegAbilities() {
  if (abilities) return abilities;
  const ask = (/** @type {string[]} */ args) => {
    const r = spawnSync('ffmpeg', ['-hide_banner', ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 8 << 20 });
    return r.status === 0 ? String(r.stdout) : '';
  };
  const filters = ask(['-filters']), encoders = ask(['-encoders']), hwaccels = ask(['-hwaccels']);
  const has = (/** @type {string} */ text, /** @type {string} */ name) => new RegExp(`\\s${name}\\s`).test(text);
  const vt = process.platform === 'darwin' && /videotoolbox/.test(hwaccels) && has(filters, 'scale_vt') && has(filters, 'transpose_vt');
  abilities = {
    hardware: vt,
    zscale: has(filters, 'zscale'),
    h264: vt && has(encoders, 'h264_videotoolbox') ? 'h264_videotoolbox' : 'libx264',
    hevc: vt && has(encoders, 'hevc_videotoolbox') ? 'hevc_videotoolbox' : 'libx265',
  };
  return abilities;
}

/**
 * A picture file's facts (ffprobe), null when it cannot be read.
 * @param {string} file @returns {SourceFacts | null}
 */
export function probeSource(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=codec_name,width,height,pix_fmt,color_transfer,color_primaries,color_space,avg_frame_rate,r_frame_rate:stream_side_data=rotation:format=duration,format_name,start_time',
    '-of', 'json', file], { encoding: 'utf8', windowsHide: true, maxBuffer: 4 << 20 });
  if (r.status !== 0) return null;
  let data;
  try { data = JSON.parse(String(r.stdout)); } catch { return null; }
  const s = data.streams?.[0];
  if (!s || !(s.width > 0 && s.height > 0)) return null;
  const rate = [s.avg_frame_rate, s.r_frame_rate].map((v) => String(v ?? '').split('/').map(Number)).map(([n, d]) => (n > 0 && d > 0 ? n / d : 0)).find((v) => v > 0 && v < 1000);
  const rotation = Number((s.side_data_list ?? []).find((d) => d.rotation !== undefined)?.rotation ?? 0);
  const clean = (/** @type {unknown} */ v) => (typeof v === 'string' && v && v !== 'unknown' && v !== 'reserved' ? v : null);
  const movieStart = isoMovieStart(data.format);
  return {
    w: s.width, h: s.height, rotation: Number.isFinite(rotation) ? rotation : 0,
    transfer: clean(s.color_transfer), primaries: clean(s.color_primaries), matrix: clean(s.color_space),
    pixfmt: clean(s.pix_fmt), codec: clean(s.codec_name), duration: Number(data.format?.duration) > 0 ? Number(data.format.duration) : null, fps: rate ?? null,
    ...(movieStart ? { movieStart } : {}),
  };
}

/* ── the film's pictures as the timeline places them ───────────────────── */

/**
 * Where each clip sits and how its picture looks (computed CSS), read from the film's own page, and its background.
 * @param {import('playwright-core').Page} page @returns {Promise<{ spans: FilmSpan[], background: string }>}
 */
async function filmFacts(page) {
  return page.evaluate(() => {
    const spans = (/** @type {any} */ (window)).__filmSpans?.() ?? [];
    for (const s of spans) {
      const el = document.getElementById(s.id);
      if (!el || !s.look) continue;
      const css = getComputedStyle(el);
      Object.assign(s.look, {
        mask: css.maskImage || css.webkitMaskImage || 'none', shadow: css.boxShadow, border: css.borderTopWidth === '0px' && css.borderLeftWidth === '0px' ? '0px' : css.borderTopWidth,
        outline: css.outlineStyle === 'none' || css.outlineWidth === '0px' ? 'none' : css.outlineStyle,
        transform: [css.translate, css.scale, css.rotate].every((v) => v === 'none' || !v) ? 'none' : `${css.translate} ${css.scale} ${css.rotate}`,
      });
    }
    const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(getComputedStyle(document.body).backgroundColor);
    const background = rgb && Number(rgb[4] ?? 1) > 0 ? `#${[rgb[1], rgb[2], rgb[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}` : '#000000';
    return { spans, background };
  });
}

/* ── render ────────────────────────────────────────────────────────────── */

/**
 * The film (or a stretch of it) to `out`, layered. Returns what `render` returns.
 * @param {string[]} args @param {LayeredOptions} [opts]
 */
export async function renderLayered(args, opts = {}) {
  const started = Date.now();
  const stopping = new AbortController();
  const signal = opts.signal ? AbortSignal.any([opts.signal, stopping.signal]) : stopping.signal;
  if (signal.aborted) throw new Error('cancelled');
  const { film: target, at, range } = parseTarget(args);
  /* ADuDir: the rate asked for, else the film's own (adudir-film-fps.mjs) */
  const rate = frameRate(opts.fps ?? await defaultFps(target));
  if (at != null) throw new UsageError(`render takes a range (for example ${at}-${at + 2}), not one time`);
  if (opts.loudness != null && !isLoudness(opts.loudness)) throw new UsageError(`--loudness is a target from ${LOUDNESS_RANGE[0]} to ${LOUDNESS_RANGE[1]} LUFS, e.g. --loudness=-14 for online video`);
  const can = ffmpegAbilities();
  const hardware = opts.hardware ?? can.hardware;
  if (hardware && !can.hardware) throw new UsageError('this FFmpeg has no VideoToolbox (scale_vt, transpose_vt): render without --hardware');
  const hdr = !!opts.hdr;
  const codec = hdr ? 'hevc' : opts.codec ?? 'h264';
  /* ADUDIR_LAYERED_DEBUG=1: how long each part took, on stderr */
  const t0 = Date.now();
  const debug = process.env.ADUDIR_LAYERED_DEBUG ? (/** @type {string} */ what) => process.stderr.write(`  [layered ${((Date.now() - t0) / 1000).toFixed(1)} s] ${what}\n`) : () => {};
  const stage = (/** @type {string} */ s) => { debug(s); opts.onStage?.(s); };

  /* what the parts are drawn from (render-resume.mjs): the film, its footage (read by FFmpeg) and every file its pages
     asked for, as each was when first asked; one asked for and not there is '' */
  /** @type {Map<string, string>} */
  const used = new Map();
  const note = (/** @type {string} */ file) => { if (!used.has(file)) used.set(file, signature(file)); };
  const missed = (/** @type {string} */ file) => { if (!used.has(file)) used.set(file, ''); };
  const probe = await open(target, { ...(opts.root ? { root: opts.root } : {}), signal, swap: (/** @type {string} */ file) => { note(file); return null; }, missed });
  /** @type {import('playwright-core').Browser[]} */
  const browsers = [];
  /** @type {Array<{ close(): Promise<void> }>} */
  const servers = [];
  /** @type {import('node:child_process').ChildProcess[]} */
  const procs = [];
  const stopAll = () => { for (const p of procs) kill(p); for (const b of browsers) void b.close().catch(() => {}); };
  signal.addEventListener('abort', stopAll, { once: true });
  let work = '';
  let publication;
  /** @type {ReturnType<typeof chunkStore> | null} */
  let store = null;
  /* the parts joined and checked: a movie refused from here leaves no parts to join again */
  let joined = false;
  let ok = false;
  try {
    const { entry, dir, name, root, isFilm } = probe;
    if (!isFilm) throw new UsageError(`layered rendering is for a film (${FILM_FILE}), not a page: use adu-motion render`);
    const meta = probe.film.meta;
    const filmPath = join(root, decodeURI(entry));
    note(filmPath);
    const text = readFileSync(filmPath, 'utf8');
    const doc = readFilmFile(text).doc;
    if (!doc) throw new Error(`${FILM_FILE} could not be read`);
    const end = meta.duration ?? 0;
    const [from, to] = range ? [range[0], Math.min(range[1], end)] : [0, end];
    const f0 = frameAt(from, rate), f1 = frameAt(to, rate);
    const total = f1 - f0;
    if (total <= 0) throw new UsageError(`nothing to render between ${fmt(from)} and ${fmt(to)}`);
    debug('film opened');
    const { spans, background } = await filmFacts(probe.film.page);

    /* each picture file once */
    /** @type {Map<string, SourceFacts | null>} */
    const byFile = new Map();
    /** @type {Map<string, SourceFacts | null>} */
    const facts = new Map();
    for (const track of doc.tracks) for (const clip of track.clips) {
      const kind = kindOf(clip);
      if (kind !== 'video' && kind !== 'still') continue;
      const file = fileOf(root, entry, clip.src);
      note(file);
      if (!byFile.has(file)) byFile.set(file, probeSource(file));
      facts.set(clip.id, byFile.get(file) ?? null);
    }
    /* a stretch: the plan's frames count from the film's start; chunks outside it are not drawn */
    const plan = planLayers(doc, spans, facts, { rate, frames: f1, hdrOut: hdr, hardware, zscale: can.zscale, background });
    /* a chunk cut at the stretch's start keeps only the clips still showing there (one over before it has no frame in
       the chunk: its graph would end before it began — FFmpeg: Result too large) */
    const endsAt = new Map(plan.native.map((c) => [c.id, frameAt(c.end, rate)]));
    plan.chunks = plan.chunks.flatMap((c) => (c.to <= f0 ? [] : [{ ...c, from: Math.max(c.from, f0), clips: c.clips.filter((id) => (endsAt.get(id) ?? Infinity) > Math.max(c.from, f0)) }]));
    plan.spans.forEach((s, i) => { if (s.to <= f0) plan.chunks.forEach((c) => { c.spans = c.spans.filter((j) => j !== i); }); });
    opts.onPlan?.(plan);
    debug(`planned: ${plan.native.length} native, ${plan.spans.length} browser spans, ${plan.chunks.length} chunks${plan.fallbacks.length ? `; browser draws ${plan.fallbacks.map((f) => `${f.id} (${f.reason})`).join(', ')}` : ''}`);

    const out = resolve(opts.out ?? (range ? join(outDir(dir, 'render'), `${name}-${from}-${to}.mp4`) : join(dir, `${name}.mp4`)));
    /* EP41 F21: as the browser way: one there already is said before anything is drawn; --overwrite replaces it */
    if (!opts.overwrite && existsSync(out)) throw new UsageError(`${shown(out)} is there already: give another --out, or --overwrite to replace it once the new film is made`);
    mkdirSync(dirname(out), { recursive: true });
    if (!['.mp4', '.mov'].includes(extname(out).toLowerCase())) throw new UsageError('a layered render writes .mp4 or .mov');
    const soft = !hardware || opts.encoder === 'software';
    const encoder = encoderArgs(codec, hdr, soft ? (codec === 'hevc' ? 'libx265' : 'libx264') : codec === 'hevc' ? can.hevc : can.h264, plan.stage, rate, opts.bitrate, opts.crf);
    /* the composited parts, kept when the render stops (render-resume.mjs): the next layered render of the same thing
       with the same plan, encoder and files draws and composites only the parts not there */
    store = openChunks(opts.resume ? opts.resume.dir : outDir(dir, 'render'), outDir(dir, 'render'), opts.resume ? opts.resume.key : out, extname(out), {
      places: { here: dir, root }, resume: opts.resume !== false && !opts.keep });
    work = store.folder;
    const names = placeNames({ here: dir, root });
    const portable = (/** @type {unknown} */ v) => JSON.parse(JSON.stringify(v ?? null).split(JSON.stringify(root).slice(1, -1)).join('@root'));
    const colour = hdr ? 'hlg' : process.platform === 'win32' ? 'windows-chromium-sdr+hlg-chrome-17' : 'apple-709-display+hlg-chrome-17';
    store.start(settingsOf({ layered: true, colour, entry: names.name(filmPath), frames: [f0, f1], fps: rate.ffmpeg, hdr, codec, encoder, hardware, yuv444: !!opts.yuv444, background,
      plan: portable({ stage: plan.stage, chunks: plan.chunks, spans: plan.spans, bands: plan.bands, native: plan.native, fallbacks: plan.fallbacks }),
      subtitles: opts.subtitles?.cues?.length ? opts.subtitles : null, ext: extname(out).toLowerCase(), browser: probe.browser.version(), ffmpeg: ffmpegIdentity() }));
    const parts = plan.chunks.map((c) => ({ chunk: c, id: { a: c.from, b: c.to } }));
    const left = parts.filter((p) => !store?.done(p.id));
    const reused = parts.length - left.length;
    /* only the layers the parts left lay in are drawn */
    const drawPlan = { ...plan, chunks: left.map((p) => p.chunk) };
    publication = await createArtifactPublication(out, { signal, ownerId: opts.ownerId, replace: !!opts.overwrite });

    /* progress: browser frames, then composited frames (those of parts a stopped render made count as done) */
    const layerFrames = plan.spans.reduce((n, s, i) => (drawPlan.chunks.some((c) => c.spans.includes(i)) ? n + (s.to - s.from) : n), 0);
    const work_total = layerFrames + total;
    let done = parts.reduce((n, p) => (left.includes(p) ? n : n + p.chunk.to - p.chunk.from), 0);
    const tick = (/** @type {number} */ n) => { done += n; opts.onProgress?.(Math.min(done, work_total), work_total); };
    if (reused) debug(`${reused} of ${parts.length} parts made by a render that stopped`);

    /* the sound starts while the pictures are drawn */
    /** @type {Awaited<ReturnType<typeof mixAt>>} */
    let loud = null;
    const soundJob = (async () => {
      if (opts.silent) return null;
      const clips = await filmSound(probe, frameSeconds(f0, rate), frameSeconds(f0 + total, rate), { say: (line) => (opts.onProgress ? debug(line.trim()) : process.stderr.write(`${line}\n`)) });
      if (!clips.length) return null;
      const file = join(work, extname(out).toLowerCase() === '.mov' ? 'sound.wav' : 'sound.m4a');
      loud = await mixAt(mix, clips, frameSeconds(total, rate), file, extname(out).toLowerCase() === '.mov' ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'aac', '-b:a', '192k'],
        { loudness: opts.loudness, scratch: join(work, 'mix-float'), signal });
      return file;
    })();
    soundJob.catch(() => {});
    await probe.film.close();

    /* 1. the browser's layers, and 2. the chunks, at once: a chunk starts as soon as the layers it lays in are drawn */
    stage('rendering');
    if (reused) opts.onProgress?.(done, work_total);
    const drawing = drawLayers(drawPlan, { doc, text, root, entry, filmPath, work, browser: probe.browser, browsers, servers, procs, signal, workers: opts.workers, rate, tick, note, missed });
    const { layers } = drawing;
    drawing.all.then(() => debug('layers drawn'), () => {});
    const lut = hdr ? join(work, 'srgb-hlg.cube') : null;
    if (lut) writeFileSync(lut, srgbToHlgCube());
    /* the SDR footage's display curve (as Chrome shows a BT.709 video): written once */
    const display = hdr || (process.platform === 'win32' && !hardware) ? null : join(work, 'display.cube');
    if (display) writeFileSync(display, displayCube());
    /* HLG footage into an SDR film, as Chrome tone-maps it: written once */
    const hlg = hdr ? null : join(work, 'hlg-sdr.cube');
    if (hlg) writeFileSync(hlg, hlgChromeCube());
    /* the subtitles: each look once (a line, or a karaoke line's word), held for its frames */
    const stills = await subtitleStills(plan, f0, f1, opts.subtitles ?? null, { work, browser: probe.browser, signal, root });
    if (stills.length) debug(`subtitles: ${stills.length} stills`);
    /* each grade once, as a 1D LUT */
    /** @type {Map<string, string>} */
    const grades = new Map();
    for (const c of plan.native) if (c.grade && !grades.has(c.grade.id)) {
      const file = join(work, `${c.grade.id}.cube`);
      writeFileSync(file, gradeCube(c.grade.tables));
      grades.set(c.grade.id, file);
    }
    /* each vignette once per strength and picture size, as a grey mask */
    /** @type {Map<string, string>} */
    const vignettes = new Map(), masks = new Map();
    for (const c of plan.native) if (c.grade?.vignette) {
      const { w, h } = shownPicture(c), key = `${c.grade.vignette}-${w}x${h}`;
      if (!masks.has(key)) {
        const file = join(work, `vignette-${masks.size}.pgm`);
        writeFileSync(file, vignetteMask(c.grade.vignette, w, h));
        masks.set(key, file);
      }
      vignettes.set(c.id, masks.get(key));
    }
    const lanes = Math.max(1, Math.min(opts.encoders ?? (hardware ? 3 : Math.max(1, Math.floor(availableParallelism() / 4))), Math.max(1, left.length)));
    let next = 0;
    await Promise.all(Array.from({ length: lanes }, async () => {
      while (next < left.length) {
        if (signal.aborted) throw new Error('cancelled');
        const part = left[next++];
        await Promise.all(part.chunk.spans.map((i) => drawing.ready[i]));
        const g = chunkGraph(plan, part.chunk, (src) => fileOf(root, entry, src), layers, { hardware, background, lut, display, hlg, yuv444: opts.yuv444, grades: (id) => /** @type {string} */ (grades.get(id)), vignettes: (id) => /** @type {string} */ (vignettes.get(id)), stills });
        const began = Date.now();
        const frames = String(part.chunk.to - part.chunk.from), final = /** @type {NonNullable<typeof store>} */ (store).drawing(part.id);
        /* c5 11-12: a chunk that mixes footage and browser layers is laid in passes (chunkGraph), each handed on
           losslessly; only the last one's frames are counted */
        let previous = '';
        for (const [i, pass] of g.passes.entries()) {
          const last = i === g.passes.length - 1, file = last ? final : `${final}.pass${i}.mkv`;
          await runFfmpeg([...pass.inputs.map((a) => (a === PREVIOUS_PASS ? previous : a)), '-filter_complex', pass.graph, '-map', '[out]', '-r', rate.ffmpeg, '-fps_mode', 'cfr',
            '-frames:v', frames, ...(last ? encoder : ['-c:v', 'ffv1', '-level', '3']), '-an', file], { signal, procs, ...(last ? { onFrames: (n) => tick(n) } : {}) });
          if (previous) rmSync(previous, { force: true });
          previous = file;
        }
        /* whole: kept for a render that stops after it (its layers and footage are noted with it) */
        /** @type {NonNullable<typeof store>} */ (store).finished(part.id, used);
        debug(`chunk ${part.chunk.from}-${part.chunk.to} (${part.chunk.clips.length} clips, ${part.chunk.spans.length} layers) in ${((Date.now() - began) / 1000).toFixed(1)} s`);
      }
    }));
    await drawing.all;

    /* 3. the parts joined, the sound put in, checked, published */
    stage('encoding');
    writeFileSync(join(work, 'list.txt'), parts.map((p) => `file '${basename(/** @type {NonNullable<typeof store>} */ (store).file(p.id))}'`).join('\n'));
    const video = join(work, `video${extname(out)}`);
    await runFfmpeg(['-f', 'concat', '-safe', '0', '-i', join(work, 'list.txt'), '-c', 'copy', video], { signal, procs });
    stage('audio');
    const sound = await soundJob;
    debug('sound mixed');
    const faststart = extname(out).toLowerCase() === '.mp4' ? ['-movflags', '+faststart'] : [];
    /* the colour said in the stream itself, as render does (a concat can drop what the encoder wrote) */
    const tag = codec === 'hevc'
      ? ['-tag:v', 'hvc1', '-bsf:v', `hevc_metadata=colour_primaries=${hdr ? 9 : 1}:transfer_characteristics=${hdr ? 18 : 1}:matrix_coefficients=${hdr ? 9 : 1}:video_full_range_flag=0`]
      : ['-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0'];
    await runFfmpeg(sound ? ['-i', video, '-i', sound, '-map', '0:v', '-map', '1:a', '-c', 'copy', ...tag, ...faststart, publication.file]
      : ['-i', video, '-c', 'copy', ...tag, ...faststart, publication.file], { signal, procs });
    joined = true;
    const artifact = await publication.publish(async (file) => {
      stage('validating');
      const proof = await validateVideoArtifact(file, { signal, expected: { frames: total, duration: frameSeconds(total, rate), fps: rate.ffmpeg, audio: !!sound, width: plan.stage.w, height: plan.stage.h } });
      stage('publishing');
      return proof;
    });
    ok = true;
    const seconds = (Date.now() - started) / 1000;
    const nativeCount = plan.native.length, browserCount = plan.fallbacks.length;
    return {
      out, artifact, plan: opts.onPlan ? plan : { native: plan.native.length, spans: plan.spans.length, chunks: plan.chunks.length, fallbacks: plan.fallbacks },
      lines: [
        `→ ${shown(out)}`,
        `  ${total} frames · ${fmt(to - from)} at ${rate.fps} fps · ${plan.stage.w}×${plan.stage.h} · layered (${hardware ? 'VideoToolbox' : 'software'}${hdr ? ', HLG' : ''}) · ${seconds.toFixed(1)} s`,
        `  footage drawn by FFmpeg: ${nativeCount} clip${nativeCount === 1 ? '' : 's'}; by the browser: ${layerFrames} frame${layerFrames === 1 ? '' : 's'} of ${plan.spans.length} layer span${plan.spans.length === 1 ? '' : 's'}`,
        ...(browserCount ? [`  footage the browser draws: ${plan.fallbacks.map((f) => `${f.id} (${f.reason})`).join(', ')}`] : []),
        ...loudnessLines(opts.loudness, loud, opts.silent),
        ...(reused ? [`  ${reused} of ${parts.length} parts were made by a render that stopped, and used`] : []),
      ],
    };
  } catch (error) {
    stopping.abort();
    throw error;
  } finally {
    signal.removeEventListener('abort', stopAll);
    await Promise.allSettled(browsers.map((b) => b.close()));
    await Promise.allSettled(servers.map((s) => s.close()));
    /* a render that ended takes its parts away, and so does one whose joined movie was refused; one that stopped
       (cancelled, an error, the app quit) keeps the parts it finished for the next. `keep`: everything stays, to look at */
    if (store && !opts.keep) store.close(ok || joined);
    await publication?.dispose();
    await probe.close();
  }
}

/**
 * The encoder for the film's parts: the same settings in every part, so they join without re-encoding. Hardware
 * encoders get a bit rate for the picture's size (VideoToolbox has no constant quality on every Mac).
 * @param {'h264' | 'hevc'} codec @param {boolean} hdr @param {string} encoder @param {{ w: number, h: number }} stage
 * @param {import('./frame-rate.mjs').FrameRate} rate @param {number} [bitrate]
 */
export function encoderArgs(codec, hdr, encoder, stage, rate, bitrate, crf) {
  const bits = bitrate ?? Math.round(stage.w * stage.h * rate.fps * (codec === 'hevc' ? 0.16 : 0.24));
  const gop = String(Math.max(1, Math.round(rate.fps * 2)));
  const tags = hdr ? ['-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc', '-color_range', 'tv']
    : ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'];
  const rateControl = ['-b:v', String(bits), '-maxrate', String(Math.round(bits * 1.5)), '-bufsize', String(bits * 2)];
  if (encoder === 'h264_videotoolbox') return ['-c:v', encoder, '-profile:v', 'high', ...rateControl, '-g', gop, '-allow_sw', '0', ...tags];
  if (encoder === 'hevc_videotoolbox') return ['-c:v', encoder, '-profile:v', hdr ? 'main10' : 'main', ...rateControl, '-g', gop, '-tag:v', 'hvc1', ...tags];
  if (encoder === 'libx265') return ['-c:v', encoder, '-preset', 'medium', '-crf', String(crf ?? 18), '-x265-params', `keyint=${gop}`, ...(hdr ? ['-profile:v', 'main10'] : []), '-tag:v', 'hvc1', ...tags];
  return ['-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf ?? 16), '-g', gop, ...tags];
}

/* adudir-83 11-11: a part with a dozen inputs and its overlay chain once sat for over ten minutes on 1.7 s of CPU, writing
   nothing. A run that writes no frame for this long is stopped and said, not waited on for ever. */
export const FFMPEG_STALL_MS = Number(process.env.ADU_MOTION_FFMPEG_STALL_MS) > 0 ? Number(process.env.ADU_MOTION_FFMPEG_STALL_MS) : 180_000;
/**
 * Run FFmpeg; `onFrames` is told how many more frames it has written as it goes.
 * @param {string[]} args @param {{ signal: AbortSignal, procs: import('node:child_process').ChildProcess[], onFrames?: (n: number) => void, stallMs?: number }} o
 */
export function runFfmpeg(args, o) {
  return new Promise((done, fail) => {
    if (o.signal.aborted) { fail(new Error('cancelled')); return; }
    const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-progress', 'pipe:1', '-nostats', ...args],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    o.procs.push(proc);
    let err = '', last = 0, written = 0, moved = Date.now(), stalled = false;
    const stallMs = o.stallMs ?? FFMPEG_STALL_MS;
    const watch = setInterval(() => {
      if (Date.now() - moved < stallMs) return;
      stalled = true; clearInterval(watch);
      try { proc.kill('SIGKILL'); } catch { /* gone */ }
    }, Math.min(5_000, Math.max(50, stallMs / 4)));
    proc.stderr?.on('data', (d) => { err = (err + d).slice(-4000); });
    proc.stdout?.on('data', (d) => {
      const m = [...String(d).matchAll(/^frame=(\d+)/gm)].at(-1);
      if (m) { const n = Number(m[1]); if (n > last) { o.onFrames?.(n - last); last = n; moved = Date.now(); } }
      /* sound-only runs write no frames: time written counts as moving too */
      const t = [...String(d).matchAll(/^out_time_us=(\d+)/gm)].at(-1);
      if (t && Number(t[1]) > written) { written = Number(t[1]); moved = Date.now(); }
    });
    proc.on('error', (e) => { clearInterval(watch); fail(new Error(`ffmpeg: ${e.message}`)); });
    proc.on('close', (code) => {
      clearInterval(watch);
      o.procs.splice(o.procs.indexOf(proc), 1);
      if (o.signal.aborted) fail(new Error('cancelled'));
      else if (stalled) fail(new Error(`ffmpeg stalled: no frame written for ${Math.round(stallMs / 1000)} s (${last} written); stopped`));
      else if (code === 0) done(undefined);
      else fail(new Error(`ffmpeg: ${err.trim().split('\n').slice(-6).join('\n') || `exit ${code}`}`));
    });
  });
}

/* ── subtitles ─────────────────────────────────────────────────────────── */

/**
 * The subtitles over frames [f0, f1) as transparent PNG stills, each look drawn once by the browser (the installed fonts,
 * as the editor and an export's burn-in draw them).
 * @param {LayeredPlan} plan @param {number} f0 @param {number} f1 @param {LayeredOptions['subtitles']} subtitles
 * @param {{ work: string, browser: import('playwright-core').Browser, signal: AbortSignal, root: string }} o
 * @returns {Promise<{ from: number, to: number, file: string }[]>}
 */
async function subtitleStills(plan, f0, f1, subtitles, o) {
  if (!subtitles?.cues?.length || !subtitles.style?.on) return [];
  const { filmSubtitleFrameHtml, filmSubtitleFaceCss } = await import('../studio/server/film-subtitle.mjs');
  /* ADuDir (EP41 R5): a project font the style names, its file inlined (the stills' page has no address of its own) */
  const faces = subtitles.fonts?.length ? filmSubtitleFaceCss(subtitles.fonts, subtitles.style, (path) => fontData(join(o.root, ...path.split('/')))) : '';
  const runs = stillRuns(f0, f1, (f) => filmSubtitleFrameHtml(subtitles.cues, subtitles.style, plan.stage, frameSeconds(f, plan.rate) * 1000));
  if (!runs.length) return [];
  /* each look is a still because the subtitle's picture is its HTML at that moment (film-subtitle.mjs: a karaoke word
     is a color, a box or a scale, never a CSS animation). A look that moves by itself could not be a still: said, not
     drawn wrong */
  const moving = runs.find((r) => /\banimation\b|\btransition\b|@keyframes/i.test(r.look));
  if (moving) throw Object.assign(new Error('这个字幕样式带 CSS 动画，分层渲染画不了：请改用兼容方式导出'), { code: 'layered_subtitle_animation' });
  const context = await o.browser.newContext({ viewport: { width: plan.stage.w, height: plan.stage.h }, deviceScaleFactor: 1, extraHTTPHeaders: { [SEALED_GATE_HEADER]: sealedGate() } });
  try {
    const page = await context.newPage();
    /* one page, each look put into it: the fonts are loaded once */
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent;width:${plan.stage.w}px;height:${plan.stage.h}px;overflow:hidden}\n${faces}</style></head><body><div id="look" style="position:relative;width:${plan.stage.w}px;height:${plan.stage.h}px"></div></body></html>`);
    /** @type {Map<string, string>} */
    const drawn = new Map();
    for (const run of runs) {
      if (o.signal.aborted) throw new Error('cancelled');
      if (drawn.has(run.look)) continue;
      await page.evaluate(async (html) => {
        const el = /** @type {HTMLElement} */ (document.getElementById('look'));
        el.innerHTML = html;
        void el.offsetHeight;
        await document.fonts.ready;
      }, run.look);
      const file = join(o.work, `subtitle-${String(drawn.size).padStart(4, '0')}.png`);
      writeFileSync(file, await page.screenshot({ omitBackground: true, type: 'png' }));
      drawn.set(run.look, file);
    }
    return runs.map((r) => ({ from: r.from, to: r.to, file: /** @type {string} */ (drawn.get(r.look)) }));
  } finally {
    await context.close().catch(() => {});
  }
}

/** ADuDir: a font file as a data: address (none when it cannot be read: the face falls back). @param {string} file */
function fontData(file) {
  const type = { '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf' }[extname(file).toLowerCase()] ?? 'application/octet-stream';
  try { return `data:${type};base64,${readFileSync(file).toString('base64')}`; } catch { return 'data:,'; }
}

/* ── the browser's layers ──────────────────────────────────────────────── */

/**
 * Each browser span drawn into a .mov of PNG frames (transparent where nothing is drawn), by several browsers at once.
 * A band is drawn from its own composition.html, which holds only its clips, served in place of the film's (same
 * folder, so everything its head and pages ask for is where it is), so nothing else is loaded or decoded.
 * @returns {Promise<(LayerFile | null)[]>}
 */
function drawLayers(plan, o) {
  /** @type {(LayerFile | null)[]} */
  const layers = plan.spans.map(() => null);
  /** @type {Array<{ resolve: () => void, reject: (e: unknown) => void }>} */
  const settle = [];
  const ready = plan.spans.map((_, i) => new Promise((resolve, reject) => { settle[i] = { resolve: () => resolve(undefined), reject }; }));
  for (const p of ready) p.catch(() => {});
  const all = drawEach(plan, o, layers, settle).then(
    () => { for (const s of settle) s.resolve(); },
    (error) => { for (const s of settle) s.reject(error); throw error; });
  all.catch(() => {});
  return { layers, ready, all };
}

/**
 * A band's film: its own clips on their tracks, every other clip and every sound left out, but the music clips that
 * keep beats, silent (a 卡点特效 the browser draws hits on them). @param {{ stage: unknown, tracks: any[] }} doc @param {Set<string>} keep
 */
export function bandFilm(doc, keep) {
  return { stage: doc.stage, tracks: doc.tracks.map((t) => ({ ...t, clips: t.clips.flatMap((/** @type {any} */ c) => (keep.has(c.id) && kindOf(c) !== 'sound' ? [c] : c.attrs?.[BEATS_ATTR] ? [{ ...c, volume: 0 }] : [])) })) };
}

/** @returns {Promise<void>} */
async function drawEach(plan, o, layers, settle) {
  const needed = plan.spans.map((_, i) => plan.chunks.some((c) => c.spans.includes(i)));
  if (!needed.some(Boolean)) return;
  /* a band's film: its clips on their tracks, every other clip and every sound left out — but the music's beats (c5
     11-12: a 卡点特效 flash or zoom the browser draws hits on the beats kept on the film's music clips; without them
     the band's footage came out with no hit at all). Those clips stay, silent: nothing is heard from a frame drawn. */
  /** @type {Map<number, { url: string }>} */
  const sites = new Map();
  for (const bi of new Set(plan.spans.map((s) => s.band))) {
    const keep = new Set(plan.bands[bi].parts.flatMap((p) => p.clips));
    const value = bandFilm(o.doc, keep);
    const file = join(o.work, `band-${bi}.html`);
    writeFileSync(file, filmHtml(value, o.text));
    /* footage the browser draws seeks fast in a copy (as render does) */
    const videos = value.tracks.flatMap((t) => t.clips).filter((c) => kindOf(c) === 'video').map((c) => fileOf(o.root, o.entry, c.src));
    let copies = new Map();
    if (videos.length) copies = await browserCopies(o.browser, (await ensureSite(o, sites, -1, null)).url, o.root, [...new Set(videos)], { signal: o.signal, slow: true, cacheRoot: dirname(o.filmPath) }).catch(() => new Map());
    const swap = (/** @type {string} */ asked) => { o.note?.(asked); return asked === o.filmPath ? file : copies.get(asked) ?? null; };
    const site = await serve(o.root, { swap, missed: o.missed });
    o.servers.push(site);
    sites.set(bi, site);
  }
  /* in film order: the first chunks wait the least */
  const jobs = plan.spans.map((s, i) => ({ s, i })).filter(({ i }) => needed[i]).sort((a, b) => a.s.from - b.s.from);
  const frames = jobs.reduce((n, j) => n + (j.s.to - j.s.from), 0);
  const wanted = Math.max(1, Math.min(o.workers ?? defaultWorkers(), jobs.length, Math.ceil(frames / 30)));
  /* EP41 (c5): the machine's browsers, from its one queue (adudir-machine-queue.mjs) */
  const { acquire } = await import('./adudir-machine-queue.mjs');
  const lease = await acquire({ label: 'layered render', browsers: wanted, signal: o.signal, say: (line) => console.error(`  ${line}`) });
  const workers = lease.browsers;
  let next = 0;
  try {
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const browser = w === 0 ? o.browser : await launch();
    if (w > 0) o.browsers.push(browser);
    /** @type {Map<number, FilmPage>} */
    const pages = new Map();
    try {
      while (next < jobs.length) {
        if (o.signal.aborted) throw new Error('cancelled');
        const { s, i } = jobs[next++];
        let film = pages.get(s.band);
        if (!film) {
          film = await FilmPage.open(browser, /** @type {{ url: string }} */ (sites.get(s.band)).url, FILM_FILE, { transparent: true, viewport: { width: plan.stage.w, height: plan.stage.h } });
          await film.page.addStyleTag({ content: 'html, body { background: transparent !important; }' });
          pages.set(s.band, film);
        }
        const file = join(o.work, `layer-${String(i).padStart(4, '0')}.mov`);
        /* ADuDir (EP42): a span that fails fails the export: the other browsers take no more spans */
        try { await drawSpan(film, s, file, o); } catch (error) { next = jobs.length; throw error; }
        layers[i] = { file, from: s.from, to: s.to };
        settle[i].resolve();
      }
    } finally {
      await Promise.allSettled([...pages.values()].map((p) => p.close()));
    }
  }));
  } finally { lease.release(); }
}

/** A server of the project as it is, for making seekable copies. */
async function ensureSite(o, sites, key) {
  if (sites.has(key)) return sites.get(key);
  const site = await serve(o.root, {});
  o.servers.push(site);
  sites.set(key, site);
  return site;
}

/** Frames [from, to) of a band, as PNG (transparent), into a .mov without re-encoding them. */
async function drawSpan(film, s, file, o) {
  const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', o.rate.ffmpeg, '-i', '-', '-c:v', 'copy', file],
    { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  o.procs.push(proc);
  let err = '';
  proc.stderr?.on('data', (d) => { err = (err + d).slice(-2000); });
  const closed = new Promise((done, fail) => proc.on('close', (code) => (code === 0 ? done(undefined) : fail(new Error(`ffmpeg (layer): ${err.trim() || `exit ${code}`}`)))));
  closed.catch(() => {});
  proc.stdin?.on('error', () => {});
  try {
    const { width, height } = film.meta;
    for (let f = s.from; f < s.to; f++) {
      if (o.signal.aborted) throw new Error('cancelled');
      await film.seek(frameSeconds(f, o.rate));
      const { data } = await film.drawing(film.cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 }, fromSurface: true, optimizeForSpeed: true }),
        60_000, 'the picture did not come within 60 s');
      const buf = Buffer.from(data, 'base64');
      if (!proc.stdin?.write(buf)) await new Promise((r) => proc.stdin?.once('drain', r));
      o.tick(1);
    }
    proc.stdin?.end();
    await closed;
  } catch (error) {
    kill(proc);
    throw error;
  } finally {
    o.procs.splice(o.procs.indexOf(proc), 1);
  }
  const standing = standingProblems(film);
  if (standing.length) throw new Error(`render content failed: ${problemSummary(standing).slice(0, 2000)}`);
}

/** A browser for every two cores, with 3 GB of memory each, up to 6 (render.mjs: the same reckoning). */
function defaultWorkers(threads = availableParallelism(), memory = totalmem()) {
  return Math.max(1, Math.min(6, Math.floor(threads / 2), Math.floor(memory / (3 * 2 ** 30))));
}
