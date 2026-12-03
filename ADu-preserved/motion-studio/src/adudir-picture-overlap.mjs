// ADuDir EP41 (c5 11-09; a4 report §2.3 「撞版检查只量画布自己的像素」): the overlap check measured on the picture as
// composited, the frame render draws, not only on the pages' DOM. The words a page writes as text are found in its DOM
// (adudir-subtitle-overlap.mjs); what the DOM cannot say is found here, in the pixels, with the Vision framework every Mac
// has (adudir-vision.mjs, nothing sent anywhere): words painted on a canvas, burned into a video or a picture, a face (a
// person's window) under the subtitle line or under words, and words drawn too near the frame's edge (the rules' safe frame).
// Only on macOS; elsewhere it says it did not run.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPictures, visionAvailable } from './adudir-vision.mjs';

/** Seconds between pictures read while a subtitle line is up (each line read at least once). */
export const PIXEL_STEP = 1;
/** As the DOM check: a margin round the line, and overlaps too small to count. */
const PAD = 4, MIN_SIDE = 3, MIN_AREA = 40;
/** A face counts as covered when this share of it is under the line or under words (or half the words lie on it). */
const FACE_SHARE = 0.15;
/** Words that stand out less than this (boxContrast, 0–255) are faint: read by Vision, seen by nobody (a dark layer over them). */
export const FAINT = 48;
/** Words read smaller than this (px high) are texture, not words. */
const MIN_WORD_H = 8;

/** @typedef {{ x: number, y: number, w: number, h: number }} Box */
/** @param {Box} a @param {Box} b @returns {Box | null} */
const inter = (a, b) => {
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), r = Math.min(a.x + a.w, b.x + b.w), btm = Math.min(a.y + a.h, b.y + b.h);
  return r > x && btm > y ? { x, y, w: r - x, h: btm - y } : null;
};
const size = (/** @type {Box | null} */ b) => (b ? b.w * b.h : 0);
const counts = (/** @type {Box | null} */ b) => Boolean(b) && b.w >= MIN_SIDE && b.h >= MIN_SIDE;
const hasWords = (/** @type {string} */ s) => /[\p{L}\p{N}]/u.test(s ?? '');
/* adudir-66 11-13 (#14): a reading made only of strokes (a grid's lines read as 「-ー」, a rule read as 「一」) is lines, not words */
const LINE_LIKE = /^[\s\-_=+|~.·・…:：\u2010-\u2015\u2500-\u257f\u30fc\u4e00\uff0d\uff3f\uff5c\uff5e\u301c\u00a6]+$/u;
export const lineLike = (/** @type {string} */ s) => LINE_LIKE.test(s ?? '');

/**
 * Words read from the pixels of a video clip (footage with its own burned-in subtitles, an earlier episode) are not ours
 * to move: one level lower than the same words in a page's own text or canvas (`overlap` -> `band`, `band` -> `info`).
 * Faces and the safe frame keep their level. Pure; returns the hit's level.
 * @param {{ kind?: string, where?: string, level?: string, footage?: boolean }} hit
 */
export function footageLevel(hit) {
  if (!hit.footage || hit.kind !== 'words' || (hit.where !== 'line' && hit.where !== 'zone')) return hit.level;
  return hit.level === 'overlap' ? 'band' : 'info';
}

/**
 * What one picture shows against the subtitle line, its band, the faces in it and the safe frame. Pure.
 * `seen`: Vision's reading (words and faces, boxes 0–1 from the top left). `dom`: boxes the DOM check already said
 * (words a page writes as text): the same words are not said twice.
 * @param {{ text?: { s: string, box: number[] }[], faces?: number[][] } | null | undefined} seen
 * @param {{ stage: { w: number, h: number }, line?: Box[], zone?: Box | null, safe?: number | null, dom?: Box[] }} on
 * @returns {{ kind: 'words' | 'face', where: 'line' | 'zone' | 'face' | 'safe', text: string, box: Box, area: number, level: 'overlap' | 'band' | 'info' }[]}
 */
export function pictureHits(seen, { stage, line = [], zone = null, safe = null, dom = [] }) {
  const px = (/** @type {number[]} */ b) => ({ x: b[0] * stage.w, y: b[1] * stage.h, w: b[2] * stage.w, h: b[3] * stage.h });
  const words = (seen?.text ?? []).filter((t) => hasWords(t.s) && !lineLike(t.s)).map((t) => ({ text: t.s.trim(), box: px(t.box) })).filter((t) => t.box.h >= MIN_WORD_H);
  const faces = (seen?.faces ?? []).map(px).filter((b) => b.w >= 12 && b.h >= 12);
  const padded = line.map((r) => ({ x: r.x - PAD, y: r.y - PAD, w: r.w + 2 * PAD, h: r.h + 2 * PAD }));
  /* no subtitle line of ours now (no narration, no cue): nothing of ours to collide with, so no line or band check
     (faces under words and the safe frame do not depend on a line) */
  const hasLine = line.length > 0;
  const known = (/** @type {Box} */ box) => dom.some((d) => size(inter(box, d)) >= 0.5 * size(box));
  /** @type {ReturnType<typeof pictureHits>} */
  const hits = [];
  for (const w of words) {
    if (hasLine && !known(w.box)) {
      const onLine = padded.reduce((a, s) => { const i = inter(w.box, s); return counts(i) ? a + size(i) : a; }, 0);
      const inZone = zone ? inter(w.box, zone) : null;
      if (onLine >= MIN_AREA) hits.push({ kind: 'words', where: 'line', text: w.text, box: w.box, area: Math.round(onLine), level: 'overlap' });
      else if (counts(inZone) && size(inZone) >= MIN_AREA) hits.push({ kind: 'words', where: 'zone', text: w.text, box: w.box, area: Math.round(size(inZone)), level: 'band' });
    }
    /* words over a face: any words, the page's own text too (the DOM check knows nothing of faces) */
    const face = faces.find((f) => { const i = size(inter(w.box, f)); return i >= 0.5 * size(w.box) || i >= FACE_SHARE * size(f); });
    if (face) hits.push({ kind: 'words', where: 'face', text: w.text, box: w.box, area: Math.round(size(inter(w.box, face))), level: 'band' });
    /* too near the edge: words wholly in the frame (words cut by the frame's edge are said by look's own check) */
    if (safe) {
      const mx = safe * stage.w, my = safe * stage.h, b = w.box;
      const inFrame = b.x >= 1 && b.y >= 1 && b.x + b.w <= stage.w - 1 && b.y + b.h <= stage.h - 1;
      const out = Math.max(mx - b.x, my - b.y, b.x + b.w - (stage.w - mx), b.y + b.h - (stage.h - my));
      if (inFrame && out > Math.max(4, 0.01 * Math.min(stage.w, stage.h))) hits.push({ kind: 'words', where: 'safe', text: w.text, box: b, area: Math.round(out), level: 'band' });
    }
  }
  /* a face under the subtitle line: the person's window is where the line goes */
  for (const f of hasLine ? faces : []) {
    const covered = padded.reduce((a, s) => a + size(inter(f, s)), 0);
    if (covered >= FACE_SHARE * size(f)) hits.push({ kind: 'face', where: 'line', text: '', box: f, area: Math.round(covered), level: 'overlap' });
  }
  return hits;
}

/**
 * Vision's reading of each picture (JPEG/PNG buffers): words and faces. Throws where it cannot run (not macOS).
 * @param {Buffer[]} pictures @param {{ say?: (line: string) => void }} [options]
 */
export async function readFrames(pictures, { say } = {}) {
  if (!visionAvailable()) throw new Error('measuring the picture needs macOS (its Vision framework)');
  const dir = await mkdtemp(join(tmpdir(), 'adudir-picture-'));
  try {
    const files = await Promise.all(pictures.map(async (png, i) => { const f = join(dir, `${i}.jpg`); await writeFile(f, png); return f; }));
    const seen = await readPictures(files, { say });
    return files.map((f) => seen.get(f) ?? { text: [], faces: [], error: 'not read' });
  } finally { await rm(dir, { recursive: true, force: true }); }
}

/**
 * What draws the words or face found at `box` (main-page px) in the film as composited: the page (its file) and the
 * element. A page's own text is named from `words` (the DOM's text boxes now); else, from the top down through iframes,
 * the first canvas, video, image or svg that is seen there (a nearly clear layer laid over everything, like film grain,
 * looked through), else an element painting a background picture.
 * @param {import('playwright-core').Page} page @param {Box} box
 * @param {{ skip?: string, words?: { page: string, sel: string, box: Box }[] }} [options] `skip`: an id in the main page to look through
 * @returns {Promise<{ page: string, sel: string, decor?: boolean }>} `decor`: drawn by an element marked data-film-decor
 */
export async function whatIsAt(page, box, { skip = '', words = [] } = {}) {
  const own = words.map((w) => ({ w, on: size(inter(w.box, box)) })).filter((x) => x.on >= 0.3 * size(box)).sort((a, b) => b.on - a.on)[0];
  if (own) return { page: own.w.page, sel: own.w.sel };
  return (await drawnAt(page.mainFrame(), { x: box.x + box.w / 2, y: box.y + box.h / 2, hw: box.w / 2, hh: box.h / 2 }, 'composition.html', skip, 0)) ?? { page: 'composition.html', sel: 'body' };
}

/** @param {import('playwright-core').Frame} frame @returns {Promise<{ page: string, sel: string, decor?: boolean } | null>} */
async function drawnAt(frame, at, from, skip, depth, decor = false) {
  if (depth > 5) return null;
  const list = await frame.evaluateHandle(([at, skip]) => {
    const name = (el) => {
      if (el.id) return `#${el.id}`;
      const tag = el.tagName.toLowerCase(), cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join('');
      const up = el.parentElement && el.parentElement !== document.body && el.parentElement !== document.documentElement ? `${name(el.parentElement)} > ` : '';
      return up + tag + cls;
    };
    return document.elementsFromPoint(at.x, at.y).filter((el) => !(skip && el.closest(`#${CSS.escape(skip)}`)) && el !== document.documentElement && el !== document.body).slice(0, 16).map((el) => {
      let seen = 1;
      for (let e = el; e; e = e.parentElement) seen *= Number(getComputedStyle(e).opacity);
      const r = el.getBoundingClientRect(), tag = el.tagName.toUpperCase();
      const kx = el.clientWidth && r.width ? el.clientWidth / r.width : 1, ky = el.clientHeight && r.height ? el.clientHeight / r.height : 1;
      if (tag === 'CANVAS' && el.width && el.height) {
        /* how much of the canvas is there under the words (a grain layer is mostly clear); a WebGL canvas: all of it */
        try {
          const g = el.getContext('2d');
          if (g) {
            const sx = el.width / r.width, sy = el.height / r.height;
            const x0 = Math.max(0, Math.floor((at.x - at.hw - r.left) * sx)), y0 = Math.max(0, Math.floor((at.y - at.hh - r.top) * sy));
            const w = Math.max(1, Math.min(el.width - x0, Math.ceil(2 * at.hw * sx))), h = Math.max(1, Math.min(el.height - y0, Math.ceil(2 * at.hh * sy)));
            const { data } = g.getImageData(x0, y0, w, h);
            let a = 0; for (let i = 3; i < data.length; i += 4) a += data[i];
            seen *= a / (255 * (data.length / 4));
          }
        } catch { /* tainted: taken as seen */ }
      }
      const footage = tag === 'VIDEO';
      const draws = /^(CANVAS|VIDEO|IMG|SVG|PICTURE|EMBED|OBJECT)$/.test(tag), picture = !draws && getComputedStyle(el).backgroundImage !== 'none';
      const decor = Boolean(el.closest('[data-film-decor]')), says = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      return { sel: name(el), frame: tag === 'IFRAME', footage, draws, picture, seen, decor, says,
        at: { x: (at.x - r.left - el.clientLeft) * kx, y: (at.y - r.top - el.clientTop) * ky, hw: at.hw * kx, hh: at.hh * ky } };
    });
  }, [at, skip]).catch(() => null);
  if (!list) return null;
  try {
    const items = await list.jsonValue().catch(() => []);
    let fallback = null;
    for (const [i, item] of items.entries()) {
      if (item.seen < 0.5) continue;
      if (item.frame) {
        const el = await frame.evaluateHandle(([at, skip, k]) => document.elementsFromPoint(at.x, at.y).filter((e) => !(skip && e.closest(`#${CSS.escape(skip)}`)) && e !== document.documentElement && e !== document.body)[k], [at, skip, i]).catch(() => null);
        const child = await el?.asElement()?.contentFrame().catch(() => null);
        await el?.dispose().catch(() => {});
        if (!child) continue;
        const page = decodeURIComponent(new URL(child.url()).pathname).split('/').pop() || child.url();
        const found = await drawnAt(child, item.at, page, '', depth + 1, decor || item.decor);
        if (found) return found;
        continue;
      }
      /* adudir-66 11-13 (#14): an element (or the page's iframe) marked data-film-decor is decoration: named, and told so */
      const mark = decor || item.decor ? { decor: true } : {};
      if (item.draws || (item.decor && item.says)) return { page: from, sel: item.sel, ...mark, ...(item.footage ? { footage: true } : {}) };
      if (item.picture && !fallback) fallback = { page: from, sel: item.sel, ...mark };
    }
    return fallback;
  } finally { await list.dispose().catch(() => {}); }
}

/** One finding, as `look` and `lint` say it. */
export function pictureLine(when, hit, safe) {
  const what = `${hit.page} ${hit.sel}`, words = hit.text ? ` "${hit.text.length > 40 ? `${hit.text.slice(0, 40)}…` : hit.text}"` : '';
  const lead = pictureLine1(when, hit, safe);
  return hit.footage && hit.kind === 'words' ? `${lead} [text burned into video footage, not ours: lower level]` : lead;
}
function pictureLine1(when, hit, safe) {
  const what = `${hit.page} ${hit.sel}`, words = hit.text ? ` "${hit.text.length > 40 ? `${hit.text.slice(0, 40)}…` : hit.text}"` : '';
  if (hit.kind === 'face') return `subtitle overlap ${when}: the subtitle line covers a face (${what}, seen in the picture); move the person's window, or the picture, out of the subtitle band`;
  if (hit.where === 'line') return `subtitle overlap ${when}: words drawn in ${what}${words} (seen in the picture: a canvas, video or image) run into the subtitle line (≈${hit.area} px²): move them up ≈${Math.ceil(hit.box.y + hit.box.h - hit.top + 12)} px (film px), or place them elsewhere`;
  if (hit.where === 'zone') return `subtitle band ${when}: words drawn in ${what}${words} (seen in the picture) sit in the subtitle band, where they read as a second subtitle: move them up or out of the band`;
  if (hit.where === 'face') return `words on a face ${when}: ${what}${words} is drawn over a face (seen in the picture): move the words, or the person's window`;
  return `outside the safe frame ${when}: ${what}${words} is drawn ${hit.area} px past the title-safe frame (${Math.round((safe ?? 0) * 100)}% each side): keep words inside it`;
}

/**
 * In a page: how plainly each box stands out in the picture (0–255): the brightest tenth against the darkest, the picture
 * blurred a little first so grain and noise do not count. Words under a dark layer (a4: s09 #seaFade) read by Vision
 * all the same are faint: nobody sees them.
 * @param {{ image: string, boxes: { x: number, y: number, w: number, h: number }[], stage: { w: number, h: number } }} args
 */
export async function boxContrast({ image, boxes, stage }) {
  const img = new Image();
  img.src = `data:image/jpeg;base64,${image}`;
  await img.decode();
  const kx = img.naturalWidth / stage.w, ky = img.naturalHeight / stage.h;
  return boxes.map((b) => {
    const w = Math.max(2, Math.round(b.w * kx)), h = Math.max(2, Math.round(b.h * ky));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.filter = 'blur(1.5px)';
    g.drawImage(img, b.x * kx, b.y * ky, w, h, 0, 0, w, h);
    const { data } = g.getImageData(0, 0, w, h), lum = [];
    for (let i = 0; i < data.length; i += 4) lum.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    lum.sort((p, q) => p - q);
    const n = Math.max(1, Math.floor(lum.length / 10)), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    return Math.round(mean(lum.slice(-n)) - mean(lum.slice(0, n)));
  });
}
