// @ts-check
/**
 * ADuDir (upstream #93, its own preview-cache.mjs): preview renders. Stretches of a film the preview cannot
 * draw as fast as it plays (a page heavy with 3D, many videos at once) are rendered in the background into a video the
 * preview plays in their place while the film plays. The editor says which stretches played late (bridge.js `played`);
 * each is rendered by the film's own renderer (src/render.mjs, in a process of its own at low priority, one browser
 * through the machine's queue), at the preview's size and the film's frame rate, its picture only, into the project's
 * cache. Paused, scrubbed or edited, the preview draws the film itself; exports always do.
 *
 * A render is named by everything its picture depends on: composition.html, every file of the project but its sounds,
 * the stretch, the rate and the size. Any change makes another name, so a stale render is never played; renders
 * of this project under names no longer current are let go, their files deleted.
 *
 * A project made from a template that only runs in the desktop app (adudir-sealed.mjs) has none: its pages are never
 * written out readable, and neither is a picture of them kept on disk (c5 11-12).
 *
 * ADuDir (track B, 11-12): the whole film, rendered while the editor is idle (`ensureFilm`). While the project is open
 * and nothing is done to it for a few seconds (not playing, nothing edited, scrubbed or exported), the editor asks for
 * the film as it is now; it is rendered whole at the preview's size, from where the playhead is first, through the
 * machine's queue at the lowest priority, and played in the film's place while it plays: one video, so no seam between
 * its chunks. The editor keeps asking while it waits (a lease): when it stops (the person plays, edits, scrubs, closes
 * the project) or says to (`pausePreviews`), the render stops at once. What it drew is kept anyway: the render draws
 * in chunks along the film's cuts, each kept by what it shows (adudir-shot-cache.mjs, in this cache's own `shots/`),
 * so the next render joins the chunks nothing changed in and draws only the rest.
 *
 * An edit makes the film another one, and its render is made again in the background. Until it is, the render of the
 * film as it was still plays wherever the edit changed nothing (`filmStill`): what each clip was, where it was, and
 * every file it took, as when it was rendered, compared with now; where any differs the film is drawn live. Its
 * picture is tagged sRGB (not BT.709 as an export is): Chrome shows it as the film drawn live is shown.
 *
 * Bounded: a project's preview renders keep within PROJECT_BYTES (a film too large for it at the preview's quality is
 * rendered lighter, and past that only a stretch around the playhead), and all projects' within ALL_BYTES (the
 * projects not used longest let go first). Exports never read any of it.
 */
import { execFile, fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, loadavg, setPriority } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_STAGE, FILM_FILE, clipSpan, kindOf, readFilmFile, filmHead } from '../../src/film-doc.mjs';
import { isClosedProject } from '../../src/adudir-sealed.mjs';
import { dissolvePairs } from '../../src/adudir-dissolve.mjs';
import { clipBeatFx, filmBeatTimes } from '../../src/adudir-beat-fx.mjs';
import { engineIdentity } from '../../src/render-resume.mjs';
import { closure, sweepShots } from '../../src/adudir-shot-cache.mjs';
import { writeAtomic } from './atomic.mjs';
import { revOf } from './adudir-film-document.mjs';
import { readPrefs } from './prefs.mjs';
import { studioHome, TOOL_DIR } from './projects.mjs';
import { heavyOthers, leases as machineLeases, priorityOf, RANKS } from '../../src/adudir-machine-queue.mjs';

/** Changing how renders are made names them anew. */
const VERSION = 3;
/** Files whose change cannot change the picture. */
const SOUNDS = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.flac', '.aif', '.aiff', '.aifc', '.vtt', '.srt']);
/** Most files of a project read for its fingerprint (a folder of thousands of frames is taken as a whole beyond that). */
const MOST_FILES = 20_000;
/** The longest stretch rendered (s): a film late all through is better shown lighter than rendered whole each edit. */
const LONGEST = 30;
/** The most stretches a project has rendered at once. */
const MOST = 12;

/** Where a project's preview renders are kept. @param {string} root */
export const previewDir = (root) => join(root, TOOL_DIR, 'cache', 'preview');

/** A render's name is 20 hex digits: anything else asked for is not one. @param {string} key */
export const isPreviewKey = (key) => /^[0-9a-f]{20}$/.test(key);

/** Whether a project may have preview renders: not one whose template only runs in the desktop app. @param {string} root */
export const previewsAllowed = (root) => !isClosedProject(root);

/** What a file is now, as far as its picture can tell without reading it: '' when it is gone. @param {string} file */
export function fileStamp(file) {
  try { const s = statSync(file, { bigint: true }); return `${s.size}:${s.mtimeNs}:${s.ino}:${s.ctimeNs}`; } catch { return ''; }
}

/**
 * What the project's files are now, as far as a picture can tell: every file but its sounds and composition.html, by
 * path, size and time changed (dot folders, the tools' own, left out).
 * @param {string} root
 */
export function projectPrint(root) {
  const hash = createHash('sha1');
  let seen = 0;
  /** @param {string} dir @param {string} rel */
  const walk = (dir, rel) => {
    let names;
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    names.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const d of names) {
      if (d.name.startsWith('.') || seen > MOST_FILES) continue;
      const path = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) { walk(join(dir, d.name), path); continue; }
      if (path === FILM_FILE || SOUNDS.has(extname(d.name).toLowerCase())) continue;
      seen += 1;
      /* Upstream (a85a80a9): a file replaced under the same name, size and time is told by its inode and change time */
      hash.update(`${path}\0${fileStamp(join(dir, d.name))}\n`);
    }
  };
  walk(root, '');
  return hash.digest('hex');
}

/**
 * The name of a render of film seconds [a, b) at `fps` and `height` (its short side), for the project as it is now.
 * @param {string} root @param {number} a @param {number} b @param {number} fps @param {number} height @param {string} [print]
 */
export function previewKey(root, a, b, fps, height, print = projectPrint(root)) {
  let film = '';
  try { film = readFileSync(join(root, FILM_FILE), 'utf8'); } catch { /* none: nothing renders */ }
  return createHash('sha1').update(`${VERSION}\0${film}\0${print}\0${a}\0${b}\0${fps}\0${height}`).digest('hex').slice(0, 20);
}

const LATE_FILE = 'late.json';
/**
 * The stretches of the project known to play late, as the editor last said them (film seconds [a, b)), kept with its
 * renders so another session plays them from their renders at once, not late first.
 * @param {string} root @returns {[number, number][]}
 */
export function knownLate(root) {
  if (!previewsAllowed(root)) return [];
  try {
    const { ranges } = JSON.parse(readFileSync(join(previewDir(root), LATE_FILE), 'utf8'));
    return Array.isArray(ranges) ? ranges.filter((r) => Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[1] > r[0]) : [];
  } catch { return []; }
}

/** @typedef {{ state: 'waiting' | 'making' | 'ready' | 'failed', ratio?: number }} PreviewState */
/** @typedef {PreviewState & { a: number, b: number, key: string }} PreviewRange */
/** @typedef {(root: string, a: number, b: number, fps: number, height: number, out: string, signal: AbortSignal, progress: (ratio: number) => void) => Promise<void>} PreviewMaker */

/**
 * The render asked for, by its file, and what became of it.
 * @type {Map<string, PreviewState & { root: string, a: number, b: number, fps: number, height: number, make: PreviewMaker, abort?: AbortController,
 *   film?: FilmJob, gaveWay?: boolean, error?: string, tries?: number }>}
 */
const jobs = new Map();
let running = false;

/**
 * Renders of `ranges` (film seconds, each put on the film's frame grid) for the project at `root`, at `fps` and
 * `height`: each one's name and state, a render asked for when there is none yet. Renders of this project asked for
 * earlier under other names (the film changed since) are let go, and their files deleted. None for a project whose
 * template only runs in the desktop app.
 * @param {string} root @param {[number, number][]} ranges @param {number} fps @param {number} height
 * @param {PreviewMaker} [make]
 * @returns {PreviewRange[]}
 */
export function ensurePreviews(root, ranges, fps, height, make = renderApart) {
  if (!previewsAllowed(root) || !(fps > 0) || !(height > 0)) return [];
  height = Math.min(height, PREVIEW_MAX_HEIGHT);
  const print = projectPrint(root);
  const dir = previewDir(root);
  ranges = ranges.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a && a >= 0).slice(0, MOST)
    .map(([a, b]) => [a, Math.min(b, a + LONGEST)]);
  /* what is known to play late, for the next session (not kept: found again as it plays) */
  if (JSON.stringify(knownLate(root)) !== JSON.stringify(ranges)) {
    try { mkdirSync(dir, { recursive: true }); } catch { /* writeAtomic says so */ }
    void writeAtomic(join(dir, LATE_FILE), `${JSON.stringify({ ranges })}\n`).catch(() => {});
  }
  /** @type {PreviewRange[]} */
  const states = [];
  const current = new Set();
  for (const [from, to] of ranges) {
    const a = Math.floor(from * fps + 1e-6) / fps;
    const b = Math.ceil(to * fps - 1e-6) / fps;
    if (!(b > a)) continue;
    const key = previewKey(root, a, b, fps, height, print);
    const out = join(dir, `${key}.mp4`);
    current.add(out);
    if (existsSync(out)) { states.push({ a, b, key, state: 'ready' }); continue; }
    let job = jobs.get(out);
    if (!job) {
      job = { root, a, b, fps, height, make, state: 'waiting' };
      jobs.set(out, job);
    }
    states.push({ a, b, key, state: job.state, ...(job.state === 'making' ? { ratio: job.ratio ?? 0 } : {}) });
  }
  /* the film changed: what was asked of it before is no longer wanted, and a render of it no longer played */
  for (const [out, job] of jobs) {
    if (job.root !== root || current.has(out)) continue;
    job.abort?.abort();
    jobs.delete(out);
  }
  /* the film's own render (and the one being made) is not a stretch's: kept (see ensureFilm) */
  for (const key of filmKeysKept(root)) current.add(join(dir, `${key}.mp4`));
  try {
    for (const name of readdirSync(dir)) {
      if (/^[0-9a-f]{20}\.mp4$/.test(name) && !current.has(join(dir, name))) rmSync(join(dir, name), { force: true });
    }
  } catch { /* no renders yet */ }
  void drain();
  return states;
}

/** c5 11-12: exports under way here (Studio's own): preview renders give way to them — none started, the one making
 *  stopped (it is asked for again once they are done). */
let held = 0;
/** An export starts: preview renders give way until the returned function is called (it ends). */
export function holdPreviews() {
  held++;
  for (const job of jobs.values()) if (job.state === 'making') job.abort?.abort();
  let done = false;
  return () => { if (done) return; done = true; held = Math.max(0, held - 1); if (!held) void drain(); };
}

/** Why a preview render may not start now (machineBusy; a test sets its own). @type {() => string | null} */
let busyNow = () => machineBusy();
/** @param {() => string | null} f */
export function setMachineBusyForTest(f) { busyNow = f; }

/** Make the renders waiting, one at a time: the stretches that played late first (short), then the film's. */
async function drain() {
  if (running || held > 0) return;
  running = true;
  try {
    for (;;) {
      if (held > 0) return;
      /* 用户 11-13: only into the machine's spare time; the editor asks again while it waits */
      if (busyNow()) return;
      const waiting = [...jobs.entries()].filter(([, job]) => job.state === 'waiting');
      const next = waiting.find(([, job]) => !job.film) ?? waiting[0];
      if (!next) return;
      const [out, job] = next;
      job.state = 'making';
      job.ratio = 0;
      job.abort = new AbortController();
      const part = `${out}.part.mp4`;
      try {
        mkdirSync(previewDir(job.root), { recursive: true });
        if (job.film) await makeFilm(job, part);
        else await job.make(job.root, job.a, job.b, job.fps, job.height, part, job.abort.signal, (ratio) => { job.ratio = ratio; });
        if (job.abort.signal.aborted) throw new Error('cancelled');
        /* a project changed meanwhile into one that may not keep any */
        if (!previewsAllowed(job.root)) throw new Error('not kept');
        renameSync(part, out);
        if (job.film) filmMade(job, out);
        jobs.delete(out);
      } catch (error) {
        rmSync(part, { force: true });
        /* c5 11-12: gave way (the machine busy, an export started, the person did something, the editor stopped
           asking): forgotten, asked for again later */
        if (/** @type {any} */ (error)?.code === 'MACHINE_BUSY' || held > 0 || job.gaveWay) { if (jobs.get(out) === job) jobs.delete(out); continue; }
        /* 用户 11-13 (a busy machine): a page's file not loaded in time (net::ERR_ABORTED, a font) is no fault of the
           film: made again, twice more at most */
        const message = /** @type {any} */ (error)?.message ?? String(error);
        if (jobs.get(out) === job && /net::ERR_(ABORTED|TIMED_OUT|CONNECTION)/.test(message) && (job.tries = (job.tries ?? 0) + 1) <= 2) { job.state = 'waiting'; continue; }
        /* let go (the film changed): forgotten; failed: said, and not tried again under this name */
        if (jobs.get(out) === job) { job.state = 'failed'; job.error = message; }
      }
    }
  } finally { running = false; }
}

/** A number as render's range takes it: plain digits, no exponent. @param {number} n */
const num = (n) => String(Number(n.toFixed(3)));

/**
 * One stretch rendered by src/render.mjs in a process of its own (render-worker.mjs), at low priority so the editor
 * and the person's other apps come first, with one browser (taken from the machine's queue like any render); its
 * picture only, kept out of the project's renders (no record, no chunks to resume).
 * @type {PreviewMaker}
 */
function renderApart(root, a, b, fps, height, out, signal, progress) {
  return new Promise((done, fail) => {
    if (signal.aborted) { fail(new Error('cancelled')); return; }
    const child = fork(fileURLToPath(new URL('./render-worker.mjs', import.meta.url)), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    lowestPriority(child.pid);
    const cancel = () => {
      if (child.connected) child.send({ type: 'cancel' });
      setTimeout(() => { if (child.exitCode == null && child.signalCode == null) child.kill('SIGKILL'); }, 5000).unref();
    };
    signal.addEventListener('abort', cancel, { once: true });
    let settled = false;
    /** @param {() => void} end */
    const settle = (end) => { if (settled) return; settled = true; signal.removeEventListener('abort', cancel); end(); };
    child.on('message', (/** @type {any} */ m) => {
      if (m?.type === 'progress') progress(m.total > 0 ? Math.min(0.99, m.done / m.total) : 0);
      else if (m?.type === 'done') settle(() => done(undefined));
      else if (m?.type === 'failed') settle(() => fail(Object.assign(new Error(m.error), { code: m.code })));
    });
    child.on('error', (e) => settle(() => fail(e)));
    child.on('exit', (code) => settle(() => fail(new Error(`the renderer stopped (exit ${code})`))));
    /* ADuDir (track B): even sides, tagged sRGB and drawn from what the preview plays, as the film's render is
       (renderFilmApart): it looks as the film drawn live does */
    const { scale } = previewSize(filmStage(root), height);
    child.send({ args: [root, `${num(a)}-${num(b)}`], opts: { fps, scale, workers: 1, silent: true, out, overwrite: true, resume: false, preview: true,
      seekable: false, previewSources: { root, proxies: readPrefs().proxies }, format: previewFormat(QUALITIES[0], fps), shotsDir: filmShotsDir(root) } });
  });
}

/** The film's stage, as composition.html says it. @param {string} root */
function filmStage(root) {
  try { return readFilmFile(readFileSync(join(root, FILM_FILE), 'utf8')).doc?.stage ?? DEFAULT_STAGE; } catch { return DEFAULT_STAGE; }
}

/* ------------------------------------------------------------------------------------------------------------------
 * ADuDir (track B, 11-12): the whole film, rendered while the editor is idle (see the top of this file).
 * ---------------------------------------------------------------------------------------------------------------- */

/** Changing how films are rendered names them anew (and the film as it was is not played: another engine drew it). */
const FILM_VERSION = 1;
/** A project's preview renders at most, in bytes (c5 11-12: a project's cache is 2 GB). */
export const PROJECT_BYTES = 2 * 2 ** 30;
/** All projects' preview renders at most: past it, those of the projects not used longest go first. */
export const ALL_BYTES = 6 * 2 ** 30;
/** The editor asks after the film at least this often while it waits (ms); past it, it is taken to have stopped. */
export const LEASE_MS = 8000;
/** The qualities a film is rendered at (x264 CRF), finest first: the first one its render fits the budget at. */
/* 用户 11-13 (总负责): the idle preview cache loaded the machine (three instances, 12 cores, load 67): it is a preview —
   lighter steps (a 540p film at crf 26 is hard to tell from 18 at the preview's size) */
export const QUALITIES = [23, 26, 30];
/** Before a film's render is measured, how many bits a pixel of a frame takes at each quality at most (veryfast, a key
 *  frame each second: the September demo, its film grain over every frame, 720p: 0.93, 0.45, 0.18); once one is made,
 *  what it really took (`filmBudget`). */
const BITS_PER_PIXEL = { 18: 0.93, 23: 0.45, 26: 0.3, 28: 0.18, 30: 0.13 };
/** A stretch an edit left as it was, shorter than this (s), is drawn live: not worth handing over twice for. */
const SHORTEST_KEPT = 0.5;
const MANIFEST = 'film.json';

/** Where a project's film render chunks are kept by what they show (adudir-shot-cache.mjs). @param {string} root */
export const filmShotsDir = (root) => join(previewDir(root), 'shots');
const filmWorkDir = (/** @type {string} */ root) => join(previewDir(root), 'work');

/** 用户 11-13: the preview's renders at most this tall on their short side (the player shows the film smaller than an
 *  export; 540 lines times the screen's density covers it), whatever the proxies' size. */
export const PREVIEW_MAX_HEIGHT = 540;
/** 用户 11-13: the idle render covers the playhead's part of the film, not the whole: from WINDOW_BEFORE before it to
 *  WINDOW_AFTER after (s), snapped to WINDOW_STEP so a playhead moved a little keeps the same render. */
export const WINDOW_BEFORE = 15, WINDOW_AFTER = 75, WINDOW_STEP = 30;
/** @param {number} at the playhead @param {number} duration the film's (0: not known) @returns {{ a: number, b: number }} */
export function previewWindow(at, duration) {
  const a = Math.max(0, Math.floor(Math.max(0, at) / WINDOW_STEP) * WINDOW_STEP - WINDOW_BEFORE);
  const b = a + WINDOW_BEFORE + WINDOW_AFTER;
  return { a, b: duration > 0 ? Math.min(duration, b) : b };
}

let onBattery = false, batteryAt = 0;
/** Whether the machine runs on battery (macOS pmset), looked at once a minute at most; a failed look: not on battery. */
function batteryNow() {
  if (process.platform !== 'darwin' || Date.now() - batteryAt < 60_000) return onBattery;
  batteryAt = Date.now();
  execFile('pmset', ['-g', 'batt'], { timeout: 3000 }, (error, stdout) => { if (!error) onBattery = /Battery Power/.test(String(stdout)); });
  return onBattery;
}
/** 用户 11-13: an idle preview render starts only below this share of the machine's cores in load (a minute's average):
 *  stricter than the machine queue's BUSY_LOAD (the gate every heavy job shares), the preview being nobody's request. */
export const PREVIEW_START_LOAD = 0.5;
/**
 * 用户 11-13 (总负责: 「不要把电脑的负载拉的这么慢」): why an idle preview render may not start now, or null. Someone's
 * heavy work held in the machine's queue (adudir-machine-queue.mjs heavyOthers: renders, exports, 4K analyses, whole
 * test runs — a preview render's own lease is of kind preview, not counted), a load over PREVIEW_START_LOAD of the
 * cores, or running on battery. The editor asks again while it stays idle (DaVinci's Smart Cache, Olive's low-priority
 * cache: only spare time). One that has started gives way when the machine gets busy (render-worker.mjs, machineBusy).
 * @param {{ load?: number, cores?: number, leases?: any[], mine?: Set<number>, battery?: boolean }} [now]
 */
export function machineBusy(now = {}) {
  const held = now.leases ?? (() => { try { return machineLeases(); } catch { return []; } })();
  /* 总负责 11-14: a test's work does not hold back the person's preview (it is paused for the person's work) */
  if (heavyOthers(held, now.mine, RANKS[priorityOf()]).length) return 'render';
  const cores = now.cores ?? availableParallelism();
  if ((now.load ?? loadavg()[0]) > cores * PREVIEW_START_LOAD) return 'load';
  if (now.battery ?? batteryNow()) return 'battery';
  return null;
}
/** A preview render's process: last in line for the processor (nice 19; its browser and ffmpeg inherit it). Not macOS
 *  background QoS: throttled that hard, a fresh project's fonts took too long to load and the render gave up.
 *  @param {number | undefined} pid */
function lowestPriority(pid) {
  if (!pid) return;
  try { setPriority(pid, 19); } catch { /* left as it is */ }
}

/**
 * The preview render's size for a stage: `height` on its short side (never larger than the stage), both sides even (an
 * H.264 picture of 4:2:0 cannot be odd; upstream #411 for the CLI's sizes).
 * @param {{ w: number, h: number }} stage @param {number} height
 */
export function previewSize(stage, height) {
  const short = Math.max(1, Math.min(stage.w, stage.h));
  for (let h = Math.min(Math.floor(short / 2) * 2, Math.round(height / 2) * 2); h >= 2; h -= 2) {
    const scale = h / short, w = Math.round(stage.w * scale), v = Math.round(stage.h * scale);
    if (w % 2 === 0 && v % 2 === 0) return { scale, w, h: v };
  }
  const scale = Math.min(1, height / short);
  return { scale, w: Math.round(stage.w * scale), h: Math.round(stage.h * scale) };
}

/** How the preview's renders are encoded: as an export's mp4, but tagged sRGB (Chrome shows BT.709 video lighter than the
 *  page it was drawn from: an sRGB-tagged one as it is), so without an export's BT.709 curve (`curve: false`,
 *  adudir-bt709-curve.mjs), with a key frame each second (a pause or a jump inside it starts playing at once).
 *  @param {number} crf @param {number} fps */
export const previewFormat = (crf, fps) => ({
  curve: false,
  video: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-g', String(Math.max(1, Math.round(fps))),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-color_range', 'tv'],
  tag: ['-bsf:v', 'h264_metadata=colour_primaries=1:transfer_characteristics=13:matrix_coefficients=1:video_full_range_flag=0'],
});

/**
 * @typedef {{ version: number, key: string, fps: number, height: number, crf: number, a: number, b: number, text: string,
 *   stamps: Record<string, string>, spans: { id: string, at: number, end: number, native: number | null }[],
 *   dissolves: { from: string, to: string, start: number, end: number }[], engine: string, bytes: number, madeAt: number }} FilmManifest
 * @typedef {{ root: string, key: string, fps: number, height: number, crf: number, a: number, b: number | null, at: number,
 *   scale: number, text: string, stamps: Record<string, string>, proxies: { on: boolean, height: number }, lastAsk: number,
 *   lease?: number, plan?: any, make: FilmMaker }} FilmJob
 * @typedef {(job: FilmJob, out: string, signal: AbortSignal, progress: (ratio: number) => void, plan: (plan: any) => void, joining?: () => void) => Promise<void>} FilmMaker
 */

/** The film's render as last made (what it was made of), or null. @param {string} root @returns {FilmManifest | null} */
export function filmManifest(root) {
  try {
    const m = JSON.parse(readFileSync(join(previewDir(root), MANIFEST), 'utf8'));
    return m && m.version === FILM_VERSION && isPreviewKey(m.key) && typeof m.text === 'string' && Array.isArray(m.spans) ? m : null;
  } catch { return null; }
}

/** The film renders of a project not to be deleted as a stretch's: the one made, and the ones being made. @param {string} root */
function filmKeysKept(root) {
  const keys = [];
  const m = filmManifest(root);
  if (m) keys.push(m.key);
  for (const job of jobs.values()) if (job.film && job.root === root) keys.push(job.film.key);
  return keys;
}

/** Every file of the project as it is now (dot folders left out): its path → fileStamp. @param {string} root */
export function projectStamps(root) {
  /** @type {Record<string, string>} */
  const out = {};
  let seen = 0;
  /** @param {string} dir @param {string} rel */
  const walk = (dir, rel) => {
    let names;
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const d of names) {
      if (d.name.startsWith('.') || seen > MOST_FILES) continue;
      const path = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) { walk(join(dir, d.name), path); continue; }
      if (path === FILM_FILE || SOUNDS.has(extname(d.name).toLowerCase())) continue;
      seen += 1;
      out[path] = fileStamp(join(dir, d.name));
    }
  };
  walk(root, '');
  return out;
}

/** A clip's file as the project names it (its src without a fragment or query), or null for one out of it. @param {string} src */
const fileName = (src) => {
  const plain = String(src ?? '').split('#')[0].split('?')[0];
  let path = plain;
  try { path = decodeURI(plain); } catch { /* as written */ }
  return !path || /^[a-z]+:/i.test(path) || path.startsWith('/') || path.split('/').includes('..') ? null : path.replace(/^\.\//, '');
};

/**
 * Where the film's render as it was (`m`) still shows the film as it is now (`text`, the project's files now): film
 * seconds [a, b) in order. Wherever a clip that shows (not a sound) differs from when it was rendered — what it is, its
 * place, its track, a file it took (a page's every script, picture, font, as the render's pages asked for them), the beats
 * a beat effect moves to, a dissolve or transition into or out of it — its stretch then and its stretch now are drawn
 * live; anything changed outside the clips (the stage, the frame rate, the film's head, its tracks) and none is kept.
 * @param {string} root @param {FilmManifest} m @param {string} text
 * @returns {[number, number][]}
 */
export function filmStill(root, m, text) {
  if (m.engine !== engineIdentity() || m.version !== FILM_VERSION) return [];
  let was, now;
  try { was = readFilmFile(m.text).doc; now = readFilmFile(text).doc; } catch { return []; }
  if (!was || !now) return [];
  const outside = (/** @type {any} */ doc, /** @type {string} */ t) => {
    let head = '';
    try { head = filmHead(t); } catch { head = t; }
    return JSON.stringify([head.replace(/\s+/g, ' '), { ...doc, tracks: doc.tracks.map((/** @type {any} */ k) => ({ ...k, clips: undefined })) }]);
  };
  if (was.tracks.length !== now.tracks.length || outside(was, m.text) !== outside(now, text)) return [];
  /** @param {any} doc */
  const rows = (doc) => { const map = new Map(); doc.tracks.forEach((/** @type {any} */ t, /** @type {number} */ ti) => t.clips.forEach((/** @type {any} */ c) => map.set(c.id, { c, ti }))); return map; };
  const W = rows(was), N = rows(now);
  const spans = new Map(m.spans.map((sp) => [sp.id, sp]));
  let beatsSame = true;
  try { beatsSame = JSON.stringify(filmBeatTimes(was.tracks)) === JSON.stringify(filmBeatTimes(now.tracks)); } catch { beatsSame = false; }
  const beats = (/** @type {any} */ c) => { try { return clipBeatFx(c) != null; } catch { return true; } };
  /* what each page took (its files, by what the render's pages asked for: shots/deps.json, `@/…` names) */
  /** @type {Record<string, string[]>} */
  let deps = {};
  try { deps = JSON.parse(readFileSync(join(filmShotsDir(root), 'deps.json'), 'utf8')); } catch { /* none known */ }
  /** @type {Map<string, string>} */
  const stampNow = new Map();
  const stampOf = (/** @type {string} */ name) => { if (!stampNow.has(name)) stampNow.set(name, fileStamp(join(root, ...name.split('/')))); return /** @type {string} */ (stampNow.get(name)); };
  let anyFile = /** @type {boolean | null} */ (null);
  const anyChanged = () => {
    if (anyFile == null) { const st = projectStamps(root); anyFile = Object.keys(st).length !== Object.keys(m.stamps).length || Object.entries(st).some(([k, v]) => m.stamps[k] !== v); }
    return anyFile;
  };
  /** whether a file a clip took is not as it was when rendered */
  const filesChanged = (/** @type {any} */ c) => {
    const name = fileName(c.src);
    if (!name) return false;
    if (kindOf(c) !== 'page') return (m.stamps[name] ?? '') !== stampOf(name);
    const at = `@/${name}`;
    if (!deps[at]) return anyChanged();
    return closure(deps, at).some((n) => {
      if (!n.startsWith('@/')) return false;
      const rel = n.slice(2);
      return !SOUNDS.has(extname(rel).toLowerCase()) && (m.stamps[rel] ?? '') !== stampOf(rel);
    });
  };
  /* the film's own page's files (its head's fonts, styles, scripts): every clip draws with them */
  const own = (deps[`@/${FILM_FILE}`] ?? []).filter((n) => n.startsWith('@/') && ![...N.values()].some(({ c }) => `@/${fileName(c.src)}` === n));
  if (own.some((n) => (m.stamps[n.slice(2)] ?? '') !== stampOf(n.slice(2)))) return [];
  /** @type {Set<string>} */
  const changed = new Set();
  for (const [id, w] of W) {
    if (kindOf(w.c) === 'sound') continue;
    const n = N.get(id);
    const same = n && n.ti === w.ti && JSON.stringify(n.c) === JSON.stringify(w.c) && (beatsSame || !beats(w.c));
    if (!same || filesChanged(w.c)) changed.add(id);
  }
  for (const [id, n] of N) if (kindOf(n.c) !== 'sound' && !W.has(id)) changed.add(id);
  /** @type {[number, number][]} */
  const bad = [];
  for (const id of changed) {
    const sp = spans.get(id);
    if (sp) {
      let a = sp.at, b = sp.end;
      for (const d of m.dissolves) if (d.from === id || d.to === id) { a = Math.min(a, d.start); b = Math.max(b, d.end); }
      bad.push([a, b]);
    } else if (W.has(id)) return []; // rendered, but not known where: nothing kept
    const n = N.get(id);
    if (n) {
      const at = Number(n.c.at ?? 0);
      const native = sp && W.get(id)?.c.src === n.c.src ? sp.native ?? NaN : NaN;
      let length = Infinity;
      try { length = clipSpan(n.c, native).length; } catch { /* not known: to the film's end */ }
      bad.push([at, at + length]);
    }
  }
  /* dissolves and transitions: those now with a changed clip, and any not as it was */
  /** @type {any[] | null} */
  let pairs = null;
  try { pairs = dissolvePairs(now.tracks, new Map([...spans].map(([id, sp]) => [id, { native: sp.native ?? undefined, length: sp.end - sp.at }]))); } catch { pairs = null; }
  const sameKey = (/** @type {any} */ p) => `${p.from}\0${p.to}\0${Math.round(p.start * 1e6)}\0${Math.round(p.end * 1e6)}\0${p.kind ?? ''}`;
  const before = new Set(m.dissolves.map(sameKey)), after = new Set((pairs ?? []).map(sameKey));
  for (const p of pairs ?? []) if (changed.has(p.from) || changed.has(p.to) || !before.has(sameKey(p))) bad.push([p.start, p.end]);
  for (const p of m.dissolves) if (!after.has(sameKey(p)) && pairs) bad.push([p.start, p.end]);
  if (!pairs && m.dissolves.length + [...N.values()].filter(({ c }) => c.attrs && Object.keys(c.attrs).some((k) => /dissolve|transition/i.test(k))).length) return [];
  /* a frame more each side: a cut is between two frames */
  const frame = 1 / Math.max(1, m.fps);
  const cut = bad.map(([a, b]) => [Math.max(m.a, a - frame), Math.min(m.b, b + frame)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  /** @type {[number, number][]} */
  const kept = [];
  let from = m.a;
  for (const [a, b] of cut) {
    if (a > from) kept.push([from, a]);
    from = Math.max(from, b);
  }
  if (m.b > from) kept.push([from, m.b]);
  /* on the frame grid: inward */
  return kept.map(([a, b]) => /** @type {[number, number]} */ ([Math.ceil(a * m.fps - 1e-6) / m.fps, Math.floor(b * m.fps + 1e-6) / m.fps]))
    .filter(([a, b]) => b - a >= SHORTEST_KEPT);
}

/** The bytes in a folder and its folders. @param {string} dir */
function folderBytes(dir) {
  let n = 0;
  let names;
  try { names = readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  for (const d of names) {
    const p = join(dir, d.name);
    if (d.isDirectory()) n += folderBytes(p);
    else { try { n += statSync(p).size; } catch { /* gone */ } }
  }
  return n;
}

/**
 * The film's quality and stretch for its budget: the whole film at the finest quality whose render fits PROJECT_BYTES
 * (a film is kept about three times over at most: the render, its chunks, the render of the film as it was until the new
 * one is made); past the lightest, a stretch around the playhead as long as fits.
 * @param {{ w: number, h: number }} size @param {number} fps @param {number} duration @param {number} at @param {FilmManifest | null} m
 */
export function filmBudget(size, fps, duration, at, m) {
  const room = PROJECT_BYTES / 3;
  const pixels = size.w * size.h;
  /* what the last render really took a second, for the quality it was at; another quality as the table says from there */
  const per = (/** @type {number} */ crf) => {
    const guess = (/** @type {number} */ q) => (pixels * fps * /** @type {Record<number, number>} */ (BITS_PER_PIXEL)[q]) / 8;
    if (m && m.b > m.a && m.bytes > 0 && m.height === size.h && m.fps === fps) return (m.bytes / (m.b - m.a)) * (guess(crf) / guess(m.crf));
    return guess(crf);
  };
  if (!(duration > 0)) return { crf: m?.crf ?? QUALITIES[0], a: 0, b: null };
  /* a quality once found too heavy for this film is not tried again (the guess for it, from a lighter one measured,
     could fit and the next render be too heavy again) */
  const measured = m && m.b > m.a && m.bytes > 0 && m.height === size.h && m.fps === fps;
  for (const crf of QUALITIES) if ((!measured || crf >= m.crf) && per(crf) * duration <= room) return { crf, a: 0, b: null };
  const crf = /** @type {number} */ (QUALITIES.at(-1));
  const long = Math.max(10, room / per(crf));
  const a = Math.floor(Math.max(0, Math.min(duration - long, at - long / 4)) * fps) / fps;
  return { crf, a, b: Math.min(duration, a + long) };
}

/** The name of the film's render: the film, every file of the project but its sounds, the stretch, the rate, the size,
 *  the quality. */
function filmKey(/** @type {string} */ text, /** @type {string} */ print, /** @type {number} */ fps, /** @type {number} */ height, /** @type {number} */ crf, /** @type {number} */ a, /** @type {number | null} */ b) {
  return createHash('sha1').update(`film\0${FILM_VERSION}\0${engineIdentity()}\0${text}\0${print}\0${fps}\0${height}\0${crf}\0${a}\0${b ?? 'end'}`).digest('hex').slice(0, 20);
}

/** @type {ReturnType<typeof setInterval> | null} */
let leaseTimer = null;
function watchLeases() {
  if (leaseTimer) return;
  leaseTimer = setInterval(() => {
    let any = false;
    for (const [out, job] of jobs) {
      if (!job.film) continue;
      any = true;
      if (Date.now() - job.film.lastAsk > (job.film.lease ?? LEASE_MS)) { job.gaveWay = true; job.abort?.abort(); if (job.state === 'waiting') jobs.delete(out); }
    }
    if (!any && leaseTimer) { clearInterval(leaseTimer); leaseTimer = null; }
  }, 1000);
  leaseTimer.unref?.();
}

/**
 * The person did something in the project (played, edited, scrubbed, stepped): its preview renders stop at once (what
 * they drew is kept, see the top), none starts until the editor, idle again, asks.
 * @param {string} root
 */
export function pausePreviews(root) {
  for (const [out, job] of jobs) {
    if (job.root !== root) continue;
    if (job.state === 'making') { job.gaveWay = true; job.abort?.abort(); }
    else if (job.state === 'waiting') jobs.delete(out);
  }
}

/** @typedef {{ a: number, b: number, key: string, start: number }} FilmRange */

/**
 * The film's render for the preview, for the project as it is now: `ranges`, film seconds the preview plays from a
 * render (`start`: the film second its file starts at); the render of the film now, else of the film as it was where
 * the edits since changed nothing. With `start` (the editor is idle) the render of the film now is asked for when there
 * is none, and kept being made while the editor keeps asking (LEASE_MS). Nothing for a project whose template only runs
 * in the desktop app. `rev`: the film the editor shows (its composition.html's revision): another one here and no
 * render is said, so none is played over a film the editor changed and this file does not have yet.
 * @param {string} root
 * @param {{ fps: number, height: number, at?: number, duration?: number, start?: boolean, rev?: string | null, proxies?: { on: boolean, height: number }, lease?: number }} o
 * @param {FilmMaker} [make]
 * @returns {{ state: 'off' | 'none' | 'changing' | 'waiting' | 'making' | 'ready' | 'failed', ratio?: number, key?: string, ranges: FilmRange[], crf?: number, bytes?: number, error?: string }}
 */
export function ensureFilm(root, o, make = renderFilmApart) {
  if (!previewsAllowed(root) || !(o.fps > 0) || !(o.height > 0)) return { state: 'off', ranges: [] };
  let text;
  try { text = readFileSync(join(root, FILM_FILE), 'utf8'); } catch { return { state: 'off', ranges: [] }; }
  if (o.rev && o.rev !== revOf(text)) return { state: 'changing', ranges: [] };
  o = { ...o, height: Math.min(o.height, PREVIEW_MAX_HEIGHT) };
  const m = filmManifest(root);
  const dir = previewDir(root);
  const size = previewSize(filmStage(root), o.height);
  const at = Math.max(0, Number(o.at) || 0);
  const whole = filmBudget(size, o.fps, Number(o.duration) || 0, at, m);
  /* 用户 11-13: the playhead's part of the film (previewWindow), within what the budget allows */
  const win = previewWindow(at, Number(o.duration) || 0);
  const budget = { crf: whole.crf, a: Math.max(whole.a, win.a), b: Math.min(whole.b ?? win.b, win.b) };
  const key = filmKey(text, projectPrint(root), o.fps, o.height, budget.crf, budget.a, budget.b);
  const out = join(dir, `${key}.mp4`);
  if (m?.key === key && existsSync(out)) {
    noteUse(root);
    return { state: 'ready', key, crf: m.crf, bytes: m.bytes, ranges: [{ a: m.a, b: m.b, key, start: m.a }] };
  }
  /* the film as it was, where the edits since changed nothing */
  const ranges = m && m.fps === o.fps && m.height === o.height && existsSync(join(dir, `${m.key}.mp4`))
    ? filmStill(root, m, text).map(([a, b]) => ({ a, b, key: m.key, start: m.a })) : [];
  /* a render of another film of this project (it changed since) is let go */
  for (const [other, job] of jobs) if (job.film && job.root === root && other !== out) { job.gaveWay = true; job.abort?.abort(); jobs.delete(other); }
  let job = jobs.get(out);
  if (job?.film) job.film.lastAsk = Date.now();
  const busy = !job && o.start && held === 0 ? busyNow() : null;
  if (!job && o.start && held === 0 && !busy) {
    job = { root, a: budget.a, b: budget.b ?? Infinity, fps: o.fps, height: o.height, make: renderApart, state: 'waiting',
      film: { root, key, fps: o.fps, height: o.height, crf: budget.crf, a: budget.a, b: budget.b, at, scale: size.scale, text, stamps: projectStamps(root),
        proxies: o.proxies ?? { on: true, height: o.height }, lastAsk: Date.now(), lease: o.lease, make } };
    jobs.set(out, job);
    watchLeases();
    void drain();
  }
  return { state: job ? job.state : 'none', ...(job?.state === 'making' ? { ratio: job.ratio ?? 0 } : {}), ...(job?.error ? { error: job.error } : {}),
    ...(busy ? { busy } : {}), key, crf: budget.crf, ranges };
}

/** @param {any} job @param {string} part */
async function makeFilm(job, part) {
  const f = /** @type {FilmJob} */ (job.film);
  /* c5 11-12 (B 线，磁盘峰值 2.1 GB): the project's cache stays within PROJECT_BYTES while a film is made too. Before:
     room for the joined render (a third of it, filmBudget's room) kept free of chunks not used longest. When every chunk
     is drawn and they are being joined: the film's render as it was let go first (its stretches are drawn live for the
     seconds until the new one is in), so the old render, the chunks and the new one are never all on the disk at once. */
  keepWithin(f.root, PROJECT_BYTES / 3);
  const was = filmManifest(f.root);
  const letGoOld = () => { if (was && was.key !== f.key) rmSync(join(previewDir(f.root), `${was.key}.mp4`), { force: true }); };
  await f.make(f, part, job.abort.signal, (ratio) => { job.ratio = ratio; }, (plan) => { f.plan = plan; }, letGoOld);
}

/**
 * The film's render made: what it was made of kept beside it (filmStill reads it), the render of the film as it was
 * deleted, and the budgets kept (this project's, all projects').
 * @param {any} job @param {string} out
 */
function filmMade(job, out) {
  const f = /** @type {FilmJob} */ (job.film);
  const plan = f.plan ?? {};
  const was = filmManifest(f.root);
  const [a, b] = Array.isArray(plan.seconds) ? plan.seconds : [f.a, f.b ?? f.a];
  let bytes = 0;
  try { bytes = statSync(out).size; } catch { /* gone */ }
  /** @type {FilmManifest} */
  const m = { version: FILM_VERSION, key: f.key, fps: f.fps, height: f.height, crf: f.crf, a, b, text: f.text, stamps: f.stamps,
    spans: Array.isArray(plan.spans) ? plan.spans : [], dissolves: Array.isArray(plan.dissolves) ? plan.dissolves : [], engine: engineIdentity(), bytes, madeAt: Date.now() };
  writeFileSync(join(previewDir(f.root), `${MANIFEST}.part`), JSON.stringify(m));
  renameSync(join(previewDir(f.root), `${MANIFEST}.part`), join(previewDir(f.root), MANIFEST));
  if (was && was.key !== f.key) rmSync(join(previewDir(f.root), `${was.key}.mp4`), { force: true });
  keepWithin(f.root);
}

/** A project's preview renders kept within PROJECT_BYTES (the chunks not used longest go first, then the stopped renders'
 *  work), then all projects' within ALL_BYTES. @param {string} root @param {number} [reserve] */
export function keepWithin(root, reserve = 0) {
  const dir = previewDir(root);
  const loose = () => { let n = 0; try { for (const name of readdirSync(dir)) { if (name.endsWith('.mp4')) { try { n += statSync(join(dir, name)).size; } catch { /* gone */ } } } } catch { /* none */ } return n; };
  /* `reserve`: bytes kept free besides (a film about to be joined) */
  let rest = PROJECT_BYTES - reserve - loose() - folderBytes(filmWorkDir(root));
  if (rest < 0) { rmSync(filmWorkDir(root), { recursive: true, force: true }); rest = PROJECT_BYTES - reserve - loose(); }
  sweepShots(filmShotsDir(root), { maxBytes: Math.max(0, rest) });
  noteUse(root, folderBytes(dir));
}

const indexFile = () => join(studioHome(), 'cache', 'preview-index.json');
/** @returns {Record<string, { bytes: number, usedAt: number }>} */
function readIndex() { try { const x = JSON.parse(readFileSync(indexFile(), 'utf8')); return x && typeof x === 'object' ? x : {}; } catch { return {}; } }
let notedAt = new Map();
/**
 * A project's preview renders used now (and how many bytes they take, when known): kept in the machine's index of them;
 * past ALL_BYTES, the renders of the projects not used longest are deleted (not this one's).
 * @param {string} root @param {number} [bytes]
 */
function noteUse(root, bytes) {
  if (bytes == null && Date.now() - (notedAt.get(root) ?? 0) < 60_000) return;
  notedAt.set(root, Date.now());
  const index = readIndex();
  index[root] = { bytes: bytes ?? index[root]?.bytes ?? folderBytes(previewDir(root)), usedAt: Date.now() };
  let all = Object.values(index).reduce((n, e) => n + (Number(e.bytes) || 0), 0);
  for (const [other, e] of Object.entries(index).sort((x, y) => x[1].usedAt - y[1].usedAt)) {
    if (all <= ALL_BYTES) break;
    if (other === root) continue;
    if (![...jobs.values()].some((j) => j.root === other)) {
      const dir = previewDir(other);
      try { for (const name of readdirSync(dir)) if (name.endsWith('.mp4') || name === MANIFEST) rmSync(join(dir, name), { force: true }); } catch { /* gone */ }
      rmSync(filmShotsDir(other), { recursive: true, force: true });
      rmSync(filmWorkDir(other), { recursive: true, force: true });
    }
    all -= Number(e.bytes) || 0;
    delete index[other];
  }
  try { mkdirSync(join(studioHome(), 'cache'), { recursive: true }); writeFileSync(`${indexFile()}.part`, JSON.stringify(index)); renameSync(`${indexFile()}.part`, indexFile()); } catch { /* next time */ }
}

/**
 * The film rendered by src/render.mjs in a process of its own (render-worker.mjs), as a stretch is (renderApart): low
 * priority, one browser from the machine's queue taken only when free (noWait), its picture only, out of the project's
 * renders; its chunks along the film's cuts kept by what they show in this cache's `shots/` (a later render joins the
 * ones nothing changed in), drawn from where the playhead is first; each video from what the preview plays.
 * @type {FilmMaker}
 */
function renderFilmApart(f, out, signal, progress, plan, joining) {
  return new Promise((done, fail) => {
    if (signal.aborted) { fail(new Error('cancelled')); return; }
    const child = fork(fileURLToPath(new URL('./render-worker.mjs', import.meta.url)), [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    lowestPriority(child.pid);
    const cancel = () => {
      if (child.connected) child.send({ type: 'cancel' });
      setTimeout(() => { if (child.exitCode == null && child.signalCode == null) child.kill('SIGKILL'); }, 5000).unref();
    };
    signal.addEventListener('abort', cancel, { once: true });
    let settled = false, joined = false;
    /** @param {() => void} end */
    const settle = (end) => { if (settled) return; settled = true; signal.removeEventListener('abort', cancel); end(); };
    child.on('message', (/** @type {any} */ m) => {
      if (m?.type === 'progress') {
        progress(m.total > 0 ? Math.min(0.99, m.done / m.total) : 0);
        /* every frame drawn: the chunks are joined next */
        if (m.total > 0 && m.done >= m.total && !joined) { joined = true; joining?.(); }
      }
      else if (m?.type === 'plan') plan(m.plan);
      else if (m?.type === 'done') settle(() => done(undefined));
      else if (m?.type === 'failed') settle(() => fail(Object.assign(new Error(m.error), { code: m.code })));
    });
    child.on('error', (e) => settle(() => fail(e)));
    child.on('exit', (code) => settle(() => fail(new Error(`the renderer stopped (exit ${code})`))));
    child.send({ args: [f.root, ...(f.b != null ? [`${num(f.a)}-${num(f.b)}`] : [])], opts: { fps: f.fps, scale: f.scale, workers: 1, silent: true, out, overwrite: true, preview: true,
      resume: { dir: filmWorkDir(f.root), key: `film-${f.fps}-${f.height}-${f.crf}` }, shotsDir: filmShotsDir(f.root),
      /* 对比窗口 #42: the copies for the picture (a video shown two times smaller or more, lanczos), made here once, idle */
      seekable: 'shown',
      previewSources: { root: f.root, proxies: f.proxies }, firstAt: f.at, format: previewFormat(f.crf, f.fps) } });
  });
}
