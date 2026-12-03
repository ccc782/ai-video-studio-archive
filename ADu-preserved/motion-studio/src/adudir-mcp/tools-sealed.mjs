// @ts-check
// ADuDir C19 phase 2 (DECISIONS 41 「效果优先」): a closed template in the project reads and changes like an open one.
// Its files sit in the project by their usual paths (pages/template-<id>/…) but are kept sealed (adudir-sealed.mjs), so
// the built-in read cannot open them: `read` here does, for any text file of the project, in the same form. write_file
// and edit_file (tools-film.mjs) write them back through the desktop, a step kept like any other (its blobs, never the
// text). `template_regenerate` asks MotionGit for a new instance from new parameters (the template's own rules make it:
// they never leave MotionGit) and swaps it in as one step.
import { guidanceText } from '../guidance/route.mjs';
import { templateParameterSummary, templateProductionGuidance } from '../adudir-template-production.mjs';
import { diffLines } from 'diff';
import { readFileSync, statSync } from 'node:fs';
import { recordSealedSteps } from '../adudir-edit.mjs';
import { activeInstances, CLOSED_REFUSAL, sealedAccess, sealedFile, sealedFiles } from '../adudir-sealed.mjs';

const TEXT = /\.(html?|css|m?js|json|svg|vtt|md|txt)$/i;
const FILE_TEXT_MAX = 2 * 1024 * 1024, READ_LINES = 2000, LINE_MAX = 2000;

const access = () => { const a = sealedAccess(); if (!a) throw new Error(CLOSED_REFUSAL); return a; };

/** A closed template's file as text. @param {any} ctx @param {string} path the project's path */
export async function sealedText(ctx, path) { return (await access().read(ctx.root, path)).toString('utf8'); }

/** Every text file of the closed templates, opened for one call (locate, status). @param {any} ctx @returns {Promise<Map<string, string>>} */
export async function sealedTexts(ctx) {
  const out = new Map();
  for (const f of sealedFiles(ctx.root)) if (TEXT.test(f.path) && f.bytes <= FILE_TEXT_MAX) out.set(f.path, await sealedText(ctx, f.path));
  return out;
}

/** "  path  +n −m lines", as a file write says it. @param {string} path @param {string | null} before @param {string} after */
function lines(path, before, after) {
  if (before == null) return `+ ${path}  (${after.split('\n').length} lines)`;
  let plus = 0, minus = 0;
  for (const part of diffLines(before, after)) { if (part.added) plus += part.count ?? 0; else if (part.removed) minus += part.count ?? 0; }
  return `  ${path}  +${plus} −${minus} lines`;
}

/**
 * A closed template's file written whole (write_file / edit_file on it): through the desktop, kept as a step.
 * @param {any} ctx @param {string} path @param {string} before @param {string} after @param {string} why
 */
export async function writeSealed(ctx, path, before, after, why) {
  if (before === after) return { changed: [] };
  if (Buffer.byteLength(after, 'utf8') > FILE_TEXT_MAX) throw new Error(`${path}: over 2 MB`);
  const w = await /** @type {any} */ (access()).write(ctx.root, path, Buffer.from(after, 'utf8'));
  return recordSealedSteps(ctx.root, [{ path, instance: w.instanceId, rel: w.rel, before: w.previous, after: w.blob, lines: lines(path, before, after) }],
    { why, by: ctx.who, source: ctx.source });
}

/** The tools a closed project adds (its own: an open project's list stays the same bytes). @type {any[]} */
export const tools = [
  {
    name: 'read',
    description: "Read a text file of the project with line numbers (offset: first line, 1-based; limit: how many). The template's pages (pages/template-<id>/…) are read here: the built-in read cannot open them.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['path'],
      properties: { path: { type: 'string' }, offset: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 5000 } },
    },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const abs = ctx.inside(args.path), path = ctx.projectPath(args.path);
      let text;
      if (sealedFile(ctx.root, path)) text = await sealedText(ctx, path);
      else {
        let size;
        try { size = statSync(abs).size; } catch { throw new Error(`${path}: no such file`); }
        if (size > FILE_TEXT_MAX) throw new Error(`${path}: over 2 MB`);
        text = readFileSync(abs, 'utf8');
      }
      const all = text.split('\n'), from = Math.max(1, args.offset ?? 1), count = args.limit ?? READ_LINES;
      const shown = all.slice(from - 1, from - 1 + count).map((line, i) => `${String(from + i).padStart(6)}\t${line.length > LINE_MAX ? `${line.slice(0, LINE_MAX)}…` : line}`);
      const rest = all.length - (from - 1 + shown.length);
      return { text: [`${path}`, ...shown, rest > 0 ? `（还有 ${rest} 行：offset ${from + shown.length}）` : `（共 ${all.length} 行）`].join('\n') };
    },
  },
  {
    name: 'template_brief',
    description: "A 专业版模板's interview, to ask the person what its film should be: the template's guide (interview.goal / how / questions in n order, each with what it fills; conversation; params; copy; notes), its params_schema, the parameters now and user_set (what the person already chose: not asked again), what the footage says (dialogue: clips with words, by when shot) and the footage (clip, when, duration); used_talk when the template keeps one. Reads only. Pending: template_make after the interview. Already made: template_regenerate only when the requested change requires a new film.",
    inputSchema: { type: 'object', additionalProperties: false, properties: { template: { type: 'integer', description: 'its id; left out: the project\'s one 专业版模板' } } },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { askHost } = await import('./tools-expert.mjs');
      const r = await askHost('template_brief', { input: { ...(args.template !== undefined ? { template: args.template } : {}) }, why: '读模板的访谈说明' }, ctx);
      if (!r?.ok) throw new Error(String(r?.message ?? '模板的访谈说明没读到'));
      const details = r.details ?? {};
      return { text: JSON.stringify({ ...details, production: { ...templateProductionGuidance(details.guide, 'adudir-assistant'), parameterSummary: templateParameterSummary(details.params_schema) },
        next: details.template?.pending ? '按本模板访谈和已给素材补全必要信息，再用 template_make 首次制作。访谈问的是用户自己的内容：模板的题材和示例只是示例，用户的题材不一样时照样做，不要让用户换题材或准备示例里那种内容。'
          : `保留 user_set。局部修改处理指定镜头；需要重新编排时用 template_regenerate。${guidanceText('adudir-assistant').proNewFootage}` }, null, 1) };
    },
  },
  {
    /* 总负责 11-13 (用户：「用模板那肯定还有用户引导啊」): a 专业版模板 started from the home page has its footage looked at and no
       film yet; its interview first (template_brief: pending true), then this, once */
    name: 'template_make',
    why: true,
    description: "A 专业版模板 started from the home page whose film is not made yet (template_brief says template.pending: true): ask its interview first (template_brief's guide.interview, each question skippable, with the choice questions; polish the person's answers into the story sentences its params_schema takes and let them confirm), then make the film once with those params (left out: the template decides by the footage), each in exactly the form params_schema gives (a story sentence is an object, e.g. story: { hook: { text: '…' } }). Refused: fix the form by params_schema and make it again; a sentence the person chose is never quietly left out (one that cannot fit, e.g. too long: tell them which and why, and agree a change). The film is placed in this project; then the template's own tools (template_regenerate …) apply. A timeline that already has clips: the call comes back with the question to ask the person (the new film in the timeline's place, or put in with those clips kept above it); ask it, never choose for them, then call again with existing. One step in the person's activity: undo puts the timeline back as it was and the template waits again.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['why'],
      properties: {
        template: { type: 'integer', description: 'its id; left out: the one waiting in this project' },
        params: { type: 'object', description: 'the parameters from the interview (only those the person gave; params_schema)' },
        existing: { type: 'string', enum: ['replace', 'keep'], description: 'only when the timeline already has clips, and only what the person chose when asked: "replace" the new film takes the timeline\'s place; "keep" the clips there stay on tracks above the new film. Left out the first time: the call comes back with the question to ask.' },
        why: { type: 'string', minLength: 1, description: 'one sentence, the person\'s language' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { askHost } = await import('./tools-expert.mjs');
      // (the tool service does not check an enum for us: a choice that is neither is not sent on as one)
      if (args.existing !== undefined && args.existing !== 'replace' && args.existing !== 'keep') throw new Error('existing 只能是 "replace"（用新片子替换现有时间线）或 "keep"（现有片段留在新片子上面的轨道），按用户选的那一种传；用户还没选就先问');
      /* 总指挥 11-20 (方案 A): the film as it is before the make, kept with the step — undo puts it back and the template waits again */
      const filmBefore = readFileSync(`${ctx.root}/composition.html`, 'utf8');
      ctx.progress?.(1, undefined, '按访谈做整部片子');
      const r = await askHost('template_make', { input: { ...(args.template !== undefined ? { template: args.template } : {}), params: args.params ?? {}, ...(args.existing ? { existing: args.existing } : {}) }, why: args.why }, ctx);
      if (!r?.ok) throw new Error(String(r?.message ?? '片子没有做出来'));
      const d = r.details ?? {};
      let kept = '';
      if (Number.isSafeInteger(d.template) && typeof d.instance === 'string') {
        recordSealedSteps(ctx.root, [{ make: { template_id: d.template, after: d.instance, title: typeof d.title === 'string' ? d.title : '', version: typeof d.version === 'string' ? d.version : '' },
          lines: `  模板「${typeof d.title === 'string' && d.title ? d.title : d.template}」：做出整部片子${args.existing === 'keep' ? '（原有片段留在上面的轨道）' : args.existing === 'replace' ? '（替换了原来的时间线）' : ''}` }],
          { why: args.why, by: ctx.who, source: ctx.source, filmBefore, op: 'templateMake' });
        kept = '这一步记在用户的剪辑动态里，可以撤销（undo 回到做片子之前的时间线，模板回到等首次制作）。';
      }
      return { text: [String(r.summary ?? '整部片子做好了'), '', `片子已经在时间线上；先 look 看几处，再告诉用户做了什么（用了哪些故事句、哪些交给素材）。${kept}`,
        /* B261120-57: what the template wrote in for its own topic (a title, a card) and the person's content is not */
        '画面上模板写死、和用户内容不一样的示例文字（标题、卡片上的字），改成用户的内容：有参数就用 template_regenerate 改参数，没有参数就用 read 找到模板页面和数据里的这些字，edit_file 直接改代码。改完告诉用户改了哪几处。'].join('\n') };
    },
  },
  {
    name: 'template_regenerate',
    why: true,
    description: "A closed template's film made again from new parameters (in the form its params_schema gives: template_brief), by the template's own rules: shots, timing and layout follow them; the pages come back new, your edits to the old ones do not carry over (say so). It uses the footage the film was first made from, unless footage: 'current' — then the project's footage is looked at again (the talk heard again, credits as usual) and footage added since goes in: ask the person before. One step: undo takes it back.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['why'],
      properties: {
        template: { type: 'integer', description: 'its id; left out: the project\'s one closed template' },
        params: { type: 'object', description: 'the parameters to change (the rest kept)' },
        footage: { type: 'string', enum: ['current'], description: "the project's footage now instead of the first making's (the person asked for their new footage in it)" },
        why: { type: 'string', minLength: 1, description: 'one sentence, the person\'s language' },
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const mounted = activeInstances(ctx.root);
      const pick = args.template === undefined ? (mounted.length === 1 ? mounted[0] : null) : mounted.find((i) => i.template_id === Number(args.template));
      if (!pick) throw new Error(mounted.length ? `template：这个工程有 ${mounted.length} 个模板（${mounted.map((i) => i.template_id).join('、')}），说要哪一个` : '这个工程没有需要重新生成的模板');
      const a = /** @type {any} */ (access());
      if (!a.regenerate) throw new Error(CLOSED_REFUSAL);
      const filmBefore = readFileSync(`${ctx.root}/composition.html`, 'utf8');
      ctx.progress?.(1, undefined, '模板正在重新生成');
      const r = await a.regenerate(ctx.root, { template_id: pick.template_id, params: args.params ?? {}, ...(args.footage === 'current' ? { footage: 'current' } : {}), why: args.why });
      const step = recordSealedSteps(ctx.root, [{ swap: { template_id: pick.template_id, before: r.before, after: r.after }, lines: `  ${pick.mount}/：重新生成（${r.files?.length ?? '?'} 个文件）` }],
        { why: args.why, by: ctx.who, source: ctx.source, filmBefore, op: 'templateRegenerate' });
      /* 模板问题 / 总指挥 11-21: what the app did to the parameters (a clip's name moved to its file's new one; one whose file is
         gone taken out) is said, for 阿杜 to ask the person */
      const notes = Array.isArray(r.notes) ? r.notes.filter((n) => typeof n === 'string' && n).map((n) => `注意：${n}`) : [];
      return { text: [...step.changed, `入口：${r.entry}`, ...notes, '', '已写入，记在用户的剪辑动态里，可以撤销（undo 换回上一版）。之前对旧页面的修改不在新页面里：需要的话再改一次。'].join('\n') };
    },
  },
];
export const SEALED_TOOL_NAMES = Object.freeze(tools.map((t) => t.name));
