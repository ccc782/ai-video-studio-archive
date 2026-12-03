// @ts-check
/**
 * 补齐方案 1 + 2 (总负责 11-13 / 用户：「不能跑命令，不能写工程外的文件……该解决解决」): the deep production's own commands and
 * scratch folder, behind the evaluation's switches (ADUDIR_DEEP_WORK=1: the work folder; ADUDIR_DEEP_RUN=1: commands too).
 *
 * - The work folder is the conversation's own (userData/deep-agent/work/<conversation>, the desktop names it: work_dir):
 *   work_write / work_read / work_list there, nowhere else outside the project.
 * - run: a program of a short list (the app's python3, node, ffmpeg, ffprobe), its argv as given (no shell), inside macOS's
 *   sandbox (sandbox-exec): no network at all, nothing written but the work folder (its tmp/ is the command's TMPDIR); the project is read
 *   only. Its environment is a short list (no key, no token, no way to the desktop). A time limit (≤ 600 s, the process
 *   group killed), its output cut at 64 KB each (the rest kept in the work folder), a memory lease in the machine queue.
 *   Every command is logged in the work folder's run.log, secrets taken out.
 * - import_file: something made in the work folder put into the project's assets/ — one step of the activity log, taken
 *   back like any (recordMedia). A command never writes the project itself.
 * Not offered where the sandbox is not there (Windows, a macOS without sandbox-exec).
 */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { askHost } from './tools-expert.mjs';
import { recordMedia } from '../adudir-edit.mjs';

const WORK_ON = process.env.ADUDIR_DEEP_WORK === '1' || process.env.ADUDIR_DEEP_RUN === '1';
const SANDBOX = '/usr/bin/sandbox-exec';
const RUN_ON = process.env.ADUDIR_DEEP_RUN === '1' && process.platform === 'darwin' && existsSync(SANDBOX);
const OUT_MAX = 64 * 1024, READ_MAX = 256 * 1024, WRITE_MAX = 1024 * 1024, WORK_MAX = 2 * 1024 ** 3;
const SECRET = /\b(?:mgk?_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]*\d[A-Za-z0-9_-]*\d[A-Za-z0-9_-]*\d[A-Za-z0-9_-]{14,}|Bearer\s+\S+)/g;
const redact = (/** @type {string} */ s) => s.replace(SECRET, '[已隐藏]');

/** the conversation's work folder, as the desktop names it @param {any} ctx @returns {Promise<string>} */
async function workDir(ctx) {
  /* a test names it itself */
  if (typeof ctx.workDir === 'function') { const d = await ctx.workDir(); mkdirSync(join(d, 'tmp'), { recursive: true }); return realpathSync(d); }
  const answer = await askHost('work_dir', { input: {}, why: '工作目录' }, ctx);
  const dir = answer?.details?.dir;
  if (answer?.ok !== true || typeof dir !== 'string' || !isAbsolute(dir)) throw new Error('这一步要用的工作目录没拿到');
  mkdirSync(join(dir, 'tmp'), { recursive: true });
  return realpathSync(dir);
}
/** a path inside the work folder (relative, no way out) @param {string} dir @param {unknown} rel */
function inWork(dir, rel) {
  if (typeof rel !== 'string' || !rel || isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) throw new Error('工作目录里的相对路径，不能用 .. 或绝对路径');
  const file = resolve(dir, rel);
  if (file !== dir && !file.startsWith(dir + sep)) throw new Error('只能在工作目录里');
  return file;
}
/** how much the work folder holds @param {string} dir */
function sizeOf(dir) {
  let n = 0;
  const walk = (/** @type {string} */ at) => { for (const e of readdirSync(at, { withFileTypes: true })) { const f = join(at, e.name); if (e.isDirectory()) walk(f); else if (e.isFile()) n += statSync(f).size; } };
  try { walk(dir); } catch { /* gone */ }
  return n;
}

/** the programs a command may run, by the name the agent uses */
function programs() {
  /** @type {Record<string, string>} */ const out = {};
  if (process.env.ADUDIR_DEEP_PYTHON && existsSync(process.env.ADUDIR_DEEP_PYTHON)) out.python3 = process.env.ADUDIR_DEEP_PYTHON;
  if (process.env.ADUDIR_DEEP_NODE && existsSync(process.env.ADUDIR_DEEP_NODE)) out.node = process.env.ADUDIR_DEEP_NODE;
  for (const name of ['ffmpeg', 'ffprobe']) {
    for (const d of String(process.env.PATH ?? '').split(':')) { const f = join(d, name); if (d && existsSync(f)) { out[name] = f; break; } }
  }
  return out;
}

/** the sandbox: no network, nothing written but these folders (and the devices a program writes to) @param {string[]} writable */
export function sandboxProfile(writable) {
  const q = (/** @type {string} */ p) => JSON.stringify(p);
  return ['(version 1)', '(allow default)', '(deny network*)', '(deny file-write*)',
    `(allow file-write* ${writable.map((p) => `(subpath ${q(p)})`).join(' ')} (regex #"^/dev/(null|zero|tty|stdout|stderr|fd/)"))`].join('\n');
}

/** the environment of a command: a short list, never a key, a token or the way to the desktop @param {string} work */
export function runEnv(work) {
  /** @type {Record<string, string>} */ const env = { PATH: String(process.env.PATH ?? '/usr/bin:/bin'), HOME: work, TMPDIR: join(work, 'tmp'), LANG: 'en_US.UTF-8',
    PYTHONDONTWRITEBYTECODE: '1', PYTHONNOUSERSITE: '1', MPLCONFIGDIR: join(work, 'tmp'), NUMBA_CACHE_DIR: join(work, 'tmp'), NO_COLOR: '1' };
  if (process.env.ADUDIR_DEEP_NODE_AS_NODE === '1') env.ELECTRON_RUN_AS_NODE = '1';
  return env;
}

/** @type {any[]} */
export const tools = [];

if (WORK_ON) tools.push(
  {
    name: 'work_write',
    why: true,
    description: "Write a text file in this conversation's own work folder (scripts, notes, analysis results): outside the project, not in the film, not in the activity log. Up to 1 MB.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['path', 'content', 'why'],
      properties: { path: { type: 'string', description: 'relative to the work folder' }, content: { type: 'string' }, why: { type: 'string', minLength: 1 } } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const dir = await workDir(ctx), file = inWork(dir, args.path), bytes = Buffer.byteLength(String(args.content), 'utf8');
      if (bytes > WRITE_MAX) throw new Error('一次最多写 1 MB');
      if (sizeOf(dir) + bytes > WORK_MAX) throw new Error('工作目录已经超过 2 GB：先删掉不用的东西（run rm 不在白名单里：用 python3 删）');
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, String(args.content));
      return { text: `写好了：${relative(dir, file)}（工作目录 ${dir}）` };
    },
  },
  {
    name: 'work_read',
    description: "Read a file of the work folder: text (up to 256 KB), or a picture (.png .jpg .webp) as a picture.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string' } } },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const dir = await workDir(ctx), file = inWork(dir, args.path);
      if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`工作目录里没有 ${args.path}`);
      if (/\.(png|jpe?g|webp)$/i.test(file)) {
        const data = readFileSync(file);
        if (data.length > 8 * 1024 * 1024) throw new Error('图片太大（超过 8 MB）');
        const mimeType = /\.png$/i.test(file) ? 'image/png' : /\.webp$/i.test(file) ? 'image/webp' : 'image/jpeg';
        return { text: `${args.path}（${Math.round(data.length / 1024)} KB）`, images: [{ data: data.toString('base64'), mimeType }] };
      }
      const text = readFileSync(file, 'utf8');
      return { text: text.length > READ_MAX ? `${text.slice(0, READ_MAX)}\n…（后面还有 ${text.length - READ_MAX} 个字）` : text };
    },
  },
  {
    name: 'work_list',
    description: "List the work folder (or a folder in it): names, sizes.",
    inputSchema: { type: 'object', additionalProperties: false, properties: { path: { type: 'string' } } },
    annotations: { readOnlyHint: true },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const dir = await workDir(ctx), at = args.path ? inWork(dir, args.path) : dir;
      if (!existsSync(at)) return { text: '（空）' };
      const rows = readdirSync(at, { withFileTypes: true }).slice(0, 400).map((e) => e.isDirectory() ? `${e.name}/` : `${e.name}  ${Math.max(1, Math.round(statSync(join(at, e.name)).size / 1024))} KB`);
      return { text: [`工作目录：${dir}`, ...rows].join('\n') };
    },
  },
  {
    name: 'import_file',
    why: true,
    description: "Put a file made in the work folder into the project (under assets/), as one step of the person's activity log they can take back. The only way a command's result reaches the project.",
    inputSchema: { type: 'object', additionalProperties: false, required: ['from', 'to', 'why'],
      properties: { from: { type: 'string', description: 'in the work folder' }, to: { type: 'string', pattern: '^assets/', description: 'in the project, under assets/' }, why: { type: 'string', minLength: 1 } } },
    annotations: { readOnlyHint: false, destructiveHint: false },
    /** @param {any} args @param {any} ctx */
    async run(args, ctx) {
      const dir = await workDir(ctx), from = inWork(dir, args.from);
      if (!existsSync(from) || !statSync(from).isFile()) throw new Error(`工作目录里没有 ${args.from}`);
      const to = ctx.inside(args.to), existed = new Set(existsSync(to) ? [to] : []);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
      const { changed } = recordMedia(ctx.root, [to], existed, { why: args.why, by: ctx.who, source: ctx.source });
      return { text: [...changed, '', '已放进工程，记在用户的剪辑动态里，可以撤销'].join('\n') };
    },
  },
);

if (RUN_ON) tools.push({
  name: 'run',
  why: true,
  description: "Run a program: python3 (with numpy / librosa …), node, ffmpeg or ffprobe — argv as given, no shell. Inside a sandbox: no network; it writes only the work folder (the project is read only: put a result in with import_file). cwd: the work folder (default) or the project. Up to 600 s; output cut at 64 KB (the rest kept in the work folder).",
  inputSchema: { type: 'object', additionalProperties: false, required: ['argv', 'why'],
    properties: {
      argv: { type: 'array', minItems: 1, maxItems: 64, items: { type: 'string', maxLength: 4000 }, description: '["python3", "analyse.py", "…"]' },
      cwd: { type: 'string', enum: ['work', 'project'] },
      timeout_s: { type: 'integer', minimum: 1, maximum: 600 },
      why: { type: 'string', minLength: 1 },
    } },
  annotations: { readOnlyHint: false, destructiveHint: false },
  /** @param {any} args @param {any} ctx */
  async run(args, ctx) {
    const dir = await workDir(ctx), known = programs(), name = String(args.argv[0]);
    const program = known[name];
    if (!program) throw new Error(`只能运行 ${Object.keys(known).join('、') || '（这台电脑上一个都没有）'}；${name} 不在其中`);
    const cwd = args.cwd === 'project' ? ctx.root : dir;
    const timeout = Math.min(600, Math.max(1, Number(args.timeout_s) || 120)) * 1000;
    const { acquire } = await import('../adudir-machine-queue.mjs');
    const lease = await acquire({ label: `deep run · ${basename(name)}`, browsers: 0, bytes: 2 * 1024 ** 3, kind: 'heavy', signal: ctx.signal });
    const started = Date.now();
    try {
      const result = await new Promise((done) => {
        const child = spawn(SANDBOX, ['-p', sandboxProfile([dir]), program, ...args.argv.slice(1).map(String)],
          { cwd, env: runEnv(dir), stdio: ['ignore', 'pipe', 'pipe'], detached: true });
        /** @type {Buffer[]} */ const out = [], err = [];
        let outN = 0, errN = 0, killed = false;
        child.stdout.on('data', (d) => { outN += d.length; out.push(d); });
        child.stderr.on('data', (d) => { errN += d.length; err.push(d); });
        const kill = () => { killed = true; try { process.kill(-(child.pid ?? 0), 'SIGKILL'); } catch { /* gone */ } };
        const timer = setTimeout(kill, timeout);
        ctx.signal?.addEventListener('abort', kill, { once: true });
        child.on('error', (e) => { clearTimeout(timer); done({ code: null, stdout: '', stderr: e.message, killed }); });
        child.on('close', (code) => { clearTimeout(timer); done({ code, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(err).toString('utf8'), killed, outN, errN }); });
      });
      const r = /** @type {any} */ (result);
      const keep = (/** @type {string} */ kind, /** @type {string} */ text) => {
        if (text.length <= OUT_MAX) return redact(text);
        const file = join(dir, `run-${started}.${kind}.txt`);
        writeFileSync(file, redact(text));
        return `${redact(text.slice(0, OUT_MAX))}\n…（太长，全文在工作目录的 ${basename(file)}）`;
      };
      const stdout = keep('out', r.stdout), stderr = keep('err', r.stderr), seconds = ((Date.now() - started) / 1000).toFixed(1);
      appendFileSync(join(dir, 'run.log'), `${new Date().toISOString()}  ${redact(JSON.stringify(args.argv))}  cwd=${args.cwd ?? 'work'}  exit=${r.code}${r.killed ? ' (killed: time)' : ''}  ${seconds}s\n  ${redact(String(args.why))}\n  ${redact(r.stdout.slice(0, 2048)).replace(/\n/g, '\n  ')}\n`);
      const head = r.killed ? `超过 ${timeout / 1000} 秒，已停下` : `退出码 ${r.code}，用时 ${seconds} 秒`;
      return { text: [head, stdout ? `stdout:\n${stdout}` : '', stderr ? `stderr:\n${stderr}` : ''].filter(Boolean).join('\n'), ...(r.code === 0 ? {} : { isError: true }) };
    } finally { lease.release(); }
  },
});

export const knownPrograms = programs;
