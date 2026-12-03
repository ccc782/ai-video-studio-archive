// @ts-check
// ADuDir C16 (AD-15, c5's next batch): the free media and the film's timing and subtitles. Voices to choose from, the sound
// effects and music that ship with ADu Director (searched, a pick copied in), cues, a song's beat grid, the subtitles and
// their style. What a tool writes into the project is kept as a step (who, why) to be taken back.
// Paid ones (voice-over, subtitle translation) wait for the engine to quote and ask the person first (61, C15).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { recordFileChanges, recordMedia, writeFiles } from '../adudir-edit.mjs';
import { captionLines, captionLinesText, captionTextChanges, missedSpeech, missedSpeechText } from './captions-lines.mjs';
import { LIBRARY_EMPTY } from '../adudir-music-library.mjs';
import { askHost, hostThere } from './tools-expert.mjs';

/** @param {string} text @param {number} [n] */ const tail = (text, n = 80) => text.trim().split('\n').slice(-n).join('\n');
/** @param {any} run */ const said = (run) => [run.stdout.trim(), run.code === 0 ? '' : tail(run.stderr, 20)].filter(Boolean).join('\n');
const WHY = { type: 'string', description: 'one sentence, the person\'s language' };
/** @param {any} why */ const needWhy = (why) => { if (typeof why !== 'string' || !why.trim()) throw new Error('why：用一句话说明为什么改（会显示在用户的剪辑动态里）'); };

/** A text file of the project as it is now (null: none). @param {string} root @param {string} rel */
const textOf = (root, rel) => (existsSync(join(root, rel)) ? readFileSync(join(root, rel), 'utf8') : null);

/**
 * Run a command that writes text files of the project, and keep what it changed as a step.
 * @param {any} ctx @param {string[]} argv @param {string[]} paths what it may change @param {string} why @param {string} op
 */
async function writing(ctx, argv, paths, why, op) {
  const before = paths.map((p) => textOf(ctx.root, p));
  const run = await ctx.cli(argv, { timeoutMs: 5 * 60_000 });
  const changes = paths.map((path, i) => ({ path, before: before[i], after: textOf(ctx.root, path) })).filter((c) => c.before !== c.after);
  const step = changes.length ? recordFileChanges(ctx.root, changes, { why, by: ctx.who, source: ctx.source, op }) : { changed: [] };
  return { run, step };
}

/**
 * Run a command that copies media into folders of the project, and keep the new files as a step.
 * @param {any} ctx @param {string[]} argv @param {string[]} folders @param {string} why @param {string} tool
 */
async function copying(ctx, argv, folders, why, tool) {
  const list = (/** @type {string} */ f) => (existsSync(join(ctx.root, f)) ? readdirSync(join(ctx.root, f)).map((n) => join(ctx.root, f, n)) : []);
  const before = new Set(folders.flatMap(list));
  const run = await ctx.cli(argv, { timeoutMs: 5 * 60_000 });
  const made = folders.flatMap(list).filter((f) => !before.has(f));
  const step = made.length ? recordMedia(ctx.root, made, new Set(), { why, by: ctx.who, source: ctx.source, tool }) : { changed: [] };
  return { run, step };
}

/** @type {any[]} */
export const tools = [
  {
    name: 'voices',
    description: "Voices for voice-over (the linked MotionGit account): voiceId, name, language, gender.",
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      language: { type: 'string' }, gender: { type: 'string', enum: ['m', 'f'] },
      prompt: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 50 } } },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const argv = ['get', 'voice'];
      for (const k of ['language', 'gender', 'prompt', 'limit']) if (args[k] !== undefined) argv.push(`--${k}`, String(args[k]));
      const run = await ctx.cli(argv, { timeoutMs: 2 * 60_000 });
      return { text: said(run) || 'no voices', ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'sfx_library',
    description: "Built-in sound effects (free): search (query), or pick an id into assets/audio/sfx (why). Place it with edit add.",
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      query: { type: 'string' }, pick: { type: 'string' },
      limit: { type: 'integer', minimum: 1, maximum: 50 }, why: WHY } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (!args.query === !args.pick) throw new Error('query (search) or pick (copy one in), one of them');
      if (args.pick) {
        needWhy(args.why);
        const { run, step } = await copying(ctx, ['get', 'sfx', '--library', '--pick', String(args.pick)], ['assets/audio/sfx'], args.why, 'sfx_library');
        return { text: [said(run), ...(step.changed.length ? ['', '已记在用户的剪辑动态里'] : [])].join('\n'), ...(run.code === 0 ? {} : { isError: true }) };
      }
      const run = await ctx.cli(['get', 'sfx', '--library', '--query', String(args.query), ...(args.limit ? ['--limit', String(args.limit)] : [])], { timeoutMs: 60_000 });
      return { text: said(run) || 'nothing found', ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'music_library',
    description: "Built-in and the person's music (free): search (query, mood, category; none of them: everything, limit 50 at most), or pick an id into assets/audio/music with its beat grid (why). Music a template names is kept; otherwise search by the film's mood (the person's own music comes first). Tracks not on this computer yet are downloaded when picked.",
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      query: { type: 'string' }, mood: { type: 'string' }, pick: { type: 'string' },
      category: { type: 'string', enum: ['vlog-pop'], description: 'vlog-pop: 流行 Vlog — melodic, bright, light background music for travel and daily life (when the library has tracks in it; it answers so when not)' },
      limit: { type: 'integer', minimum: 1, maximum: 50 }, why: WHY } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (args.pick) {
        needWhy(args.why);
        /* 总指挥 11-16 (教程 #910: 三次 fetch failed): in the app's deep production this runs with no network but loopback, so
           a built-in track not here yet is downloaded by the app (music_fetch: the library's own sources only), then
           copied in as before. The person's own tracks (my-…) are here already */
        if (!String(args.pick).startsWith('my-') && hostThere()) {
          const fetched = await askHost('music_fetch', { input: { id: String(args.pick) }, why: args.why }, ctx)
            .catch((/** @type {unknown} */ error) => ({ ok: false, reason: 'failed', message: error instanceof Error ? error.message : String(error) }));
          /* not a track of the library (details.notInLibrary): the pick below says so */
          if (!fetched.ok) return { text: `配乐没有下载下来：${String(fetched.message ?? '')}`, isError: true };
        }
        const { run, step } = await copying(ctx, ['get', 'music', '--library', '--pick', String(args.pick)], ['assets/audio/music'], args.why, 'music_library');
        return { text: [said(run), ...(step.changed.length ? ['', '已记在用户的剪辑动态里'] : [])].join('\n'), ...(run.code === 0 ? {} : { isError: true }) };
      }
      /* Aripu-运维 11-13 (N1 r20, r56: no query, an error, asked again): nothing to search by — the whole library listed */
      const argv = ['get', 'music', '--library'];
      if (args.query) argv.push('--query', String(args.query));
      if (args.mood) argv.push('--mood', String(args.mood));
      if (args.category) argv.push('--category', String(args.category));
      if (args.limit) argv.push('--limit', String(args.limit));
      let run = await ctx.cli(argv, { timeoutMs: 60_000 });
      /* 02 走查 11-12: no music here at all — the app puts its built-in (free, CC0) library in, then this searches again;
         the person was asked to open the music panel first before */
      if (run.code === 0 && run.stdout.includes(LIBRARY_EMPTY)) {
        ctx.progress?.(0, undefined, '正在准备内置配乐');
        const seeded = await askHost('music_seed', { input: {}, why: '准备内置配乐' }, ctx).catch((/** @type {unknown} */ error) => ({ ok: false, message: error instanceof Error ? error.message : String(error) }));
        if (!seeded.ok) return { text: [said(run), '', `内置配乐没有准备好：${String(seeded.message ?? '')}`].join('\n') };
        run = await ctx.cli(argv, { timeoutMs: 60_000 });
        return { text: [String(seeded.summary ?? '已准备好内置配乐'), said(run) || 'nothing found'].join('\n'), ...(run.code === 0 ? {} : { isError: true }) };
      }
      return { text: said(run) || 'nothing found', ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'cues',
    description: "Named moments (cues.json): list, set (name, anchor), confirm, rm. Pages read filmHost.cue(name). Changes need why.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['action'], properties: {
      action: { type: 'string', enum: ['list', 'set', 'confirm', 'rm'] },
      name: { type: 'string' }, anchor: { type: 'object', description: '{word,clip,n} | {bar,beat,clip} | {clip,edge:start|end} | {at}; + offset' },
      names: { type: 'array', items: { type: 'string' } }, why: WHY } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (args.action === 'list') { const run = await ctx.cli(['cues'], { timeoutMs: 60_000 }); return { text: said(run) || 'no cues', ...(run.code === 0 ? {} : { isError: true }) }; }
      needWhy(args.why);
      let argv;
      if (args.action === 'set') {
        if (typeof args.name !== 'string' || !args.anchor || typeof args.anchor !== 'object') throw new Error('set: name and anchor');
        argv = ['cues', 'set', args.name, JSON.stringify(args.anchor)];
      } else if (args.action === 'confirm') argv = ['cues', 'confirm', ...(args.names ?? [])];
      else { if (!args.names?.length) throw new Error('rm: names'); argv = ['cues', 'rm', ...args.names]; }
      const { run, step } = await writing(ctx, argv, ['cues.json'], args.why, 'cues');
      return { text: [said(run), ...(step.changed.length ? ['', '已记在用户的剪辑动态里，可以逐条撤销'] : [])].join('\n'), ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'beats',
    description: "A song's beat grid (BPM, beats, bars, sections, accents), kept beside it as <name>.beats.json. bars: also each bar's start (seconds of the file) and the sections' bars — what music hits are written with, no need to read the .beats.json.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string' }, bars: { type: 'boolean', description: 'list each bar\'s start and the sections' } } },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const run = await ctx.cli(['beats', ctx.projectPath(args.path)], { timeoutMs: 5 * 60_000 });
      let text = said(run) || 'no beats';
      /* Aripu-运维 11-13 (A1: both runs read the .beats.json after the summary): the bars' starts, when asked */
      if (run.code === 0 && args.bars) {
        try {
          const beats = JSON.parse(readFileSync(join(ctx.root, ctx.projectPath(args.path).replace(/\.[^./]+$/, '.beats.json')), 'utf8'));
          const bars = (beats.bars ?? []).map((/** @type {any} */ b) => `${b.n} ${Number(b.at).toFixed(2)}`);
          const sections = (beats.sections ?? []).map((/** @type {any} */ x, /** @type {number} */ i) => `${i + 1}. 小节 ${x.bars?.[0]}–${x.bars?.[1]}（${Number(x.from).toFixed(1)}–${Number(x.to).toFixed(1)} s，${x.level}）`);
          text += `\n每小节开始（文件第几秒）：${bars.join(' · ')}${sections.length ? `\n段落：\n${sections.join('\n')}` : ''}`;
        } catch { text += '\n（小节表读不到）'; }
      }
      return { text, ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
  {
    name: 'caption_text',
    why: true,
    description: "Change a subtitle line's words everywhere at once: its .vtt cue and every file saying it exactly (tl.json / tl.js with their timed words, pages), new words timed between their neighbours; then checks the pages' word lookups (W) still find theirs. One step in the activity log.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['id', 'text', 'why'], properties: {
      id: { type: 'string', description: '<clip>#<n> from captions summary' }, text: { type: 'string', description: 'the new words; "" takes the line out' },
      override_person: { type: 'boolean', description: 'change a line the person typed in ADu Director (only when they asked)' }, why: WHY } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { line, files, skipped, notes, lookups, checked } = captionTextChanges(ctx.root, String(args.id), String(args.text), { overridePerson: args.override_person === true });
      const step = files.length ? writeFiles(ctx.root, files, { why: args.why, by: ctx.who, source: ctx.source }) : { changed: [] };
      /* a page looking up a word the line no longer says stops with an error: said first, with the fix */
      const broken = lookups.map((/** @type {any} */ p) => `  ${p.file}:${p.line} ${p.call}：${p.line_id} 现在说「${p.words}」，找不到「${p.phrase}」`);
      return { text: [...(broken.length ? [`⚠ ${broken.length} 处页面按词查找会失败（页面会报错），请用 edit_file 改成新句里有的词：`, ...broken, ''] : []),
        `${line.id} 「${line.text}」 → 「${args.text}」`, ...step.changed, ...skipped.map((x) => `not changed: ${x}`), ...notes,
        ...(step.changed.length ? ['', `已写入，记在用户的剪辑动态里（一步），可以撤销${checked && !broken.length ? '；按词查找这句的页面都核对过了' : ''}`] : [])].join('\n') };
    },
  },
  {
    name: 'captions',
    description: "The subtitles: summary (with each line: its id, seconds, words, source .vtt and cue, and the files that say it too; query filters), style (JSON), or set_style (only the fields given; why). Change a line's words with caption_text.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['action'], properties: {
      action: { type: 'string', enum: ['summary', 'style', 'set_style'] }, query: { type: 'string', description: 'summary: lines with these words' },
      style: { type: 'object', description: 'look outline|bar|bold|yellow|clean|crisp; bilingual; language; lineCells 8–24; karaoke{mode color|fill|box|pop,color}; secondary{sizeRatio,weight,fill}; fonts{lang:font}; pos{x,y}' }, why: WHY } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (args.action === 'summary') {
        /* the lines with where each is kept (38's P0: finding a line's file took 8 of 15 rounds) */
        const lines = captionLines(ctx.root, { query: args.query });
        const run = args.query ? null : await ctx.cli(['captions'], { timeoutMs: 60_000 });
        /* F22: what the transcript may have missed (sound no word covers), with the whole summary only */
        let missed = '';
        if (!args.query) try { missed = missedSpeechText(missedSpeech(ctx.root)); } catch { /* not read: said nothing */ }
        return { text: [run ? said(run) : '', lines.length ? captionLinesText(lines) : `no subtitle line${args.query ? ` with 「${args.query}」` : ''}`, missed].filter(Boolean).join('\n\n') };
      }
      if (args.action === 'style') {
        const run = await ctx.cli(['captions', 'style'], { timeoutMs: 60_000 });
        return { text: said(run) || 'no subtitles', ...(run.code === 0 ? {} : { isError: true }) };
      }
      needWhy(args.why);
      if (!args.style || typeof args.style !== 'object') throw new Error('set_style: style (the fields to change)');
      const { run, step } = await writing(ctx, ['captions', 'style', JSON.stringify(args.style)], ['.adudir-motion/subtitles.json'], args.why, 'captionStyle');
      return { text: [said(run), ...(step.changed.length ? ['', '已记在用户的剪辑动态里，可以逐条撤销'] : [])].join('\n'), ...(run.code === 0 ? {} : { isError: true }) };
    },
  },
];
