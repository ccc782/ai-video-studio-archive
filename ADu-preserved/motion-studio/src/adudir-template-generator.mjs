// @ts-check
/**
 * A generator template (C19 §10 3b, 83 / c5 11-12): a template that is many pages and a generator, not one page with
 * parameters. September (the first, a VLOG) is one: the footage is analysed on the person's computer (only a JSON of
 * numbers and words leaves it), the generator plans the film from the parameters and that analysis and writes the
 * film's pages, and the computer then fetches the media the pages name (media-jobs.json).
 *
 * `template/` of such a template (the contract the author keeps and MotionGit's generator runs):
 * - motion.json runtime { profile: "adudir.generator/1", entry: "generator/main.py" | "generator/main.mjs",
 *   language: "python" | "node", languageVersion, requires: ["numpy>=2", …] },
 *   workflow { analysisSchema: "schemas/analysis.schema.json", analyzer: "adudir.footage-analysis/1" }
 * - guide.json commands.plan / commands.prepare in the form MotionGit's templateStep() runs:
 *   "adu-motion run <id> --instance <instance> plan --params <params.json> --analysis <analysis.json> --out <plan>"
 *   "adu-motion run <id> --instance <instance> prepare --plan <plan> --out <project>"
 * - presets/demo.json (parameters), presets/demo-analysis.json (a small analysis), schemas/analysis.schema.json
 *   (every array, string and number bounded: the analysis is what a client sends, MotionGit runs the generator on it).
 * - generator/**, pages/**, music/** (only music the template may give away: each file named in LICENSES.md), sfx/**.
 *
 * What is checked here, before a package is made (the single-page checks of adudir-template-author.mjs are not changed):
 * the entry and its language; the two commands and that they parse as MotionGit parses them; the analysis schema and
 * that it is bounded; the demo inputs (and the demo analysis against the schema); every sound or video file named in
 * LICENSES.md; nothing that names a place outside template/; and — when this computer can run the generator — that two
 * runs on the demo inputs give the same files, byte for byte (a generator must be deterministic: parameters and analysis
 * in, the film's pages out).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, extname, join, posix, resolve } from 'node:path';
import { appNode } from '../desktop/node-runtime.mjs';
import { removeTree } from './remove-tree.mjs';

export const GENERATOR_PROFILE = 'adudir.generator/1';
export const ANALYZER = 'adudir.footage-analysis/1';
export const DEMO_ANALYSIS = 'presets/demo-analysis.json';
const STEP_TIMEOUT_MS = 120_000;
const AUDIO = /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|aiff?|caf)$/i;
const VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i;
const TEXT = /\.(py|mjs|cjs|js|ts|html?|css|json|svg)$/i;      // code and data (a README may name a place as prose)
const OUTSIDE = /(?:^|[\s"'`(=])(?:\/Users\/|\/Volumes\/|\/home\/|\/private\/|\/tmp\/|~\/|[A-Za-z]:\\)/;

/** @typedef {import('./adudir-template-author.mjs').Problem} Problem */
const isObject = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Whether a manifest is a generator template's. @param {any} manifest */
export const isGenerator = (manifest) => isObject(manifest) && manifest.runtime?.profile === GENERATOR_PROFILE;

/** @param {string} dir @param {string} rel */
function json(dir, rel) {
  try { return { value: JSON.parse(readFileSync(join(dir, rel), 'utf8')), problem: null }; }
  catch (e) { return { value: undefined, problem: existsSync(join(dir, rel)) ? `${rel} 不是严格 JSON：${/** @type {Error} */ (e).message}` : null }; }
}
const safeRel = (/** @type {unknown} */ p) => typeof p === 'string' && p.length > 0 && p.length <= 240 && !p.startsWith('/') && !/[\\:\x00-\x1f]/.test(p)
  && !p.split('/').some((x) => !x || x === '.' || x === '..');

/* ── the commands, parsed as MotionGit parses them (apps/web/src/lib/app-templates/generator.ts templateStep) ── */

/** @param {string} command */
function words(command) {
  /** @type {string[]} */ const out = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m;
  while ((m = re.exec(command))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

/**
 * "… run <package> --instance X <op> args…" → the op and its arguments with the placeholders put in, or null when MotionGit
 * would refuse it. The same rules as MotionGit's templateStep (kept beside it: change both).
 * @param {unknown} command @param {'plan' | 'prepare'} op
 * @param {{ instance: string, params: string, inputs: string, plan: string, project: string, analysis?: string }} names
 * @returns {string[] | null}
 */
export function templateStep(command, op, names) {
  if (typeof command !== 'string' || command.length > 2000) return null;
  const w = words(command), runAt = w.indexOf('run');
  if (runAt < 0) return null;
  const rest = w.slice(runAt + 2), opAt = rest.indexOf(op);
  if (opAt < 0) return null;
  /** @type {Record<string, string>} */
  const placeholders = { '<params.json>': names.params, '<params>': names.params, '<inputs>': names.inputs, '<instance/plan>': names.plan, '<plan>': names.plan,
    '<instance/project>': names.project, '<project>': names.project, '<instance>': names.instance, ...(names.analysis ? { '<analysis.json>': names.analysis, '<analysis>': names.analysis } : {}) };
  const args = rest.slice(opAt + 1), mapped = [op];
  for (let i = 0; i < args.length; i++) {
    const a = args[i], prev = args[i - 1];
    if (a === '--instance') { i++; continue; }
    if (prev === '--params') mapped.push(names.params);
    else if (prev === '--analysis' && names.analysis) mapped.push(names.analysis);
    else if (prev === '--inputs') mapped.push(a.startsWith('@') ? a : names.inputs);
    else if (/^<[^>]+>$/.test(a)) { if (!placeholders[a]) return null; mapped.push(placeholders[a]); }
    else if (a === 'INSTANCE' || a.startsWith('/') || /^[A-Za-z]:[\\/]/.test(a) || a.split(/[\\/]/).includes('..')) return null;
    else mapped.push(a);
  }
  return mapped;
}

/* ── the analysis schema: bounded, and a small validator for the demo analysis ── */

/**
 * Where a schema lets a client send without limit: an array without maxItems, a string without maxLength (or an enum /
 * a pattern anchored with a bounded repeat), a number without minimum and maximum, an object that takes any other key.
 * @param {any} schema @param {string} [at]
 * @returns {string[]}
 */
export function unbounded(schema, at = '#') {
  if (!isObject(schema)) return [`${at} 不是对象`];
  /** @type {string[]} */ const out = [];
  if (Array.isArray(schema.anyOf) || Array.isArray(schema.oneOf)) for (const [i, s] of (schema.anyOf ?? schema.oneOf).entries()) out.push(...unbounded(s, `${at}/${schema.anyOf ? 'anyOf' : 'oneOf'}/${i}`));
  if (schema.$ref !== undefined) out.push(`${at} 用了 $ref：分析结构要写成一份，不引用别处`);
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  if (!types.length && !schema.anyOf && !schema.oneOf && schema.enum === undefined && schema.const === undefined) out.push(`${at} 没有写 type`);
  for (const t of types) {
    if (t === 'array') {
      if (!Number.isSafeInteger(schema.maxItems)) out.push(`${at} 是数组，没有 maxItems`);
      if (schema.items === undefined || Array.isArray(schema.items)) out.push(`${at} 的 items 要是一个结构`);
      else out.push(...unbounded(schema.items, `${at}/items`));
    } else if (t === 'string') {
      if (!Number.isSafeInteger(schema.maxLength) && !Array.isArray(schema.enum) && schema.const === undefined) out.push(`${at} 是文字，没有 maxLength`);
    } else if (t === 'number' || t === 'integer') {
      if (typeof schema.minimum !== 'number' || typeof schema.maximum !== 'number') out.push(`${at} 是数字，没有同时写 minimum 和 maximum`);
    } else if (t === 'object') {
      if (schema.additionalProperties !== false) out.push(`${at} 是对象，要写 additionalProperties: false`);
      for (const [k, s] of Object.entries(isObject(schema.properties) ? schema.properties : {})) out.push(...unbounded(s, `${at}/properties/${k}`));
    } else if (!['boolean', 'null'].includes(t)) out.push(`${at} 的 type ${t} 不认识`);
  }
  return out;
}

/**
 * The demo analysis against the schema: the parts of JSON Schema a bounded analysis uses (type, enum, const, properties,
 * required, additionalProperties false, items, min/maxItems, min/maxLength, pattern, minimum/maximum, anyOf/oneOf).
 * @param {any} schema @param {unknown} value @param {string} [at]
 * @returns {string[]}
 */
export function validate(schema, value, at = '') {
  if (!isObject(schema)) return [];
  if (Array.isArray(schema.anyOf) || Array.isArray(schema.oneOf)) {
    const options = schema.anyOf ?? schema.oneOf;
    if (!options.some((/** @type {any} */ s) => !validate(s, value, at).length)) return [`${at || '/'} 不符合任何一种写法`];
  }
  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(value)) return [`${at || '/'} 应为 ${JSON.stringify(schema.const)}`];
  if (Array.isArray(schema.enum) && !schema.enum.some((/** @type {unknown} */ e) => JSON.stringify(e) === JSON.stringify(value))) return [`${at || '/'} 不在可选值里`];
  const types = Array.isArray(schema.type) ? schema.type : schema.type ? [schema.type] : [];
  const kind = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const fits = (/** @type {string} */ t) => t === kind || (t === 'integer' && Number.isInteger(value)) || (t === 'number' && kind === 'number');
  if (types.length && !types.some(fits)) return [`${at || '/'} 应为 ${types.join(' / ')}`];
  /** @type {string[]} */ const out = [];
  if (kind === 'number') {
    const n = /** @type {number} */ (value);
    if (!Number.isFinite(n)) out.push(`${at} 不是有限数字`);
    if (typeof schema.minimum === 'number' && n < schema.minimum) out.push(`${at} 小于 ${schema.minimum}`);
    if (typeof schema.maximum === 'number' && n > schema.maximum) out.push(`${at} 大于 ${schema.maximum}`);
  } else if (kind === 'string') {
    const s = /** @type {string} */ (value);
    if (Number.isSafeInteger(schema.maxLength) && [...s].length > schema.maxLength) out.push(`${at} 超过 ${schema.maxLength} 字`);
    if (Number.isSafeInteger(schema.minLength) && [...s].length < schema.minLength) out.push(`${at} 少于 ${schema.minLength} 字`);
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern, 'u').test(s)) out.push(`${at} 格式不对`);
  } else if (kind === 'array') {
    const a = /** @type {unknown[]} */ (value);
    if (Number.isSafeInteger(schema.maxItems) && a.length > schema.maxItems) out.push(`${at} 超过 ${schema.maxItems} 项`);
    if (Number.isSafeInteger(schema.minItems) && a.length < schema.minItems) out.push(`${at} 少于 ${schema.minItems} 项`);
    if (isObject(schema.items)) for (const [i, x] of a.entries()) { out.push(...validate(schema.items, x, `${at}/${i}`)); if (out.length > 20) break; }
  } else if (kind === 'object') {
    const o = /** @type {Record<string, unknown>} */ (value), props = isObject(schema.properties) ? schema.properties : {};
    for (const r of Array.isArray(schema.required) ? schema.required : []) if (!(r in o)) out.push(`${at}/${r} 缺少`);
    for (const [k, v] of Object.entries(o)) {
      if (k in props) out.push(...validate(props[k], v, `${at}/${k}`));
      else if (schema.additionalProperties === false) out.push(`${at}/${k} 没有在结构里声明`);
      else if (isObject(schema.additionalProperties)) out.push(...validate(schema.additionalProperties, v, `${at}/${k}`));
      if (out.length > 20) break;
    }
  }
  return out;
}

/* ── the files ── */

/** Every regular file under dir (no links, hidden files or caches), as template-relative paths. @param {string} dir */
function filesOf(dir) {
  /** @type {string[]} */ const out = [];
  const walk = (/** @type {string} */ rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith('.') || e.isSymbolicLink() || e.name === '__pycache__' || e.name === 'node_modules') continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(child); else if (e.isFile()) out.push(child);
      if (out.length > 5000) return;
    }
  };
  walk('');
  return out;
}

/** What LICENSES.md says is not given away with the template: a section whose heading says so, or a line that does. */
const WITHHELD = /不随模板分发|不随模板发布|不进模板/;

/**
 * Sound and video files in template/ that LICENSES.md says are not given away with it (c5 11-12: a person's own
 * copyrighted song kept out of every package): named — by file name or path — in a section whose heading says
 * 「不随模板分发」, or on a line that says it. Naming a file there is never leave to pack it, whatever else names it.
 * @param {string} dir template/ @returns {Problem[]}
 */
export function withheldMedia(dir) {
  const sources = ['LICENSES.md', ...(existsSync(join(dir, 'licenses')) ? readdirSync(join(dir, 'licenses')).filter((f) => /\.md$/i.test(f)).map((f) => `licenses/${f}`) : [])];
  /** @type {string[]} */ const said = [];
  for (const f of sources) {
    let text; try { text = readFileSync(join(dir, f), 'utf8'); } catch { continue; }
    let within = 0; // the heading level of the withheld section the line is in (0: none)
    for (const line of text.split(/\r?\n/)) {
      const heading = /^(#{1,6})\s/.exec(line);
      if (heading) within = WITHHELD.test(line) ? heading[1].length : within && heading[1].length > within ? within : 0;
      if (within || WITHHELD.test(line)) said.push(line);
    }
  }
  if (!said.length) return [];
  const text = said.join('\n');
  return filesOf(dir).filter((f) => (AUDIO.test(f) || VIDEO.test(f)) && (text.includes(f) || text.includes(posix.basename(f))))
    .map((f) => ({ level: /** @type {const} */ ('error'), code: 'template.media-withheld', message: `${f} 在 LICENSES.md 里写着不随模板分发（用户自己的配乐或素材）：从 template/ 里拿掉再打包`, path: f }));
}

/** Relative references of a page or style sheet (src, href, url(), import … from). @param {string} text */
function references(text) {
  /** @type {string[]} */ const out = [];
  for (const re of [/\b(?:src|href)\s*=\s*["']([^"'#?]+)/gi, /url\(\s*["']?([^"')#?]+)/gi, /\bimport\s*(?:[^'"]*?\bfrom\s*)?["']([^"']+)["']/g, /@import\s+(?:url\()?["']([^"']+)["']/g]) {
    let m; while ((m = re.exec(text))) out.push(m[1].trim());
  }
  return out.filter((r) => r && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#|data:)/i.test(r));
}

/**
 * What only a generator template needs (adudir-template-author.mjs sourceProblems calls this for one, in place of its
 * single-page entry and parameter checks). Read only; fast — the runs are generatorRuns().
 * @param {string} dir the project's template/ @param {any} manifest
 * @returns {Problem[]}
 */
export function generatorProblems(dir, manifest) {
  /** @type {Problem[]} */ const out = [];
  const add = (/** @type {Problem['level']} */ level, /** @type {string} */ code, /** @type {string} */ message, /** @type {string} */ path) => out.push({ level, code, message, path });
  const rt = manifest.runtime ?? {};
  const entry = rt.entry, language = rt.language;
  if (!['python', 'node'].includes(language)) add('error', 'generator.language', 'runtime.language 要写 python 或 node', 'motion.json');
  if (!safeRel(entry) || !/^generator\//.test(entry)) add('error', 'generator.entry', 'runtime.entry 要写成 generator/ 里的入口文件，如 generator/main.py', 'motion.json');
  else if (!existsSync(join(dir, entry))) add('error', 'generator.entry-missing', `生成器入口不存在：${entry}`, 'motion.json');
  else if ((language === 'python' && extname(entry) !== '.py') || (language === 'node' && !['.mjs', '.js'].includes(extname(entry))))
    add('error', 'generator.entry-language', `入口 ${entry} 和 runtime.language（${language}）对不上`, 'motion.json');
  if (typeof rt.languageVersion !== 'string' || !/^[<>=~^ 0-9.,|*x]+$/.test(rt.languageVersion)) add('error', 'generator.language-version', 'runtime.languageVersion 要写运行时版本，如 ">=3.12"', 'motion.json');
  if (rt.requires !== undefined && (!Array.isArray(rt.requires) || rt.requires.some((/** @type {unknown} */ r) => typeof r !== 'string' || !/^[A-Za-z0-9_.-]+(?:\s*[<>=!~]=?\s*[0-9A-Za-z.*]+)?$/.test(r)) || rt.requires.length > 16))
    add('error', 'generator.requires', 'runtime.requires 要是依赖名单（最多 16 个），如 ["numpy>=2"]', 'motion.json');

  /* the commands MotionGit runs */
  const guidePath = typeof manifest.ai?.guide === 'string' ? manifest.ai.guide : 'guide.json';
  const g = json(dir, guidePath);
  const commands = isObject(g.value?.commands) ? g.value.commands : {};
  const names = { instance: 'I', params: 'P', inputs: 'IN', plan: 'PL', project: 'PR', analysis: 'A' };
  for (const op of /** @type {const} */ (['plan', 'prepare'])) {
    const cmd = commands[op];
    if (typeof cmd !== 'string') { add('error', 'generator.command', `guide.json 缺少 commands.${op}`, guidePath); continue; }
    const args = templateStep(cmd, op, names);
    if (!args) { add('error', 'generator.command', `commands.${op} 的写法 MotionGit 运行不了（要像 "adu-motion run <id> --instance <instance> ${op} …"，只用 <params.json> <analysis.json> <plan> <project> 这类占位）`, guidePath); continue; }
    const need = op === 'plan' ? [['--params', 'P'], ['--analysis', 'A'], ['--out', 'PL']] : [['--plan', 'PL'], ['--out', 'PR']];
    for (const [flag, value] of need) {
      const i = args.indexOf(flag);
      if (i < 0 || args[i + 1] !== value) add('error', 'generator.command', `commands.${op} 要有 ${flag} ${({ P: '<params.json>', A: '<analysis.json>', PL: '<plan>', PR: '<project>' })[value]}`, guidePath);
    }
  }

  /* the analysis a client sends */
  const schemaPath = manifest.workflow?.analysisSchema;
  if (manifest.workflow?.analyzer !== undefined && typeof manifest.workflow.analyzer !== 'string') add('error', 'generator.analyzer', 'workflow.analyzer 要写分析器的名字，如 adudir.footage-analysis/1', 'motion.json');
  let schema;
  if (!safeRel(schemaPath)) add('error', 'generator.analysis-schema', '生成器模板要声明分析清单的结构：workflow.analysisSchema（如 schemas/analysis.schema.json）', 'motion.json');
  else {
    const s = json(dir, schemaPath);
    if (s.problem) add('error', 'generator.analysis-schema', s.problem, schemaPath);
    else if (s.value === undefined) add('error', 'generator.analysis-schema', `分析清单的结构不存在：${schemaPath}`, schemaPath);
    else {
      schema = s.value;
      const loose = unbounded(schema);
      if (loose.length) add('error', 'generator.analysis-unbounded', `分析清单的结构没有上限（MotionGit 会拒绝）：${loose.slice(0, 6).join('；')}${loose.length > 6 ? `；还有 ${loose.length - 6} 处` : ''}`, schemaPath);
    }
  }
  const a = json(dir, DEMO_ANALYSIS);
  if (a.problem) add('error', 'generator.demo-analysis', a.problem, DEMO_ANALYSIS);
  else if (a.value === undefined) add('error', 'generator.demo-analysis', `缺少演示用的分析清单 ${DEMO_ANALYSIS}（检查时用它跑一遍生成器）`, DEMO_ANALYSIS);
  else if (schema) {
    const bad = validate(schema, a.value);
    if (bad.length) add('error', 'generator.demo-analysis', `演示分析清单不符合结构：${bad.slice(0, 5).join('；')}`, DEMO_ANALYSIS);
  }

  /* what the files may hold and name */
  const files = filesOf(dir);
  const licenses = ['LICENSES.md', ...files.filter((f) => /^licenses\//.test(f))].filter((f) => existsSync(join(dir, f))).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  for (const f of files) {
    if (/^previews\//.test(f)) continue;
    if (AUDIO.test(f) || VIDEO.test(f)) {
      const base = posix.basename(f);
      if (!licenses.includes(base)) add('error', 'generator.media-license', `${f} 没有写进 LICENSES.md：模板只能带可以分发的声音和视频（写明来源和许可），用户自己的配乐不进模板`, f);
    }
  }
  for (const f of files.filter((x) => TEXT.test(x))) {
    let text; try { const info = lstatSync(join(dir, f)); if (info.size > 4 * 1024 * 1024) continue; text = readFileSync(join(dir, f), 'utf8'); } catch { continue; }
    const hit = OUTSIDE.exec(text);
    if (hit) add('error', 'generator.outside-path', `${f} 写了本机的路径（${hit[0].trim().slice(0, 24)}…）：模板只能用自己目录里的文件`, f);
    if (/\.(html?|css)$/i.test(f)) {
      for (const r of references(text)) {
        const target = posix.normalize(posix.join(posix.dirname(f), r));
        if (target.startsWith('../') || target === '..') add('error', 'generator.outside-ref', `${f} 引用了模板外面的 ${r}`, f);
      }
    }
  }
  if (!existsSync(join(dir, 'LICENSES.md')) && files.some((f) => AUDIO.test(f))) add('error', 'generator.licenses', '模板带了声音文件，要有 LICENSES.md 写明每个文件的来源和许可', 'LICENSES.md');
  return out;
}

/* ── running the generator: twice, on the demo inputs, the outputs compared ── */

/** @param {string} cmd @param {string[]} args @param {{ cwd: string, env: NodeJS.ProcessEnv, timeout?: number }} o */
function run(cmd, args, o) {
  return new Promise((ok) => {
    /** @type {Buffer[]} */ const err = [];
    const child = spawn(cmd, args, { cwd: o.cwd, env: o.env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true, detached: process.platform !== 'win32' });
    child.stderr.on('data', (b) => { if (err.reduce((n, x) => n + x.length, 0) < 64 * 1024) err.push(b); });
    const kill = () => { try { if (child.pid && process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch { /* gone */ } };
    const timer = setTimeout(() => { kill(); ok({ code: -1, stderr: '超时' }); }, o.timeout ?? STEP_TIMEOUT_MS);
    child.on('error', (e) => { clearTimeout(timer); ok({ code: -2, stderr: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); ok({ code: code ?? -1, stderr: Buffer.concat(err).toString('utf8') }); });
  });
}

/** Which program runs the generator here, or why none. @param {any} manifest */
async function interpreter(manifest) {
  const rt = manifest.runtime ?? {};
  // adudir-23 11-12: the app's own Node (in the Electron main process: the toolchain's in a packaged app, never Electron itself)
  if (rt.language === 'node') { const node = appNode(); return { cmd: node.command, pre: [], env: node.env }; }
  if (rt.language !== 'python') return { problem: 'runtime.language 不是 python 或 node' };
  const windows = process.platform === 'win32';
  const names = windows ? ['python3.exe', 'python.exe'] : ['python3'];
  const pathCandidates = (process.env.PATH ?? '').split(delimiter).filter(Boolean).flatMap(dir => names.map(name => join(dir, name)));
  const candidates = [process.env.ADUDIR_TEMPLATE_PYTHON, ...pathCandidates].filter(x => x && existsSync(x));
  // Generator inputs are UTF-8 JSON. On Windows, -E also ignores PYTHONUTF8, so pass the mode on the command line.
  const pre = windows ? ['-B', '-E', '-s', '-X', 'utf8'] : ['-B', '-E', '-s'];
  const modules = (Array.isArray(rt.requires) ? rt.requires : []).map((/** @type {string} */ r) => r.split(/[<>=!~ ]/)[0].replace(/-/g, '_').toLowerCase()).filter((m) => /^[a-z_][a-z0-9_]*$/.test(m));
  for (const cmd of /** @type {string[]} */ (candidates)) {
    const probe = await run(cmd, [...pre, '-c', `import sys\nassert sys.version_info >= (3, 10)\n${modules.map((m) => `import ${m}`).join('\n')}`], { cwd: tmpdir(), env: plainEnv(tmpdir()), timeout: 20_000 });
    if (probe.code === 0) return { cmd, pre, env: {} };
  }
  return { problem: `这台电脑上没有能运行生成器的 Python 3${modules.length ? `（需要 ${modules.join('、')}）` : ''}` };
}

/** An environment with nothing of the person's (no keys, no proxies), its home and temp inside the run. @param {string} home */
function plainEnv(home) {
  return { PATH: process.env.PATH ?? '', HOME: home, TMPDIR: home, TEMP: home, TMP: home, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', PYTHONHASHSEED: '0', TZ: 'UTC',
    ...(process.platform === 'win32' ? { SYSTEMROOT: process.env.SYSTEMROOT ?? '' } : {}) };
}

/** Every file under dir with its digest, in order. @param {string} dir */
function digestOf(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (/** @type {string} */ rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(child);
      else out.push({ path: child, sha256: e.isFile() ? createHash('sha256').update(readFileSync(join(dir, child))).digest('hex') : `(${e.isSymbolicLink() ? 'link' : 'other'})` });
    }
  };
  walk('');
  return out;
}

/** One run of plan then prepare on the demo inputs, in a fresh folder. @param {string} dir @param {any} manifest @param {any} guide @param {{ cmd: string, pre: string[], env: Record<string, string> }} it */
async function once(dir, manifest, guide, it) {
  const root = mkdtempSync(join(tmpdir(), 'adudir-generator-run-'));
  try {
    const instance = join(root, 'instance'), home = join(root, 'home');
    mkdirSync(instance); mkdirSync(home); mkdirSync(join(instance, 'inputs'));
    const names = { instance, params: join(instance, 'params.json'), analysis: join(instance, 'analysis.json'), inputs: join(instance, 'inputs'), plan: join(instance, 'plan'), project: join(instance, 'project') };
    const params = json(dir, typeof manifest.parameters?.defaultPreset === 'string' ? manifest.parameters.defaultPreset : 'presets/demo.json').value ?? {};
    writeFileSync(names.params, JSON.stringify(params));
    writeFileSync(names.analysis, JSON.stringify(json(dir, DEMO_ANALYSIS).value ?? {}));
    const entry = resolve(dir, manifest.runtime.entry);
    for (const op of /** @type {const} */ (['plan', 'prepare'])) {
      const args = templateStep(guide.commands[op], op, names);
      if (!args) return { error: `commands.${op} 运行不了` };
      const r = await run(it.cmd, [...it.pre, entry, ...args], { cwd: instance, env: { ...plainEnv(home), ...it.env } });
      if (r.code !== 0) return { error: `生成器的 ${op} 没有跑通（${r.code === -1 ? '超过两分钟' : `退出码 ${r.code}`}）：${String(r.stderr).trim().split('\n').slice(-4).join(' ').slice(0, 400)}` };
    }
    const plan = digestOf(names.plan), project = digestOf(names.project);
    if (!project.length) return { error: 'prepare 没有写出任何文件（要写到 --out <project>）' };
    return { files: [...plan.map((f) => ({ ...f, path: `plan/${f.path}` })), ...project.map((f) => ({ ...f, path: `project/${f.path}` }))] };
  } finally { removeTree(root); }
}

/** The last runs, by the template's files: a save right after a check does not run the generator again. */
const memo = new Map();

/**
 * Run the generator twice on presets/demo.json and presets/demo-analysis.json and compare what it wrote. Problems:
 * an error when a run fails or the two differ; a warning when this computer cannot run it (MotionGit runs it again).
 * @param {string} dir the project's template/ @param {any} manifest
 * @returns {Promise<Problem[]>}
 */
export async function generatorRuns(dir, manifest) {
  const guidePath = typeof manifest.ai?.guide === 'string' ? manifest.ai.guide : 'guide.json';
  const guide = json(dir, guidePath).value;
  if (!isObject(guide?.commands) || !safeRel(manifest.runtime?.entry) || !existsSync(join(dir, manifest.runtime.entry))) return [];
  const key = createHash('sha256').update(JSON.stringify(filesOf(dir).map((f) => { const s = lstatSync(join(dir, f)); return [f, s.size, s.mtimeMs]; }))).digest('hex');
  if (memo.has(key)) return memo.get(key);
  const it = await interpreter(manifest);
  /** @type {Problem[]} */ let out;
  if ('problem' in it) out = [{ level: 'warn', code: 'generator.unverified', message: `${it.problem}，没有在本机验证生成器能跑、每次结果一样（MotionGit 收到后会再跑）`, path: manifest.runtime.entry }];
  else {
    const a = await once(dir, manifest, guide, it);
    if ('error' in a) out = [{ level: 'error', code: 'generator.run', message: /** @type {string} */ (a.error), path: manifest.runtime.entry }];
    else {
      const b = await once(dir, manifest, guide, it);
      if ('error' in b) out = [{ level: 'error', code: 'generator.run', message: /** @type {string} */ (b.error), path: manifest.runtime.entry }];
      else {
        const fa = /** @type {{ path: string, sha256: string }[]} */ (a.files), fb = /** @type {{ path: string, sha256: string }[]} */ (b.files);
        const differ = fa.length !== fb.length ? (fa.find((f, i) => fb[i]?.path !== f.path) ?? fb.find((f, i) => fa[i]?.path !== f.path))?.path ?? '文件数' : fa.find((f, i) => f.sha256 !== fb[i].sha256 || f.path !== fb[i].path)?.path;
        out = differ ? [{ level: 'error', code: 'generator.nondeterministic', message: `同样的参数和分析清单跑两次，结果不一样（${differ}）：生成器不能用随机数、当前时间或文件顺序之外的东西`, path: manifest.runtime.entry }]
          : [{ level: 'info', code: 'generator.deterministic', message: `生成器在本机跑了两遍演示输入，${fa.length} 个文件完全一样`, path: manifest.runtime.entry }];
      }
    }
  }
  memo.set(key, out);
  if (memo.size > 16) memo.delete(memo.keys().next().value);
  return out;
}
