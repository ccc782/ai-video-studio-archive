// A render that stops (cancelled, an error, a crash, the computer asleep or out of power, the app quit) keeps the
// chunks it finished, and the next render of the same thing with the same settings draws only the rest. A chunk is a
// few seconds of the film, written under another name and renamed once it is whole, so a chunk that is there is
// complete. The chunks are kept with what they were drawn from: the settings (the engine that drew them included), and
// each file the film's pages asked for as it was when asked, those asked for and not found included; a render whose
// settings differ, or that finds one of those files changed, gone or now there, starts again clean.
//
// ADuDir: and rewritten for ADuDir: files are known by their place in the project
// (an export renders a frozen copy of the project in another folder each time, see adudir-export-snapshots.mjs), a host
// names what it renders (`key`) and where its chunks wait (`dir`), a cancelled render keeps its chunks too, and chunks
// no one resumes go after two weeks or once the kept chunks pass a size.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { hash } from './shared.mjs';
import { sealedSignature } from './adudir-sealed.mjs';
import { removeTree } from './remove-tree.mjs';

/** Seconds of the film in a chunk at most: what a stopped render loses, for each browser drawing it. R8: 5 (was 10): six
 * browsers stopped mid-chunk lost up to a minute of a 60 fps film; a chunk's own cost (an encoder started) is a fraction of a second. */
export const CHUNK_SECONDS = 5;
/** A film is cut in at least this many chunks (none shorter than a second), so the browsers sharing a short one each
 * have their share to draw. The cut depends on the frames alone, never on how many browsers draw them: a render resumed
 * with fewer browsers (less memory free than before) finds the chunks it left. */
const CHUNKS = 16;
/** A stopped render's chunks wait this long to be resumed; a later render in the same folder then removes them. */
export const KEPT_DAYS = 14;
/** The chunks of stopped renders kept in one folder at most, in bytes: past it the oldest go first (a 4K export's are
 * tens of GB). The render about to resume is never one of them. */
export const KEPT_BYTES = 24 * 2 ** 30;
/** Files up to this size are known by what is in them (a composition.html saved again unchanged is the same film);
 * larger ones (the footage) by their size and when they were last written. */
const READ_UP_TO = 2 ** 20;
const MANIFEST = 'resume.json';
const OWNER = 'owner';
/** ADuDir R8: the names `render --status` reads a kept render by (adudir-render-status.mjs). */
export const RESUME_MANIFEST = MANIFEST;
/** ADuDir R8: a kept chunk's name, `chunk-<first frame>-<frame after the last>.<ext>`; a chunk being drawn, `drawing-…`. */
export const CHUNK_NAME = /^(chunk|drawing)-(\d+)-(\d+)(\.[a-z0-9]+)$/i;

/**
 * ADuDir R8: the video frames in a chunk, as its container counts them (packets, not decoded: fast), or null when it
 * cannot be read (cut off, not a video). A whole chunk of frames [a, b) holds b − a.
 * @param {string} file
 */
export function chunkFrames(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true });
  /* `30,` (csv ends a stream's line with a comma when it has side data): its first whole number */
  const n = Number(/\d+/.exec(String(r.stdout))?.[0] ?? NaN);
  return r.status === 0 && Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * ADuDir R8: what is wrong with a kept chunk of frames [a, b), or null when it is whole: one that cannot be read, or
 * holds another number of frames (a disk that failed, a file damaged since), is drawn again rather than joined.
 * @param {string} file @param {{ a: number, b: number }} c
 */
export function chunkProblem(file, c) {
  const n = chunkFrames(file);
  if (n == null) return 'cannot be read';
  return n === c.b - c.a ? null : `${n} frames, not ${c.b - c.a}`;
}

/** ADuDir R8: the process drawing into a kept render's folder now (another render of the same thing), or null. @param {string} folder */
export const renderingNow = (folder) => ownerOf(folder);
/** A render folder of an older engine (`mkdtemp` names, no process in them) left by a crash, removed after this long. */
const STALE_LEGACY_MS = 2 * 864e5;

/** Folders a render in this process is drawing into now: a second render of the same thing draws apart. */
const held = new Set();

/**
 * Frames [f0, f1) in chunks of a second to `CHUNK_SECONDS`, the last one shorter. A chunk is a whole number of seconds
 * (`round(fps)` frames each: 30 at 29.97, 24 at 23.976), so its length is whole milliseconds and the seams between
 * chunks stay on the frame grid.
 * @param {number} f0 @param {number} f1 @param {number} fps
 */
export function chunksOf(f0, f1, fps) {
  const second = Math.max(1, Math.round(fps));
  const size = Math.min(CHUNK_SECONDS * second, Math.max(second, Math.ceil((f1 - f0) / CHUNKS / second) * second));
  const chunks = [];
  for (let a = f0; a < f1; a += size) chunks.push({ a, b: Math.min(f1, a + size) });
  return chunks;
}

/** @type {string | null} */
let engine = null;
/**
 * The engine that draws: its version and what its code is (ADuDir changes the engine without a version), so chunks
 * another engine drew are never joined to this one's.
 */
export function engineIdentity() {
  if (engine) return engine;
  const here = new URL('.', import.meta.url);
  const digest = createHash('sha1');
  let version = '';
  try { version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version ?? ''; } catch { /* unknown */ }
  try {
    for (const name of readdirSync(here).filter((n) => n.endsWith('.mjs') && !n.endsWith('.test.mjs')).sort()) {
      digest.update(name).update('\0').update(readFileSync(new URL(name, here))).update('\0');
    }
  } catch { digest.update(String(Date.now())); /* unreadable: nothing is resumed */ }
  engine = `${version}:${digest.digest('hex').slice(0, 16)}`;
  return engine;
}

/** @type {string | null} */
let ffmpegWas = null;
/** Which FFmpeg encodes (chunks from another may not join): its first line, '' when there is none. */
export function ffmpegIdentity() {
  if (ffmpegWas != null) return ffmpegWas;
  const r = spawnSync('ffmpeg', ['-hide_banner', '-version'], { encoding: 'utf8', windowsHide: true });
  ffmpegWas = r.status === 0 ? String(r.stdout).split('\n')[0].trim() : '';
  return ffmpegWas;
}

/** A render's settings as kept with its chunks, with the engine that drew them. @param {Record<string, unknown>} settings */
export const settingsOf = (settings) => JSON.stringify({ engine: engineIdentity(), ...settings });

/** The folder chunks of the render named `key` wait in, inside `dir`. @param {string} dir @param {string} key */
export const chunkFolder = (dir, key) => join(dir, `.chunks-${hash(Buffer.from(key))}`);

/** What a file is now: its content's hash when small, else its size and time; '' when it is gone. @param {string} file */
export function signature(file) {
  try {
    /* upstream #405: a large file by its size, nanosecond time, inode and change time: an atomic replacement (a new
       file renamed over it) keeps the old size and date, but not those */
    const stat = statSync(file, { bigint: true });
    if (!stat.isFile()) return '';
    return stat.size <= READ_UP_TO ? createHash('sha1').update(readFileSync(file)).digest('hex')
      : `${stat.size}:${stat.mtimeNs}:${stat.ino}:${stat.ctimeNs}`;
  } catch {
    /* ADuDir C19 phase 2: a closed template's file is not on disk as itself: its blob says what it is now */
    return sealedSignature(file);
  }
}

/**
 * Names for files by their place: under `here` (the folder of the film or page drawn), `@here/…`; else under `root`
 * (the folder served), `@root/…`; else the path itself. An export draws a frozen copy of the project in a new folder
 * each time: its files keep their names.
 * @param {{ here: string, root: string }} places
 */
export function placeNames(places) {
  const here = resolve(places.here), root = resolve(places.root);
  const inside = (/** @type {string} */ base, /** @type {string} */ file) => {
    const rel = relative(base, file);
    return rel && !rel.startsWith('..') && !isAbsolute(rel) ? rel.split(sep).join('/') : null;
  };
  return {
    /** @param {string} file */
    name(file) {
      const abs = resolve(file);
      const a = inside(here, abs);
      if (a != null) return `@here/${a}`;
      const b = inside(root, abs);
      return b != null ? `@root/${b}` : abs;
    },
    /** @param {string} name */
    path(name) {
      if (name.startsWith('@here/')) return join(here, ...name.slice(6).split('/'));
      if (name.startsWith('@root/')) return join(root, ...name.slice(6).split('/'));
      return name;
    },
  };
}

/** Whether the process `pid` still runs. @param {number} pid */
function running(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; }
  catch (e) { return /** @type {{ code?: string }} */ (e).code === 'EPERM'; }
}

/** The process drawing into `folder` now: null when none. @param {string} folder */
function ownerOf(folder) {
  if (held.has(folder)) return process.pid;
  let pid = NaN;
  try { pid = Number(readFileSync(join(folder, OWNER), 'utf8')); } catch { /* none */ }
  return pid !== process.pid && running(pid) ? pid : null;
}

/** Write `data` to `file` whole: beside it first, then renamed onto it. @param {string} file @param {string} data */
function writeWhole(file, data) {
  writeFileSync(`${file}.new`, data);
  renameSync(`${file}.new`, file);
}

/** The bytes of the files in `folder` (chunks are kept flat), and when its manifest was last written. @param {string} folder */
function measure(folder) {
  let bytes = 0;
  try { for (const name of readdirSync(folder)) { try { bytes += statSync(join(folder, name)).size; } catch { /* gone */ } } } catch { /* gone */ }
  let at = 0;
  try { at = statSync(join(folder, MANIFEST)).mtimeMs; } catch { try { at = statSync(folder).mtimeMs; } catch { /* gone */ } }
  return { bytes, at };
}

/** The newest time anything in `folder` was written. @param {string} folder */
function newest(folder) {
  let at = 0;
  try { at = statSync(folder).mtimeMs; for (const name of readdirSync(folder)) { try { at = Math.max(at, statSync(join(folder, name)).mtimeMs); } catch { /* gone */ } } } catch { /* gone */ }
  return at;
}

/**
 * The chunks in `dir` no one will resume: those stopped more than `KEPT_DAYS` ago, then the oldest while all kept pass
 * `maxBytes`; and the parts of renders whose process is gone (`.parts-<pid>…`), or of an older engine's crash.
 * `keep`: a folder that stays whatever its age (the render about to resume it).
 * @param {string} dir @param {{ now?: number, maxBytes?: number, keep?: string }} [o]
 */
export function sweep(dir, { now = Date.now(), maxBytes = KEPT_BYTES, keep } = {}) {
  let names = [];
  try { names = readdirSync(dir); } catch { return; }
  /** @type {{ folder: string, bytes: number, at: number }[]} */
  const kept = [];
  for (const name of names) {
    const folder = join(dir, name);
    if (folder === keep) continue;
    let old = false;
    const parts = /^\.parts-(\d+)(-|$)/.exec(name);
    if (parts) old = Number(parts[1]) !== process.pid && !running(Number(parts[1]));
    else if (/^\.(parts|layered)-[A-Za-z0-9]{6}$/.test(name)) old = now - newest(folder) > STALE_LEGACY_MS;
    else if (name.startsWith('.chunks-') && ownerOf(folder) === null) {
      const m = measure(folder);
      old = now - m.at > KEPT_DAYS * 864e5;
      if (!old) kept.push({ folder, ...m });
    }
    if (old) try { removeTree(folder); } catch { /* held: next time */ }
  }
  let bytes = kept.reduce((n, k) => n + k.bytes, 0);
  for (const k of kept.sort((a, b) => a.at - b.at)) {
    if (bytes <= maxBytes) break;
    try { removeTree(k.folder); bytes -= k.bytes; } catch { /* held: next time */ }
  }
}

/**
 * The chunks of the render named `key` (what it makes: a CLI render its output file, an export its project and ask),
 * kept in `dir`. `places`: the folders its files are named by (placeNames). `kept`: the settings the chunks there were
 * drawn with, when every file they were drawn from is as it was (else null: nothing there is used). `start(settings)`
 * uses them when the settings are those, and empties the folder when not; `done(chunk)` says whether a chunk is there,
 * whole; `file(chunk)` and `drawing(chunk)` name it whole and while it is drawn; `finished(chunk, used)` notes the files
 * its film asked for so far (path → signature), then renames a chunk drawn whole into place. `close(clear)`: true takes
 * the folder away (the render ended, or what it made from the chunks was refused); false keeps the whole chunks for the
 * next render. `resume: false` (or another render of the same key drawing now): a folder of its own, removed however
 * the render ends.
 * @param {string} dir @param {string} key @param {string} ext the chunks' container (`.mp4`)
 * @param {{ places: { here: string, root: string }, resume?: boolean, maxBytes?: number }} o
 */
export function chunkStore(dir, key, ext, { places, resume = true, maxBytes = KEPT_BYTES }) {
  mkdirSync(dir, { recursive: true });
  const shared = chunkFolder(dir, key);
  sweep(dir, { maxBytes, keep: shared });
  const apart = !resume || ownerOf(shared) !== null;
  const folder = apart ? join(dir, `.parts-${process.pid}-${hash(Buffer.from(`${Date.now()}:${Math.random()}`))}`) : shared;
  mkdirSync(folder, { recursive: true });
  held.add(folder);
  if (!apart) writeFileSync(join(folder, OWNER), String(process.pid));
  const names = placeNames(places);

  /** @type {{ settings: string, files: Record<string, string> } | null} */
  let manifest = null;
  if (!apart) {
    try { manifest = JSON.parse(readFileSync(join(folder, MANIFEST), 'utf8')); } catch { /* none, or cut off */ }
    if (manifest && (typeof manifest.settings !== 'string' || !manifest.files || typeof manifest.files !== 'object'
      || Object.entries(manifest.files).some(([name, was]) => signature(names.path(name)) !== was))) manifest = null;
  }
  /** @type {Record<string, string>} */
  let files = manifest?.files ?? {};
  let settings = '';
  const name = (/** @type {{ a: number, b: number }} */ c) => `chunk-${c.a}-${c.b}${ext}`;
  const drawingName = (/** @type {{ a: number, b: number }} */ c) => `drawing-${c.a}-${c.b}${ext}`;
  const save = () => { if (!apart) writeWhole(join(folder, MANIFEST), JSON.stringify({ key, settings, files, at: Date.now() })); };
  /** Everything in the folder but who owns it. */
  const empty = () => {
    for (const entry of readdirSync(folder)) if (entry !== OWNER) removeTree(join(folder, entry));
  };

  return {
    folder,
    private: apart,
    kept: manifest?.settings ?? null,
    /** @param {string} next */
    start(next) {
      if (apart || next !== manifest?.settings) { empty(); files = {}; }
      /* what is not a whole chunk (one cut off as it was drawn, a join or a sound left): made again. ADuDir R8: and a
         chunk whose frames are not all there (damaged since it was kept), checked before it is joined */
      else for (const entry of readdirSync(folder)) {
        if (entry === OWNER || entry === MANIFEST) continue;
        const m = CHUNK_NAME.exec(entry);
        if (m?.[1] === 'chunk' && !chunkProblem(join(folder, entry), { a: Number(m[2]), b: Number(m[3]) })) continue;
        removeTree(join(folder, entry));
      }
      manifest = null;
      settings = next;
      save();
    },
    /** @param {{ a: number, b: number }} c */
    done: (c) => !apart && existsSync(join(folder, name(c))),
    /** @param {{ a: number, b: number }} c */
    file: (c) => join(folder, name(c)),
    /** @param {{ a: number, b: number }} c */
    drawing: (c) => join(folder, drawingName(c)),
    /** @param {{ a: number, b: number }} c @param {Map<string, string>} used */
    finished(c, used) {
      /* the files it was drawn from first, then the chunk: a process ending between the two leaves no chunk whose
         files are not known */
      for (const [file, was] of used) files[names.name(file)] ??= was;
      save();
      renameSync(join(folder, drawingName(c)), join(folder, name(c)));
    },
    /** @param {boolean} clear */
    close(clear) {
      held.delete(folder);
      /* what is left behind is never told in place of how the render ended: Windows lets go of a file a moment after
         ffmpeg exits, and later still after one that failed */
      try {
        const entries = readdirSync(folder);
        if (clear || apart || !entries.some((e) => /^chunk-/.test(e))) removeTree(folder);
        else for (const entry of entries) if (entry !== MANIFEST && !/^chunk-/.test(entry)) removeTree(join(folder, entry));
      } catch { /* left: removed or used by a later render */ }
    },
  };
}

/**
 * ADuDir: chunkStore in `dir`, or, when that folder cannot be written (a project on a read-only volume, a host's folder
 * gone), a folder of its own in `fallback` that is never resumed: a render never fails for where it would keep chunks.
 * @param {string} dir @param {string} fallback @param {string} key @param {string} ext @param {Parameters<typeof chunkStore>[3]} o
 */
export function openChunks(dir, fallback, key, ext, o) {
  try { return chunkStore(dir, key, ext, o); }
  catch (error) {
    if (dir === fallback) throw error;
    return chunkStore(fallback, key, ext, { ...o, resume: false });
  }
}
