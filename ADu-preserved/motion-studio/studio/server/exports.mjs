// @ts-check
/**
 * Exports: the film as a video (any codec this machine's ffmpeg encodes, any delivery frame), its sound (the
 * mix and stems), a poster or scene stills, its subtitles as files, slides, or its timeline for an editing program.
 * One at a time, in the order asked, each cancellable. A video export is `adu-motion render` itself and the sound is the
 * same mix, so what Studio exports is what the agent checked with `look` and `render`.
 *
 * Files go to the exports folder (the Desktop, <ADUDIR_MOTION_HOME>/exports when that is set, or ADUDIR_MOTION_EXPORTS), or a
 * folder the person chose, named after the project, never over an earlier one.
 *
 * What an export asks (POST exports, one ask or `{ jobs: [ask…], folder? }`):
 *
 *   { kind: 'video', codec?, frame?, fill?, shortEdge?, fps?, quality?, audio?, clip?, scale?, preset?, sidecar?, loudness? }
 *       codec    h264 (default) | hevc | vp9 | prores422hq | prores4444 | hevc_alpha | png (a zipped PNG sequence);
 *                vp9, prores4444, hevc_alpha and png keep transparency
 *       frame    native (default), or a ratio W:H from 1:4 to 4:1 (16:9, 9:16, 4:5, 2.39:1…): a delivery frame around
 *                the film, which is fitted with bars (fill: 'contain', default), fills it and is cropped (fill: 'cover'),
 *                or is fitted with its own picture blurred in the bars (fill: 'blur')
 *       shortEdge the picture's short side in pixels (default: the film's own size)
 *       clip     only this clip of composition.html (by id), from its start, at the stage's size × `scale` (default 1)
 *       preset   a platform's name, for the file name
 *       sidecar  'srt' | 'vtt': the subtitles as a file beside the video too
 *       loudness the sound brought to this many LUFS (-70 to -5), true peaks under -1 dBTP (render --loudness,
 *                src/loudness.mjs); none: as mixed
 *   (总指挥 11-17, 用户：「去掉 gif 导出」: there is no GIF; `kind: 'gif'` is refused, never made as another format)
 *   { kind: 'audio', format?: 'wav' | 'm4a' | 'mp3', mix?: boolean (default true), stems?: boolean, loudness? }
 *       mix: `<name> - mix`; stems: voice, music, sound effects and the footage's own sound, each its own file
 *       (ADuDir: `loudness` brings the mix to it as a video's; the stems stay as mixed, so they still add up)
 *       (`<name> - voice`…), a sound grouped by where it is (assets/audio/music/…, assets/audio/sfx/…, anything
 *       else is voice) and a video's sound as the footage's (nle.mjs soundStem)
 *   { kind: 'stills', format?: 'png' | 'jpg', frame?, fill?, shortEdge?, at?: number[] }
 *       one frame from the middle of each picture clip (or at the seconds `at`), zipped when there are several
 *   { kind: 'poster', format?, frame?, fill?, shortEdge?, at?: number }   one frame (default: the middle)
 *   { kind: 'subtitles', format?: 'srt' (default) | 'vtt' | 'txt' }   the film's subtitle cues as a file (txt: a
 *       plain transcript); refused when the film has none
 *   { kind: 'slides', format?: 'pptx' (default) | 'pdf', frame?, fill?, shortEdge? (default 1080), at?: number[] }
 *       the scene stills bound as a deck (the scene's name in the speaker notes) or a PDF, one page each
 *   { kind: 'nle', format?: 'xml' (default) | 'fcpxml' | 'jianying' | 'capcut', fps? (snapped to 23.976, 24, 25, 29.97, 30, 50, 59.94 or 60;
 *     default 30), audio?: 'clips' (default) | 'stems', media?: 'copy' (default) | 'link', subtitles?: boolean (default true) }
 *       a folder an editing program opens (see nle.mjs): `<name>.xml` (xmeml: Premiere Pro, DaVinci Resolve) or `<name>.fcpxml` (Final Cut Pro), each
 *       web page rendered to a ProRes 4444 with alpha in media/, footage, stills and sounds cloned there (`link`:
 *       pointed at where they are), the sound as clips or as mixed stems, `<name>.srt` when there are subtitles.
 *       FCPXML also includes subtitles as editable Basic Title clips above the picture tracks.
 *       `jianying`, `capcut`: the same timeline as a 剪映 or CapCut draft (see jianying.mjs), made in the app's drafts folder when this
 *       computer has one (else in the exports folder, to be moved there), its subtitles a text track.
 *       Not offered for now (NLE_EXPORTS_OFFERED): refused with NLE_EXPORTS_OFF.
 *
 *   { kind: 'project', parts?: ('history' | 'chat' | 'logs')[], as?: 'zip' (default) | 'folder' }
 *       the project itself, to hand on or keep (see projectFiles): its work always, the parts asked besides; a zip
 *       holding the project's folder, or the folder itself, opened as a project like any other
 *
 * Any of them but the project also takes `range: [from, to]` (seconds; not stills, posters, slides or nle) and `label` (how the
 * person's list names it); those with a picture (not one clip alone) take `burnSubtitles: true`, the subtitles drawn
 * into the picture as the editor shows them (captions.mjs: the cues and the person's style). `folder`: an absolute
 * path (or ~/…) to write to instead of the exports folder.
 */
import { clipVolumeEnvelope, volumeAt, volumeEnvelopeFilter } from '../../src/adudir-volume-envelope.mjs';
import { bakeEnvelope, DUCK_RATE } from '../../src/adudir-duck.mjs';
import { fillBlur } from '../../src/adudir-canvas-fill.mjs'; // ADuDir: blurred bars, as a canvas background blurs.
import { sealedAccess } from '../../src/adudir-sealed.mjs';
import { execFile, fork, spawn } from 'node:child_process';
import { withMotionResources, currentMotionResourceUnits, RESOURCE_BUDGET_PROFILE } from '../../src/adudir-resource-budget.mjs';
import { randomBytes } from 'node:crypto';
import { constants as fsConstants, existsSync, readFileSync, statSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir, userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { libraryFile } from '../../src/adudir-sfx-library.mjs';
import { defaultFps } from '../../src/adudir-film-fps.mjs';
import { fileURLToPath } from 'node:url';
import { FilmPage, launch } from '../../src/host.mjs';
import { filmSound, kill as killProcess, mix, open, resolveDucks } from '../../src/shared.mjs';
import { FILM_FILE, clipFade, filmHtml, fittedFade, kindOf, pictureRect, readFilmFile } from '../../src/film-doc.mjs';
// ADuDir: upstream #61 shares the prepared NLE plan and the existing export snapshot/render pipeline.
import { fcpxmlDocument } from './fcpxml.mjs';
import { NLE_FPS, nleFps, ownLook, planNleTimeline, probeSource, soundStem, xmemlDocument } from './nle.mjs';
import { markHevcStraightAlpha } from './hevc-alpha.mjs';
import { alphaCompositeFilter } from '../../src/alpha-composite.mjs';
import { draftsRoot, jianyingDraft } from './jianying.mjs';
import { slidesPdf, writePptx } from './slides.mjs';
import { subtitlesForExport } from './captions.mjs';
import { filmSubtitleCuesInRange, filmSubtitleFaceCss, filmSubtitleShown, filmSubtitleSrt, filmSubtitleTranscript, filmSubtitleVtt } from './film-subtitle.mjs';
import { projectFonts } from './project-fonts.mjs'; // ADuDir (EP41 R5): project fonts a subtitle style names
import { zipFiles } from './zip.mjs';
import { inProject } from './files.mjs';
import { PROJECT_PARTS, TOOL_DIR } from './projects.mjs';
import { copyWritable, createExportPublication, recoverExportPublications } from './adudir-export-publication.mjs';
import { longBlackSaid, scanLongBlack } from '../../src/adudir-render-verify.mjs';
import { ensureFolder } from '../../src/artifact-publication.mjs';
import { createExportAttempts, exportFailureCode } from './export-attempts.mjs';
import { ffmpegAbilities } from '../../src/adudir-layered-render.mjs';
import { isLoudness, LOUDNESS_RANGE, mixAt } from '../../src/loudness.mjs';
import { holdPreviews } from './preview-cache.mjs';

/** ADuDir: the bits a frame's pixels get in a layered export, by quality (the browser path's own table is deliveryEncoding's). */
const LAYERED_BITS = { standard: 0.16, high: 0.24, master: 0.36 };

/**
 * ADuDir: whether a video export is layered (src/adudir-layered-render.mjs). Asked for, it is; `render: 'browser'` never.
 * Otherwise v1 makes it the default only where it has been checked: a VLOG's film (its scenes, vlog-scenes.json), on a
 * Mac with VideoToolbox, H.264 or HEVC at the film's own frame and size, the whole film. A template's film stays on the
 * browser path until it has been compared frame by frame.
 * @param {string} root @param {VideoAsk} ask @param {{ w: number, h: number }} stage
 */
export function layeredExport(root, ask, stage) {
  if (ask.render === 'browser') return false;
  if (ask.render === 'layered' || ask.hdr) return true;
  const codec = ask.codec ?? 'h264';
  return process.platform === 'darwin' && (codec === 'h264' || codec === 'hevc') && !ask.clip && (ask.frame ?? 'native') === 'native'
    && ask.scale === undefined && (ask.shortEdge === undefined || ask.shortEdge === Math.min(stage.w, stage.h))
    && existsSync(join(root, TOOL_DIR, 'vlog-scenes.json')) && ffmpegAbilities().hardware;
}

/** Under a test (vitest, node --test, and what they start). */
const underTest = () => Boolean(process.env.VITEST || process.env.NODE_TEST_CONTEXT);

/**
 * ADuDir (11-09, the person's Desktop filled with 112 「Curve」 exports a test left): a test never exports into the
 * person's home, the Desktop above all, whatever its env says or forgets to say. Their real home, not $HOME (a test
 * may move that). @param {string} folder @param {{ desktopOnly?: boolean }} [o]
 */
export function refuseHomeUnderTest(folder, { desktopOnly = false } = {}) {
  if (!underTest()) return folder;
  const home = resolve(userInfo().homedir), at = resolve(folder), desktop = join(home, 'Desktop');
  /* a folder a test names itself may be its checkout's, under the home: only the home itself and its Desktop then */
  const refused = desktopOnly ? at === home || at === desktop || at.startsWith(desktop + sep) : at === home || at.startsWith(home + sep);
  if (refused) {
    throw new Error(`a test exported into the person's home (${at}): set ADUDIR_MOTION_EXPORTS to a temporary folder (or pass { folder })`);
  }
  return folder;
}

/**
 * The exports folder: ADUDIR_MOTION_EXPORTS (the desktop app's 导出位置), else `exports` in ADUDIR_MOTION_HOME when that is
 * set (a Studio kept apart, for work on the engine itself, leaves nothing in the person's own folder), else the Desktop,
 * where a file just made is found. Under a test, never the person's home (refuseHomeUnderTest).
 */
export const exportsRoot = () => refuseHomeUnderTest(process.env.ADUDIR_MOTION_EXPORTS
  || (process.env.ADUDIR_MOTION_HOME ? join(process.env.ADUDIR_MOTION_HOME, 'exports') : '')
  || join(homedir(), 'Desktop'));

/**
 * A folder on a drive that is not there (/Volumes/2T 02 unplugged): said, never made on the start-up disk in its place
 * (mkdir would make /Volumes/2T 02 an ordinary folder) and never the Desktop instead. @param {string} folder
 */
export function driveThere(folder) {
  const drive = process.platform === 'darwin' ? /^\/Volumes\/([^/]+)/.exec(resolve(folder)) : null;
  if (drive && !existsSync(`/Volumes/${drive[1]}`)) {
    throw new ExportError(`导出位置 ${folder} 所在的磁盘「${drive[1]}」没有接上：接上它，或在设置里换一个导出位置`, 409);
  }
  return folder;
}

/**
 * @typedef {'h264' | 'hevc' | 'vp9' | 'prores422hq' | 'prores4444' | 'hevc_alpha' | 'png'} VideoCodec
 * @typedef {'native' | `${number}:${number}`} FrameId
 * @typedef {'standard' | 'high' | 'master'} Quality
 * @typedef {'contain' | 'cover' | 'blur'} Fill
 * @typedef {{ frame?: FrameId, fill?: Fill, burnSubtitles?: boolean }} Framing
 * @typedef {Framing & { kind: 'video', codec?: VideoCodec, shortEdge?: number, scale?: number,
 *   fps?: number, quality?: Quality, bitrate?: number, audio?: boolean, clip?: string, preset?: string, sidecar?: 'srt' | 'vtt', hardware?: boolean,
 *   hdr?: boolean, render?: 'layered' | 'browser', loudness?: number }} VideoAsk
 *   ADuDir: `render` how the picture is made: `layered` (footage by FFmpeg/VideoToolbox, pages by the browser as layers:
 *   src/adudir-layered-render.mjs), `browser` (every frame by the browser, the compatible way); without it, layered for
 *   a VLOG's film on a Mac (layeredExport). `hdr`: a layered HEVC export keeps HLG.
 * @typedef {{ kind: 'audio', format?: 'wav' | 'm4a' | 'mp3', mix?: boolean, stems?: boolean, loudness?: number }} AudioAsk
 * @typedef {Framing & { kind: 'stills', format?: 'png' | 'jpg', shortEdge?: number, at?: number[] }} StillsAsk
 * @typedef {Framing & { kind: 'poster', format?: 'png' | 'jpg', shortEdge?: number, at?: number }} PosterAsk
 * @typedef {{ kind: 'subtitles', format?: 'srt' | 'vtt' | 'txt' }} SubtitlesAsk
 * @typedef {Framing & { kind: 'slides', format?: 'pptx' | 'pdf', shortEdge?: number, at?: number[] }} SlidesAsk
 * @typedef {{ kind: 'nle', format?: 'xml' | 'fcpxml' | 'jianying' | 'capcut', fps?: number, audio?: 'clips' | 'stems', media?: 'copy' | 'link', subtitles?: boolean }} NleAsk
 * @typedef {{ kind: 'project', parts?: ProjectPart[], as?: 'zip' | 'folder' }} ProjectAsk
 * @typedef {typeof PROJECT_PARTS[number]} ProjectPart
 * @typedef {VideoAsk | AudioAsk | StillsAsk | PosterAsk | SubtitlesAsk | SlidesAsk | NleAsk | ProjectAsk} ExportSpec
 * @typedef {ExportSpec & { range?: [number, number], label?: string }} ExportAsk
 * @typedef {import('./film-subtitle.mjs').FilmSubtitleCue} Cue
 * @typedef {import('./film-subtitle.mjs').FilmSubtitleStyle} SubtitleStyle
 * @typedef {'preparing' | 'audio' | 'rendering' | 'encoding' | 'copying' | 'finishing' | 'validating' | 'publishing'} ExportPhase
 * @typedef {{ id: string, project: string, name: string, label: string, kind: ExportSpec['kind'], ask: ExportAsk,
 *   status: 'waiting' | 'running' | 'done' | 'failed' | 'cancelled', progress: number, phase: ExportPhase | null,
 *   framesDone: number, framesTotal: number, rate: number, etaMs: number | null, encoder: string | null,
 *   out?: string, outputs: string[], bytes: number | null, alpha: { any: boolean } | null, error?: string, cancelling?: boolean,
 *   at: number, startedAt: number | null, finishedAt: number | null, draftsRefused?: string, priority?: 'user' | 'assistant',
 *   artifacts?: import('../../src/artifact-publication.mjs').ArtifactReceipt[], receiptPath?: string,
 *   execution?: import('./export-attempts.mjs').ExportBudget, errorCode?: string, render?: 'layered' | 'browser',
 *   reservation?: boolean, queueOrder?: number, resources?: {profile:string,units:number,waitedMs:number},
 *   waitingFor?: string | null, lanes?: ExportLanes,
 *   longBlack?: { from: number, to: number, long: number }[], notice?: string }} ExportJob
 * @typedef {{ asked: number, current: number, heldBy: { label: string, pid: number, browsers: number, started: number }[], why?: 'held' | 'memory' | 'launch' | 'chunks' | null, since: number }} ExportLanes
 *   ADuDir (c5 11-09): the browsers a video export draws with: asked for, drawing now, who holds the rest (empty when it
 *   has them all), since when (ms) it has this many
 * @typedef {{root:string, digest?:string, bytes?:number, verify?(signal?:AbortSignal):Promise<string>, remove():Promise<void>}} ExportSnapshot
 */

export class ExportError extends Error {
  /** @param {string} message @param {number} status */
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * 总指挥 11-17 (用户：「导出第三方工程都暂时隐藏」): an export for another editing program (`kind: 'nle'`: Premiere ·
 * 达芬奇 XML, Final Cut Pro, 剪映, CapCut) is not offered for now, however it is asked for (the app, `adu-motion`, an
 * agent's MCP tools): the engine says so and makes nothing else instead. The code stays: true brings them back (with
 * MOTION_NLE_EXPORTS in frontend/lib/motion-film/nle-exports.ts, the app's export window and its IPC).
 */
export const NLE_EXPORTS_OFFERED = false;
export const NLE_EXPORTS_OFF = '这个导出暂时不提供：剪辑工程（剪映、CapCut、Final Cut Pro、Premiere · 达芬奇）暂时不能导出；视频、音频、封面照常可以导出';

/* ── what this machine can encode ───────────────────────────────────────── */

/** @type {Promise<Set<string>> | null} */
let encoderList = null;
/**
 * The encoders this machine's ffmpeg has (none when there is no ffmpeg). No ffmpeg is asked about again next time:
 * the desktop app downloads it while Studio is already running.
 */
function encoders() {
  encoderList ??= new Promise((done) => {
    execFile('ffmpeg', ['-hide_banner', '-encoders'], { maxBuffer: 8 << 20, windowsHide: true }, (error, stdout) => {
      if (error) encoderList = null;
      done(new Set(error ? [] : [...String(stdout).matchAll(/^ [VAS][.A-Z]{5} (\S+)/gm)].map((m) => m[1])));
    });
  });
  return encoderList;
}

/** What the export dialog may offer: the encoders behind each choice that depends on this machine's ffmpeg. */
export async function exportCapabilities() {
  const have = await encoders();
  return {
    h264: have.has('libx264'),
    hevc: have.has('libx265') || have.has('hevc_videotoolbox'),
    hevcAlpha: have.has('hevc_videotoolbox'),
    vp9: have.has('libvpx-vp9'),
    prores: have.has('prores_ks'),
    mp3: have.has('libmp3lame'),
  };
}

/** 剪映's or CapCut's drafts folder on this computer, or null. @param {'jianying' | 'capcut'} app */
// ADuDir: the native host selects the output folder and keeps isolated QA out of users' NLE libraries.
const defaultDrafts = (app) => process.env.ADUDIR_EXPORTS_FOLDER_ONLY === '1' ? null : draftsRoot(app, { home: homedir(), localAppData: process.env.LOCALAPPDATA, exists: existsSync });
/** Which of 剪映 and CapCut are on this computer (their drafts folders are there): an editing project goes into its drafts. */
export const draftApps = () => ({ jianying: Boolean(defaultDrafts('jianying')), capcut: Boolean(defaultDrafts('capcut')) });

/* ── delivery frames (the same arithmetic as the editor's lib/film-frame.ts) ── */

/** A frame written `W:H` ("16:9", "2.39:1"), from 1:4 to 4:1: its width ÷ height, or null. @param {unknown} frame */
export function frameRatio(frame) {
  const m = typeof frame === 'string' ? /^(\d{1,4}(?:\.\d{1,3})?):(\d{1,4}(?:\.\d{1,3})?)$/.exec(frame) : null;
  if (!m) return null;
  const ratio = Number(m[1]) / Number(m[2]);
  return Number.isFinite(ratio) && ratio >= 1 / 4 && ratio <= 4 ? ratio : null;
}
const MAX_DIM = 4096;
/** ADuDir: how strong a blurred frame's bars are (adudir-canvas-fill.mjs: a canvas background's 中). */
const FRAME_BLUR = 0.6;
const even = (/** @type {number} */ n) => Math.max(2, Math.round(n / 2) * 2);

/**
 * The film (`stage`) fitted into a delivery frame: the frame's size (its long side follows the film's), its exact
 * shape (`ratio`: the frame's own, not its even-rounded pixels'), and the film's scale inside it (`contain`: whole,
 * with bars, or `blur`, its bars its own picture blurred; `cover`: filling it, the overflow cut).
 * @param {{ w: number, h: number, ratio?: number }} stage @param {string} frame @param {Fill} fill
 */
export function frameBox(stage, frame, fill) {
  const ratio = frame === 'native' ? null : frameRatio(frame);
  /* native: the stage's own shape (a frame drawn as a page, with subtitles over it, keeps the frame's exact one) */
  if (ratio == null) return { w: even(stage.w), h: even(stage.h), ratio: stage.ratio ?? stage.w / Math.max(1, stage.h), scale: 1 };
  const box = stage.w / ratio >= stage.h ? { w: stage.w, h: stage.w / ratio } : { w: stage.h * ratio, h: stage.h };
  const w = even(box.w), h = even(box.h);
  return { w, h, ratio, scale: fill === 'cover' ? Math.max(w / stage.w, h / stage.h) : Math.min(w / stage.w, h / stage.h) };
}

/**
 * A box's size with its short side at `shortEdge` (even, no side over 4096), in the box's exact shape: a 16:9 frame
 * at 1080 is 1920 × 1080, whatever its rounded pixels around a 2:1 film.
 * @param {{ w: number, h: number, ratio?: number }} box @param {number} shortEdge
 */
export function dimsForShortEdge(box, shortEdge) {
  const r = box.ratio ?? box.w / Math.max(1, box.h);
  let w, h;
  if (r >= 1) { h = even(shortEdge); w = even(h * r); } else { w = even(shortEdge); h = even(w / r); }
  if (w > MAX_DIM || h > MAX_DIM) {
    const k = Math.min(MAX_DIM / w, MAX_DIM / h);
    w = even(w * k); h = even(h * k);
  }
  return { w, h };
}

/**
 * How to draw the film for a picture `out` big in `frame`: the scale to render the film at (sharp at any size: the
 * browser draws it that big), and the ffmpeg filter that makes it exactly `out` (bars or a crop around it).
 * @param {{ w: number, h: number }} stage @param {string} frame @param {Fill} fill
 * @param {{ w: number, h: number }} out @param {boolean} alpha
 */
export function framing(stage, frame, fill, out, alpha) {
  const box = frameBox(stage, frame, fill);
  const scale = (out.w / box.w) * box.scale;
  const native = frame === 'native' || Math.abs(stage.w / stage.h - out.w / out.h) < 0.01;
  /* upstream 0.3.1: transparent frames are scaled in associated colour (alpha-composite.mjs) */
  const mix = (/** @type {string} */ vf) => alpha ? alphaCompositeFilter(vf) : vf;
  if (native) return { scale: out.w / stage.w, vf: mix(`scale=${out.w}:${out.h}:flags=lanczos`) };
  const w = Math.round(stage.w * scale), h = Math.round(stage.h * scale);
  if (fill === 'cover') return { scale, vf: mix(`scale=${Math.max(out.w, w)}:${Math.max(out.h, h)}:flags=lanczos,crop=${out.w}:${out.h}`) };
  /* ADuDir: the bars its own picture, covering the frame and blurred (made at a quarter of the size: it is blurred),
     the film fitted over it — laid over in the frames' own pixels (format=auto: RGB stays RGB), not overlay's YUV
     4:2:0 of an unknown matrix, which put the bars and the film a few levels off in colour */
  if (fill === 'blur') {
    const fw = Math.min(out.w, w), fh = Math.min(out.h, h), k = Math.max(out.w / fw, out.h / fh), q = 4;
    const up = (/** @type {number} */ n) => 2 * Math.ceil(n / 2), down = (/** @type {number} */ n) => Math.max(2, 2 * Math.floor(n / 2));
    const sigma = Math.max(1, fillBlur(FRAME_BLUR, out) / q).toFixed(2);
    return {
      scale,
      vf: `scale=${fw}:${fh}:flags=lanczos,split[adufront][aduback];[aduback]scale=${up((fw * k) / q)}:${up((fh * k) / q)}:flags=bilinear,crop=${down(out.w / q)}:${down(out.h / q)},gblur=sigma=${sigma},scale=${out.w}:${out.h}:flags=bicubic[adubars];[adubars][adufront]overlay=(W-w)/2:(H-h)/2:format=auto`,
    };
  }
  return {
    scale,
    vf: mix(`scale=${Math.min(out.w, w)}:${Math.min(out.h, h)}:flags=lanczos,pad=${out.w}:${out.h}:(ow-iw)/2:(oh-ih)/2:color=${alpha ? 'black@0' : 'black'}`),
  };
}

/* ── names ──────────────────────────────────────────────────────────────── */

const safeName = (/** @type {string} */ text) => text.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'ADu Director';

/** A name in `dir` that is free: `name.ext`, else `name 2.ext`… */
function freeFile(/** @type {string} */ dir, /** @type {string} */ name, /** @type {string} */ ext) {
  let candidate = join(dir, `${name}${ext}`);
  for (let n = 2; existsSync(candidate); n++) candidate = join(dir, `${name} ${n}${ext}`);
  return candidate;
}

const ALPHA_CODECS = new Set(['vp9', 'prores4444', 'hevc_alpha', 'png']);
const CODECS = ['h264', 'hevc', 'vp9', 'prores422hq', 'prores4444', 'hevc_alpha', 'png'];
const CODEC_EXT = /** @type {Record<VideoCodec, string>} */ ({ h264: '.mp4', hevc: '.mp4', vp9: '.webm', prores422hq: '.mov', prores4444: '.mov', hevc_alpha: '.mov', png: '.zip' });
const SOUND_CODECS = /** @type {Record<string, string[]>} */ ({ wav: ['-c:a', 'pcm_s16le'], m4a: ['-c:a', 'aac', '-b:a', '256k'], mp3: ['-c:a', 'libmp3lame', '-b:a', '256k'] });

/** What a file of this ask is called, before its extension. @param {string} project @param {ExportAsk} ask */
function baseName(project, ask) {
  const base = safeName(project);
  const range = ask.range ? ` ${ask.range[0]}-${ask.range[1]}s` : '';
  switch (ask.kind) {
    case 'video': {
      if (ask.preset) return `${base} · ${safeName(ask.preset)}${range}`;
      const alpha = ALPHA_CODECS.has(ask.codec ?? 'h264');
      if (ask.clip) return `${base} · ${safeName(ask.clip)}${alpha ? ' (alpha)' : ''}`;
      if (alpha) return `${base} (alpha)${range}`;
      const frame = ask.frame && ask.frame !== 'native' ? ` ${ask.frame.replace(':', 'x')}` : '';
      return `${base}${frame}${ask.shortEdge ? ` ${ask.shortEdge}p` : ''}${range}`;
    }
    case 'stills': return `${base} stills`;
    case 'poster': return `${base} poster`;
    case 'nle':
      if (ask.format === 'fcpxml') return `${base} · Final Cut Pro`;
      return ask.format === 'jianying' || ask.format === 'capcut' ? base : `${base} · Editor XML`;
    default: return `${base}${range}`;
  }
}

/* ── checking what was asked ────────────────────────────────────────────── */

const isNum = (/** @type {unknown} */ v) => typeof v === 'number' && Number.isFinite(v);
const between = (/** @type {unknown} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => v === undefined || (isNum(v) && /** @type {number} */ (v) >= lo && /** @type {number} */ (v) <= hi);

/**
 * Check what was asked: a kind Studio exports, each field what it takes. Throws an ExportError saying what is wrong.
 * `nle`: whether exports for another editing program are offered (NLE_EXPORTS_OFFERED).
 */
function checked(/** @type {ExportAsk} */ ask, nle = NLE_EXPORTS_OFFERED) {
  const kinds = ['video', 'audio', 'stills', 'poster', 'subtitles', 'slides', 'nle', 'project'];
  if (ask && typeof ask === 'object' && /** @type {{ kind?: unknown }} */ (ask).kind === 'gif') throw new ExportError('GIF export is no longer offered: export a video');
  if (!nle && ask && typeof ask === 'object' && /** @type {{ kind?: unknown }} */ (ask).kind === 'nle') throw new ExportError(NLE_EXPORTS_OFF);
  if (!ask || typeof ask !== 'object' || !kinds.includes(ask.kind)) throw new ExportError(`export one of: ${kinds.join(', ')}`);
  if (ask.range !== undefined && !(Array.isArray(ask.range) && ask.range.length === 2 && isNum(ask.range[0]) && isNum(ask.range[1]) && ask.range[0] >= 0 && ask.range[1] > ask.range[0])) {
    throw new ExportError('a range is [from, to] in seconds, to after from');
  }
  if (ask.label !== undefined && (typeof ask.label !== 'string' || ask.label.length > 120)) throw new ExportError('label: text, at most 120 characters');
  if ('frame' in ask && ask.frame !== undefined && ask.frame !== 'native' && frameRatio(ask.frame) == null) throw new ExportError('frame: native, or a ratio W:H from 1:4 to 4:1 (16:9, 2.39:1)');
  if ('fill' in ask && ask.fill !== undefined && ask.fill !== 'contain' && ask.fill !== 'cover' && ask.fill !== 'blur') throw new ExportError('fill: contain, cover or blur');
  if ('shortEdge' in ask && !between(ask.shortEdge, 64, MAX_DIM)) throw new ExportError(`shortEdge: 64 to ${MAX_DIM} pixels`);
  if ('burnSubtitles' in ask && ask.burnSubtitles !== undefined && typeof ask.burnSubtitles !== 'boolean') throw new ExportError('burnSubtitles: true or false');
  switch (ask.kind) {
    case 'video':
      if (ask.codec !== undefined && !CODECS.includes(ask.codec)) throw new ExportError(`codec: ${CODECS.join(', ')}`);
      // ADuDir: explicit delivery bitrate is in bits/second and bounded.
      if (!between(ask.bitrate, 100_000, 120_000_000)) throw new ExportError('bitrate: 100000 to 120000000 bits/second');
      if (ask.bitrate !== undefined && !['h264', 'hevc', 'vp9'].includes(ask.codec ?? 'h264')) throw new ExportError('bitrate requires h264, hevc or vp9');
      if (!between(ask.fps, 1, 120)) throw new ExportError('fps: 1 to 120');
      if (!between(ask.scale, 0.25, 4)) throw new ExportError('scale: 0.25 to 4');
      if (ask.quality !== undefined && !['standard', 'high', 'master'].includes(ask.quality)) throw new ExportError('quality: standard, high or master');
      if (ask.hardware !== undefined && typeof ask.hardware !== 'boolean') throw new ExportError('hardware: true or false');
      if (ask.clip !== undefined && (typeof ask.clip !== 'string' || !ask.clip || ask.clip.length > 200)) throw new ExportError(`clip: a clip id of ${FILM_FILE}`);
      if (ask.preset !== undefined && (typeof ask.preset !== 'string' || ask.preset.length > 60)) throw new ExportError('preset: a name, at most 60 characters');
      if (ask.sidecar !== undefined && ask.sidecar !== 'srt' && ask.sidecar !== 'vtt') throw new ExportError('sidecar: srt or vtt');
      if (ask.render !== undefined && ask.render !== 'layered' && ask.render !== 'browser') throw new ExportError('render: layered or browser');
      if (ask.hdr !== undefined && typeof ask.hdr !== 'boolean') throw new ExportError('hdr: true or false');
      if (ask.hdr && (ask.codec ?? 'h264') !== 'hevc') throw new ExportError('hdr keeps HLG in HEVC: codec hevc');
      if (ask.hdr && ask.render === 'browser') throw new ExportError('hdr is a layered export\'s');
      if (ask.loudness !== undefined && !isLoudness(ask.loudness)) throw new ExportError(`loudness: ${LOUDNESS_RANGE[0]} to ${LOUDNESS_RANGE[1]} LUFS`);
      break;
    case 'audio':
      if (ask.format !== undefined && !(ask.format in SOUND_CODECS)) throw new ExportError('sound as wav, m4a or mp3');
      if (ask.mix === false && !ask.stems) throw new ExportError('choose the mix, the stems, or both');
      if (ask.loudness !== undefined && !isLoudness(ask.loudness)) throw new ExportError(`loudness: ${LOUDNESS_RANGE[0]} to ${LOUDNESS_RANGE[1]} LUFS`);
      if (ask.loudness !== undefined && ask.mix === false) throw new ExportError('loudness is the mix\'s: export the mix too');
      break;
    case 'stills':
    case 'poster':
      if (ask.range !== undefined) throw new ExportError('a still is a moment: give `at`, not a range');
      if (ask.format !== undefined && ask.format !== 'png' && ask.format !== 'jpg') throw new ExportError('format: png or jpg');
      if (ask.kind === 'stills' && ask.at !== undefined && !(Array.isArray(ask.at) && ask.at.length <= 500 && ask.at.every((t) => isNum(t) && t >= 0))) {
        throw new ExportError('at: a list of seconds');
      }
      if (ask.kind === 'poster' && ask.at !== undefined && !(isNum(ask.at) && ask.at >= 0)) throw new ExportError('at: a second of the film');
      break;
    case 'subtitles':
      if (ask.format !== undefined && !['srt', 'vtt', 'txt'].includes(ask.format)) throw new ExportError('format: srt, vtt or txt');
      break;
    case 'slides':
      if (ask.range !== undefined) throw new ExportError('slides are moments: give `at`, not a range');
      if (ask.format !== undefined && ask.format !== 'pptx' && ask.format !== 'pdf') throw new ExportError('format: pptx or pdf');
      if (ask.at !== undefined && !(Array.isArray(ask.at) && ask.at.length <= 200 && ask.at.every((t) => isNum(t) && t >= 0))) throw new ExportError('at: a list of seconds');
      break;
    case 'nle':
      if (ask.range !== undefined) throw new ExportError('an editor gets the whole timeline: no range');
      if (ask.format !== undefined && !['xml', 'fcpxml', 'jianying', 'capcut'].includes(ask.format)) throw new ExportError('format: xml, fcpxml, jianying or capcut');
      if (!between(ask.fps, 1, 120)) throw new ExportError(`fps: ${NLE_FPS.join(', ')}`);
      if (ask.audio !== undefined && ask.audio !== 'clips' && ask.audio !== 'stems') throw new ExportError('audio: clips or stems');
      if (ask.media !== undefined && ask.media !== 'copy' && ask.media !== 'link') throw new ExportError('media: copy or link');
      if (ask.subtitles !== undefined && typeof ask.subtitles !== 'boolean') throw new ExportError('subtitles: true or false');
      break;
    case 'project':
      if (ask.range !== undefined) throw new ExportError('a project is exported whole: no range');
      if (ask.parts !== undefined && !(Array.isArray(ask.parts) && ask.parts.every((p) => PROJECT_PARTS.includes(p)))) throw new ExportError(`parts: some of ${PROJECT_PARTS.join(', ')}`);
      if (ask.as !== undefined && ask.as !== 'zip' && ask.as !== 'folder') throw new ExportError('as: zip or folder');
      break;
  }
  return ask;
}

/** Where to write: the folder asked (absolute, or under ~), else the exports folder. */
function folderOf(/** @type {unknown} */ folder) {
  if (folder === undefined || folder === null || folder === '') return driveThere(exportsRoot());
  if (typeof folder !== 'string') throw new ExportError('folder: a path');
  const path = folder === '~' ? homedir() : folder.startsWith('~/') ? join(homedir(), folder.slice(2)) : folder;
  if (!isAbsolute(path)) throw new ExportError('folder: a full path, like ~/Movies/Exports');
  if (existsSync(path) && !statSync(path).isDirectory()) throw new ExportError('folder: that is a file, not a folder');
  return refuseHomeUnderTest(driveThere(resolve(path)), { desktopOnly: true });
}

/* ── the project itself ─────────────────────────────────────────────────── */

/** Never in a project's export, wherever they are: another tool's repository or packages, and the Finder's notes. */
const NOT_THE_PROJECT = new Set(['.git', 'node_modules', '.DS_Store']);

/**
 * The files of the project at `root` its export takes, with their names in it ('/' between folders): its work (every
 * file but those of `.adudir-motion/` and NOT_THE_PROJECT; a link to a file is followed, so the export has the media itself, a
 * link to a folder is not) with the subtitles' style, and the parts of `.adudir-motion/` asked. Never the project's id (a copy
 * gets its own) nor its cache. `skip`: a folder not to take (where the export is being written, when it is inside).
 * @param {string} root @param {readonly ProjectPart[]} parts @param {string} [skip]
 * @returns {Promise<{ name: string, file: string, size: number }[]>}
 */
export async function projectFiles(root, parts, skip) {
  /** @type {{ name: string, file: string, size: number }[]} */
  const files = [];
  const walk = async (/** @type {string} */ dir, /** @type {string} */ rel) => {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      const path = join(dir, entry.name);
      if (NOT_THE_PROJECT.has(entry.name) || (!rel && entry.name === TOOL_DIR) || path === skip) continue;
      const info = await stat(path).catch(() => null);
      if (info?.isDirectory() && !entry.isSymbolicLink()) await walk(path, name);
      else if (info?.isFile()) files.push({ name, file: path, size: info.size });
    }
  };
  await walk(root, '');
  const style = join(root, TOOL_DIR, 'subtitles.json');
  if (existsSync(style)) files.push({ name: `${TOOL_DIR}/subtitles.json`, file: style, size: statSync(style).size });
  const settings = join(root, TOOL_DIR, 'settings.json');
  if (existsSync(settings)) files.push({ name: `${TOOL_DIR}/settings.json`, file: settings, size: statSync(settings).size });
  for (const part of parts) await walk(join(root, TOOL_DIR, part), `${TOOL_DIR}/${part}`);
  return files;
}

/**
 * How big the project at `root` is in its export: its work, and each part of `.adudir-motion/` it has (null: none), in bytes.
 * @param {string} root @returns {Promise<{ work: number } & Record<ProjectPart, number | null>>}
 */
export async function projectSizes(root) {
  const sum = (/** @type {{ size: number }[]} */ files) => files.reduce((n, f) => n + f.size, 0);
  /** @type {{ work: number } & Record<ProjectPart, number | null>} */
  const sizes = { work: sum(await projectFiles(root, [])), history: null, chat: null, logs: null };
  for (const part of PROJECT_PARTS) {
    if (!existsSync(join(root, TOOL_DIR, part))) continue;
    sizes[part] = sum((await projectFiles(root, [part])).filter((f) => f.name.startsWith(`${TOOL_DIR}/${part}/`)));
  }
  return sizes;
}

/* ── doing it ───────────────────────────────────────────────────────────── */

/**
 * ffmpeg, stopped when `signal` aborts. `input`: what it reads from its standard input.
 * @param {string[]} args @param {AbortSignal} signal @param {Buffer} [input]
 */
function run(args, signal, input) {
  if (signal.aborted) return Promise.reject(new Error('cancelled'));
  return new Promise((done, fail) => {
    const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'ignore', 'pipe'], windowsHide: true });
    let err = '';
    proc.stderr?.on('data', (d) => { err += d; });
    const kill = () => killProcess(proc);
    signal.addEventListener('abort', kill, { once: true });
    proc.on('error', (e) => { signal.removeEventListener('abort', kill); fail(new Error(`ffmpeg: ${/** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT' ? 'not found on the PATH' : e.message}`)); });
    proc.on('close', (code) => {
      signal.removeEventListener('abort', kill);
      if (signal.aborted) fail(new Error('cancelled'));
      else if (code === 0) done(undefined);
      else fail(new Error(`ffmpeg: ${err.trim() || `exit ${code}`}`));
    });
    if (input) proc.stdin?.end(input);
  });
}

/** The film's stage, from composition.html (or, for a single page, from the page). @param {string} root */
async function stageOf(root) {
  const file = join(root, FILM_FILE);
  if (existsSync(file)) {
    const { doc } = readFilmFile(readFileSync(file, 'utf8'));
    if (doc) return doc.stage;
  }
  const probe = await open(root);
  try { return { w: probe.film.meta.width, h: probe.film.meta.height }; } finally { await probe.close(); }
}

/** The project's composition.html, read. @param {string} root */
function filmDoc(root) {
  const file = join(root, FILM_FILE);
  if (!existsSync(file)) throw new ExportError(`one clip is exported from ${FILM_FILE}, and there is none`);
  const { doc, problems } = readFilmFile(readFileSync(file, 'utf8'));
  if (!doc) throw new ExportError(`${FILM_FILE} has problems: ${problems[0]}`);
  return doc;
}

/**
 * Where a clip's file is: in the project, never out of it (a film from elsewhere can name `../` sources, or bring a
 * link out of its folder, and the export would copy whatever is there). An address (`https:`) is left as it is.
 * @param {string} root @param {string} src
 */
function clipPath(root, src) {
  if (/^[a-z][a-z0-9+.-]+:/i.test(src)) return join(root, src);
  const file = inProject(root, src.replace(/^\/+/, ''));
  if (!file) throw new ExportError(`${src} is not a file inside the project`);
  return file;
}

/**
 * A film of the project's, made elsewhere in it (`dir`, inside its .film): `value`, its sources pointing back at the
 * project's files, written with the project's own head (its styles, fonts), whose addresses point back too.
 * @param {string} root @param {string} dir @param {import('./ops.mjs').FilmValue} value
 */
async function filmElsewhere(root, dir, value) {
  const up = relative(dir, root).split(sep).join('/');
  const back = (/** @type {string} */ path) => (/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(path) ? path : `${up}/${path}`);
  const urls = (/** @type {string} */ css) => css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (_, q, /** @type {string} */ path) => `url(${q}${back(path)}${q})`);
  const own = existsSync(join(root, FILM_FILE)) ? readFileSync(join(root, FILM_FILE), 'utf8') : '';
  /* the head's addresses: a stylesheet's href, and url() in its styles (and in a clip's own) */
  const head = urls(own.replace(/(<link\b[^>]*\bhref\s*=\s*)(["'])([^"']*)\2/gi, (_, a, q, /** @type {string} */ path) => `${a}${q}${back(path)}${q}`));
  const moved = { ...value, tracks: value.tracks.map((t) => ({ ...t, clips: t.clips.map((c) => ({ ...c, src: back(c.src), ...(typeof c.style === 'string' ? { style: urls(c.style) } : {}) })) })) };
  await writeFile(join(dir, FILM_FILE), filmHtml(moved, head));
}

/**
 * The film with one clip only, from its start: a temporary edit inside the project's .film, whose sources point back
 * at the project's own files. `change`: fields of the clip to change (its `time`); `doc`: the edit to take it from
 * (composition.html by default). `remove()` when done.
 * @param {string} root @param {string} clipId
 * @param {{ change?: Record<string, unknown>, doc?: import('../../src/film-doc.mjs').FilmDoc }} [options]
 */
async function clipFilm(root, clipId, { change = {}, doc = filmDoc(root) } = {}) {
  const track = doc.tracks.find((t) => t.clips.some((c) => c.id === clipId));
  const clip = track?.clips.find((c) => c.id === clipId);
  if (!track || !clip) throw new ExportError(`${FILM_FILE} has no clip "${clipId}"`);
  const dir = join(root, '.adudir-motion', 'cache', 'export', `clip-${randomBytes(4).toString('hex')}`);
  await mkdir(dir, { recursive: true });
  await filmElsewhere(root, dir, { stage: doc.stage, tracks: [{ clips: [{ ...clip, ...change, at: 0 }], ...(track.muted ? { muted: true } : {}) }] });
  return { dir, stage: doc.stage, remove: () => rm(dir, { recursive: true, force: true }) };
}

/**
 * The film inside its delivery frame with its subtitles drawn over it: a web page (SPEC.md: `window.film`) in the
 * project's .film showing the film (composition.html's timeline, or the project's page) fitted into the frame, with bars or
 * cropped as asked, and over the whole frame each moment's subtitle line as the editor draws it (film-subtitle.mjs
 * `filmSubtitleFrameHtml`). It is rendered like the film itself, and its sound is the film's. `box` is the frame in the
 * film's pixels; `remove()` when done.
 * @param {string} root @param {{ w: number, h: number }} stage @param {string} frame @param {Fill} fill
 * @param {Cue[]} cues @param {SubtitleStyle} style @param {boolean} [transparent] nothing behind the film (an alpha export)
 */
async function burnFilm(root, stage, frame, fill, cues, style, transparent = false) {
  const box = frameBox(stage, frame, fill);
  const dir = join(root, '.adudir-motion', 'cache', 'export', `burn-${randomBytes(4).toString('hex')}`);
  await mkdir(dir, { recursive: true });
  await copyFile(fileURLToPath(new URL('./film-subtitle.mjs', import.meta.url)), join(dir, 'film-subtitle.mjs'));
  const entry = existsSync(join(root, FILM_FILE)) ? `/${FILM_FILE}` : '/index.html';
  const x = (box.w - stage.w * box.scale) / 2, y = (box.h - stage.h * box.scale) / 2;
  /* ADuDir: blurred bars (fill: 'blur'): a second copy of the film behind it, covering the frame and past its edges by
     three of the blur's spread (so no edge of it darkens), blurred */
  const blur = fill === 'blur' && frame !== 'native' ? fillBlur(FRAME_BLUR, box) : 0;
  const back = blur ? Math.max(box.w / stage.w, box.h / stage.h) * (1 + (6 * blur) / Math.min(box.w, box.h)) : 0;
  const json = (/** @type {unknown} */ v) => JSON.stringify(v).replace(/</g, '\\u003c');
  /* ADuDir (EP41 R5): a project font the subtitle style names, from the project's file (the page is served from the
     project's folder) */
  const faces = filmSubtitleFaceCss((await projectFonts(root).catch(() => ({ fonts: [] }))).fonts, style,
    (path) => `/${path.split('/').map(encodeURIComponent).join('/')}`);
  await writeFile(join(dir, 'index.html'), `<!doctype html>
<html><head><meta charset="utf-8"><meta name="film-inside" content="${entry}"><style>
html,body{margin:0;width:${box.w}px;height:${box.h}px;overflow:hidden;background:${transparent ? 'transparent' : '#000'}}
#film{position:absolute;left:${x}px;top:${y}px;width:${stage.w}px;height:${stage.h}px;border:0;transform:scale(${box.scale});transform-origin:0 0}
#subs{position:absolute;left:0;top:0;width:${box.w}px;height:${box.h}px}
${faces}
${blur ? `#back{position:absolute;left:${(box.w - stage.w * back) / 2}px;top:${(box.h - stage.h * back) / 2}px;width:${stage.w}px;height:${stage.h}px;border:0;transform:scale(${back});transform-origin:0 0;filter:blur(${(blur / back).toFixed(2)}px)}` : ''}
</style></head><body><div id="subs"></div><script type="module">
import { filmSubtitleFrameHtml } from './film-subtitle.mjs';
const cues = ${json(cues)};
const style = ${json({ ...style, on: true })};
const size = { w: ${box.w}, h: ${box.h} };
const subs = document.getElementById('subs');
/* the film, and (blurred bars) its copy behind it, each loaded and drawn at each moment */
const load = (id) => {
  const el = document.createElement('iframe');
  el.id = id;
  const loaded = new Promise((ok) => el.addEventListener('load', ok, { once: true }));
  el.src = ${json(entry)};
  document.body.prepend(el);
  return loaded.then(async () => {
    const win = el.contentWindow;
    const t0 = performance.now();
    while (!(win.film && typeof win.film.frame === 'function')) {
      if (performance.now() - t0 > 10000) throw new Error('the film did not set window.film');
      await new Promise((r) => setTimeout(r, 20));
    }
    await (typeof win.film.ready === 'function' ? win.film.ready() : win.film.ready);
    ${transparent ? "const clear = win.document.createElement('style'); clear.textContent = 'html, body { background: transparent !important; }'; win.document.head.append(clear);" : ''}
    return win;
  });
};
let inner = null, behind = null;
const ready = Promise.all([load('film'), ${blur ? "load('back')" : 'null'}]).then(([film, back]) => { inner = film; behind = back; });
/* ADuDir (EP41 F16): a blurred frame's own time goes in with each of its moments (the film's cuts stay between frames), and
   the subtitle is that frame's, as a sharp render draws it */
const exposure = () => window.filmHost?.exposure ?? null;
const draw = async (win, t) => { if (win.filmHost) win.filmHost.exposure = exposure(); win.filmHost?.time?.(t); await win.film.frame(t); win.filmHost?.settle?.(t); };
window.film = {
  get duration() { return inner ? inner.film.duration : 0.001; },
  width: size.w, height: size.h,
  ready,
  async frame(t) {
    await Promise.all([draw(inner, t), behind && draw(behind, t)]);
    subs.innerHTML = filmSubtitleFrameHtml(cues, style, size, (exposure() ?? t) * 1000);
    /* ADuDir: laid out now, so a font the line needs starts loading before fonts.ready is asked */
    void subs.offsetHeight;
    await document.fonts?.ready;
  },
};
window.__filmCuts = () => inner?.__filmCuts?.() ?? null;
window.__filmDissolves = () => inner?.__filmDissolves?.() ?? [];
window.__filmSpans = () => inner?.__filmSpans?.() ?? [];
window.__filmSounds = () => inner?.__filmSounds?.() ?? [];
</script></body></html>
`);
  return { dir, box, remove: () => rm(dir, { recursive: true, force: true }) };
}

/**
 * ADuDir (EP41 R5): the project with its subtitles burned in, for `adu-motion render --subtitles` (the browser way): the
 * same page an export's burnSubtitles renders (burnFilm, each frame's subtitle drawn by filmSubtitleFrameHtml as the
 * editor's overlay draws it), at the film's own size. Null when the project has no subtitle to draw. The film is
 * served from `root` (render's `root` option); `remove()` when done.
 * @param {string} root @param {{ cues: Cue[], style: SubtitleStyle }} subtitles
 */
export async function burnedForRender(root, subtitles) {
  if (!subtitles?.cues?.length) return null;
  return burnFilm(root, await stageOf(root), 'native', 'contain', subtitles.cues, subtitles.style);
}

const BT709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const TO_709 = 'scale=out_color_matrix=bt709:out_range=tv';
const H264_CRF = { standard: 23, high: 18, master: 14 };
const X265_CRF = { standard: 28, high: 23, master: 19 };
const VP9_CRF = { standard: 36, high: 30, master: 20 };
/** Bits per pixel per frame by quality, for encoders that take a bitrate (the same scale as the dialog's estimate). */
const BPP = { standard: 0.07, high: 0.11, master: 0.2 };

/**
 * The graphics chip's encoders for H.264 and HEVC that this platform's ffmpeg may have, in the order they are tried:
 * the Mac's own; on Windows NVIDIA's, Intel's, AMD's, then Windows' own (Media Foundation, through whichever chip
 * there is); NVIDIA's on Linux.
 */
const HARDWARE = /** @type {Record<string, Record<'h264' | 'hevc', string[]>>} */ ({
  darwin: { h264: ['h264_videotoolbox'], hevc: ['hevc_videotoolbox'] },
  win32: { h264: ['h264_nvenc', 'h264_qsv', 'h264_amf', 'h264_mf'], hevc: ['hevc_nvenc', 'hevc_qsv', 'hevc_amf', 'hevc_mf'] },
  linux: { h264: ['h264_nvenc'], hevc: ['hevc_nvenc'] },
});

/**
 * A hardware encoder's options at a bitrate (they take no quality number that means the same on every chip): peaks
 * allowed at half again, for cuts and screen text.
 * @param {string} encoder @param {number} bits a second
 */
export function hardwareOptions(encoder, bits) {
  const k = (/** @type {number} */ n) => `${Math.round(n / 1000)}k`;
  const rate = ['-b:v', k(bits), '-maxrate', k(bits * 1.5), '-bufsize', k(bits * 2)];
  const hevc = encoder.startsWith('hevc_');
  const tag = hevc ? ['-tag:v', 'hvc1'] : [];
  switch (encoder.slice(encoder.indexOf('_') + 1)) {
    case 'videotoolbox': return ['-c:v', encoder, ...(hevc ? [] : ['-profile:v', 'high']), '-b:v', k(bits), ...tag];
    case 'nvenc': return ['-c:v', encoder, '-preset', 'p5', '-rc', 'vbr', ...rate, ...tag];
    case 'qsv': return ['-c:v', encoder, '-preset', 'medium', ...rate, ...tag];
    case 'amf': return ['-c:v', encoder, '-quality', 'quality', '-rc', 'vbr_peak', ...rate, ...tag];
    /* the chip's own encoder, never Windows' software one (x264 is better at that) */
    case 'mf': return ['-c:v', encoder, '-hw_encoding', '1', '-rate_control', 'u_vbr', '-b:v', k(bits), ...tag];
    default: return ['-c:v', encoder, '-b:v', k(bits), ...tag];
  }
}

/** @type {Map<string, Promise<boolean>>} */
const tried = new Map();
/**
 * Whether a hardware encoder works on this machine: one built into ffmpeg may have no chip or driver behind it, so a
 * moment of video goes through it first (once a launch; `broken` remembers one that failed an export after that).
 * @param {string} encoder
 */
function works(encoder) {
  if (!tried.has(encoder)) {
    tried.set(encoder, new Promise((done) => {
      execFile('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30', '-frames:v', '10',
        '-vf', 'format=yuv420p', ...hardwareOptions(encoder, 2e6), '-f', 'null', '-'], { timeout: 20_000, windowsHide: true }, (error) => done(!error));
    }));
  }
  return /** @type {Promise<boolean>} */ (tried.get(encoder));
}
/** A hardware encoder that failed an export: the rest of this launch uses another. @param {string} encoder */
const broken = (encoder) => { tried.set(encoder, Promise.resolve(false)); };

/**
 * The first hardware encoder for H.264 or HEVC that works here, or null.
 * @param {'h264' | 'hevc'} codec @param {Set<string>} have @param {string} [platform]
 */
export async function hardwareEncoder(codec, have, platform = process.platform) {
  for (const encoder of HARDWARE[platform]?.[codec] ?? []) if (have.has(encoder) && await works(encoder)) return encoder;
  return null;
}

/**
 * How render should encode a codec: its encoder (for the person's list), and the container format render takes. H.264
 * and HEVC below master go through the graphics chip's encoder when it has one that works (`hw`, hardwareEncoder),
 * as editors do: several times faster, and the processor stays free for drawing the frames and for the person; master
 * stays x264 and x265 at their slowest and best.
 * @param {VideoCodec} codec @param {Quality} quality @param {{ w: number, h: number }} size @param {number} fps @param {Set<string>} have @param {string | null} [hw]
 */
function encoding(codec, quality, size, fps, have, hw = null) {
  const bits = (/** @type {number} */ k) => Math.min(120e6, Math.max(2e6, size.w * size.h * fps * BPP[quality] * k));
  const bitrate = (/** @type {number} */ k) => `${Math.round(bits(k) / 1000)}k`;
  switch (codec) {
    case 'h264':
      /* with room for screen text: half again the dialog's scale */
      if (hw && quality !== 'master') return { encoder: hw, format: { video: [...hardwareOptions(hw, bits(1.5)), ...BT709] } };
      return { encoder: 'libx264', format: { video: ['-c:v', 'libx264', '-preset', quality === 'master' ? 'slow' : 'medium', '-crf', String(H264_CRF[quality]), ...BT709] } };
    case 'hevc':
      if (hw && quality !== 'master') return { encoder: hw, format: { video: [...hardwareOptions(hw, bits(0.8)), ...BT709], tag: ['-tag:v', 'hvc1'] } };
      if (have.has('libx265')) {
        return { encoder: 'libx265', format: { video: ['-c:v', 'libx265', '-preset', 'medium', '-crf', String(X265_CRF[quality]), '-x265-params', 'log-level=error', '-tag:v', 'hvc1', ...BT709], tag: ['-tag:v', 'hvc1'] } };
      }
      if (have.has('hevc_videotoolbox')) return { encoder: 'hevc_videotoolbox', format: { video: ['-c:v', 'hevc_videotoolbox', '-b:v', bitrate(0.8), '-tag:v', 'hvc1', ...BT709], tag: ['-tag:v', 'hvc1'] } };
      throw new ExportError('this computer\'s ffmpeg has no HEVC encoder (libx265 or hevc_videotoolbox)');
    case 'vp9':
      return { encoder: 'libvpx-vp9', format: { video: ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(VP9_CRF[quality]), '-row-mt', '1', ...BT709] } };
    case 'prores422hq':
      return { encoder: 'prores_ks', format: { video: ['-c:v', 'prores_ks', '-profile:v', '3', '-vendor', 'apl0', ...BT709], pix: `${TO_709},format=yuv422p10le` } };
    case 'prores4444':
      return { encoder: 'prores_ks', format: {} };
    case 'hevc_alpha':
      if (!have.has('hevc_videotoolbox')) throw new ExportError('HEVC with alpha needs macOS\'s hevc_videotoolbox encoder');
      return { encoder: 'hevc_videotoolbox', format: { video: ['-c:v', 'hevc_videotoolbox', '-alpha_quality', '0.75', '-b:v', bitrate(0.8), '-tag:v', 'hvc1', ...BT709], pix: 'format=bgra', tag: ['-tag:v', 'hvc1'] } };
    case 'png':
      /* pictures, sRGB themselves: not BT.709's curve (render's `curve`, adudir-bt709-curve.mjs) */
      return { encoder: 'png', format: { video: ['-c:v', 'png'], pix: 'format=rgba', curve: false } };
  }
}

// ADuDir: retain codec/color setup; explicit delivery rate replaces only rate-control arguments.
/** @param {VideoCodec} codec @param {Quality} quality @param {{ w:number,h:number }} size @param {number} fps @param {Set<string>} have @param {string|null} [hw] @param {number|null} [bitrate] */
export function deliveryEncoding(codec, quality, size, fps, have, hw = null, bitrate = null) {
  const result = encoding(codec, quality, size, fps, have, hw);
  if (bitrate == null) return result;
  if (!Number.isFinite(bitrate) || bitrate < 100_000 || bitrate > 120_000_000 || !['h264', 'hevc', 'vp9'].includes(codec)) throw new ExportError('invalid delivery bitrate');
  const args = /** @type {{video?:string[]}} */ (result.format).video ?? [], video = [];
  for (let i = 0; i < args.length; i++) {
    if (['-crf', '-b:v', '-maxrate', '-bufsize'].includes(args[i])) i++;
    else video.push(args[i]);
  }
  video.push('-b:v', String(Math.round(bitrate)), '-maxrate', String(Math.round(bitrate * 1.5)), '-bufsize', String(Math.round(bitrate * 2)));
  return { ...result, format: { ...result.format, video } };
}

/**
 * Whether a video with an alpha channel lets anything through: a few frames' alpha, sampled. Null when it can't be
 * read here.
 * @param {string} file @param {boolean} vp9
 */
function alphaOf(file, vp9) {
  return new Promise((done) => {
    const proc = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...(vp9 ? ['-c:v', 'libvpx-vp9'] : []), '-i', file,
      '-vf', 'fps=4,alphaextract,scale=48:-2,format=gray', '-frames:v', '12', '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    /** @type {Buffer[]} */
    const chunks = [];
    proc.stdout.on('data', (d) => chunks.push(d));
    proc.on('error', () => done(null));
    proc.on('close', (code) => {
      const bytes = Buffer.concat(chunks);
      done(code === 0 && bytes.length ? { any: bytes.some((b) => b < 250) } : null);
    });
  });
}

/** The stems a film's sound is split into, in this order (nle.mjs soundStem says which a sound is in). */
const STEMS = /** @type {import('./nle.mjs').SoundRole[]} */ (['voice', 'music', 'sfx', 'footage']);

/** How many frames a video file has (its packets, counted). 0 when it can't be read. @param {string} file */
function countFrames(file) {
  return new Promise((done) => {
    execFile('ffprobe', ['-v', 'error', '-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file], { windowsHide: true },
      (error, stdout) => done(error ? 0 : parseInt(String(stdout).trim(), 10) || 0));
  });
}

/** atempo stages for a speed (each takes 0.5 to 2; the pitch is kept). @param {number} speed */
function tempo(speed) {
  const out = [];
  let s = speed;
  while (s > 2) { out.push('atempo=2'); s /= 2; }
  while (s < 0.5) { out.push('atempo=0.5'); s /= 0.5; }
  out.push(`atempo=${Number(s.toFixed(6))}`);
  return out.join(',');
}

/**
 * A source an editor can't read, made into one it can: video → ProRes (4444 with its alpha, else 422 HQ), sound →
 * 48 kHz WAV (`segment`: only those source seconds, at that speed, exactly `seconds` long).
 * @param {Extract<import('./nle.mjs').NleMediaJob, { kind: 'transcode' }>} make @param {string} out @param {AbortSignal} signal
 */
async function transcode(make, out, signal) {
  if (make.to === 'wav') {
    const seg = make.segment;
    /* the part is cut from the source before its speed changes, as the film's mix cuts it (after the -i, -ss and -t
       would count the seconds coming out, slowed or sped); then padded with silence or trimmed to its clip's length,
       so the file ends where its clip does */
    await run([...(seg ? ['-ss', String(seg.from), '-t', String(seg.to - seg.from)] : []), '-vn', '-i', make.from,
      ...(seg ? ['-af', `asetpts=PTS-STARTPTS,${tempo(seg.speed)},asetpts=N/SR/TB${seg.envelope ? ','+volumeEnvelopeFilter(seg.envelope,seg.from,seg.speed) : ''},apad=whole_dur=${seg.seconds},atrim=0:${seg.seconds}`] : []),
      '-c:a', 'pcm_s16le', '-ar', '48000', out], signal);
    return;
  }
  const alpha = make.to === 'prores4444';
  const tail = ['-map', '0:v:0', '-map', '0:a?', '-c:v', 'prores_ks', '-profile:v', alpha ? '4444' : '3', '-vendor', 'apl0',
    '-pix_fmt', alpha ? 'yuva444p10le' : 'yuv422p10le', '-c:a', 'pcm_s16le', '-ar', '48000', out];
  /* VP9's alpha is a side channel ffmpeg's own decoder drops: libvpx reads it */
  if (alpha) {
    try { await run(['-c:v', 'libvpx-vp9', '-i', make.from, ...tail], signal); return; } catch (e) { if (signal.aborted) throw e; }
  }
  await run(['-i', make.from, ...tail], signal);
}

const IMAGE_TYPES = /** @type {Record<string, string>} */ ({ svg: 'image/svg+xml', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', bmp: 'image/bmp' });

/**
 * A picture an editor can't read (SVG, WebP, AVIF, GIF) drawn by Chromium to a PNG of `w` × `h`, transparent where it is.
 * @param {import('playwright-core').Browser} browser @param {string} file @param {number} w @param {number} h @param {string} out
 */
async function rasterize(browser, file, w, h, out) {
  const type = IMAGE_TYPES[file.slice(file.lastIndexOf('.') + 1).toLowerCase()] ?? 'image/png';
  const page = await browser.newPage({ viewport: { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) } });
  try {
    await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}img{display:block;width:${w}px;height:${h}px}</style><img src="data:${type};base64,${(await readFile(file)).toString('base64')}">`);
    /* decoded, then two frames: a picture on screen to capture. Captured before its first frame, a page has none and
       Chromium fails ("Unable to capture screenshot"): a browser just started, on a busy machine, is slow to make it */
    await page.evaluate(async () => {
      await document.images[0]?.decode().catch(() => {});
      await /** @type {Promise<void>} */ (new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    });
    await writeFile(out, await page.screenshot({ type: 'png', omitBackground: true }));
  } finally {
    await page.close();
  }
}

/** A write probe makes and removes an empty folder; it never edits existing files. @param {string} dir */
export async function writableFolder(dir) {
  try { await rmdir(await mkdtemp(join(dir, '.adudir-probe-'))); return true; }
  catch { return false; }
}

/**
 * The export queue. `onChange(job)` is told every change of a job (its progress included), for the pages watching.
 * `captions(root)`: a film's subtitle cues and the person's style for them (captions.mjs by default).
 * `drafts(app)`: 剪映's or CapCut's drafts folder, where its draft goes (null: the exports folder); this computer's by default.
 * @param {{ onChange?: (job: ExportJob) => void, captions?: (root: string) => Promise<{ cues: Cue[], style: SubtitleStyle }>,
 *   drafts?: (app: 'jianying' | 'capcut') => string | null,
 *   snapshots?: {capture(root: string, signal: AbortSignal): Promise<ExportSnapshot>} | null,
 *   deadlineMs?: number, nle?: boolean }} [options]
 * `nle`: whether exports for another editing program are taken (NLE_EXPORTS_OFFERED by default: not for now).
 */
export function createExports({ onChange = () => {}, captions = subtitlesForExport, drafts = defaultDrafts, snapshots = null, deadlineMs = 7_200_000, nle = NLE_EXPORTS_OFFERED } = {}) {
  /** @type {ExportJob[]} */
  const jobs = [];
  /** @type {Map<string, { root: string, folder: string, abort: AbortController, snapshot: Promise<ExportSnapshot> | null,
   * publication?: Awaited<ReturnType<typeof createExportPublication>>, execution?: ReturnType<typeof createExportAttempts>,
   * reservation?: {done:Promise<{ok:boolean}>,release:(result:{ok:boolean})=>void},
   * proofs: Map<string, import('../../src/artifact-publication.mjs').ArtifactReceipt> }>} */
  const work = new Map();
  let running = false;
  let queueSequence = 0;
  // ADuDir: reject a complete batch before queueing any temporary NLE links.
  const checkedSnapshotAsk = (/** @type {ExportAsk} */ ask) => {
    const value=checked(ask,nle);
    if(snapshots&&value.kind==='nle'&&value.media==='link')throw new ExportError('snapshot exports require copied NLE media');
    return value;
  };
  // ADuDir: waiting cancellations also own an in-progress snapshot that must be released.
  const cleanup = new Set();
  const release = (/** @type {Promise<{root:string,remove():Promise<void>}> | null | undefined} */ promise) => {
    if (!promise) return Promise.resolve();
    const done=promise.then(snapshot=>snapshot.remove(),()=>{});cleanup.add(done);
    void done.finally(()=>cleanup.delete(done)).catch(()=>{});return done;
  };

  const visible = (/** @type {ExportJob} */ job) => {
    const publication = work.get(job.id)?.publication;
    return { ...job, out: publication && job.out && job.status === 'running' ? publication.publicPath(job.out) : job.out,
      outputs: job.status === 'done' ? [...job.outputs] : [] };
  };
  const update = (/** @type {ExportJob} */ job, /** @type {Partial<ExportJob>} */ change) => {
    Object.assign(job, change);
    // Cancellation is an in-flight state. A terminal receipt must no longer say it is still stopping.
    if (change.status && !['waiting', 'running'].includes(change.status)) job.cancelling = false;
    onChange(visible(job));
  };
  const outputFile = (/** @type {ExportJob} */ job, /** @type {string} */ dir, /** @type {string} */ name, /** @type {string} */ ext) => work.get(job.id)?.publication?.choose(name, ext) ?? freeFile(dir, name, ext);

  /** The cues as the person's style shows them (the language picked, or both), and the style. @param {string} root */
  const subtitlesOf = async (root) => {
    const { cues, style } = await captions(root);
    return { cues: filmSubtitleShown(cues, style).filter((c) => c.durMs > 0 && c.text.trim()), style };
  };
  /**
   * The film with its subtitles burned in, when the ask wants them and the film has some (else null): what to render
   * instead of the project (see burnFilm).
   * @param {string} root @param {Framing} ask @param {boolean} [transparent]
   */
  const burned = async (root, ask, transparent = false) => {
    if (!ask.burnSubtitles) return null;
    // ADuDir: filmSubtitleFrameHtml selects the language itself; preselecting here repeats bilingual translations.
    const { cues, style } = await captions(root);
    if (!cues.length) return null;
    const burn = await burnFilm(root, await stageOf(root), ask.frame ?? 'native', ask.fill ?? 'contain', cues, style, transparent);
    /* EP41: the cues it draws, so each chunk is known by the subtitles over it (render's shot cache) */
    return { ...burn, subtitles: { cues, style, box: burn.box, frame: ask.frame ?? 'native', fill: ask.fill ?? 'contain' } };
  };

  /**
   * render's frame count as the job's progress, its rate and what is left: `share` is the part of the whole job the
   * frames are (an encode or a zip after them takes the rest).
   * @param {ExportJob} job @param {number} share
   */
  const frames = (job, share = 0.96) => {
    /* the rate from the first frame drawn on: drawing starts after the first report (a resumed render's first says
       the frames a render that stopped drew), and again after one that counts from fewer (drawn again) */
    let first = 0;
    let from = -1;
    let drawing = false;
    let told = 0;
    return (/** @type {number} */ done, /** @type {number} */ total) => {
      const now = Date.now();
      if (from < 0 || done < from) { from = done; first = now; drawing = false; }
      else if (!drawing && done > from) { from = done; first = now; drawing = true; }
      const rate = done > from ? (done - from) / Math.max(0.001, (now - first) / 1000) : 0;
      if (now - told < 200 && done < total) return;
      told = now;
      update(job, {
        phase: done >= total ? 'finishing' : 'rendering',
        framesDone: done, framesTotal: total, rate,
        etaMs: rate > 0 ? Math.round(((total - done) / rate) * 1000) : null,
        progress: Math.floor((done / total) * share * 100) / 100,
      });
    };
  };

  /** @param {ExportJob} job @param {string[]} args @param {() => Record<string, unknown>} options @param {string} out @param {AbortSignal} signal @param {() => Promise<void>} [fallback] */
  const renderAttempt = async (job, args, options, out, signal, fallback) => {
    const entry = work.get(job.id);
    const execute = () => render(args, { ...options(), workers: currentMotionResourceUnits(), out, signal, priority: job.priority ?? 'assistant',
      onStage: (/** @type {'rendering' | 'encoding' | 'audio' | 'validating' | 'publishing'} */ phase) => {
        if (job.status !== 'running' || signal.aborted) return;
        // The renderer seals a private file first. Only the outer publication below delivers it to the person.
        update(job, { phase: phase === 'publishing' ? 'validating' : phase, rate: 0, etaMs: null, waitingFor: null });
      },
      /* ADuDir (c5 11-09): a minute and more waiting for the machine's browsers: who holds them, on the job */
      onWaiting: (/** @type {string} */ line) => { if (job.status === 'running' && !signal.aborted) update(job, { waitingFor: line }); },
      /* ADuDir (c5 11-09): how many browsers it draws with, as that changes (ExportLanes); drawing: no longer waiting */
      onLanes: (/** @type {ExportLanes} */ lanes) => { if (job.status === 'running' && !signal.aborted) update(job, { lanes, waitingFor: null }); },
    });
    const result = entry?.execution ? await entry.execution.run(`render:${basename(out)}`, execute, { fallback }) : await execute();
    if (result.artifact) entry?.proofs.set(out, result.artifact);
    return result;
  };
  /**
   * ADuDir: where a video export's chunks wait to be resumed (src/render-resume.mjs) and what names them: the project's
   * own render cache (an export renders a frozen copy of the project, removed when it ends) and the project with what
   * was asked (not its label, nor where the file goes). An export that stops (cancelled, failed, the app quit) is
   * resumed by the next of the same; `part` tells apart the renders one export makes.
   * @param {ExportJob} job @param {string} part
   */
  const resumeOf = (job, part) => {
    const project = work.get(job.id)?.root;
    if (!project) return {};
    const { label: _label, ...asked } = /** @type {ExportAsk & { label?: string }} */ (job.ask);
    /* EP41: the project's shot cache (an export draws a frozen copy in a new folder each time: its chunks kept by what they
       show, with the project, are joined by the next export) */
    return { resume: { dir: join(project, TOOL_DIR, 'cache', 'render'), key: JSON.stringify({ project: resolve(project), part, ask: asked }) },
      shotsDir: join(project, TOOL_DIR, 'cache', 'shots'), projectRoot: project };
  };
  /** Render the film (or `target`) to `out`, with progress. @param {ExportJob} job @param {string} target @param {string} out @param {Record<string, unknown> | (() => Record<string, unknown>)} opts @param {AbortSignal} signal @param {number} [share] @param {() => Promise<void>} [fallback] */
  const renderTo = async (job, target, out, opts, signal, share = 0.96, fallback) => {
    const range = job.ask.range ? [`${num(job.ask.range[0])}-${num(job.ask.range[1])}`] : [];
    return renderAttempt(job, [target, ...range], () => ({ ...(typeof opts === 'function' ? opts() : opts), onProgress: frames(job, share) }), out, signal, fallback);
  };

  /** @param {ExportJob} job @param {string} root @param {string} dir @param {AbortSignal} signal */
  async function exportVideo(job, root, dir, signal) {
    const ask = /** @type {VideoAsk & { range?: [number, number] }} */ (job.ask);
    const codec = ask.codec ?? 'h264';
    const alpha = ALPHA_CODECS.has(codec);
    /* ADuDir: footage by FFmpeg, pages by the browser as layers; its failure is said with its reason, never redone the
       other way unasked (the export card offers the compatible way: render 'browser') */
    if (layeredExport(root, ask, await stageOf(root))) return exportLayered(job, root, dir, signal);
    const clip = ask.clip ? await clipFilm(root, ask.clip) : null;
    const burn = clip ? null : await burned(root, ask, alpha);
    const scratch = codec === 'png' ? await mkdtemp(join(tmpdir(), 'adudir-motion-export-')) : null;
    try {
      const stage = clip?.stage ?? await stageOf(root);
      let size, place;
      if (burn) {
        /* the frame is the page: drawn at the size asked, nothing around it */
        size = dimsForShortEdge(burn.box, ask.shortEdge ?? Math.min(burn.box.w, burn.box.h));
        place = { scale: size.w / burn.box.w, vf: `scale=${size.w}:${size.h}:flags=lanczos` };
      } else if (clip) {
        const k = ask.scale ?? 1;
        size = { w: even(stage.w * k), h: even(stage.h * k) };
        place = { scale: k, vf: `scale=${size.w}:${size.h}:flags=lanczos` };
      } else {
        const box = frameBox(stage, ask.frame ?? 'native', ask.fill ?? 'contain');
        size = dimsForShortEdge(box, ask.shortEdge ?? Math.min(box.w, box.h));
        place = framing(stage, ask.frame ?? 'native', ask.fill ?? 'contain', size, alpha);
      }
      /* no fps asked: the film's own (adudir-film-fps.mjs; 30 when it says none); a clip or page alone, render's own */
      /* EP41 S1: a film with its subtitles burned in is drawn through a page of its own, which has no rate: the film's */
      const fps = ask.fps ?? (clip ? undefined : await defaultFps(root));
      const quality = ask.quality ?? 'high';
      const have = await encoders();
      const hw = ask.hardware !== false && quality !== 'master' && (codec === 'h264' || codec === 'hevc') ? await hardwareEncoder(codec, have) : null;
      /** @param {string | null} chip */
      const how = (chip) => {
        const { encoder, format } = deliveryEncoding(codec, quality, size, fps ?? 30, have, chip, ask.bitrate ?? null);
        const container = /** @type {{ pix?: string }} */ (format).pix ?? (codec === 'h264' || codec === 'hevc' ? `${TO_709},format=yuv420p` : codec === 'vp9' ? `${TO_709},format=yuva420p` : `${TO_709},format=yuva444p10le`);
        return { encoder, opts: { fps, scale: place.scale, outputSize: size, alpha, silent: ask.audio === false || codec === 'png', format: { ...format, pix: `${place.vf},${container}` }, ...(clip || burn ? { root } : {}),
          ...(ask.loudness != null ? { loudness: ask.loudness } : {}), ...(burn ? { burned: true, burnSubtitles: burn.subtitles } : {}), ...resumeOf(job, codec === 'png' ? 'frames' : 'video') } };
      };
      let { encoder, opts } = how(hw);
      update(job, { encoder });
      const target = clip ? clip.dir : burn ? burn.dir : root;
      const out = outputFile(job, dir, baseName(job.name, ask), CODEC_EXT[codec]);
      if (codec !== 'png') {
        update(job, { out, outputs: [out] });
        await renderTo(job, target, out, () => opts, signal, 0.96, hw ? async () => {
          broken(hw);
          ({ encoder, opts } = how(null));
          update(job, { encoder, framesDone: 0, progress: 0, etaMs: null });
        } : undefined);
        /* upstream 0.3.1: HEVC with alpha says its alpha is straight, as its pixels are (the encoder says associated) */
        if (codec === 'hevc_alpha') await markHevcStraightAlpha(out);
        if (alpha) update(job, { alpha: await alphaOf(out, codec === 'vp9') });
        /* the subtitles as a file beside it, timed to the part exported */
        if (ask.sidecar) {
          const { cues } = await subtitlesOf(root);
          const part = ask.range ? filmSubtitleCuesInRange(cues, ask.range[0] * 1000, ask.range[1] * 1000) : cues;
          const text = ask.sidecar === 'vtt' ? filmSubtitleVtt(part) : filmSubtitleSrt(part);
          if (text) {
            const file = `${out.slice(0, -CODEC_EXT[codec].length)}.${ask.sidecar}`;
            await writeFile(file, text, 'utf8');
            update(job, { outputs: [out, file] });
          }
        }
        return;
      }
      /* a PNG sequence: frames rendered losslessly into a .mov of PNGs, taken out as files, zipped */
      const scratchDir = /** @type {string} */ (scratch);
      const movie = join(scratchDir, 'frames.mov');
      await renderTo(job, target, movie, opts, signal, 0.8);
      update(job, { phase: 'encoding', progress: 0.82, out, outputs: [out] });
      const stem = baseName(job.name, ask);
      await mkdir(join(scratchDir, 'png'));
      await run(['-i', movie, '-c:v', 'copy', '-f', 'image2', '-start_number', '0', join(scratchDir, 'png', '%06d.png')], signal);
      const names = (await readdir(join(scratchDir, 'png'))).sort();
      update(job, { phase: 'finishing', progress: 0.9 });
      await zipFiles(out, names.map((n) => ({ name: `${stem}_${n}`, file: join(scratchDir, 'png', n) })), signal);
    } finally {
      await clip?.remove();
      await burn?.remove();
      if (scratch) await rm(scratch, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  /**
   * ADuDir: a layered video export (src/adudir-layered-render.mjs): the film at its own size, H.264 or HEVC (HLG kept
   * with `hdr`), the subtitles burned in as the editor draws them. Stages and progress are render's own.
   * @param {ExportJob} job @param {string} root @param {string} dir @param {AbortSignal} signal
   */
  async function exportLayered(job, root, dir, signal) {
    const ask = /** @type {VideoAsk & { range?: [number, number] }} */ (job.ask);
    const codec = ask.codec ?? 'h264';
    if (codec !== 'h264' && codec !== 'hevc') throw new ExportError('a layered export is H.264 or HEVC');
    if ((ask.frame ?? 'native') !== 'native' || ask.scale !== undefined || ask.clip) throw new ExportError('a layered export is the whole film in its own frame: export it the compatible way');
    const stage = await stageOf(root);
    if (ask.shortEdge !== undefined && ask.shortEdge !== Math.min(stage.w, stage.h)) throw new ExportError('a layered export is the film\'s own size: export it the compatible way');
    const fps = ask.fps ?? await defaultFps(root); // ADuDir: the film's own rate when none is asked
    const quality = ask.quality ?? 'high';
    const subtitles = ask.burnSubtitles ? await captions(root) : null;
    const can = ffmpegAbilities();
    update(job, { render: 'layered', encoder: `${quality === 'master' ? (codec === 'hevc' ? 'libx265' : 'libx264') : codec === 'hevc' ? can.hevc : can.h264} · layered` });
    const out = outputFile(job, dir, baseName(job.name, ask), CODEC_EXT[codec]);
    update(job, { out, outputs: [out] });
    await renderTo(job, root, out, () => ({
      fps, layered: true, hdr: ask.hdr === true, codec, silent: ask.audio === false,
      ...(ask.loudness != null ? { loudness: ask.loudness } : {}), ...resumeOf(job, 'layered'),
      bitrate: ask.bitrate ?? Math.round(stage.w * stage.h * fps * LAYERED_BITS[quality]),
      ...(quality === 'master' ? { encoder: 'software', crf: 14 } : {}),
      ...(subtitles?.cues.length ? { subtitles } : {}),
    }), signal, 0.96);
    if (ask.sidecar) {
      const { cues } = await subtitlesOf(root);
      const part = ask.range ? filmSubtitleCuesInRange(cues, ask.range[0] * 1000, ask.range[1] * 1000) : cues;
      const text = ask.sidecar === 'vtt' ? filmSubtitleVtt(part) : filmSubtitleSrt(part);
      if (text) {
        const file = `${out.slice(0, -CODEC_EXT[codec].length)}.${ask.sidecar}`;
        await writeFile(file, text, 'utf8');
        update(job, { outputs: [out, file] });
      }
    }
  }

  /** @param {ExportJob} job @param {string} root @param {string} dir @param {AbortSignal} signal */
  async function exportSound(job, root, dir, signal) {
    const ask = /** @type {AudioAsk & { range?: [number, number] }} */ (job.ask);
    const format = ask.format ?? 'wav';
    const codec = SOUND_CODECS[format];
    if (format === 'mp3' && !(await encoders()).has('libmp3lame')) throw new ExportError('this computer\'s ffmpeg has no MP3 encoder (libmp3lame)');
    update(job, { phase: 'audio', encoder: codec[1] });
    const probe = await open(root);
    try {
      const meta = probe.film.meta;
      /* a page without a duration has no end (and no sound: a page has none) */
      const length = meta.duration ?? Infinity;
      const [from, to] = ask.range ? [ask.range[0], Math.min(ask.range[1], length)] : [0, length];
      const clips = await filmSound(probe, from, to);
      if (!clips.length) throw new ExportError('this film has no sound');
      /** @type {{ suffix: string, clips: typeof clips }[]} */
      const plan = [];
      /* named for what each is: the whole mix, or one stem of it */
      if (ask.mix !== false) plan.push({ suffix: ' - mix', clips });
      if (ask.stems) {
        for (const role of STEMS) {
          const part = clips.filter((c) => soundStem(relative(root, c.file).split(sep).join('/')) === role);
          if (part.length) plan.push({ suffix: ` - ${role}`, clips: part });
        }
      }
      const base = baseName(job.name, ask);
      /** @type {string[]} */
      const outputs = [];
      for (const [i, step] of plan.entries()) {
        if (signal.aborted) throw new Error('cancelled');
        const out = outputFile(job, dir, `${base}${step.suffix}`, `.${format}`);
        outputs.push(out);
        update(job, { out: outputs[0], outputs, progress: Math.floor((i / plan.length) * 100) / 100 });
        /* ADuDir: the mix at the loudness asked (src/loudness.mjs); a stem stays as mixed, so the stems still add up */
        await mixAt(mix, step.clips, to - from, out, codec, { loudness: step.suffix === ' - mix' ? ask.loudness : null, scratch: `${out}.float`, signal });
      }
    } finally {
      await probe.close();
    }
  }

  /**
   * Frames of the film drawn at the size asked, as files in `scratch`: one moment (a poster), the seconds `at`, or the
   * middle of each picture clip (clips starting together give one), each named after its clip.
   * @param {ExportJob} job @param {string} root @param {StillsAsk | PosterAsk | SlidesAsk} ask @param {'.png' | '.jpg'} ext
   * @param {string} scratch @param {AbortSignal} signal
   */
  async function stillFrames(job, root, ask, ext, scratch, signal) {
    const burn = await burned(root, ask);
    const probe = await open(burn ? burn.dir : root, burn ? { root } : {}).catch(async (e) => { await burn?.remove(); throw e; });
    try {
      const meta = probe.film.meta;
      /* with subtitles, the frame is the page drawn */
      const stage = burn ? burn.box : { w: meta.width, h: meta.height };
      const frame = burn ? 'native' : ask.frame ?? 'native', fill = ask.fill ?? 'contain';
      const box = frameBox(stage, frame, fill);
      const size = dimsForShortEdge(box, ask.shortEdge ?? Math.min(box.w, box.h));
      const place = framing(stage, frame, fill, size, false);
      /* a page without a duration has no end, and no middle to take a frame from: only the moments asked for */
      const picked = ask.kind === 'poster' ? ask.at != null : Boolean(ask.at?.length);
      if (meta.duration == null && !picked) throw new ExportError('this page has no duration, so it has no middle or end: say which moments to export');
      const length = meta.duration ?? Infinity;
      const end = Math.max(0, length - 1e-3);
      /** @type {{ t: number, label: string }[]} */
      let moments;
      if (ask.kind === 'poster') moments = [{ t: Math.min(end, ask.at ?? length / 2), label: '' }];
      else if (ask.at?.length) moments = ask.at.map((t) => ({ t: Math.min(end, t), label: '' }));
      else {
        const cuts = /** @type {{ id: string, at: number, end: number }[] | null} */ (await probe.film.page.evaluate(() => /** @type {any} */ (window).__filmCuts?.() ?? null));
        moments = [];
        let lastAt = -Infinity;
        for (const c of [...(cuts ?? [])].sort((a, b) => a.at - b.at)) {
          if (!(c.end > c.at) || c.at >= length || c.at - lastAt < 0.4) continue;
          lastAt = c.at;
          moments.push({ t: Math.min(end, (c.at + Math.min(c.end, length)) / 2), label: c.id });
        }
        if (!moments.length) moments = [{ t: length / 2, label: '' }];
        moments = moments.slice(0, 120);
      }
      update(job, { phase: 'rendering', framesTotal: moments.length });
      const film = await FilmPage.open(probe.browser, probe.site.url, probe.entry, { scale: place.scale });
      /** @type {{ name: string, file: string, label: string }[]} */
      const files = [];
      try {
        for (const [i, m] of moments.entries()) {
          if (signal.aborted) throw new Error('cancelled');
          await film.seek(m.t);
          const png = await film.capture({ format: 'png' });
          const name = `${String(i + 1).padStart(2, '0')}${m.label ? ` ${safeName(m.label)}` : ''}${ext}`;
          const file = join(scratch, name);
          await run(['-f', 'png_pipe', '-i', '-', '-vf', place.vf, '-frames:v', '1', ...(ext === '.jpg' ? ['-q:v', '2'] : []), file], signal, png);
          files.push({ name, file, label: m.label });
          update(job, { framesDone: i + 1, progress: Math.floor(((i + 1) / moments.length) * 0.9 * 100) / 100 });
        }
      } finally {
        await film.close();
      }
      return { files, size };
    } finally {
      await probe.close();
      await burn?.remove();
    }
  }

  /** A poster or scene stills. @param {ExportJob} job @param {string} root @param {string} dir @param {AbortSignal} signal */
  async function exportStills(job, root, dir, signal) {
    const ask = /** @type {StillsAsk | PosterAsk} */ (job.ask);
    const ext = ask.format === 'jpg' ? '.jpg' : '.png';
    const scratch = await mkdtemp(join(tmpdir(), 'adudir-motion-export-'));
    update(job, { encoder: ext === '.jpg' ? 'mjpeg' : 'png' });
    try {
      const { files } = await stillFrames(job, root, ask, ext, scratch, signal);
      update(job, { phase: 'finishing' });
      const base = baseName(job.name, ask);
      if (files.length === 1) {
        const out = outputFile(job, dir, ask.kind === 'stills' ? `${base} ${files[0].name.replace(/\.\w+$/, '')}` : base, ext);
        await writeFile(out, readFileSync(files[0].file));
        update(job, { out, outputs: [out] });
      } else {
        const out = outputFile(job, dir, base, '.zip');
        update(job, { out, outputs: [out] });
        await zipFiles(out, files, signal);
      }
    } finally {
      await rm(scratch, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  /** Slides: the scene stills as a PowerPoint deck or a PDF. @param {ExportJob} job @param {string} root @param {string} dir @param {AbortSignal} signal */
  async function exportSlides(job, root, dir, signal) {
    const ask = /** @type {SlidesAsk} */ (job.ask);
    const pdf = ask.format === 'pdf';
    const scratch = await mkdtemp(join(tmpdir(), 'adudir-motion-export-'));
    update(job, { encoder: pdf ? 'pdf' : 'pptx' });
    try {
      const { files, size } = await stillFrames(job, root, { ...ask, shortEdge: ask.shortEdge ?? 1080 }, '.jpg', scratch, signal);
      if (signal.aborted) throw new Error('cancelled');
      update(job, { phase: 'encoding', progress: 0.92 });
      const pages = await Promise.all(files.map(async (f) => ({ jpeg: await readFile(f.file), w: size.w, h: size.h, label: f.label })));
      const out = outputFile(job, dir, baseName(job.name, ask), pdf ? '.pdf' : '.pptx');
      update(job, { out, outputs: [out] });
      if (pdf) await writeFile(out, await slidesPdf(pages));
      else await writePptx(out, pages, job.name, signal);
    } finally {
      await rm(scratch, { recursive: true, force: true, maxRetries: 5 });
    }
  }

  /** The film's subtitles as a file. @param {ExportJob} job @param {string} root @param {string} dir */
  async function exportSubtitles(job, root, dir) {
    const ask = /** @type {SubtitlesAsk & { range?: [number, number] }} */ (job.ask);
    const { cues: all } = await subtitlesOf(root);
    const cues = ask.range ? filmSubtitleCuesInRange(all, ask.range[0] * 1000, ask.range[1] * 1000) : all;
    const format = ask.format ?? 'srt';
    const text = format === 'vtt' ? filmSubtitleVtt(cues) : format === 'txt' ? filmSubtitleTranscript(cues) : filmSubtitleSrt(cues);
    if (!text) throw new ExportError('this film has no subtitles');
    update(job, { encoder: format });
    const out = outputFile(job, dir, baseName(job.name, ask), `.${format}`);
    update(job, { out, outputs: [out] });
    await writeFile(out, text, 'utf8');
  }

  /**
   * The timeline for an editing program: a folder with the XML, the media it points at, and the subtitles as SRT
   * (see nle.mjs), or a 剪映 or CapCut draft (jianying.mjs) in the app's drafts folder. Made in a hidden folder beside it and moved
   * into place when whole.
   * @param {ExportJob} job @param {string} root @param {string} out @param {AbortSignal} signal
   */
  async function exportNle(job, root, out, signal) {
    const ask = /** @type {NleAsk} */ (job.ask);
    const fcp = ask.format === 'fcpxml';
    const app = ask.format === 'jianying' || ask.format === 'capcut' ? ask.format : null;
    /* a draft goes where its app lists its drafts, when the app is on this computer */
    const dir = out;
    const fps = nleFps(ask.fps ?? await defaultFps(root)); // ADuDir: the film's own rate when none is asked
    const mode = ask.audio ?? 'clips';
    const title = safeName(job.name);
    update(job, { encoder: 'prores_ks' });
    /* the edit with every track shown: a hidden track comes over disabled, one click from back on, so it is drawn too */
    const doc = existsSync(join(root, FILM_FILE)) ? filmDoc(root)
      : { stage: await stageOf(root), tracks: [{ clips: [{ src: 'index.html', id: title }] }] };
    /* a source out of the project fails the export before anything is drawn */
    for (const track of doc.tracks) for (const row of track.clips) clipPath(root, row.src);
    const { cues, style: shown } = ask.subtitles === false ? { cues: [], style: null } : await subtitlesOf(root).catch((error) => {
      if (fcp) throw error;
      return { cues: [], style: null };
    });
    const scratch = join(root, '.adudir-motion', 'cache', 'export', `nle-${randomBytes(4).toString('hex')}`);
    const final = outputFile(job, dir, baseName(job.name, ask), '');
    const staging = join(dir, `.${basename(final)}.partial-${job.id}`);
    try {
      await mkdir(scratch, { recursive: true });
      await filmElsewhere(root, scratch, { stage: doc.stage, tracks: doc.tracks.map((t) => ({ clips: t.clips })) });
      const probe = await open(scratch, { root });
      /** @type {{ id: string, at: number, end: number, from: number, to: number, speed: number, native: number | null, w: number | null, h: number | null,
       *   fit: string | null, position: string | null }[]} */
      let loaded;
      /** @type {{ clip: string, fromPage: string, at: number, to: number | null, volume: number, pageSfx: { at: number, id?: string, src?: string, label?: string } }[]} */
      let pageSfx = [];
      try {
        loaded = await probe.film.page.evaluate(() => /** @type {any} */ (window).__filmEditor.stage.clips().map((/** @type {any} */ c) => {
          /* upstream #450: where a picture sits in its box, as the browser computes it (Basic Motion says contain/cover) */
          const css = c.el instanceof Element ? getComputedStyle(c.el) : null;
          return { id: c.id, at: c.at, end: c.end, from: c.span.from, to: c.span.to, speed: c.span.speed,
            native: Number.isFinite(c.native) ? c.native : null, w: c.nw ?? null, h: c.nh ?? null,
            fit: css ? css.objectFit : null, position: css ? css.objectPosition : null };
        }));
        /* ADuDir: the sound effects pages declare (adudir-page-sfx.mjs), placed as the timeline plays them */
        pageSfx = await probe.film.page.evaluate(() => (/** @type {any} */ (window).__filmSounds?.() ?? [])
          .filter((/** @type {any} */ s) => s.fromPage)
          .map((/** @type {any} */ s) => ({ clip: s.clip, fromPage: s.fromPage, at: s.at, to: s.to, volume: s.volume, pageSfx: s.pageSfx })));
      } finally {
        await probe.close();
      }
      if (signal.aborted) throw new Error('cancelled');
      const byId = new Map(loaded.map((c) => [c.id, c]));

      /* every source's facts, once */
      /** @type {Map<string, import('./nle.mjs').SourceFacts>} */
      const facts = new Map();
      const factsOf = async (/** @type {string} */ path) => {
        if (!facts.has(path)) facts.set(path, existsSync(path) ? await probeSource(path) : {});
        return /** @type {import('./nle.mjs').SourceFacts} */ (facts.get(path));
      };
      /** @type {import('./nle.mjs').NlePicture[]} */
      const pictures = [];
      /* a sound of this export: also its ducking (data-adudir-duck), its track's id, and the gain worked out for it */
      /** @type {(import('./nle.mjs').NleSound & { duck?: string, trackId?: string, gain?: { file: string, offset?: number } })[]} */
      const sounds = [];
      let duration = 0;
      for (const [ti, track] of doc.tracks.entries()) {
        for (const row of track.clips) {
          const c = byId.get(row.id);
          const kind = kindOf(row);
          if (!c || !kind) continue;
          const path = clipPath(root, row.src);
          const volume = /** @type {{ volume?: number }} */ (row).volume ?? 1;
          const heard = !track.muted && !track.hidden && volume > 0;
          const fade = fittedFade(clipFade(row), c.end - c.at);
          if (!track.hidden) duration = Math.max(duration, c.end);
          if (kind !== 'sound') {
            /** @type {import('./nle.mjs').SourceFacts | null} */
            let f = kind === 'page' ? null : { ...(await factsOf(path)), ...(c.w && c.h ? { w: c.w, h: c.h } : {}) };
            /* a drawing has no pixels of its own: it is drawn as big as it shows, so the editor doesn't blow it up */
            if (f?.w && f.h && /\.svg$/i.test(row.src)) {
              const k = pictureRect(kind, { w: f.w, h: f.h }, doc.stage, row.box).w / f.w;
              f = { ...f, w: Math.max(1, Math.round(f.w * k)), h: Math.max(1, Math.round(f.h * k)) };
            }
            pictures.push({ id: row.id, kind, src: row.src, path, at: c.at, end: c.end, from: c.from, speed: c.speed, box: row.box,
              /* upstream #450: a style that only places it in its box (object-fit / object-position, as our split layout and
                 canvas fill write) or says what CSS does anyway is no look of its own: placed by Basic Motion, not baked */
              track: ti, hidden: Boolean(track.hidden), styled: Boolean(row.class || ownLook(row.style ?? '').length),
              ...(c.fit ? { fit: c.fit } : {}), ...(c.position ? { position: c.position } : {}), ...(fade ? { faded: true } : {}), facts: f });
          }
          if (kind === 'sound' || kind === 'video') {
            const f = await factsOf(path);
            if (f.hasAudio) {
              sounds.push({ id: row.id, src: row.src, path, at: c.at, from: c.from, to: c.to, speed: c.speed, volume,
                enabled: heard, role: soundStem(row.src), track: ti, facts: f, ...(kind === 'video' ? { picture: row.id } : {}), ...(fade ? { fade } : {}), ...(clipVolumeEnvelope(row) ? {envelope:clipVolumeEnvelope(row)} : {}),
                /* ADuDir: music ducking under the voice (data-adudir-duck): its stem is mixed with it */
                ...(row.attrs?.['data-adudir-duck'] !== undefined ? { duck: row.attrs['data-adudir-duck'], trackId: track.attrs?.['data-adudir-track-id'] } : { trackId: track.attrs?.['data-adudir-track-id'] }) });
            }
          }
        }
      }
      /* ADuDir: each page's sound effects as audio clips of their own, on its track, their files copied with the rest
         (a library sound from the library), so another editor has them */
      for (const [ti, track] of doc.tracks.entries()) {
        for (const row of track.clips) {
          for (const x of pageSfx.filter((y) => y.fromPage === row.id)) {
            const ownSrc = x.pageSfx.src ? posix.normalize(posix.join(posix.dirname(String(row.src).split(/[?#]/)[0]), x.pageSfx.src)) : null;
            let path;
            try { path = x.pageSfx.id ? libraryFile(x.pageSfx.id) : clipPath(root, /** @type {string} */ (ownSrc)); } catch { path = null; }
            if (!path || !existsSync(path)) continue;
            const f = await factsOf(path);
            if (!f.hasAudio) continue;
            const to = Number.isFinite(x.to) ? /** @type {number} */ (x.to) : f.duration;
            if (!Number.isFinite(to) || !(/** @type {number} */ (to) > 0)) continue;
            sounds.push({ id: x.clip.replace('#', '-'), src: ownSrc ?? `sfx/${basename(path)}`, path, at: x.at, from: 0, to: /** @type {number} */ (to), speed: 1, volume: x.volume,
              enabled: !track.muted && !track.hidden, role: 'sfx', track: ti, facts: f, ...{ trackId: track.attrs?.['data-adudir-track-id'] } });
          }
        }
      }
      if (!pictures.length && !sounds.length) throw new ExportError('the film is empty');

      await mkdir(join(staging, 'media'), { recursive: true });
      /* stems: each role's sound mixed (what is heard: muted tracks and silenced clips out) */
      /** @type {Map<import('./nle.mjs').SoundRole, string>} */
      const stems = new Map();
      /* ADuDir: each ducking sound's gain, from what is heard (as filmSound works it out for a render): mixed into its
         stem, or (its own clip in the editor's timeline) written as its volume keyframes, the person's to adjust there */
      const heardSounds = sounds.filter((x) => x.enabled);
      if (heardSounds.some((x) => x.duck !== undefined)) {
        const resolved = await resolveDucks(heardSounds.map((x) => ({ clip: x.id, src: x.src, at: x.at, from: x.from, to: x.to, speed: x.speed, volume: x.volume, duck: x.duck, trackId: x.trackId })),
          { root, duration: duration || 0.001, work: join(scratch, 'duck') });
        for (const r of resolved) {
          const x = r.gain && heardSounds.find((y) => y.id === r.clip);
          if (!x) continue;
          if (mode === 'stems') { x.gain = r.gain; continue; }
          const own = x.envelope, speed = x.speed ?? 1;
          const gains = own ? Float32Array.from(r.duckGains, (g, i) => g + 20 * Math.log10(Math.max(1e-6, volumeAt(own, x.from + (i / DUCK_RATE) * speed)))) : r.duckGains;
          x.envelope = bakeEnvelope(gains, { from: x.from ?? 0, speed });
        }
      }
      if (mode === 'stems') {
        update(job, { phase: 'audio', progress: 0.02 });
        for (const role of STEMS) {
          const part = sounds.filter((x) => x.enabled && x.role === role);
          if (!part.length) continue;
          if (signal.aborted) throw new Error('cancelled');
          const file = join(scratch, `${role}.wav`);
          await mix(part.map((x) => ({ file: x.path, at: x.at, from: x.from, to: x.to, volume: x.volume, speed: x.speed, ...(x.envelope ? {envelope:x.envelope} : {}), ...(x.gain ? { gain: x.gain } : {}),
            ...(x.fade ? { fade: { in: x.fade[0], out: x.fade[1], length: (x.to - x.from) / x.speed, skip: 0 } } : {}) })),
            duration || 0.001, file, SOUND_CODECS.wav, { signal });
          stems.set(role, file);
        }
      }

      const timeline = planNleTimeline({ stage: doc.stage, duration: duration || 0.001, pictures, sounds },
        { title, fps, audio: mode, media: ask.media ?? 'copy', mediaDir: join(work.get(job.id)?.publication?.publicPath(final) ?? final, 'media'), stems: [...stems.keys()],
          audioTracks: fcp ? 'source' : 'roles' });
      const staged = (/** @type {import('./nle.mjs').NleFile} */ f) => join(staging, 'media', basename(f.path));

      /* each web page (and each picture Basic Motion can't place) drawn alone, full frame, with alpha */
      const renders = timeline.files.filter((f) => f.job.kind === 'render');
      const totalFrames = renders.reduce((n, f) => n + (f.job.kind === 'render' ? f.job.frames : 0), 0);
      const tick = frames(job, 0.88);
      let framesBefore = 0;
      for (const file of renders) {
        if (file.job.kind !== 'render') continue;
        const { clip: id, frames } = file.job;
        const p = /** @type {import('./nle.mjs').NlePicture} */ (pictures.find((x) => x.id === id));
        const native = byId.get(id)?.native ?? Infinity;
        /* as long as its frames on the sequence: a page holds its last frame, a still lasts as long as it is told */
        const time = p.kind === 'video' ? [p.from, Math.min(native, p.from + (frames / timeline.rate.fps) * p.speed)] : [p.from, p.from + frames / timeline.rate.fps];
        const one = await clipFilm(root, id, { change: { time }, doc });
        const offset = framesBefore;
        try {
          await renderAttempt(job, [one.dir], () => ({
            root, alpha: true, silent: true, fps: timeline.rate.fps,
            onProgress: (/** @type {number} */ done) => tick(offset + done, totalFrames),
          }), staged(file), signal);
        } finally {
          await one.remove();
        }
        framesBefore += frames;
        /* a source shorter than its place by a frame of rounding: the clip ends where its picture does */
        const made = await countFrames(staged(file));
        if (made > 0 && made !== frames) {
          file.durationFrames = made;
          for (const t of timeline.video) for (const c of t.clips) if (c.fileId === file.id) { c.out = made; c.end = c.start + made; }
        }
      }

      update(job, { phase: 'encoding', progress: 0.9, rate: 0, etaMs: null });
      const others = timeline.files.filter((f) => f.job.kind !== 'render' && f.job.kind !== 'link');
      /** @type {import('playwright-core').Browser | null} */
      let browser = null;
      try {
        for (const [i, file] of others.entries()) {
          if (signal.aborted) throw new Error('cancelled');
          const make = file.job;
          const to = staged(file);
          /* a clone on APFS: instant, and no more room taken. Windows 真机 11-17 (W0094): the source is the export's frozen,
             read-only snapshot; the copy in the person's folder is theirs to edit, never read-only */
          if (make.kind === 'copy') await copyWritable(make.from, to, fsConstants.COPYFILE_FICLONE);
          else if (make.kind === 'stem') await copyWritable(/** @type {string} */ (stems.get(make.role)), to);
          else if (make.kind === 'raster') {
            browser ??= await launch();
            await rasterize(browser, make.from, make.w, make.h, to);
          } else if (make.kind === 'transcode') await transcode(make, to, signal);
          update(job, { progress: Math.floor((0.9 + 0.08 * ((i + 1) / others.length)) * 100) / 100 });
        }
      } finally {
        await browser?.close();
      }

      update(job, { phase: 'finishing', progress: 0.98 });
      if (app) {
        /* the app on Windows reads draft_content.json, on a Mac draft_info.json: the same draft in both */
        const publicFinal = work.get(job.id)?.publication?.publicPath(final) ?? final;
        const draft = /* ADuDir:. The subtitles' language: a translation shown alone is in its own; else told from the words (jianying.mjs) */
        jianyingDraft(timeline, { app, name: basename(final), folder: publicFinal, root: dirname(publicFinal), cues, language: shown?.bilingual ? null : shown?.language });
        const info = JSON.stringify(draft.info);
        await writeFile(join(staging, 'draft_info.json'), info, 'utf8');
        await writeFile(join(staging, 'draft_content.json'), info, 'utf8');
        await writeFile(join(staging, 'draft_meta_info.json'), JSON.stringify(draft.meta), 'utf8');
      } else {
        const srt = filmSubtitleSrt(cues);
        if (srt) await writeFile(join(staging, `${title}.srt`), srt, 'utf8');
        const xml = fcp ? fcpxmlDocument(timeline, { cues }) : xmemlDocument(timeline);
        await writeFile(join(staging, `${title}.${fcp ? 'fcpxml' : 'xml'}`), xml, 'utf8');
      }
      if (signal.aborted) throw new Error('cancelled');
      if (!(await readdir(join(staging, 'media'))).length) await rmdir(join(staging, 'media'));
      await rename(staging, final);
      const media = existsSync(join(final, 'media')) ? (await readdir(join(final, 'media'))).sort().map((n) => join(final, 'media', n)) : [];
      const first = app ? 'draft_info.json' : fcp ? '.fcpxml' : '.xml';
      const top = (await readdir(final)).filter((n) => n !== 'media').sort((a, b) => Number(!a.endsWith(first)) - Number(!b.endsWith(first)) || a.localeCompare(b));
      /* the XML (the draft) first: "Show in Finder" shows the first */
      const outputs = [...top.map((n) => join(final, n)), ...media];
      update(job, { out: outputs[0], outputs });
    } finally {
      await rm(scratch, { recursive: true, force: true, maxRetries: 5 });
      await rm(staging, { recursive: true, force: true });
    }
  }

  /**
   * The project itself (see projectFiles): a zip holding its folder, or the folder, under the project's name. Copied
   * a piece at a time, so its footage can be any size; a link to a file is copied as the file.
   * @param {ExportJob} job @param {string} root @param {string} dir @param {AbortSignal} signal
   */
  async function exportProject(job, root, dir, signal) {
    const ask = /** @type {ProjectAsk} */ (job.ask);
    const title = safeName(job.name);
    const files = await projectFiles(root, ask.parts ?? [], resolve(dir));
    const total = Math.max(1, files.reduce((n, f) => n + f.size, 0));
    let told = 0;
    const copied = (/** @type {number} */ bytes) => {
      if (Date.now() - told < 200 && bytes < total) return;
      told = Date.now();
      update(job, { phase: 'copying', progress: Math.floor((bytes / total) * 99) / 100 });
    };
    if ((ask.as ?? 'zip') === 'zip') {
      const out = outputFile(job, dir, title, '.zip');
      update(job, { out, outputs: [out] });
      await zipFiles(out, files.map((f) => ({ name: `${title}/${f.name}`, file: f.file })), signal, copied);
      return;
    }
    const final = outputFile(job, dir, title, '');
    const staging = join(dir, `.${basename(final)}.partial-${job.id}`);
    try {
      let bytes = 0;
      for (const f of files) {
        if (signal.aborted) throw new Error('cancelled');
        const to = join(staging, ...f.name.split('/'));
        await mkdir(dirname(to), { recursive: true });
        await copyWritable(f.file, to, fsConstants.COPYFILE_FICLONE);
        copied(bytes += f.size);
      }
      await mkdir(staging, { recursive: true });
      await rename(staging, final);
      update(job, { out: final, outputs: [final] });
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }

  async function next() {
    if (running) return;
    /* the oldest waiting: the list is newest first, and exports run in the order asked */
    const job = jobs.filter(j => j.status === 'waiting').sort((a, b) => (a.queueOrder ?? 0) - (b.queueOrder ?? 0))[0];
    if (!job) return;
    running = true;
    /* c5 11-12: the preview's background renders give way while an export runs (preview-cache.mjs) */
    const previewsBack = holdPreviews();
    const entry = work.get(job.id);
    if (!entry) { running = false; previewsBack(); return; }
    const { folder, abort, snapshot } = entry;
    if (entry.reservation) {
      update(job, { status: 'running', phase: 'rendering', startedAt: Date.now() });
      // The host releases only after its opaque template helper has actually stopped. Cancellation never
      // starts the next encoder while that helper still owns a process.
      try {
        const result = await entry.reservation.done;
        update(job, { status: abort.signal.aborted ? 'cancelled' : result.ok ? 'done' : 'failed', progress: result.ok ? 1 : 0, finishedAt: Date.now(), phase: null });
      } finally { work.delete(job.id); running = false; previewsBack(); next(); }
      return;
    }
    try {
      entry.execution = createExportAttempts({ abort, deadlineMs,
        verify: snapshot ? async signal => { const frozen = await snapshot; if (!frozen.verify || !frozen.digest) throw new ExportError('冻结输入无法复核，不能自动重试'); await frozen.verify(signal); } : undefined,
        onChange: async execution => { update(job, { execution }); await entry.publication?.recordExecution(execution); },
      });
      // ADuDir: the snapshot started when queued, including while earlier jobs run.
      const frozen = snapshot ? await snapshot : null;
      const root = frozen?.root ?? entry.root;
      abort.signal.throwIfAborted();
      // Windows 真机 11-16: a drive root (E:\ as the export folder) — Node's recursive mkdir refuses it there
      await ensureFolder(folder);
      update(job, { status: 'running', phase: 'preparing', startedAt: Date.now() });
      const kind = job.ask.kind;
      await withMotionResources({ kind: ['video', 'nle'].includes(kind) ? 'render' : 'media', signal: abort.signal }, async lease => {
      update(job, { resources: { profile: RESOURCE_BUDGET_PROFILE, units: lease.units, waitedMs: lease.waitedMs } });
      let destination = folder;
      if (kind === 'nle' && (job.ask.format === 'jianying' || job.ask.format === 'capcut')) {
        const requested = drafts(job.ask.format);
        if (requested && await writableFolder(requested)) destination = requested;
        else if (requested) update(job, { draftsRefused: requested });
      }
      await recoverExportPublications(destination);
      entry.publication = await createExportPublication(destination, { id: job.id, signal: abort.signal, metadata: { project: job.project, name: job.name, ask: job.ask, at: job.at, inputSnapshot: frozen?.digest ?? null, execution: entry.execution?.snapshot(), resources: job.resources } });
      const staging = entry.publication.directory;
      if (kind === 'video') await exportVideo(job, root, staging, abort.signal);
      else if (kind === 'audio') await exportSound(job, root, staging, abort.signal);
      else if (kind === 'subtitles') await exportSubtitles(job, root, staging);
      else if (kind === 'slides') await exportSlides(job, root, staging, abort.signal);
      else if (kind === 'nle') await exportNle(job, root, staging, abort.signal);
      else if (kind === 'project') await exportProject(job, root, staging, abort.signal);
      else await exportStills(job, root, staging, abort.signal);
      update(job, { phase: 'validating', rate: 0, etaMs: null });
      /* 总指挥 11-21 (986 September: 27.9 s of black went out as done): a video's long near-black stretches, said with the
         result (render-verify.mjs scanLongBlack: light words on a dark page are not black; a transparent film none).
         Only said — the film is delivered all the same; a scan that cannot finish says nothing */
      if (kind === 'video') {
        const film = job.outputs.find((file) => /\.(?:mp4|mov|m4v|webm|mkv)$/i.test(file));
        const alpha = ALPHA_CODECS.has(/** @type {VideoAsk} */ (job.ask).codec ?? 'h264');
        if (film && !alpha) {
          const longs = await scanLongBlack(film, { signal: AbortSignal.any([abort.signal, AbortSignal.timeout(180_000)]) }).catch(() => []);
          if (longs.length) update(job, { longBlack: longs.map(({ from, to, long }) => ({ from, to, long })), notice: longBlackSaid(longs) });
        }
      }
      await frozen?.verify?.(abort.signal);
      update(job, { phase: 'publishing', rate: 0, etaMs: null });
      const result = await entry.publication.publish(job.outputs, entry.proofs);
      const bytes = result.artifacts.reduce((n, file) => n + file.bytes, 0);
      /* its staging folder (.adu-export-…) goes before it is said done: whoever sees "done" reads the folder as it stays
         (it was left a moment after, beside a 剪映 draft) */
      await entry.publication.dispose().catch(() => {});
      update(job, { ...result, out: result.outputs[0], status: 'done', progress: 1, phase: null, etaMs: null, bytes, finishedAt: Date.now() });
      });
    } catch (e) {
      // Never delete guessed public paths. Only this transaction can dispose its owned files.
      const ended = { phase: null, etaMs: null, outputs: [], out: undefined, finishedAt: Date.now() };
      const failure = abort.signal.aborted ? abort.signal.reason : e, errorCode = exportFailureCode(failure);
      const cancelled = abort.signal.aborted && errorCode !== 'export_deadline';
      update(job, cancelled ? { ...ended, status: 'cancelled', errorCode } : { ...ended, status: 'failed', errorCode, error: failure instanceof Error ? failure.message : String(failure) });
      await entry.publication?.recordFailure({ status: job.status, errorCode, error: job.error, execution: entry.execution?.snapshot() }).catch(() => {});
    } finally {
      entry.execution?.dispose();
      await entry.publication?.dispose().catch(() => {});
      // ADuDir: a finished/failed/cancelled render never retains its private source copy.
      await release(snapshot).catch(()=>{});
      work.delete(job.id);
      running = false;
      previewsBack();
      next();
    }
  }

  /** @param {{ id: string, name: string, path: string }} project @param {ExportAsk} ask @param {string} folder @param {boolean} [reservation] */
  function queue(project, ask, folder, reservation = false) {
    /** @type {ExportJob} */
    const job = {
      id: randomBytes(6).toString('hex'), project: project.id, name: project.name, label: ask.label ?? '', kind: ask.kind, ask,
      status: 'waiting', progress: 0, phase: null, framesDone: 0, framesTotal: 0, rate: 0, etaMs: null, encoder: null,
      outputs: [], bytes: null, alpha: null, at: Date.now(), startedAt: null, finishedAt: null,
    };
    job.queueOrder = ++queueSequence;
    jobs.unshift(job);
    if (reservation) job.reservation = true;
    const abort=new AbortController(),snapshot=reservation ? null : snapshots?.capture(project.path,abort.signal)??null;
    void snapshot?.catch(()=>{});
    /** @type {(result: {ok:boolean}) => void} */
    let release = () => {};
    /** @type {{done:Promise<{ok:boolean}>,release:(result:{ok:boolean})=>void} | undefined} */
    const reserved = reservation ? {done:new Promise(resolve => {release=resolve;}),release:result=>release(result)} : undefined;
    work.set(job.id, { root: project.path, folder, abort, snapshot, proofs: new Map(), ...(reserved ? { reservation: reserved } : {}) });
    onChange({ ...job, outputs: [] });
    return job;
  }

  return {
    /** Host-owned template renders enter the very same queue as native exports. */
    reserve(/** @type {{id:string,name:string,path:string}} */ project) {
      const job = queue(project, {kind:'video',label:'模板制作'}, '', true); next(); return visible(job);
    },
    releaseReserved(/** @type {string} */ id, /** @type {boolean} */ ok) {
      const entry = work.get(id);
      if (!entry?.reservation) return;
      entry.reservation.release({ok});
    },
    /** Queue an export of the project at `root`. @param {{ id: string, name: string, path: string }} project @param {ExportAsk} ask @param {{ folder?: string }} [where] */
    start(project, ask, where = {}) {
      /* a folder given as a bare string was read as no folder at all, and the export went to the Desktop (11-09) */
      if (where === null || typeof where !== 'object' || Array.isArray(where)) throw new ExportError('where: { folder? }, not a bare path');
      const job = queue(project, checkedSnapshotAsk(ask), folderOf(where.folder));
      next();
      return { ...job };
    },
    /**
     * Queue several exports at once (`{ jobs: [ask…], folder? }`): all of them, or, when one is wrong, none.
     * @param {{ id: string, name: string, path: string }} project @param {{ jobs?: unknown, folder?: unknown, name?: unknown, priority?: unknown }} body
     */
    startAll(project, body) {
      if (!Array.isArray(body?.jobs) || !body.jobs.length || body.jobs.length > 24) throw new ExportError('jobs: a list of 1 to 24 exports');
      const asks = body.jobs.map((ask) => checkedSnapshotAsk(/** @type {ExportAsk} */ (ask)));
      const folder = folderOf(body.folder);
      /* ADuDir: the files take the name the person knows the project by (the host's), not its working folder's
         (纸面透视-口播讲解-39d52d40); safeName keeps it a file name */
      const named = typeof body.name === 'string' && body.name.trim() ? { ...project, name: body.name.trim() } : project;
      /* 总指挥 11-15: the person's own export (the desktop app says so) goes before an assistant's work and a test's */
      const priority = body.priority === 'user' ? 'user' : 'assistant';
      const queued = asks.map((ask) => queue(named, ask, folder));
      for (const job of queued) job.priority = priority;
      next();
      return queued.map((job) => ({ ...job }));
    },
    /** The exports of a project, newest first (those of this launch). */
    list: (/** @type {string} */ projectId) => jobs.filter((j) => j.project === projectId).map(visible),
    /** Move one waiting job across the global queue; never interrupt the running export. */
    reorder(/** @type {string} */ id, /** @type {'earlier'|'later'} */ direction) {
      if (!['earlier', 'later'].includes(direction)) throw new ExportError('invalid queue direction');
      const waiting = jobs.filter(job => job.status === 'waiting').sort((a, b) => (a.queueOrder ?? 0) - (b.queueOrder ?? 0));
      const index = waiting.findIndex(job => job.id === id);
      if (index < 0) throw new ExportError('only a waiting export can be reordered', 409);
      const neighbour = waiting[index + (direction === 'earlier' ? -1 : 1)];
      if (!neighbour) return;
      const job = waiting[index], order = job.queueOrder;
      update(job, { queueOrder: neighbour.queueOrder }); update(neighbour, { queueOrder: order });
    },
    /** Cancel a waiting or running export. */
    cancel(/** @type {string} */ id) {
      const job = jobs.find((j) => j.id === id);
      if (!job) throw new ExportError('no such export', 404);
      if (job.status === 'waiting') {
        // ADuDir: a waiting job may still be preparing its frozen inputs.
        const entry=work.get(id);entry?.abort.abort();void release(entry?.snapshot).catch(()=>{});
        work.delete(id); update(job, { status: 'cancelled', finishedAt: Date.now() }); return;
      }
      const running = work.get(id);
      if (!running || running.abort.signal.aborted) return;
      /* said at once: stopping a render takes a moment (its browsers and encoders closing) */
      update(job, { cancelling: true, etaMs: null });
      running.abort.abort();
    },
    /** How many subtitle cues the film at `root` has (0 when they can't be read): the dialog's subtitle choices need some. */
    async subtitles(/** @type {string} */ root) {
      try { return (await subtitlesOf(root)).cues.length; } catch { return 0; }
    },
    /** Whether an export is waiting or running. */
    busy: () => work.size > 0 || jobs.some((j) => j.status === 'waiting'),
    /**
     * ADuDir: every export of this launch as the desktop app watches them (keeping the Mac awake, telling the person when
     * one ends while the window is in the background, refusing a restart that would lose one, and saying how far one is
     * when the person quits). Names, states and progress only.
     */
    activity: () => ({ busy: work.size > 0 || jobs.some((j) => j.status === 'waiting'),
      /* 11-15: a template's render holding a slot (一键成片) too, marked `reserved`: said at quitting, never a 导出完成 notice */
      jobs: jobs.map((j) => ({ id: j.id, project: j.project, name: j.name, label: j.label, kind: j.kind,
        status: j.status, progress: j.progress, finishedAt: j.finishedAt, ...(j.reservation ? { reserved: true } : {}) })) }),
    /** Stop everything (Studio is closing). */
    stopAll() { for (const id of [...work.keys()]) this.cancel(id); },
    // ADuDir: shutdown waits for render cancellation and snapshot cleanup before the engine exits.
    async settled() {
      const until=Date.now()+15_000;
      while((work.size||running||cleanup.size)&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,25));
      if(work.size||running||cleanup.size)throw new Error('export cleanup timed out');
    },
  };
}

/**
 * render (src/render.mjs) in a process of its own (render-worker.mjs), as an editor's export runs apart from the editor:
 * what breaks in its browsers or encoders ends that export, said in its error, and never Studio. Same arguments and
 * result as render; `signal` asks it to stop, and it is ended if it has not after a few seconds.
 * @param {string[]} args @param {Record<string, any>} opts @returns {Promise<{ out: string, lines: string[], artifact: import('../../src/artifact-publication.mjs').ArtifactReceipt }>}
 */
function render(args, opts) {
  const { signal, onProgress, onStage, onWaiting, onLanes, ...rest } = opts;
  return new Promise((done, fail) => {
    if (signal?.aborted) return fail(new Error('cancelled'));
    const child = fork(fileURLToPath(new URL('./render-worker.mjs', import.meta.url)), [], { stdio: ['ignore', 'inherit', 'pipe', 'ipc'] });
    let said = '';
    child.stderr?.on('data', (d) => { said = (said + d).slice(-4000); process.stderr.write(d); });
    /** @type {any} */ let result;
    /** @type {Error | undefined} */ let failure;
    /** @type {ReturnType<typeof setTimeout> | undefined} */ let escalation;
    function cancel() {
      if (child.connected) child.send({ type: 'cancel' }, () => {});
      escalation ??= setTimeout(() => { if (child.exitCode == null && child.signalCode == null) child.kill('SIGKILL'); }, 5000);
      escalation.unref();
    }
    signal?.addEventListener('abort', cancel, { once: true });
    child.on('message', (/** @type {any} */ m) => {
      if (m?.type === 'progress') onProgress?.(m.done, m.total);
      else if (m?.type === 'stage' && ['rendering', 'encoding', 'audio', 'validating', 'publishing'].includes(m.phase)) onStage?.(m.phase);
      else if (m?.type === 'waiting' && typeof m.line === 'string') onWaiting?.(m.line);
      else if (m?.type === 'lanes' && m.lanes && typeof m.lanes === 'object') onLanes?.(m.lanes);
      else if (m?.type === 'done') result = m.result;
      else if (m?.type === 'failed') failure = Object.assign(new Error(m.error), { code: m.code });
      /* 11-13: a closed template's file the render needs, asked of the desktop through this process (render-worker.mjs) */
      else if (m?.type === 'sealed-read' && Number.isInteger(m.id) && typeof m.root === 'string' && typeof m.path === 'string') {
        const access = sealedAccess();
        const reply = (/** @type {Record<string, unknown>} */ body) => { if (child.connected) child.send({ type: 'sealed-reply', id: m.id, ...body }, () => {}); };
        if (!access) reply({ error: '这里打不开专业版模板的文件' });
        else access.read(m.root, m.path).then((bytes) => reply({ data: bytes.toString('base64') }), (e) => reply({ error: e instanceof Error ? e.message : String(e) }));
      }
    });
    child.on('error', (e) => { failure = e; });
    child.on('close', (code, sig) => {
      clearTimeout(escalation); signal?.removeEventListener('abort', cancel);
      if (result && code === 0) return done(result);
      if (failure) return fail(failure);
      const last = said.trim().split('\n').filter((l) => l.trim() && !/^\s+at /.test(l)).pop();
      fail(new Error(signal?.aborted ? 'cancelled' : `the renderer stopped (${sig ?? `exit ${code}`})${last ? `: ${last.slice(0, 300)}` : ''}`));
    });
    child.send({ args, opts: rest }, error => { if (error) { failure = error; child.kill(); } });
    if (signal?.aborted) cancel();
  });
}

/** A number as render's range takes it: plain digits, no exponent. @param {number} n */
const num = (n) => String(Number(n.toFixed(3)));

