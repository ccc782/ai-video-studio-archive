// @ts-check
/**
 * ADuDir: sound effects a page declares for its own moments (SPEC §2.2), in `window.film.sfx`:
 *
 *   window.film.sfx = [
 *     { at: 1.20, id: 'adudir-stamp-slam-heavy', gain: -3, label: '盖章' },     // a sound of ADu Director's library
 *     { at: 2.05, src: 'sfx/paper.wav', gain: -9, pan: -0.4 },                  // a file beside the page
 *   ];
 *
 * `at` is in the page's own seconds (what its frame(t) is given). The film's timeline places each where the page's clip
 * plays that moment: moved, trimmed or sped up with the clip, gone with it, silent where the clip's trim cuts it out or
 * its track is muted. Nothing is written into composition.html: the declaration stays the page's.
 *
 * A library sound is served beside any film as `__film/sfx/<id>` (host.mjs, from the library in adudir-sfx-library.mjs);
 * mixes read it from the library (shared.mjs fileOf).
 *
 * Pure: runs in the film's page (timeline.mjs) as well as in Node.
 */
import { rampUnshare } from './adudir-speed-ramp.mjs';

export const MAX_PAGE_SFX = 200;
/** The address beside a film where library sounds are served. */
export const LIBRARY_SFX_DIR = '__film/sfx/';
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,149}$/;

/**
 * `dur`: the sound's length in seconds, once the film has read it (timeline.mjs).
 * @typedef {{ at: number, id?: string, src?: string, gain: number, pan: number, label?: string, dur?: number }} PageSfx
 */

/**
 * A page's declaration as it can be used, and what was left out of it and why (an editor reports these; the others
 * stand). Anything but an array is no declaration.
 * @param {unknown} raw @returns {{ sfx: PageSfx[], problems: string[] }}
 */
export function readPageSfx(raw) {
  /** @type {PageSfx[]} */
  const sfx = [];
  /** @type {string[]} */
  const problems = [];
  if (raw === undefined || raw === null) return { sfx, problems };
  if (!Array.isArray(raw)) return { sfx, problems: ['film.sfx is a list: [{ at, id | src, gain, pan, label }]'] };
  raw.slice(0, MAX_PAGE_SFX).forEach((e, i) => {
    const where = `film.sfx[${i}]`;
    if (!e || typeof e !== 'object') { problems.push(`${where}: an entry is { at, id | src, … }`); return; }
    const o = /** @type {Record<string, unknown>} */ (e);
    const at = Number(o.at);
    if (!Number.isFinite(at) || at < 0) { problems.push(`${where}.at: seconds in the page, 0 or more`); return; }
    const id = typeof o.id === 'string' ? o.id.trim() : '';
    const src = typeof o.src === 'string' ? o.src.trim() : '';
    if (Boolean(id) === Boolean(src)) { problems.push(`${where}: one of id (a library sound) or src (a file beside the page)`); return; }
    if (id && !ID_RE.test(id)) { problems.push(`${where}.id: a library id, e.g. sk-whoosh-fast-hard`); return; }
    if (src && (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith('/') || src.includes('\\') || src.includes('\0'))) {
      problems.push(`${where}.src: a file of the film, relative to the page`); return;
    }
    const gain = o.gain === undefined ? 0 : Number(o.gain);
    if (!Number.isFinite(gain) || gain < -60 || gain > 12) { problems.push(`${where}.gain: dB from -60 to 12`); return; }
    const pan = o.pan === undefined ? 0 : Number(o.pan);
    if (!Number.isFinite(pan) || pan < -1 || pan > 1) { problems.push(`${where}.pan: from -1 (left) to 1 (right)`); return; }
    const label = typeof o.label === 'string' && o.label.trim() ? o.label.trim().slice(0, 60) : undefined;
    sfx.push({ at: Math.round(at * 1000) / 1000, ...(id ? { id } : { src }), gain, pan, ...(label ? { label } : {}) });
  });
  if (raw.length > MAX_PAGE_SFX) problems.push(`film.sfx: at most ${MAX_PAGE_SFX}; the rest are left out`);
  return { sfx, problems };
}

/**
 * The film's sounds for one page clip's declared effects. `clip`: where the clip plays its page — `at` on the film,
 * `from`/`to` in the page's seconds (its trim), `speed`, `volume` (0: its track is muted or hidden). `resolve(entry)`
 * gives the address of an entry's file as the film's other sounds are addressed. A moment the trim cuts out is not heard.
 * A clip on a speed curve (`ramp`, its `length` on the film): each moment falls where the curve shows it, so a hit
 * stays on its picture through the slow and the fast; the sound itself plays at its own pace, whole (a sound stretched
 * unevenly is why a curved clip's own sound is not heard, adudir-speed-ramp.mjs; an effect is a moment, not a span).
 * @param {{ id: string, at: number, from: number, to: number | null | undefined, speed: number, volume: number, ramp?: string | null, length?: number }} clip
 * @param {PageSfx[]} sfx @param {(entry: PageSfx) => string} resolve
 */
export function placePageSfx(clip, sfx, resolve) {
  if (!(clip.volume > 0) || !sfx.length) return [];
  const speed = clip.speed > 0 ? clip.speed : 1;
  const out = [];
  for (let i = 0; i < sfx.length; i++) {
    const e = sfx[i];
    if (e.at < clip.from - 1e-6 || (clip.to != null && e.at >= clip.to - 1e-6)) continue;
    const curved = clip.ramp && clip.to != null && clip.to > clip.from && clip.length != null && clip.length > 0;
    const film = curved ? clip.at + rampUnshare(/** @type {any} */ (clip.ramp), (e.at - clip.from) / (/** @type {number} */ (clip.to) - clip.from)) * /** @type {number} */ (clip.length)
      : clip.at + (e.at - clip.from) / speed;
    const at = Math.round(film * 1000) / 1000;
    out.push({
      clip: `${clip.id}#sfx${i}`, fromPage: clip.id, src: resolve(e), at, from: 0, to: e.dur ?? null, volume: clip.volume * 10 ** (e.gain / 20), speed: 1,
      ...(e.pan ? { pan: e.pan } : {}),
      pageSfx: { at: e.at, ...(e.id ? { id: e.id } : { src: e.src }), gain: e.gain, pan: e.pan, ...(e.label ? { label: e.label } : {}) },
    });
  }
  return out;
}

/** The library id an address names (`…/__film/sfx/<id>`), or null. @param {string} path */
export function librarySfxId(path) {
  const m = /(?:^|\/)__film\/sfx\/([^/?#]+)$/.exec(path);
  if (!m) return null;
  let id;
  try { id = decodeURIComponent(m[1]); } catch { return null; }
  return ID_RE.test(id) ? id : null;
}
