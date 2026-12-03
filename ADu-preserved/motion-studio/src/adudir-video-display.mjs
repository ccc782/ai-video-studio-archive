// ADuDir (EP41 cold renders, c5): how big each large video is drawn, so its render copy is made that size (and a key
// frame each frame): a 3340 × 2146 screen recording shown in a third of the frame was decoded whole, from its key frame,
// at every frame of the film (s07b: 150 ms a frame against 40 elsewhere).
//
// Measured in the film as the render draws it: at the start, middle and end of each clip whose page plays such a
// video, every <video> in it, by its box on the screen (through each frame it sits in, scaled as that frame is), the
// largest of those moments; a quarter more is left for what moves and zooms (and blur).

import { existsSync, readFileSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { contentSignature } from './adudir-shot-cache.mjs';
import { TOOL_DIR } from './project-format.mjs';

/** A video as big as this (pixels) or bigger is worth a copy of the size it is shown at. */
export const LARGE_VIDEO = 2.5e6;
/** Room left over what is measured: zooms and blur between the moments looked at. */
export const MARGIN = 1.25;
/** How long measuring the videos' shown sizes may take at most (W0054): laid out only, a moment takes milliseconds. */
export const SHOWN_SIZES_BUDGET_MS = 90_000;

/**
 * The size (device pixels) each video named in `files` is shown at at most, in the film open in `page`, at the moments
 * given; the films's `scale` (device pixels a CSS pixel) counts.
 * @param {import('playwright-core').Page} page @param {(t: number) => Promise<void>} seek @param {number[]} moments
 * @param {number} scale
 * @returns {Promise<Map<string, { w: number, h: number }>>} by the video's address path (/assets/video/a.mov)
 */
export async function shownSizes(page, seek, moments, scale, { budgetMs = SHOWN_SIZES_BUDGET_MS, say = (/** @type {string} */ line) => console.error(line), cache = /** @type {{ get(t: number): any[] | undefined, put(t: number, seen: any[]): void } | null} */ (null) } = {}) {
  /** @type {Map<string, { w: number, h: number }>} */
  const sizes = new Map();
  /* W0054 (Windows 11-17: 「准备工程 · 2%」 for 21 minutes, every moment waiting for a frame): measuring is a convenience
     (copies of the size shown); it never holds an export for minutes. Past its budget, what is measured is kept and the
     rest copied as before, and it is said */
  const until = Date.now() + budgetMs;
  let measured = 0;
  /** what a moment saw, at the scale asked @param {{ path: string, w: number, h: number }[]} seen */
  const note = (seen) => {
    for (const v of seen) {
      const was = sizes.get(v.path);
      const w = v.w * scale, h = v.h * scale;
      if (!was || w * h > was.w * was.h) sizes.set(v.path, { w, h });
    }
  };
  /* B261121-17: the moments measured before for this film as it is (adudir-shown-size-cache.mjs), not measured again —
     only the others are, within the budget */
  const fresh = cache ? moments.filter((t) => { const seen = cache.get(t); if (seen) note(seen); return !seen; }) : moments;
  /* W0017 (Windows 11-16: 「准备工程 · 2%」 for 27 minutes; a September film, 119 clips of two phone HEVC files): the page is
     laid out only while it is measured (timeline.mjs layoutOnly: its videos given their files and a moment for their
     size, never sought nor waited for). A headless browser that cannot decode a video (HEVC on Windows) waited five
     seconds for a frame at each of 319 moments, and each moment that failed was not measured at all */
  await page.evaluate(() => { /** @type {any} */ (window).__filmLayoutOnly = true; }).catch(() => {});
  try {
    for (const t of fresh) {
      if (Date.now() > until) {
        say(`adu-motion render: measuring how big the videos are shown stopped after ${Math.round(budgetMs / 1000)} s (${measured} of ${fresh.length} moments${fresh.length < moments.length ? `, ${moments.length - fresh.length} known from before` : ''}): the rest are copied as before`);
        break;
      }
      measured++;
      /* a moment that could not be drawn is still laid out: measured all the same */
      let drawn = true;
      try { await seek(t); } catch { drawn = false; /* measured as it is */ }
      let seen = null;
      try { seen = await page.evaluate(videosOnScreen); } catch { seen = null; }
      note(seen ?? []);
      /* kept only what was truly read (a moment whose page could not be asked is measured again next time) */
      if (cache && seen && drawn) cache.put(t, seen);
    }
  } finally { await page.evaluate(() => { /** @type {any} */ (window).__filmLayoutOnly = false; }).catch(() => {}); }
  return sizes;
}

/**
 * In a page: every <video> on the screen, in it and in the frames inside it — its address path, its box (CSS pixels of
 * the top page, each frame's scale counted) and the size of the picture it plays (0 before it has one).
 * @returns {{ path: string, w: number, h: number, vw: number, vh: number }[]}
 */
export function videosOnScreen() {
  /** @type {{ path: string, w: number, h: number, vw: number, vh: number }[]} */
  const out = [];
  const walk = (/** @type {Window} */ win, /** @type {number} */ k) => {
    let doc;
    try { doc = win.document; } catch { return; }
    for (const v of doc.querySelectorAll('video')) {
      const r = v.getBoundingClientRect();
      if (!r.width || !r.height || !(v.currentSrc || v.src)) continue;
      try { out.push({ path: decodeURIComponent(new URL(v.currentSrc || v.src, win.location.href).pathname), w: r.width * k, h: r.height * k, vw: v.videoWidth, vh: v.videoHeight }); } catch { /* not ours */ }
    }
    for (const f of doc.querySelectorAll('iframe')) {
      const box = f.getBoundingClientRect();
      const inner = f.clientWidth ? box.width / f.clientWidth : 1;
      if (f.contentWindow) walk(f.contentWindow, k * inner);
    }
  };
  walk(window, 1);
  return out;
}

/* 对比窗口 #42 (用户 11-14: 口播人物头发、边缘有锯齿): a 1080 × 1920 talking head shown 300–470 px wide was scaled down by
   the browser in one step, which frays hair and edges; FFmpeg's lanczos to the same size is smooth. A video shown this
   many times smaller, or more, is given a copy the size it is shown at (lanczos), whatever its size. */
export const SHRINK_FOR_QUALITY = 2;

/** How many times smaller a `srcW` × `srcH` picture is shown in a `shown` box (as it is fitted: the larger side's ratio). */
export function shrinkOf(/** @type {{ w: number, h: number }} */ shown, /** @type {number} */ srcW, /** @type {number} */ srcH) {
  const k = Math.max(shown.w / srcW, shown.h / srcH);
  return k > 0 && Number.isFinite(k) ? 1 / k : 1;
}

/**
 * The copy a render makes of a `srcW` × `srcH` video shown at most `shown` (device pixels), or null for none: a large
 * one's, a key frame each frame (decoded fast: EP41); a smaller one shown SHRINK_FOR_QUALITY times smaller or more, a
 * copy that size for the picture (#42). Both scaled with lanczos.
 * @param {{ w: number, h: number }} shown @param {number} srcW @param {number} srcH
 * @returns {{ w: number, h: number, everyFrame: boolean } | null}
 */
export function copyPlan(shown, srcW, srcH) {
  if (!(srcW > 0 && srcH > 0)) return null;
  const large = srcW * srcH >= LARGE_VIDEO;
  if (!large && shrinkOf(shown, srcW, srcH) < SHRINK_FOR_QUALITY) return null;
  const size = copySize(shown, srcW, srcH);
  return size ? { ...size, everyFrame: large } : null;
}

/**
 * look's line for each video shown SHRINK_FOR_QUALITY times smaller or more (its own picture, not a copy made smaller
 * already), the most it is, and when.
 * @param {Map<string, { shrink: number, t: number, w: number, vw: number }>} worst by the video's address path
 */
export function shrinkLines(worst) {
  return [...worst].filter(([, x]) => x.shrink >= SHRINK_FOR_QUALITY).sort((a, b) => b[1].shrink - a[1].shrink).map(([path, x]) =>
    `${basename(path)} 被缩小了 ${x.shrink.toFixed(1)} 倍（${x.vw} 宽显示成约 ${Math.round(x.w)} 宽，${x.t.toFixed(2)} 秒）：浏览器一次缩这么多，头发和边缘会有锯齿；render 会先按显示尺寸做一份 lanczos 缩小版再画，look 的截图仍是原片直接缩的样子`);
}

/**
 * A video's picture as it is shown: its coded width and height, turned by its rotation (a phone held upright records
 * a landscape picture and a -90° display matrix). FFmpeg turns the frames before any filter, so a copy is sized by
 * this, not by the coded size: a portrait iPhone clip put in by 替换素材 (its 3840 × 2160 coded, -90°) was scaled to a
 * landscape 2844 × 1600 after FFmpeg had turned it upright — squashed flat in the export (c5/用户 11-12, 01:12).
 * @param {{ width?: number, height?: number, side_data_list?: { rotation?: number }[], tags?: { rotate?: string } }} stream
 */
export function shownDimensions(stream) {
  const w = Number(stream?.width), h = Number(stream?.height);
  const turn = Number(stream?.side_data_list?.find((d) => d && d.rotation != null)?.rotation ?? stream?.tags?.rotate ?? 0);
  const quarter = Math.abs(Math.round(turn / 90)) % 2 === 1;
  return quarter ? { w: h, h: w } : { w, h };
}

/**
 * The size a copy of a `src` × `srcH` video shown at most `shown` is made at: a quarter more, sides even, never larger
 * than the video; null when that is not much smaller (under a fifth less on each side: as it is).
 * @param {{ w: number, h: number }} shown @param {number} srcW @param {number} srcH
 */
export function copySize(shown, srcW, srcH) {
  const k = Math.min(1, Math.max((shown.w * MARGIN) / srcW, (shown.h * MARGIN) / srcH));
  if (k > 0.8) return null;
  const even = (/** @type {number} */ side) => Math.max(2, Math.round(side / 2) * 2);
  return { w: even(srcW * k), h: even(srcH * k) };
}

/* ADuDir (EP41, c5: preview): the copies made the size a video is shown at, listed in the project's seek cache by the
   video's content (contentSignature: its size, its first and last megabyte), so Studio's preview plays a page's large
   video from the copy a render made (a page that seeks its video each frame, s07b: from the 3340 × 2146 file, or from
   its 720p proxy with a key frame each half second, the preview showed 0 and 48 of 60 frames a second; from this copy, 59) */
const INDEX = 'shown-2.json';

/** @param {string} seekDir @returns {Record<string, { copy: string, w: number, h: number, at: number }>} */
function readIndex(seekDir, name = INDEX) {
  try { const all = JSON.parse(readFileSync(join(seekDir, name), 'utf8')); return all && typeof all === 'object' ? all : {}; } catch { return {}; }
}

/**
 * A copy made the size `source` is shown at, kept in `seekDir`: listed by the source's content (the newest 200).
 * @param {string} seekDir @param {string} source @param {string} copy @param {{ w: number, h: number }} shown
 */
export function listShownCopy(seekDir, source, copy, shown) {
  const sig = contentSignature(source);
  if (!sig) return;
  const all = readIndex(seekDir);
  delete all[sig];
  all[sig] = { copy: basename(copy), w: Math.round(shown.w), h: Math.round(shown.h), at: Date.now() };
  const kept = Object.entries(all).slice(-200);
  const part = join(seekDir, `${INDEX}.${process.pid}.part`);
  try { writeFileSync(part, JSON.stringify(Object.fromEntries(kept))); renameSync(part, join(seekDir, INDEX)); } catch { rmSync(part, { force: true }); }
}

/** @type {Map<string, { stamp: string, sig: string }>} */
const signatures = new Map();
/** @type {Map<string, { mtime: number, all: ReturnType<typeof readIndex> }>} */
const indexes = new Map();

/**
 * The copy of `file` made the size it is shown at, kept in `root`'s seek cache, when there is one and it is whole (its
 * proof there); else null. The video's content is read once per version of the file (its first and last megabyte).
 * @param {string} root the project @param {string} file
 */
export function shownCopyOf(root, file) {
  const seekDir = join(root, TOOL_DIR, 'cache', 'seek');
  let mtime;
  try { mtime = statSync(join(seekDir, INDEX)).mtimeMs; } catch { return null; }
  let index = indexes.get(seekDir);
  if (!index || index.mtime !== mtime) { index = { mtime, all: readIndex(seekDir) }; indexes.set(seekDir, index); }
  let real, stamp;
  try { real = realpathSync.native(file); const st = statSync(real, { bigint: true }); stamp = `${st.size}:${st.mtimeNs}:${st.ino}`; } catch { return null; }
  let known = signatures.get(real);
  if (!known || known.stamp !== stamp) { known = { stamp, sig: contentSignature(real) }; signatures.set(real, known); }
  const entry = known.sig ? index.all[known.sig] : null;
  if (!entry || basename(entry.copy) !== entry.copy) return null;
  const copy = join(seekDir, entry.copy);
  return existsSync(copy) && existsSync(`${copy}.proof.json`) ? copy : null;
}

/* c5 11-12 P2: the full-size copies a render makes (seekable.mjs: an open-GOP HEVC's in closed GOPs, a slow-seeking
   one's, one the browser cannot decode), listed the same way, so the preview scrubs and steps on the frame it is asked
   for: an iPhone HEVC's three leading frames before each key frame were shown as the key frame, and cut points were set
   a frame or three off. The same copy the render uses, in the project's seek cache; nothing kept twice. */
const CLOSED_INDEX = 'closed-2.json';

/** A full-size copy of `source` made in `seekDir`, listed by the source's content (the newest 200). @param {string} seekDir @param {string} source @param {string} copy */
export function listClosedCopy(seekDir, source, copy) {
  const sig = contentSignature(source);
  if (!sig) return;
  const all = readIndex(seekDir, CLOSED_INDEX);
  delete all[sig];
  all[sig] = { copy: basename(copy), at: Date.now() };
  const kept = Object.entries(all).slice(-200);
  const part = join(seekDir, `${CLOSED_INDEX}.${process.pid}.part`);
  try { writeFileSync(part, JSON.stringify(Object.fromEntries(kept))); renameSync(part, join(seekDir, CLOSED_INDEX)); } catch { rmSync(part, { force: true }); }
}

/** @type {Map<string, { mtime: number, all: ReturnType<typeof readIndex> }>} */
const closedIndexes = new Map();
/** When each copy was last said to be used (at most once an hour each), for the cache sweep's least-recently-used order. @type {Map<string, number>} */
const usedAt = new Map();

/**
 * The full-size copy of `file` kept in `root`'s seek cache (listClosedCopy), when there is one and it is whole; else
 * null. Read cheaply (the file's first and last megabyte, once per version of it). A copy handed out is marked used
 * (its time, and its proof's), so a project's cache, swept oldest first past its size, keeps the ones in use.
 * @param {string} root the project @param {string} file
 */
export function closedCopyOf(root, file) {
  const seekDir = join(root, TOOL_DIR, 'cache', 'seek');
  let mtime;
  try { mtime = statSync(join(seekDir, CLOSED_INDEX)).mtimeMs; } catch { return null; }
  let index = closedIndexes.get(seekDir);
  if (!index || index.mtime !== mtime) { index = { mtime, all: readIndex(seekDir, CLOSED_INDEX) }; closedIndexes.set(seekDir, index); }
  let real, stamp;
  try { real = realpathSync.native(file); const st = statSync(real, { bigint: true }); stamp = `${st.size}:${st.mtimeNs}:${st.ino}`; } catch { return null; }
  let known = signatures.get(real);
  if (!known || known.stamp !== stamp) { known = { stamp, sig: contentSignature(real) }; signatures.set(real, known); }
  const entry = known.sig ? index.all[known.sig] : null;
  if (!entry || typeof entry.copy !== 'string' || basename(entry.copy) !== entry.copy) return null;
  const copy = join(seekDir, entry.copy);
  if (!existsSync(copy) || !existsSync(`${copy}.proof.json`)) return null;
  const now = Date.now();
  if (now - (usedAt.get(copy) ?? 0) > 3600_000) {
    usedAt.set(copy, now);
    /* the access time only: the copy's own bytes and its proof stay what they are */
    try { const t = new Date(now); for (const f of [copy, `${copy}.proof.json`]) utimesSync(f, t, statSync(f).mtime); } catch { /* as it was */ }
  }
  return copy;
}
