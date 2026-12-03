// @ts-check
/**
 * 用户反馈 B261121-17（Mac 1.3.24「内存、CPU 都没占满，导出很慢」）, 总指挥 11-21: before an export draws, how big each video is
 * shown is measured moment by moment (adudir-video-display.mjs shownSizes) — on a film of heavy template pages ≈ 8 s a
 * moment, so every export waited its whole 90 s budget (11 of 96 moments) again, the film unchanged. What a moment
 * measured is kept here and used again while nothing that lays the film out has changed — the same sizes, so the same
 * copies and the same frames.
 *
 * What lays it out (the signature): the engine's own code; composition.html and cues; every page, style, script, picture
 * and video in the project (a large file by its size and its first and last 64 KB: a video's size and turn are in its
 * container's headers), each file the film names (through a reference folder's link too), and a 专业版模板's sealed pages.
 * Not: the subtitles (their words and style draw on their own page, never move a video), the app's own folder, an
 * export's output. Any of those changed: measured again. Only a moment truly measured is kept: one not reached is copied
 * as before, never read as 「no copy needed」.
 *
 * Kept beside the proxies, in the cache place the person chose (Settings → 存储), else the engine's own cache; at most
 * 400 films' worth / 64 MB, none unused for 30 days. A file that does not read is measured again and written anew.
 */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, isAbsolute, join, relative, sep } from 'node:path';
import { codeDigest } from './adudir-code-identity.mjs';
import { readFilmFile } from './film-doc.mjs';

const PROFILE = 'adudir.shown-sizes/1';
export const KEEP_FILES = 400;
export const KEEP_BYTES = 64 * 2 ** 20;
export const KEEP_DAYS = 30;
/** a file larger than this is known by its size and its ends */
const WHOLE_UP_TO = 2 ** 20, ENDS = 64 * 2 ** 10;
/** never read into: the app's own (but its sealed template pages), a repository, packages */
const SKIP_DIRS = new Set(['.git', 'node_modules', '.adu-export']);
const SUBTITLES = new Set(['.vtt', '.srt', '.ass', '.ssa']);
const MOVIES = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);

/** Where the cache is: beside the proxies in the person's chosen cache place, else the engine's own cache. */
export function shownSizeCacheDir(env = process.env) {
  const custom = env.ADUDIR_MOTION_PROXY_DIR;
  if (custom && isAbsolute(custom)) {
    const parent = dirname(custom);
    try { if (realpathSync(parent) === parent && lstatSync(join(parent, '.adudir-cache-owner')).isFile()) return join(parent, 'shown-sizes'); } catch { /* the place is away: the engine's own */ }
  }
  return join(env.ADUDIR_MOTION_HOME || join(homedir(), '.adudir-motion'), 'cache', 'shown-sizes');
}

/** A file as it is, the same in a copy of it (an export's frozen copy is written anew each time). @param {string} file */
function fileSign(file) {
  let st;
  try { st = statSync(file); } catch { return 'gone'; }
  if (!st.isFile()) return 'not-a-file';
  const h = createHash('sha1').update(String(st.size));
  let fd;
  try {
    fd = openSync(file, 'r');
    if (st.size <= WHOLE_UP_TO) h.update(readFileSync(file));
    else {
      const head = Buffer.alloc(ENDS), tail = Buffer.alloc(ENDS);
      h.update(head.subarray(0, readSync(fd, head, 0, ENDS, 0)));
      h.update(tail.subarray(0, readSync(fd, tail, 0, ENDS, st.size - ENDS)));
    }
  } catch { return 'unreadable'; } finally { if (fd != null) closeSync(fd); }
  return h.digest('hex');
}

/**
 * What lays the film in `root` out, as one hash (see above). @param {string} root
 * @param {{ engine?: string, filmFile?: string }} [o]
 */
export function layoutSignature(root, { engine = codeDigest(), filmFile = 'composition.html' } = {}) {
  const h = createHash('sha256').update(`${PROFILE}\0${engine}\0`);
  let film = '';
  try { film = readFileSync(join(root, filmFile), 'utf8'); } catch { /* signed as gone */ }
  /** @type {[string, string][]} */
  const files = [];
  const walk = (/** @type {string} */ dir) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const abs = join(dir, e.name), rel = relative(root, abs).split(sep).join('/');
      if (e.isSymbolicLink()) continue;                        // a reference folder's link: the films's own files of it below
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name) || e.name.startsWith('.adu-export-')) continue;
        if (rel === '.adudir-motion') { walk(join(abs, 'sealed')); continue; }   // the app's own: but a 专业版模板's pages
        walk(abs); continue;
      }
      if (!e.isFile() || e.name === '.DS_Store') continue;
      const ext = extname(e.name).toLowerCase();
      if (SUBTITLES.has(ext) || /\.(?:verify\.json|report\.html)$/i.test(e.name)) continue;
      /* a film rendered beside composition.html (adu-motion render) is not a clip of it: unless the film names it */
      if (!rel.includes('/') && MOVIES.has(ext) && !film.includes(e.name)) continue;
      files.push([rel, fileSign(abs)]);
    }
  };
  walk(root);
  /* each file the film names, wherever it is (a reference folder's, through its link) */
  try {
    for (const track of readFilmFile(film).value?.tracks ?? []) for (const clip of track.clips ?? []) {
      const src = String(clip.src ?? '').split('#')[0];
      if (src && !/^[a-z]+:/i.test(src)) files.push([`@${src}`, fileSign(join(root, decodeURI(src)))]);
    }
  } catch { /* named nowhere */ }
  for (const [rel, sign] of files.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) h.update(`${rel}\0${sign}\n`);
  return h.digest('hex');
}

/**
 * The moments measured before for the film in `root` as it is now. `get(t)`: what was on the screen then (CSS px of the
 * top page), or undefined; `put(t, seen)`: one measured now; `save()`: kept (and the cache trimmed).
 * @param {string} root @param {{ dir?: string, engine?: string, filmFile?: string, now?: number }} [o]
 */
export function openShownSizeCache(root, { dir = shownSizeCacheDir(), engine, filmFile, now = Date.now() } = {}) {
  const sig = layoutSignature(root, { ...(engine ? { engine } : {}), ...(filmFile ? { filmFile } : {}) });
  const file = join(dir, `${sig}.json`);
  /** @type {Record<string, unknown[]>} */
  let moments = {};
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    if (kept?.profile === PROFILE && kept.sig === sig && kept.moments && typeof kept.moments === 'object') moments = kept.moments;
  } catch { /* none, or not readable: measured again */ }
  const key = (/** @type {number} */ t) => t.toFixed(4);
  let added = 0;
  return {
    sig, file,
    /** @param {number} t */
    get(t) { const seen = moments[key(t)]; return Array.isArray(seen) && seen.every(okSeen) ? seen : undefined; },
    /** @param {number} t @param {unknown[]} seen */
    put(t, seen) { if (Array.isArray(seen) && seen.every(okSeen)) { moments[key(t)] = seen; added++; } },
    get size() { return Object.keys(moments).length; },
    save() {
      try {
        mkdirSync(dir, { recursive: true });
        if (added) {
          const tmp = `${file}.${process.pid}.tmp`;
          writeFileSync(tmp, JSON.stringify({ profile: PROFILE, sig, moments }));
          renameSync(tmp, file);
        } else if (existsSync(file)) utimesSync(file, now / 1000, now / 1000);   // used: kept longer
        sweep(dir, now);
      } catch { /* not kept: measured again next time */ }
    },
  };
}
/** what a moment saw: each video's address path and its box @param {unknown} v */
const okSeen = (v) => Boolean(v) && typeof v === 'object' && typeof (/** @type {any} */ (v).path) === 'string'
  && Number.isFinite(/** @type {any} */ (v).w) && Number.isFinite(/** @type {any} */ (v).h);

/** None unused for KEEP_DAYS; then the least recently used past KEEP_FILES or KEEP_BYTES. @param {string} dir @param {number} now */
export function sweep(dir, now = Date.now()) {
  let entries;
  try { entries = readdirSync(dir).filter((n) => n.endsWith('.json')).map((n) => { const p = join(dir, n), st = statSync(p); return { p, at: st.mtimeMs, bytes: st.size }; }); } catch { return; }
  entries.sort((a, b) => b.at - a.at);
  let bytes = 0;
  entries.forEach((e, i) => {
    bytes += e.bytes;
    if (now - e.at > KEEP_DAYS * 86_400_000 || i >= KEEP_FILES || bytes > KEEP_BYTES) { try { rmSync(e.p, { force: true }); } catch { /* next time */ } }
  });
}
