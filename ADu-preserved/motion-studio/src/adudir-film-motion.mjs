// @ts-check
// ADuDir (总指挥 11-21, 用户：内置助手做的片子动效太少): the film's motion tier, `adudir.film-motion/1`.
//
// The person picks how much motion a film made by the built-in assistant carries: standard (the default) or ultra
// (「动效更多、可能更耗资源」). The app passes only the tier's name (env ADUDIR_FILM_MOTION, set by the main process for the
// deep production); what each tier asks of a film lives here, once, and goes out with the engine (a hot update moves it).
// Without a tier (an outside assistant, the command line) the film is held to the skill's limits as before.
//
// What a tier asks is measured on the film as rendered (look --checks): the share of still seconds, the lines said over a
// still picture, and the cuts a minute. Picture quality is never traded for it: the readability, subtitle and face checks
// stay as they are, whatever the tier.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const FILM_MOTION_PROFILE = 'adudir.film-motion/1';
export const FILM_MOTION_TIERS = Object.freeze(/** @type {const} */ (['standard', 'ultra']));

/** @typedef {'standard' | 'ultra'} FilmMotionTier */

/**
 * Each tier's limits on the rendered film. `still`: the most of the judged seconds that may be still; `dead`: the most of
 * the subtitle lines that may be said over a still picture; `cutsPerMinute`: the fewest cuts of the main picture a minute.
 * `label` is what look prints.
 */
export const FILM_MOTION = Object.freeze({
  standard: Object.freeze({ label: '标准动效', still: 0.2, dead: 0.1, cutsPerMinute: 2.1 }),
  ultra: Object.freeze({ label: 'Ultra 动效', still: 0.03, dead: 0, cutsPerMinute: 7 }),
});

/**
 * The tier asked for: env ADUDIR_FILM_MOTION, standard or ultra; anything else (or none) is no tier.
 * @param {Record<string, string | undefined>} [env] @returns {FilmMotionTier | null}
 */
export function filmMotionTier(env = process.env) {
  const v = String(env.ADUDIR_FILM_MOTION ?? '').trim().toLowerCase();
  return v === 'standard' || v === 'ultra' ? v : null;
}

/**
 * Cuts of the main picture in the film's steps (a step at least `cut` grey levels: one cut however many steps it takes).
 * @param {number[]} steps frame-to-frame differences, NaN where not judged @param {number} cut
 */
export function cutsIn(steps, cut) {
  let cuts = 0, inCut = false;
  for (const s of steps) {
    const now = Number.isFinite(s) && s >= cut;
    if (now && !inCut) cuts++;
    inCut = now;
  }
  return cuts;
}

/* 总指挥 11-22（动效评测通过，接线）: the tier a project was made with, kept in the project (.adudir-motion/settings.json
   `filmMotion`, beside an older Studio's `fps`) so it goes with the project, packed and opened again. None kept: a project
   from before the tiers — no tier (held as before). The app writes it for a new project (its default) and when the person
   changes it; 阿杜 with set_film_motion. */
const settingsFile = (/** @type {string} */ root) => join(root, '.adudir-motion', 'settings.json');

/** @param {string} root @returns {FilmMotionTier | null} */
export function projectFilmMotion(root) {
  try {
    const v = JSON.parse(readFileSync(settingsFile(root), 'utf8'))?.filmMotion;
    return v === 'standard' || v === 'ultra' ? v : null;
  } catch { return null; }
}

/** Keep `tier` for the project (the other settings kept as they are). @param {string} root @param {FilmMotionTier} tier */
export function setProjectFilmMotion(root, tier) {
  if (tier !== 'standard' && tier !== 'ultra') throw new Error(`no such film motion tier: ${tier}`);
  const file = settingsFile(root);
  /** @type {Record<string, unknown>} */
  let kept = {};
  try { const v = JSON.parse(readFileSync(file, 'utf8')); if (v && typeof v === 'object' && !Array.isArray(v)) kept = v; } catch { /* none yet */ }
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify({ ...kept, filmMotion: tier }, null, 2)}\n`);
  renameSync(temporary, file);
}
