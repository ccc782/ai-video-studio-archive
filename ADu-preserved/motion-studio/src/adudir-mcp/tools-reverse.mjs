// @ts-check
// ADuDir (video → template, step 2; motiongit-com-c5 11-11): a reference video of the person's own, in a blank project,
// made into a film of its rhythm and structure with the person's own footage and words, which template_author_* then
// make a template. The deep production's only (the same gating as template_guide: not the third-party assistants', not
// the small tier's). The tools wrap `adu-motion reverse` (adudir-reverse.mjs, backend/video_reverse):
//
// - reverse_analyze: the reference (a video file in the project, never a URL) measured into a blueprint kept on disk in
//   the project's .adudir-motion/reverse/<name>/blueprint.json (tens of KB: named by path, never put in the answer).
// - reverse_describe: what the blueprint asks for, slot by slot, in short (the whole record beside the blueprint).
// - reverse_build: the blueprint and the person's footage, words and music made into this project's film: the footage
//   is used where it is (never copied: the build is staged in .adudir-motion/cache/reverse with links to it), the
//   titles' page written as pages/overlay.html, the film written whole. Each a step of the person's activity (undoable).
//   Watermarks and logos of the reference are measured and never drawn; nothing of its pictures, words or music is used.
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { readFilmFile } from '../film-doc.mjs';
import { recordMedia, writeFiles, writeFilm } from '../adudir-edit.mjs';
import { templateState } from '../adudir-template-author.mjs';
/* which of a made template's files are written as the project's text files: the kinds they were before the list an
   assistant may write grew (adudir-sidecar-ops.mjs FILE_TEXT_PATH, 11-20) — a .ts here may be a video, and a large
   .csv or .xml is copied, not read as text */
const MADE_TEXT = /\.(?:html?|css|m?js|json|svg|vtt|txt|md)$/i;
import { FROM_TEMPLATE_MESSAGE, projectOrigin } from '../adudir-project-origin.mjs';
import { removeTree } from '../remove-tree.mjs';

const WHY = { type: 'string', description: 'one sentence; shown in the activity log' };
export const REVERSE_DIR = '.adudir-motion/reverse';
const STAGE = '.adudir-motion/cache/reverse';
const REFERENCE_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);
const FOOTAGE_EXT = new Set(['.mov', '.mp4', '.m4v', '.jpg', '.jpeg', '.png']);  // what video_reverse build takes (build.py)
const URL_LIKE = /^[a-z][a-z0-9+.-]*:/i;

/** A project path as the person's file: never a URL; inside the project (ctx.inside throws otherwise). */
function ownFile(/** @type {any} */ ctx, /** @type {unknown} */ path, /** @type {string} */ what) {
  if (typeof path !== 'string' || !path.trim()) throw new Error(`${what}：要给工程里的文件路径`);
  if (URL_LIKE.test(path.trim()) && !/^[a-z]:[\\/]/i.test(path.trim())) throw new Error(`${what}：只用用户自己的文件（放进工程里的），不从网址下载`);
  return /** @type {string} */ (ctx.inside(path.trim()));
}

/** The JSON a reverse verb printed, or the failure in its words. @param {{ code: number | null, stdout: string, stderr: string }} run */
function answer(run) {
  let json = null;
  try { json = JSON.parse(run.stdout.trim()); } catch { /* said below */ }
  if (json && typeof json === 'object') return /** @type {Record<string, any>} */ (json);
  return { ok: false, error: (run.stderr || run.stdout || `exit ${run.code}`).trim().split('\n').slice(-6).join('\n') };
}

/** A folder name for a reference: its file name, letters and digits kept. @param {string} file */
export const slugOf = (file) => basename(file, extname(file)).normalize('NFC').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'reference';

const round = (/** @type {unknown} */ n, k = 3) => (typeof n === 'number' ? Math.round(n * 10 ** k) / 10 ** k : n);
const json = (/** @type {unknown} */ value) => JSON.stringify(value);
const fail = (/** @type {string} */ error, /** @type {Record<string, unknown>} */ more = {}) => ({ isError: true, text: json({ ok: false, error, ...more }) });

/** analyze's summary, short: counts and the source's shape, not every section. @param {Record<string, any>} s @param {string} bp */
export function analyzeSummary(s, bp) {
  const kinds = /** @type {Record<string, number>} */ ({});
  for (const section of Array.isArray(s.sections) ? s.sections : []) kinds[section.kind] = (kinds[section.kind] ?? 0) + 1;
  const src = s.source ?? {};
  return {
    ok: true, blueprint: bp,
    source: { duration: round(src.duration, 2), width: src.width, height: src.height, fps: src.fps, orientation: src.orientation },
    shots: s.shots, sections: kinds, transitions: Array.isArray(s.transitions) ? s.transitions.length : 0,
    titles: Array.isArray(s.titles) ? s.titles.length : 0,
    caption_lines: (Array.isArray(s.captions) ? s.captions : []).reduce((n, c) => n + (Number(c?.lines) || 0), 0),
    masks: Array.isArray(s.masks) ? s.masks.length : 0,
    watermarks: { found: Array.isArray(s.watermarks) ? s.watermarks.length : 0, drawn: 0 },
    bpm: s.bpm ?? null, slots_valid: s.slots_valid ?? null,
    next: 'reverse_describe (what it asks for), then reverse_build with the person\'s own footage and words',
  };
}

/** describe's record, short: each slot's length and what it asks for in words; caption times left in the file. @param {Record<string, any>} d @param {string} file */
export function describeSummary(d, file) {
  const footage = (Array.isArray(d.footage) ? d.footage : []).map((f) => ({ slot: f.slot, role: f.role, seconds: round(f.seconds, 2), ...(f.count ? { count: f.count } : {}), asks: f.asks?.words ?? null }));
  return {
    ok: d.ok !== false, status: d.status ?? null, ...(Array.isArray(d.errors) && d.errors.length ? { errors: d.errors } : {}),
    duration: round(d.duration, 2), fps: d.fps, footage,
    text: (Array.isArray(d.text) ? d.text : []).map((t) => ({ slot: t.slot, from: round(t.from, 2), until: round(t.until, 2), fits_chars: t.fits_chars, color: t.color })),
    captions: (Array.isArray(d.captions) ? d.captions : []).map((c) => ({ slot: c.slot, lines: c.lines, fits_chars: c.fits_chars, color: c.color })),
    transitions: Array.isArray(d.transitions) ? d.transitions.length : 0,
    music: d.music ? { required: Boolean(d.music.required), bpm: d.music.bpm ?? null } : null,
    fixed: Array.isArray(d.fixed) ? d.fixed : [],
    record: file,
    next: 'reverse_build: texts (one per text slot, in order), captions (one per caption line), assets (the person\'s footage), music (optional)',
  };
}

/** The footage the build may use: files and the files of folders (one level), the person's; the reference left out. */
function footageFiles(/** @type {any} */ ctx, /** @type {string[]} */ paths, /** @type {string | null} */ referenceName) {
  /** @type {string[]} */
  const out = [];
  const take = (/** @type {string} */ file) => {
    const ext = extname(file).toLowerCase();
    if (!FOOTAGE_EXT.has(ext) || basename(file).startsWith('.') || basename(file) === referenceName) return;
    const rel = relative(ctx.root, file).split(sep);
    if (rel[0] === '.adudir-motion' || rel[0] === 'template') return;
    if (!out.includes(file)) out.push(file);
  };
  for (const p of paths) {
    const abs = ownFile(ctx, p, 'assets');
    if (!existsSync(abs)) throw new Error(`assets：${p} 不在工程里`);
    if (statSync(abs).isDirectory()) {
      for (const name of readdirSync(abs).sort()) {
        let f;
        try { f = ctx.inside(join(abs, name)); } catch { continue; }   // a link out of the project: not the project's
        if (statSync(f).isFile()) take(f);
      }
    }
    else take(abs);
  }
  return out;
}

/** `file` in `dir` as `name`: a link (a hard link where a link cannot be made, a copy last), never the file itself written. */
function stageLink(/** @type {string} */ file, /** @type {string} */ to) {
  try { symlinkSync(file, to); return; } catch { /* below */ }
  try { linkSync(file, to); return; } catch { /* below */ }
  copyFileSync(file, to);
}

const attr = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** A free name for a new file in the project's folder `rel` (its name kept, a number added when taken). */
function freeName(/** @type {string} */ root, /** @type {string} */ rel, /** @type {string} */ name) {
  const stem = name.slice(0, name.length - extname(name).length), ext = extname(name);
  for (let i = 1; ; i++) {
    const candidate = i === 1 ? name : `${stem}-${i}${ext}`;
    if (!existsSync(join(root, rel, candidate))) return `${rel}/${candidate}`;
  }
}

/* c5 11-12: memory grows with the reference's length (≈3.2 GB at 52 s portrait): only its first three minutes are measured */
export const REFERENCE_MAX_SECONDS = 180;
/** @param {string} file @returns {Promise<number | null>} */
function lengthOf(file) {
  return new Promise((ok) => {
    const proc = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    proc.stdout.on('data', (d) => { out += d; });
    proc.on('error', () => ok(null));
    proc.on('close', (code) => { const s = Number(out.trim()); ok(code === 0 && s > 0 ? s : null); });
  });
}
/** The first `seconds` of `file` as a copy in `out` (its streams copied, nothing re-encoded). @param {string} file @param {string} out @param {number} seconds */
function firstPart(file, out, seconds) {
  const to = join(out, `reference-first-${seconds}s${extname(file).toLowerCase() === '.mov' ? '.mov' : '.mp4'}`);
  return new Promise((ok, fail) => {
    const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-i', file, '-t', String(seconds), '-map', '0', '-c', 'copy', to], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    proc.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
    proc.on('error', fail);
    proc.on('close', (code) => (code === 0 && existsSync(to) ? ok(to) : fail(new Error(`ffmpeg: ${err.trim() || `exit ${code}`}`))));
  });
}

/** analyses under way, by output folder: one run for a reference, however many times it is asked for */
const analyzing = new Map();
/** how long one call waits for the analysis before saying it goes on (read at each call) */
const analyzeWaitMs = () => Number(process.env.ADU_MOTION_REVERSE_WAIT_MS) > 0 ? Number(process.env.ADU_MOTION_REVERSE_WAIT_MS) : 45_000;
const ANALYZE_KEEP_MS = 10 * 60_000;

/** @type {any[]} */
export const tools = [
  {
    name: 'reverse_analyze',
    description: "A reference video (the person's own file in this project; never a URL) measured into a blueprint of its rhythm and structure: cuts, sections, titles and captions (when, colour), dissolves, camera moves, beats. Watermarks and logos are measured, never drawn. Kept in .adudir-motion/reverse/; the answer is short. Takes a minute or two.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string', description: 'the reference video, a file of the project (assets/…)' } } },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const file = ownFile(ctx, args.path, 'path');
      if (!existsSync(file) || !statSync(file).isFile()) return fail(`${args.path}：工程里没有这个文件`);
      if (!REFERENCE_EXT.has(extname(file).toLowerCase())) return fail(`${args.path}：参考要是一个视频文件（${[...REFERENCE_EXT].join(' ')}）`);
      const rel = `${REVERSE_DIR}/${slugOf(file)}`, out = ctx.inside(rel);
      mkdirSync(out, { recursive: true });
      /* c5 11-12: a 52 s 1080×1920 reference takes 4–5 minutes (266 s measured), longer than a tool call can be trusted
         to wait. The analysis goes on in the background; a call waits up to 45 s for it and else says how far it
         is — calling again with the same path waits on the same run (never a second one) and gives its result. */
      let job = analyzing.get(out);
      if (!job) {
        const began = Date.now();
        const done = (async () => {
          const length = await lengthOf(file);
          const long = length !== null && length > REFERENCE_MAX_SECONDS;
          const source = long ? await firstPart(file, out, REFERENCE_MAX_SECONDS) : file;
          const run = await ctx.cli(['reverse', 'analyze', source, '--out', out]);
          const s = answer(run);
          if (run.code !== 0 || s.ok === false) return fail(`参考视频没有分析出来：${s.error ?? `exit ${run.code}`}`);
          return { text: json({ ...analyzeSummary(s, `${rel}/blueprint.json`), ...(long ? { note: `参考视频较长（${Math.round(/** @type {number} */ (length) / 60)} 分钟），只按前 3 分钟的节奏分析` } : {}) }) };
        })().catch((/** @type {any} */ error) => fail(`参考视频没有分析出来：${String(error?.message ?? error)}`));
        job = { began, done };
        analyzing.set(out, job);
        done.finally(() => { setTimeout(() => { if (analyzing.get(out) === job) analyzing.delete(out); }, ANALYZE_KEEP_MS).unref?.(); });
      }
      const waited = await Promise.race([job.done, new Promise((resolve) => setTimeout(() => resolve(null), analyzeWaitMs()))]);
      if (waited) return waited;
      const seconds = Math.round((Date.now() - job.began) / 1000);
      return { text: `参考视频还在分析（已 ${seconds} 秒；一段 1 分钟左右的竖屏参考大约要 4–5 分钟）。分析在后台继续，不用重新开始：过一会儿用同一个 path 再调用 reverse_analyze 拿结果，期间可以先做别的准备。` };
    },
  },
  {
    name: 'reverse_describe',
    description: 'What a blueprint (from reverse_analyze) asks for, slot by slot: each footage slot\'s length and kind of picture, each title\'s time and how many letters fit, caption lines, music. Short; the whole record is kept beside the blueprint.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['blueprint'], properties: { blueprint: { type: 'string', description: 'the blueprint.json reverse_analyze named' } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const bp = ownFile(ctx, args.blueprint, 'blueprint');
      if (!existsSync(bp)) return fail(`${args.blueprint}：没有这个蓝图（先 reverse_analyze）`);
      const run = await ctx.cli(['reverse', 'describe', bp]);
      const d = answer(run);
      if (!Array.isArray(d.footage)) return fail(`蓝图没有读出来：${d.error ?? `exit ${run.code}`}`);
      const record = join(dirname(bp), 'describe.json');
      writeFileSync(record, JSON.stringify(d, null, 1));
      const summary = describeSummary(d, ctx.projectPath(record));
      return { text: json(summary), ...(run.code === 0 && summary.ok ? {} : { isError: true }) };
    },
  },
  {
    name: 'reverse_build',
    why: true,
    description: "This project's film made from a blueprint and the person's own footage, words and music: the reference's shot lengths, sections, title and caption timing and colours, dissolves; their pictures and words. The footage is used where it is; the titles' page is pages/overlay.html. Replaces the film (refused when it has clips, unless replace). Each write a step that can be taken back.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['blueprint', 'assets', 'why'],
      properties: {
        blueprint: { type: 'string', description: 'the blueprint.json reverse_analyze named' },
        assets: { type: 'array', minItems: 1, maxItems: 200, items: { type: 'string' }, description: 'the person\'s footage: files or folders of the project (a folder: its clips and photos); the reference itself is left out' },
        texts: { type: 'array', maxItems: 40, items: { type: 'string', maxLength: 200 }, description: 'each title\'s words, in the blueprint\'s order' },
        captions: { type: 'array', maxItems: 400, items: { type: 'string', maxLength: 200 }, description: 'each caption line, in order' },
        music: { type: 'string', description: 'the person\'s music, a file of the project (none by default; the reference\'s is never used)' },
        replace: { type: 'boolean', description: 'true: replace a film that has clips' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const bp = ownFile(ctx, args.blueprint, 'blueprint');
      if (!existsSync(bp)) return fail(`${args.blueprint}：没有这个蓝图（先 reverse_analyze）`);
      /** @type {Record<string, any>} */
      let blueprint;
      try { blueprint = JSON.parse(readFileSync(bp, 'utf8')); } catch (e) { return fail(`${args.blueprint}：蓝图读不出来（${/** @type {Error} */ (e).message}）`); }
      const assets = Array.isArray(args.assets) ? args.assets : [args.assets];
      const files = footageFiles(ctx, assets, typeof blueprint.source?.file === 'string' ? blueprint.source.file : null);
      if (!files.length) return fail('assets 里没有能用的素材（视频 .mov .mp4 .m4v，照片 .jpg .png；参考视频本身不算）');
      const music = args.music ? ownFile(ctx, args.music, 'music') : null;
      if (music && !existsSync(music)) return fail(`${args.music}：工程里没有这个文件`);
      const film = readFilmFile(readFileSync(ctx.inside('composition.html'), 'utf8'));
      const clips = film.value ? film.value.tracks.reduce((n, t) => n + t.clips.length, 0) : 0;
      if (clips && args.replace !== true) return fail(`这个工程的时间线上已有 ${clips} 个片段：reverse_build 会整片替换（可以撤销）。先跟用户确认，再带 replace: true。`);

      /* staged: the footage as links named without spaces (so the build uses them where they are, never copies them) */
      const stage = ctx.inside(STAGE);
      removeTree(stage);
      const footageDir = join(stage, 'assets', 'footage');
      mkdirSync(footageDir, { recursive: true });
      /** @type {Map<string, string>} */
      const linked = new Map();   // the staged name → the project's own path
      /** @type {Map<string, string>} */
      const stems = new Map();    // the staged name without its extension → the person's file (a redrawn still's name)
      files.forEach((file, i) => {
        const ext = extname(file).toLowerCase();
        /* a still is linked as .jpeg or .png: a big one is redrawn as <name>.jpg beside it, never over the link */
        const name = `${String(i + 1).padStart(3, '0')}-${slugOf(file)}${ext === '.jpg' ? '.jpeg' : ext}`;
        stageLink(file, join(footageDir, name));
        linked.set(`assets/footage/${name}`, ctx.projectPath(file));
        stems.set(name.slice(0, -extname(name).length), file);
      });
      const own = (/** @type {unknown} */ name) => (typeof name === 'string' ? linked.get(`assets/footage/${name}`) ?? name : name);
      try {
        const argv = ['reverse', 'build', bp, '--assets', footageDir, '--out', stage];
        for (const t of Array.isArray(args.texts) ? args.texts : []) argv.push('--text', String(t));
        for (const c of Array.isArray(args.captions) ? args.captions : []) argv.push('--caption', String(c));
        if (music) argv.push('--music', music);
        const run = await ctx.cli(argv);
        const built = answer(run);
        if (run.code !== 0 || built.ok === false) return fail(`没有生成：${built.error ?? `exit ${run.code}`}`);

        /* the film's sources back to the person's files; a still the build redrew, and nothing else, is new media */
        const o = { why: args.why, by: ctx.who, source: ctx.source, tool: 'reverse_build' };
        let text = readFileSync(join(stage, 'composition.html'), 'utf8');
        /** @type {string[]} */ const made = [];
        const sources = [...new Set([...text.matchAll(/ src="(assets\/[^"#?]+)/g)].map((m) => m[1]))];
        for (const src of sources) {
          let to = linked.get(src);
          if (!to && music && /^assets\/music\.[a-z0-9]+$/i.test(src)) to = ctx.projectPath(music);
          if (!to) {
            const from = join(stage, src);
            if (!existsSync(from)) return fail(`没有生成：${src} 不在生成结果里`);
            const still = stems.get(basename(src, extname(src)));
            to = freeName(ctx.root, 'assets/footage', still ? `${basename(still, extname(still))}${extname(src)}` : basename(src));
            mkdirSync(dirname(ctx.inside(to)), { recursive: true });
            renameSync(from, ctx.inside(to));
            made.push(ctx.inside(to));
          }
          text = text.replace(new RegExp(` src="${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[#?"])`, 'g'), () => ` src="${attr(/** @type {string} */ (to))}`);
        }
        const steps = [];
        if (made.length) steps.push(recordMedia(ctx.root, made, new Set(), o));
        steps.push(writeFiles(ctx.root, [{ path: 'pages/overlay.html', text: readFileSync(join(stage, 'pages', 'overlay.html'), 'utf8') }], o));
        steps.push(writeFilm(ctx.root, text, o));
        /* which footage went where and why, kept beside the blueprint, naming the person's files */
        const picks = join(dirname(bp), 'picks.json');
        const picked = JSON.parse(readFileSync(join(stage, 'picks.json'), 'utf8'));
        for (const p of Array.isArray(picked.picks) ? picked.picks : []) p.src = own(p.src);
        writeFileSync(picks, JSON.stringify(picked, null, 1));
        const notes = Array.isArray(built.notes) ? built.notes : [];
        return { text: json({
          ok: true, film: 'composition.html', overlay: 'pages/overlay.html', picks: ctx.projectPath(picks),
          size: built.size, fps: built.fps, duration: round(built.duration, 2), shots: built.shots, transitions: built.transitions,
          titles: built.titles, captions: built.captions, music: music ? ctx.projectPath(music) : null, watermarks_drawn: 0,
          footage: Array.isArray(built.footage) ? built.footage.map(own) : [], ...(notes.length ? { notes: notes.slice(0, 8), notes_total: notes.length } : {}),
          steps: steps.filter((s) => s.id).length, replaced_clips: clips,
          next: 'look at it and render with verify; then template_guide and template_author_* to make it a template',
        }) };
      } finally { removeTree(stage); }
    },
  },
];

/* 总负责 11-14 (video → template into the product, P1): one call for 阿杜 — 「照这个视频做一个模板」 or a video dropped
   in the conversation. The reference measured (reverse_analyze: in the background, a call waits up to 45 s, calling again
   continues the same run); with no footage given, what the template asks for (reverse_describe) to ask the person;
   with footage, this project's film made (reverse_build). The three steps stay for a finer hand. */
const named = (/** @type {string} */ name) => /** @type {any} */ (tools.find((t) => t.name === name));
/** a step's answer as JSON, or null (a progress sentence, a failure's words) @param {any} r */
const parsed = (r) => { try { const v = JSON.parse(r?.text ?? ''); return v && typeof v === 'object' ? v : null; } catch { return null; } };
tools.push({
  name: 'video_reverse',
  description: "From the person's reference video (a file of this project; never a URL) to this project's film of its rhythm and structure, in one call: the reference is measured (a minute or a few, in the background: when the answer says it is still measuring, call again with the same path, it goes on), then — with the person's footage (and the titles' words) — the film is made here with their footage, words and music; without assets, the answer is what the template asks for (footage, each title's words and how many letters fit, captions, music) to ask the person for. Watermarks and logos of the reference are never drawn; nothing of its pictures, words or music is used. The film written is a step of the person's activity (undoable); a film with clips is replaced only with replace: true, after asking.",
  inputSchema: {
    type: 'object', additionalProperties: false, required: ['path'],
    properties: {
      path: { type: 'string', description: 'the reference video, a file of the project (assets/…)' },
      assets: { type: 'array', minItems: 1, maxItems: 200, items: { type: 'string' }, description: 'the person\'s footage: files or folders of the project (the reference itself is left out). Leave out to learn what the template asks for first' },
      texts: { type: 'array', maxItems: 40, items: { type: 'string', maxLength: 200 }, description: 'each title\'s words, in the order the answer without assets lists them' },
      captions: { type: 'array', maxItems: 400, items: { type: 'string', maxLength: 200 }, description: 'each caption line, in order' },
      music: { type: 'string', description: 'the person\'s music, a file of the project (the reference\'s is never used)' },
      replace: { type: 'boolean', description: 'true: replace a film that has clips (ask the person first)' },
      why: { type: 'string', description: 'one sentence, when the film is made; shown in the activity log' },
    },
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  /** @param {any} args @param {any} ctx */
  async run(args, ctx) {
    /* measured before (the blueprint newer than the reference): taken as it is — the person may take a while to find their
       footage, longer than an analysis is remembered (ANALYZE_KEEP_MS), and measuring again takes minutes */
    const file = ownFile(ctx, args.path, 'path');
    const rel = `${REVERSE_DIR}/${slugOf(file)}/blueprint.json`, kept = ctx.inside(rel);
    const fresh = !analyzing.has(dirname(kept)) && existsSync(kept) && existsSync(file) && statSync(kept).mtimeMs >= statSync(file).mtimeMs;
    const measured = fresh ? { text: json({ ok: true, blueprint: rel }) } : await named('reverse_analyze').run({ path: args.path }, ctx);
    const summary = parsed(measured);
    if (!summary || summary.ok !== true) return measured;              // still measuring (its words), or why it failed
    const blueprint = summary.blueprint;
    if (!Array.isArray(args.assets) || !args.assets.length) {
      const described = await named('reverse_describe').run({ blueprint }, ctx);
      const asks = parsed(described);
      if (!asks) return described;
      return { text: json({ ...summary, step: 'measured', asks,
        next: '把这个模板要什么用一两句话告诉用户（几段素材、每个标题放几个字、要不要字幕和配乐），问到素材（工程里的文件或文件夹）和标题文字后，带上 assets、texts（和 captions、music）再调用 video_reverse' }) };
    }
    return named('reverse_build').run({ blueprint, assets: args.assets, texts: args.texts, captions: args.captions, music: args.music, replace: args.replace, why: typeof args.why === 'string' && args.why.trim() ? args.why : '照参考视频的节奏和结构，用用户的素材做成片' }, ctx);
  },
});

/** The titles the film's overlay page writes (its SPEC), in order: a template's default words. @param {string} root */
function overlayTitles(root) {
  try {
    const page = readFileSync(join(root, 'pages', 'overlay.html'), 'utf8');
    const spec = /const SPEC = (\{.*?\});\n/s.exec(page);
    const titles = spec ? JSON.parse(spec[1]).titles : [];
    return Array.isArray(titles) ? titles.map((t) => String(t?.text ?? '')).filter(Boolean) : [];
  } catch { return []; }
}

/** The film rendered from this project since its film was last written (its render beside composition.html), or null. @param {string} root */
function latestRender(root) {
  let film = 0;
  try { film = statSync(join(root, 'composition.html')).mtimeMs; } catch { return null; }
  const renders = readdirSync(root).filter((f) => extname(f).toLowerCase() === '.mp4').map((f) => ({ f, t: statSync(join(root, f)).mtimeMs })).filter((x) => x.t >= film);
  return renders.sort((a, b) => b.t - a.t)[0]?.f ?? null;
}

/* 总负责 11-14 (video → template P3): the film made from a reference, saved as a template — a generator template
   (adudir.generator/1, as September is): the blueprint, its slots as parameters, the picking frozen as its generator,
   run on the person's footage analysis (with layout: titles keep off faces and stay readable). template_author_check
   then checks it (runs the generator twice on its demo analysis) and template_author_pack packs it. */
tools.push({
  name: 'reverse_template',
  why: true,
  description: "Save this project's film made from a reference video (video_reverse / reverse_build) as a template: template/ becomes a generator template that makes the same kind of film from anyone's footage and words — the reference's rhythm, sections, title timing and colours; the titles' words as its parameters (each within its room); its demo video the project's latest render. Refused when template/ exists. Then template_author_check and template_author_pack.",
  inputSchema: {
    type: 'object', additionalProperties: false, required: ['id', 'name', 'why'],
    properties: {
      id: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$', description: 'the template slug' },
      name: { type: 'string', maxLength: 80, description: 'its name, in the person\'s words' },
      blueprint: { type: 'string', description: 'the blueprint.json (when the project has measured more than one reference)' },
      titles: { type: 'array', maxItems: 40, items: { type: 'string', maxLength: 200 }, description: 'the default words of each title (else the film\'s own)' },
      captions: { type: 'array', maxItems: 400, items: { type: 'string', maxLength: 200 }, description: 'the default caption lines' },
      version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$', description: 'semver (1.0.0)' },
      summary: { type: 'string', maxLength: 300, description: 'one sentence: what it makes' },
      why: WHY,
    },
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  /** @param {any} args @param {any} ctx */
  async run(args, ctx) {
    if (projectOrigin(ctx.root).templated) return fail(FROM_TEMPLATE_MESSAGE);
    if (templateState(ctx.root).present || existsSync(ctx.inside('template'))) return fail('这个工程已经有 template/ 了：要重做，先跟用户确认，撤销或删掉 template/ 再来。');
    let bp = args.blueprint ? ownFile(ctx, args.blueprint, 'blueprint') : null;
    if (!bp) {
      const dir = ctx.inside(REVERSE_DIR);
      const found = existsSync(dir) ? readdirSync(dir).map((d) => join(dir, d, 'blueprint.json')).filter((f) => existsSync(f)) : [];
      if (found.length !== 1) return fail(found.length ? `工程里有 ${found.length} 个参考视频的蓝图：用 blueprint 指明是哪一个` : '工程里还没有参考视频的蓝图：先 video_reverse');
      bp = found[0];
    }
    if (!existsSync(bp)) return fail(`${args.blueprint}：没有这个蓝图`);
    const titles = Array.isArray(args.titles) && args.titles.length ? args.titles : overlayTitles(ctx.root);
    const render = latestRender(ctx.root);
    const stage = ctx.inside(`${STAGE}/template-${Date.now().toString(36)}`);
    removeTree(stage);
    try {
      const argv = ['reverse', 'template', bp, '--id', args.id, '--name', args.name, '--out', stage];
      for (const t of titles) argv.push('--title', t);
      for (const c of Array.isArray(args.captions) ? args.captions : []) argv.push('--caption', c);
      if (args.version) argv.push('--version', args.version);
      if (args.summary) argv.push('--summary', args.summary);
      if (render) argv.push('--preview', join(ctx.root, render));
      const run = await ctx.cli(argv);
      const made = answer(run);
      if (run.code !== 0 || made.ok === false) return fail(`没有存成模板：${made.error ?? `exit ${run.code}`}`);
      /** @type {{ path: string, text: string }[]} */ const texts = [];
      /** @type {string[]} */ const media = [];
      const walk = (/** @type {string} */ dir, /** @type {string} */ rel) => {
        for (const e of readdirSync(dir, { withFileTypes: true })) {
          const r = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) walk(join(dir, e.name), r);
          /* the generator's Python and the demo video: copied and recorded as made by this step (undo removes them);
             the rest written as the project's text files are */
          else if (!MADE_TEXT.test(e.name)) {
            const to = ctx.inside(`template/${r}`);
            mkdirSync(dirname(to), { recursive: true });
            copyFileSync(join(dir, e.name), to);
            media.push(to);
          } else texts.push({ path: `template/${r}`, text: readFileSync(join(dir, e.name), 'utf8') });
        }
      };
      walk(stage, '');
      const o = { why: args.why, by: ctx.who, source: ctx.source, tool: 'reverse_template' };
      const step = writeFiles(ctx.root, texts, o);
      const rec = media.length ? recordMedia(ctx.root, media, new Set(), o) : null;
      return { text: json({ ok: true, template: 'template/', id: args.id, name: args.name, files: step.changed.length + (rec?.changed.length ?? 0),
        titles: made.titles, caption_lines: made.caption_lines, size: made.size, demo_video: render ? `template/previews/demo.mp4（来自 ${render}）` : null,
        next: render ? 'template_author_check，通过后 template_author_pack' : '先 render 出一条片子（带 verify），再重做这一步，让它成为模板的演示视频；或直接 template_author_check 看还缺什么' }) };
    } finally { removeTree(stage); }
  },
});

/** The tools' names (the deep production's alone; never the third-party assistants'). */
export const REVERSE_TOOLS = Object.freeze(tools.map((t) => t.name));
