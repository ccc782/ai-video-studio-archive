// @ts-check
/**
 * ADuDir: the frame rate a film is made at, when nobody names one (`--fps`, an export's own).
 *
 * composition.html may say it (`<meta name="film-fps" content="60">`, film-doc.mjs): that rate. `auto` (a project made
 * since this was added) is as its footage is: every video at one common rate (24, 25, 30, 50, 60; 23.976 is 24, 29.97
 * 30, 59.94 60), that one; videos at several, the highest of them; no video, 30. Saying nothing (a film from before) is
 * 30, as it always was.
 */
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILM_FILE, clipKind, readFilmFile } from './film-doc.mjs';
import { fileOf, locate } from './shared.mjs';

export const DEFAULT_FPS = 30;
/** The rates `auto` chooses among. */
export const COMMON_FPS = Object.freeze([24, 25, 30, 50, 60]);

/** A footage rate as the common rate nearest it (120 fps footage is a 60 fps film's). @param {number} rate */
export function commonFps(rate) {
  if (!(rate > 0)) return null;
  return COMMON_FPS.reduce((best, r) => (Math.abs(r - rate) < Math.abs(best - rate) ? r : best), COMMON_FPS[0]);
}

/** The rate an older Studio kept for a project (.adudir-motion/settings.json `fps`), or null. @param {string} root */
export function legacyFps(root) {
  try {
    const fps = Number(JSON.parse(readFileSync(join(root, '.adudir-motion', 'settings.json'), 'utf8'))?.fps);
    return fps >= 1 && fps <= 240 ? fps : null;
  } catch { return null; }
}

/** `auto` over these footage rates. @param {number[]} rates */
export function autoFps(rates) {
  const common = rates.map(commonFps).filter((r) => r != null);
  return common.length ? Math.max(.../** @type {number[]} */ (common)) : DEFAULT_FPS;
}

/** A video's frame rate (ffprobe's average, else its nominal), or null. @param {string} file */
export function videoFps(file) {
  return new Promise((done) => {
    execFile('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=avg_frame_rate,r_frame_rate', '-of', 'json', file],
      { timeout: 15_000, windowsHide: true }, (error, out) => {
        if (error) return done(null);
        try {
          const s = JSON.parse(out).streams?.[0];
          const rate = [s?.avg_frame_rate, s?.r_frame_rate].map((v) => String(v ?? '').split('/').map(Number))
            .map(([n, d]) => (n > 0 && d > 0 ? n / d : 0)).find((v) => v > 0 && v < 1000);
          done(rate ?? null);
        } catch { done(null); }
      });
  });
}

/**
 * The rate a film is made at: its own, `auto` worked out from its videos, else 30. `doc` is the film as read
 * (film-doc.mjs), `root`/`entry` where its files are.
 * @param {{ fps?: number | 'auto', tracks: { clips: { src: string }[] }[] }} doc @param {string} root @param {string} [entry]
 */
export async function filmFps(doc, root, entry = FILM_FILE) {
  if (typeof doc.fps === 'number') return doc.fps;
  if (doc.fps !== 'auto') return DEFAULT_FPS;
  const files = new Set();
  for (const t of doc.tracks) for (const c of t.clips) {
    if (clipKind(c.src) !== 'video') continue;
    try { const f = fileOf(root, entry, c.src.split('#')[0]); if (existsSync(f)) files.add(f); } catch { /* not the film's */ }
  }
  const rates = (await Promise.all([...files].slice(0, 64).map(videoFps))).filter((r) => r != null);
  return autoFps(/** @type {number[]} */ (rates));
}

/**
 * The rate for a render or a check of `target` (a project, its composition.html, or a page) when none is named: the
 * film's own, else 30 (a page on its own has none).
 * @param {string} [target]
 */
export async function defaultFps(target = '.') {
  try {
    const { root, entry, isFilm, dir } = locate(target);
    if (!isFilm) return DEFAULT_FPS;
    const read = readFilmFile(readFileSync(join(dir, FILM_FILE), 'utf8'));
    if (!read.doc) return DEFAULT_FPS;
    /* a film from before that says none: the rate an older Studio kept for it (.adudir-motion/settings.json), if any */
    if (read.doc.fps === undefined) return legacyFps(root) ?? DEFAULT_FPS;
    return await filmFps(read.doc, root, decodeURI(entry));
  } catch { return DEFAULT_FPS; }
}

/** What a film says of its rate, for a person: "60 fps", "auto (60 fps from its footage)", "30 fps (not set)". */
export async function describeFps(/** @type {{ fps?: number | 'auto', tracks: { clips: { src: string }[] }[] }} */ doc, /** @type {string} */ root) {
  if (doc.fps === undefined) {
    const legacy = legacyFps(root);
    return legacy != null ? `${legacy} fps (the editor's setting)` : `${DEFAULT_FPS} fps (not set)`;
  }
  const fps = await filmFps(doc, root);
  return doc.fps === 'auto' ? `auto (${fps} fps from its footage)` : `${fps} fps`;
}

/** `describeFps` for a target `look` checks, '' for a page on its own (it has no rate of its own). @param {string} [target] */
export async function fpsSaidFor(target = '.') {
  try {
    const { root, isFilm, dir } = locate(target);
    if (!isFilm) return '';
    const read = readFilmFile(readFileSync(join(dir, FILM_FILE), 'utf8'));
    return read.doc ? await describeFps(read.doc, root) : '';
  } catch { return ''; }
}
