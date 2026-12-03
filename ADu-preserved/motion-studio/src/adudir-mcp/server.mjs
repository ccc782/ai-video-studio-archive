// @ts-check
// ADuDir C16 (AD-15): `adu-motion mcp`, the tool bridge of Aripu 深度制作. A stdio MCP server (the official
// @modelcontextprotocol/sdk, its low-level Server: each tool's JSON Schema written out) over one project: the tools
// read and write that project only, every write says why and is kept in the project's activity (adudir.edit/1, who
// "Aripu 深度制作", source "deep") to be taken back one by one in the desktop. The agent runtime reaches it by its
// configuration (opencode.json "mcp"), never by its internals: the tools follow its upgrades.
//
// A tool: { name, description, inputSchema, annotations?, why?: true (a write: `why` required), run(args, ctx) }
// → { text, images?: ({ path } | { data, mimeType })[], isError? }. Tool files are imported here by name (no scan).
import { guidanceText, routeForServe, setGuidanceRoute } from '../guidance/route.mjs';
import { filmMotionTier, projectFilmMotion } from '../adudir-film-motion.mjs';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, openSync, readSync, closeSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { redactSecrets } from '../adudir-redact.mjs';
import { BETA_REFUSAL, betaAllowedFor } from '../adudir-beta.mjs';
import { toolAllowed } from './tool-features.mjs';
import { OutsideProject, inside, projectPath, projectRoot, readable, readablePath } from './paths.mjs';
import { tools as filmTools } from './tools-film.mjs';
import { tools as runTools } from './tools-run.mjs';
import { IMAGES_MAX, IMAGE_SIDE } from './look-limits.mjs';
import { tools as mediaTools } from './tools-media.mjs';
import { tools as getTools } from './tools-get.mjs';
import { tools as shotTools } from './tools-shot.mjs';
import { tools as templateTools } from './tools-template.mjs';
import { askHost, keepHostTarget, tools as expertTools } from './tools-expert.mjs';
import { SMALL_TOOLS, SMALL_TOOLS_CLOSED } from './tool-sets.mjs';
import { withoutUpgradeHint } from './upgrade-hint.mjs';
/**
 * F21: when to give the must-read sections not read yet — as the kind is settled (project_kind recording it, or a kind's
 * skill entry read: 阿杜-模板制作 11-13, the plan is made before any page), and after a page is written (a fallback).
 * @param {string} name @param {Record<string, any>} args @returns {{ kind?: string, early?: true } | null}
 */
/** skills that are not a kind of film: core (read every time) and cover (用户 11-14: covers, made at the export window) */
const NOT_KINDS = new Set(['core', 'cover']);
export function skillsDueAsk(name, args) {
  if (name === 'project_kind' && typeof args.kind === 'string' && args.kind) return { kind: args.kind, early: true };
  if (name === 'assistant_skill' && typeof args.skill === 'string' && !NOT_KINDS.has(args.skill) && (!args.section || args.section === 'overview')) return { kind: args.skill, early: true };
  return writesPage(name, args) ? {} : null;
}
/** F21: whether a call writes a page — write_file of an .html file, or edit adding a clip whose source is an .html page
 * @param {string} name @param {Record<string, any>} args */
export function writesPage(name, args) {
  if (name === 'write_file') return typeof args.path === 'string' && /\.html?$/i.test(args.path) && !/(^|\/)composition\.html$/i.test(args.path);
  if (name !== 'edit') return false;
  const ops = Array.isArray(args.ops) ? args.ops : [args.ops];
  return ops.some((op) => op?.op === 'add' && typeof op.clip?.src === 'string' && /\.html?(?:[?#]|$)/i.test(op.clip.src));
}
/** tools run by the app itself (its capabilities): their tier is checked there */
const HOST_TOOLS = new Set([...expertTools.map((/** @type {any} */ t) => t.name), 'template_guide', 'assistant_skill', 'template_brief']);
import { TEMPLATE_AUTHOR_TOOLS, tools as templateAuthorTools } from './tools-template-author.mjs';
import { REVERSE_TOOLS, tools as reverseTools } from './tools-reverse.mjs';
import { tools as sealedTools } from './tools-sealed.mjs';
import { CLOSED_REFUSAL, hostAccess, isClosedProject, readPendingTemplate, setSealedAccess } from '../adudir-sealed.mjs';
import { removeTree } from '../remove-tree.mjs';

/** The tool list's version: bumped when a tool is added, removed or changes what it takes (the schemas' hash follows). */
/** the tools that only look and read: free without 内测资格 (the rest ask, CallTool below) */
export const BETA_FREE_TOOLS = new Set(['status', 'manual', 'locate', 'queue', 'edit_log', 'probe', 'lint', 'look', 'compare', 'audit', 'app_shot', 'read',
  'assistant_skill', 'template_list', 'template_read', 'template_contract', 'template_guide', 'template_brief', 'template_result', 'template_digest', 'work_list', 'work_read']);
export const TOOLS_VERSION = '2.23.0';   // 2.23.0 set_film_motion (总指挥 11-22 动效分档: the project's tier, read or set); 2.22.0 look checks / seams (总指挥 11-21 动效: the skill's delivery check, reachable by the built-in assistant); 2.21.0 template_digest (用户反馈 B261120-06 / -04: a template's evidence fields ask for SHA-256s); 2.20.0 exact template version and production guidance; 2.19.0 transcribe keep_words, voiceover speed (总指挥 P2 #10, #11); 2.18.0 caption_text override_person, "" takes a line out (aicode-22 11-15); 2.17.0 make_video withdrawn until video generation opens (总指挥 11-15); 2.16.0 make_image, make_video (总指挥 11-15, MotionGit Creator API); 2.15.0 reverse_template; 2.14.0 video_reverse (总负责 11-14); 2.13.0 edit param (F10); 2.12.0 manual (F6); 2.11.0 assistant_skill (阿杜-模板制作 11-12), project_kind (用户 11-12)
// earlier:   // 1.1.0 app_shot/app_record (78); 1.2.0 compare (a2); 1.3.0 lint/audit/queue/edit_log/probe; 1.4.0 template_* (61); 1.5.0 ffmpeg + presets; 1.6.0 voices/sfx_library/music_library/cues/beats/captions; 1.7.0 render page; 1.8.0 audit look/mosaic; 1.8.1 shorter descriptions (usage moved to the instructions); 1.9.0 caption_text, captions lines with sources; 2.0.0 roughcut (the app's server capabilities, through its tool host); 2.1.0 voiceover, transcribe, translate_captions (paid gets run by the app); 2.2.0 compose, custom_effect (a template film's session); 2.3.0 vlog_plan (a new film from the VLOG project); 2.4.0 max_total optional on the paid tools: left out, the price only; 2.5.0 request_upgrade (C16 §5 tiers); 2.6.0 locate, status's map, edit replace; 2.6.1 locate knows what the pages load and their own parameters; 2.7.0 each tier's tools (tool-sets.mjs); 2.8.0 template_guide, template_author_init/check/pack (C17); 2.9.0 reverse_analyze/describe/build (video → template); 2.10.0 template_author_init/check/pack the deep production's alone (DEEP_ONLY; third parties keep adu-motion template pack|check|publish)
export const WHO = 'Aripu 深度制作';
export const SOURCE = 'deep';
const BIN = fileURLToPath(new URL('../../bin/adu-motion.mjs', import.meta.url));
const OUT_LIMIT = 256 * 1024, TEXT_LIMIT = 12 * 1024;
/** F21: the must-read sections given with a page written, whole (the app gives at most this; ~36 KB measured) */
const DUE_LIMIT = 64 * 1024;

/**
 * Run an adu-motion command in the project, its output kept (not ours: stdout is the MCP channel). `events`: a job
 * (C16 AD-17 adudir.progress/1): --events <file> --job <id>, each event handed to onEvent as it is written. Aborted:
 * SIGTERM (the command says cancelled and keeps what it drew), SIGKILL 10 s later.
 * @param {string} root @param {string[]} argv
 * @param {{ signal?: AbortSignal, job?: string | null, onEvent?: (event: Record<string, any>) => void, timeoutMs?: number, env?: Record<string, string> }} [o]
 * @returns {Promise<{ code: number | null, signal: string | null, stdout: string, stderr: string, events: Record<string, any>[], timedOut: boolean }>}
 */
export function runCli(root, argv, o = {}) {
  const folder = o.job ? mkdtempSync(join(tmpdir(), 'adudir-mcp-')) : null, file = folder ? join(folder, 'events.jsonl') : null;
  const args = [BIN, ...argv, ...(file && o.job ? ['--events', file, '--job', o.job] : [])];
  const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, ...o.env, ADUDIR_ASSISTANT_NAME: WHO, ADUDIR_ASSISTANT_SOURCE: SOURCE, FORCE_COLOR: '0', NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let stdout = '', stderr = '', read = 0, rest = '', timedOut = false;
  /** @type {Record<string, any>[]} */
  const events = [];
  child.stdout.on('data', (d) => { if (stdout.length < OUT_LIMIT) stdout += d; });
  child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-OUT_LIMIT); });
  const poll = () => {
    if (!file || !existsSync(file)) return;
    const size = statSync(file).size;
    if (size <= read) return;
    const fd = openSync(file, 'r'), buf = Buffer.alloc(size - read);
    try { readSync(fd, buf, 0, buf.length, read); } finally { closeSync(fd); }
    read = size;
    const lines = (rest + buf.toString('utf8')).split('\n');
    rest = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try { const event = JSON.parse(line); events.push(event); o.onEvent?.(event); } catch { /* a line cut short: the next read has it */ }
    }
  };
  const ticker = file ? setInterval(poll, 300) : null;
  let killer = /** @type {NodeJS.Timeout | null} */ (null);
  const stop = () => { if (child.exitCode === null && child.signalCode === null) { child.kill('SIGTERM'); killer = setTimeout(() => child.kill('SIGKILL'), 10_000); } };
  o.signal?.addEventListener('abort', stop, { once: true });
  if (o.signal?.aborted) stop();
  const timer = o.timeoutMs ? setTimeout(() => { timedOut = true; stop(); }, o.timeoutMs) : null;
  return new Promise((ok, fail) => {
    child.on('error', fail);
    child.on('close', (code, signal) => {
      if (ticker) clearInterval(ticker);
      if (timer) clearTimeout(timer);
      if (killer) clearTimeout(killer);
      o.signal?.removeEventListener('abort', stop);
      poll();
      if (folder) removeTree(folder);
      ok({ code, signal, stdout, stderr, events, timedOut });
    });
  });
}

/** A picture for the model: JPEG, its longer side at most 1280 px (ffmpeg). @param {string} file */
function jpeg(file) {
  return new Promise((ok, fail) => {
    const proc = spawn('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-i', file, '-frames:v', '1',
      '-vf', `scale='min(${IMAGE_SIDE},iw)':'min(${IMAGE_SIDE},ih)':force_original_aspect_ratio=decrease`, '-q:v', '4', '-f', 'image2', '-c:v', 'mjpeg', '-'],
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    /** @type {Buffer[]} */
    const parts = [];
    let err = '';
    proc.stdout.on('data', (d) => parts.push(d));
    proc.stderr.on('data', (d) => { err = (err + d).slice(-4096); });
    proc.on('error', (e) => fail(new Error(`ffmpeg: ${/** @type {NodeJS.ErrnoException} */ (e).code === 'ENOENT' ? 'not found on the PATH' : e.message}`)));
    proc.on('close', (code) => (code === 0 ? ok(Buffer.concat(parts).toString('base64')) : fail(new Error(`ffmpeg: ${err.trim() || `exit ${code}`}`))));
  });
}

/* a long output keeps its start and its end (look says the film's loudness, its failures and what was cut off last; a4) */
const bounded = (/** @type {string} */ text) => (text.length > TEXT_LIMIT
  ? `${text.slice(0, TEXT_LIMIT / 2)}\n…（中间 ${text.length - TEXT_LIMIT} 字未列出）…\n${text.slice(-TEXT_LIMIT / 2)}` : text);

/** Every tool of the server, in this order (the same bytes every time: the prompt cache holds). */
export const DEFAULT_TOOLS = [...filmTools, ...mediaTools, ...getTools, ...shotTools, ...templateTools, ...expertTools, ...templateAuthorTools, ...reverseTools, ...runTools];

/** The deep production's alone: a server started without the app's tool host (an assistant running `adu-motion mcp`
 * itself) does not list them (C17 §5 the template guide, which the app answers, and the template author tools — c5 11-12
 * security review: a third party authors with `adu-motion template pack|check|publish`; video → template, 11-11). */
export const DEEP_ONLY = Object.freeze([...TEMPLATE_AUTHOR_TOOLS, ...REVERSE_TOOLS]);

/**
 * The server over one project. `runner`: how a command runs (tests give their own). C19 phase 2: a project with a closed
 * template's instance (adudir-sealed.mjs) adds `read` and `template_regenerate` (an open project's list is unchanged,
 * byte for byte), and its look / render are given the way to the desktop (`sealedEnv`) to open the template's pages.
 * @param {{ project: string, runner?: typeof runCli, tools?: any[], sealedEnv?: Record<string, string> | null }} o
 */
export function createServer({ project, runner = runCli, tools: given = DEFAULT_TOOLS, sealedEnv = null }) {
  const root = projectRoot(project);
  // a pending 专业版模板 (its interview, then template_make) is offered the template's tools too
  const closed = isClosedProject(root) || Boolean(readPendingTemplate(root));
  const tools = closed ? [...given, ...sealedTools.filter((t) => !given.some((g) => g.name === t.name))] : given;
  const names = new Set();
  for (const tool of tools) { if (names.has(tool.name)) throw new Error(`two tools named ${tool.name}`); names.add(tool.name); }
  const schemaHash = createHash('sha256').update(JSON.stringify(tools.map((t) => [t.name, t.inputSchema]))).digest('hex').slice(0, 8);
  const version = `${TOOLS_VERSION}+${schemaHash}`, instance = randomBytes(2).toString('hex');
  let seq = 0;
  const server = new Server({ name: 'adu-motion', version }, {
    capabilities: { tools: {} },
    instructions: [
      // the same words for every project and day (38, c5 11-09: the system prompt is cached only while it stays byte for byte)
      'The tools of the ADuDir film (阿杜导演) open in this conversation; they read and write that project only (status says its folder).',
      'look shows the film (pictures you can see); edit changes it (structured ops on composition.html); write_file / edit_file change a page\'s code;',
      'render with verify before a film is delivered. Every write needs `why` (one sentence, in the person\'s language): it is shown in their',
      'activity log as 「' + WHO + '」 and they can take any step back.',
      ...(closed ? ['For a mounted or pending professional template, read template_brief for its own interview, inputs and current stage.']
        : ['To use a library template for a video, keep the selected template, template_list if needed, then template_start for its production guidance and declared workflow.']),
      ...(names.has('template_guide') ? ['To author a new template: template_guide first, then template_author_* in the project template/ only.'] : []),
      /* 总指挥 11-21 (动效分档): the film's motion tier the person chose, as the app passed it — the same words all session long */
      ...(filmMotionTier() ? [guidanceText().filmMotion(/** @type {'standard' | 'ultra'} */ (filmMotionTier()))] : []),
      /* c5 11-12 (对比评测 第 21 例): where a closed template is mounted differs (pages/template-<id>/, or template/ when sealed in
         place): status names each; the words stay the same for every project */
      ...(closed ? ['This project\'s closed template folders (status names each) are not on disk: the built-in read / grep / glob find nothing there. Read their files with read (this server), find in them with locate, change them with write_file / edit_file; template_regenerate makes them again from new parameters.'] : []),
    ].join('\n'),
  });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, ...(t.annotations ? { annotations: t.annotations } : {}) })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const tool = tools.find((t) => t.name === request.params.name);
    if (!tool) return { isError: true, content: [{ type: 'text', text: `no tool ${request.params.name}` }] };
    /* 内测资格 (总指挥 11-16 Mac 1.3.1, 用户: 「必须有内测验证码才能使用所有功能」): without it an assistant may look and read;
       every tool that makes, changes, brings in, generates or exports waits for a 邀请码 (src/adudir-beta.mjs, as the CLI) */
    /* 总指挥 11-21: by the feature each tool is (tool-features.mjs) — 内测资格, or that feature opened to everyone by the signed
       policy, as the app's own channels and the engine's exports */
    if (!BETA_FREE_TOOLS.has(tool.name) && !toolAllowed(tool.name, (features) => betaAllowedFor(features))) {
      return { isError: true, content: [{ type: 'text', text: BETA_REFUSAL }] };
    }
    const args = /** @type {Record<string, any>} */ (request.params.arguments ?? {});
    const token = request.params._meta?.progressToken;
    if (tool.why && (typeof args.why !== 'string' || !args.why.trim())) {
      return { isError: true, content: [{ type: 'text', text: 'why：用一句话说明为什么改（会显示在用户的剪辑动态里），这一步才会写入。' }] };
    }
    /* Aripu-运维 11-13: in the desktop's deep production the same tools are offered in every tier; one the small tier has
       not got asks the app first (tierGate) and answers 「升档后可用」 instead of running */
    // (the tools that are the app's capabilities — expert tools, template_guide — are checked by the app as they run)
    if (process.env.ADUDIR_DEEP_HOST && !SMALL_TOOLS.includes(tool.name) && !SMALL_TOOLS_CLOSED.includes(tool.name) && !HOST_TOOLS.has(tool.name)) {
      try {
        const gate = await askHost('tier_gate', { input: { tool: tool.name }, why: '档位检查' }, { signal: extra.signal });
        if (gate && gate.ok === false) return { isError: true, content: [{ type: 'text', text: String(gate.message ?? '升档后可用') }] };
      } catch { /* an app without the gate (older): as before */ }
    }
    const ctx = {
      root, who: WHO, source: SOURCE, signal: extra.signal,
      inside: (/** @type {string} */ p) => inside(root, p),
      projectPath: (/** @type {string} */ p) => projectPath(root, p),
      /* 用户 11-13: to read (the project, or its reference folders), never to write */
      readable: (/** @type {string} */ p) => readable(root, p),
      readablePath: (/** @type {string} */ p) => readablePath(root, p),
      job: () => `${instance}-${String(++seq).padStart(3, '0')}-${randomBytes(2).toString('hex')}`,
      /** @param {string[]} argv @param {Parameters<typeof runCli>[2]} [o] */
      cli: (argv, o = {}) => runner(root, argv, { signal: extra.signal, ...o, ...(sealedEnv ? { env: { ...sealedEnv, ...o.env } } : {}) }),
      /** @param {number} progress @param {number | undefined} total @param {string} [message] */
      progress: (progress, total, message) => {
        if (token === undefined) return;
        void extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress, ...(total ? { total } : {}), ...(message ? { message: redactSecrets(message) } : {}) } }).catch(() => {});
      },
    };
    try {
      const result = await tool.run(args, ctx);
      let said = result.text ?? '';
      /* 阿杜-模板制作 11-13: 「小改档的话先升档」 only when the conversation is in the small tier (the app says its tier) */
      if (said.includes('先调 request_upgrade') && process.env.ADUDIR_DEEP_HOST) {
        const tier = await askHost('tier_gate', { input: { tool: 'status' }, why: '档位' }, { signal: extra.signal }).then((g) => g?.details?.tier ?? null, () => null);
        if (tier && tier !== 'small') said = withoutUpgradeHint(said);
      }
      /* F21 (阿杜-模板制作 11-13): a page written (write_file of an .html page, or edit adding a page clip): what must have
         been read before it and was not comes with the answer, whole (the app keeps what each conversation read) */
      let due = '';
      const asks = result.isError ? null : skillsDueAsk(tool.name, args);
      if (asks && process.env.ADUDIR_DEEP_HOST) {
        due = await askHost('skills_due', { input: { when: 'page', ...asks }, why: '必读节' }, { signal: extra.signal }).then((r) => (r?.ok && typeof r.summary === 'string' ? r.summary : ''), () => '');
      }
      /** @type {any[]} */
      const content = [{ type: 'text', text: bounded(redactSecrets(said)) }];
      // whole, apart from the answer's own limit (core and a kind's page sections are ~36 KB): they are counted as read
      if (due) content.push({ type: 'text', text: due.slice(0, DUE_LIMIT) });
      for (const image of (result.images ?? []).slice(0, IMAGES_MAX)) {
        if (image.data) content.push({ type: 'image', data: image.data, mimeType: image.mimeType ?? 'image/jpeg' });
        else content.push({ type: 'image', data: await jpeg(inside(root, image.path)), mimeType: 'image/jpeg' });
      }
      return { ...(result.isError ? { isError: true } : {}), content };
    } catch (error) {
      const message = error instanceof OutsideProject ? error.message : error instanceof Error ? error.message : String(error);
      return { isError: true, content: [{ type: 'text', text: bounded(redactSecrets(message)) }] };
    }
  });
  return { server, root, version, tools };
}

/**
 * AD-18 (adudir-78, 11-09): the tool service holds nothing that pays or opens anything. Whatever its starter put in its
 * environment that names a key, a token, a secret or a password, or where a key is kept (ADUDIR_MOTIONGIT_KEY_FILE,
 * ADUDIR_USER_DATA), is taken out before any tool runs, so no command it runs (get and the rest) can find a key and
 * spend credits around the person's confirmation in the app. The app's tool host token is kept first, in memory only
 * (tools-expert.mjs). @param {NodeJS.ProcessEnv} [env] @returns {string[]} the names taken out
 */
export function scrubEnv(env = process.env) {
  keepHostTarget(env);
  const removed = Object.keys(env).filter((name) => /(?:KEY|TOKEN|SECRET|PASSWORD|KEY_FILE)$/i.test(name) || name === 'ADUDIR_USER_DATA');
  for (const name of removed) delete env[name];
  return removed;
}

/** `adu-motion mcp --project <dir>`: serve the project over stdio until the client goes. @param {{ project: string }} o */
export async function serveStdio(o) {
  /* C17 §5 / video → template: the deep production's alone (DEEP_ONLY); a server started without the app's tool host
     (an assistant running `adu-motion mcp` itself) does not list them */
  const deep = Boolean(process.env.ADUDIR_DEEP_HOST);
  /* 用户 11-21: 路线 1 (the app's own assistant) or 路线 2 (an outside assistant): whose words this service gives (guidance/) */
  setGuidanceRoute(routeForServe(process.env));
  /* C19 phase 2: a closed template's project is the desktop's own expert's: another assistant gets one sentence */
  if (!deep && isClosedProject(projectRoot(o.project))) {
    scrubEnv();
    await refusingServer().connect(new StdioServerTransport());
    return;
  }
  const host = process.env.ADUDIR_DEEP_HOST, token = process.env.ADUDIR_DEEP_HOST_TOKEN;
  /* 阿杜's own service: its commands (look, audit, render) are given the way to the desktop for a template's sealed pages
     whether the project has one yet or not — a pending one (its interview, then template_make) gets it mid-turn */
  const sealedEnv = deep && host && token ? { ADUDIR_DEEP_HOST: host, ADUDIR_DEEP_HOST_TOKEN: token } : null;
  /* 用户反馈 B261121-10 / c7 11-21 (986 实测): a 专业版模板 put into the project during 阿杜's turn (template_make) — this
     service started before it, so look / audit / render met its sealed pages with 「请在阿杜导演里打开这个工程」 inside
     阿杜导演 until the next turn reconnected it. 阿杜's own service (the app's channel) reads sealed files through the app
     always; the 专业版 tools (read, template_regenerate) are still listed only for a project that was one as it started */
  if (deep && host && token) setSealedAccess(hostAccess({ host, token }));
  /* 总指挥 11-22（动效分档）: 阿杜's service follows the tier this project was made with (.adudir-motion/settings.json),
     unless the app named one; a project from before the tiers has none (held as before). The words this service gives
     and the checks its commands make read it from here (ADUDIR_FILM_MOTION) */
  if (deep && !filmMotionTier()) { const kept = projectFilmMotion(projectRoot(o.project)); if (kept) process.env.ADUDIR_FILM_MOTION = kept; }
  scrubEnv();
  const { server } = createServer(deep ? { ...o, sealedEnv } : { ...o, tools: DEFAULT_TOOLS.filter((t) => !DEEP_ONLY.includes(t.name)) });
  await server.connect(new StdioServerTransport());
}

/** The server a third party gets on a closed template's project: no tools, the sentence as its instructions and as the
 *  answer to anything it calls. */
export function refusingServer() {
  const server = new Server({ name: 'adu-motion', version: TOOLS_VERSION }, { capabilities: { tools: {} }, instructions: CLOSED_REFUSAL });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
  server.setRequestHandler(CallToolRequestSchema, async () => ({ isError: true, content: [{ type: 'text', text: CLOSED_REFUSAL }] }));
  return server;
}
