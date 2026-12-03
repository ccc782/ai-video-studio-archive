// ADuDir (EP41 R8, motion blur): several of a frame's moments drawn at once, one over the other, and averaged by the
// browser's compositor. A blurred render drew 8 moments a frame, each captured as its own picture (encoded, sent, and
// decoded again by ffmpeg to be averaged): the browser and ffmpeg spent nearly all the time on the 8 pictures, not on
// drawing. Here one page holds `n` copies of the film, copy i drawn at the frame's moment k + i·(samples/n) and shown
// at opacity 1/(i+1) over those under it, so what is on screen is the average of the n moments: a frame of 8 moments
// is 8/n captures, averaged by ffmpeg as before. The picture is the same to within the compositor's rounding (about
// 50 dB PSNR against 8 single captures, as close as two renders of the same film are to each other).
//
// Not for a transparent render (copies over copies at an opacity are not an average of their alpha), and not where heavy
// footage plays (HEAVY_FOOTAGE): each copy decodes its own videos, so three screen recordings at once drew 4 decodes a
// frame where one did (a third slower).
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FILM_FILE, kindOf, readFilmFile } from './film-doc.mjs';

/* a <video>, one made by script (createElement('video'), a helper's h('video', …)), or a video file named in a string */
const VIDEO_IN_PAGE = /<video\b|\(\s*['"`]video['"`]\s*[,)]/i;
const VIDEO_FILES = /["'`]([^"'`\s]+\.(?:mp4|mov|m4v|webm|mkv))(?:[?#][^"'`]*)?["'`]/gi;
const FRAMES_IN_PAGE = /<iframe\b[^>]*\bsrc\s*=\s*["']([^"'#?]+)/gi;

/**
 * Footage heavier than this (the pixels of every video playing at once: about one 4K video) is drawn a moment a
 * capture: each copy of a stacked page decodes its own videos. EP41, 3 browsers: one 1080 × 1920 video in a window
 * (2 MP) drew twice as fast stacked; three 3340 × 2146 screen recordings at once (20 MP), a third slower.
 */
export const HEAVY_FOOTAGE = 8e6;

/** @type {Map<string, number>} */
const sizes = new Map();
/** A video file's picture in pixels (ffprobe), Infinity when it cannot be read. @param {string} file */
function videoPixels(file) {
  if (!sizes.has(file)) {
    const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8', windowsHide: true, timeout: 10_000 });
    const [w, h] = String(r.stdout ?? '').trim().split(',').map(Number);
    sizes.set(file, w > 0 && h > 0 ? w * h : Infinity);
  }
  return /** @type {number} */ (sizes.get(file));
}

/**
 * The footage a page (or a page it frames, two deep) plays: the pixels of every video file it names, Infinity for a
 * video whose file it does not name (made by its script) or one that cannot be read; 0 for a page without video.
 * @param {string} file @param {number} [depth]
 */
export function pageFootage(file, depth = 2) {
  let html;
  try { html = readFileSync(file, 'utf8'); } catch { return Infinity; }
  const named = [...new Set([...html.matchAll(VIDEO_FILES)].map((m) => m[1]).filter((src) => !/^[a-z]+:/i.test(src)))];
  let pixels = named.reduce((sum, src) => sum + videoPixels(join(dirname(file), decodeURIComponent(src))), 0);
  if (!named.length && VIDEO_IN_PAGE.test(html)) pixels = Infinity;
  if (depth > 0) for (const [, src] of html.matchAll(FRAMES_IN_PAGE)) {
    if (/^[a-z]+:/i.test(src)) continue;
    pixels += pageFootage(join(dirname(file), decodeURIComponent(src)), depth - 1);
  }
  return pixels;
}

/**
 * The stretches of film time [from, to) where footage plays, and its pixels: a video clip, or a page clip whose page
 * has video. A clip whose place or length is not written covers the whole film; one hidden plays none.
 * @param {{ tracks?: { hidden?: boolean, clips: any[] }[] } | null} doc
 * @param {(src: string) => string} fileOf
 * @returns {[number, number, number][]}
 */
export function videoSpans(doc, fileOf) {
  /** @type {[number, number, number][]} */
  const spans = [];
  for (const track of doc?.tracks ?? []) {
    if (track.hidden) continue;
    for (const clip of track.clips) {
      if (clip.hidden) continue;
      const kind = kindOf(clip);
      let pixels = 0;
      try { pixels = kind === 'video' ? videoPixels(fileOf(clip.src)) : kind === 'page' ? pageFootage(fileOf(clip.src)) : 0; } catch { pixels = Infinity; }
      if (!pixels) continue;
      if (typeof clip.at !== 'number') { spans.push([-Infinity, Infinity, pixels]); continue; }
      const t = clip.time, speed = Number(clip.speed) > 0 ? Number(clip.speed) : 1;
      const length = Array.isArray(t) && t.length === 2 && t.every(Number.isFinite) ? (t[1] - t[0]) / speed : Infinity;
      spans.push([clip.at, clip.at + length, pixels]);
    }
  }
  return spans;
}

/**
 * Where footage plays in what a render draws (`entry`, served from `root`): a film's clips; a page that holds a film
 * (the subtitles' burn page: `<meta name="film-inside">`), that film's; any other page, throughout, as much as it has.
 * @param {string} root @param {string} entry @param {(entry: string, src: string) => string} fileOf
 * @returns {[number, number, number][]}
 */
export function footageOf(root, entry, fileOf) {
  try {
    const file = join(root, decodeURI(entry));
    const html = readFileSync(file, 'utf8');
    const film = entry === FILM_FILE || entry.endsWith(`/${FILM_FILE}`) ? entry
      : /<meta\s+name="film-inside"\s+content="([^"]+)"/i.exec(html)?.[1]?.replace(/^\//, '');
    if (film) {
      const doc = readFilmFile(film === entry ? html : readFileSync(join(root, decodeURI(film)), 'utf8')).doc;
      return videoSpans(doc, (src) => fileOf(film, src));
    }
    const pixels = pageFootage(file);
    return pixels ? [[-Infinity, Infinity, pixels]] : [];
  } catch { return [[-Infinity, Infinity, Infinity]]; }
}

/** The pixels of the footage playing at most at once in [from, to) (a frame either side: a blurred frame reaches half a
 * frame out), counted as the clips overlapping it. */
export const footageIn = (/** @type {[number, number, number][]} */ spans, /** @type {number} */ from, /** @type {number} */ to, /** @type {number} */ frame) =>
  spans.filter(([a, b]) => a < to + frame && b > from - frame).reduce((sum, [, , px]) => sum + px, 0);

/** The largest copies per page that divide `samples`, at most `most`; 1 (no stacking) for a sharp or transparent render. */
export function stackFor(samples, { alpha = false, most = 4 } = {}) {
  if (alpha || !(samples > 1)) return 1;
  for (let n = Math.min(most, samples); n > 1; n--) if (samples % n === 0) return n;
  return 1;
}

/** How far apart in seconds the copies are drawn: `samples / n` of the frame's moments, each `shutter / samples` frames. */
export const stackStep = (samples, n, shutter, frameSeconds) => frameSeconds * shutter * (samples / n) / samples;

/**
 * The page (served at `__film/stack.html?n=&src=`), after the host's script. `window.film` is the film's own (its
 * size, duration and sounds, from the first copy); `film.step` is set by the render; frame(t) draws copy i at
 * t + i·step (inside the film), and waits for the videos each copy moved, as a host waits for a page's own.
 */
export const STACK_PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#000}iframe{position:absolute;left:0;top:0;width:100%;height:100%;border:0}</style></head><body><script>
(() => {
  const q = new URLSearchParams(location.search), n = Math.max(1, Math.min(8, Number(q.get('n')) || 1)), src = q.get('src') || '/composition.html';
  const copies = [];
  for (let i = 0; i < n; i++) { const f = document.createElement('iframe'); f.src = src; f.style.opacity = String(1 / (i + 1)); document.body.append(f); copies.push(f); }
  const filmOf = async (f) => { while (!(f.contentWindow && f.contentWindow.film && typeof f.contentWindow.film.frame === 'function')) await new Promise((r) => setTimeout(r, 50)); return f.contentWindow; };
  const film = { step: 0 };
  film.ready = (async () => {
    const wins = await Promise.all(copies.map(filmOf));
    await Promise.all(wins.map((w) => (typeof w.film.ready === 'function' ? w.film.ready() : w.film.ready)));
    const a = wins[0].film;
    film.duration = a.duration;
    if (a.width != null || a.height != null) { film.width = a.width; film.height = a.height; }
  })();
  const shown = (w) => Promise.all([...w.document.querySelectorAll('video')].map((v) => (v.seeking || v.readyState < 2) && v.networkState !== v.NETWORK_EMPTY
    ? new Promise((r) => {
      const drawn = () => { if (typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(() => r()); w.requestAnimationFrame(() => w.requestAnimationFrame(() => r())); setTimeout(r, 1000); };
      v.addEventListener('seeked', drawn, { once: true }); v.addEventListener('loadeddata', drawn, { once: true }); setTimeout(r, 3000);
    })
    : null));
  film.frame = (t) => Promise.all(copies.map(async (f, i) => {
    const w = f.contentWindow, at = Math.min(Math.max(0, t + i * film.step), film.duration != null ? film.duration - 1e-4 : Infinity);
    if (w.filmHost) w.filmHost.exposure = window.filmHost ? window.filmHost.exposure : null;
    if (w.filmHost && w.filmHost.time) w.filmHost.time(at);
    await w.film.frame(at);
    if (w.filmHost && w.filmHost.settle) w.filmHost.settle(at);
    await shown(w);
  }));
  window.film = film;
  window.__filmSounds = () => (copies[0].contentWindow.__filmSounds ? copies[0].contentWindow.__filmSounds() : []);
})();
</script></body></html>`;
