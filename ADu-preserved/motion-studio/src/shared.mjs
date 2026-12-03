import { checkVolumeEnvelope, volumeEnvelopeFilter } from './adudir-volume-envelope.mjs';
import { followed, GAIN_FILE_RATE, parseDuck } from './adudir-duck.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { sealedAccess, sealedFile } from './adudir-sealed.mjs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { FilmPage, FrameError, launch, serve } from './host.mjs';
import { FILM_FILE, readFilmFile } from './film-doc.mjs';
import { readableLink } from './media-links.mjs';
import { MANIFEST_FILE, TOOL_DIR } from './project-format.mjs';
import { readProjectFormat, rejectLegacyProject } from './project-files.mjs';
import { librarySfxId } from './adudir-page-sfx.mjs';
import { libraryFile } from './adudir-sfx-library.mjs';
import { decodePath } from './url-path.mjs';
import { isIsoMovieFile, isoMovieStart } from './adudir-movie-clock.mjs';
import { removeTree } from './remove-tree.mjs';
export { isoMovieStart } from './adudir-movie-clock.mjs';

/**
 * A film argument (a project folder with composition.html, a folder inside one, a folder with index.html, or an .html file)
 * → { root, entry, dir, name }. `root` is what gets served: the film's project (the nearest folder with composition.html, up
 * to the current folder), so a scene page can load ../fonts like the film that holds it; else the film's own
 * folder. Never a plain folder above it: a web page runs code from anywhere, and the files beside its project (other
 * projects, the person's own) are none of its business. A host that keeps an edit elsewhere in a project names the
 * project as `base`, and it is served when the film is inside it.
 * `dir` is the film's own folder, where .adudir-motion/ output goes.
 */
export function locate(target = '.', base = undefined) {
  const abs = resolve(target);
  if (!existsSync(abs)) throw new UsageError(`${target}: no such file or folder`);
  const isDir = statSync(abs).isDirectory();
  if (isDir) rejectLegacyProject(abs);
  // A folder is its composition.html (the edit) when it has one, otherwise its index.html (a single page). Run from a
  // folder inside a project (scenes/), it is the project around it: the nearest composition.html above.
  let file = isDir ? (existsSync(join(abs, FILM_FILE)) ? join(abs, FILM_FILE) : join(abs, 'index.html')) : abs;
  if (!existsSync(file) && isDir) {
    for (let up = dirname(abs); up !== dirname(up); up = dirname(up)) {
      rejectLegacyProject(up);
      if (existsSync(join(up, FILM_FILE))) { file = join(up, FILM_FILE); break; }
    }
  }
  if (!existsSync(file)) throw new Error(`${target}: no ${FILM_FILE} here or above, and no index.html ('adu-motion open' makes a project)`);
  const dir = dirname(file);
  if (basename(file) === FILM_FILE && existsSync(join(dir, MANIFEST_FILE))) readProjectFormat(dir);
  const root = base !== undefined && file.startsWith(resolve(base) + sep) ? resolve(base) : projectOf(dir);
  const entry = relative(root, file).split(sep).join('/');
  const name = basename(file) === 'index.html' || basename(file) === FILM_FILE ? basename(dir) : basename(file).replace(/\.html?$/i, '');
  return { root, entry: encodeURI(entry), dir, name, isFilm: basename(file) === FILM_FILE };
}

/** The nearest folder with composition.html from `dir` up to the current folder, else `dir`. */
function projectOf(dir) {
  const cwd = resolve(process.cwd());
  for (let up = dir; up === cwd || up.startsWith(cwd + sep); up = dirname(up)) if (existsSync(join(up, FILM_FILE))) return up;
  return dir;
}

/**
 * Positional arguments in any order: a time (`7.5`), a range (`6-9`), or the film (a path). Anything else is an error,
 * so a typo never silently means "the whole film".
 */
/** A command written wrong (a range that ends before it starts, a path that is not there): exit status 2. */
export class UsageError extends Error {}

export function parseTarget(args) {
  let film = '.';
  let at = null;
  let range = null;
  for (const arg of args) {
    if (/^\d+(\.\d+)?$/.test(arg)) at = Number(arg);
    else if (/^\d+(\.\d+)?-\d+(\.\d+)?$/.test(arg)) { const [a, b] = arg.split('-').map(Number); if (!(b > a)) throw new UsageError(`range ${arg}: the end must be after the start`); range = [a, b]; }
    else film = arg;
  }
  return { film, at, range };
}

/** Serve the film's folder, open it in Chromium, wait for window.film and `ready`. */
export async function open(target, opts = {}) {
  opts.signal?.throwIfAborted();
  const loc = locate(target, opts.root);
  /* an edit is read before anything opens: its problems, every one, at once */
  if (loc.isFilm) {
    const { problems } = readFilmFile(readFileSync(join(loc.dir, FILM_FILE), 'utf8'));
    if (problems.length) throw new FrameError(problems.length === 1 ? problems[0] : `${FILM_FILE} has ${problems.length} problems:\n  ${problems.join('\n  ')}`);
  }
  const site = await serve(loc.root, { swap: opts.swap, missed: opts.missed, seen: opts.seen });
  let browser;
  let film;
  const cancelled = () => { void browser?.close().catch(() => {}); };
  opts.signal?.addEventListener('abort', cancelled, { once: true });
  const close = async () => {
    opts.signal?.removeEventListener('abort', cancelled);
    try { await film?.close(); } finally { try { await browser?.close(); } finally { await site.close(); } }
  };
  try {
    browser = await launch(opts.launch); opts.signal?.throwIfAborted();
    film = await FilmPage.open(browser, site.url, loc.entry, opts); opts.signal?.throwIfAborted();
    return { ...loc, site, browser, film, close };
  } catch (e) { await close(); if (opts.signal?.aborted) throw opts.signal.reason; throw e; }
}

/**
 * Where a tool's output belongs: the project the agent is working in (the nearest composition.html above the current
 * folder), else the one above `start`, else `start` itself. A page in scenes/ or a file in a materials folder
 * outside the project still writes into the project's .adudir-motion/cache.
 */
export function homeFor(start) {
  for (const from of [process.cwd(), start]) {
    for (let up = resolve(from); up !== dirname(up); up = dirname(up)) if (existsSync(join(up, FILM_FILE))) return up;
  }
  return resolve(start);
}

export function outDir(root, sub) {
  const dir = join(root, TOOL_DIR, 'cache', sub);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** A path as the user should see it: relative when it is under the current folder. */
export function shown(path) {
  const rel = relative(process.cwd(), path);
  return rel && !rel.startsWith('..') ? rel : path;
}

export const fmt = (t) => `${Number(t.toFixed(3))}s`;
export const hash = (buf) => createHash('sha1').update(buf).digest('hex').slice(0, 12);

/**
 * Stop a process at once. On Windows ffmpeg is often a shim (Chocolatey, Scoop) that runs the real one as its child:
 * the whole tree goes, or the real one runs on and holds the pipes open.
 * @param {import('node:child_process').ChildProcess} proc
 */
export function kill(proc) {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  if (process.platform === 'win32' && proc.pid) spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => proc.kill());
  else proc.kill('SIGKILL');
}

/** Run ffmpeg; `timeoutMs`: stop it and fail with `what` when it has not finished by then. */
export function ffmpeg(args, { input = false, timeoutMs = 0, what = 'ffmpeg', signal } = {}) {
  /* -nostdin: ffmpeg never reads keys from a terminal it was started in (an agent's shell is one) */
  const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', ...args], { stdio: [input ? 'pipe' : 'ignore', 'inherit', 'pipe'], windowsHide: true });
  let err = '';
  proc.stderr.on('data', (d) => { err = (err + d).slice(-64 * 1024); });
  let late = false;
  const timer = timeoutMs > 0 ? setTimeout(() => { late = true; kill(proc); }, timeoutMs) : null;
  timer?.unref();
  const cancel = () => kill(proc);
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();
  const done = new Promise((ok, fail) => {
    proc.on('error', (e) => fail(new Error(`ffmpeg: ${e.code === 'ENOENT' ? 'not found on the PATH' : e.message}`)));
    proc.on('close', (code) => {
      if (timer) clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      if (signal?.aborted) fail(new Error('cancelled'));
      else if (late) fail(new Error(`${what} did not finish within ${Math.round(timeoutMs / 1000)} s`));
      else if (code === 0) ok();
      else {
        const encoder = args[args.indexOf('-c:v') + 1];
        // Origin is the actual encoder's stderr and selected hardware codec, never a page's error text.
        // Invalid filters, missing media, full disks and unsupported settings are not transient failures.
        const hardware = args.includes('-c:v') && /(?:videotoolbox|nvenc|qsv|amf)$/.test(encoder ?? '');
        const transient = hardware && /device (?:lost|removed|busy)|resource temporarily unavailable|encoder (?:is )?(?:temporarily unavailable|busy)/i.test(err)
          && !/no space left|permission denied|invalid (?:argument|data)|not found|no such file|unsupported/i.test(err);
        fail(Object.assign(new Error(`ffmpeg: ${err.trim() || `exit ${code}`}`), { code: transient ? 'hardware_encoder_unavailable' : 'encoder_failed' }));
      }
    });
  });
  /* a caller that gave up first (a frame threw) may never wait for it: its failure must not take the process down */
  done.catch(() => {});
  return { proc, done };
}

export async function write(stream, buf) {
  if (!stream.write(buf)) await new Promise((r) => stream.once('drain', r));
}

/**
 * Where a path the film asks for (a sound's `src`, resolved from the entry as the browser would) lives on disk. The
 * file is inside the film's folder; a link out of it is followed only to media the person linked (`readableLink`,
 * src/media-links.mjs), as the file server does.
 */
export function fileOf(root, entry, src) {
  /* ADuDir: a sound of ADu Director's library a page declares (`__film/sfx/<id>`, adudir-page-sfx.mjs) is the library's file */
  const libraryId = librarySfxId(new URL(String(src), `http://film/${entry}`).pathname);
  if (libraryId) {
    const file = libraryFile(libraryId);
    if (!file) throw new Error(`${src}: there is no sound ${libraryId} in ADu Director's library (adu-motion get sfx --library --query …)`);
    return file;
  }
  const path = decodePath(new URL(String(src), `http://film/${entry}`).pathname);
  /* the URL takes care of `..` before the path is decoded: `%2F` decoded after it is a `/` the join resolves, so
     the file is checked to be inside the folder, and, when it is there, not a link out of it */
  const home = resolve(root);
  const file = resolve(join(root, path));
  if (file !== home && !file.startsWith(home + sep)) throw new Error(`${src}: outside the film's folder`);
  if (existsSync(file)) {
    const real = realpathSync(file), base = realpathSync(home);
    if (real !== base && !real.startsWith(base + sep) && !readableLink(home, file)) throw new Error(`${src}: a link out of the film's folder`);
  }
  return file;
}

/** A sound as a film or a page lists it: a path, and numbers where numbers go (they end up in ffmpeg's filters). */
export function checkSound(c) {
  if (!c || typeof c.src !== 'string' || !c.src) throw new Error(`sound ${c?.clip ?? '?'}: src must be a path in the film's folder`);
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  for (const key of ['at', 'from', 'to', 'volume', 'speed']) if (c[key] != null && !finite(c[key])) throw new Error(`sound ${c.src}: ${key} must be a number`);
  if (c.fade != null && !(Array.isArray(c.fade) && c.fade.length === 2 && c.fade.every(finite))) throw new Error(`sound ${c.src}: fade must be two numbers`);
  if (c.envelope !== undefined) checkVolumeEnvelope(c.envelope);
  if (c.duck !== undefined) parseDuck(c.duck);
  if (c.gain !== undefined && !(c.gain && typeof c.gain.file === 'string' && finite(c.gain.offset ?? 0))) throw new Error(`sound ${c.src}: gain must be a file and an offset`);
  return c;
}

/**
 * The film's sounds that exist on disk, moved so that `from` is film time 0. A sound's fades (`fade: [in, out]`,
 * film seconds) go along as its ramps: `length` its seconds on the film, `skip` how many of them were cut off its
 * start by `from`. ADuDir: `to` (film seconds) leaves out what starts at or after it.
 */
export function audioClips(root, entry, clips, from = 0, to = Infinity) {
  const kept = probeKeep(root);
  return (clips ?? []).map((c) => {
    checkSound(c);
    const speed = c.speed ?? 1;
    let at = (c.at ?? 0) - from;
    let start = c.from ?? 0;
    const skip = at < 0 ? -at : 0;
    if (at < 0) { start -= at * speed; at = 0; }
    /* ADuDir: a clip the stretch cuts into is decoded from a little before the cut, on a 40 ms grid from its own start
       (every sound file's rate has a whole number of samples in 40 ms), sped up from its own start, and cut `lead` film
       seconds in once it is at 48 kHz: its samples are the whole film's there, not a resampler's or atempo's started
       afresh at the cut. A long sped-up clip cut deep in is cut as it was */
    const lead = !(skip > 0) ? 0 : speed !== 1 ? (skip <= 60 ? skip : 0) : skip <= 0.25 ? skip : skip - Math.floor((skip - 0.25) * 25) / 25;
    const heard = start;
    if (lead > 0) start = (c.from ?? 0) + (skip - lead) * speed;
    const fade = Array.isArray(c.fade) && c.to != null && (c.fade[0] > 0 || c.fade[1] > 0)
      ? { in: c.fade[0], out: c.fade[1], length: (c.to - (c.from ?? 0)) / speed, skip: skip - lead } : undefined;
    return { file: typeof c.file === 'string' ? c.file : fileOf(root, entry, c.src), at, from: start, heard, ...(lead > 0 ? { lead } : {}), to: c.to, volume: c.volume ?? 1, speed, ...(c.envelope ? { envelope:c.envelope } : {}), ...(fade ? { fade } : {}),
      ...(c.pan ? { pan: c.pan } : {}), // ADuDir: a page's sound effect placed left or right (adudir-page-sfx.mjs)
      /* ADuDir: a ducking sound's gain curve starts where it starts on the film: skip what `from` cut off */
      ...(c.gain ? { gain: { file: c.gain.file, offset: (c.gain.offset ?? 0) + skip } } : {}),
      ...(c.ducked ? { ducked: c.ducked, clip: c.clip } : {}) };
  }).filter((c) => (c.to == null || c.to > c.heard) && c.at < to - from && existsSync(c.file) && hasAudio(c.file, kept))
    .map(({ heard, ...c }) => c);
}

/**
 * The sound of [from, …) as mix clips: the film's sound clips and its videos' own sound, as its timeline plays them
 * (a single page has none), mixed as Studio's export mixes it.
 */
export async function filmSound(s, from, to = undefined, o = {}) {
  const sounds = await unsealedSounds(s.root, s.entry, s.film.meta.sounds);
  if (!sounds.length) return [];
  /* ADuDir: sounds that duck under others (data-adudir-duck) get their gain curve first, for the stretch that plays
     (from–to, and a little either side): the voice's level per file is kept in the project, read once */
  let ducked = sounds;
  if (sounds.some((c) => c.duck !== undefined)) {
    const t0 = Date.now(), len = filmLength(s), stats = { read: 0, cached: 0, ducks: 0 };
    ducked = await resolveDucks(sounds, { root: s.root, entry: s.entry, duration: len, work: outDir(s.root, 'duck'), window: [from ?? 0, to ?? len], stats });
    o.say?.(`  analysing voice levels (ducking): ${((Date.now() - t0) / 1000).toFixed(1)} s · ${stats.ducks} ducking sound${stats.ducks === 1 ? '' : 's'} · ${stats.read} voice file${stats.read === 1 ? '' : 's'} read, ${stats.cached} from the cache`);
  }
  return audioClips(s.root, s.entry, ducked, from, to ?? Infinity);
}

/**
 * 11-13 (总负责, September 986: an export's template sounds were 404 and the mix left them out): a sound that is a closed
 * template's file is opened by the desktop (adudir-sealed.mjs) into a folder of this process's own outside the project
 * (0700, removed when the process ends), and the mix reads it there (`file`, which audioClips takes over the src).
 * @param {string} root @param {string | undefined} entry @param {any[]} sounds
 */
async function unsealedSounds(root, entry, sounds) {
  if (!sounds?.length || !sealedAccess()) return sounds ?? [];
  const opened = new Map();
  const out = [];
  for (const c of sounds) {
    let rel = null;
    try { rel = relative(resolve(root), fileOf(root, entry ?? FILM_FILE, c.src)).split(sep).join('/'); } catch { /* not the project's */ }
    const sealed = rel ? sealedFile(root, rel) : null;
    if (!sealed) { out.push(c); continue; }
    let file = opened.get(sealed.path);
    if (!file) {
      file = join(sealedSoundDir(), `${opened.size}-${createHash('sha1').update(sealed.path).digest('hex').slice(0, 8)}${extname(sealed.path).slice(0, 8)}`);
      writeFileSync(file, await /** @type {any} */ (sealedAccess()).read(root, sealed.path), { mode: 0o600 });
      opened.set(sealed.path, file);
    }
    out.push({ ...c, file });
  }
  if (opened.size) console.error(`  ${opened.size} sound file${opened.size === 1 ? '' : 's'} of a closed template opened for the mix`);
  return out;
}
/** @type {string | null} */ let sealedSounds = null;
function sealedSoundDir() {
  if (sealedSounds && existsSync(sealedSounds)) return sealedSounds;
  sealedSounds = mkdtempSync(join(tmpdir(), 'adudir-sealed-sound-'));
  const dir = sealedSounds;
  process.once('exit', () => { try { removeTree(dir); } catch { /* the system's temp folder */ } });
  return dir;
}

/** The film's length: its own, else where its last sound ends. */
const filmLength = (s) => s.film.meta.duration ?? Math.max(0, ...s.film.meta.sounds.map((c) => (c.at ?? 0) + ((c.to ?? c.from ?? 0) - (c.from ?? 0)) / (c.speed ?? 1)));

/**
 * The sounds with each ducking one's gain worked out (adudir-duck.mjs) for the stretch `window` (film seconds; default
 * the whole film): how loud the sounds it follows are, 10 ms at a time, from each file's power kept under
 * `work`/levels (read once per file content), turned into its gain and written beside the mix as `gain: { file, offset }`
 * (f32le; offset: where the clip's first heard sample is in it, before audioClips adds what `from` cuts off).
 * `duckGains` (dB per 10 ms) start at film second `duckFrom`. `stats` counts files read and kept ones used.
 * ADuDir: `gainFiles: false` works the curves out without writing them (the editor's preview plays `duckGains` itself;
 * it asked after every sound edit, and each ask wrote about 4 KB per second of every ducking clip that nothing read).
 * @param {any[]} sounds @param {{ root: string, entry?: string, duration: number, work: string, window?: [number, number], stats?: { read: number, cached: number, ducks: number }, gainFiles?: boolean }} o
 */
export async function resolveDucks(sounds, o) {
  const { DUCK_MARGIN, DUCK_RATE, contentIdentity, duckGains, duckLookback, duckReport, placedLevel, writeGainFile } = await import('./adudir-duck.mjs');
  const { soundRole, clipKind } = await import('./film-doc.mjs');
  const { loudnessOf } = await import('./loudness.mjs');
  const roleOf = (c) => (clipKind(c.src) === 'video' ? 'footage' : soundRole(c.src));
  const placed = sounds.map((c) => ({ ...c, role: roleOf(c), file: fileOf(o.root, o.entry, c.src) }));
  const window = o.window ?? [0, o.duration];
  const ids = new Map(), idOf = (file) => { if (!ids.has(file)) ids.set(file, contentIdentity(file)); return ids.get(file); };
  const seen = new Map(), levelsDir = join(o.work, 'levels'), loudDir = join(o.work, 'loudness'), kept = probeKeep(o.root);
  mkdirSync(o.work, { recursive: true });
  /* a ducking sound's own loudness (to bring it to `loudness`), measured once per file content */
  const loudnessKept = async (file) => {
    const saved = join(loudDir, `${idOf(file)}.json`);
    try { return JSON.parse(readFileSync(saved, 'utf8')).lufs; } catch { /* measured below */ }
    const { lufs } = await loudnessOf(file, undefined, { peak: false });
    mkdirSync(loudDir, { recursive: true });
    writeFileSync(saved, JSON.stringify({ lufs: Number.isFinite(lufs) ? lufs : null }));
    return lufs;
  };
  const out = [];
  /* one at a time: the voice files are shared, each read once (seen), and a mix of many ducks does not decode at once */
  for (const c of placed) {
    const spec = parseDuck(c.duck);
    if (!spec) { out.push(c); continue; }
    const at = c.at ?? 0, speed = c.speed ?? 1;
    const clipEnd = at + ((c.to ?? o.duration) - (c.from ?? 0)) / speed;
    const span0 = Math.max(at, window[0]), span1 = Math.min(clipEnd, window[1]);
    if (!(span1 > span0)) { out.push(c); continue; }
    /* its gains a little past the stretch on either side (within the clip), worked out from the voice back to where
       their smoothing starts (duckLookback): the same values as the whole film's there, whatever the stretch */
    const g0 = Math.max(at, span0 - DUCK_MARGIN), g1 = Math.min(clipEnd, span1 + DUCK_MARGIN);
    const near = [duckLookback(g0), g1];
    const plays = (x) => { const a = x.at ?? 0; return a < near[1] && (x.to == null || a + (x.to - (x.from ?? 0)) / (x.speed ?? 1) > near[0]); };
    const under = placed.filter((x) => x !== c && followed(x, spec.under) && plays(x) && existsSync(x.file) && hasAudio(x.file, kept));
    const loud = spec.loudness != null ? loudnessKept(c.file) : null;
    loud?.catch(() => {});
    const { level, read, cached } = await placedLevel(under, o.duration, near, { dir: levelsDir, seen });
    if (o.stats) { o.stats.read += read; o.stats.cached += cached; o.stats.ducks++; }
    const lufs = loud ? await loud : null;
    const offset = lufs != null && Number.isFinite(lufs) ? spec.loudness - lufs : 0;
    const gains = duckGains(spec, level, { at: g0, end: g1, offset });
    const duckFrom = Math.floor(g0 * DUCK_RATE) / DUCK_RATE;
    /* named by what it is made from: the files it follows (their content), where they and it sit, the duck, the stretch */
    const key = JSON.stringify([c.clip, spec, at, c.from, c.to, speed, g0, g1, under.map((x) => [idOf(x.file), x.at, x.from, x.to, x.speed, x.volume])]);
    if (o.gainFiles === false) { out.push({ ...c, duckGains: gains, duckFrom, ducked: duckReport(spec, gains) }); continue; }
    const file = join(o.work, `${hash(key).slice(0, 16)}.f32`);
    writeGainFile(file, gains);
    out.push({ ...c, gain: { file, offset: at - duckFrom }, duckGains: gains, duckFrom, ducked: duckReport(spec, gains) });
  }
  return out;
}

const audioStreams = new Map();
const movieStarts = new Map();

/** @param {string} file */
export function movieStartOf(file) {
  if (!isIsoMovieFile(file)) return 0;
  let version;
  try { const s = statSync(file); version = `${s.mtimeMs}:${s.size}`; } catch { return 0; }
  const known = movieStarts.get(file);
  if (known?.version === version) return known.start;
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type:stream_disposition=attached_pic:format=format_name,start_time',
    '-of', 'json', file], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) return 0;
  try {
    const info = JSON.parse(r.stdout);
    const picture = info.streams?.some((/** @type {{ codec_type: string, disposition?: { attached_pic?: number } }} */ stream) =>
      stream.codec_type === 'video' && !stream.disposition?.attached_pic);
    const start = picture ? isoMovieStart(info.format) : 0;
    movieStarts.set(file, { version, start });
    return start;
  } catch { return 0; }
}

/**
 * Whether a file has a sound stream (a video clip may be silent). Kept by the file's version, so a file made again at the
 * same path (the app runs for days) is asked again, and a file ffprobe could not read is not kept as silent.
 * ADuDir:. ADuDir: `keep` (probeKeep) keeps the answers in the project as well, so the next render, look or
 * export does not ask ffprobe again for each of a film's hundred sound files (0.1–0.3 s each).
 * @param {string} file @param {ReturnType<typeof probeKeep>} [keep]
 */
export function hasAudio(file, keep) {
  let version = '';
  try { const s = statSync(file); version = `${s.mtimeMs}:${s.size}`; } catch { /* gone: asked as it is */ }
  const key = `${file}\0${version}`;
  if (!audioStreams.has(key) && version && keep?.answers.has(key)) audioStreams.set(key, keep.answers.get(key));
  if (!audioStreams.has(key)) {
    const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true });
    if (r.error) throw new Error(`ffprobe: ${/** @type {NodeJS.ErrnoException} */ (r.error).code === 'ENOENT' ? 'not found on the PATH (it comes with ffmpeg)' : r.error.message}`);
    const has = (r.stdout ?? '').trim().length > 0;
    if (r.status !== 0) return has;
    audioStreams.set(key, has);
    if (version) keep?.set(key, has);
  }
  return audioStreams.get(key);
}

/* ADuDir: the answers kept per project (cache/probe/audio-streams.json: path and version → has sound), read once a run */
const probeKeeps = new Map();
/** @param {string | undefined} root */
export function probeKeep(root) {
  if (!root) return undefined;
  const file = join(root, TOOL_DIR, 'cache', 'probe', 'audio-streams.json');
  if (!probeKeeps.has(file)) {
    /** @type {Map<string, boolean>} */
    let answers = new Map();
    try { answers = new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8')))); } catch { /* none yet, or unreadable: asked again */ }
    probeKeeps.set(file, {
      answers,
      /** @param {string} key @param {boolean} has */
      set(key, has) {
        answers.set(key, has);
        /* the newest 4000; written whole and moved in place, so a reader never sees half of it */
        while (answers.size > 4000) answers.delete(answers.keys().next().value);
        try {
          mkdirSync(dirname(file), { recursive: true });
          const part = `${file}.${process.pid}.part`;
          writeFileSync(part, JSON.stringify(Object.fromEntries(answers)));
          renameSync(part, file);
        } catch { /* a folder it cannot write: kept for this run only */ }
      },
    });
  }
  return probeKeeps.get(file);
}

/** atempo chain for a playback rate (pitch kept); each stage takes 0.5–2. */
function tempo(speed) {
  const out = [];
  let s = speed;
  while (s > 2) { out.push('atempo=2'); s /= 2; }
  while (s < 0.5) { out.push('atempo=0.5'); s /= 0.5; }
  if (Math.abs(s - 1) > 1e-6) out.push(`atempo=${s}`);
  return out.join(',');
}

/**
 * A sound's fades as a filter: its gain, sample by sample, from its time on the film (`t` is the stream's, from 0;
 * `skip` seconds of the clip were cut off before it), the ramps of fadeGain (film-doc.mjs). Empty without fades.
 */
export function fadeFilter(fade) {
  if (!fade) return '';
  const n = (v) => String(Number(v.toFixed(6)));
  const u = fade.skip > 0 ? `(t+${n(fade.skip)})` : 't';
  const parts = [];
  if (fade.in > 0) parts.push(`min(1,${u}/${n(fade.in)})`);
  if (fade.out > 0) parts.push(`min(1,(${n(fade.length)}-${u})/${n(fade.out)})`);
  if (!parts.length) return '';
  return `aeval='val(ch)*clip(${parts.join('*')},0,1)':c=same`;
}

/**
 * ADuDir: a stereo balance (`pan` from -1, all left, to 1, all right): the far side turned down, the near side as it
 * is, as Studio's player balances it (studio/ui/src/editor/player.ts), so the preview and the mix agree.
 * @param {number | undefined} pan
 */
export function panFilter(pan) {
  if (!pan || !Number.isFinite(pan)) return '';
  const p = Math.max(-1, Math.min(1, pan));
  const left = p > 0 ? 1 - p : 1, right = p < 0 ? 1 + p : 1;
  return `,pan=stereo|c0=${left.toFixed(4)}*c0|c1=${right.toFixed(4)}*c1`;
}

/** Mix clips into one track of `duration` seconds. */
export async function mix(clips, duration, file, codec = ['-c:a', 'aac', '-b:a', '192k'], { signal } = {}) {
  /* ADuDir: a clip that starts after the stretch mixed is not heard in it: not decoded (a 10 s part of a film with 500 effects) */
  clips = clips.filter((c) => (c.at ?? 0) < duration);
  // ADuDir: a direct AAC seek can begin at the next packet (e.g. 880 samples late at 8.067s).
  // Decode a bounded preroll, retain its relative PTS until atrim, then reset from actual samples.
  // Deep source cuts still seek: at most two seconds before the requested source window.
  const seeks = clips.map(c => Math.max(0, Math.floor(c.from) - 1));
  /* ADuDir: hundreds of sound clips from a few dozen files (a tick used a hundred times) opened a decoder each and ran
     FFmpeg out of threads ("pthread_create() failed"). A short file used more than once is decoded once, from the
     earliest second any of its clips needs to the latest, and split to them; a long one (where a split would hold
     minutes of sound in memory) keeps a decoder per clip. Every decoder runs on one thread. */
  const SHARED_SECONDS = 120;
  /** @type {Map<string, number[]>} */
  const byFile = new Map();
  clips.forEach((c, i) => byFile.set(c.file, [...(byFile.get(c.file) ?? []), i]));
  const inputs = [], source = new Array(clips.length), splits = [];
  // A stream can start after its container clock. Keep that silence before trimming and resetting PTS.
  const input = (file, seek, end) => {
    const index = inputs.filter(arg => arg === '-i').length;
    const origin = movieStartOf(file);
    const offset = Math.max(0, origin - seek), relativeSeek = Math.max(0, seek - origin);
    inputs.push('-threads', '1', ...(relativeSeek > 0 ? ['-ss', String(relativeSeek)] : []),
      ...(Number.isFinite(end) ? ['-t', String(Math.max(.001, end - relativeSeek - origin))] : []), '-vn', '-i', file);
    const clock = `${offset ? `asetpts=PTS+${offset}/TB,` : ''}aresample=async=1:first_pts=0`;
    return `[${index}:a]${clock}`;
  };
  for (const [path, members] of byFile) {
    const seek = Math.min(...members.map((i) => seeks[i]));
    const open = members.some((i) => clips[i].to == null), end = open ? Infinity : Math.max(...members.map((i) => clips[i].to));
    if (members.length > 1 && end - seek <= SHARED_SECONDS) {
      splits.push(`${input(path, seek, end)},asplit=${members.length}${members.map((i) => `[s${i}]`).join('')}`);
      for (const i of members) { seeks[i] = seek; source[i] = `[s${i}]`; }
      continue;
    }
    for (const i of members) {
      const c = clips[i];
      splits.push(`${input(path, seeks[i], c.to ?? Infinity)}[s${i}]`);
      source[i] = `[s${i}]`;
    }
  }
  /* ADuDir: a ducking sound's gain curve (adudir-duck.mjs), one more input each, multiplied in before it is placed */
  const gains = new Map();
  clips.forEach((c, i) => { if (c.gain) { gains.set(i, inputs.filter((a) => a === '-i').length); inputs.push('-f', 'f32le', '-ar', String(GAIN_FILE_RATE), '-ch_layout', 'mono', '-i', c.gain.file); } });
  const chains = clips.map((c, i) => {
    const fade = fadeFilter(c.fade);
    const envelope = volumeEnvelopeFilter(c.envelope,c.from,c.speed ?? 1);
    // ADuDir: rebuild atempo's timestamps from output samples before fades/delay, avoiding frame PTS discontinuities.
    const trim = `atrim=start=${c.from - seeks[i]}${c.to != null ? `:end=${c.to - seeks[i]}` : ''},asetpts=N/SR/TB${c.speed && c.speed !== 1 ? `,${tempo(c.speed)},asetpts=N/SR/TB` : ''}${fade ? `,${fade}` : ''}${envelope ? `,${envelope}` : ''}`;
    /* ADuDir: placed by the sample (adelay's milliseconds became samples through a float, a sample early at some times:
       a part of the film and the whole film put the same tick a sample apart) */
    const place = Math.round(c.at * 48000);
    const cut = c.lead > 0 ? `,atrim=start_sample=${Math.round(c.lead * 48000)},asetpts=N/SR/TB` : '';
    // ADuDir: Web Audio sends mono to both speakers at unity; compensate ffmpeg's -3 dB mono rematrix only.
    // Evaluate on frames so nb_channels is known; stereo/multichannel retain their original mixing coefficients.
    // ADuDir: delay's first silent frame can still have no PTS after atempo; amix otherwise drops that frame.
    // Resample before placement so 44.1/24k inputs cannot round the delay or ring into preceding silence.
    const gi = gains.get(i);
    if (gi !== undefined) {
      /* the mono gain to both channels as it is (pan: aformat's upmix would take 3 dB off each) */
      /* resampled to 48 kHz from its own start (on the film's 10 ms grid), then cut at the sample the clip's first one
         plays at: its place (by the sample) and the film second the mix starts at, so a part of the film and the
         whole film multiply the same gain into each sample */
      const gainCut = Math.max(0, place + Math.round(((c.gain.offset ?? 0) - c.at) * 48000));
      return `[${gi}:a]aresample=48000,atrim=start_sample=${gainCut},asetpts=N/SR/TB,aformat=sample_fmts=flt,pan=stereo|c0=c0|c1=c0[g${i}];`
        + `${source[i]}${trim},volume='${c.volume}*if(eq(nb_channels,1),sqrt(2),1)':eval=frame,aresample=48000,aformat=sample_fmts=flt:channel_layouts=stereo${cut}[p${i}];`
        + `[p${i}][g${i}]amultiply,adelay=${place}S:all=1,asetpts=N/SR/TB[a${i}]`;
    }
    return `${source[i]}${trim},volume='${c.volume}*if(eq(nb_channels,1),sqrt(2),1)':eval=frame,aresample=48000,aformat=channel_layouts=stereo${cut}${panFilter(c.pan)},adelay=${place}S:all=1,asetpts=N/SR/TB[a${i}]`;
  });
  chains.unshift(...splits);
  /* padded to the film's length and no further, and cut there: the mix always ends */
  /* ADuDir: by the sample, from timestamps made again: amix's carry its inputs' (a sped-up voice with 44.1 kHz music
     put them 1.27 s ahead), and padding and cutting by time ended the mix where the music ended, short of the film */
  const samples = Math.round(duration * 48000);
  const sum = `${clips.map((_, i) => `[a${i}]`).join('')}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,asetpts=N/SR/TB,apad=whole_len=${samples},atrim=end_sample=${samples}[out]`;
  /* a mix takes seconds; one that has not ended in minutes never will */
  const options = { timeoutMs: (120 + duration * 2) * 1000, what: 'mixing the sound', signal };
  const graph = [...chains, sum].join(';');
  const output = ['-map', '[out]', '-t', String(duration), ...codec, file];
  // Windows process creation caps the whole UTF-16 command line at 32,767 units. Leave room for quoting, the
  // executable and ffmpeg's common options; a few hundred repeated effects can make the graph alone larger.
  const argvLength = [...inputs, ...output].reduce((length, arg) => length + arg.length + (arg.match(/[\\"]/g)?.length ?? 0) + 3, graph.length);
  if (process.platform !== 'win32' || argvLength < 30_000) return ffmpeg([...inputs, '-filter_complex', graph, ...output], options).done;

  const directory = mkdtempSync(join(tmpdir(), 'adudir-mix-graph-'));
  const script = join(directory, 'filters.txt');
  try {
    writeFileSync(script, graph, { mode: 0o600, flag: 'wx' });
    try {
      await ffmpeg([...inputs, '-/filter_complex', script, ...output], options).done;
    } catch (error) {
      // Older external FFmpeg builds only know the former script option. Retry only an option-parsing refusal.
      if (signal?.aborted || !(error instanceof Error) || !/Unrecognized option ['"]\/filter_complex['"]/i.test(error.message)) throw error;
      await ffmpeg([...inputs, '-filter_complex_script', script, ...output], options).done;
    }
  } finally {
    removeTree(directory);
  }
}

/**
 * How different two renders of the same t really are: the largest channel difference after averaging 8×8 blocks.
 * Anti-aliasing noise (text and edges rasterized a little differently) averages out below ~20; content that moved,
 * changed color or appeared does not.
 */
export async function blockDiff(browser, a, b) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async ([a, b]) => {
      const load = async (b64) => createImageBitmap(await (await fetch(`data:image/*;base64,${b64}`)).blob());
      const [x, y] = await Promise.all([load(a), load(b)]);
      if (x.width !== y.width || x.height !== y.height) return 255;
      const w = Math.max(1, Math.round(x.width / 8)), h = Math.max(1, Math.round(x.height / 8));
      const px = (img) => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, h); return c.getImageData(0, 0, w, h).data; };
      const p = px(x), q = px(y);
      let max = 0;
      for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 4; k++) max = Math.max(max, Math.abs(p[i + k] - q[i + k]));
      return max;
    }, [a.toString('base64'), b.toString('base64')]);
  } finally { await page.close(); }
}

/**
 * adudir-66 11-13 (对比窗口 #28): where two renders of the same t differ: the box (picture px) round every 8×8 block that
 * differs more than SAME_LIMIT (as blockDiff measures), null when none does.
 * @param {any} browser @param {Buffer} a @param {Buffer} b @returns {Promise<{ x: number, y: number, w: number, h: number } | null>}
 */
export async function diffBox(browser, a, b) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async ([a, b, limit]) => {
      const load = async (b64) => createImageBitmap(await (await fetch(`data:image/*;base64,${b64}`)).blob());
      const [x, y] = await Promise.all([load(a), load(b)]);
      if (x.width !== y.width || x.height !== y.height) return null;
      const w = Math.max(1, Math.round(x.width / 8)), h = Math.max(1, Math.round(x.height / 8));
      const px = (img) => { const c = new OffscreenCanvas(w, h).getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, w, h); return c.getImageData(0, 0, w, h).data; };
      const p = px(x), q = px(y);
      let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
      for (let i = 0; i < p.length; i += 4) {
        if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]), Math.abs(p[i + 3] - q[i + 3])) <= limit) continue;
        const bx = (i / 4) % w, by = Math.floor(i / 4 / w);
        x0 = Math.min(x0, bx); y0 = Math.min(y0, by); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
      }
      if (x1 < 0) return null;
      const kx = x.width / w, ky = x.height / h;
      return { x: x0 * kx, y: y0 * ky, w: (x1 - x0 + 1) * kx, h: (y1 - y0 + 1) * ky };
    }, [a.toString('base64'), b.toString('base64'), SAME_LIMIT]);
  } finally { await page.close(); }
}

/** How far apart the lightest and darkest parts of a picture are (0–255, after 8×8 averaging, over black): a picture
 * under 6 is one flat color. */
export async function spread(browser, png) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async (b64) => {
      const img = await createImageBitmap(await (await fetch(`data:image/*;base64,${b64}`)).blob());
      const w = Math.max(1, Math.round(img.width / 8)), h = Math.max(1, Math.round(img.height / 8));
      const c = new OffscreenCanvas(w, h).getContext('2d');
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.drawImage(img, 0, 0, w, h);
      const d = c.getImageData(0, 0, w, h).data;
      let lo = 255, hi = 0;
      for (let i = 0; i < d.length; i += 4) { const y = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; lo = Math.min(lo, y); hi = Math.max(hi, y); }
      return hi - lo;
    }, png.toString('base64'));
  } finally { await page.close(); }
}

/**
 * Text a viewer cannot read whole, in the page the function runs in: partly outside the page's frame (`edge`), or
 * partly cut off by a box that hides its overflow (`box`). Text entirely out of view is left alone (it is on its way
 * in or out). Runs inside the page (look evaluates it in every web page's frame).
 */
export function cutText() {
  const W = innerWidth, H = innerHeight, out = [];
  const name = (el) => {
    if (el.id) return `#${el.id}`;
    const tag = el.tagName.toLowerCase();
    const cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join('');
    const up = el.parentElement && el.parentElement !== document.body ? name(el.parentElement) + ' > ' : '';
    return up + tag + cls;
  };
  const shows = (el) => {
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    for (let e = el; e; e = e.parentElement) if (Number(getComputedStyle(e).opacity) < 0.05) return false;
    return true;
  };
  const partly = (r, b) => {
    const inside = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)) * Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
    const over = r.left < b.left - 2 || r.right > b.right + 2 || r.top < b.top - 2 || r.bottom > b.bottom + 2;
    return over && inside > 0;
  };
  /* the part of the page an element's ancestors let show (each that clips: overflow other than visible) */
  const clipOf = (el) => {
    const c = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
    /* the page itself (body, html) is the frame: what it cuts is cut by the frame's edge */
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (!/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) continue;
      const b = a.getBoundingClientRect();
      if (cs.overflowX !== 'visible') { c.left = Math.max(c.left, b.left); c.right = Math.min(c.right, b.right); }
      if (cs.overflowY !== 'visible') { c.top = Math.max(c.top, b.top); c.bottom = Math.min(c.bottom, b.bottom); }
    }
    return c;
  };
  /* ADuDir EP41 (a4 11-09): lines passing through a box that scrolls them (it is scrolled, or a list inside it is moved:
     s07-credit's code panel) are cut at its edges by design; a box whose words simply do not fit is not */
  const moving = (el, box) => {
    if (box.scrollTop || box.scrollLeft) return true;
    for (let e = el.parentElement; e && e !== box; e = e.parentElement) {
      const m = new DOMMatrixReadOnly(getComputedStyle(e).transform === 'none' ? undefined : getComputedStyle(e).transform);
      if ((m.m41 || m.m42) && e.children.length >= 2) return true;
    }
    return false;
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n && out.length < 50; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || seen.has(el) || !n.textContent.trim() || /^(SCRIPT|STYLE|NOSCRIPT|TITLE)$/.test(el.tagName)) continue;
    seen.add(el);
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (!(r.width > 1 && r.height > 1) || !shows(el)) continue;
    /* ADuDir EP41 (a4 11-09): what its boxes let show (each ancestor that clips cuts it down): a line a panel hides is
       not cut by the frame's edge, however far past it the line runs; a line hidden whole is not cut at all */
    const clip = clipOf(el);
    const seenPart = { left: Math.max(r.left, clip.left), top: Math.max(r.top, clip.top), right: Math.min(r.right, clip.right), bottom: Math.min(r.bottom, clip.bottom) };
    if (!(seenPart.right - seenPart.left > 1 && seenPart.bottom - seenPart.top > 1)) continue;
    if (partly(seenPart, { left: 0, top: 0, right: W, bottom: H })) { out.push({ sel: name(el), why: 'edge', text: n.textContent.trim().slice(0, 40) }); continue; }
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (!/hidden|clip/.test(cs.overflowX + cs.overflowY)) continue;
      if (partly(r, a.getBoundingClientRect()) && !moving(el, a)) out.push({ sel: name(el), why: 'box', text: n.textContent.trim().slice(0, 40) });
      break;
    }
  }
  return out;
}

/** A fixed shuffle: the same order every run, but not one a film would happen to be drawn in. */
export function shuffled(list, seed) {
  const out = [...list];
  let s = seed >>> 0;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Above this (0–255, after 8×8 averaging) two renders of the same t are different pictures. */
export const SAME_LIMIT = 32;
