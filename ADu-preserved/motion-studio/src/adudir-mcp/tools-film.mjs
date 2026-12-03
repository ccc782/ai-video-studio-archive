// @ts-check
// ADuDir C16 (AD-15): the film's own tools in the bridge (server.mjs). P0: status, look, render, edit, undo,
// write_file, edit_file. Each wraps what adu-motion already does: look and render as the command (its output and its
// progress events), edit / undo / the file writes by the same functions the command calls (adudir-edit.mjs).
import { templateEntryLines } from '../adudir-film-brief.mjs';
import { isNewPage, templateBlockedReason, templateFirstRefusal, templateOwed } from '../adudir-template-first.mjs';
import { PROJECT_KINDS, projectKind, setProjectKind } from '../adudir-project-kind.mjs';
import { FILM_MOTION, projectFilmMotion, setProjectFilmMotion } from '../adudir-film-motion.mjs';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { guidanceText } from '../guidance/route.mjs';
import { scriptProblems } from '../adudir-script-syntax.mjs';
import { editFilm, editLog, liveParamDecls, recordMedia, undoEdit, writeFiles } from '../adudir-edit.mjs';
import { homedir } from 'node:os';
import { referenceLines, unregisteredRefLines } from '../adudir-ref-folders.mjs';
import { heldClipsNote, readFilmFile } from '../film-doc.mjs';
import { locate, locateText, projectMap, withFiles } from './locate.mjs';
import { activeInstances, isClosedProject, readProjectFile, sealedFile, sealedFiles } from '../adudir-sealed.mjs';
import { sealedText, sealedTexts, writeSealed } from './tools-sealed.mjs';
import { DISK_IO, bakedMixFor, bakedMixWarning, derivedColorHint, sameFileSwapWarning, timingWarning } from './upgrade-hint.mjs';
import { IMAGES_MAX, LOOK_DENSE } from './look-limits.mjs';


const RANGE = '^\\d+(\\.\\d+)?-\\d+(\\.\\d+)?$';
/** @param {any} v */ const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
/** @param {string} text @param {number} [n] */ const tail = (text, n = 60) => text.trim().split('\n').slice(-n).join('\n');

/** PNG / JPEG paths a command printed that are files of the project, in order. @param {string} root @param {string} out */
export function printedPictures(root, out) {
  const seen = new Set(), found = [];
  for (const line of out.split('\n')) {
    for (const end of line.matchAll(/\.(?:png|jpe?g)(?=[\s,;)]|$)/gi)) {
      const stop = (end.index ?? 0) + end[0].length;
      /* 69 11-16: a path may hold spaces (a project in 「ADu Director Assets」, a disk named 「2T 02」: look and compare
         gave the model no picture at all): the longest stretch ending here, from the line's start or after a space,
         that is a file */
      const starts = [0, ...[...line.slice(0, stop).matchAll(/\s/g)].map((m) => (m.index ?? 0) + 1)];
      for (const start of starts) {
        const text = line.slice(start, stop).trim();
        if (!text) continue;
        const file = isAbsolute(text) ? text : join(root, text);
        if (existsSync(file)) { if (!seen.has(file)) { seen.add(file); found.push(file); } break; }
      }
    }
  }
  return found;
}

/** Pictures of the moments to look at first (a2's compare: lines starting "~"), then the others. @param {string} root @param {string} out */
function flaggedFirst(root, out) {
  const lines = out.split('\n'), flagged = lines.filter((l) => l.trimStart().startsWith('~')).join('\n');
  const first = printedPictures(root, flagged);
  return [...first, ...printedPictures(root, out).filter((p) => !first.includes(p))];
}


/**
 * 总负责 11-10 (第六轮 C: 26 moved the sound times again under the baked mix; the warning came with the written result
 * and was passed over): such a write is refused before it is written. No way past it (第七轮后: a flag the model could set
 * itself was no consent; and nothing here rebuilds the mix).
 * @param {string} root @param {string} file @param {string} before @param {string} after
 */
function refuseBakedMix(root, file, before, after) {
  const baked = bakedMixWarning(root, file, before, after);
  if (baked) throw new Error(`没有写入。${baked}`);
}
/** What a written change says: the same file swapped in, a timing change (and whether its sound is baked), colours made
 *  from the one changed. @param {string} root @param {string} file @param {string} before @param {string} after */
function afterWrite(root, file, before, after, io = DISK_IO) {
  /* 用户反馈 B261122-06: a page's scripts that cannot run, said (never refused: acorn may not know what the browser does) */
  const shown = relative(root, file).split(sep).join('/');
  const syntax = scriptProblems(file, after).map((p) => guidanceText().scriptSyntax(shown, p.line, p.message, p.sure));
  return [sameFileSwapWarning(file, before, after, io), timingWarning(before, after, bakedMixFor(root, file)), derivedColorHint(file, before, after, io), subtitleFileHint(file), ...syntax].filter(Boolean);
}

/**
 * 用户反馈 B261122-06: where a piece edit_file could not find is nearest in the file — the line most like its first one
 * (the same words, else the longest same start of at least 12 characters, else holding its first 16), and as many lines
 * as the piece has (at most 6, each cut at 160 characters); null when nothing is near.
 * @param {string} text the file @param {string} old the piece asked for
 */
export function nearestLines(text, old) {
  const lines = text.split('\n'), want = old.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  if (!want) return null;
  let at = lines.findIndex((l) => l.trim() === want);
  if (at < 0) {
    let best = 0;
    lines.forEach((l, i) => { const t = l.trim(); let n = 0; while (n < t.length && n < want.length && t[n] === want[n]) n++; if (n > best) { best = n; at = i; } });
    if (best < 12) at = -1;
  }
  if (at < 0 && want.length >= 16) at = lines.findIndex((l) => l.includes(want.slice(0, 16)));
  if (at < 0) return null;
  const count = Math.min(6, Math.max(1, old.split('\n').length));
  return { line: at + 1, text: lines.slice(at, at + count).map((l) => (l.length > 160 ? `${l.slice(0, 160)}…` : l)).join('\n') };
}
/** the pieces edit_file did not find, by file, in this process (a second miss of the same piece is said so) */
const missed = new Map();
/** the projects told, after their first whole film here, that the project stays to be used again (once each) */
const reuseSaid = new Set();
/* F23 (阿杜-模板制作 11-13: 阿杜 mended a line by edit_file on the .vtt): a subtitle line is changed with caption_text — its
   words timed again (the saying the film plays kept), the files that say it too, one step to take back */
const VTT_HINT = '↑ 字幕文件下次请用 caption_text 改一句（captions 先找到它的 id）：它按片子里留着的那一遍重新对时间，一起改说这句的页面，在剪辑动态里是能撤的一步。';
/** @param {string} file */
export const subtitleFileHint = (file) => (/\.vtt$/i.test(file) ? VTT_HINT : null);
/**
 * C19 phase 2 (c5 11-12): what the hints read beside a closed template's page, read for them first (from the desktop's
 * memory, never written out): the stylesheets of its folder and the files its media point at, before and after.
 * @param {any} ctx @param {string} abs the page @param {string} before @param {string} after
 */
async function sealedIO(ctx, abs, before, after) {
  const dir = dirname(abs), sealed = sealedFiles(ctx.root).map((f) => join(ctx.root, f.path)), bytes = new Map();
  const wanted = new Set(sealed.filter((f) => dirname(f) === dir && f.endsWith('.css')));
  for (const text of [before, after]) for (const m of text.matchAll(/<(?:audio|video|img|source)\b[^>]*\ssrc="([^"#?]+)/g)) {
    const f = join(dir, m[1]); if (sealed.includes(f)) wanted.add(f);
  }
  for (const f of wanted) { try { bytes.set(f, await readProjectFile(ctx.root, f)); } catch { /* not read: that hint is left out */ } }
  return {
    read: (/** @type {string} */ f) => { const b = bytes.get(f); return b ?? DISK_IO.read(f); },
    list: (/** @type {string} */ d) => [...new Set([...(() => { try { return DISK_IO.list(d); } catch { return []; } })(), ...sealed.filter((f) => dirname(f) === d).map((f) => basename(f))])],
  };
}
/** 阿杜-模板制作 11-12 F6: the engine's manual by section (## and ###), each with its text up to the next of its level or above */
function manualSections() {
  let text;
  try { text = readFileSync(new URL('../../MANUAL.md', import.meta.url), 'utf8'); } catch { return []; }
  const lines = text.split('\n'), heads = [];
  lines.forEach((line, i) => { const m = /^(#{2,3})\s+(.+)$/.exec(line); if (m) heads.push({ at: i, level: m[1].length, title: m[2].trim() }); });
  return heads.map((h, k) => {
    const end = heads.slice(k + 1).find((n) => n.level <= h.level)?.at ?? lines.length;
    return { level: h.level, title: h.title, text: lines.slice(h.at, end).join('\n').trim() };
  });
}
/** @type {any[]} */
export const tools = [
  {
    name: 'status',
    description: "The project: its folder (the path for the built-in read / grep / glob), name, clips, length, whether the film engine is ready, and its map (templates, pages, their seconds, what may be changed). Call it first — unless the host's note with the person's message already gives the project now (工程现在 …) or what changed since your last turn: that is this, read just now.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    /** @param {any} _ @param {any} ctx */
    async run(_, ctx) {
      const read = readFilmFile(readFileSync(join(ctx.root, 'composition.html'), 'utf8'));
      const clips = read.value?.tracks.flatMap((/** @type {any} */ t) => t.clips) ?? [];
      const end = Math.max(0, ...clips.map((/** @type {any} */ c) => (c.at ?? 0) + (Array.isArray(c.time) ? (c.time[1] - c.time[0]) / (c.speed ?? 1) : 0)));
      let engine = '未就绪';
      try { const { running } = await import('../../studio/client.mjs'); if (await running()) engine = '就绪'; } catch { /* not running */ }
      return { text: [`工程文件夹：${ctx.root}（内置的 read / grep / glob 用这个绝对路径）`, `工程：${basename(ctx.root)}`, `片段：${clips.length} 个，${read.value?.tracks.length ?? 0} 条轨道，约 ${end.toFixed(1)} 秒`,
        `引擎：${engine}`, ...(read.problems.length ? [`composition.html 有问题：${read.problems.join('；')}`] : []),
        /* 用户反馈 B261120-41: clips held back (the rest open): said, with why, and that they are kept — not for the assistant to delete */
        ...(read.held?.length ? [`${heldClipsNote(read.held)}原因：${read.held.map((/** @type {any} */ h) => h.problems.join('；')).join('；').slice(0, 800)}。这些片段不在时间线上，edit 改不到它们；不要删除或重写 composition.html 里的它们，按原因改好那一行后会重新读出来。`] : []),
        /* 用户 11-12: the kind of template this project is (asked once, then kept) */
        ...templateEntryLines(ctx.root),
        ...projectMap(ctx.root),
        /* C19: a closed template's pages are the project's like an open one's; only the built-in read cannot open them */
        ...activeInstances(ctx.root).map((i) => `模板 ${i.mount}/：${i.title ?? i.template_id}（入口 ${i.entry}），代码可改：用 read 读（内置的 read / grep 打不开这些页面），write_file / edit_file 改；换参数重做用 template_regenerate`),
        /* 用户 11-13 (总负责 第 5 条): the reference folders, what each is for, and where to find things in them */
        ...(() => { const lines = referenceLines(ctx.root, process.env.ADUDIR_MOTION_HOME || join(homedir(), '.adudir-motion')); return lines.length
          ? ['引用文件夹（只读：用户挂给这个工程的参考素材；read / grep / glob / look / probe / contact_sheet 可以读，不能写；放进时间线用 assets/ref/<id>/<路径>，不要复制）：', ...lines] : []; })(),
        /* 总指挥 11-15 P2 #12: something under assets/ref that is not a registered reference folder */
        ...unregisteredRefLines(ctx.root)].join('\n') };
    },
  },
  {
    name: 'project_kind',
    description: "The kind of template this project is — talking-head (口播动效), knowledge-explainer (知识讲解), vlog, product-promo (产品宣传), visual-creative (视觉创意), other — kept in the project so it is asked once. No kind: what is kept. Set it once the person confirmed (or changed their mind), then read that kind's assistant_skill.",
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      kind: { type: 'string', enum: Object.keys(PROJECT_KINDS) }, why: { type: 'string', maxLength: 200, description: 'in the person\'s words: what they confirmed' } } },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (!args.kind) { const k = projectKind(ctx.root); return { text: k ? `模板类型：${k.label}（${k.kind}）` : '模板类型还没确认' }; }
      if (!setProjectKind(ctx.root, args.kind)) return { isError: true, text: '这个工程没有 motion.json，类型没记下' };
      const k = projectKind(ctx.root);
      return { text: `记下了：模板类型是${k?.label}。下一步：assistant_skill 读 core，再读这一类的 skill。` };
    },
  },
  {
    /* 总指挥 11-22（动效评测通过）: how much motion this project's film carries (adudir-film-motion.mjs): read it, or set
       it when the person asks (「动效多一点 / 用 Ultra」). The service's own words follow the tier it started with: a
       change counts from the next round (a new service); look --checks judges by it at once */
    name: 'set_film_motion',
    description: "This project's film motion tier: without tier, read it; with tier, set it when the person asks for more or less motion (standard: the default; ultra: more motion, may use more resources). Never set it on your own.",
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      tier: { type: 'string', enum: ['standard', 'ultra'] }, why: { type: 'string', maxLength: 200, description: 'in the person\'s words: what they asked' } } },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const now = projectFilmMotion(ctx.root);
      const said = (/** @type {'standard' | 'ultra' | null} */ t) => (t === 'ultra' ? 'Ultra' : t === 'standard' ? '标准' : '没有设（按原来的要求）');
      if (!args.tier) return { text: `成片动效：${said(now)}` };
      if (now === args.tier) return { text: `成片动效已经是${said(now)}` };
      try { setProjectFilmMotion(ctx.root, args.tier); } catch (error) { return { isError: true, text: `成片动效没记下：${error instanceof Error ? error.message : String(error)}` }; }
      process.env.ADUDIR_FILM_MOTION = args.tier;
      return { text: `记下了：成片动效改为${said(args.tier)}（${FILM_MOTION[/** @type {'standard' | 'ultra'} */ (args.tier)].label}）。检查马上按新档位算；我这边的做法说明从下一轮起按新档位。` };
    },
  },
  {
    name: 'manual',
    description: "The engine's manual (MANUAL.md: the project, composition.html, a page's contract — window.film, its frame, duration, params, sound, cues — editing, tools): its contents (no section), or one section's text by number. Read the page contract here instead of building probe pages to find it out.",
    inputSchema: { type: 'object', additionalProperties: false, properties: { section: { type: 'integer', minimum: 1, description: 'a section number from the contents' } } },
    annotations: { readOnlyHint: true },
    /** @param {any} args */
    async run(args) {
      const sections = manualSections();
      if (!sections.length) return { isError: true, text: '引擎手册读不到' };
      if (args.section === undefined) return { text: ['引擎手册（MANUAL.md）的目录：', ...sections.map((x, i) => `${i + 1}. ${'  '.repeat(x.level - 2)}${x.title}`), '', '读一节：manual 带 section（目录里的编号）。'].join('\n') };
      const one = sections[args.section - 1];
      return one ? { text: one.text } : { isError: true, text: `没有第 ${args.section} 节：不带 section 先看目录` };
    },
  },
  {
    name: 'locate',
    description: "Where something is written, before any grep or read: words, a colour (#hex, rgb()) or a CSS selector, in every text file (a template's too): file:line, its clip and seconds, whether it may be changed and shows; at: the shot playing then. ★ = the page's own parameter: change that.",
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        text: { type: 'string', maxLength: 200 }, color: { type: 'string', maxLength: 40, description: '#159c84, rgb(21,156,132)' },
        selector: { type: 'string', maxLength: 120, description: '.keyword, #title' }, scope: { type: 'string', description: 'a clip id or a folder' },
        at: { type: 'number', minimum: 0, description: 'seconds in the film' },
      },
    },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const r = isClosedProject(ctx.root) ? withFiles(await sealedTexts(ctx), () => locate(ctx.root, args)) : locate(ctx.root, args);
      return { text: locateText(r, args.text ? `「${args.text}」` : args.color ?? args.selector ?? (args.at !== undefined ? `${args.at} s` : '')) };
    },
  },
  {
    name: 'look',
    description: "See the film, a page (.html) or a media file as pictures: one frame (at), a sheet of a stretch (range), or the whole film (sheet, sound, loudness, a consistency check). Up to 4 JPEGs (≤1280 px) come back; the text says the rest. subtitles: burned in, words they cover flagged. checks: the rendered film measured — still seconds, lines said over a still picture, holds, slow drifts, two pictures mixed (叠化), the dominant colour switching for good (主色突变), dense or never-still text, numbers said but not shown — with a summary line held to the limits (the film's motion tier when one is set); run it on the film after render, before saying it is done: a ! is fixed (or exempted in look-exempt.json with why), each ~ looked at. seams: the cuts of the main picture, half a second each side.",
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        target: { type: 'string', description: 'a page or media file; none: the film' },
        at: { type: 'number', minimum: 0, description: 'seconds' },
        range: { type: 'string', pattern: RANGE, description: '"a-b" seconds' },
        count: { type: 'integer', minimum: 1, maximum: LOOK_DENSE ? 60 : 24 },
        subtitles: { type: 'boolean' },
        checks: { type: 'boolean', description: 'the rendered film measured (the delivery check); with no target, at or range' },
        seams: { type: 'boolean', description: 'the cuts of the main picture track; with no target, at or range' },
      },
    },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (num(args.at) !== undefined && args.range) throw new Error('at or range, not both');
      const argv = ['look'];
      if (args.target) argv.push(ctx.readablePath(args.target));
      if (num(args.at) !== undefined) argv.push(String(args.at)); else if (args.range) argv.push(String(args.range));
      if (args.count) argv.push('--count', String(args.count));
      if (args.subtitles) argv.push('--subtitles');
      /* 总指挥 11-21 (动效): the skill's delivery check (look --checks, look --seams) reachable by the built-in assistant, whose
         shell is shut (hardening): before, it was asked for and could never be run */
      if ((args.checks || args.seams) && (args.target || num(args.at) !== undefined || args.range)) throw new Error('checks / seams measure the whole film: no target, at or range');
      if (args.checks) argv.push('--checks');
      if (args.seams) argv.push('--seams');
      /* 补齐方案 3: more pictures allowed — a range's frames come whole as well as on the sheet */
      if (LOOK_DENSE && args.range) argv.push('--frames');
      const run = await ctx.cli(argv, { job: ctx.job(), timeoutMs: 15 * 60_000,
        onEvent: (/** @type {any} */ e) => { if (e.type === 'progress') ctx.progress(e.done, e.total, e.text); } });
      const pictures = printedPictures(ctx.root, run.stdout);
      /* all it said (a4: film.ready failed and a page's error as it is, "text cut off", sounds covered, LUFS / true peak) */
      const text = [run.stdout.trim(), run.code === 0 ? '' : tail(run.stderr, 30)].filter(Boolean).join('\n');
      return { text: text || (run.code === 0 ? 'look: nothing to show' : `look failed (exit ${run.code})`), images: pictures.slice(0, IMAGES_MAX).map((path) => ({ path })),
        ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'render',
    description: "Render to video: the whole film beside composition.html, a range to .adudir-motion/cache/render, or page: one page alone to assets/video (why). verify (on by default) checks it; a failure is an error. Progress comes as notifications; stopped, the same call resumes.",
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        range: { type: 'string', pattern: RANGE, description: '"a-b" seconds' },
        page: { type: 'string', description: '.html or folder' },
        why: { type: 'string', description: 'with page: one sentence' },
        verify: { type: 'boolean' },
        out: { type: 'string', pattern: '\\.(mp4|webm|mov)$' },
        overwrite: { type: 'boolean' },
        subtitles: { type: 'boolean' },
        loudness: { type: 'number', minimum: -70, maximum: -5, description: 'LUFS' },
        fps: { type: 'string', pattern: '^\\d+(\\.\\d+)?(/\\d+)?$' },
        layered: { type: 'boolean' },
        blur: { type: 'boolean' },
        shutter: { type: 'number', minimum: 0, maximum: 1 },
        workers: { type: 'integer', minimum: 1, maximum: 8 },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const argv = ['render'];
      /* a page on its own (c5 11-09): footage made by a page, into the project's assets */
      let pageOut = null;
      if (args.page) {
        if (typeof args.why !== 'string' || !args.why.trim()) throw new Error('why：用一句话说明为什么渲这个页面（生成的素材会记在用户的剪辑动态里）');
        const page = ctx.projectPath(args.page), abs = ctx.inside(args.page);
        if (!/\.html?$/i.test(page) && !existsSync(join(abs, 'index.html'))) throw new Error(`${page}: a page (.html, or a folder with index.html)`);
        const name = basename(/\.html?$/i.test(page) ? (basename(page).replace(/\.html?$/i, '') === 'index' ? dirname(page) : page.replace(/\.html?$/i, '')) : page);
        pageOut = ctx.inside(args.out ?? `assets/video/${name}${args.range ? `-${String(args.range)}` : ''}.mp4`);
        argv.push(page);
        /* a scene page has no length of its own (the film gives it one): no range, the span it plays in the film */
        if (!args.range) {
          const film = readFilmFile(readFileSync(join(ctx.root, 'composition.html'), 'utf8')).value;
          const at = film?.tracks.flatMap((/** @type {any} */ t) => t.clips).filter((/** @type {any} */ c) => String(c.src ?? '').split(/[?#]/)[0].replace(/\/index\.html?$/i, '') === page.replace(/\/index\.html?$/i, '') && Array.isArray(c.time)) ?? [];
          if (at.length) args = { ...args, range: `${at[0].time[0]}-${at[0].time[1]}` };
        }
      }
      if (args.range) argv.push(String(args.range));
      if (args.verify !== false) argv.push('--verify');
      if (pageOut) argv.push('--out', pageOut); else if (args.out) argv.push('--out', ctx.inside(args.out));
      const existed = pageOut ? existsSync(pageOut) : false;
      if (args.overwrite) argv.push('--overwrite');
      if (args.subtitles) argv.push('--subtitles');
      if (num(args.loudness) !== undefined) argv.push(`--loudness=${args.loudness}`);
      if (args.fps) argv.push('--fps', String(args.fps));
      if (args.layered) argv.push('--layered');
      if (args.blur) argv.push('--blur');
      if (num(args.shutter) !== undefined) argv.push('--shutter', String(args.shutter));
      if (args.workers) argv.push('--workers', String(args.workers));
      const job = ctx.job();
      const run = await ctx.cli(argv, { job, onEvent: (/** @type {any} */ e) => { if (e.type === 'progress') ctx.progress(e.done, e.total, e.text); } });
      const last = [...run.events].reverse().find((e) => ['done', 'failed', 'cancelled'].includes(e.type));
      const said = last ? `${last.type === 'done' ? '完成' : last.type === 'cancelled' ? '已停止（再调一次同样的 render 会接着画）' : '失败'}：${last.text ?? ''}` : '';
      /* the footage a page made: kept as a step (taken back: removed when it made it) */
      const kept = run.code === 0 && pageOut && existsSync(pageOut) ? recordMedia(ctx.root, [pageOut], new Set(existed ? [pageOut] : []), { why: args.why, by: ctx.who, source: ctx.source, tool: 'render page' }) : null;
      /* 用户反馈 B261122-06: a whole film made — the project stays, to be opened again, copied or exported (no making again) */
      const reuse = run.code === 0 && !pageOut && last?.type === 'done' && !reuseSaid.has(ctx.root) ? ['', guidanceText().projectReuse] : [];
      if (reuse.length) reuseSaid.add(ctx.root);
      return { text: [`job ${job}`, said, tail(run.stdout, 40), run.code === 0 ? '' : tail(run.stderr, 20), ...(kept?.changed.length ? ['', `素材：${kept.changed.join('；').trim()}，已记在用户的剪辑动态里`] : []), ...reuse].filter(Boolean).join('\n'),
        ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'compare',
    description: "mark the film before changing it; after, compare moments (times or range): before/now pictures and what changed (blank, cut, small or overlapping words, a covered presenter). \"~\" lines are to look at; the first 2 come back as pictures.",
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        mark: { type: 'boolean' },
        /* any words (B261120-32: a pattern here, and the command's own check, turned 「套用前」 away): adudir-compare.mjs markName */
        name: { type: 'string', maxLength: 80, description: 'a mark of its own, by any words (default: start)' },
        times: { type: 'array', items: { type: 'number', minimum: 0 }, minItems: 1, maxItems: 12, description: 'seconds' },
        range: { type: 'string', pattern: RANGE, description: '"a-b" seconds' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (args.mark && (args.times || args.range)) throw new Error('mark, or times / range to compare: not both');
      if (args.times && args.range) throw new Error('times or range, not both');
      const argv = ['compare'];
      if (args.mark) argv.push('--mark'); else if (args.times) argv.push(...args.times.map(String)); else if (args.range) argv.push(String(args.range));
      if (args.name) argv.push('--name', String(args.name));
      const run = await ctx.cli(argv, { timeoutMs: 20 * 60_000 });
      const text = [tail(run.stdout, 80), run.code === 0 ? '' : tail(run.stderr, 20)].filter(Boolean).join('\n');
      if (run.code !== 0) return { text: text || (run.code === 2 ? 'compare: no mark yet (compare with mark: true before changing the film)' : `compare failed (exit ${run.code})`), isError: true };
      return { text: text || 'compared: nothing to say', images: args.mark ? [] : flaggedFirst(ctx.root, run.stdout).slice(0, 4).map((path) => ({ path })) };
    },
  },
  {
    name: 'lint',
    description: "Words in the picture that run into a subtitle line. \"!\" lines: the element, how far to move it up, its worst second; the first 2 pictures come back.",
    inputSchema: { type: 'object', additionalProperties: false, properties: { range: { type: 'string', pattern: RANGE } } },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const run = await ctx.cli(['lint', '--subtitle-overlap', ...(args.range ? [String(args.range)] : [])], { timeoutMs: 30 * 60_000 });
      const text = [run.stdout.trim(), run.code === 0 ? '' : tail(run.stderr, 20)].filter(Boolean).join('\n');
      const bang = run.stdout.split('\n').filter((l) => l.trimStart().startsWith('!')).join('\n');
      return { text: text || 'nothing runs into a subtitle line', images: printedPictures(ctx.root, bang).slice(0, 2).map((path) => ({ path })), ...(run.code > 1 ? { isError: true } : {}) };
    },
  },
  {
    name: 'audit',
    description: "Check the project against the rules of what may show (brands, addresses, words, secrets, music, data, subtitle style). rules: list them; video: also a rendered film; look: MotionGit checks software-like pictures (the person agrees to send them); mosaic: a covered copy of a picture (why).",
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        rules: { type: 'boolean' },
        video: { type: 'string', description: 'a rendered film' },
        no_pictures: { type: 'boolean' },
        whole_files: { type: 'boolean', description: 'read every second of each timeline video, not only the parts the film plays' },
        look: { type: 'boolean' },
        mosaic: { type: 'string' },
        why: { type: 'string', description: 'with mosaic: one sentence' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      /* a picture's copy with faces and @names covered: a new file of the project, kept as a step */
      if (args.mosaic) {
        if (typeof args.why !== 'string' || !args.why.trim()) throw new Error('why：用一句话说明为什么给这张图打码（生成的副本会记在用户的剪辑动态里）');
        const picture = ctx.inside(args.mosaic), copy = picture.replace(/(\.[^./]+)$/, '.blurred$1'), existed = existsSync(copy);
        const run = await ctx.cli(['audit', '--mosaic', ctx.projectPath(args.mosaic)], { timeoutMs: 5 * 60_000 });
        const kept = run.code === 0 && existsSync(copy) ? recordMedia(ctx.root, [copy], new Set(existed ? [copy] : []), { why: args.why, by: ctx.who, source: ctx.source, tool: 'audit mosaic' }) : null;
        return { text: [run.stdout.trim(), run.code === 0 ? '' : tail(run.stderr, 20), ...(kept?.changed.length ? ['', '已记在用户的剪辑动态里'] : [])].filter(Boolean).join('\n') || `audit --mosaic: exit ${run.code}`,
          ...(run.code === 0 && existsSync(copy) ? { images: [{ path: copy }] } : {}), ...(run.code === 0 ? {} : { isError: true }) };
      }
      const argv = ['audit'];
      if (args.rules) argv.push('--rules');
      /* never --yes: the person agrees to send the pictures (they may show faces or private things; owner 11-10: a privacy
         consent, no credits in it) */
      if (args.look) argv.push('--look');
      if (args.video) argv.push('--video', ctx.inside(args.video));
      if (args.no_pictures) argv.push('--no-pictures');
      if (args.whole_files) argv.push('--whole-files');
      const run = await ctx.cli(argv, { timeoutMs: 30 * 60_000 });
      return { text: [run.stdout.trim(), run.code === 0 ? '' : tail(run.stderr, 20)].filter(Boolean).join('\n') || `audit: exit ${run.code}`, ...(run.code > 1 ? { isError: true } : {}) };
    },
  },
  {
    name: 'queue',
    description: "The machine's browsers: who holds them and what is free. Check before a long render.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    /** @param {any} _ @param {any} ctx */
    async run(_, ctx) {
      const run = await ctx.cli(['queue'], { timeoutMs: 60_000 });
      return { text: run.stdout.trim() || tail(run.stderr, 10), ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'edit_log',
    description: "The steps kept for this film: when, why, what each changed.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    /** @param {any} _ @param {any} ctx */
    async run(_, ctx) {
      const log = editLog(ctx.root);
      return { text: log.length ? log.flatMap((e) => [`${e.when}  ${e.why ?? ''}`.trimEnd(), ...e.changed.map((/** @type {string} */ l) => `   ${l}`)]).join('\n') : 'no steps kept yet' };
    },
  },
  {
    name: 'probe',
    description: "A media file of the project as ffprobe reads it: length, size, streams.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string' } } },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const file = ctx.readable(args.path);
      if (!existsSync(file)) throw new Error(`${args.path}: no such file`);
      const out = await new Promise((ok, fail) => {
        const proc = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,bit_rate,format_name:stream=index,codec_type,codec_name,width,height,r_frame_rate,pix_fmt,sample_rate,channels,duration',
          '-of', 'json', file], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, signal: ctx.signal });
        let o = '', e = '';
        proc.stdout.on('data', (d) => { o += d; });
        proc.stderr.on('data', (d) => { e = (e + d).slice(-4096); });
        proc.on('error', fail);
        proc.on('close', (code) => (code === 0 ? ok(o) : fail(new Error(`ffprobe: ${e.trim() || `exit ${code}`}`))));
      });
      return { text: String(out).trim() };
    },
  },
  {
    name: 'edit',
    why: true,
    description: "Change composition.html and cues.json by structured ops, all or none: move, track, trim, set, fade, attr, box, text, style, param, stage, fps, add, remove, replace, cue, music, revoice, shift, ripple. param changes a page's declared parameter (window.film.params: a template's words, colours, numbers), the value the properties panel sets. box puts a video, still or page where it should sit (its place, size, rotation and CSS look): the person's footage is framed as it is, never cut, split or re-encoded into a new file. Kept in the person's activity log (why). dry_run says what would change.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['ops', 'why'],
      properties: {
        ops: { description: 'move{clip,at,track} track{from,to|remove} trim{clip,from,to} set{clip,volume,speed} fade{clip,in,out} attr{clip,name,value} box{clip,left,top,width,height,rotate,css:{border-radius,object-fit,opacity,…}|box:null; keys:[{t: seconds from the clip start,left,top,width,height,rotate,radius,ease}] its box over time (a window gliding between its places), keys:null off} split{clip,at: a film second, id?: of the second part} text{clip,at:"#sel",text,n} style{clip,at,style} param{clip,name,value: a declared parameter of the page, null = its default} stage{ratio: "3:4" etc. | w,h: the shape of the picture, boxes moved as the editor does} fps{fps: 23.976 … 120 or "auto"} add{clip:{id,src,at},track: "top" a new track over everything | "new" under everything | n (0 on top) | none: the track its kind plays on, else a picture on top} remove{clip} replace{clip,src: another file, all else kept} cue{name,word,clip,remove} music{src,hits:[{at,bar,on}|{at,quiet}|{at,section}|{at,src: a second of the file}|{at,tail}; +song: another file from this hit on (bar 1 unless said)]} revoice shift{from,by,extend: what starts at from (±1 ms) moves} ripple{clip,by: -0.2 makes it shorter at its end, what follows moves up}; two clips of a track at once are refused; a list: all or none',
          oneOf: [{ type: 'object', required: ['op'] }, { type: 'array', minItems: 1, items: { type: 'object', required: ['op'] } }] },
        why: { type: 'string', minLength: 1, description: 'one sentence, the person\'s language' },
        dry_run: { type: 'boolean' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const ops = Array.isArray(args.ops) ? args.ops : [args.ops];
      /* a closed template's pages are sealed: a param op reads the page's declaration from them, unsealed in memory */
      const sealed = isClosedProject(ctx.root) && ops.some((/** @type {any} */ op) => op?.op === 'param') ? await sealedTexts(ctx) : null;
      /* F11: each page's parameters read as the properties panel reads them (adu-motion params: the page opened headless,
         served as look serves the project, a closed template's sealed pages too) */
      const decls = await liveParamDecls(ctx.root, ops, async (_root, page) => {
        const run = await ctx.cli(['params', page, '--json'], { timeoutMs: 90_000 });
        if (run.code !== 0) throw new Error(run.stderr);
        return JSON.parse(run.stdout);
      }).catch(() => null);
      const { changed } = editFilm(ctx.root, ops, { why: args.why, dryRun: args.dry_run === true, by: ctx.who, source: ctx.source, decls,
        ...(sealed ? { read: (/** @type {string} */ rel) => sealed.get(rel) ?? null } : {}) });
      if (!changed.length) return { text: 'nothing changes' };
      return { text: [...changed, '', args.dry_run ? '没有写入（dry_run）' : '已写入，记在用户的剪辑动态里，可以逐条撤销'].join('\n') };
    },
  },
  {
    name: 'undo',
    description: "Take back the last step written by edit, write_file or edit_file (refused if changed since). The person can take back any step in the desktop.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true },
    /** @param {any} _ @param {any} ctx */
    async run(_, ctx) {
      const entry = undoEdit(ctx.root);
      return { text: [`已撤销：${entry.why ?? entry.id}`, ...entry.changed.map((/** @type {string} */ l) => `   ${l}`)].join('\n') };
    },
  },
  {
    name: 'write_file',
    why: true,
    description: "Write a text file of the project whole: a page's code and what builds it (.html .css .scss .less .js .mjs .cjs .jsx .ts .tsx .vue .svelte), data and settings (.json .yaml .yml .toml .xml .csv), and .svg .vtt .txt .md. Not scripts that run by themselves (.sh .py .bat …), not composition.html, cues.json or .adudir-motion, and never through a link (a path with a linked folder in it is refused). Kept to be taken back (why).",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['path', 'content', 'why'],
      properties: {
        path: { type: 'string' },
        content: { type: 'string' },
        why: { type: 'string', minLength: 1, description: 'one sentence, the person\'s language' },
        template_blocked: { type: 'string', description: 'Only for a new page in a project whose chosen template has not made its film yet: one sentence in the person\'s language — which step of the template\'s route does not work, and why. Kept in their edit log; say it to them too.' },
        without_template: { type: 'boolean', description: 'Older spelling of the same (still taken); write template_blocked instead.' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      /* Aripu 11-18 (adudir-template-first.mjs): a chosen template that has not made its film yet is what the film is made
         with first. 用户 11-20: its route is not a limit — a new page beside it is written once the reason is given
         (which step of the template's route does not work), and the reason is kept with the step, in the person's edit log */
      const owed = templateOwed(ctx.root), blocked = templateBlockedReason(args.template_blocked);
      const beside = owed && isNewPage(String(args.path), existsSync(ctx.inside(args.path))) ? owed : null;
      if (beside && !blocked && args.without_template !== true) throw new Error(templateFirstRefusal(beside));
      if (beside) {
        console.error(`[adu-motion] ${ctx.who ?? 'agent'} writes ${args.path} beside the chosen template「${beside.name}」: ${blocked ?? '(without_template, no reason given)'}`);
        if (blocked) args = { ...args, why: `${args.why}（模板「${beside.name}」的路线走不通：${blocked}）` };
      }
      if (sealedFile(ctx.root, args.path)) {
        /* C19 phase 2 (c5 11-12, 第 26 例 closed): the same checks as an open template's page, before and after */
        const path = ctx.projectPath(args.path), abs = join(ctx.root, path), before = await sealedText(ctx, path), after = String(args.content);
        refuseBakedMix(ctx.root, abs, before, after);
        const { changed } = await writeSealed(ctx, path, before, after, args.why);
        const warn = changed.length ? afterWrite(ctx.root, abs, before, after, await sealedIO(ctx, abs, before, after)) : [];
        return { text: changed.length ? [...changed, '', '已写入，记在用户的剪辑动态里，可以逐条撤销', ...warn].join('\n') : 'nothing changes (the file already says that)' };
      }
      const target = ctx.inside(args.path), before = existsSync(target) ? readFileSync(target, 'utf8') : '';
      refuseBakedMix(ctx.root, target, before, String(args.content));
      const { changed } = writeFiles(ctx.root, [{ path: ctx.projectPath(args.path), text: String(args.content) }], { why: args.why, by: ctx.who, source: ctx.source });
      const warn = changed.length ? afterWrite(ctx.root, target, before, String(args.content)) : [];
      return { text: changed.length ? [...changed, '', '已写入，记在用户的剪辑动态里，可以逐条撤销', ...warn].join('\n') : 'nothing changes (the file already says that)' };
    },
  },
  {
    name: 'edit_file',
    why: true,
    description: "In a text file of the project, replace old_string (exactly once, or replace_all) with new_string. Same files as write_file; kept to be taken back (why).",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['path', 'old_string', 'new_string', 'why'],
      properties: {
        path: { type: 'string' },
        old_string: { type: 'string', minLength: 1, description: 'exactly as in the file' },
        new_string: { type: 'string' },
        replace_all: { type: 'boolean' },
        why: { type: 'string', minLength: 1, description: 'one sentence, the person\'s language' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const path = ctx.projectPath(args.path), file = ctx.inside(args.path), sealed = Boolean(sealedFile(ctx.root, path));
      if (!sealed && !existsSync(file)) throw new Error(`${path}: no such file (write_file makes one)`);
      const text = sealed ? await sealedText(ctx, path) : readFileSync(file, 'utf8'), old = String(args.old_string), count = text.split(old).length - 1;
      if (!count) {
        /* 用户反馈 B261122-06: what the file holds there now, and a second miss of the same piece said as one */
        const key = `${ctx.root}\0${path}\0${old}`, again = missed.has(key);
        missed.set(key, true); if (missed.size > 200) missed.delete(missed.keys().next().value);
        throw new Error(`${path}: old_string is not in the file (it must match exactly, spaces and line breaks too)\n${guidanceText().editMiss(nearestLines(text, old), again)}`);
      }
      if (count > 1 && !args.replace_all) throw new Error(`${path}: old_string occurs ${count} times; give more of the text around it, or replace_all`);
      const next = args.replace_all ? text.split(old).join(String(args.new_string)) : text.replace(old, () => String(args.new_string));
      if (sealed) {
        /* C19 phase 2 (c5 11-12, 第 26 例 closed): the same checks as an open template's page, before and after */
        refuseBakedMix(ctx.root, file, text, next);
        const { changed } = await writeSealed(ctx, path, text, next, args.why);
        const warn = changed.length ? afterWrite(ctx.root, file, text, next, await sealedIO(ctx, file, text, next)) : [];
        return { text: changed.length ? [...changed, '', '已写入，记在用户的剪辑动态里，可以逐条撤销', ...warn].join('\n') : 'nothing changes' };
      }
      refuseBakedMix(ctx.root, file, text, next);
      const { changed } = writeFiles(ctx.root, [{ path, text: next }], { why: args.why, by: ctx.who, source: ctx.source });
      const warn = changed.length ? afterWrite(ctx.root, file, text, next) : [];
      return { text: changed.length ? [...changed, '', '已写入，记在用户的剪辑动态里，可以逐条撤销', ...warn].join('\n') : 'nothing changes' };
    },
  },
];
