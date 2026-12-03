import { templateParameterSummary, desktopProductionGuide, templateProductionGuidance } from '../adudir-template-production.mjs';
// ADuDir C16 (MT-10, motiongit-com-61 owns this file): the templates for the agent, in the tool format of server.mjs.
/**
 * MotionGit templates as deep-production tools (C16 MT-10, template side: motiongit-com-61).
 *
 * Thin wrappers over each personal package's own signed helper (assistant/motion.mjs): start, read, contract, new, run.
 * Rules this module keeps (agreed with adudir-83, AD-15):
 * - Only personal packages (packageProfile personal-download-v1) from the template library; never author packages.
 * - A package's helper runs only if its exact bytes are a helper this app has verified (same list as the desktop's
 *   electron/motion-editor/protected-runtime.ts VERIFIED_HELPERS; keep both in step).
 * - The helper instance stays where the helper puts it (its own temporary workspace, outside the project). The
 *   assistant never reads it directly; this module copies public results in: parameters it wrote, plan/review JSON,
 *   preview stills, the rendered movie, and for an open template only, its prepared page.
 * - mode comes from the package's signed delivery stage (motion.json → content.protection, re-checked by the helper):
 *   "protected" → parameters only; "open" → the prepared page may be copied into the project and edited there.
 * - Never reads personal/motiongit.key.json or any credential; never calls `api` (paid) commands.
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { writeFiles } from '../adudir-edit.mjs';
import { markProjectOrigin } from '../adudir-project-origin.mjs';
import { withMotionResources } from '../adudir-resource-budget.mjs';
import { askHost, hostThere } from './tools-expert.mjs';
import { APP_RUN_OPERATIONS, appRunArgs, WORKFLOW_NAME } from './template-app-run.mjs';
import { inside } from './paths.mjs';
import { removeTree } from '../remove-tree.mjs';
import { clearPythonCaches, instanceOfArgs } from '../python-caches.mjs';
import { activeInstances, readPendingTemplate } from '../adudir-sealed.mjs';
import { guidanceText } from '../guidance/route.mjs';

/**
 * 用户反馈 B261120-50 (Mac, a 专业版 project of template 952): 阿杜 reached for the library's tools — template_list said there
 * was no library, template_start 「模板 952 1.0.1 不在模板库里」, then template_run with parameters missing. A 专业版
 * template is in no library and is never downloaded: it is made by MotionGit for this project (closed-service.ts), and
 * worked with by its own tools. What a library tool answers in such a project, said as what to use instead.
 * @param {string} root @returns {{ id: number, title: string, made: boolean }[]} this project's 专业版 templates
 */
export function proTemplatesOf(root) {
  const out = [];
  try { const pending = readPendingTemplate(root); if (pending) out.push({ id: pending.template_id, title: pending.title, made: false }); } catch { /* none */ }
  try { for (const i of activeInstances(root)) if (Number.isSafeInteger(i.template_id) && !out.some(t => t.id === i.template_id)) out.push({ id: i.template_id, title: String(i.title ?? ''), made: true }); } catch { /* none */ }
  return out;
}
/** what to use instead, in this route's words (guidance/) @param {{ id: number, title: string, made: boolean }} pro */
export function proTemplateRedirect(pro) { return guidanceText().proTemplateRedirect(pro); }

export const TEMPLATE_TOOLS_PROFILE = 'adudir.template-tools/1';

/** Same identities as the desktop's VERIFIED_HELPERS (protected-runtime.ts). platforms: where it is verified. */
export const VERIFIED_HELPERS = [
  { version: '1.0.0-rc.17', bytes: 615714, sha256: 'afece326fa0bda967ff609093aaf586bb50c384d4e22c421674238ded6fd3c9f' },
  { version: '1.0.0-rc.35', bytes: 1045076, sha256: 'f995d62a0d41e47c9dcb5589ec51e0c773fdb6a7ce4cda2114a6d1c015554444' },
  { version: '1.0.0-rc.32', bytes: 1046820, sha256: '1162082e42d4b3af51a775b9701204cd3e0716484d703b40be8f06cd26fd9db5' },
  { version: '1.0.0-rc.50', bytes: 836994, sha256: '7004609ddbc0ccf6451beeb477aff0d3c85bda74f902e5922465c85cd347f6f3' },
  { version: '1.0.0-rc.51', bytes: 842265, sha256: '2748865645a5a0911de4ca79a4186c7ee5f1c7157e09eb72904bd2330463304b' },
  { version: '1.0.0-rc.54', bytes: 852945, sha256: '90f00d37cafdc9a204babce24b86b683c097c8a60b74b862b28cfe1a081b2a3f', platforms: ['darwin'] },
];

/** run operations the assistant may call. `api` (MotionGit paid services) and package-changing commands are not here. */
export const RUN_OPERATIONS = ['capabilities', 'doctor', 'setup', 'compose', 'check-params', 'plan', 'prepare', 'preview', 'render'];

const MAX_HELPER_BYTES = 4 * 1024 ** 2, MAX_SMALL_ENTRY = 1024 * 1024, MAX_RESULT_FILE = 1024 * 1024;
const IMAGE = /\.(png|jpe?g|webp)$/i, VIDEO = /\.(mp4|mov|m4v|webm)$/i, TEXTUAL = /\.(json|txt|md|srt|vtt)$/i;
const KNOWLEDGE_DIR = ['.adudir-motion', 'templates'];

// ───────────────────────── package reading (central directory only; no extraction of content) ─────────────────────────

/** Small named entries of a ZIP (.motion). Reads only the central directory and the entries asked for. */
export async function readZipEntries(file, names, limit = MAX_SMALL_ENTRY) {
  const handle = await fsp.open(file, 'r');
  try {
    const { size } = await handle.stat();
    const tailSize = Math.min(size, 65557), tail = Buffer.alloc(tailSize);
    await handle.read(tail, 0, tailSize, size - tailSize);
    let eocd = -1;
    for (let i = tailSize - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('TEMPLATE_PACKAGE_INVALID: not a ZIP');
    const count = tail.readUInt16LE(eocd + 10), cdSize = tail.readUInt32LE(eocd + 12), cdOffset = tail.readUInt32LE(eocd + 16);
    if (cdOffset + cdSize > size || cdSize > 8 * 1024 * 1024) throw new Error('TEMPLATE_PACKAGE_INVALID: central directory');
    const cd = Buffer.alloc(cdSize); await handle.read(cd, 0, cdSize, cdOffset);
    const wanted = new Set(names), out = new Map();
    for (let p = 0, n = 0; n < count && p + 46 <= cd.length; n++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('TEMPLATE_PACKAGE_INVALID: entry');
      const method = cd.readUInt16LE(p + 10), csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24);
      const nlen = cd.readUInt16LE(p + 28), xlen = cd.readUInt16LE(p + 30), clen = cd.readUInt16LE(p + 32), local = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nlen);
      p += 46 + nlen + xlen + clen;
      if (!wanted.has(name)) continue;
      if (usize > limit || csize > limit) throw new Error(`TEMPLATE_PACKAGE_INVALID: ${name} too large`);
      const header = Buffer.alloc(30); await handle.read(header, 0, 30, local);
      if (header.readUInt32LE(0) !== 0x04034b50) throw new Error('TEMPLATE_PACKAGE_INVALID: local header');
      const start = local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28), data = Buffer.alloc(csize);
      await handle.read(data, 0, csize, start);
      const bytes = method === 0 ? data : method === 8 ? zlib.inflateRawSync(data, { maxOutputLength: limit }) : null;
      if (!bytes || bytes.length !== usize) throw new Error(`TEMPLATE_PACKAGE_INVALID: ${name}`);
      out.set(name, bytes);
    }
    return out;
  } finally { await handle.close(); }
}

const parseJson = (bytes) => { try { return JSON.parse(bytes.toString('utf8')); } catch { return null; } };

/** Public identity from the package's outer manifest and guide (listing only; `start` verifies before any use). */
export async function describePackage(file) {
  const entries = await readZipEntries(file, ['motion.json', 'assistant/guide.json']);
  const manifest = parseJson(entries.get('motion.json') ?? Buffer.alloc(0));
  if (!manifest || manifest.format !== 'motiongit-template' || manifest.packageProfile !== 'personal-download-v1') return null;
  const stage = manifest.extensions?.['motiongit.com:delivery-stage'] ?? {};
  const protection = manifest.content?.protection;
  if (!['open', 'protected'].includes(protection) || stage.protection !== protection || !Number.isSafeInteger(stage.templateId)) return null;
  const guide = parseJson(entries.get('assistant/guide.json') ?? Buffer.alloc(0)) ?? {};
  const t = guide.template ?? {};
  return {
    id: stage.templateId, slug: typeof t.id === 'string' ? t.id : undefined, name: typeof t.name === 'string' ? t.name : undefined,
    version: String(stage.templateVersion ?? t.version ?? ''), layout: t.layout, width: t.width, height: t.height,
    mode: protection === 'protected' ? 'params-only' : 'code-editable', protection, helperVersion: guide.helperVersion, file,
    // its dependency cache's version: the delivery stage's alone, as the app names it (templateVersionOf in
    // electron/deep-agent/template-setup.ts; the guide's version is not read there), so both find the same folder
    depsVersion: stage.templateVersion,
  };
}

// ───────────────────────── library ─────────────────────────

/**
 * Where the person's templates are: ADUDIR_TEMPLATE_LIBRARY (or ctx.templateLibrary), one or more entries joined by the
 * path delimiter, each one of:
 * - a folder: personal packages in it, up to 3 levels down (our own template library, tests);
 * - a JSON list of opened files, the desktop's userData/motion-editor/recent.json ([{ file, … }]), or { files: [...] }:
 *   the personal packages among them (a person keeps their downloads wherever they like; what they opened is the list);
 * - one .motion file.
 * Read again on every call, so a template opened after the agent started is there.
 */
export function templateSources(ctx, env = process.env) {
  const value = env.ADUDIR_TEMPLATE_LIBRARY || ctx?.templateLibrary;
  const entries = typeof value === 'string' ? value.split(path.delimiter).map(s => s.trim()).filter(Boolean) : [];
  const sources = entries.filter(entry => fs.existsSync(entry));
  if (!sources.length) throw codeError('TEMPLATE_LIBRARY_MISSING', '还没有模板库：在 MotionGit 下载模板后，用阿杜导演打开一次再试。');
  return sources;
}

function listedFiles(file) {
  let value; try { value = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; }
  const rows = Array.isArray(value) ? value : Array.isArray(value?.files) ? value.files : [];
  return rows.map(row => typeof row === 'string' ? row : row?.file).filter(f => typeof f === 'string' && f.toLowerCase().endsWith('.motion') && fs.existsSync(f));
}

async function candidates(sources) {
  const found = new Set();
  for (const source of sources) {
    const info = fs.statSync(source);
    if (info.isDirectory()) for (const f of await findPackages(fs.realpathSync(source))) found.add(f);
    else if (source.toLowerCase().endsWith('.json') && info.size <= 1024 * 1024) for (const f of listedFiles(source)) found.add(fs.realpathSync(f));
    else if (source.toLowerCase().endsWith('.motion')) found.add(fs.realpathSync(source));
  }
  return [...found];
}

async function findPackages(root, depth = 3) {
  const found = [];
  const walk = async (dir, level) => {
    let names; try { names = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of names) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && level < depth) await walk(full, level + 1);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.motion') && !/-author\.motion$/i.test(entry.name)) found.push(full);
    }
  };
  await walk(root, 0);
  return found;
}

const versionKey = (v) => String(v).split(/[.+-]/).map(x => /^\d+$/.test(x) ? x.padStart(8, '0') : `~${x}`).join('.');

/** Newest personal package per template id, or the requested installed version. */
export async function listTemplates(ctx, version) {
  /* 用户反馈 B261120-57: in the desktop app a person with nothing opened yet has no library, which is no error — the app gets
     a template when it is asked for (template_get, below) */
  let sources;
  try { sources = templateSources(ctx); } catch (error) { if (hostThere() && error?.code === 'TEMPLATE_LIBRARY_MISSING') return []; throw error; }
  const byId = new Map();
  for (const file of await candidates(sources)) {
    let row; try { row = await describePackage(file); } catch { row = null; }
    if (!row || version !== undefined && row.version !== version) continue;
    const prior = byId.get(row.id);
    if (!prior || versionKey(row.version) > versionKey(prior.version)) byId.set(row.id, row);
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/**
 * 用户 11-22 (「使用这个模板编号：996」 → 「模板库里没有找到编号 996」): what to do about a template number not on this computer
 * that 阿杜 cannot download here — a 专业版 template (MotionGit gives no personal package of one: 409 app_only). The app opens
 * any template, 专业版 included, from these words sent in its 阿杜 box or on the home page (motiongit-template-command.ts).
 * @param {number | string} id
 */
export function openByNumber(id) {
  return `这套模板阿杜在对话里下载不了（专业版模板只能由阿杜导演自己的流程打开）：请用户在阿杜对话框里原样发「下载打开这个模板编号：${id}」（官网模板页「复制命令」的那句，首页对话框也可以；别的说法不会被认出），阿杜导演会打开它、带进工作台，然后按它的访谈接着做（template_brief → template_make）。不要说模板库里没有，也不要让用户去 MotionGit 网站下载。`;
}

async function packageFor(ctx, id, started, version = started?.version) {
  /* B261120-50: this project's 专业版 template asked for by its number — never 「不在模板库里」, never a download */
  const pro = ctx?.root ? proTemplatesOf(ctx.root).find(t => t.id === Number(id)) : undefined;
  if (pro) throw codeError('TEMPLATE_IS_PRO', proTemplateRedirect(pro));
  let row = (await listTemplates(ctx, version)).find(t => t.id === Number(id));
  /* 用户反馈 B261120-57（新用户「死循环」）: a template not on this computer is got by the app with the person's linked account,
     then used — never 「download it on MotionGit and come back」 (MotionGit sends people back here). A specific version
     asked for is not fetched: that one is the person's own */
  if (!row && !started && version === undefined && hostThere()) {
    const got = await askHost('template_get', { input: { id: Number(id) }, why: '这套模板还不在这台电脑上：用关联的 MotionGit 账户下载' }, ctx)
      .catch(error => { throw codeError('TEMPLATE_NOT_INSTALLED', error instanceof Error ? error.message : String(error)); });
    /* 用户 11-22 (996) / motiongit: a 专业版 template is never a personal package (MotionGit answers 409 app_only to the
       download and the claim alike): the app opens it its own way, from the words the person sends (OPEN_BY_NUMBER) */
    if (got && got.ok === false) {
      const message = String(got.message ?? `模板 ${id} 没有下载下来`);
      throw codeError('TEMPLATE_NOT_INSTALLED', got.reason === 'app_only' ? `${message}\n${openByNumber(id)}` : message);
    }
    row = (await listTemplates(ctx)).find(t => t.id === Number(id));
  }
  if (started && (!row || row.protection !== started.protection)) {
    throw codeError('TEMPLATE_VERSION_CHANGED', `模板 ${id} 的已选版本不可用或保护方式已变化。请重新关联原版本，或确认换版后用 template_start 重读引导。`);
  }
  if (!row) throw codeError('TEMPLATE_NOT_INSTALLED', `模板 ${id}${version === undefined ? '' : ' ' + version} 不在模板库里。`);
  return row;
}

// ───────────────────────── helper ─────────────────────────

export function classifyHelper(bytes, sha256, platform = process.platform) {
  const match = VERIFIED_HELPERS.find(h => h.bytes === bytes && h.sha256 === sha256 && (!h.platforms || h.platforms.includes(platform)));
  return match ?? null;
}

async function verifiedHelper(ctx, file) {
  const helperBytes = (await readZipEntries(file, ['assistant/motion.mjs'], MAX_HELPER_BYTES)).get('assistant/motion.mjs');
  if (!helperBytes) throw codeError('UNKNOWN_HELPER', '这个模板缺少随包制作组件。');
  const sha256 = crypto.createHash('sha256').update(helperBytes).digest('hex');
  // 用户 11-11 (c5 转达): no allowlist decides whether a template is used; the package's helper runs as shipped and the
  // list only names it. Only a package with no helper is refused (above).
  const identity = classifyHelper(helperBytes.length, sha256) ?? { version: 'unrecorded', bytes: helperBytes.length, sha256 };
  const home = path.join(ctx.cacheDir ?? path.join(os.tmpdir(), 'adudir-template-helpers'), sha256.slice(0, 16), 'assistant');
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const helper = path.join(home, 'motion.mjs');
  const current = fs.existsSync(helper) ? crypto.createHash('sha256').update(fs.readFileSync(helper)).digest('hex') : '';
  if (current !== sha256) fs.writeFileSync(helper, helperBytes, { mode: 0o600 });
  return { helper, identity };
}

/**
 * The Node a template's helper runs with. 总指挥 11-16 (教程 #910): the helper starts the template's own runtime with
 * its own process.execPath and an environment of its short list (PATH, HOME, TMPDIR…), which never carries
 * ELECTRON_RUN_AS_NODE: a helper run by Electron as Node (this tool service in the app's deep production) started
 * Electron itself, which refused (「This is a helper executable and cannot be launched directly」). A real Node, then:
 * the app's toolchain's (ADUDIR_TEMPLATE_NODE), else the one this runs on when it is Node itself. Electron and nothing
 * else: said plainly instead of that refusal.
 * @param {{ node?: string }} ctx @param {NodeJS.ProcessEnv} [env] @param {{ execPath: string, electron: boolean }} [self]
 */
export function templateNode(ctx, env = process.env, self = { execPath: process.execPath, electron: Boolean(process.versions.electron) }) {
  const told = env.ADUDIR_TEMPLATE_NODE;
  if (told && fs.existsSync(told)) return told;
  if (ctx.node && fs.existsSync(ctx.node) && !(env.ADUDIR_DEEP_NODE_AS_NODE === '1' && ctx.node === env.ADUDIR_DEEP_NODE)) return ctx.node;
  if (!self.electron) return self.execPath;
  throw codeError('TEMPLATE_NODE_MISSING', '模板出片程序需要阿杜导演自带的 Node，这台电脑上的工具链里没有找到。请重启阿杜导演；还不行就重新安装。');
}

/**
 * 总指挥 11-16 (教程 #910: audio AUDIO_DEPENDENCY_MISSING, then setup's pip refused by the egress proxy): a template's
 * helper keeps what its runtime needs (an audio venv and the like) in a dependency cache under the home folder, which in
 * the app's deep production is its own, empty one; installing there needs the network it does not have. The app keeps
 * one cache per template version (ADUDIR_TEMPLATE_DEPS/<id>/<version>), filled by the app itself outside
 * (template_setup), and every operation here is run with it (`--cache`). Null when the app names none (third-party
 * assistants: as before).
 * 11-16 (M0064): per version, not per template: a cache set up once is reused as it is (template-setup.mjs), so a newer
 * version with other dependencies would have been given the old ones for good. The app's templateDepsDir
 * (electron/deep-agent/template-setup.ts) is the same layout.
 * @param {number | string} id @param {unknown} version the package's template version @param {NodeJS.ProcessEnv} [env]
 */
export function depsCacheFor(id, version, env = process.env) {
  const root = env.ADUDIR_TEMPLATE_DEPS;
  return root && path.isAbsolute(root) && Number.isSafeInteger(Number(id)) && Number(id) > 0 ? path.join(root, String(Number(id)), depsVersionKey(version)) : null;
}
/** a template version as a folder name (anything else: 'unversioned') @param {unknown} version */
export const depsVersionKey = (version) => typeof version === 'string' && DEPS_VERSION.test(version) ? version : 'unversioned';
const DEPS_VERSION = /^[0-9A-Za-z](?:[0-9A-Za-z+_-]|\.(?!\.)){0,63}$/;
/**
 * a doctor's answer that a dependency is missing (to be set up with the same cache) @param {any} result
 * 用户 11-19 (898 卡通讲解风): the source-native templates (896–898) answer `ready: false` with `checks`, each not ready with
 * a reason (PLAYWRIGHT_VERSION_NOT_READY, PLAYWRIGHT_NOT_INSTALLED, FACE_ENVIRONMENT_NOT_INSTALLED): what setup installs too
 */
export function depsMissing(result) {
  if (!result) return false;
  if (result.ok === false && Object.values(result.dependencies ?? {}).some((/** @type {any} */ d) => d && d.ready === false && /Run setup|DEPENDENCY_MISSING/i.test(String(d.error ?? '')))) return true;
  return result.ready === false && Object.values(result.checks ?? {}).some((/** @type {any} */ c) => c && c.ready === false && /_NOT_READY$|_NOT_INSTALLED$|DEPENDENCY_MISSING/.test(String(c.reason ?? '')));
}

/**
 * 用户 11-19 (898 卡通讲解风, measured on a fresh cache): a setup that installed everything can still end with
 * DEPENDENCY_SETUP_INCOMPLETE — its own last check launches the browser and imports the face libraries for the first
 * time, and macOS checks each new native library then (longer than the 30–45 s the check waits). Checked once more
 * (doctor, now warm), a ready answer is the setup done; anything else keeps the setup's own error.
 * @param {unknown} error what the setup threw @param {() => Promise<any>} doctor
 */
export async function recheckIncompleteSetup(error, doctor) {
  if (!/DEPENDENCY_SETUP_INCOMPLETE/.test(String(/** @type {any} */ (error)?.message ?? error))) throw error;
  let again;
  try { again = await doctor(); } catch { throw error; }
  if (again && (again.ready === true || (again.ok === true && again.ready !== false))) return { ok: true, status: 'dependencies-ready', rechecked: true, doctor: again };
  throw error;
}

/**
 * 用户 11-19 (898 卡通讲解风 on a Mac without Node; 「内置的专家助手、mep、mcp 都要修好」): what the app gives a template
 * that sets itself up, by the names it gives this process (electron/motion-editor/template-tools.ts): its `npm` / `npx`
 * folder (ADUDIR_TEMPLATE_NPM) first on PATH, and its browser folder (ADUDIR_TEMPLATE_BROWSERS) as
 * PLAYWRIGHT_BROWSERS_PATH — the helper hands both on to the template, so a setup downloads no Node packages' installer
 * and no Chromium, and a step launches the browser the setup found. The app's Node's folder too (a template looks for
 * `node` by name). Only absolute paths; the rest of the environment as it is.
 * @param {NodeJS.ProcessEnv} env @param {string} node the Node the helper runs with
 */
export function templateHelperEnv(env, node) {
  const npm = env.ADUDIR_TEMPLATE_NPM && path.isAbsolute(env.ADUDIR_TEMPLATE_NPM) ? env.ADUDIR_TEMPLATE_NPM : null;
  const nodeDir = node === env.ADUDIR_TEMPLATE_NODE && path.isAbsolute(node) ? path.dirname(node) : null;
  const browsers = env.ADUDIR_TEMPLATE_BROWSERS && path.isAbsolute(env.ADUDIR_TEMPLATE_BROWSERS) ? env.ADUDIR_TEMPLATE_BROWSERS : null;
  const first = [npm, nodeDir].filter(Boolean);
  // Windows: the environment may name it Path (process.env, or a copy of it): read by any case, written once as PATH
  const pathKeys = Object.keys(env).filter(key => key.toUpperCase() === 'PATH');
  const rest = env.PATH ?? (pathKeys.length ? env[pathKeys[0]] : undefined);
  const out = { ...env };
  if (first.length) { for (const key of pathKeys) delete out[key]; out.PATH = [...first, rest].filter(Boolean).join(path.delimiter); }
  return {
    ...out,
    ...(browsers ? { PLAYWRIGHT_BROWSERS_PATH: browsers } : {}),
  };
}
/**
 * 用户反馈 W0245 (Windows 六套验收, 总指挥 11-21): a template that sets itself up (585, 607, 621: not host-mode) reads its
 * dependency cache at every step, and only its own setup makes that cache. In the deep production nobody ran it — the
 * assistant is told the app looks after the environment, and the app installed only when a doctor answered in one of two
 * shapes (depsMissing) — so plan failed reading <cache>/<lock>/installed.json (Windows: WinError 3; macOS: Errno 2) and
 * 607's doctor said Playwright and the audio libraries were missing. Now the app sets a cache up before its first step in
 * this process (setup is re-entrant: a cache already set up is kept), and a step that says its cache is not set up is set
 * up and run once more. Who may use which template does not change: the app's template_setup decides as before.
 */
export const STEPS_NEEDING_SETUP = Object.freeze(['check-params', 'plan', 'prepare', 'preview', 'render', 'compose']);
/** what a template says when its dependency cache was never set up (585 / 621: installed.json missing; 607's doctor) */
export const CACHE_NOT_SET_UP = /installed\.json[\s\S]{0,400}?(?:WinError [23]|Errno 2|No such file)|(?:WinError [23]|Errno 2|No such file)[\s\S]{0,400}?installed\.json|Dependency cache differs|Missing requirements:|Run setup/i;
/** the dependency caches the app has set up for this process (each once) */
const setUpCaches = new Set();
/** for tests: forget them */
export const forgetSetUpCaches = () => setUpCaches.clear();

/** the app installs a template's dependencies into its cache, outside (it has the network) @param {any} ctx */
async function setupByApp(ctx, id, file, instance, why, workflow) {
  /* nothing else the agent said goes with it (its args): the setup runs with the network, outside. Windows 11-16 (607
     竖屏): but the guide's `--workflow motion-kit`, a name only (checked by the app and its setup process again) */
  return askHost('template_setup', { input: { id: Number(id), file, instance, ...(workflow ? { workflow } : {}) }, why }, ctx)
    .catch((/** @type {unknown} */ error) => ({ ok: false, message: error instanceof Error ? error.message : String(error) }));
}

/** One helper command: JSON on stdout. Progress lines from stderr go to ctx.progress. `env`: the helper's environment
 *  (this process's by default; the app's template_setup gives its own, with the toolchain's Python first). */
export async function helperCommand(ctx, file, args, { timeoutMs = 30 * 60_000, env = process.env } = {}) {
  const { helper } = await verifiedHelper(ctx, file);
  const node = templateNode(ctx, env);
  // A helper can start with the app's absolute Node path while its template still looks for `node` (and npm) by name.
  const helperEnv = templateHelperEnv(env, node);
  // 用户反馈 B261120-44：实例里的 __pycache__ 会让模板之后每一步都被拒，跑之前、跑完都清一次
  const instance = instanceOfArgs(args);
  const run = () => new Promise((resolve, reject) => {
    if (instance) clearPythonCaches(instance);
    const child = spawn(node, [helper, ...args], {
      env: { ...helperEnv, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32',
    });
    let out = '', err = '', lines = 0;
    const stop = () => { try { process.platform === 'win32' ? child.kill() : process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } };
    const timer = setTimeout(() => { stop(); reject(codeError('TEMPLATE_TIMEOUT', '模板制作超时，已停止。')); }, timeoutMs);
    const onAbort = () => { stop(); reject(Object.assign(new Error('已停止模板制作'), { name: 'AbortError' })); };
    ctx.signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.on('data', d => { out += d; if (out.length > 32 * 1024 * 1024) stop(); });
    child.stderr.on('data', d => {
      err = (err + d).slice(-64 * 1024);
      for (const line of String(d).split('\n')) if (line.trim()) ctx.progress?.(++lines, undefined, line.trim().slice(0, 300));
    });
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', code => {
      clearTimeout(timer); ctx.signal?.removeEventListener('abort', onAbort);
      if (instance) clearPythonCaches(instance);
      const doc = lastJson(out) ?? (code === 0 ? null : lastJson(err));
      if (code === 0) resolve(doc ?? { ok: true, output: out.trim().slice(-4000) });
      else reject(helperError(doc, err, code));
    });
  });
  // Opaque helpers take the whole background budget, as the desktop runs them (adudir-resource-budget.mjs).
  return withMotionResources({ kind: 'helper', signal: ctx.signal }, run);
}

function lastJson(text) {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try { return JSON.parse(trimmed); } catch { /* the helper may print a status word after its document */ }
  const lines = trimmed.split('\n');
  for (let end = lines.length - 1; end >= 0; end--) {
    if (!/^[}\]]/.test(lines[end])) continue;
    for (let start = end; start >= 0; start--) {
      if (!/^[{[]/.test(lines[start])) continue;
      try { return JSON.parse(lines.slice(start, end + 1).join('\n')); } catch { /* keep looking */ }
    }
  }
  return null;
}

/** The helper's own error code: {code}, {error:{code}}, or {error:"CODE: message"}. */
/**
 * 用户反馈 B261120-11–14（Mac 1.3.24，「科技控制台 · 口播讲解」出预览一直 RUNTIME_FAILED）: a template that throws prints the
 * error's own line first, then its stack and Node's version footer; the last six lines were only stack frames, so 阿杜, the
 * person and the report all read 「at window.renderAt (…) … Node.js v24 … RUNTIME_FAILED」 and nothing said what failed.
 * The error's own line is put first when the tail does not have it, and the version footer goes.
 */
export function helperTail(stderr, lines = 6) {
  const all = stderr.trim().split('\n'), footer = /^Node\.js v\d/;
  const tail = all.filter(line => !footer.test(line.trim())).slice(-lines);
  let own = '';
  for (let i = all.length - 1; i >= 0 && i >= all.length - 600; i--) {
    const line = all[i].trim();
    // with the caller a browser automation names before it (`page.evaluate: Error: CAPTION_TYPOGRAPHY: …`): the very line
    // these reports were missing (the same pattern as the app's protected-runtime.ts UNCAUGHT_ERROR_LINE)
    if (line.length <= 600 && /^(?:[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+:\s)?(?:Uncaught\s+)?(?:[A-Za-z_$][\w$.]*)?(?:Error|Exception)(?:\s\[[\w-]+\])?:\s\S/.test(line)) { own = line; break; }
  }
  return (own && !tail.some(line => line.trim() === own) ? [own, ...tail] : tail).join('\n');
}

export function helperError(doc, stderr, exit) {
  const raw = typeof doc?.error === 'string' ? doc.error : doc?.error?.message ?? doc?.message;
  const named = typeof raw === 'string' ? /^([A-Z][A-Z0-9_]{2,}):/.exec(raw)?.[1] : undefined;
  const code = [doc?.code, doc?.error?.code, named].find(c => typeof c === 'string' && c) ?? 'TEMPLATE_COMMAND_FAILED';
  const message = raw ? String(raw).replace(new RegExp(`^${code}:\\s*`), '') : (helperTail(stderr) || `helper exited ${exit}`);
  const hint = HINTS[code] ?? (/EEXIST/.test(message) ? HINTS.EEXIST : MEDIA_TOO_BIG.test(message) ? HINTS.MEDIA_TOO_BIG : evidenceHint(`${code} ${message}`));
  return Object.assign(codeError(code, `${message}${hint ? ` — ${hint}` : ''}`), { detail: doc ?? undefined });
}

/* 用户反馈 B261120-50（Mac）: a template takes a media file of at most 150 MiB (「Media must be one regular file within 150 MiB」);
   the agent was not told what to do about it */
const MEDIA_TOO_BIG = /within\s+\d+\s*MiB/i;
/** What to do next, said where it happens (not in every turn's tool list). */
const HINTS = {
  MEDIA_TOO_BIG: 'a media file given to this template is larger than it takes (it says the limit). Make a smaller copy first — e.g. ffmpeg to 1080p H.264 at a lower bitrate, or the stretch that is used — put it in the project and give the template that; tell the person in one plain sentence (「素材超过模板能用的大小，阿杜先压缩一份再用」) — never ask them to do it by hand when you can',
  EEXIST: 'that --out already exists: use a new name',
  PUBLIC_DOCUMENT_UNAVAILABLE: 'public documents: guide.json (default), params.schema.json, kit.params.schema.json, README.md, catalog.json, and those start lists',
  RETIME_UNSUPPORTED: 'this template has fixed shot lengths; change the narration or the parameters instead',
};
/**
 * 用户反馈 B261120-04 (#910 in the deep production): a refusal for want of sentence evidence, said with how it is had —
 * in ADu Director the app writes it (electron/deep-agent/template-sentence-evidence.ts); elsewhere template_digest
 * takes the digests. Looked for in the whole message: this template says the code with no sentence after it.
 */
const EVIDENCE_HINT = 'sentence evidence: in ADu Director put "sentenceEvidence": {} in the parameters, name the narration by its own file in the project (audio.narration.path or presenter.path under --inputs), and run this step again — the app writes the evidence file from the narration\'s measured subtitles and fills /captions times and the four fields; do not write the file or compute digests yourself. Outside the app: template_digest gives a file\'s SHA-256';
const evidenceHint = (/** @type {string} */ said) => /MEASURED_SENTENCE_EVIDENCE_REQUIRED|SENTENCE_EVIDENCE_(?:MISMATCH|CHANGED)/.test(said) ? EVIDENCE_HINT : '';

/**
 * 用户反馈 B261120-36: the workflows this package's own program takes. Which names a package declares is its program's
 * own rule (it differs between helper versions), so each likely name is put to the program itself: native, the guide's
 * extension library's, and the two kits the app knows. Asked only after a contract was refused for its workflow.
 * @param {any} ctx @param {string} file @param {string} asked
 */
async function declaredWorkflows(ctx, file, asked) {
  const names = ['native'];
  try {
    const guide = await helperCommand(ctx, file, ['read', file], { timeoutMs: 60_000 });
    const own = guide?.content?.extensionLibrary?.workflow;
    if (typeof own === 'string') names.push(own);
  } catch { /* the names the app knows are still asked */ }
  names.push('motion-kit', 'poster-kit');
  const declared = [];
  for (const name of [...new Set(names)]) {
    if (name === asked || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(name)) continue;
    try { await helperCommand(ctx, file, ['contract', file, name], { timeoutMs: 60_000 }); declared.push(name); }
    catch { /* not this package's */ }
  }
  return declared;
}

/**
 * 用户反馈 B261121-26: the controls a workflow has — the `control` of each branch its schema offers for timeline segments and
 * overlays (as the package's own program reads them) — from its contract asked without controls.
 * @param {any} ctx @param {string} file @param {string} workflow
 */
async function declaredControls(ctx, file, workflow) {
  let contract;
  try { contract = await helperCommand(ctx, file, ['contract', file, workflow], { timeoutMs: 60_000 }); } catch { return []; }
  const found = new Set(), seen = new Set();
  const walk = (/** @type {any} */ node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 40 || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node.oneOf)) for (const branch of node.oneOf) { const c = branch?.properties?.control?.const; if (typeof c === 'string' && /^[a-z0-9-]{1,40}$/.test(c)) found.add(c); }
    for (const value of Array.isArray(node) ? node : Object.values(node)) walk(value, depth + 1);
  };
  walk(contract);
  return [...found].slice(0, 40);
}

/** 用户反馈 B261121-26: the public documents this package's own program reads, of the names templates use. @param {any} ctx @param {string} file @param {string} asked */
async function publicDocuments(ctx, file, asked) {
  const present = [];
  for (const name of ['guide.json', 'params.schema.json', 'kit.params.schema.json', 'native.params.schema.json', 'README.md', 'catalog.json']) {
    if (name === asked) continue;
    try { await helperCommand(ctx, file, ['read', file, name], { timeoutMs: 60_000 }); present.push(name); } catch { /* not this package's */ }
  }
  return present;
}

/** Folders in the instance with a page made (index.html), one level down: the names template_page takes. @param {string} instance */
function preparedPages(instance) {
  try {
    return fs.readdirSync(instance, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && fs.existsSync(path.join(instance, entry.name, 'index.html')))
      .map(entry => entry.name).sort().slice(0, 8);
  } catch { return []; }
}

// ───────────────────────── project state ─────────────────────────

const knowledgeDir = (ctx, id) => path.join(ctx.root, ...KNOWLEDGE_DIR, String(Number(id)));
const rel = (ctx, p) => path.relative(ctx.root, p).split(path.sep).join('/');

function writeKnowledge(ctx, id, name, value) {
  const dir = knowledgeDir(ctx, id); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name); ctx.inside?.(file);
  fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 1));
  return rel(ctx, file);
}

function stateOf(ctx, id) {
  /* B261120-50: before 「请先用 template_start」 (which would only send the assistant round to the library), this project's
     专业版 template is said for what it is */
  const pro = ctx?.root ? proTemplatesOf(ctx.root).find(t => t.id === Number(id)) : undefined;
  if (pro) throw codeError('TEMPLATE_IS_PRO', proTemplateRedirect(pro));
  const file = path.join(knowledgeDir(ctx, id), 'template.json');
  const state = fs.existsSync(file) ? parseJson(fs.readFileSync(file)) : null;
  if (!state?.verified) throw codeError('TEMPLATE_NOT_STARTED', `请先用 template_start 打开模板 ${id}。`);
  return state;
}

/**
 * 用户反馈 B261121-36: in the deep production (the app's host there) an encrypted template's step that the app does not run
 * for it — every one but setup, which has its own way — what to say instead of trying it in the sandbox; null otherwise.
 * @param {any} state @param {string} op
 */
export function protectedStepNotRun(state, op) {
  if (state?.protection !== 'protected' || !hostThere() || op === 'setup' || APP_RUN_OPERATIONS.includes(op)) return null;
  return guidanceText().protectedStepRefused(op, APP_RUN_OPERATIONS);
}

function instanceOf(ctx, id) {
  const state = stateOf(ctx, id);
  if (!state.instance) throw codeError('TEMPLATE_NO_INSTANCE', `模板 ${id} 还没有制作实例，请先 template_new。`);
  // 用户反馈 B261120-36: made once, its temporary folder since cleared — said as such (this route's words, guidance/)
  if (!fs.existsSync(state.instance)) throw codeError('TEMPLATE_NO_INSTANCE', guidanceText().instanceGone(id));
  return { state, instance: fs.realpathSync(state.instance) };
}

/**
 * 用户反馈 B261121-19 / -26（Mac：「MotionGit extension: Output must be inside the permanent instance」「--out required; choose a fresh
 * revision path inside the instance」）: a template's render writes its film inside its instance, a new path each run
 * (605–614's guide: `render <instance/project> --out <instance/video.mp4>`); 阿杜 left --out out, or pointed it into the
 * project (where the film is wanted). Before the step: no --out — a new one in the instance; one in the project or outside
 * the instance — the same name in the instance, and the film delivered there (`deliver`); one already written — a new
 * name beside it. Said back (`note`), so 阿杜 knows where the film went.
 * @param {string[]} args template_run's, before mapArgs @param {string | undefined} deliver @param {string} instance
 * @param {number} [now]
 * @returns {{ args: string[], deliver: string | undefined, note: string | null }}
 */
export function renderOut(args, deliver, instance, now = Date.now()) {
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
  const fresh = (/** @type {string} */ rel) => {
    if (!fs.existsSync(path.resolve(instance, rel))) return rel;
    const ext = path.extname(rel); return `${rel.slice(0, rel.length - ext.length)}-${stamp}${ext}`;
  };
  const out = [...args];
  let at = out.indexOf('--out');
  if (at < 0) { const eq = out.findIndex(a => typeof a === 'string' && a.startsWith('--out=')); if (eq >= 0) { out.splice(eq, 1, '--out', out[eq].slice(6)); at = eq; } }
  if (at < 0 || typeof out[at + 1] !== 'string' || !out[at + 1] || out[at + 1].startsWith('--')) {
    const made = fresh(`renders/render-${stamp}.mp4`);
    if (at < 0) out.push('--out', made); else out.splice(at + 1, out[at + 1] === '' ? 1 : 0, made);
    return { args: out, deliver, note: `render 没有给 --out：模板要求成片写在实例里、每次一个新路径，这次用了实例里的 ${made}，做好后会复制进工程${deliver ? `（${deliver}）` : '（renders/）'}。` };
  }
  const given = out[at + 1];
  const intoProject = given.startsWith('project:');
  const absolute = path.isAbsolute(given);
  const relative = absolute ? path.relative(instance, given) : given;
  const outside = intoProject || (absolute && (!relative || relative.split(path.sep)[0] === '..' || path.isAbsolute(relative)));
  if (outside) {
    const name = path.basename(intoProject ? given.slice(8) : given) || `render-${stamp}.mp4`;
    const made = fresh(`renders/${name}`);
    out[at + 1] = made;
    const wanted = deliver ?? (intoProject ? given.slice(8) : undefined);
    return { args: out, deliver: wanted, note: `--out ${given} 不在模板实例里（模板只把成片写在实例里）：改写在实例里的 ${made}，做好后${wanted ? `复制到工程的 ${wanted}` : '复制进工程的 renders/'}。` };
  }
  // mapArgs reserves absolute paths for the project. Validate absolute instance outputs against their own root first.
  if (absolute) {
    if (given.split(/[\\/]/).includes('..')) throw codeError('TEMPLATE_ARGS_INVALID', `实例内路径不能含 ..：${given}`);
    inside(instance, given);
    const normalized = relative.split(path.sep).join('/');
    out[at + 1] = /^(?:-|project:)/.test(normalized) ? `./${normalized}` : normalized;
  }
  if (fs.existsSync(path.resolve(instance, out[at + 1]))) {
    const made = fresh(out[at + 1]);
    out[at + 1] = made;
    return { args: out, deliver, note: `--out ${given} 已经有了（模板每次要一个新路径）：这次写在 ${made}。` };
  }
  return { args: out, deliver, note: null };
}

/** project:<path> → inside the project; absolute → must be inside the project; anything else → verbatim (the helper resolves it in the instance). */
export function mapArgs(ctx, args) {
  return args.map(arg => {
    if (typeof arg !== 'string') throw codeError('TEMPLATE_ARGS_INVALID', '参数必须是字符串数组。');
    if (arg.startsWith('project:')) { const p = path.resolve(ctx.root, arg.slice(8)); ctx.inside?.(p); return p; }
    if (path.isAbsolute(arg)) { ctx.inside?.(arg); return arg; }
    if (arg.split(/[\\/]/).includes('..')) throw codeError('TEMPLATE_ARGS_INVALID', `实例内路径不能含 ..：${arg}`);
    return arg;
  });
}

function newFiles(dir, since, test, limit = 200) {
  const out = [];
  const walk = (d) => {
    let names; try { names = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (out.length >= limit || e.name === 'node_modules' || e.name === '.venv' || e.name.startsWith('.')) continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile() && test.test(e.name) && fs.statSync(full).mtimeMs >= since) out.push(full);
    }
  };
  walk(dir); return out.sort();
}

/** For a protected template, a directory holding a page (index.html) is template output, not a public record. */
function insidePage(instance, file) {
  for (let d = path.dirname(file); d.startsWith(instance) && d !== instance; d = path.dirname(d)) if (fs.existsSync(path.join(d, 'index.html'))) return true;
  return false;
}

/** A helper-owned temporary workspace (motiongit-instance-*) this project replaced; anything else is left alone. */
export function removeWorkspace(dir) {
  if (typeof dir !== 'string' || !/^motiongit-instance-[A-Za-z0-9]+$/.test(path.basename(dir)) || !fs.existsSync(path.join(dir, 'instance', 'motiongit-source.json'))) return false;
  removeTree(dir);
  return true;
}

function codeError(code, message) { return Object.assign(new Error(`${code}: ${message}`), { code }); }
const text = (value) => typeof value === 'string' ? value : JSON.stringify(value, null, 1);
const versionSchema = { type: 'string', maxLength: 120, description: 'exact installed version when the user or project selected one' };
const idSchema = { type: 'integer', description: 'template id from template_list' };

// ───────────────────────── tools ─────────────────────────

export const tools = [
  {
    name: 'template_list',
    description: 'Installed templates, newest each: id, name, version, layout, mode. mode params-only (protected) and code-editable (open): both take parameters; only an open one whose prepare makes a page can be copied in (template_page). Empty: download on MotionGit, open it once in ADuDir.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'name or id filter' }, version: versionSchema }, additionalProperties: false },
    run: async ({ query, version } = {}, ctx) => {
      const rows = (await listTemplates(ctx, version)).filter(r => !query || String(r.id) === String(query) || `${r.name ?? ''} ${r.slug ?? ''}`.toLowerCase().includes(String(query).toLowerCase()));
      /* B261120-50: in a 专业版 project, what to use is said first (its template is in no list) */
      const pros = ctx?.root ? proTemplatesOf(ctx.root) : [];
      if (pros.length) return { text: [proTemplateRedirect(pros[0]), ...(rows.length ? ['', '（模板库里另外有这些开放模板，和这个工程的专业版模板无关：）', text(rows.map(({ file, depsVersion, ...row }) => row))] : [])].join('\n') };
      /* 用户 11-22 (「使用这个模板编号：996」 → 「模板库里没有找到编号 996」): this list is only what this computer has; a number
         not here yet is got by template_start (B261120-57), so it is said that way, never 「没有找到」 */
      if (!rows.length && query && version === undefined && /^\d{1,6}$/.test(String(query).trim()) && hostThere()) {
        const n = String(query).trim();
        return { text: `这台电脑上还没有下载过 ${n} 号模板（这个列表只列本机已有的，不是 MotionGit 上没有）。先 template_start ${n}：开放模板阿杜会用关联的 MotionGit 账户自动下载，再接着做。如果返回专业版模板限制，按应用的打开流程操作。${openByNumber(n)}` };
      }
      if (!rows.length) return { text: (query || version) ? `没有匹配「${[query, version].filter(Boolean).join(' ')}」的模板。` : hostThere()
        // 用户反馈 B261120-57: the app gets one by its number (template_start does it), never sending the person to MotionGit
        ? '这台电脑上还没有下载过模板。知道模板编号就直接 template_start：阿杜会用关联的 MotionGit 账户自动下载，再接着做；不要让用户去 MotionGit 下载。'
        : '还没有可用的模板：在 MotionGit 下载模板后，用阿杜导演打开一次，就会出现在这里。' };
      return { text: text(rows.map(({ file, depsVersion, ...row }) => row)) };
    },
  },
  {
    name: 'template_start',
    description: 'Open a template (verified); saves its guide, commands and glossary, read-only, to .adudir-motion/templates/<id>/. Do this first.',
    inputSchema: { type: 'object', properties: { id: idSchema, version: versionSchema, why: { type: 'string' } }, required: ['id', 'why'], additionalProperties: false },
    why: true,
    run: async ({ id, version }, ctx) => {
      const row = await packageFor(ctx, id, undefined, version);
      const start = await helperCommand(ctx, row.file, ['start', row.file, '--summary'], { timeoutMs: 120_000 });
      if (start?.verified !== true) throw codeError('TEMPLATE_UNVERIFIED', '模板验签没有通过。');
      const document = await helperCommand(ctx, row.file, ['read', row.file], { timeoutMs: 120_000 });
      const guide = hostThere() ? { ...document, content: desktopProductionGuide(document?.content) } : document;
      const protection = guide?.deliveryIdentity?.protection;
      if (protection !== row.protection) throw codeError('TEMPLATE_UNVERIFIED', '模板保护方式与签名不一致。');
      const files = [writeKnowledge(ctx, id, 'start.json', start), writeKnowledge(ctx, id, 'guide.json', guide)];
      const prior = (() => { try { return parseJson(fs.readFileSync(path.join(knowledgeDir(ctx, id), 'template.json'))); } catch { return null; } })();
      const samePackage = prior?.version === row.version && prior.protection === protection;
      const state = { profile: TEMPLATE_TOOLS_PROFILE, id: row.id, name: row.name, version: row.version, mode: row.mode, protection,
        verified: true, helperVersion: start.assistantGuide?.helperVersion, ...(samePackage ? { instance: prior.instance, workspace: prior.workspace } : {}), startedAt: new Date().toISOString() };
      files.push(writeKnowledge(ctx, id, 'template.json', state));
      return { text: text({ template: { id: row.id, name: row.name, version: row.version, mode: row.mode }, production: templateProductionGuidance(guide?.content), fit: guide?.content?.fit ?? null,
        files, filesNote: 'read-only copies; write_file cannot change them', glossary: guide?.content?.glossary ?? null,
        commands: guide?.content?.commands ?? null, workflowExtension: start.productionEntry?.extension ?? null,
        next: '先用 template_read 读本版本的 guide.json、所选工作流的参数 schema。' + (start.productionEntry?.extension?.workflow
          ? `选用扩展工作流时用 template_contract 读 ${start.productionEntry.extension.workflow} 的控件和必填项。` : '')
          + '按本模板的素材、时长和文案规则对照用户命令，再用 template_new 和 template_run 执行所需步骤。' }) };
    },
  },
  {
    name: 'template_read',
    description: "Read a template's public document.",
    inputSchema: { type: 'object', properties: { id: idSchema, path: { type: 'string', description: 'default guide.json; also params.schema.json, kit.params.schema.json, README.md, catalog.json' } }, required: ['id'], additionalProperties: false },
    run: async ({ id, path: doc }, ctx) => {
      const row = await packageFor(ctx, id, stateOf(ctx, id));
      if (doc && (doc.includes('..') || path.isAbsolute(doc) || /^personal\//.test(doc))) throw codeError('TEMPLATE_ARGS_INVALID', '只能读公开文档。');
      let result;
      try { result = await helperCommand(ctx, row.file, ['read', row.file, ...(doc ? [doc] : [])], { timeoutMs: 120_000 }); }
      catch (error) {
        if (!/PUBLIC_DOCUMENT_UNAVAILABLE/.test(`${error?.code} ${error?.message}`)) throw error;
        // 用户反馈 B261121-26: which documents this package has, as its own program reads them (guidance/, per route)
        throw Object.assign(codeError('PUBLIC_DOCUMENT_UNAVAILABLE', guidanceText().publicDocMissing(doc ?? 'guide.json', await publicDocuments(ctx, row.file, doc ?? 'guide.json'))), { cause: error });
      }
      if (hostThere() && (doc === 'params.schema.json' || doc === 'kit.params.schema.json'))
        return { text: text({ ...result, parameterSummary: templateParameterSummary(result?.content) }) };
      return { text: text(hostThere() && (!doc || doc === 'guide.json') ? { ...result, content: desktopProductionGuide(result?.content) } : result) };
    },
  },
  {
    name: 'template_contract',
    description: "A workflow's contract (commands, required fields, controls). Read before writing params.",
    inputSchema: { type: 'object', properties: { id: idSchema, workflow: { type: 'string' }, controls: { type: 'array', items: { type: 'string' } }, why: { type: 'string' } }, required: ['id', 'workflow', 'why'], additionalProperties: false },
    why: true,
    run: async ({ id, workflow, controls = [] }, ctx) => {
      const state = stateOf(ctx, id);
      if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(workflow)) throw codeError('TEMPLATE_ARGS_INVALID', 'workflow 名称不合法。');
      const row = await packageFor(ctx, id, state);
      let contract;
      try { contract = await helperCommand(ctx, row.file, ['contract', row.file, workflow, ...controls.map(String)], { timeoutMs: 120_000 }); }
      catch (error) {
        const said = `${error?.code} ${error?.message}`;
        if (/CONTROL_UNAVAILABLE/.test(said)) {
          // 用户反馈 B261121-26: the controls this workflow has, from its own contract (guidance/, per route)
          const named = /CONTROL_UNAVAILABLE:\s*([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*)/i.exec(said)?.[1]?.split(/\s*,\s*/) ?? controls.map(String);
          throw Object.assign(codeError('CONTROL_UNAVAILABLE', guidanceText().controlsUnavailable(named, await declaredControls(ctx, row.file, workflow))), { cause: error });
        }
        if (!/WORKFLOW_UNAVAILABLE/.test(said)) throw error;
        // 用户反馈 B261120-36: which workflows there are, as this package's own program takes them (guidance/, per route)
        const declared = await declaredWorkflows(ctx, row.file, workflow);
        throw Object.assign(codeError('WORKFLOW_UNAVAILABLE', guidanceText().workflowUnavailable(workflow, declared)), { cause: error });
      }
      const file = writeKnowledge(ctx, id, `contract-${workflow}.json`, contract);
      return { text: text({ file, contract }) };
    },
  },
  {
    name: 'template_new',
    description: 'Make the production instance (outside the project). fresh: replace it.',
    inputSchema: { type: 'object', properties: { id: idSchema, fresh: { type: 'boolean' }, why: { type: 'string' } }, required: ['id', 'why'], additionalProperties: false },
    why: true,
    run: async ({ id, fresh }, ctx) => {
      const state = stateOf(ctx, id);
      const row = await packageFor(ctx, id, state);
      if (!fresh && state.instance && fs.existsSync(state.instance)) return { text: text({ reused: true, instance: 'ready' }) };
      const made = await helperCommand(ctx, row.file, ['new', row.file], { timeoutMs: 120_000 });
      if (!made?.instanceDirectory) throw codeError('TEMPLATE_COMMAND_FAILED', '没有拿到实例目录。');
      const workspace = made.temporaryWorkspace?.root;
      writeKnowledge(ctx, id, 'template.json', { ...state, instance: made.instanceDirectory, workspace, instanceCreatedAt: new Date().toISOString() });
      if (state.workspace && state.workspace !== workspace) removeWorkspace(state.workspace);
      return { text: text({ created: true, template: made.template, note: '实例在工程外。相对路径在实例内解析；工程里的文件用 project:<相对路径> 传入。' }) };
    },
  },
  {
    name: 'template_run',
    description: "One step of the guide's commands. args after op: instance paths relative, project files project:<path>. preview returns stills; render copies the film to deliver.",
    inputSchema: { type: 'object', properties: {
      id: idSchema, op: { type: 'string', enum: RUN_OPERATIONS }, args: { type: 'array', items: { type: 'string' }, description: 'after op; a new --out name each run' },
      deliver: { type: 'string', description: 'project path for the film' }, why: { type: 'string' },
    }, required: ['id', 'op', 'why'], additionalProperties: false },
    why: true,
    run: async ({ id, op, args = [], deliver }, ctx) => {
      if (!RUN_OPERATIONS.includes(op)) throw codeError('TEMPLATE_ARGS_INVALID', `不支持的操作：${op}`);
      const { state, instance } = instanceOf(ctx, id);
      /* 用户反馈 B261121-19 / -26: render's --out in the instance, a new path each run (renderOut) */
      let outNote = null;
      if (op === 'render') ({ args, deliver, note: outNote } = renderOut(args, deliver, instance));
      const row = await packageFor(ctx, id, state);
      const since = Date.now() - 1000;
      const deps = depsCacheFor(id, row.depsVersion);
      const mapped = mapArgs(ctx, args);
      if (deps && mapped.includes('--cache')) throw codeError('TEMPLATE_ARGS_INVALID', '依赖放在哪由阿杜导演决定，不用传 --cache。');
      const command = (/** @type {string} */ step) => ['run', row.file, '--instance', instance, step, ...mapped, ...(deps ? ['--cache', deps] : [])];
      /* 总指挥 11-16: in the deep production (the app's tool host there, a cache it names) setup is the app's to run, outside */
      if (op === 'setup' && deps && hostThere()) {
        const at = mapped.indexOf('--workflow'), workflow = at >= 0 ? mapped[at + 1] : undefined;
        if (at >= 0 && (typeof workflow !== 'string' || !WORKFLOW_NAME.test(workflow))) throw codeError('TEMPLATE_ARGS_INVALID', '--workflow 只能是模板说明里的工作流名字（小写字母、数字和 -）');
        const done = await setupByApp(ctx, id, row.file, instance, '装模板依赖', workflow);
        return done.ok ? { text: text({ op, result: { ok: true, by: 'app', summary: done.summary } }) } : { isError: true, text: `模板依赖没有装好：${String(done.message ?? '')}` };
      }
      /* 总指挥 11-16 (教程 #621: check-params said API_REQUEST_UNAVAILABLE): a protected template's steps reach MotionGit with
         the person's account; in the deep production (which reaches nothing) the app runs them, outside, with only the
         arguments template-app-run.mjs lets through. Run there once: never again here, so a step is charged once */
      /* 用户反馈 B261121-36: an encrypted template's step the app does not run is never tried in the sandbox (minutes of
         blocked connections, then API_REQUEST_UNAVAILABLE): said at once (this route's words, guidance/) */
      const notRun = protectedStepNotRun(state, op);
      if (notRun) throw codeError('TEMPLATE_STEP_NOT_RUN_BY_APP', notRun);
      const byApp = state.protection === 'protected' && hostThere() && APP_RUN_OPERATIONS.includes(op);
      const checked = byApp ? appRunArgs({ op, args: mapped, instance, project: ctx.root }) : null;
      // An open template stays in its confined process. Only its app-selected runtime paths are added.
      let env = process.env;
      if (!byApp && state.protection === 'open' && hostThere() && APP_RUN_OPERATIONS.includes(op)) {
        const prepared = await askHost('template_setup', { input: { id: Number(id), file: row.file, instance, environmentOnly: true }, why: '准备此模板的应用运行环境' }, ctx);
        if (!prepared.ok) return { isError: true, text: String(prepared.message ?? '应用运行环境未就绪') };
        const runtime = prepared.details?.runtime;
        if (runtime) {
          const entry = runtime.entryPython ?? runtime.python;
          env = { ...env, ADUDIR_HOST: 'director', ...(runtime.python ? { ADUDIR_HOST_PYTHON: runtime.python } : {}),
            ...(runtime.nodeModules ? { ADUDIR_HOST_NODE_MODULES: runtime.nodeModules } : {}),
            ...(entry ? { PATH: [path.dirname(entry), process.env.PATH].filter(Boolean).join(path.delimiter) } : {}) };
        }
      }
      /** what the app says it did to the step's inputs (用户反馈 B261120-04: the sentence evidence it wrote into the parameter file) */
      const appNotes = /** @type {string[]} */ (outNote ? [outNote] : []);
      const step = async (/** @type {string} */ now) => {
        if (!byApp) return helperCommand(ctx, row.file, command(now), { env });
        const done = await askHost('template_run', { input: { id: Number(id), file: row.file, instance, op: now, args: checked }, why: `模板「${now}」这一步` }, ctx);
        if (!done.ok) {
          const said = String(done.message ?? '模板这一步没有做成');
          // an app older than this engine does not run this step yet (B261121-36: capabilities): said so, not its bare list
          if (/阿杜导演只替深度制作运行这些模板步骤/.test(said)) throw codeError('TEMPLATE_STEP_NOT_RUN_BY_APP', guidanceText().appCannotRunStepYet(now));
          throw Object.assign(new Error(said), { code: /^([A-Z][A-Z0-9_]+):/.exec(said)?.[1] ?? 'TEMPLATE_COMMAND_FAILED' });
        }
        if (Array.isArray(done.details?.notes)) for (const note of done.details.notes) if (typeof note === 'string' && note && !appNotes.includes(note)) appNotes.push(note.slice(0, 600));
        return done.details?.result ?? { ok: true };
      };
      /* 用户反馈 B261120-04: an open template's step runs here, in this process; the sentence evidence it may ask for is
         the app's to write all the same (it measured the narration). Asked of the app before the step, for the steps
         that read a parameter file; what the app cannot vouch for stops the step with its words. No app: as before */
      if (!byApp && hostThere() && (op === 'check-params' || op === 'plan')) {
        const bound = await askHost('template_run', { input: { id: Number(id), file: row.file, instance, op, args: mapped, evidenceOnly: true }, why: '核对并绑定口播的句级证据' }, ctx);
        const said = String(bound.message ?? '');
        if (!bound.ok && /^SENTENCE_EVIDENCE_UNMEASURED:/.test(said)) throw Object.assign(new Error(said), { code: 'SENTENCE_EVIDENCE_UNMEASURED' });
        if (bound.ok && Array.isArray(bound.details?.notes)) for (const note of bound.details.notes) if (typeof note === 'string' && note) appNotes.push(note.slice(0, 600));
      }
      /* 用户反馈 W0245: in the deep production the app sets the template's cache up before its first step here, and once more
         when a step says the cache is not set up (then the step runs once more); a setup that fails is said in its words */
      const setUpHere = deps && hostThere() ? deps : null;
      const workflowAsked = (() => { const at = mapped.indexOf('--workflow'), w = at >= 0 ? mapped[at + 1] : undefined; return typeof w === 'string' && WORKFLOW_NAME.test(w) ? w : undefined; })();
      const setUp = async (/** @type {string} */ why) => {
        ctx.progress?.(0, undefined, '正在由阿杜导演准备这套模板的运行环境…');
        const done = await setupByApp(ctx, id, row.file, instance, why, workflowAsked);
        if (done.ok) setUpCaches.add(setUpHere);
        return done;
      };
      if (setUpHere && STEPS_NEEDING_SETUP.includes(op) && !setUpCaches.has(setUpHere)) {
        const done = await setUp('第一次运行这套模板前，先准备它的运行环境');
        if (!done.ok) return { isError: true, text: `模板依赖没有装好：${String(done.message ?? '')}` };
      }
      // 用户 11-19: a setup run here (an assistant's MCP) whose own last check timed out on the first launch: checked once more
      let result = op === 'setup' ? await step(op).catch(error => recheckIncompleteSetup(error, () => step('doctor')))
        : await step(op).catch(async (error) => {
          if (!setUpHere || !CACHE_NOT_SET_UP.test(String(error?.message ?? error))) throw error;
          const done = await setUp('模板说它的运行环境还没准备好，先准备再重试一次');
          if (!done.ok) throw codeError('TEMPLATE_DEPENDENCIES_NOT_READY', `模板依赖没有装好：${String(done.message ?? '')}`);
          return step(op);
        });
      /* a dependency missing (said by doctor): the app installs it, and the same check is made again — not the agent's to judge */
      if (op === 'doctor' && deps && hostThere() && depsMissing(result)) {
        ctx.progress?.(0, undefined, '模板缺少依赖，正在由阿杜导演安装…');
        const done = await setupByApp(ctx, id, row.file, instance, '模板检查发现缺依赖，自动安装');
        if (!done.ok) return { isError: true, text: `模板依赖没有装好：${String(done.message ?? '')}` };
        result = await step('doctor');
      }
      const copied = [];
      if (op === 'preview') {
        const dir = path.join(knowledgeDir(ctx, id), 'previews', new Date().toISOString().replace(/[:.]/g, '-'));
        for (const file of newFiles(instance, since, IMAGE, 60)) {
          if (state.protection === 'protected' && insidePage(instance, file) && !/stills?|preview/i.test(path.relative(instance, file))) continue;
          fs.mkdirSync(dir, { recursive: true });
          const target = path.join(dir, path.relative(instance, file).split(path.sep).join('__'));
          ctx.inside?.(target); fs.copyFileSync(file, target); copied.push(rel(ctx, target));
        }
      }
      if (op === 'render') {
        const outIndex = args.indexOf('--out'), out = outIndex >= 0 ? args[outIndex + 1] : undefined;
        const movie = out && !out.startsWith('project:') ? path.resolve(instance, out) : undefined;
        if (movie && fs.existsSync(movie) && VIDEO.test(movie)) {
          const target = path.resolve(ctx.root, deliver ?? `renders/t${Number(id)}-${new Date().toISOString().replace(/[:.]/g, '-')}${path.extname(movie)}`);
          ctx.inside?.(target); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(movie, target); copied.push(rel(ctx, target));
          /* DECISIONS 41: a template's film in the project: the project is made from a template, for good */
          markProjectOrigin(ctx.root, 'template', 'template-tools');
        }
      }
      const images = op === 'preview' ? copied.filter(p => IMAGE.test(p)).slice(0, 4).map(p => ({ path: p })) : [];
      return { text: text({ op, result, copied, ...(appNotes.length ? { notes: appNotes } : {}) }), images };
    },
  },
  {
    name: 'template_result',
    description: 'Read a JSON/text result in the instance, or set reviewed on review.json/preview.json/preview-review.json.',
    inputSchema: { type: 'object', properties: { id: idSchema, path: { type: 'string', description: 'in the instance, ≤1MB' }, reviewed: { type: 'boolean', description: 'with why' }, why: { type: 'string' } }, required: ['id', 'path'], additionalProperties: false },
    run: async ({ id, path: wanted, reviewed, why }, ctx) => {
      if (reviewed !== undefined && (typeof why !== 'string' || !why.trim())) throw codeError('TEMPLATE_ARGS_INVALID', '标记审阅时要带 why：一句话说明审过了什么。');
      const { state, instance } = instanceOf(ctx, id);
      const file = path.resolve(instance, wanted);
      if (!file.startsWith(instance + path.sep) || !TEXTUAL.test(file)) throw codeError('TEMPLATE_ARGS_INVALID', '只能读实例内的 JSON 或文字结果文件。');
      const real = fs.existsSync(file) ? fs.realpathSync(file) : file;
      if (!real.startsWith(instance + path.sep) || !fs.existsSync(real) || fs.statSync(real).size > MAX_RESULT_FILE) {
        /* 用户反馈 B261121-26: 阿杜 guessed review.json's place again and again (plan/review.json, preview-ready-plan/…):
           the review and preview files the instance has are said with the refusal */
        const there = newFiles(instance, 0, /(^|[\\/])(review|preview|preview-review)\.json$/, 12).map(f => path.relative(instance, f).split(path.sep).join('/'));
        throw codeError('TEMPLATE_RESULT_UNAVAILABLE', `没有这个结果文件，或超过 1MB：${wanted}${there.length ? `。实例里有：${there.join('、')}` : '。实例里还没有 review.json / preview.json：先跑出 plan 或 preview。'}`);
      }
      if (state.protection === 'protected' && insidePage(instance, real)) throw codeError('TEMPLATE_PROTECTED', '专业版模板的页面目录不对助手开放。');
      if (reviewed !== undefined) {
        /* 用户反馈 B261120-07（#896 突破边界）: the native-source family (896–898) reviews its preview in preview-review.json
           (its render refuses with PREVIEW_REVIEW_REQUIRED until that is reviewed); it was refused here as not review.json */
        if (!/(^|[\\/])(review|preview|preview-review)\.json$/.test(real)) throw codeError('TEMPLATE_ARGS_INVALID', '只能标记 review.json、preview.json 或 preview-review.json。');
        const doc = JSON.parse(fs.readFileSync(real, 'utf8'));
        if (!doc || typeof doc !== 'object' || typeof doc.reviewed !== 'boolean') throw codeError('TEMPLATE_ARGS_INVALID', '这个文件没有 reviewed 字段。');
        doc.reviewed = reviewed; fs.writeFileSync(real, JSON.stringify(doc, null, 2));
        return { text: text({ path: wanted, reviewed }) };
      }
      return { text: fs.readFileSync(real, 'utf8') };
    },
  },
  {
    /* 用户反馈 B261120-06 (#624 活力海报竖屏，深度制作: 「当前可用的工程工具无法为这份原文生成模板要求的校验标识」) and B261120-04
       (#910: the agent asked ffmpeg for a file's SHA-256): templates ask an assistant for digests — of the narration text
       (contentEvidence.textSha256), of a file it binds — and in the deep production nothing could take one */
    name: 'template_digest',
    description: "SHA-256 for a template field that asks for one: of a file (instance path, or project:<path>), or of `text` exactly as given (UTF-8, nothing trimmed).",
    inputSchema: { type: 'object', properties: { id: idSchema, path: { type: 'string', description: 'a file; not with text' }, text: { type: 'string', description: 'the exact text; not with path' } }, required: ['id'], additionalProperties: false },
    run: async ({ id, path: wanted, text: given }, ctx) => {
      if ((wanted === undefined) === (given === undefined)) throw codeError('TEMPLATE_ARGS_INVALID', '给 path（一个文件）或 text（原文）其中一个。');
      if (given !== undefined) {
        if (typeof given !== 'string' || !given) throw codeError('TEMPLATE_ARGS_INVALID', 'text 要是非空的原文。');
        const bytes = Buffer.from(given, 'utf8');
        return { text: text({ of: 'text', sha256: crypto.createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, characters: [...given].length }) };
      }
      if (typeof wanted !== 'string' || !wanted || wanted.length > 1024 || /[\0-\x1f]/.test(wanted)) throw codeError('TEMPLATE_ARGS_INVALID', 'path 不合法。');
      const inProject = wanted.startsWith('project:');
      const rel = inProject ? wanted.slice(8) : wanted;
      if (path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) throw codeError('TEMPLATE_ARGS_INVALID', '路径要在模板实例里（相对路径）或工程里（project:<相对路径>），不能含 ..。');
      const { state, instance } = instanceOf(ctx, id);
      const home = inProject ? fs.realpathSync(ctx.root) : instance;
      const file = path.resolve(home, rel);
      const real = fs.existsSync(file) ? fs.realpathSync(file) : null;
      if (!real || !(real === home || real.startsWith(home + path.sep)) || !fs.statSync(real).isFile()) throw codeError('TEMPLATE_RESULT_UNAVAILABLE', `没有这个文件：${wanted}`);
      if (!inProject && state.protection === 'protected' && insidePage(instance, real)) throw codeError('TEMPLATE_PROTECTED', '专业版模板的页面目录不对助手开放。');
      const digest = crypto.createHash('sha256'), handle = fs.openSync(real, 'r'), chunk = Buffer.allocUnsafe(1024 * 1024);
      let bytes = 0;
      try { for (let read; (read = fs.readSync(handle, chunk, 0, chunk.length, null)) > 0;) { digest.update(chunk.subarray(0, read)); bytes += read; } } finally { fs.closeSync(handle); }
      return { text: text({ of: 'file', path: wanted, sha256: digest.digest('hex'), bytes }) };
    },
  },
  {
    name: 'template_retime',
    description: 'Shot lengths (605, 607, 910; others: RETIME_UNSUPPORTED): writes segments to params (undoable), runs check-params (args), returns ranges and result. No segments: ranges only.',
    inputSchema: { type: 'object', properties: {
      id: idSchema, params: { type: 'string', description: 'project:<path>' },
      segments: { type: 'array', description: '[{segment, duration seconds}] within the ranges', items: { type: 'object', required: ['segment', 'duration'] } },
      hold: { type: 'string', enum: ['still', 'breathe'] }, args: { type: 'array', items: { type: 'string' } }, why: { type: 'string' },
    }, required: ['id', 'params', 'args', 'why'], additionalProperties: false },
    why: true,
    run: async ({ id, params, segments = [], hold, args, why }, ctx) => {
      const { instance, state } = instanceOf(ctx, id);
      const row = await packageFor(ctx, id, state);
      if (!params.startsWith('project:')) throw codeError('TEMPLATE_ARGS_INVALID', 'params 要写成 project:<相对路径>。');
      const file = path.resolve(ctx.root, params.slice(8)); ctx.inside?.(file);
      const deps = depsCacheFor(id, row.depsVersion);
      const check = () => helperCommand(ctx, row.file, ['run', row.file, '--instance', instance, 'check-params', ...mapArgs(ctx, args), ...(deps ? ['--cache', deps] : [])], { timeoutMs: 300_000 });
      const before = await check();
      const declared = before?.retime;
      if (!declared || declared.supported === false) throw codeError('RETIME_UNSUPPORTED', `这套模板不支持改镜头时长 — ${HINTS.RETIME_UNSUPPORTED}`);
      if (!segments.length) return { text: text({ retime: declared }) };
      if (segments.some(x => !x || !['string', 'number'].includes(typeof x.segment) || typeof x.duration !== 'number' || !Number.isFinite(x.duration))) throw codeError('TEMPLATE_ARGS_INVALID', 'segments 每项是 {segment, duration}，duration 是秒数。');
      const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
      const kit = Array.isArray(declared.scenes) && declared.scenes.some(s => s && 'control' in s);
      const target = kit ? (doc.timeline ??= {}) : doc;
      target.retime = segments.map(s => ({ segment: s.segment, duration: s.duration }));
      if (hold) target.retimeHold = hold;
      writeFiles(ctx.root, [{ path: rel(ctx, file), text: `${JSON.stringify(doc, null, 2)}\n` }], { why, by: ctx.who, source: ctx.source });
      const after = await check();
      return { text: text({ params: rel(ctx, file), retime: after?.retime, resolved: after?.resolved ?? after?.retime?.resolved ?? null }) };
    },
  },
  {
    name: 'template_page',
    description: "Open templates only: copy prepare's page (index.html) into the project to edit as code.",
    inputSchema: { type: 'object', properties: { id: idSchema, prepared: { type: 'string', description: "prepare's --out in the instance" }, target: { type: 'string', description: 'project folder' }, why: { type: 'string' } }, required: ['id', 'prepared', 'why'], additionalProperties: false },
    why: true,
    run: async ({ id, prepared, target }, ctx) => {
      const { state, instance } = instanceOf(ctx, id);
      if (state.protection !== 'open') throw codeError('TEMPLATE_PROTECTED', '这是专业版模板：可以改参数，页面不会拷进工程。');
      let source;
      try { source = fs.realpathSync(path.resolve(instance, prepared)); }
      catch (error) {
        // 用户反馈 B261120-36: 「ENOENT … instance\timeline-demo」 — the page asked for before prepare made it
        if (!['ENOENT', 'ENOTDIR'].includes(/** @type {any} */ (error)?.code)) throw error;
        throw codeError('TEMPLATE_PAGE_NOT_MADE', guidanceText().templatePageMissing(prepared, preparedPages(instance)));
      }
      if (!source.startsWith(instance + path.sep)) throw codeError('TEMPLATE_ARGS_INVALID', 'prepared 必须是实例内的目录。');
      if (!fs.existsSync(path.join(source, 'index.html'))) throw codeError('TEMPLATE_NO_PAGE', '这套模板准备阶段不产出页面（页面在出片时由模板核心合成）：可以改参数，模板核心不拷进工程。');
      const dest = path.resolve(ctx.root, target ?? `pages/template-${Number(id)}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
      ctx.inside?.(dest);
      if (fs.existsSync(dest)) throw codeError('TEMPLATE_ARGS_INVALID', '目标目录已存在。');
      markProjectOrigin(ctx.root, 'template', 'template-tools');
      fs.cpSync(source, dest, { recursive: true, errorOnExist: true, force: false, filter: s => !fs.lstatSync(s).isSymbolicLink() && !/(^|[\\/])(node_modules|\.venv)([\\/]|$)/.test(s) });
      return { text: text({ page: rel(ctx, path.join(dest, 'index.html')), note: '之后用 write_file / edit_file 改这页的代码（会记进剪辑动态）；改完用 look 检查画面，用 render 出片；说明改了什么。' }) };
    },
  },
];
