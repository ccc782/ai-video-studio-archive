// @ts-check
/**
 * Media kept elsewhere (a NAS, another disk), linked into a project rather than copied: a link in its assets/ folder
 * that points at the file or folder, so the film names it by a project path like any other.
 *
 * A link out of a project is followed only to a place the person linked on this computer, kept in Studio's home
 * (`links.json`): a project from elsewhere (a download, a zip) can carry a link to any of the person's files, and the
 * pages in it are code that could read what it reaches. Only reading goes through a link; nothing is written there.
 */
import { mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';

/** Studio's home: ADUDIR_MOTION_HOME, else ~/.adudir-motion (studio/server/projects.mjs studioHome). */
const home = () => process.env.ADUDIR_MOTION_HOME || join(homedir(), '.adudir-motion');
const file = () => join(home(), 'links.json');

/** @type {{ at: string, mtime: number, places: string[] } | null} */
let kept = null;

/** The places the person linked, as real paths. */
export function linkedPlaces() {
  const at = file();
  let mtime = -1;
  try { mtime = statSync(at).mtimeMs; } catch { /* none yet */ }
  if (kept && kept.at === at && kept.mtime === mtime) return kept.places;
  /** @type {string[]} */
  let places = [];
  try {
    const raw = JSON.parse(readFileSync(at, 'utf8'));
    places = Array.isArray(raw?.places) ? raw.places.filter((/** @type {unknown} */ p) => typeof p === 'string' && isAbsolute(p)) : [];
  } catch { /* none, or unreadable: none */ }
  kept = { at, mtime, places };
  return places;
}

/**
 * Remember places the person linked (files or folders, followed to where they really are). ADuDir: `home` is Studio's
 * home when the caller is not Studio (the desktop app writing a VLOG's project: it has no ADUDIR_MOTION_HOME of its own).
 * @param {string[]} paths @param {{ home?: string }} [opts]
 */
export function addLinkedPlaces(paths, opts = {}) {
  if (opts.home && opts.home !== home()) {
    const at = join(opts.home, 'links.json');
    /** @type {string[]} */
    let known = [];
    try { const raw = JSON.parse(readFileSync(at, 'utf8')); known = Array.isArray(raw?.places) ? raw.places.filter((/** @type {unknown} */ p) => typeof p === 'string' && isAbsolute(p)) : []; } catch { /* none yet */ }
    const places = new Set(known);
    for (const path of paths) { try { places.add(realpathSync.native(path)); } catch { /* gone meanwhile */ } }
    mkdirSync(dirname(at), { recursive: true });
    const tmp = `${at}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify({ places: [...places].sort() }, null, 2)}\n`, { mode: 0o600 });
    renameSync(tmp, at);
    return;
  }
  const places = new Set(linkedPlaces());
  for (const path of paths) {
    try { places.add(realpathSync.native(path)); } catch { /* gone meanwhile: nothing to allow */ }
  }
  const at = file();
  mkdirSync(dirname(at), { recursive: true });
  const tmp = `${at}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ places: [...places].sort() }, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, at);
  kept = null;
}

/**
 * ADuDir: whether `real` is inside a place the person linked on this computer, as kept in `home` (Studio's home; the
 * desktop app's main process has none of its own). Reopening a saved project relinks footage only into such places.
 * @param {string} real @param {string} homeDir
 */
export function linkAllowedIn(real, homeDir) {
  /** @type {string[]} */
  let places = [];
  try {
    const raw = JSON.parse(readFileSync(join(homeDir, 'links.json'), 'utf8'));
    places = Array.isArray(raw?.places) ? raw.places.filter((/** @type {unknown} */ p) => typeof p === 'string' && isAbsolute(p)) : [];
  } catch { /* none */ }
  return places.some((place) => {
    const back = relative(place, real);
    return !back || (back.split(sep)[0] !== '..' && !isAbsolute(back));
  });
}

/** Whether `real` (a real path) is a place the person linked, or inside one. @param {string} real */
export function linkAllowed(real) {
  return linkedPlaces().some((place) => {
    const back = relative(place, real);
    return !back || (back.split(sep)[0] !== '..' && !isAbsolute(back));
  });
}

/**
 * Whether a project path that leads out of the project may be read: it is in the project's assets/ folder, and where
 * it really leads is a place the person linked. `abs` is the path as written; the project is `root`.
 * @param {string} root @param {string} abs @param {string} [linkedHome]
 */
export function readableLink(root, abs, linkedHome) {
  const back = relative(root, abs);
  if (back.split(sep)[0] !== 'assets' || back.startsWith('..') || isAbsolute(back)) return false;
  try {
    const real = realpathSync.native(abs);
    return linkedHome === undefined ? linkAllowed(real) : linkAllowedIn(real, linkedHome);
  } catch { return false; }
}
