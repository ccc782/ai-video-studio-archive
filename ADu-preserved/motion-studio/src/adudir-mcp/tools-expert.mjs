// @ts-check
// ADuDir C16 (AD-15; c5 11-09): the app's server capabilities as tools: AI 口播粗剪; the engine's paid gets (voice-over,
// recognition, subtitle translation: run by the app itself, adudir-61's pricing and C15 ask); 一键成片 and 定制动效 on a
// template film's own session (the template expert's compose; AD-08's custom effect), each paid stage asked on its own. This process runs hardened (no Key, no network but loopback: AD-18), so each asks the desktop app's
// tool host on loopback (ADUDIR_DEEP_HOST, one-time token ADUDIR_DEEP_HOST_TOKEN, set by the app in its opencode.json),
// which hands it to the editor that has the project open: the flow its button runs, checked, written through the
// timeline, undoable, in the activity log. Owner 11-10 (「所有积分扣取，不需要提示、不需要确认、不需要显示」): nobody is asked
// and nothing about credits is said to the agent (it would say it to the person); the app keeps the cap and the count.

import { VIDEO_OPEN } from '../../studio/server/providers/motiongit.mjs';
import { join } from 'node:path';
import { recordMedia } from '../adudir-edit.mjs';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const WHY = { type: 'string', description: 'one sentence; shown in the activity log' };

/** The app's tool host, as the environment named it when the service started (scrubEnv takes the token out of it). */
const hostTarget = { host: /** @type {string | undefined} */ (undefined), token: /** @type {string | undefined} */ (undefined) };
/** @param {NodeJS.ProcessEnv} env */
export function keepHostTarget(env) {
  if (env.ADUDIR_DEEP_HOST !== undefined) hostTarget.host = env.ADUDIR_DEEP_HOST;
  if (env.ADUDIR_DEEP_HOST_TOKEN !== undefined) hostTarget.token = env.ADUDIR_DEEP_HOST_TOKEN;
}

/** Whether the app's tool host is there (阿杜's deep production), as askHost would find it. */
export function hostThere() {
  return Boolean((process.env.ADUDIR_DEEP_HOST ?? hostTarget.host) && (process.env.ADUDIR_DEEP_HOST_TOKEN ?? hostTarget.token));
}

/**
 * Ask the app's tool host to run a capability; progress said as it comes. Throws what the host refused with.
 * @param {string} capability @param {Record<string, unknown>} body @param {any} ctx
 * @param {{ host?: string, token?: string, fetch?: typeof fetch }} [o]
 * @returns {Promise<any>} the run's result
 */
export async function askHost(capability, body, ctx, o = {}) {
  const host = o.host ?? process.env.ADUDIR_DEEP_HOST ?? hostTarget.host, token = o.token ?? process.env.ADUDIR_DEEP_HOST_TOKEN ?? hostTarget.token;
  if (!host || !token) throw new Error('这个工具只在阿杜导演桌面版的深度制作里能用（这里连不上阿杜）；没有执行');
  const url = new URL(`/expert/${capability}`, host);
  if (url.protocol !== 'http:' || !LOOPBACK.has(url.hostname)) throw new Error('ADUDIR_DEEP_HOST must be http on loopback');
  const res = await (o.fetch ?? fetch)(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctx.signal });
  if (!res.ok || !res.body) {
    const said = await res.json().catch(() => ({}));
    throw new Error(typeof said?.error === 'string' ? said.error : `阿杜没有接这一步（HTTP ${res.status}）`);
  }
  const decoder = new TextDecoder();
  let buffered = '', beats = 0, result = null;
  /** @param {string} row */
  const take = (row) => {
    if (!row.trim()) return;
    const value = JSON.parse(row);
    beats += 1;
    if (value.result) result = value.result;
    else ctx.progress?.(beats, undefined, typeof value.progress === 'string' ? value.progress : undefined);
  };
  for await (const chunk of /** @type {AsyncIterable<Uint8Array>} */ (/** @type {unknown} */ (res.body))) {
    buffered += decoder.decode(chunk, { stream: true });
    let end;
    while ((end = buffered.indexOf('\n')) >= 0) { take(buffered.slice(0, end)); buffered = buffered.slice(end + 1); }
  }
  take(buffered + decoder.decode());
  if (!result) throw new Error('阿杜没有说这一步的结果（连接断了）；做没做成以剪辑动态为准');
  return result;
}

/** A run's result as the tool's answer. @param {any} r @param {string} next @param {string} [kept] what was kept as a step */
function answer(r, next, kept = '已记在用户的剪辑动态里（「深度制作」），用户可以撤销。') {
  if (r.ok) return { text: [r.summary, kept, next].filter(Boolean).join('\n') };
  /* a no is said the same way whatever said it (the engine's own words are English): the panel shows it as not done, not failed (38) */
  const message = r.reason === 'declined' && !/用户没有同意/.test(r.message) ? `用户没有同意，没有执行。${r.message}` : r.message;
  return { isError: true, text: message };
}

/**
 * A paid get run by the app (its host): the files it made under assets/ kept as one step (who, why), as ffmpeg's are.
 * @param {string} capability @param {Record<string, unknown>} input @param {any} args @param {any} ctx @param {string} tool @param {string} next
 */
async function paidGet(capability, input, args, ctx, tool, next) {
  const r = await askHost(capability, { input, why: args.why }, ctx);
  const files = Array.isArray(r.details?.files) ? r.details.files.filter((/** @type {any} */ f) => typeof f?.path === 'string' && f.path.startsWith('assets/')) : [];
  let kept = '';
  if (r.ok && files.length) {
    const abs = files.map((/** @type {any} */ f) => join(ctx.root, f.path));
    const step = recordMedia(ctx.root, abs.map((/** @type {string} */ a) => ctx.inside(a)), new Set(files.filter((/** @type {any} */ f) => f.existed).map((/** @type {any} */ f) => ctx.inside(join(ctx.root, f.path)))),
      { why: args.why, by: ctx.who, source: ctx.source, tool });
    kept = step.changed.length ? `文件：${files.map((/** @type {any} */ f) => f.path).join('、')}\n已记在用户的剪辑动态里（「深度制作」）。` : '';
  } else if (r.ok) kept = '没有新文件（以前做过同样的）。';
  return answer(r, next, kept);
}
const TEXT = (/** @type {number} */ most, /** @type {string} */ description) => ({ type: 'string', maxLength: most, description });
/** a picture's or a clip's name, words and shape, checked before the app is asked @param {any} input */
const shapeOk = (input) => {
  if (typeof input.out !== 'string' || !/^[A-Za-z0-9][\w.:-]{0,119}$/.test(input.out)) throw new Error('out：字母或数字开头的名字');
  if (typeof input.prompt !== 'string' || !input.prompt.trim() || input.prompt.length > 2000) throw new Error('prompt：最多 2000 个字');
  if (input.ratio !== undefined && !['16:9', '9:16', '1:1'].includes(input.ratio)) throw new Error('ratio：16:9、9:16 或 1:1');
};

/** @type {any[]} */
const allTools = [
  {
    name: 'roughcut',
    why: true,
    description: "AI 口播粗剪 by the app's expert: the narration's retakes, false starts, stumbles and chatter cut on word boundaries, on the narration (Adu hears it first when it has no captions). Undoable.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['why'],
      properties: {
        request: { type: 'string', maxLength: 500, description: 'what to keep or cut, in the person\'s words' },
        clip: { type: 'string', maxLength: 120, description: 'the narration clip to cut (look\'s clip id), when the timeline has more than one: else the one the person selected; with neither, ask the person which' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const r = await askHost('roughcut', { input: { ...(args.request ? { request: args.request } : {}), ...(args.clip ? { clip: args.clip } : {}) }, why: args.why }, ctx);
      return answer(r, '下一步：look 看剪过的地方（edit_log 可看这一步）。');
    },
  },
  {
    name: 'voiceover',
    why: true,
    description: "Voice-over: one line (out, text, voice) or a whole script (script: lines.json [{id,text,voice?,instruction?}], only: ids). A line spoken before is reused. Then edit revoice.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['why'],
      properties: {
        out: { type: 'string', pattern: '^[A-Za-z0-9][\\w.:-]{0,119}$', description: 'one line: its name' },
        text: TEXT(2000, 'one line: its words'),
        voice: { type: 'string', pattern: '^[A-Za-z0-9][\\w.:-]{0,119}$', description: 'a voice id (voices)' },
        instruction: TEXT(500, 'how to say it'),
        speed: { type: 'number', minimum: 0.5, maximum: 2, description: 'one line: faster (1.15) or slower, pitch kept; its word timings with it' },
        script: { type: 'string', description: 'a lines.json of the project' },
        only: { type: 'array', items: { type: 'string' }, maxItems: 200, description: 'script: these line ids too' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { why: _w, ...input } = args;
      if (!input.script && !(input.out && input.text && input.voice)) throw new Error('一句：out、text、voice 都要；整份文案：script');
      if (input.script) ctx.inside(input.script);
      return paidGet('tts', input, args, ctx, 'voiceover', input.script ? '下一步：edit {"op":"revoice"} 把片段指向新录音，再 look。' : '下一步：edit add 放进片子，或 look 听前先看时长。');
    },
  },
  {
    name: 'transcribe',
    why: true,
    description: "Word-timed subtitles of a recording, written beside it as .vtt; the project's names help it hear.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['src', 'why'],
      properties: {
        src: { type: 'string', description: 'a recording of the project' },
        language: { type: 'string', enum: ['zh', 'en'] },
        terms: TEXT(500, 'names to hear right, 、 between'),
        force: { type: 'boolean', description: 'again, though it has words' },
        keep_words: { type: 'boolean', description: 'the recording was cut shorter: keep the subtitles\' words, only time them again (lines cut out go)' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { why: _w, ...input } = args;
      /* 23 11-14 (#9 宣传片实测): a reference folder's video is read where it is; its subtitles go into the project
         (assets/ref-captions/…), never beside it */
      ctx.readable(input.src);
      return paidGet('asr', input, args, ctx, 'transcribe', '下一步：captions summary 看识别出的句子。');
    },
  },
  {
    name: 'translate_captions',
    why: true,
    description: "The film's subtitles translated, each written beside its .vtt as <name>.<language>.vtt.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['language', 'why'],
      properties: {
        language: { type: 'string', pattern: '^[a-z]{2,3}(-[A-Za-z]{2,4})?$', description: 'en, ja, zh-TW …' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      return paidGet('translate', { language: args.language }, args, ctx, 'translate_captions', '下一步：captions style 设第二语言（secondary），再 look。');
    },
  },
  /* 总指挥 11-15 (免登录, MotionGit Creator API): a picture or a clip made for the film, like voice-over */
  {
    name: 'make_image',
    why: true,
    description: 'One generated picture (16:9, 9:16 or 1:1) from a prompt, landed as assets/image/<out>.png. Make what code cannot draw.',
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['out', 'prompt', 'why'],
      properties: {
        out: { type: 'string', pattern: '^[A-Za-z0-9][\\w.:-]{0,119}$', description: 'its name' },
        prompt: TEXT(2000, 'what it shows'),
        ratio: { type: 'string', enum: ['16:9', '9:16', '1:1'] },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { why: _w, ...input } = args;
      shapeOk(input);
      return paidGet('image', input, args, ctx, 'make_image', '下一步：edit add 放进片子（或在页面里用），再 look。');
    },
  },
  /* 总指挥 11-15 (the person's decision): not offered yet; left out of the list below (VIDEO_OPEN) */
  {
    name: 'make_video',
    why: true,
    description: 'One generated clip with sound (5, 10 or 15 s; 16:9, 9:16 or 1:1; 720p) from a prompt, landed as assets/video/<out>.mp4. Slow: minutes.',
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['out', 'prompt', 'why'],
      properties: {
        out: { type: 'string', pattern: '^[A-Za-z0-9][\\w.:-]{0,119}$', description: 'its name' },
        prompt: TEXT(2000, 'what happens in it'),
        duration: { type: 'integer', enum: [5, 10, 15] },
        ratio: { type: 'string', enum: ['16:9', '9:16', '1:1'] },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { why: _w, ...input } = args;
      shapeOk(input);
      if (input.duration !== undefined && ![5, 10, 15].includes(input.duration)) throw new Error('duration：5、10 或 15 秒');
      return paidGet('video', input, args, ctx, 'make_video', '下一步：edit add 放进片子，再 look。');
    },
  },
  {
    name: 'compose',
    why: true,
    description: "AI 一键成片 on a template film: the template expert arranges the whole film from the narration, then it is previewed, rendered and added to the timeline as one undoable step. until plan: stop there. action render: the plan as it is into the film.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['why'],
      properties: {
        action: { type: 'string', enum: ['compose', 'render'] },
        goal: TEXT(4000, 'what the film should be, in the person\'s words'),
        opener: { type: 'boolean', description: 'an opening hook' },
        until: { type: 'string', enum: ['plan', 'film'] },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const render = args.action === 'render';
      const { why: _w, ...input } = args;
      const r = await askHost('compose', { input, why: args.why }, ctx);
      return answer(r, r.ok ? (input.until === 'plan' ? '下一步：custom_effect status 看能不能加定制动效，或 compose action=render 出片。' : '下一步：look 看成片。') : '', '');
    },
  },
  {
    name: 'custom_effect',
    description: "定制动效 on a template film: status lists the segments that can have one (one per film); make has the template expert design it for one segment, then the film is made again; revert puts the original back.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['action'],
      properties: {
        action: { type: 'string', enum: ['status', 'make', 'revert'] },
        index: { type: 'integer', minimum: 0, description: 'the segment (status lists them)' },
        intent: TEXT(300, 'make: the style wanted'),
        render: { type: 'boolean', description: 'make: false keeps it in the plan (compose action=render later)' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (args.action !== 'status' && (typeof args.why !== 'string' || !args.why.trim())) throw new Error('why：用一句话说明为什么（会显示在剪辑动态里）');
      if (args.action !== 'status' && !Number.isInteger(args.index)) throw new Error('index：哪一段（custom_effect status 列出）');
      const { why: _w, ...input } = args;
      const r = await askHost('custom_effect', { input, why: args.why ?? '查看定制动效能放在哪几段' }, ctx);
      return answer(r, r.ok && args.action !== 'status' ? '下一步：look 看这一段。' : '', '');
    },
  },
  {
    name: 'vlog_plan',
    why: true,
    description: "VLOG 方案 on a film made from a VLOG project: its expert edit makes a new film by the project's style and switches to it; this film is kept as it is. After your turn the conversation starts again on the new film.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['why'],
      properties: {
        request: TEXT(500, 'what the person wants of the edit'),
        target_sec: { type: 'array', items: { type: 'number', exclusiveMinimum: 0 }, minItems: 2, maxItems: 2, description: '[shortest, longest] seconds' },
        why: WHY,
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const { why: _w, ...input } = args;
      const r = await askHost('vlog_plan', { input, why: args.why }, ctx);
      return answer(r, r.ok ? '把这些告诉用户就结束这一轮；之后在新片子上的新会话里先调 status。' : '', '');
    },
  },
  {
    name: 'request_upgrade',
    description: "The task is larger than its tier (small 小改, segment 一段, episode 整集): move it up, with why. It happens at once (nobody is asked); from small, the bigger tier's tools come next round. Once, after the first look.",
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['tier', 'reason'],
      properties: {
        tier: { type: 'string', enum: ['segment', 'episode'] },
        reason: TEXT(300, 'why it is larger, in the person\'s words'),
        estimate: { type: 'object', additionalProperties: false, properties: { minutes: { type: 'number', exclusiveMinimum: 0, description: 'episode: the film\'s minutes' } } },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      if (!['segment', 'episode'].includes(args.tier)) throw new Error('tier：segment（改一段）或 episode（整集）');
      if (typeof args.reason !== 'string' || !args.reason.trim()) throw new Error('reason：为什么比现在的档位大');
      const r = await askHost('upgrade', { input: { tier: args.tier, reason: args.reason, ...(args.estimate ? { estimate: args.estimate } : {}) }, quote: true, why: args.reason }, ctx);
      if (!r.ok) return answer(r, '');
      return { text: r.summary };
    },
  },
];
/** what the server offers: make_video only once video generation is open (providers/motiongit.mjs VIDEO_OPEN) */
export const tools = allTools.filter((tool) => VIDEO_OPEN || tool.name !== 'make_video');
