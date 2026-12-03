// adu-motion look: the agent's eyes. Draws the film (or one frame, or a range), checks it while drawing, and prints
// what is wrong before the path of the picture.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus, loadavg } from 'node:os';
import { heavyOthers, leases } from './adudir-machine-queue.mjs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { FrameError, launch, SOFTWARE_GL, standingProblems } from './host.mjs';
import { loudnessOf, loudnessText } from './loudness.mjs';
import { analyzeBeats, beatsSummary } from './adudir-beats.mjs';
import { BAND_ABOVE, overlapBoxesHtml, overlapLevel, overlapLine, overlapsNow, repeats, subtitleRects, subtitleZone, SUBTITLE_LAYER, textBoxesNow, wordsNow } from './adudir-subtitle-overlap.mjs';
import { clipKind, soundRole } from './film-doc.mjs';
import { sheetTimes } from './samples.mjs';
import { parseDuck } from './adudir-duck.mjs';
import { cueWarnings } from './adudir-cues-cli.mjs';
import { blockDiff, checkSound, diffBox, cutText, fileOf, ffmpeg, filmSound, fmt, hash, homeFor, open, outDir, parseTarget, SAME_LIMIT, shown, shuffled, spread, UsageError } from './shared.mjs';
import { fpsSaidFor } from './adudir-film-fps.mjs';
import { boxContrast, FAINT, PIXEL_STEP, footageLevel, pictureHits, pictureLine, readFrames, whatIsAt } from './adudir-picture-overlap.mjs';
import { visionAvailable } from './adudir-vision.mjs';
import { projectGuides, readRules, safeFrameFor } from './adudir-rules.mjs';
import { TOOL_DIR } from './project-format.mjs';
import { mixInParts } from './adudir-mix-parts.mjs';
import { decodePath } from './url-path.mjs';
import { sealedFile } from './adudir-sealed.mjs';
import { lookChecks, lookSeams } from './adudir-look-checks.mjs';
import { SEAM_GREY_LINE, greysBesideBlends, withSeamGreys } from './adudir-film-checks.mjs';
import { shrinkLines, shrinkOf, videosOnScreen } from './adudir-video-display.mjs';
import { removeTree } from './remove-tree.mjs';

/** Two boxes overlap. */
const boxesMeet = (a, b) => Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);

const MEDIA = /\.(mp4|mov|m4v|webm|mkv|avi|png|jpe?g|webp|gif|mp3|wav|m4a|aac|ogg|flac)$/i;

export async function look(args, opts = {}) {
  const { film: target, at, range } = parseTarget(args);
  const rateSaid = await fpsSaidFor(target); // ADuDir: the film's frame rate, as render takes it
  if (MEDIA.test(target)) return lookMedia(target, at, range, opts);
  /* 总负责 11-13 (对比窗口 #13: 4 min 32 s, 10 min 21 s with --subtitles, saying nothing of why): where look's time went */
  const clock = { began: Date.now(), opened: 0, subtitles: 0, drawn: 0 };
  let s;
  try { s = await open(target, { root: opts.root, offline: opts.offline, network: opts.network, transparent: true, launch: opts.launch, stills: true }); }
  catch (e) { if (e instanceof FrameError) return { ok: false, lines: [`✗ ${e.message}`], files: [] }; throw e; }
  const { film, browser } = s;
  clock.opened = Date.now();
  const m = film.meta;
  /* a page without a duration has no end: it is looked at by a range or at a time */
  const end = m.duration ?? Infinity;
  const errors = [];
  const warnings = [];
  const files = [];
  const passed = [];
  /** 总负责 11-14 (#29): a clip showing but covered whole by an opaque one over it, by clip: the times and what covers it */
  const covered = new Map();
  /** ADuDir O1: lighter findings (`~`): words in the subtitle band beside a line, busy detail behind it */
  const notes = [];
  /** 对比窗口 #42: how many times smaller each video is shown, at most (noteShrink) */
  /** @type {Map<string, { shrink: number, t: number, w: number, vw: number }>} */
  const shrunk = new Map();
  /** Below the notes (`·`): words burned into video footage in the subtitle band, not ours to move (#30) */
  const infos = [];
  /** 总负责 11-14: what --checks and --seams print, a block of its own after the findings */
  const extra = [];
  /** Where a finding of this level is said: `overlap` (!), `band` (~), `info` (·) */
  const sink = (/** @type {string} */ level) => (level === 'overlap' ? warnings : level === 'info' ? infos : notes);
  const sounds = [];
  /** ADuDir O1: where the picture's words run into the subtitle line, per time looked at (--subtitles) */
  const overlaps = new Map();
  /** @type {Map<string, { cue: any, word: { page: string, sel: string, text: string } }>} subtitle lines saying the picture's words (#22) */
  const lookTwice = new Map();
  /** @type {{ count: number, html: (t: number) => string } | null} ADuDir R5: --subtitles (loadSubtitles) */
  let subtitles = null;
  /** ADuDir EP41 (c5 11-09): the picture as composited, measured (adudir-picture-overlap.mjs): the moments taken, and what was found at each */
  /** @type {{ t: number, png: Buffer, line: any[], dom: any[] }[]} */
  const pictureShots = [];
  /** @type {Map<number, any[]>} */
  const pictureAt = new Map();
  let measure = null, takeShots = false;
  const dir = outDir(homeFor(s.dir), 'look');
  const rel = shown;
  try {
    // The contract
    if (m.duration != null && !(Number.isFinite(m.duration) && m.duration > 0)) errors.push('film.duration, when set, must be a finite number of seconds > 0');
    if (m.duration == null && at == null && !range) throw new UsageError('this page has no duration, so it has no end: say what to look at, a range (adu-motion look 0-6) or a time (adu-motion look 2)');
    if (!(Number.isInteger(m.width) && m.width > 0 && Number.isInteger(m.height) && m.height > 0)) errors.push('film.width and film.height, when set, must both be positive whole numbers of CSS pixels');
    /* 23 11-13 (开放前清单 ⑥ live, September restored: 阿杜's whole-film look stopped at 6 「sound not found」): a closed
       template's own sound is one of its files (adudir-sealed.mjs), not on disk; the mix opens it (shared.mjs unsealedSounds) */
    for (const src of missingSounds(s.root, s.entry, m.sounds)) errors.push(`sound not found: ${src}`);
    /* a page plays no sound of its own: what it still lists in `audio` is heard nowhere until it is a clip */
    for (const page of await pagesWithAudio()) warnings.push(`${page}: window.film.audio is not played: a sound is a clip in composition.html`);
    const gpu = await film.gpu();
    if (SOFTWARE_GL.test(gpu)) warnings.push(`WebGL runs in software (${gpu}): slow, and pictures may differ from a GPU`);
    if (errors.length) return finish();
    /* 总负责 11-14: --checks and --seams look at nothing else (the subtitles only to know their band and lines) */
    const only = opts.checks || opts.seams;
    if (opts.subtitles || opts.checks) { const t = Date.now(); await loadSubtitles(only); clock.subtitles += Date.now() - t; }
    /* ADuDir O1: where subtitle lines go, every line drawn once (the layer made by drawing the first) */
    if (subtitles?.shown.length) {
      await subtitleAt(subtitles.shown[0].startMs / 1000);
      const lines = await subtitleZone(film.page, subtitles.shown, subtitles.html);
      /* the subtitle band: the frame's full width, from a little above the highest line to the bottom */
      if (lines) { const top = Math.max(0, lines.y - BAND_ABOVE); subtitles.zone = { x: 0, y: top, w: m.width, h: m.height - top }; subtitles.lines = lines; }
    }
    /* adudir-66 11-13 (#20): only where the subtitle band is, for `adu-motion captions` to say in page px */
    if (opts.bandOnly) {
      const lines = subtitles?.lines ?? null;
      return { ok: true, lines: [], files: [], stage: { w: m.width, h: m.height },
        band: subtitles?.zone ? { top: Math.round(subtitles.zone.y), bottom: m.height, linesTop: Math.round(lines?.y ?? subtitles.zone.y + BAND_ABOVE), linesBottom: Math.round((lines?.y ?? 0) + (lines?.h ?? 0)), above: BAND_ABOVE } : null };
    }
    /* ADuDir O1: `lint --subtitle-overlap`, every time a subtitle line is up, nothing else drawn */
    if (opts.overlapScan) { if (subtitles) await scanOverlaps(); return finish(); }
    if (only) {
      await subtitleAt(null);
      const say = (/** @type {string} */ line) => { if (!process.stderr.isTTY) process.stderr.write(`  ${line}\n`); };
      const t = Date.now();
      /** the seams of the main picture track, drawn as look draws (--seams; --checks holds their dissolves against its summary) */
      const seamsOf = async () => {
        const fps = Number(/([\d.]+)\s*fps/.exec(rateSaid ?? '')?.[1]) || 30;
        /* small: a sheet of forty seams of nine frames is one page given to the browser */
        const capture = async (/** @type {number} */ at) => { await film.seek(at); return film.capture({ format: 'jpeg', quality: 85, region: { x: 0, y: 0, width: m.width, height: m.height }, width: 320 }); };
        return lookSeams({ film, browser, m: { width: m.width, height: m.height, duration: m.duration }, dir, fps, capture, say });
      };
      let seamsRun = null;
      if (opts.checks) {
        if (!s.isFilm) warnings.push('--checks: the checks are of a film; look at the project (composition.html)');
        else {
          const r = await lookChecks({ film, m: { width: m.width, height: m.height, duration: m.duration }, s: { root: s.root, dir: s.dir, name: s.name }, subtitles, dir, asked: opts.film ? resolve(opts.film) : undefined, say, browser });
          /* 总指挥 11-21 (动效评测: titles changed by a dissolve, two lines of words on top of each other): a cut that
             dissolves is held against the summary too; its seams said with it, the sheet given */
          seamsRun = await seamsOf().catch((/** @type {Error} */ e) => { warnings.push(`接缝没有量成：${e.message}`); return null; });
          const greys = (seamsRun?.lines ?? []).filter((l) => SEAM_GREY_LINE.test(l));
          /* 总指挥 11-21: a grey seam the checks already hold as a 叠化 is the same two layers, counted once */
          warnings.push(...r.warnings); extra.push(...withSeamGreys(r.lines, greysBesideBlends(greys, r.blends ?? []).length)); files.push(...r.files);
          if (greys.length && !opts.seams) { extra.push(...greys); files.push(...(seamsRun?.files ?? [])); }
        }
      }
      if (opts.seams) {
        const r = seamsRun ?? await seamsOf();
        extra.push(...r.lines); files.push(...r.files);
      }
      clock.drawn = Date.now() - t;
      return finish();
    }

    const drawFrom = Date.now();
    try { await draw(); } catch (e) {
      if (!(e instanceof FrameError)) throw e;
      errors.push(e.message);
      film.problems.length = 0; // already part of the message
    }
    clock.drawn = Date.now() - drawFrom;
    /* ADuDir EP41: what the picture itself shows at the frames asked about (words in canvases, videos, images; faces) */
    const pictureSaid = new Set();
    if (subtitles) await measurePictures(pictureShots, (t, hit) => {
      const key = `${hit.level}\n${hit.where}\n${hit.page}\n${hit.sel}`;
      if (pictureSaid.has(key)) return;
      pictureSaid.add(key); sink(hit.level).push(pictureLine(fmt(t), hit, measure?.safe));
    });
    /* ADuDir O1: subtitle overlaps found while drawing, each once at the first time it was seen */
    if (subtitles) {
      /* a canvas whose detail was read as words: said once, as the words */
      for (const [t, hits] of overlaps) overlaps.set(t, hits.filter((hit) => !(hit.kind === 'canvas' && (pictureAt.get(t) ?? []).some((p) => p.page === hit.page && p.where !== 'safe' && p.where !== 'face' && boxesMeet(p.box, hit.box)))));
      for (const [t, hits] of overlaps) if (!hits.length) overlaps.delete(t);
      const said = new Set();
      for (const [t, hits] of [...overlaps].sort((a, b) => a[0] - b[0])) for (const hit of hits) {
        const key = `${hit.page}\n${hit.sel}\n${hit.text}`;
        if (said.has(key)) continue;
        said.add(key); sink(overlapLevel(hit)).push(overlapLine(t, hit));
      }
      for (const { cue, word } of lookTwice.values()) notes.push(repeatLine(cue, word));
      if (!overlaps.size && !pictureSaid.size) passed.push('no words in the picture run into the subtitle line at the times looked at');
      else if (overlaps.size) notes.push(`the boxes on the picture: the subtitle line (dashed yellow), the top of the subtitle band (thin dashed), words on the line (red), in the band or busy behind it (dashed orange); \`${process.env.ADUDIR_MOTION_RUN || 'adu-motion'} lint --subtitle-overlap\` lists every time it happens`);
    }
    const missing = await film.page.evaluate(() => [...(document.fonts ?? [])].filter((f) => f.status === 'error').map((f) => f.family)).catch(() => []);
    for (const family of new Set(missing)) errors.push(`font failed to load: ${family}`);
    /* what the person changed inside pages in Studio (composition.html `overrides`): said, so a page that draws differently
       from its source is not a surprise, and a change that lost its element (the page was rewritten) is caught */
    const edits = await film.page.evaluate(() => window.__filmOverrides?.() ?? []).catch(() => []);
    for (const clip of edits) {
      /* ADuDir (EP41 P1): what the film's author wrote (`by: "author"`: adu-motion edit) is the film as made, not a change in Studio */
      const fade = clip.fade && clip.fadeBy !== 'author' ? [`fades ${[clip.fade[0] > 0 && `in ${fmt(clip.fade[0])}`, clip.fade[1] > 0 && `out ${fmt(clip.fade[1])}`].filter(Boolean).join(', ')}`] : [];
      const person = clip.overrides.filter((o) => o.by !== 'author');
      if (fade.length || person.length) sounds.push(`✎ ${clip.id}  changed in Studio: ${[...fade, ...person.map((o) => `${o.at} ${[o.text != null && 'text', o.t && 'moved', o.s != null && 'scaled', o.r != null && 'rotated', ...Object.keys(o.style ?? {})].filter(Boolean).join(', ')}`)].join(' · ')}`);
      for (const o of clip.overrides) {
        if (clip.drawn && !o.found) warnings.push(`${clip.id}: ${o.by === 'author' ? 'the authored' : "the person's"} change to ${o.at} finds nothing in ${clip.src} any more; keep that element (and its id) in the page, or drop the entry from the clip's overrides`);
      }
    }
    return finish();
  } finally {
    await s.close();
  }

  /** ADuDir EP41 R5: --subtitles, the film's subtitles drawn over each frame looked at, as an export burns them in. */
  async function loadSubtitles(quiet = false) {
    if (!s.isFilm) { if (!quiet) warnings.push('--subtitles: subtitles belong to the film; look at the project (composition.html) to see them'); return; }
    const [{ subtitlesForExport }, { filmSubtitleFrameHtml, filmSubtitleFaceCss, filmSubtitleShown }] = await Promise.all([import('../studio/server/captions.mjs'), import('../studio/server/film-subtitle.mjs')]);
    const { cues, style, fonts } = await subtitlesForExport(s.root);
    if (!style.on) { if (!quiet) passed.push('subtitles are turned off in the project; no native subtitles drawn'); return; }
    if (!cues.length) { if (!quiet) warnings.push('--subtitles: the film has no subtitles yet (a .vtt beside a voice clip, with the same name)'); return; }
    const size = { w: m.width, h: m.height };
    /* a project font the style names, from the project's file (the film's page is served from the project's folder) */
    const faces = filmSubtitleFaceCss(fonts, style, (p) => `/${p.split('/').map(encodeURIComponent).join('/')}`);
    subtitles = { count: cues.length, faces, shown: filmSubtitleShown(cues, style).filter((c) => c.durMs > 0 && c.text?.trim()), html: (t) => filmSubtitleFrameHtml(cues, style, size, t * 1000) };
    if (!quiet) passed.push(`subtitles drawn over the frames (${cues.length} lines, the person's style)`);
  }
  /** The subtitle line of film second `t` over the picture (null: none), on top of every clip, as an export burns it in. */
  /**
   * ADuDir O1 · `lint --subtitle-overlap`: each subtitle line looked at from its start to its end (every `step` s), what runs
   * into it put together into stretches of time, each with a picture of its worst moment, boxed.
   */
  async function scanOverlaps() {
    const step = 0.25, end = Number.isFinite(m.duration) ? m.duration : Infinity;
    const [from, to] = range ? [range[0], Math.min(range[1], end)] : [0, end];
    const times = [...new Set(subtitles.shown.flatMap((cue) => {
      const a = Math.max(from, cue.startMs / 1000 + 0.04), b = Math.min(to, (cue.startMs + cue.durMs) / 1000 - 0.04);
      if (!(b >= a)) return [];
      const out = [];
      for (let t = a; t < b; t += step) out.push(Number(t.toFixed(3)));
      out.push(Number(b.toFixed(3)));
      return out;
    }))].sort((x, y) => x - y);
    /* one finding per element, its lines put together (a scrolling list's rows, a word split by <b>), and per level */
    /** @type {Map<string, { hit: any, texts: Set<string>, times: number[], worst: { t: number, area: number } }>} */
    const found = new Map();
    /* EP41 (report §4.6): a subtitle saying what the picture already says in words; each line looked at once a second */
    /** @type {Map<string, { cue: any, word: { page: string, sel: string, text: string } }>} */
    const twice = new Map();
    const lastAsked = new Map(), lastTaken = new Map();
    let told = Date.now();
    for (const [i, t] of times.entries()) {
      if (!process.stderr.isTTY && Date.now() - told > 5000) { process.stderr.write(`  checked ${i}/${times.length} moments a subtitle line is up…\n`); told = Date.now(); }
      await film.seek(Math.min(t, end - 1e-3));
      const cue = subtitles.shown.find((c) => t * 1000 >= c.startMs && t * 1000 < c.startMs + c.durMs);
      if (cue && !(t - (lastAsked.get(cue.startMs) ?? -Infinity) < 1)) {
        lastAsked.set(cue.startMs, t);
        for (const word of await wordsNow(film.page)) if (repeats(cue.text, word.text)) twice.set(`${cue.startMs}\n${word.page}\n${word.sel}`, { cue, word });
      }
      /* EP41 (c5 11-09): the picture as composited, a moment a second of each line, before the line is drawn over it */
      let shot = null;
      if (cue && !(t - (lastTaken.get(cue.startMs) ?? -Infinity) < PIXEL_STEP)) { shot = await takePicture(t); if (shot) lastTaken.set(cue.startMs, t); }
      await subtitleAt(t);
      try {
        const rects = await subtitleRects(film.page);
        const now = await overlapsNow(film.page, rects, subtitles.zone);
        if (shot) shot.line = rects;
        for (const hit of now) {
          const key = `${overlapLevel(hit)}\n${hit.page}\n${hit.sel}`, seen = found.get(key) ?? { hit, texts: new Set(), times: [], worst: { t, area: 0 } };
          if (hit.text) seen.texts.add(hit.text);
          if (seen.times.at(-1) !== t) seen.times.push(t);
          if (hit.area > seen.worst.area) { seen.worst = { t, area: hit.area }; seen.hit = hit; }
          found.set(key, seen);
        }
      } finally { await subtitleAt(null); }
    }
    /* what the pixels show (canvases, videos, pictures, faces, the safe frame), each element's moments put together */
    await measurePictures(pictureShots, (t, hit) => {
      const key = `${hit.level}\npicture:${hit.where}\n${hit.page}\n${hit.sel}`, seen = found.get(key) ?? { hit, texts: new Set(), times: [], worst: { t, area: -1 } };
      if (hit.text) seen.texts.add(hit.text);
      if (seen.times.at(-1) !== t) seen.times.push(t);
      if (hit.area > seen.worst.area) { seen.worst = { t, area: hit.area }; seen.hit = hit; }
      found.set(key, seen);
    });
    /* a canvas whose busy detail was read as words: said once, as the words */
    for (const [key, f] of found) {
      if (f.hit.kind !== 'canvas') continue;
      const read = [...found.values()].some((p) => p.hit.pixels && p.hit.kind === 'words' && (p.hit.where === 'line' || p.hit.where === 'zone') && p.hit.page === f.hit.page && p.times.some((t) => f.times.includes(t)));
      if (read) found.delete(key);
    }
    for (const { cue, word } of twice.values()) notes.push(repeatLine(cue, word));
    /* each finding's stretches of time (moments a step apart are one stretch), overlaps first, each with its worst picture */
    const issues = [...found.values()].sort((x, y) => (overlapLevel(x.hit) === overlapLevel(y.hit) ? x.times[0] - y.times[0] : overlapLevel(x.hit) === 'overlap' ? -1 : 1));
    const pictures = new Map();
    for (const issue of issues) {
      const spans = [];
      for (const t of issue.times) { const last = spans.at(-1); if (last && t - last[1] <= step * 2 + 0.1) last[1] = t; else spans.push([t, t]); }
      /* a mark on screen the whole film (a HUD's corner) is said once, first to last, not moment by moment */
      const when = issue.hit.pixels && spans.length > 6 ? `${fmt(spans[0][0])}–${fmt(spans.at(-1)[1])} (${spans.length} stretches)`
        : spans.map(([a, b]) => (a === b ? fmt(a) : `${fmt(a)}–${fmt(b)}`)).join(', ');
      /* a picture of each finding's worst moment (one picture serves every finding of that moment) */
      let picture = pictures.get(issue.worst.t);
      if (!picture && pictures.size < 60) {
        await film.seek(Math.min(issue.worst.t, end - 1e-3)); await subtitleAt(issue.worst.t); await markOverlaps(issue.worst.t);
        try { picture = join(dir, `overlap-${fmt(issue.worst.t)}.png`); writeFileSync(picture, await film.capture({ format: 'png' })); files.push(picture); pictures.set(issue.worst.t, picture); }
        finally { await subtitleAt(null); }
      }
      const said = (issue.hit.pixels ? pictureLine(when, issue.hit, measure?.safe) : overlapLine(when, issue.hit, Math.max(1, issue.texts.size))) + (picture ? ` (worst at ${fmt(issue.worst.t)})` : '');
      sink(overlapLevel(issue.hit)).push(said);
    }
    const hard = issues.filter((issue) => overlapLevel(issue.hit) === 'overlap').length;
    if (!issues.length) passed.push(`no words in the picture run into a subtitle line or sit in the subtitle band (${times.length} moments over ${subtitles.shown.length} lines checked)`);
    else notes.push(`${times.length} moments over ${subtitles.shown.length} lines checked: ${hard} overlap${hard === 1 ? '' : 's'} (!), ${issues.length - hard} lighter (~, or · for words burned into video footage: in the subtitle band, busy behind it${measure?.safe ? ', on a face or outside the safe frame' : ' or on a face'}); the pictures box the subtitle line (dashed yellow), the band's top (thin dashed), what runs into the line (red), what sits in the band (dashed orange)`);
  }
  /** ADuDir EP41 (c5 11-09): whether the picture is measured (macOS; ADUDIR_PICTURE_CHECK=0 turns it off) and the rules' safe frame. */
  function pictureCheck() {
    if (measure) return measure;
    const why = process.env.ADUDIR_PICTURE_CHECK === '0' ? 'ADUDIR_PICTURE_CHECK=0' : !visionAvailable() ? 'it needs macOS (Vision)' : null;
    let safe = null;
    /* the safe frame only when the person asked for it (用户 11-09): an upright film with 安全框 or 竖屏遮挡区 among its guides */
    try { safe = safeFrameFor(readRules(s.root).rules.layout, { w: m.width, h: m.height }, projectGuides(s.root)); } catch { /* no rules: no safe frame */ }
    measure = { on: !why, why, safe };
    if (why) notes.push(`the picture as composited was not measured (${why}): words in canvases, videos and pictures, and faces, were judged by the pages' DOM alone`);
    return measure;
  }
  /** The picture now, the subtitle line not drawn yet: a moment to measure. */
  async function takePicture(t) {
    if (!pictureCheck().on) return null;
    /* the page's own words now: not said again from the pixels (the DOM check says them, better) */
    /* at least 1600 px on the long side: Vision misses words in a small picture (a 640 × 360 film's 30 px title) */
    const k = Math.min(3, Math.max(1, 1600 / Math.max(m.width, m.height)));
    const { data } = await film.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: m.width, height: m.height, scale: k }, fromSurface: true });
    const shot = { t, png: Buffer.from(data, 'base64'), line: [], dom: (await textBoxesNow(film.page)).map((w) => w.box) };
    pictureShots.push(shot);
    return shot;
  }
  /**
   * The moments taken, read by Vision at once; each finding named (the film drawn at its moment again) and handed to `add`.
   * @param {{ t: number, png: Buffer, line: any[], dom: any[] }[]} shots @param {(t: number, hit: any) => void} add
   */
  async function measurePictures(shots, add) {
    if (!shots.length) return;
    let seen;
    if (!process.stderr.isTTY) process.stderr.write(`  measuring ${shots.length} picture(s) as composited (words, faces)…\n`);
    try { seen = await readFrames(shots.map((x) => x.png)); } catch (e) { notes.push(`the picture as composited was not measured: ${e.message}`); return; }
    /* 总负责 11-14: a picture Vision still could not read after reading it again twice is said, never taken for one without words */
    const unread = shots.filter((_, i) => seen[i]?.error).map((x) => fmt(x.t));
    if (unread.length) notes.push(`Vision could not read ${unread.length} of the ${shots.length} picture(s) as composited, though read three times (${unread.slice(0, 6).join(', ')}${unread.length > 6 ? ' …' : ''}): their words and faces were not measured — not "none there"; look again (or at those times)`);
    for (const [i, shot] of shots.entries()) {
      let hits = pictureHits(seen[i], { stage: { w: m.width, h: m.height }, line: shot.line, zone: subtitles?.zone ?? null, safe: measure?.safe ?? null, dom: shot.dom });
      if (!hits.length) continue;
      await film.seek(Math.min(shot.t, end - 1e-3));
      const top = shot.line.length ? Math.min(...shot.line.map((r) => r.y)) : m.height;
      /* words read under a dark layer are faint: not said (a4 11-08: s09's card sea calmed by #seaFade) */
      const contrast = await film.page.evaluate(boxContrast, { image: shot.png.toString('base64'), boxes: hits.map((h) => h.box), stage: { w: m.width, h: m.height } }).catch(() => hits.map(() => 255));
      hits = hits.filter((h, j) => h.kind === 'face' || contrast[j] >= FAINT);
      if (!hits.length) continue;
      const words = await textBoxesNow(film.page);
      for (const hit of hits) Object.assign(hit, await whatIsAt(film.page, hit.box, { skip: SUBTITLE_LAYER, words }), { pixels: true, top });
      /* adudir-66 11-13 (#14): what a page marks data-film-decor (a grid, an ornament) takes no part */
      hits = hits.filter((h) => !h.decor);
      /* #30: words in a video clip's own pixels (footage with its old subtitles burned in) are one level lower */
      for (const hit of hits) hit.level = footageLevel(hit);
      if (!hits.length) continue;
      pictureAt.set(shot.t, hits);
      for (const hit of hits) add(shot.t, hit);
    }
  }
  /** ADuDir O1: the picture's words (or canvas detail) under the subtitle line now, noted and boxed on the picture */
  /* adudir-66 11-13 (#22): look --subtitles says a line repeating the picture's words too (lint --subtitle-overlap did,
     look did not), at the frames it looks at, before the line is drawn over them */
  async function noteRepeats(t) {
    const cue = subtitles.shown.find((c) => t * 1000 >= c.startMs && t * 1000 < c.startMs + c.durMs);
    if (!cue) return;
    for (const word of await wordsNow(film.page)) if (repeats(cue.text, word.text)) lookTwice.set(`${cue.startMs}\n${word.page}\n${word.sel}`, { cue, word });
  }
  async function markOverlaps(t, shot = null) {
    const rects = await subtitleRects(film.page);
    const hits = await overlapsNow(film.page, rects, subtitles.zone);
    if (shot) shot.line = rects;
    const seen = (pictureAt.get(t) ?? []).filter((hit) => hit.where !== 'safe');
    if (seen.length && !hits.length) { await film.page.evaluate(([id, html]) => { document.getElementById(id)?.insertAdjacentHTML('beforeend', html); }, [SUBTITLE_LAYER, overlapBoxesHtml(rects, seen, subtitles.zone)]); return; }
    if (!hits.length) return;
    /* one frame looked at: the frame drawn between (for the same-picture check) is not one the agent asked about */
    if (at == null || Math.abs(t - Math.min(Math.max(0, at), end - 1e-3)) < 1e-6) overlaps.set(t, hits);
    await film.page.evaluate(([id, html]) => { document.getElementById(id)?.insertAdjacentHTML('beforeend', html); }, [SUBTITLE_LAYER, overlapBoxesHtml(rects, [...hits, ...seen], subtitles.zone)]);
  }
  function subtitleAt(t) {
    if (!subtitles) return null;
    return film.page.evaluate(async ([html, faces]) => {
    let el = document.getElementById('__adudir_look_subtitles');
    if (!el) {
      el = document.createElement('div');
      el.id = '__adudir_look_subtitles';
      el.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483647;pointer-events:none';
      document.body.append(el);
      if (faces) { const sheet = document.createElement('style'); sheet.textContent = faces; document.head.append(sheet); }
    }
    el.innerHTML = html;
    /* laid out now, so a font the line needs starts loading before fonts.ready is asked */
    void el.offsetHeight;
    await document.fonts?.ready;
    }, [t == null ? '' : subtitles.html(t), subtitles.faces]);
  }

  async function draw() {
    const dur = end;
    /** @type {(() => void) | null} */
    let onShot = null;
    const clamp = (t) => Math.min(Math.max(0, t), dur - 1e-3);
    // PNG with alpha: a page meant as a layer (white type, nothing behind it) is judged by what it draws, not by a
    // default white it never asked for. ADuDir R5: with --subtitles, the line of that moment over it, taken away after.
    const shoot = async (t) => {
      onShot?.();
      await film.seek(clamp(t));
      await noteShrink(clamp(t));
      if (takeShots && s.isFilm) await noteCovered(clamp(t));
      if (!subtitles) return film.capture({ format: 'png' });
      const shot = takeShots ? await takePicture(clamp(t)) : null;
      if (takeShots) await noteRepeats(clamp(t));
      await subtitleAt(clamp(t));
      try { await markOverlaps(clamp(t), shot); return await film.capture({ format: 'png' }); } finally { await subtitleAt(null); }
    };

    if (at != null) {
      // One frame at full size, and the same frame again after another one: it must not change.
      const t = clamp(at);
      if (at >= dur) warnings.push(`${fmt(at)} is past the film's end (${fmt(dur)}): its last frame is drawn`);
      takeShots = true;
      const png = await shoot(t);
      const videosA = await videosShown();
      takeShots = false;
      const file = join(dir, `${fmt(t)}.png`);
      writeFileSync(file, png);
      files.push(file);
      /* another frame between: half the film away, or a second on for a page with no end */
      await shoot(Number.isFinite(dur) ? (t < dur / 2 ? t + dur / 2 : t - dur / 2) : t + 1);
      const again = await shoot(t);
      if (await compare([[t, png, again, videosA, await videosShown()]], 'png')) passed.push('drawn again after another frame: same picture');
    } else {
      if (range && range[0] >= dur) throw new UsageError(`range ${fmt(range[0])}-${fmt(range[1])} starts at or after the film's end (${fmt(dur)})`);
      if (range && range[1] > dur) warnings.push(`${fmt(range[0])}-${fmt(range[1])} runs past the film's end (${fmt(dur)}): the sheet stops there`);
      const [from, to] = range ? [clamp(range[0]), Math.min(range[1], dur)] : [0, dur];
      const count = Math.max(1, Math.round(opts.count ?? 12));
      // upstream #354: both ends of the film or range (a page changing only near its end was never drawn twice)
      const times = sheetTimes(from, to, count).map(clamp);
      // Twice, each time in its own shuffled order, the way a person scrubs: a frame that depends on what was
      // drawn before it shows up as two different pictures.
      const cut = new Map();
      /* adudir-66 11-13 (#19): a frame whose page throws is said (✗, its time) and drawn on the sheet as a red cell; the
         other frames are drawn and checked as ever (one bad frame no longer took the whole sheet with it) */
      const failed = new Map();
      /* each pass's videos on screen, per t (#28) */
      const videos = [new Map(), new Map()];
      const pass = async (order, scan, seen) => {
        const out = new Map();
        takeShots = scan;
        try {
          for (const t of order) {
            if (failed.has(t)) { out.set(t, null); continue; }
            try { out.set(t, await shoot(t)); }
            catch (e) {
              if (!(e instanceof FrameError)) throw e;
              failed.set(t, e.message); out.set(t, null); film.problems.length = 0;
              errors.push(`frame ${fmt(t)}: ${e.message}`);
              continue;
            }
            seen.set(t, await videosShown());
            if (scan) await scanText(t, cut);
          }
        } finally { takeShots = false; }
        return out;
      };
      /* an agent's shell shows nothing until the command ends: say what is being done, so a long look never looks hung */
      if (!process.stderr.isTTY) process.stderr.write(`  drawing ${count} frames twice (${fmt(from)}–${fmt(to)}) and mixing the sound…\n`);
      /* ADuDir (AD-17): an assistant's look, as progress events: frames drawn of the two passes */
      const ev = opts.events ?? null;
      let looked = 0;
      ev?.emit('started', { out: null, range: range ? [from, to] : null, frames: count * 2, fps: null, reused: 0 }, `开始检查：${count} 个时刻，各画两次`);
      ev?.emit('stage', { stage: 'drawing' }, '抽帧');
      onShot = () => { looked++; ev?.emit('progress', { done: looked, total: count * 2, rate: null, etaS: null }, `抽帧 ${looked}/${count * 2}`); };
      const first = await pass(shuffled(times, 1), true, videos[0]);
      const second = await pass(shuffled(times, 2), false, videos[1]);
      const shots = times.map((t) => ({ t, png: first.get(t) ?? null, error: failed.get(t) ?? null }));
      const drawn = shots.filter((x) => x.png);
      if (await compare(drawn.map((x) => [x.t, x.png, second.get(x.t), videos[0].get(x.t), videos[1].get(x.t)]), 'png')) passed.push(`${drawn.length} frames drawn twice, in two shuffled orders: same t, same picture`);
      if (new Set(drawn.map((x) => hash(x.png))).size === 1 && drawn.length > 1) warnings.push('every frame looks the same: frame(t) may not draw anything that changes with t');
      /* text cut off in two frames or more: once can be text on its way in */
      for (const [key, seen] of cut) {
        if (seen.times.length < 2) continue;
        const when = seen.times.sort((x, y) => x - y).map(fmt);
        warnings.push(`text cut off ${seen.why === 'edge' ? 'by the edge of the frame' : 'by its box'} at ${when.length > 4 ? `${when.slice(0, 3).join(', ')} … (${when.length} frames)` : when.join(', ')}: "${seen.text}" (${key.split('\n')[1]} in ${seen.page})`);
      }
      onShot = null;
      opts.events?.emit('stage', { stage: 'checks' }, '检查切点');
      await checkCuts(from, to, failed);
      await checkOverlaps();
      opts.events?.emit('stage', { stage: 'sound' }, '声音');
      const wave = await waveform(s, from, to);
      const marks = joinPieces(m.sounds).filter((c) => (c.at ?? 0) >= from && (c.at ?? 0) < to).map((c) => ({ t: c.at ?? 0, name: basename(c.src) }));
      const file = join(dir, `${Number(from.toFixed(3))}-${fmt(to)}.png`);
      writeFileSync(file, await sheet(browser, shots.map((x) => ({ ...x, png: x.png ? cellPicture(x.png, dir) : null })), m, from, to, wave, marks));
      files.push(file);
      /* 补齐方案 3 (总负责 11-13): each frame whole too, after the sheet, to look at closely (an assistant given more pictures) */
      if (opts.frames) for (const x of drawn) { const one = join(dir, `${Number(from.toFixed(3))}-${fmt(to)}-at-${Number(x.t.toFixed(3))}.png`); writeFileSync(one, x.png); files.push(one); }
    }
    sounds.push(...await listSounds(s, m, at != null ? [at, at] : range ?? [0, end], warnings));
    /* ADuDir (EP41 P1): cues a rewritten line put in doubt, or whose anchor is gone (adudir-cues.mjs) */
    warnings.push(...cueWarnings(s.dir));
    if (s.loudness) sounds.push(s.loudness);
  }

  /* every web page drawn in this frame, checked for text a viewer cannot read whole */
  async function scanText(t, cut) {
    for (const frame of film.page.frames()) {
      const owner = await frame.frameElement().catch(() => null);
      if (owner && !(await owner.evaluate((el) => getComputedStyle(el).visibility !== 'hidden' && Number(getComputedStyle(el).opacity) > 0.05).catch(() => false))) continue;
      const isPage = await frame.evaluate(() => Boolean(window.film && typeof window.film.frame === 'function')).catch(() => false);
      /* the film itself is no page of words: its clips are */
      if (!isPage || (s.isFilm && frame === film.page.mainFrame())) continue;
      const found = await frame.evaluate(cutText).catch(() => []);
      const page = decodePath(new URL(frame.url()).pathname).replace(/^\//, '') || s.entry;
      for (const f of found) {
        const key = `${f.why}\n${f.sel}\n${page}`;
        const seen = cut.get(key) ?? { why: f.why, text: f.text, page, times: [] };
        if (!seen.times.includes(t)) seen.times.push(t);
        cut.set(key, seen);
      }
    }
  }

  /* the web pages of the film (its clips, or the page itself) that still set window.film.audio, each once */
  async function pagesWithAudio() {
    const pages = new Set();
    for (const frame of film.page.frames()) {
      if (s.isFilm && frame === film.page.mainFrame()) continue;
      if (await frame.evaluate(() => Boolean(window.film && 'audio' in window.film)).catch(() => false)) {
        pages.add(decodePath(new URL(frame.url()).pathname).replace(/^\//, '') || s.entry);
      }
    }
    return [...pages];
  }

  /* clips on one track follow each other: one that starts before the one before it ends (by more than the
     millisecond rounding can make, SPEC) is a mistake in composition.html, and what plays there is undefined */
  async function checkOverlaps() {
    const spans = await film.page.evaluate(() => window.__filmSpans?.() ?? []).catch(() => []);
    const byTrack = new Map();
    for (const s of spans) if (Number.isFinite(s.at) && Number.isFinite(s.end)) byTrack.set(s.track, [...(byTrack.get(s.track) ?? []), s]);
    const found = [];
    for (const [track, list] of byTrack) {
      list.sort((a, b) => a.at - b.at);
      for (let i = 1; i < list.length; i += 1) {
        const before = list[i - 1], clip = list[i];
        if (clip.at < before.end - 0.001) found.push(`track ${track}: ${clip.id} starts at ${fmt(clip.at)}, before ${before.id} ends (${fmt(before.end)})`);
      }
    }
    if (found.length) warnings.push(`clips overlap on a track (clips on one track follow each other; move one, or put it on a track of its own): ${found.slice(0, 5).join('; ')}${found.length > 5 ? ` and ${found.length - 5} more` : ''}`);
  }

  /* each picture of a project halfway through its time (its ends may fade from or to black, drawn by the page): a flat
     picture there is a page or media that did not draw */
  async function checkCuts(from, to, failed = new Map()) {
    const cuts = await film.page.evaluate(() => window.__filmCuts?.() ?? []).catch(() => []);
    const flat = [];
    for (const c of cuts.slice(0, 60)) {
      const t = c.at + (Math.min(c.end, end) - c.at) / 2;
      if (t < from || t >= Math.min(to, c.end, end)) continue;
      /* adudir-66 11-13 (#19): a clip whose page throws there is said once, like a frame of the sheet; the sheet is still drawn */
      try { await film.seek(t); }
      catch (e) {
        if (!(e instanceof FrameError)) throw e;
        film.problems.length = 0;
        if (![...failed.values()].includes(e.message)) { failed.set(t, e.message); errors.push(`frame ${fmt(t)}: ${e.message}`); }
        continue;
      }
      if (await spread(browser, await film.capture({ format: 'png' })) < 6) flat.push(`${fmt(t)} (${c.id})`);
    }
    if (flat.length) warnings.push(`the picture is one flat color halfway through ${flat.length === 1 ? 'a clip' : 'clips'}: ${flat.join(', ')}; if that is not meant, its page or media drew nothing there`);
  }

  /** adudir-66 11-13 (对比窗口 #28): what is on screen now, top first: videos with the frame each presented, pages with
   *  their boxes (timeline.mjs __filmShownNow) */
  async function videosShown() {
    return film.page.evaluate(() => window.__filmShownNow?.() ?? null).catch(() => null);
  }

  async function compare(pairs, ext) {
    const bad = [];
    /** @type {string[]} */
    const why = [];
    for (const [t, a, b, va, vb] of pairs) {
      if (hash(a) === hash(b)) continue;
      if (await blockDiff(browser, a, b) <= SAME_LIMIT) continue; // anti-aliasing noise on text and edges, not the film
      if (!bad.length) { writeFileSync(join(dir, `${fmt(t)}-a.${ext}`), a); writeFileSync(join(dir, `${fmt(t)}-b.${ext}`), b); }
      bad.push(t);
      why.push(...whatDiffers(t, va, vb, await diffBox(browser, a, b)));
    }
    if (bad.length) {
      const t = bad[0];
      errors.push(`the same t drew two different pictures at ${bad.sort((x, y) => x - y).map(fmt).join(', ')}\n`
        + `        compare ${rel(join(dir, `${fmt(t)}-a.${ext}`))} with ${rel(join(dir, `${fmt(t)}-b.${ext}`))}\n`
        + (why.length ? `${why.map((w) => `        ${w}`).join('\n')}\n` : '')
        /* #28 (竖屏真的好吗 w04): a fillStyle left by one frame made the next frames' erases (clearHole) take less */
        + (why.some((w) => w.includes('is drawn by')) ? '        a page\'s canvas may carry its state into the next frame: a fillStyle, globalAlpha, globalCompositeOperation or\n'
          + '        clip set outside save()/restore() (an erase by fill() with destination-out then takes only as much as that\n'
          + '        leaves it); set what each drawing needs every frame\n' : '')
        + '        something besides t decides the picture: a clock, unseeded randomness, state kept between calls,\n'
        + '        a tween that took its start value from the screen (use fromTo), or media still seeking');
    }
    return bad.length === 0;
  }

  /* the pictures showing at `t` that one over them hides whole (timeline.mjs __filmCovered) */
  /** 对比窗口 #42: each video shown much smaller than its picture, the most it is and when (shrinkLines, in finish) */
  async function noteShrink(/** @type {number} */ t) {
    for (const v of await film.page.evaluate(videosOnScreen).catch(() => [])) {
      if (!(v.vw > 0 && v.vh > 0)) continue;
      const k = shrinkOf(v, v.vw, v.vh), was = shrunk.get(v.path);
      if (!was || k > was.shrink) shrunk.set(v.path, { shrink: k, t, w: v.w, vw: v.vw });
    }
  }

  async function noteCovered(t) {
    for (const x of await film.page.evaluate(() => window.__filmCovered?.() ?? []).catch(() => [])) {
      const seen = covered.get(x.id) ?? { ...x, times: [] };
      seen.times.push(t);
      covered.set(x.id, seen);
    }
  }

  /**
   * #28: of two pictures of `t` that differ, where and by what: a video that presented another frame the second time
   * (named, with both frames); else, every video the same frame both times, the area that differs and the pages drawn
   * over it (top first), with what most often keeps state between frames in a page. Nothing without the host's answer.
   * @param {number} t @param {any[] | null | undefined} va @param {any[] | null | undefined} vb
   * @param {{ x: number, y: number, w: number, h: number } | null} box
   */
  function whatDiffers(t, va, vb, box) {
    if (!Array.isArray(va) || !Array.isArray(vb)) return [];
    const s = (/** @type {number | null} */ x) => (Number.isFinite(x) ? `${Number(/** @type {number} */ (x).toFixed(3))}s` : '?');
    const videos = va.filter((x) => x.kind === 'video');
    const other = videos.flatMap((x) => {
      const y = vb.find((v) => v.id === x.id);
      if (!y || !Number.isFinite(x.media) || !Number.isFinite(y.media) || Math.abs(x.media - y.media) < 0.0005) return [];
      return [`at ${fmt(t)}: video ${x.id} (${x.src}) showed its frame at ${s(x.media)} one time and ${s(y.media)} the other (sought ${s(x.want)})`];
    });
    if (other.length) return other;
    const where = box ? `x ${Math.round(box.x)}–${Math.round(box.x + box.w)}, y ${Math.round(box.y)}–${Math.round(box.y + box.h)}` : 'the picture';
    const meets = (r) => !box || (r && r.x < box.x + box.w && box.x < r.x + r.w && r.y < box.y + box.h && box.y < r.y + r.h);
    const pages = va.filter((x) => x.kind === 'page' && meets(x.rect)).map((x) => `${x.src} (${x.id})`);
    return [
      ...(videos.length ? [`at ${fmt(t)}: every video showed the same frame both times (${videos.map((x) => `${x.id} ${s(x.media)}`).join(', ')}): not the video`] : []),
      `at ${fmt(t)}: what differs (${where}) is drawn by ${pages.length ? `a page over it: ${pages.join(', ')} (top first)` : 'a page'}`,
    ];
  }

  function finish() {
    for (const [id, x] of covered) {
      const when = x.times.sort((a, b) => a - b).map(fmt);
      warnings.push(`${id} (track ${x.track}) is covered whole by ${x.by} (track ${x.byTrack}, over it, not see-through) at ${when.length > 4 ? `${when.slice(0, 3).join(', ')} … (${when.length} frames)` : when.join(', ')}: none of it shows. Put it over: adu-motion edit '{"op":"move","clip":"${id}","track":${x.byTrack}}' (when that track is free then) or "top"`);
    }
    for (const p of standingProblems(film)) errors.push(`${p.kind === 'request' ? 'request' : 'page'}: ${p.message}`);
    notes.push(...shrinkLines(shrunk));
    const n = m.sounds.length;
    const head = `film  ${m.width}×${m.height} · ${m.duration != null ? fmt(m.duration) : 'no duration'} · ${n} sound${n === 1 ? '' : 's'}${rateSaid ? ` · ${rateSaid}` : ''}`;
    const lines = [head, ...sounds, ...errors.map((e) => `✗ ${e}`), ...warnings.map((w) => `! ${w}`), ...notes.map((n) => `~ ${n}`), ...infos.map((n) => `· ${n}`), ...extra, timingLine(clock),
      ...(errors.length ? [] : passed.map((p) => `✓ ${p}`)), ...files.map((f) => `→ ${rel(f)}`)];
    return { ok: errors.length === 0, lines, files };
  }
}

/** The film's sounds in the order they start, each with where it ends on the film. */
function joinPieces(list = []) {
  return [...list].sort((x, y) => (x.at ?? 0) - (y.at ?? 0))
    .map((c) => ({ ...c, end: c.to != null ? (c.at ?? 0) + (c.to - (c.from ?? 0)) / (c.speed ?? 1) : null }));
}

/**
 * The sounds that play in [a, b]: where each starts, how long it plays, how loud it peaks; a file used three times or
 * more is one line with how many times. Each file's stretch at each volume is measured once (EP41: 467 effects from 37
 * files). A sound is said to be hard to hear when it peaks 30 dB or more under the voice and music it plays over (not
 * under a fixed level: a soft swipe under quiet music is heard), and each file is said once, with how many times.
 */
async function listSounds(s, m, [a, b], warnings) {
  /* EP41 (c5): each file's facts and each stretch's peak asked side by side (467 effects from 37 files were asked one
     after another: 7 s), and kept in the project by the file's version, so the next look asks only what changed */
  const keep = peakKeep(s.root);
  const limit = lanesOf(Math.max(2, Math.min(8, availableParallelism() - 2)));
  const version = (file) => { try { const st = statSync(file); return `${st.mtimeMs}:${st.size}`; } catch { return ''; } };
  /** @type {Map<string, Promise<{ source: number, audio: boolean }>>} */
  const facts = new Map();
  const factsOf = (file) => {
    if (!facts.has(file)) {
      const key = `facts\0${file}\0${version(file)}`;
      facts.set(file, keep.has(key) ? Promise.resolve(keep.get(key)) : limit(async () => {
        const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type', '-of', 'json', file]);
        const f = (() => { try { return JSON.parse(probe.stdout); } catch { return {}; } })();
        const got = { source: Number(f.format?.duration) || 0, audio: !f.streams || f.streams.some((st) => st.codec_type === 'audio') };
        if (probe.ok) keep.set(key, got);
        return got;
      }));
    }
    return facts.get(file);
  };
  /** @type {Map<string, Promise<number>>} */
  const peaks = new Map();
  const peakOf = (file, from, to, volume, source) => {
    const key = `peak\0${file}\0${version(file)}\0${from}\0${to}\0${volume}`;
    if (!peaks.has(key)) {
      peaks.set(key, keep.has(key) ? Promise.resolve(keep.get(key) ?? NaN) : limit(async () => {
        /* a short file is read whole and trimmed after decoding (an input seek into a 60 ms FLAC decodes nothing: it read
           as silent, EP41 F9); a long one is sought to the used part, so a minute from deep inside a recording does not
           decode it all */
        const short = source <= 60;
        const seek = short || !(from > 0) ? [] : ['-ss', String(from)];
        const span = short ? [] : to != null ? ['-t', String(Math.max(0, to - from))] : [];
        const trim = short && (from > 0 || to != null) ? `atrim=start=${from}${to != null ? `:end=${to}` : ''},` : '';
        const stats = await run('ffmpeg', ['-hide_banner', '-nostats', '-loglevel', 'info', ...seek, ...span, '-i', file, '-vn',
          '-af', `${trim}volume=${volume},astats=metadata=0`, '-f', 'null', '-']);
        const peak = Number((/Overall[\s\S]*?Peak level dB:\s*(-?[\d.]+|-inf)/.exec(stats.stderr) ?? [])[1] ?? NaN);
        /* kept as null when silent (JSON has no -Infinity) */
        if (stats.ok) keep.set(key, Number.isFinite(peak) ? peak : null);
        return peak;
      }));
    }
    return peaks.get(key);
  };
  /* each sound's facts and peak asked for all at once; read in the film's order below */
  const asked = joinPieces(m.sounds).map(async (c) => {
    checkSound(c);
    const file = c?.src ? fileOf(s.root, s.entry, c.src) : '';
    if (!c?.src || !existsSync(file)) return null;
    const f = await factsOf(file);
    if (!f.audio) return null;
    const at = c.at ?? 0, from = c.from ?? 0;
    const length = Math.max(0, Math.min(c.to ?? f.source, f.source) - from) / (c.speed ?? 1);
    if (at > b || at + length < a) return null;
    return { c, at, length, peak: await peakOf(file, from, c.to, c.volume ?? 1, f.source) };
  });
  const answers = await Promise.all(asked);
  keep.save();
  const heard = [];
  for (const one of answers) {
    if (!one) continue;
    const { c, at, length, peak } = one;
    const name = c.src.replace(/^\//, '');
    /* a sound that ducks under the voice is that much lower in the mix: counted at its level between words (the louder) */
    let duck = 0;
    try { duck = parseDuck(c.duck)?.pause ?? 0; } catch { /* an unreadable duck is said where the film is read */ }
    heard.push({ name, at, length, peak, inMix: peak + duck, role: clipKind(name) === 'video' ? 'footage' : soundRole(name) });
    /* EP41 F15: ducked twice, by its duck and by a volume envelope that dips (the old way of ducking) */
    if (c.duck !== undefined && Array.isArray(c.envelope) && c.envelope.length) {
      const gains = c.envelope.map((p) => p[1]), top = Math.max(...gains), low = Math.min(...gains);
      if (top > 0 && low <= top * 0.7) warnings.push(`${c.clip ?? name} ducks under the voice (data-adudir-duck) and its volume envelope dips ${Math.round(-20 * Math.log10(Math.max(1e-3, low / top)))} dB too: ducked twice where the voice speaks. Duck with data-adudir-duck alone (adu-motion duck); keep the envelope for a hand touch here and there`);
    }
  }
  /* the lines: a file used three times or more once, with its count and loudest peak */
  const byName = new Map();
  for (const h of heard) byName.set(h.name, [...(byName.get(h.name) ?? []), h]);
  const lines = [];
  for (const h of heard) {
    const all = byName.get(h.name);
    const loud = (p) => (Number.isFinite(p) ? `peak ${p.toFixed(0)} dB` : 'silent');
    if (all.length < 3) { lines.push(`♪ ${fmt(h.at).padEnd(7)} ${h.name}  ${fmt(h.length)}  ${loud(h.peak)}`); continue; }
    if (all[0] !== h) continue;
    const top = Math.max(...all.map((x) => x.peak));
    lines.push(`♪ ${fmt(h.at).padEnd(7)} ${h.name} ×${all.length} (from ${fmt(h.at)} to ${fmt(all.at(-1).at)})  ${fmt(h.length)}  ${loud(top)}`);
  }
  /* hard to hear: 30 dB or more under the loudest voice or music playing with it (or under -50 dB on its own) */
  const bed = heard.filter((h) => h.role !== 'sfx' && Number.isFinite(h.inMix));
  const quiet = new Map();
  for (const h of heard) {
    const over = bed.filter((x) => x !== h && x.at < h.at + Math.max(h.length, 0.05) && x.at + x.length > h.at);
    const loudest = over.length ? Math.max(...over.map((x) => x.inMix)) : null;
    const silent = !Number.isFinite(h.peak);
    const under = loudest != null && Number.isFinite(h.peak) ? loudest - h.peak : null;
    if (!silent && (under != null ? under < 30 : h.peak > -50)) continue;
    const q = quiet.get(h.name) ?? { n: 0, silent: 0, worst: -Infinity, peak: h.peak };
    q.n++; if (silent) q.silent++; if (under != null) q.worst = Math.max(q.worst, under); quiet.set(h.name, q);
  }
  for (const [name, q] of quiet) {
    const times = q.n > 1 ? ` (${q.n} times)` : '';
    warnings.push(q.silent ? `${name}${times} is silent where it plays: nothing of it is heard`
      : Number.isFinite(q.worst) && q.worst > -Infinity ? `${name}${times} peaks up to ${q.worst.toFixed(0)} dB under the voice and music it plays over: hard to hear (raise its volume if it should be)`
      : `${name}${times} peaks at ${q.peak.toFixed(0)} dB on its own: hard to hear`);
  }
  return lines;
}

/** At most `n` of the functions given run at once. @param {number} n */
function lanesOf(n) {
  let running = 0;
  /** @type {(() => void)[]} */
  const waiting = [];
  return async (/** @type {() => Promise<any>} */ fn) => {
    if (running >= n) await new Promise((r) => waiting.push(r));
    running++;
    try { return await fn(); } finally { running--; waiting.shift()?.(); }
  };
}

/** A command's output, as spawnSync gives it, without holding the process up. @param {string} cmd @param {string[]} args */
function run(cmd, args) {
  return new Promise((done) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stdout = '', stderr = '';
    p.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
    p.stderr.setEncoding('utf8').on('data', (d) => { if (stderr.length < (64 << 20)) stderr += d; });
    p.on('error', () => done({ ok: false, stdout, stderr }));
    p.on('close', (code) => done({ ok: code === 0, stdout, stderr }));
  });
}

/**
 * EP41 (c5): what look measured of a project's sound files (their length and sound, each stretch's peak at each volume),
 * kept in its cache by each file's version: the newest 20000.
 * @param {string} root
 */
function peakKeep(root) {
  const file = join(root, TOOL_DIR, 'cache', 'probe', 'sound-peaks.json');
  /** @type {Map<string, any>} */
  let kept = new Map();
  try { kept = new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8')))); } catch { /* none yet */ }
  let changed = false;
  return {
    has: (/** @type {string} */ k) => kept.has(k),
    get: (/** @type {string} */ k) => kept.get(k),
    set(/** @type {string} */ k, /** @type {any} */ v) { kept.delete(k); kept.set(k, v); changed = true; },
    save() {
      if (!changed) return;
      while (kept.size > 20000) kept.delete(kept.keys().next().value);
      try {
        mkdirSync(dirname(file), { recursive: true });
        const part = `${file}.${process.pid}.part`;
        writeFileSync(part, JSON.stringify(Object.fromEntries(kept)));
        renameSync(part, file);
      } catch { /* a folder it cannot write: measured again next time */ }
    },
  };
}

/** The mix of [from, to) as a PNG waveform, or null when the film has no sound. */
async function waveform(s, from, to) {
  const clips = await filmSound(s, from, to);
  if (!clips.length) return null;
  // A second look on the same project may still be reading its mix.
  const scratch = mkdtempSync(join(outDir(homeFor(s.dir), 'look'), '.mix-'));
  const wav = join(scratch, 'mix.wav');
  const png = join(scratch, 'wave.png');
  try {
    await mixInParts(s, from, to, wav);
    await ffmpeg(['-i', wav, '-filter_complex', 'aformat=channel_layouts=mono,showwavespic=s=1920x160:colors=#ff8a4c:scale=sqrt', '-frames:v', '1', png]).done;
    /* how loud the mix is as a whole (EBU R128): the waveform shows where sound is, not how loud it reads */
    const meter = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true }).stderr ?? '';
    const lufs = /I:\s*(-?[\d.]+) LUFS/.exec(meter.slice(meter.lastIndexOf('Summary')))?.[1];
    const peak = /Peak:\s*(-?[\d.]+|-inf) dBFS/.exec(meter.slice(meter.lastIndexOf('Summary')))?.[1];
    if (lufs) s.loudness = `♪ mix     ${lufs} LUFS integrated${peak ? ` · true peak ${peak} dBTP` : ''}`;
    /* ADuDir: music ducking under the voice (data-adudir-duck): what it did */
    const ducks = clips.filter((c) => c.ducked).map((c) => `${c.clip} ducks under ${c.ducked.under.join(', ')}: ${c.ducked.speech} dB speaking / ${c.ducked.pause} dB between, down ${Math.round(c.ducked.downShare * 100)}% of the time, ${c.ducked.min.toFixed(1)}…${c.ducked.max.toFixed(1)} dB`);
    if (ducks.length && s.loudness) s.loudness += `\n♪ duck    ${ducks.join('\n♪ duck    ')}`;
    return readFileSync(png);
  } finally {
    removeTree(scratch);
  }
}

/** The width of a frame's cell on a sheet (ADuDir:). */
const CELL_WIDTH = 480;

/**
 * A frame as small as its cell on the sheet (CELL_WIDTH wide, alpha kept): the sheet is one HTML string given to the
 * browser, and the full frames of a 4K stage (5 to 11 MB each as PNG) pass the 100 MB a page can be given. Through files,
 * not a pipe, and given up on after 30 s: the frame as it is when ffmpeg cannot.
 * @param {Buffer} png @param {string} dir
 */
function cellPicture(png, dir) {
  const stem = join(dir, `.cell-${process.pid}-${hash(png)}`);
  try {
    writeFileSync(`${stem}-in.png`, png);
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', `${stem}-in.png`, '-vf', `scale=${CELL_WIDTH}:-1,format=rgb24|rgba`, '-frames:v', '1', `${stem}.png`],
      { timeout: 30_000, windowsHide: true });
    return r.status === 0 ? readFileSync(`${stem}.png`) : png;
  } catch { return png; }
  finally { rmSync(`${stem}-in.png`, { force: true }); rmSync(`${stem}.png`, { force: true }); }
}

/** a subtitle line saying what the picture already says in words (EP41 report §4.6), said by look and lint alike */
function repeatLine(cue, word) {
  return `subtitle ${fmt(cue.startMs / 1000)}–${fmt((cue.startMs + cue.durMs) / 1000)}: "${cue.text}" repeats the picture's words: ${word.page} ${word.sel} "${word.text.length > 60 ? `${word.text.slice(0, 60)}…` : word.text}"; say it once (shorten the subtitle, or the words on screen)`;
}

async function sheet(browser, shots, meta, from, to, wave, marks, label = 'sound mix') {
  const cols = shots.length <= 4 ? shots.length : shots.length <= 9 ? 3 : 4;
  const cellW = CELL_WIDTH;
  const cellH = Math.round((cellW * meta.height) / meta.width);
  /* a sound on its own has no frames: the sheet keeps the width of four, the waveform fills it */
  const W = (cols || 4) * (cellW + 6) - 6;
  const x = (t) => ((t - from) / (to - from)) * W;
  /* without frames to number, the waveform gets a line every second (every fifth for long ones) to read beats against */
  const step = to - from > 60 ? 5 : 1;
  const seconds = shots.length ? [] : Array.from({ length: Math.floor((to - from) / step) }, (_, i) => from + (i + 1) * step);
  const ticks = shots.map((s, i) => `<div style="position:absolute;left:${x(s.t)}px;top:0;bottom:0;border-left:1px solid #fff4"><span style="position:absolute;left:3px;bottom:2px;color:#fff8">#${i + 1}</span></div>`).join('')
    + seconds.map((t) => `<div style="position:absolute;left:${x(t)}px;top:0;bottom:0;border-left:1px solid #fff3"><span style="position:absolute;left:3px;bottom:2px;color:#fff8">${Number(t.toFixed(2))}s</span></div>`).join('')
    + (() => {
      // one label per sound file (with a count when it repeats), one line per start
      const count = {}; for (const mk of marks) count[mk.name] = (count[mk.name] ?? 0) + 1;
      const seen = new Set(); let row = 0;
      return marks.map((mk) => {
        const first = !seen.has(mk.name); seen.add(mk.name);
        const label = first ? `<span style="position:absolute;left:4px;top:${2 + (row++ % 3) * 15}px;color:#5fd1ff;white-space:nowrap;background:#000a">${mk.name} ${count[mk.name] > 1 ? `×${count[mk.name]}` : `${Number(mk.t.toFixed(2))}s`}</span>` : '';
        return `<div style="position:absolute;left:${x(mk.t)}px;top:0;bottom:0;border-left:${first ? 2 : 1}px solid #5fd1ff">${label}</div>`;
      }).join('');
    })();
  const html = `<body style="margin:0;background:#111;font:600 13px ui-monospace,monospace;color:#eee">
    <div style="padding:6px;width:${W}px">
      <div style="display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:6px">
        ${shots.map((s, i) => `<div style="position:relative;width:${cellW}px;height:${cellH}px">${s.png ? `<img style="width:100%;height:100%;display:block;background:repeating-conic-gradient(#333 0 25%,#222 0 50%) 0 0/20px 20px" src="data:image/png;base64,${s.png.toString('base64')}">` : `<div style="box-sizing:border-box;width:100%;height:100%;border:4px solid #e5484d;background:#2a0d0f;color:#ffb4b4;display:flex;align-items:center;justify-content:center;padding:12px;text-align:center;font-size:13px;line-height:1.4">✗ ${String(s.error ?? 'this frame failed').replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c]).slice(0, 160)}</div>`}<span style="position:absolute;left:6px;top:4px;background:#000b;padding:1px 6px">${i + 1} · ${Number(s.t.toFixed(2))}s</span></div>`).join('')}
      </div>
      ${wave ? `<div style="position:relative;margin-top:6px;height:${shots.length ? 80 : 320}px;background:#000 url(data:image/png;base64,${wave.toString('base64')}) 0 0/100% 100%">${ticks}</div>
      <div style="display:flex;justify-content:space-between;color:#888;margin-top:2px"><span>${Number(from.toFixed(2))}s</span><span>${label}${shots.length ? " · #n = frame n above" : ""}${marks.length ? ' · blue = where each sound starts' : ''}</span><span>${Number(to.toFixed(2))}s</span></div>` : ''}
    </div></body>`;
  const page = await browser.newPage({ viewport: { width: W + 12, height: 100 } });
  try {
    await page.setContent(html, { waitUntil: 'load' });
    return await page.screenshot({ fullPage: true });
  } finally { await page.close(); }
}

/** A stream whose display matrix (or older `rotate` tag) turns it a quarter or three quarters: shown on its side. */
export function quarterTurn(stream) {
  const turn = Number(stream?.side_data_list?.find((d) => d.rotation != null)?.rotation ?? stream?.tags?.rotate ?? 0);
  return Number.isFinite(turn) && Math.abs(Math.round(turn / 90)) % 2 === 1;
}

/**
 * A media file on its own, to choose what to use from it: frames across the file (or a range, or one second at
 * full size) and its own sound, from ffmpeg. Output goes to the project's .adudir-motion/cache/look (see homeFor).
 */
async function lookMedia(target, at, range, opts) {
  const file = resolve(target);
  if (!existsSync(file) || !statSync(file).isFile()) throw new UsageError(`${target}: no such file`);
  const dir = outDir(homeFor(dirname(file)), 'look');
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,avg_frame_rate,r_frame_rate:stream_disposition=attached_pic:stream_tags=rotate:stream_side_data=rotation', '-of', 'json', file], { encoding: 'utf8', windowsHide: true });
  let info;
  try { info = JSON.parse(probe.stdout); } catch { return { ok: false, lines: [`✗ ${target}: ffprobe cannot read it`], files: [] }; }
  /* an MP3's or M4A's cover art is a video stream marked attached_pic: a picture of the record, not footage */
  const video = (info.streams ?? []).find((x) => x.codec_type === 'video' && !x.disposition?.attached_pic);
  const audio = (info.streams ?? []).some((x) => x.codec_type === 'audio');
  const still = /\.(png|jpe?g|webp|gif)$/i.test(file);
  const dur = still ? 0 : Number(info.format?.duration ?? 0);
  /* as shown, not as coded: a phone's upright clip is coded 1920×1080 with a quarter turn to show it 1080×1920, and
     ffmpeg's frames come out turned (as Studio and the layered render take it: derived.mjs, adudir-layered-plan.mjs) */
  const w = video ? (quarterTurn(video) ? video.height : video.width) : 0;
  const h = video ? (quarterTurn(video) ? video.width : video.height) : 0;
  /* avg or r, whichever is a plausible rate: either can be a timebase (a WebM: avg 1000/1, r 30/1) */
  const rate = (v) => { const [a, b] = String(v ?? '').split('/').map(Number); const r = b ? a / b : a; return r > 0 && r <= 240 ? r : null; };
  const fps = video ? rate(video.avg_frame_rate) ?? rate(video.r_frame_rate) : null;
  const name = basename(file, extname(file));
  const head = `${basename(file)}  ${video ? `${w}×${h}` : 'sound only'}${dur ? ` · ${fmt(dur)}` : ''}${fps && !still ? ` · ${Number(fps.toFixed(3))} fps` : ''}${audio ? ' · with sound' : ''}`;
  const grab = (t) => {
    const out = join(dir, `.${name}-${fmt(t)}.png`);
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...(still ? [] : ['-ss', String(t)]), '-i', file, '-frames:v', '1', out], { windowsHide: true });
    if (r.status !== 0) throw new Error(`ffmpeg could not take a frame at ${fmt(t)}`);
    const png = readFileSync(out); rmSync(out, { force: true }); return png;
  };
  const files = [];
  if (video && (at != null || still)) {
    const t = still ? 0 : Math.min(Math.max(0, at), Math.max(0, dur - 0.04));
    const out = join(dir, still ? `${name}.png` : `${name}-${fmt(t)}.png`);
    writeFileSync(out, grab(t)); files.push(out);
  } else {
    const [from, to] = range ? [Math.max(0, range[0]), Math.min(range[1], dur)] : [0, dur];
    const count = Math.max(1, Math.round(opts.count ?? 12));
    /* upstream #354: ffmpeg has no frame at the file's own end: the last one a sheet can draw is two frames before it */
    const last = Math.max(from, dur - (fps ? 2 / fps : 0.04));
    const times = video ? sheetTimes(from, Math.min(to, last), count) : [];
    let wave = null;
    if (audio) {
      const png = join(dir, `.${name}-wave.png`);
      /* a sound on its own: the waveform is the whole sheet, so it gets the height to read beats in */
      /* no input seek from the start: a 60 ms FLAC sought to 0 decodes nothing and draws no picture (EP41 F10) */
      await ffmpeg([...(from > 0 ? ['-ss', String(from)] : []), ...(range ? ['-t', String(to - from)] : []), '-i', file, '-filter_complex', `aformat=channel_layouts=mono,showwavespic=s=1920x${video ? 160 : 640}:colors=#ff8a4c:scale=sqrt`, '-frames:v', '1', png]).done;
      if (existsSync(png)) { wave = readFileSync(png); rmSync(png, { force: true }); }
    }
    const browser = await launch(opts.launch);
    try {
      const shots = times.map((t) => ({ t, png: grab(t) }));
      const out = join(dir, `${name}-${Number(from.toFixed(3))}-${fmt(to)}.png`);
      writeFileSync(out, await sheet(browser, shots, { width: w || 1920, height: h || 1080 }, from, to, wave, [], 'its sound'));
      files.push(out);
    } finally { await browser.close(); }
  }
  /* a sound on its own: how loud it is, and (music) its beat and sections, for picking and cutting to it */
  const about = [];
  if (audio && !video) {
    try {
      /* a very short sound (an effect) has no integrated loudness (EBU R128 gates in 400 ms blocks): its peak says it */
      const loud = await loudnessOf(file);
      const peak = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'astats=metadata=0', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true }).stderr;
      const p = Number((/Overall[\s\S]*?Peak level dB:\s*(-?[\d.]+|-inf)/.exec(peak ?? '') ?? [])[1] ?? NaN);
      about.push(`${Number.isFinite(loud.lufs) ? `loudness ${loudnessText(loud)}` : 'too short for a loudness reading'} · sample peak ${Number.isFinite(p) ? `${p.toFixed(1)} dB` : 'silent'}`);
    } catch { /* unmeasurable: the waveform still says it */ }
    /* music (a sound effect is shorter): its beat grid, sections and accents; `adu-motion beats` writes the JSON */
    if (dur >= 8) {
      try { about.push(...beatsSummary(await analyzeBeats(file)), '  (the whole grid as JSON: adu-motion beats <file>)'); } catch { /* not music: nothing to add */ }
    }
  }
  return { ok: true, lines: [head, ...about, ...files.map((f) => `→ ${shown(f)}`)], files };
}

/**
 * The sounds of a film that are nowhere: not a file, nor a closed template's own file (adudir-sealed.mjs: the mix opens
 * those, shared.mjs unsealedSounds). 23 11-13: a restored September's six template sounds stopped 阿杜's whole-film look.
 * @param {string} root @param {string | undefined} entry @param {{ src: string }[]} sounds @returns {string[]}
 */
export function missingSounds(root, entry, sounds) {
  return (sounds ?? []).filter((clip) => {
    const file = fileOf(root, entry, clip.src);
    return !existsSync(file) && !sealedFile(root, relative(resolve(root), file).split(sep).join('/'));
  }).map((clip) => clip.src);
}

/**
 * 总负责 11-13 (对比窗口 #13): one line of where a look's time went — opening the film (the browser, its pages and media),
 * the subtitles, drawing the frames, the rest (checks, files) — and how busy the machine was meanwhile: its load, and the
 * heavy work of others (renders, exports, analyses) that shared it. look takes no turn in the queue; a render gives it the
 * CPU first (render.mjs runs at a lower priority).
 * @param {{ began: number, opened: number, subtitles: number, drawn: number }} c
 */
export function timingLine(c, o = {}) {
  const now = /** @type {any} */ (o).now ?? Date.now(), s = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(1)} s`;
  const open = Math.max(0, (c.opened || now) - c.began), rest = Math.max(0, now - c.began - open - c.subtitles - c.drawn);
  let busy = '';
  try {
    const load = /** @type {any} */ (o).load ?? loadavg()[0], cores = /** @type {any} */ (o).cores ?? cpus().length;
    const others = /** @type {any} */ (o).others ?? heavyOthers(leases()).map((l) => l.label);
    busy = ` · machine load ${load.toFixed(0)} on ${cores} cores${others.length ? ` · also running: ${others.slice(0, 3).join(', ')}${others.length > 3 ? ` +${others.length - 3}` : ''}` : ''}`;
  } catch { /* the queue unreadable: the times alone */ }
  return `⏱ ${s(now - c.began)}: open ${s(open)}${c.subtitles ? ` · subtitles ${s(c.subtitles)}` : ''} · draw ${s(c.drawn)} · rest ${s(rest)}${busy}`;
}
