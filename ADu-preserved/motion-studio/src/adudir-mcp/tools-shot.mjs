// @ts-check
// ADuDir C16 (AD-18, adudir-78 owns this file): the desktop's screenshots and screen recordings for the agent (app_shot,
// app_record), in the tool format of server.mjs. Both are `adu-motion app shot` (studio/adudir-app-status.mjs): the
// window of ADu Director only (never the menu bar, the Dock or another app), the project opened where the person left
// it (the shot refuses when they are on another project), everything put back after. What comes out is read against the
// rules of what may show (another company's tool, an address, faces): a picture or recording that breaks them is
// deleted, not handed to the agent to put in the film.
import { existsSync, rmSync } from 'node:fs';

const RANGE = '^\\d+(\\.\\d+)?-\\d+(\\.\\d+)?$';
/** @param {any} v */ const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** The file the command saved ("→ <file>  W×H …") and what its check said. @param {string} out */
export function shotOutcome(out) {
  const lines = out.split('\n').map((l) => l.trimEnd()).filter(Boolean);
  const saved = lines.find((l) => l.startsWith('→ '));
  const file = saved ? saved.slice(2).split(/\s{2,}/)[0].trim() : null;
  const refused = lines.some((l) => /^✗ the (picture|recording) shows what may not show/.test(l));
  return { file, saved: saved ?? null, refused, notes: lines.filter((l) => /^[!~✓✗] /.test(l)) };
}

/** What both take: the moment, the view, the subtitles (their use is in the agent's instructions, sent once). */
const common = {
  at: { type: 'number', minimum: 0, description: 'seconds of the film' },
  preview: { type: 'boolean', description: 'the program picture only, no app around it' },
  inspect: { type: 'string', pattern: '^[\\w.:-]{1,120}$', description: 'a clip id, shown in the properties panel' },
  panel: { type: 'string', enum: ['properties', 'assistant'] },
  no_captions: { type: 'boolean', description: 'the preview without its own subtitles' },
};

/** The command's arguments for what was asked. @param {any} args @param {any} ctx */
function shotArgs(args, ctx) {
  if (args.inspect && args.panel === 'assistant') throw new Error('inspect shows the clip on the properties panel: not with panel "assistant"');
  const argv = ['app', 'shot', ctx.root];
  if (num(args.at) !== undefined) argv.push('--at', String(args.at));
  if (args.preview) argv.push('--preview');
  if (args.inspect) argv.push('--inspect', String(args.inspect));
  if (args.panel) argv.push('--panel', String(args.panel));
  if (args.no_captions) argv.push('--no-captions');
  return argv;
}

/**
 * The command's outcome as the tool says it: the file (in the project's shots/), what the check said; a picture or
 * recording that shows what may not show deleted and said as an error.
 * @param {{ code: number | null, stdout: string, stderr: string, timedOut: boolean }} run @param {any} ctx @param {'截图' | '录屏'} what
 */
function said(run, ctx, what) {
  const { file, saved, refused, notes } = shotOutcome(run.stdout);
  const inProject = file ? (() => { try { return ctx.inside(file); } catch { return null; } })() : null;
  if (run.timedOut) return { isError: true, text: `${what}超时，没有完成` };
  if (refused) {
    if (inProject && existsSync(inProject)) rmSync(inProject, { force: true });
    return { isError: true, text: [`${what}里出现了不能出现的内容，文件已删除，不能用进成片：`, ...notes,
      '只要片子本身的画面时用 preview: true（节目画面，不带界面）。'].join('\n') };
  }
  if (run.code !== 0 || !inProject) {
    const why = (run.stdout.trim().split('\n').pop() || run.stderr.trim().split('\n').pop() || `退出码 ${run.code}`).trim();
    return { isError: true, text: `${what}没有完成：${why}` };
  }
  return { text: [saved, ...notes].join('\n'), file: inProject };
}

/** @type {any[]} */
export const tools = [
  {
    name: 'app_shot',
    description: 'A picture of the ADu Director window with this project open, as the person sees it; you see it. Saved in shots/. '
      + 'Checked against the rules of what may show: one that breaks them is deleted. The person must have this project open.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { ...common } },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const run = await ctx.cli(shotArgs(args, ctx), { timeoutMs: 3 * 60_000 });
      const out = said(run, ctx, '截图');
      return out.isError ? { isError: true, text: out.text } : { text: out.text, images: [{ path: out.file }] };
    },
  },
  {
    name: 'app_record',
    description: 'An mp4 of the ADu Director window, for a shot of the app at work. scrub "a-b": the playhead goes from a to b over the '
      + 'recording, frame by frame (slower than it lasts); play: the film plays from at. Saved in shots/, checked as app_shot; see it with look.',
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['seconds'],
      properties: {
        seconds: { type: 'number', minimum: 1, maximum: 120 },
        fps: { type: 'integer', minimum: 5, maximum: 60, description: '30 when left out' },
        scrub: { type: 'string', pattern: RANGE, description: 'a-b seconds, within the film' },
        play: { type: 'boolean' },
        ...common,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (args.scrub && args.play) throw new Error('scrub or play, not both');
      if (args.scrub && num(args.at) !== undefined) throw new Error('scrub starts at its own first second: not with at');
      const argv = shotArgs(args, ctx);
      argv.push('--record', String(args.seconds));
      if (args.fps) argv.push('--fps', String(args.fps));
      if (args.scrub) argv.push('--scrub', String(args.scrub));
      if (args.play) argv.push('--play');
      /* a scrub is drawn frame by frame: each frame may wait up to ~3.5 s for the preview */
      const frames = args.scrub ? args.seconds * (args.fps ?? 30) : 0;
      const run = await ctx.cli(argv, { timeoutMs: 5 * 60_000 + args.seconds * 1000 + frames * 3600 });
      const out = said(run, ctx, '录屏');
      return out.isError ? { isError: true, text: out.text } : { text: `${out.text}\n要看录屏：look，target 设为这个文件。` };
    },
  },
];
