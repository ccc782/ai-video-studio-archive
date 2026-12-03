// @ts-check
// ADuDir (总负责 11-14): `adu-motion look --checks` and `look --seams`, look's half of adudir-film-checks.mjs — what of the
// film only its open page knows (where the subtitle band is, when a line is up, where the presenter's window is — a
// clip of theirs, or a page that says where it draws them), the rendered film read with ffmpeg and Vision, and the
// seams of the main picture track drawn as look draws.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve, sep } from 'node:path';
import { clipKind, filmHtml, kindOf, readFilmFile } from './film-doc.mjs';
import { FilmPage, serve } from './host.mjs';
import { projectKind } from './adudir-project-kind.mjs';
import { readPictures, visionAvailable } from './adudir-vision.mjs';
import { captionPath } from './adudir-media-captions.mjs';
import {
  CHECK_FPS, checksLines, denseOf, keepAtFor, exemptionFor, greyFrames, motionOf, nonstopOf, numbersOf,
  greyStats, readExemptions, seamGrey, SEAM_AFTER, stillShare, CUT_STEP, JUDGED_ENOUGH,
  blendsOf, colourFrames, JUDGED_MIN, keepAtTime, keepMask, paletteJumps, paletteOf, stepOf,
} from './adudir-film-checks.mjs';
import { removeTree } from './remove-tree.mjs';
import { FILM_MOTION, cutsIn, filmMotionTier } from './adudir-film-motion.mjs';

/**
 * 总指挥 11-21 (动效评测: a film whose presenter filled the picture had 0 of its 272 frames judged, and the summary said
 * 0 % still, passed): the film with the presenter's clips and every sound left out — the pages and pictures over them,
 * on black — to measure what moves over a presenter who fills the picture.
 * @param {{ stage: unknown, tracks: any[] }} doc @param {Set<string>} leaveOut the presenter's clips
 */
export function graphicsOnlyDoc(doc, leaveOut) {
  return { ...doc, tracks: doc.tracks.map((t) => ({ ...t, clips: t.clips.filter((/** @type {any} */ c) => !leaveOut.has(String(c.id)) && kindOf(c) !== 'sound') })) };
}

/** @param {string[]} args @returns {Promise<Buffer>} */
const ffmpegOut = (args) => new Promise((done, fail) => execFile('ffmpeg', args, { encoding: 'buffer', maxBuffer: 2 ** 31 - 1, windowsHide: true },
  (e, out, err) => (e ? fail(new Error(`ffmpeg: ${String(err ?? '').trim().split('\n').pop() || e.message}`)) : done(out))));

/**
 * The film without its presenter, drawn by look's browser ten frames a second and read small and grey like the film
 * (greyFrames); null when nothing is left to draw. It is served in composition.html's place by a server of its own (a
 * film is the file named composition.html; its pages' paths stay as they are), written into look's folder; it and the
 * frames are removed after.
 * @param {{ browser: any, root: string, dir: string, out: string, m: { width: number, height: number, duration: number },
 *   leaveOut: Set<string>, fps: number, w: number, h: number, say: (line: string) => void }} o
 */
async function graphicsFrames({ browser, root, dir, out, m, leaveOut, fps, w, h, say }) {
  const text = readFileSync(join(dir, 'composition.html'), 'utf8');
  const read = readFilmFile(text);
  if (!read.value) return null;
  const doc = graphicsOnlyDoc(read.value, leaveOut);
  if (!doc.tracks.some((t) => t.clips.some((/** @type {any} */ c) => kindOf(c) !== 'sound'))) return null;
  const film = resolve(dir, 'composition.html'), file = join(out, `checks-graphics-${process.pid}.html`), frames = join(out, `checks-graphics-${process.pid}`);
  writeFileSync(file, filmHtml(doc, text));
  removeTree(frames); mkdirSync(frames, { recursive: true });
  const site = await serve(root, { swap: (/** @type {string} */ asked) => (resolve(asked) === film ? file : null) });
  let page = null;
  try {
    page = await FilmPage.open(browser, site.url, relative(root, film).split(sep).join('/'), { black: true, viewport: { width: m.width, height: m.height } });
    const n = Math.max(2, Math.round(m.duration * fps));
    say(`measuring the pages over the presenter alone, ${fps} frames a second…`);
    for (let i = 0; i < n; i++) {
      await page.seek(Math.min(i / fps, m.duration - 1e-3));
      const shot = await page.capture({ format: 'jpeg', quality: 85, region: { x: 0, y: 0, width: m.width, height: m.height }, width: Math.max(160, w * 2) });
      writeFileSync(join(frames, `${String(i).padStart(5, '0')}.jpg`), shot);
    }
    const raw = await ffmpegOut(['-v', 'error', '-nostdin', '-framerate', String(fps), '-i', join(frames, '%05d.jpg'), '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-']);
    const px = w * h, list = [];
    for (let at = 0; at + px <= raw.length; at += px) list.push(new Uint8Array(raw.buffer, raw.byteOffset + at, px));
    return { frames: list, w, h, fps };
  } finally { await page?.close().catch(() => {}); await site.close().catch(() => {}); rmSync(file, { force: true }); removeTree(frames); }
}

/** The footage of the person talking: clips named so, else videos with their own transcript (a .vtt) beside them. */
export const PRESENTER = /口播|talking|narrat|presenter|speaker|a-?roll|主讲|真人/i;

/**
 * 总指挥 11-21 (动效评测: a template drawing the presenter inside its own page, 605, has no clip of theirs to find, and
 * look counted the person's movement as motion): evaluated in the film's page, the pages (iframes, a film inside the film
 * too) that say where they draw the presenter — `window.__filmPresenterRect(t)`, t the page's own seconds (its film
 * clock: what the timeline last drew it at), → `{ x, y, w, h }` in the page's own px (the stage's, for a page the size of
 * the stage), or null — with that box on the stage. `probe`: only which pages are loaded and whether they say it.
 * @param {{ probe: boolean, t: number }} o
 * @returns {{ id: string, says: boolean, rect?: { x: number, y: number, w: number, h: number } }[]}
 */
export const PAGE_PRESENTERS = ({ probe, t }) => {
  /** @type {{ id: string, says: boolean, rect?: { x: number, y: number, w: number, h: number } }[]} */
  const out = [];
  /** @param {any} win @param {number} ox @param {number} oy @param {number} sx @param {number} sy @param {number} depth */
  const walk = (win, ox, oy, sx, sy, depth) => {
    /** @type {any[]} */
    let frames = [];
    try { frames = [...win.document.querySelectorAll('iframe')]; } catch { return; }
    for (const f of frames) {
      /** @type {any} */
      let w = null;
      try { w = f.contentWindow; if (!w?.document) continue; } catch { continue; }
      const box = f.getBoundingClientRect();
      if (!(box.width > 0 && box.height > 0)) continue;
      const shown = f.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false;
      const iw = w.innerWidth || box.width, ih = w.innerHeight || box.height;
      const kx = (sx * box.width) / iw, ky = (sy * box.height) / ih, x0 = ox + sx * box.left, y0 = oy + sy * box.top;
      const fn = w.__filmPresenterRect, id = String(f.id || f.getAttribute('src') || '');
      if (typeof fn === 'function' || probe) {
        if (probe) out.push({ id, says: typeof fn === 'function' });
        else if (shown) {
          /* the page's own second: its film clock reads what the timeline last drew it at */
          const own = typeof w.filmHost?.time === 'function' ? w.performance.now() / 1000 : t;
          let r = null;
          try { r = fn.call(w, own); } catch { r = null; }
          if (r && [r.x, r.y, r.w, r.h].every(Number.isFinite) && r.w > 0 && r.h > 0) out.push({ id, says: true, rect: { x: x0 + r.x * kx, y: y0 + r.y * ky, w: r.w * kx, h: r.h * ky } });
        }
      }
      if (depth < 3 && (shown || probe)) walk(w, x0, y0, kx, ky, depth + 1);
    }
  };
  walk(window, 0, 0, 1, 1, 0);
  return out;
};

/**
 * The film made of this project: --film, else `<folder>.mp4` beside composition.html (what `render` writes), else the
 * newest .mp4 there.
 * @param {string} dir @param {string} name @param {string | undefined} asked
 */
export function renderedFilm(dir, name, asked) {
  if (asked) return existsSync(asked) ? asked : null;
  const own = join(dir, `${name}.mp4`);
  if (existsSync(own)) return own;
  const list = readdirSync(dir).filter((f) => extname(f).toLowerCase() === '.mp4' && !f.startsWith('.'))
    .map((f) => ({ f: join(dir, f), at: statSync(join(dir, f)).mtimeMs })).sort((a, b) => b.at - a.at);
  return list[0]?.f ?? null;
}

/** @param {string} cmd @param {string[]} args @returns {Promise<void>} */
const run = (cmd, args) => new Promise((done, fail) => execFile(cmd, args, { maxBuffer: 64 * 2 ** 20, windowsHide: true }, (e, _o, err) => (e ? fail(new Error(`${cmd}: ${String(err ?? e.message).trim().split('\n').pop()}`)) : done())));

/**
 * look --checks: the film as rendered, measured. `ctx` is look's open film: the page (`film`), the stage (`m`), the
 * project (`s`), its subtitles as look loaded them (null: none), look's output folder.
 * @param {{ film: any, m: { width: number, height: number, duration: number | null }, s: { root: string, dir: string, name: string },
 *   subtitles: { shown: { startMs: number, durMs: number, text: string }[], zone?: { y: number } } | null, dir: string, asked?: string, say?: (line: string) => void }} ctx
 * @returns {Promise<{ lines: string[], files: string[], warnings: string[], blends?: { from: number, to: number }[] }>}
 */
export async function lookChecks({ film, m, s, subtitles, dir, asked, say = () => {}, browser = null }) {
  const file = renderedFilm(s.dir, s.name, asked);
  if (!file) return { lines: [], files: [], warnings: [`--checks 量的是渲染好的成片：工程里还没有（先 adu-motion render，或 --film <成片.mp4>）`] };
  const warnings = [], notes = [];
  const made = statSync(file).mtimeMs, source = statSync(join(s.dir, 'composition.html')).mtimeMs;
  if (made < source) warnings.push(`${basename(file)} 比 composition.html 旧：量的是上次渲染的样子，改过的地方要重新 render 才算数`);
  const kind = projectKind(s.root)?.kind ?? null;

  /* the subtitle lines, and the band they take while one is up */
  const lines = (subtitles?.shown ?? []).map((c) => ({ from: c.startMs / 1000, to: (c.startMs + c.durMs) / 1000, text: String(c.text ?? '') }));
  const bandTop = subtitles?.zone ? subtitles.zone.y / m.height : null;
  const lineUp = (/** @type {number} */ t) => lines.some((l) => t >= l.from - 0.05 && t < l.to + 0.05);

  /* where the presenter's window is, a second at a time while one plays */
  say('finding the presenter\'s window…');
  const spans = await film.page.evaluate(() => /** @type {any} */ (window).__filmSpans?.() ?? []).catch(() => []);
  const own = spans.filter((/** @type {any} */ c) => clipKind(String(c.src ?? '').split(/[?#]/)[0]) === 'video'
    && (PRESENTER.test(String(c.id ?? '')) || PRESENTER.test(String(c.src ?? '')) || existsSync(join(s.dir, captionPath(String(c.src).split(/[?#]/)[0])))));
  /** @type {Map<number, { x: number, y: number, w: number, h: number }[]>} */
  const presenterAt = new Map();
  const end = Number.isFinite(m.duration) ? Number(m.duration) : 0;
  const secondsOf = (/** @type {any[]} */ list) => list.flatMap((/** @type {any} */ c) => { const out = []; for (let t = Math.floor(c.at); t < Math.min(c.end, end); t++) out.push(t); return out; });
  /* 总指挥 11-21: the pages that say where they draw the presenter themselves (PAGE_PRESENTERS) — each page drawn once
     (laid out only: what it says needs no pictures), nearest first, a page already seen loaded not again; then those
     pages' seconds as the presenter's clips' */
  const pages = spans.filter((/** @type {any} */ c) => clipKind(String(c.src ?? '').split(/[?#]/)[0]) === 'page' && Number(c.end) > Number(c.at) && Number(c.at) < end);
  /** @type {Set<string>} */
  const looked = new Set(), saying = new Set();
  /** @type {Map<string, any>} */
  const bySrc = new Map();
  for (const c of [...pages].sort((a, b) => a.at - b.at)) if (!bySrc.has(String(c.src))) bySrc.set(String(c.src), c);
  const firstOfEach = [...bySrc.values()].slice(0, 40);
  /* laid out only, as render measures shown sizes (W0017): the videos on screen given their files, never sought nor waited
     for — this page's pictures are never read here (the checks read the rendered film), and a browser that cannot decode
     a video (HEVC on Windows) would wait five seconds at each moment */
  const layoutSeek = async (/** @type {number} */ t) => {
    await film.page.evaluate(() => { /** @type {any} */ (window).__filmLayoutOnly = true; }).catch(() => {});
    try { await film.seek(t, { layoutOnly: true }); }
    finally { await film.page.evaluate(() => { /** @type {any} */ (window).__filmLayoutOnly = false; }).catch(() => {}); }
  };
  for (const c of firstOfEach) {
    if (looked.has(String(c.id))) continue;
    /* a page that does not draw here is not asked (the checks went on without this before) */
    try { await layoutSeek(Math.min((c.at + Math.min(c.end, end)) / 2, end - 1e-3)); } catch { continue; }
    /** @type {ReturnType<typeof PAGE_PRESENTERS>} */
    const seen = await film.page.evaluate(PAGE_PRESENTERS, { probe: true, t: 0 }).catch(() => []);
    for (const x of seen) { looked.add(x.id); if (x.says) saying.add(x.id); }
  }
  const sayingSrc = new Set(pages.filter((/** @type {any} */ c) => saying.has(String(c.id))).map((/** @type {any} */ c) => String(c.src)));
  const sayers = pages.filter((/** @type {any} */ c) => sayingSrc.has(String(c.src)));
  /** @type {Map<number, { x: number, y: number, w: number, h: number }[]>} */
  const pageAt = new Map();
  /** @type {Set<string>} */
  const pageIds = new Set();
  const clipSeconds = new Set(secondsOf(own)), pageSeconds = new Set(secondsOf(sayers));
  for (const t of [...new Set([...clipSeconds, ...pageSeconds])].sort((a, b) => a - b).slice(0, 900)) {
    if (clipSeconds.has(t)) await film.seek(Math.min(t + 0.5, end - 1e-3));
    else { try { await layoutSeek(Math.min(t + 0.5, end - 1e-3)); } catch { continue; } }
    if (clipSeconds.has(t)) {
      const shown = await film.page.evaluate(() => /** @type {any} */ (window).__filmShownNow?.() ?? []).catch(() => []);
      const rects = shown.filter((/** @type {any} */ x) => own.some((/** @type {any} */ c) => c.id === x.id))
        .map((/** @type {any} */ x) => ({ x: x.rect.x / m.width, y: x.rect.y / m.height, w: x.rect.w / m.width, h: x.rect.h / m.height }))
        .filter((/** @type {any} */ r) => r.w > 0 && r.h > 0);
      if (rects.length) presenterAt.set(t, rects);
    }
    if (pageSeconds.has(t)) {
      /** @type {ReturnType<typeof PAGE_PRESENTERS>} */
      const drawn = await film.page.evaluate(PAGE_PRESENTERS, { probe: false, t: t + 0.5 }).catch(() => []);
      const rects = drawn.flatMap((x) => {
        if (!x.rect) return [];
        /* as shares of the stage, what of it is on the stage */
        const x0 = Math.max(0, x.rect.x / m.width), y0 = Math.max(0, x.rect.y / m.height);
        const x1 = Math.min(1, (x.rect.x + x.rect.w) / m.width), y1 = Math.min(1, (x.rect.y + x.rect.h) / m.height);
        if (!(x1 > x0 && y1 > y0)) return [];
        pageIds.add(x.id);
        return [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }];
      });
      if (rects.length) pageAt.set(t, rects);
    }
  }
  /** the presenter drawn inside a page, where it is */
  const inPage = (/** @type {number} */ t) => pageAt.get(Math.floor(t)) ?? [];
  const presenter = pageAt.size ? (/** @type {number} */ t) => [...(presenterAt.get(Math.floor(t)) ?? []), ...inPage(t)] : (/** @type {number} */ t) => presenterAt.get(Math.floor(t)) ?? [];

  /* 动态 */
  say(`reading ${basename(file)}, ${CHECK_FPS} frames a second, small and grey…`);
  const g = await greyFrames(file);
  const keepAt = keepAtFor({ w: g.w, h: g.h, fps: g.fps, bandTop, lineUp, presenter });
  let motion = motionOf({ frames: g.frames, w: g.w, h: g.h, fps: g.fps, keepAt, kind });
  const { list: exempt, problem } = readExemptions(s.dir);
  if (problem) warnings.push(problem);
  const stillExempt = (/** @type {number} */ a, /** @type {number} */ b) => exempt.some((x) => a >= x.from - 1e-6 && b <= x.to + 1e-6 && (!x.checks || x.checks.includes('hold') || x.checks.includes('drift')));
  let share = stillShare({ still: motion.still, judged: motion.judged, fps: g.fps, lines, exempt: stillExempt });
  let measured = 'film';
  /** the frames 动态 judged, and what of them: 叠化 is looked for on the same */
  let judgedFrames = { frames: g.frames, w: g.w, h: g.h, fps: g.fps, keepAt };
  /* 总指挥 11-21: the presenter filling the picture most of the film (less than half of it judged): what is drawn over them
     is measured alone — the film without the presenter's clips, the subtitle band still left out */
  const judgedShare = motion.judged.filter(Boolean).length / Math.max(1, motion.judged.length);
  if (own.length && judgedShare < JUDGED_ENOUGH && browser && Number.isFinite(m.duration)) {
    const gf = await graphicsFrames({ browser, root: s.root, dir: s.dir, out: dir, m: { width: m.width, height: m.height, duration: Number(m.duration) },
      leaveOut: new Set(own.map((/** @type {any} */ c) => String(c.id))), fps: g.fps, w: g.w, h: g.h, say })
      .catch((/** @type {Error} */ e) => { warnings.push(`口播上叠的页面层没量成：${e.message}`); return null; });
    if (gf && gf.frames.length > 1) {
      /* the pages are still drawn: a presenter one of them draws itself is still left out where it says */
      const keepOver = keepAtFor({ w: gf.w, h: gf.h, fps: gf.fps, bandTop, lineUp, presenter: inPage });
      motion = motionOf({ frames: gf.frames, w: gf.w, h: gf.h, fps: gf.fps, keepAt: keepOver, kind });
      share = stillShare({ still: motion.still, judged: motion.judged, fps: gf.fps, lines, exempt: stillExempt });
      measured = 'graphics';
      judgedFrames = { frames: gf.frames, w: gf.w, h: gf.h, fps: gf.fps, keepAt: keepOver };
    }
  }
  if (measured === 'graphics') notes.push(`口播（${own.map((/** @type {any} */ c) => c.id).slice(0, 3).join('、')}）铺满了画面：动态量的是去掉口播、只留叠在上面的页面层（字幕带照旧不算）`);
  else if (own.length) notes.push(`口播窗（${own.map((/** @type {any} */ c) => c.id).slice(0, 3).join('、')}）里的画面不算；整屏是口播的时候不评`);
  if (pageAt.size) {
    /* drawn inside a page, the presenter has no clip of their own to leave out: the seconds they fill are not judged, the
       rest is */
    const ids = [...pageIds].slice(0, 3).join('、');
    const fill = [...pageAt.values()].filter((rects) => { const keep = keepMask(g.w, g.h, rects); return keep.reduce((s, v) => s + v, 0) / keep.length < JUDGED_MIN; }).length;
    notes.push(fill
      ? `页面（${ids}）里自己画的口播人有 ${fill} 秒铺满了画面：没有单独的口播片段可以去掉，这几秒不评，只评其余时间`
      : `页面（${ids}）里自己画的口播人（页面用 __filmPresenterRect 说了位置）所在的框不算`);
  }

  /* 叠化: on the frames 动态 judged, within what it judged; a dissolve the film means (an author's 叠化 between two clips,
     __filmDissolves) is not one */
  say('looking for two pictures mixed (叠化)…');
  const dissolves = await film.page.evaluate(() => /** @type {any} */ (window).__filmDissolves?.() ?? []).catch(() => []);
  const meant = (/** @type {number} */ from, /** @type {number} */ to) => dissolves.some((/** @type {any} */ x) => from < Number(x.end) + 1e-3 && to > Number(x.start) - 1e-3);
  const blend = blendsOf({ ...judgedFrames, skip: meant }).findings;

  /* 主色突变: a colour frame a second (ffmpeg's fps filter keeps each second's last frame: frame k is the film at about
     k + 0.5 s, where presenterAt was taken), what 动态 leaves out left out. Not held against the summary (`~`, look at it):
     a film may mean a second act in a colour of its own; one that switches for good is said, for the assistant to judge */
  say('reading the film\'s colours, a frame a second…');
  /** @type {import('./adudir-film-checks.mjs').Finding[]} */
  let palette = [];
  const cf = await colourFrames(file).catch((/** @type {Error} */ e) => { warnings.push(`主色没有量成：${e.message}`); return null; });
  if (cf && cf.frames.length > 1) {
    const keepThen = keepAtTime({ w: cf.w, h: cf.h, bandTop, lineUp, presenter });
    const perSecond = cf.frames.map((f, k) => { const keep = keepThen(k + 0.5); return keep ? paletteOf(f, keep) : null; });
    /* when, to a tenth: the largest grey step of the film between the two seconds' frames */
    const cutAt = (/** @type {number} */ last, /** @type {number} */ first) => {
      let best = -1, at = null;
      for (let i = Math.round((last + 0.5) * g.fps); i < Math.round((first + 0.5) * g.fps) && i + 1 < g.frames.length; i++) {
        const keep = keepAt(i);
        if (!keep) continue;
        const v = stepOf(g.frames[i], g.frames[i + 1], keep);
        if (v > best) { best = v; at = (i + 1) / g.fps; }
      }
      return at;
    };
    palette = paletteJumps(perSecond, { cutAt });
  }

  /* 可读性 and 数字: a frame a second, read by Vision */
  /** @type {{ t: number, text: { s: string, box: number[] }[] }[]} */
  let read = [];
  const readOn = visionAvailable() && process.env.ADUDIR_PICTURE_CHECK !== '0';
  if (readOn) {
    const stamp = `${Math.round(statSync(file).size)}-${Math.round(made)}`;
    const frames = join(dir, `checks-${basename(file, extname(file)).replace(/[^\w一-鿿-]+/g, '_')}-${stamp}`);
    if (!existsSync(join(frames, 'done'))) {
      removeTree(frames); mkdirSync(frames, { recursive: true });
      /* at least 1600 px on the long side: Vision misses words in a small picture */
      const up = Math.max(g.width, g.height) < 1600 ? `,scale=${g.width >= g.height ? '1600:-2' : '-2:1600'}` : '';
      say('taking a frame a second for Vision…');
      await run('ffmpeg', ['-v', 'error', '-nostdin', '-i', file, '-an', '-vf', `fps=1${up}`, '-q:v', '3', join(frames, '%05d.jpg')]);
      writeFileSync(join(frames, 'done'), '');
    }
    const pictures = readdirSync(frames).filter((f) => f.endsWith('.jpg')).sort().map((f) => join(frames, f));
    /* a picture Vision did not read is read again, twice (readPictures); one still not read is said, not taken for no words */
    const seen = await readPictures(pictures, { cacheFile: join(dir, 'checks-vision.json'), say });
    const unread = pictures.flatMap((f, k) => (!seen.get(f) || seen.get(f)?.error ? [k] : []));
    if (unread.length) notes.push(`这几张没读出来：第 ${unread.slice(0, 8).join('、')}${unread.length > 8 ? ' …' : ''} 秒的画面 Vision 读了三次都没读出来，这几秒的字没有量（不是没有字）`);
    read = pictures.flatMap((f, k) => (seen.get(f) && !seen.get(f)?.error ? [{ t: k, text: seen.get(f)?.text ?? [] }] : []));
  }
  const outside = (/** @type {number} */ t, /** @type {number[]} */ box) => {
    const cy = box[1] + box[3] / 2, cx = box[0] + box[2] / 2;
    if (bandTop != null && lineUp(t) && cy >= bandTop) return false;
    return !presenter(t).some((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h);
  };
  const dense = denseOf(read, { outside });
  const nonstop = nonstopOf(read, { outside });
  /* the picture's own words: a subtitle burned into the film is the line itself, not the picture showing its number */
  const numbers = numbersOf(lines, read.map((x) => ({ t: x.t, text: x.text.filter((w) => outside(x.t, w.box)) })));

  const out = checksLines({ film: basename(file), motion: motion.findings, read: [...dense.findings, ...nonstop], numbers: numbers.findings, exempt, share: g.frames.length > 1 ? share : null,
    numbersSaid: numbers.said, notes, kind, read_on: readOn, blend, palette, ...(Number.isFinite(m.duration) ? { duration: Number(m.duration) } : {}),
    /* 总指挥 11-21: the film's motion tier (the person's choice for the built-in assistant), its limits and the cuts a minute */
    ...(filmMotionTier() ? { tier: FILM_MOTION[/** @type {'standard' | 'ultra'} */ (filmMotionTier())], cuts: { count: cutsIn(motion.steps, CUT_STEP), minutes: motion.steps.length / g.fps / 60 } } : {}) });
  /* everything measured, for whoever picks frames to look at (the steps, ten a second) */
  const report = join(dir, 'checks.json');
  writeFileSync(report, `${JSON.stringify({ film: file, fps: g.fps, at: new Date().toISOString(), measured, steps: motion.steps.map((v) => (Number.isFinite(v) ? Number(v.toFixed(2)) : null)),
    findings: [...motion.findings, ...blend, ...palette, ...dense.findings, ...nonstop, ...numbers.findings].map((f) => ({ ...f, exempt: exemptionFor(f, exempt)?.why ?? null })),
    still: Number(share.share.toFixed(3)), dead: share.dead.map((k) => k + 1), lines: share.lines }, null, 1)}\n`);
  /* the blends held against the summary, for look to count a seam's grey frame at the same cut once (greysBesideBlends) */
  return { lines: out, files: [report], warnings, blends: blend.filter((f) => !exemptionFor(f, exempt)).map((f) => ({ from: f.from, to: f.to })) };
}

/**
 * look --seams: where one clip of the main picture track gives way to the next (the track whose pictures cover the most
 * of the film), half a second each side, a frame every four, a row a seam; and each seam's first frames after the cut
 * (0.1–0.3 s) against the frames either side: a frame flatter than both is grey, a dissolve's mix where none was meant.
 * `capture(t)`: a small JPEG of the film at t.
 * @param {{ film: any, browser: any, m: { width: number, height: number, duration: number | null }, dir: string, fps: number,
 *   capture: (t: number) => Promise<Buffer>, say?: (line: string) => void }} ctx
 * @returns {Promise<{ lines: string[], files: string[] }>}
 */
export async function lookSeams({ film, browser, m, dir, fps, capture, say = () => {} }) {
  const spans = await film.page.evaluate(() => /** @type {any} */ (window).__filmSpans?.() ?? []).catch(() => []);
  const dissolves = await film.page.evaluate(() => /** @type {any} */ (window).__filmDissolves?.() ?? []).catch(() => []);
  const seams = seamsOf(spans);
  if (!seams.length) return { lines: ['~ 接缝：没有哪条画面轨上有相接的两个片段（整片是一个页面时，镜头在页面里面切，这里看不到）'], files: [] };
  const end = Number.isFinite(m.duration) ? Number(m.duration) : Infinity;
  const every = 4 / fps;
  const offsets = [];
  for (let d = -0.5; d <= 0.5 + 1e-6; d += every) offsets.push(Number(d.toFixed(4)));
  const rows = [], lines = [], times = seams.slice(0, 40);
  say(`drawing ${times.length} seams, ${offsets.length} frames each…`);
  for (const seam of times) {
    const cells = [];
    for (const d of offsets) {
      const t = seam.t + d;
      if (t < 0 || t >= end) { cells.push(null); continue; }
      cells.push({ d, png: await capture(Math.min(t, end - 1e-3)) });
    }
    /* the frames that tell grey: the outgoing shot's last, 0.1–0.3 s in, the incoming shot settled */
    const meant = dissolves.some((/** @type {any} */ x) => seam.t >= x.start - 1e-3 && seam.t <= x.end + 1e-3);
    const probe = [-0.1, ...SEAM_AFTER, 0.5].map((d) => seam.t + d).filter((t) => t >= 0 && t < end);
    if (!meant && probe.length === SEAM_AFTER.length + 2) {
      const greys = await greyPictures(await Promise.all(probe.map((t) => capture(t))), dir);
      if (greys.length === probe.length) {
        const c = greys.map(greyStats);
        const grey = seamGrey(c[0], c.slice(1, -1), c[c.length - 1]);
        if (grey) lines.push(`~ 接缝 ${Number(seam.t.toFixed(2))} s（${seam.from} → ${seam.to}）：切点后 ${grey.at} s 发灰，对比度 ${grey.low.toFixed(0)}，两侧 ${grey.before.toFixed(0)} / ${grey.after.toFixed(0)}，像溶解帧`);
      }
    }
    rows.push({ seam, cells });
  }
  const png = await seamSheet(browser, rows, m, offsets);
  const file = join(dir, 'seams.png');
  writeFileSync(file, png);
  if (seams.length > times.length) lines.push(`~ 接缝：共 ${seams.length} 处，图上是前 ${times.length} 处`);
  lines.unshift(`接缝：主画面轨 ${seams.length} 处，每处前后各 0.5 秒、每 4 帧一格（红线是切点）`);
  if (lines.length === 1) lines.push('✓ 接缝：切点后没有发灰的溶解帧');
  return { lines, files: [file] };
}

/**
 * The seams of the main picture track: of the tracks of pictures (not sounds), the one where clips most often give way to
 * one another (a page laid over the whole film, titles or a HUD, is one clip: no seams), the one covering the most of the
 * film when as many; and where on it one clip ends as the next begins.
 * @param {{ id: string, src: string, track: number, at: number, end: number }[]} spans
 */
export function seamsOf(spans) {
  /** @type {Map<number, typeof spans>} */
  const tracks = new Map();
  for (const c of spans) {
    const kind = clipKind(String(c.src ?? '').split(/[?#]/)[0]);
    if (!kind || kind === 'sound' || !Number.isFinite(c.at) || !Number.isFinite(c.end)) continue;
    tracks.set(c.track, [...(tracks.get(c.track) ?? []), c]);
  }
  let best = /** @type {{ seams: { t: number, from: string, to: string, track: number }[], covered: number } | null} */ (null);
  for (const [track, clips] of [...tracks].sort((a, b) => a[0] - b[0])) {
    const list = [...clips].sort((a, b) => a.at - b.at);
    const seams = [];
    for (let i = 1; i < list.length; i++) if (Math.abs(list[i].at - list[i - 1].end) < 0.05) seams.push({ t: list[i].at, from: list[i - 1].id, to: list[i].id, track });
    const covered = list.reduce((sum, c) => sum + Math.max(0, c.end - c.at), 0);
    if (!best || seams.length > best.seams.length || (seams.length === best.seams.length && covered > best.covered + 1e-6)) best = { seams, covered };
  }
  return best?.seams ?? [];
}

/** Pictures (JPEG) as small grey ones (128 on the long side), through ffmpeg. @param {Buffer[]} pngs @param {string} dir */
async function greyPictures(pngs, dir) {
  const tmp = join(dir, `.seam-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  try {
    pngs.forEach((png, i) => writeFileSync(join(tmp, `${String(i).padStart(3, '0')}.jpg`), png));
    const raw = await new Promise((done, fail) => execFile('ffmpeg', ['-v', 'error', '-nostdin', '-framerate', '1', '-i', join(tmp, '%03d.jpg'), '-vf', 'scale=128:128:force_original_aspect_ratio=decrease,format=gray', '-f', 'rawvideo', '-'],
      { encoding: 'buffer', maxBuffer: 2 ** 26 }, (e, so) => (e ? fail(e) : done(so))));
    const per = Math.floor(raw.length / pngs.length);
    return pngs.map((_, i) => new Uint8Array(raw.buffer, raw.byteOffset + i * per, per));
  } catch { return []; } finally { removeTree(tmp); }
}

/** The seams' sheet: a row a seam, its frames by time, the cut a red line. */
async function seamSheet(browser, rows, m, offsets) {
  const cellW = 200, cellH = Math.round((cellW * m.height) / m.width);
  const cut = offsets.findIndex((d) => d >= 0);
  const html = `<body style="margin:0;background:#111;font:600 12px ui-monospace,monospace;color:#eee"><div style="padding:6px">${rows.map(({ seam, cells }) => `
    <div style="margin-bottom:8px"><div style="margin:2px 0 4px">${Number(seam.t.toFixed(2))} s · ${esc(seam.from)} → ${esc(seam.to)}</div>
    <div style="display:flex;gap:4px">${cells.map((c, i) => `<div style="position:relative;width:${cellW}px;height:${cellH}px;${i === cut ? 'box-shadow:-3px 0 0 #e5484d;' : ''}">${c ? `<img style="width:100%;height:100%;display:block" src="data:image/jpeg;base64,${c.png.toString('base64')}"><span style="position:absolute;left:3px;top:2px;background:#000b;padding:0 4px">${c.d > 0 ? '+' : ''}${Number(c.d.toFixed(2))}</span>` : ''}</div>`).join('')}</div></div>`).join('')}</div></body>`;
  const page = await browser.newPage({ viewport: { width: offsets.length * (cellW + 4) + 12, height: 100 } });
  try { await page.setContent(html, { waitUntil: 'load' }); return await page.screenshot({ fullPage: true }); } finally { await page.close(); }
}
const esc = (/** @type {string} */ v) => String(v).replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c] ?? c);
