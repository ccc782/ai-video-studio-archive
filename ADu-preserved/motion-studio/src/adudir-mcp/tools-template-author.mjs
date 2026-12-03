// @ts-check
// ADuDir C17 §5 (motiongit-com-c5, 11-11): a blank project made into a template with the person, in the deep production
// only (not the third-party assistants' tools). The template's source is the project's own `template/`; installed
// templates (the library, the person's packages) are never touched here.
//
// - template_guide: MotionGit's template guide (C17 §4), asked through the app (this process holds no Key and has no
//   network but loopback: AD-18); the app keeps it in memory only.
// - template_author_init: template/ from one page of the film (adudir-template-scaffold.mjs), written as one step of the
//   person's activity (writeFiles; copied pictures and sounds by recordMedia), so it can be taken back.
// - template_author_check: the source, then the package as MotionGit checks an upload (adudir-template-author.mjs), then
//   a short render of the entry with its demo values (presets/demo.json): the template's demo video (previews/demo.mp4,
//   declared in motion.json), which MotionGit needs to publish (its page, card and poster), kept as a step.
// - template_author_pack: the author .motion, kept in the project's cache; the person saves or uploads it from the app.
import { projectKind } from '../adudir-project-kind.mjs';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { recordMedia, writeFiles } from '../adudir-edit.mjs';
import { PREVIEW_VIDEO, TEMPLATE_DIR, checkTemplate, packTemplate, packageName, previewManifest, previewPage, problemLine, sizeText, sourceProblems, templateState } from '../adudir-template-author.mjs';
import { scaffoldTemplate } from '../adudir-template-scaffold.mjs';
import { FROM_TEMPLATE_MESSAGE, projectOrigin } from '../adudir-project-origin.mjs';
import { askHost } from './tools-expert.mjs';

const WHY = { type: 'string', description: 'one sentence; shown in the activity log' };
const CACHE = '.adudir-motion/cache/template';

/** A frame of a video as a still (ffmpeg on the PATH), or null. @param {string} video @param {number} at @param {string} out */
function still(video, at, out) {
  return new Promise((ok) => {
    const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-ss', String(at), '-i', video, '-frames:v', '1', out], { stdio: 'ignore', windowsHide: true });
    proc.on('error', () => ok(null));
    proc.on('close', (code) => ok(code === 0 && existsSync(out) ? out : null));
  });
}

/** Windows 上文件被别的进程开着（预览在放演示视频、杀毒或索引在读）时覆盖/删除会报的错误码 */
const LOCKED = new Set(['EPERM', 'EBUSY']);
const sleep = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * 覆盖或删除演示视频、模板包这类可能正被打开的文件：Windows 上它们常被预览或系统短暂占着（EPERM/EBUSY），
 * 等一小会儿通常就放开了，所以只对这两种错误重试几次（间隔逐次加长）；其它错误照旧立即失败。
 * @template T
 * @param {() => T} action
 * @param {{ tries?: number, wait?: (attempt: number) => number, pause?: (ms: number) => Promise<unknown> }} [o]
 * @returns {Promise<T>}
 */
export async function whileLocked(action, o = {}) {
  const tries = o.tries ?? 5, wait = o.wait ?? ((n) => Math.min(400, 100 * n)), pause = o.pause ?? sleep;
  for (let attempt = 1; ; attempt++) {
    try { return action(); } catch (error) {
      if (attempt >= tries || !LOCKED.has(/** @type {any} */ (error)?.code)) throw error;
      await pause(wait(attempt));
    }
  }
}

/** @type {any[]} */
export const tools = [
  {
    name: 'template_guide',
    description: "MotionGit's template guide: its contents (no section), or one section by id. Read before making a template.",
    inputSchema: { type: 'object', additionalProperties: false, properties: { section: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$', description: 'a section id from the contents' } } },
    annotations: { readOnlyHint: true, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const r = await askHost('template_guide', { input: args.section ? { section: args.section } : {}, why: '查阅模板制作手册' }, ctx);
      return r.ok ? { text: String(r.summary ?? '') } : { isError: true, text: String(r.message ?? '模板制作手册没有打开') };
    },
  },
  {
    name: 'assistant_skill',
    description: "The experience of making each kind of template, as skills: no argument — every skill with its version, triggers and sections; skill — its contents; skill and section — that section. Read core, then the skill of the kind being made, before making a template or a film; their rules come before your own habits.",
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      skill: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$', description: 'a skill name from the contents (core, talking-head, vlog, …)' },
      section: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{0,63}$', description: 'a section id of that skill' },
      file: { type: 'string', maxLength: 120, description: 'with skill preferences: a file the preferences name (头像, Logo…), copied into assets/brand/' } } },
    annotations: { readOnlyHint: true, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      /* no skill asked: core's and this project's kind's contents come with the list (one round, not three) */
      const kind = args.skill ? null : projectKind(ctx.root)?.kind;
      const input = { ...(args.skill ? { skill: args.skill } : { with: ['core', ...(kind && kind !== 'other' ? [kind] : [])] }), ...(args.section ? { section: args.section } : {}), ...(args.file ? { file: args.file } : {}) };
      const r = await askHost('assistant_skill', { input, why: '查阅助手 skill' }, ctx);
      return r.ok ? { text: String(r.summary ?? '') } : { isError: true, text: String(r.message ?? '助手 skill 没有打开') };
    },
  },
  {
    name: 'template_author_init',
    why: true,
    description: "Make this project's template/ from one page of the film: the page and what it loads, its declared params as params.schema.json and presets/demo.json, motion.json, guide.json, README.md. Refused when template/ exists.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['id', 'name', 'why'],
      properties: {
        id: { type: 'string', pattern: '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$', description: 'the template slug' },
        name: { type: 'string', maxLength: 80, description: 'its name, in the person\'s words' },
        summary: { type: 'string', maxLength: 300, description: 'one sentence: what it makes' },
        page: { type: 'string', description: 'the page (when the film has several)' },
        version: { type: 'string', description: 'semver (1.0.0)' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      /* DECISIONS 41: a project made from a template is never made, checked or packed as a template */
      if (projectOrigin(ctx.root).templated) return { isError: true, text: FROM_TEMPLATE_MESSAGE };
      /* a generator template (many pages and a generator, made as such): kept as it is, never made again from a page */
      const state = templateState(ctx.root);
      if (state.present && state.kind === 'generator') {
        return { text: [`这个工程的 template/ 是生成器型模板：${state.name ?? state.id ?? ''} ${state.version ?? ''}（入口 ${state.entry ?? '?'}），保留不动，不再从页面生成。`,
          '改它就直接改 template/ 里的文件；改好后 template_author_check（会在本机把生成器用演示参数和演示分析清单跑两遍，确认结果一样）。'].join('\n') };
      }
      const plan = scaffoldTemplate(ctx.root, { id: args.id, name: args.name, summary: args.summary, page: args.page, version: args.version });
      const o = { why: args.why, by: ctx.who, source: ctx.source, tool: 'template_author_init' };
      const step = writeFiles(ctx.root, plan.texts, o);
      /** @type {string[]} */ const copied = [];
      for (const c of plan.copies) {
        const to = ctx.inside(c.path);
        mkdirSync(dirname(to), { recursive: true });
        copyFileSync(c.from, to);
        copied.push(to);
      }
      const media = copied.length ? recordMedia(ctx.root, copied, new Set(), o) : null;
      return { text: [
        `已生成 template/（${step.changed.length + (media?.changed.length ?? 0)} 个文件），已记在用户的剪辑动态里，可以撤销。`,
        `入口页面：template/${plan.entry}（来自 ${plan.page}）；${plan.width}×${plan.height}，${Math.round(plan.fps * 1000) / 1000}fps，${plan.duration} 秒。`,
        `可改参数：${plan.params.length ? plan.params.join('、') : '没有（页面还没有声明 window.film.params）'}`,
        ...(plan.notes.length ? ['注意：', ...plan.notes.map((n) => `- ${n}`)] : []),
        '下一步：按 template_guide 的 guide-json、presets-and-demo 两章改写 guide.json（fit 的 goodFor / notFor / genres，copy 的规则）、presets/demo.json 和 README.md；只改 template/ 里的文件，再 template_author_check。',
      ].join('\n') };
    },
  },
  {
    name: 'template_author_check',
    description: "Check template/ as MotionGit checks an upload (one problem a line); then render its entry with presets/demo.json (a few seconds) as its demo video (template/previews/demo.mp4, which publishing needs) and show a frame. preview false: the check only.",
    inputSchema: { type: 'object', additionalProperties: false, properties: { preview: { type: 'boolean' } } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      /* DECISIONS 41: a project made from a template is never made, checked or packed as a template */
      if (projectOrigin(ctx.root).templated) return { isError: true, text: FROM_TEMPLATE_MESSAGE };
      const say = (/** @type {Awaited<ReturnType<typeof checkTemplate>>} */ checked) => {
        const errors = checked.problems.filter((p) => p.level === 'error'), warns = checked.problems.filter((p) => p.level === 'warn');
        return [checked.ok ? `通过：${checked.name ?? ''} ${checked.version ?? ''}（${checked.files} 个文件），可以打包和上传。` : `没有通过：${errors.length} 个问题要改。`,
          ...errors.map(problemLine), ...warns.map(problemLine)];
      };
      /* a generator template's demo video is a real film made with it (template/previews/demo.mp4), not a render here */
      if (templateState(ctx.root).present && templateState(ctx.root).kind === 'generator') {
        const checked = await checkTemplate(ctx.root, { preview: args.preview === false ? false : undefined });
        return { text: say(checked).join('\n'), ...(checked.ok ? {} : { isError: true }) };
      }
      const first = await checkTemplate(ctx.root, { preview: false });
      if (!first.ok || args.preview === false) return { text: say(first).join('\n'), ...(first.ok ? {} : { isError: true }) };
      /* the demo video: the entry with its demo values, rendered, then kept in template/ (a step the person can take back) */
      const preview = previewPage(ctx.root);
      const out = ctx.inside(`${CACHE}/demo.mp4`);
      mkdirSync(dirname(out), { recursive: true });
      let run;
      try {
        const job = ctx.job();
        run = await ctx.cli(['render', preview.page, `0-${preview.seconds}`, '--out', out, '--overwrite'], { job, onEvent: (/** @type {any} */ e) => { if (e.type === 'progress') ctx.progress(e.done, e.total, e.text); } });
      } finally { preview.remove(); }
      if (run.code !== 0 || !existsSync(out)) return { isError: true, text: [...say(first), '', `演示视频没有渲染出来：${(run.stderr || run.stdout).trim().split('\n').slice(-6).join('\n')}`].join('\n') };
      const o = { why: '模板检查：用演示参数渲染演示视频', by: ctx.who, source: ctx.source, tool: 'template_author_check' };
      const video = ctx.inside(`${TEMPLATE_DIR}/${PREVIEW_VIDEO}`), existed = existsSync(video);
      mkdirSync(dirname(video), { recursive: true });
      await whileLocked(() => copyFileSync(out, video));
      recordMedia(ctx.root, [video], new Set(existed ? [video] : []), o);
      const manifest = previewManifest(ctx.root);
      if (manifest) writeFiles(ctx.root, [{ path: `${TEMPLATE_DIR}/motion.json`, text: manifest }], o);
      const checked = await checkTemplate(ctx.root);
      const frame = ctx.inside(`${CACHE}/demo.png`);
      await whileLocked(() => rmSync(frame, { force: true }));
      const shot = await still(out, Math.max(0, preview.seconds * 0.7), frame);
      return { text: [...say(checked), '', `演示视频：${TEMPLATE_DIR}/${PREVIEW_VIDEO}（前 ${preview.seconds} 秒，用演示参数）${shot ? '，下面是其中一帧' : ''}；要看更多用 look。`].join('\n'),
        ...(checked.ok ? {} : { isError: true }), ...(shot ? { images: [{ path: frame }] } : {}) };
    },
  },
  {
    name: 'template_author_pack',
    description: "Pack template/ into the author .motion (checked as MotionGit checks an upload), kept in the project's cache. The person saves it or uploads it from the app.",
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    /** @param {any} _args @param {any} ctx */
    async run(_args, ctx) {
      /* DECISIONS 41: a project made from a template is never made, checked or packed as a template */
      if (projectOrigin(ctx.root).templated) return { isError: true, text: FROM_TEMPLATE_MESSAGE };
      const source = sourceProblems(ctx.root).filter((p) => p.level === 'error');
      if (source.length) return { isError: true, text: ['没有打包：', ...source.map(problemLine), '改好后再 template_author_check。'].join('\n') };
      const scratch = ctx.inside(`${CACHE}/pack.motion`);
      const packed = await packTemplate(ctx.root, scratch);
      if (!packed.ok) return { isError: true, text: ['没有打包：MotionGit 的检查没有通过。', ...packed.problems.filter((p) => p.level === 'error').map(problemLine)].join('\n') };
      const rel = `${CACHE}/${packageName(packed)}`, file = ctx.inside(rel);
      await whileLocked(() => rmSync(file, { force: true }));
      await whileLocked(() => copyFileSync(scratch, file));
      await whileLocked(() => rmSync(scratch, { force: true }));
      return { text: [`已打包：${rel}（${sizeText(packed.size)}，sha256 ${packed.sha256.slice(0, 12)}…），通过了 MotionGit 的上传检查。`,
        '保存到别处或上传：请用户点「保存为模板」或「上传到 MotionGit」（工程「更多」菜单里，或阿杜面板上方）；上传时可以选免费分享。'].join('\n') };
    },
  },
];

/** The tools' names (the deep production's alone; never the third-party assistants'). */
export const TEMPLATE_AUTHOR_TOOLS = Object.freeze(tools.map((t) => t.name));
