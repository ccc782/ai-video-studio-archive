// @ts-check
// ADuDir C16 (AD-15, c5 11-09): media tools: FFmpeg held to the project (ffmpeg.mjs: a spec, checked, sandboxed, in the
// machine queue), and four presets on it. What they make in the project (outside .adudir-motion/tmp) is kept as a step
// (recordMedia: who, why, each file's size and hash) in the person's activity log.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { relative, sep } from 'node:path';
import { recordMedia } from '../adudir-edit.mjs';
import { runFfmpeg } from './ffmpeg.mjs';

const stamp = () => new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
const scratch = (/** @type {string} */ rel) => rel.startsWith('.adudir-motion/tmp/');
/** @param {string} root @param {string} abs */ const rel = (root, abs) => relative(root, abs).split(sep).join('/');

/** A media file's length in seconds (ffprobe). @param {string} file @param {AbortSignal} [signal] */
function seconds(file, signal) {
  return new Promise((ok, fail) => {
    const proc = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { stdio: ['ignore', 'pipe', 'pipe'], signal });
    let out = '';
    proc.stdout.on('data', (d) => { out += d; });
    proc.on('error', fail);
    proc.on('close', (code) => { const s = Number(out.trim()); code === 0 && s > 0 ? ok(s) : fail(new Error(`ffprobe: no length for ${file}`)); });
  });
}

/**
 * Run a spec and keep what it made as a step (outside the scratch folder). `why` is needed then.
 * @param {any} ctx @param {any} spec @param {string | undefined} why @param {string} tool
 */
async function make(ctx, spec, why, tool) {
  const out = ctx.inside(spec.output.path), outRel = rel(ctx.root, out);
  if (!scratch(outRel) && (typeof why !== 'string' || !why.trim())) throw new Error('why：用一句话说明为什么生成这个文件（会显示在用户的剪辑动态里）；放进 .adudir-motion/tmp/ 的临时文件不用写');
  const { made, existed, sandboxed, seconds: took } = await runFfmpeg(ctx.root, spec, { signal: ctx.signal });
  const kept = made.filter((f) => !scratch(rel(ctx.root, f)));
  const step = kept.length ? recordMedia(ctx.root, kept, new Set(existed ? [out] : []), { why, by: ctx.who, source: ctx.source, tool }) : { changed: [] };
  const lines = [`${tool}: ${made.length} 个文件，${took.toFixed(1)} 秒${sandboxed ? '' : '（这台机器没有沙箱，只按路径检查）'}`, ...made.slice(0, 40).map((f) => `  ${rel(ctx.root, f)}`),
    ...(made.length > 40 ? [`  …另 ${made.length - 40} 个`] : []), ...(step.changed.length ? ['', '已记在用户的剪辑动态里'] : [])];
  return { made, text: lines.join('\n') };
}

const IN = { type: 'string' };
const WHY = { type: 'string', description: 'one sentence (not needed in .adudir-motion/tmp)' };

/** @type {any[]} */
export const tools = [
  {
    name: 'ffmpeg',
    description: "FFmpeg on files of the project, as a spec (inputs, output, filter_complex): no shell, file protocol only, every path in the project (scratch: .adudir-motion/tmp), sandboxed, 10 min. overwrite to replace. Outputs outside tmp need why and are kept.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['inputs', 'output'],
      properties: {
        inputs: { type: 'array', minItems: 1, maxItems: 16, items: { type: 'object', additionalProperties: false, required: ['path'],
          properties: { path: IN, options: { type: 'array', items: { type: 'string' }, description: 'before -i' } } } },
        output: { type: 'object', additionalProperties: false, required: ['path'],
          properties: { path: { type: 'string', description: 'media or picture; %03d makes a sequence' },
            options: { type: 'array', items: { type: 'string' } } } },
        filter_complex: { type: 'string', description: 'a filter graph ([0:v][1:v]hstack …)' },
        overwrite: { type: 'boolean' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { why, ...spec } = args;
      const text = (await make(ctx, spec, why, 'ffmpeg')).text;
      /* F8 (阿杜-模板制作 11-12): the person's footage made again into a new file (a talking head cut up, joined, its sound
         taken off) cost a whole film's rounds before any picture: said, with what to do instead */
      const footage = (spec.inputs ?? []).some((/** @type {any} */ i) => typeof i?.path === 'string' && /^assets\//.test(i.path) && /\.(mov|mp4|m4v|mkv|webm)$/i.test(i.path));
      return { text: footage ? `${text}\n⚠ 这是用户的素材：口播和素材片段保持原样——不拆声画、不重新编码、不拼成新文件；要放进框里用 edit 的 box（位置、大小、圆角、裁切），画面叠在它上面的页面里。只有用户要求时才这样处理素材。` : text };
    },
  },
  {
    name: 'extract_frames',
    description: "Frames of a video as pictures, at seconds or every N s (60 at most), to .adudir-motion/tmp (or out_dir, why). The first 4 come back.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['input'],
      properties: {
        input: IN,
        at: { type: 'array', items: { type: 'number', minimum: 0 }, minItems: 1, maxItems: 24 },
        every: { type: 'number', exclusiveMinimum: 0, description: 'seconds' },
        width: { type: 'integer', minimum: 16, maximum: 3840 },
        out_dir: { type: 'string', description: 'a folder of the project (default .adudir-motion/tmp/frames-<time>)' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (!args.at === !args.every) throw new Error('at (seconds) or every (a step), one of them');
      const dir = (args.out_dir ?? `.adudir-motion/tmp/frames-${stamp()}`).replace(/\/+$/, ''), scale = args.width ? [`scale=${args.width}:-2`] : [];
      if (args.every) {
        const length = await seconds(ctx.readable(args.input), ctx.signal);
        if (length / args.every > 60) throw new Error(`every ${args.every} s makes ${Math.ceil(length / args.every)} frames of this ${length.toFixed(1)} s video: at most 60`);
        const { made, text } = await make(ctx, { inputs: [{ path: args.input }], output: { path: `${dir}/%03d.png`, options: ['-vf', [`fps=1/${args.every}`, ...scale].join(',')] } }, args.why, 'extract_frames');
        return { text, images: made.slice(0, 4).map((path) => ({ path })) };
      }
      /** @type {string[]} */
      const all = [], said = [];
      for (const t of args.at) {
        const { made, text } = await make(ctx, { inputs: [{ path: args.input, options: ['-ss', String(t)] }], output: { path: `${dir}/${t.toFixed(3)}.png`, options: ['-frames:v', '1', ...(scale.length ? ['-vf', scale[0]] : [])] }, overwrite: true }, args.why, 'extract_frames');
        all.push(...made); said.push(text.split('\n').slice(1, 2).join(''));
      }
      return { text: [`extract_frames: ${all.length} 张`, ...all.map((f) => `  ${rel(ctx.root, f)}`)].join('\n'), images: all.slice(0, 4).map((path) => ({ path })) };
    },
  },
  {
    name: 'contact_sheet',
    description: "One picture of columns × rows frames over a video (or from–to). It comes back to see.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['input'],
      properties: {
        input: IN,
        columns: { type: 'integer', minimum: 1, maximum: 10, description: '4' },
        rows: { type: 'integer', minimum: 1, maximum: 10, description: '3' },
        width: { type: 'integer', minimum: 64, maximum: 3840 },
        from: { type: 'number', minimum: 0 }, to: { type: 'number', exclusiveMinimum: 0 },
        out: { type: 'string', description: 'a .png or .jpg of the project' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const columns = args.columns ?? 4, rows = args.rows ?? 3, width = args.width ?? 1600, n = columns * rows;
      const from = args.from ?? 0, to = args.to ?? await seconds(ctx.readable(args.input), ctx.signal);
      if (!(to > from)) throw new Error('to after from');
      const out = args.out ?? `.adudir-motion/tmp/sheet-${stamp()}.png`;
      const cell = Math.max(16, Math.floor(width / columns));
      const { made, text } = await make(ctx, { inputs: [{ path: args.input, options: ['-ss', String(from), '-t', String(to - from)] }],
        output: { path: out, options: ['-vf', `fps=${(n / (to - from)).toFixed(6)},scale=${cell}:-2,tile=${columns}x${rows}`, '-frames:v', '1'] }, overwrite: !existsSync(ctx.inside(out)) ? undefined : true }, args.why, 'contact_sheet');
      return { text, images: made.slice(0, 1).map((path) => ({ path })) };
    },
  },
  {
    name: 'trim',
    why: true,
    description: "Cut from–to of a media file into a new file of the project (re-encoded; copy: on keyframes). why needed.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['input', 'from', 'to', 'out', 'why'],
      properties: { input: IN, from: { type: 'number', minimum: 0 }, to: { type: 'number', exclusiveMinimum: 0 },
        out: { type: 'string' }, copy: { type: 'boolean' }, overwrite: { type: 'boolean' }, why: WHY },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (!(args.to > args.from)) throw new Error('to after from');
      const encode = args.copy ? ['-c', 'copy'] : ['-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k'];
      return { text: (await make(ctx, { inputs: [{ path: args.input, options: ['-ss', String(args.from), '-to', String(args.to)] }],
        output: { path: args.out, options: [...encode, '-movflags', '+faststart'] }, overwrite: args.overwrite === true }, args.why, 'trim')).text };
    },
  },
  {
    name: 'crop_cover',
    why: true,
    description: "A cover: a video's frame (at) or a picture, scaled to fill width × height and cropped (x, y: 0–1). It comes back to see. why needed.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['input', 'width', 'height', 'out', 'why'],
      properties: { input: IN, at: { type: 'number', minimum: 0 },
        width: { type: 'integer', minimum: 16, maximum: 7680 }, height: { type: 'integer', minimum: 16, maximum: 7680 },
        x: { type: 'number', minimum: 0, maximum: 1 }, y: { type: 'number', minimum: 0, maximum: 1 },
        out: { type: 'string', description: 'a .jpg / .png / .webp of the project' }, overwrite: { type: 'boolean' }, why: WHY },
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const x = args.x ?? 0.5, y = args.y ?? 0.5;
      const vf = `scale=${args.width}:${args.height}:force_original_aspect_ratio=increase,crop=${args.width}:${args.height}:(iw-${args.width})*${x}:(ih-${args.height})*${y}`;
      const { made, text } = await make(ctx, { inputs: [{ path: args.input, options: args.at !== undefined ? ['-ss', String(args.at)] : [] }],
        output: { path: args.out, options: ['-vf', vf, '-frames:v', '1'] }, overwrite: args.overwrite === true }, args.why, 'crop_cover');
      return { text, images: made.slice(0, 1).map((path) => ({ path })) };
    },
  },
];
