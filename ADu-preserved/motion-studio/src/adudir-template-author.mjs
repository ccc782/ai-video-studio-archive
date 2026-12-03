// @ts-check
/**
 * ADuDir C17 §1 (motiongit-com-c5, 11-11): a project's own template source, `template/` beside composition.html, and the
 * author package (`.motion`) made from it. One module for the three that use it: the deep production's tools
 * (adudir-mcp/tools-template-author.mjs), the desktop's 「保存为模板」/「上传到 MotionGit」 (electron), and the command
 * `adu-motion template pack|check|publish`.
 *
 * - The package is `template/` zipped by MotionGit's own packer (buildPackage: sorted, fixed times, integrity.json) and
 *   checked by MotionGit's own checker (inspectPackage), bundled here (motiongit-motion-spec.mjs): what passes here passes
 *   MotionGit's upload check, and nothing here is a second set of rules for the package itself. A few checks of the
 *   source the package cannot see come first (the entry, the demo values against the parameters).
 * - Distribution is open this round (C17 §1): no protection, no signature.
 * - What the desktop's template import adds to an opened template's page (its film shim) never goes into a package.
 * - Read only: nothing here writes into `template/` (the tools that write keep it as a step of the person's activity).
 */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { ACCEPTED_AUTHORING, FORMAT_ID, PERSONAL_KEY_FILE, buildPackage, inspectPackage, isForbidden, pathProblem } from './motiongit-motion-spec.mjs';
import { generatorProblems, generatorRuns, isGenerator, withheldMedia } from './adudir-template-generator.mjs';
import { FROM_TEMPLATE_MESSAGE, projectOrigin } from './adudir-project-origin.mjs';
import { isClosedProject } from './adudir-sealed.mjs';
import { removeTree } from './remove-tree.mjs';

export const TEMPLATE_DIR = 'template';
/** The page profile of a template made from a project's page: window.film (frame(t)), parameters as `--<name>` on :root. */
export const PAGE_PROFILE = 'adudir.page/1';
/** What electron/motion-editor/template-import.ts puts beside an opened template's entry (and loads from it). */
export const SHIM_FILE = '__motion_film_shim.js';
const SHIM_TAG = new RegExp(`\\s*<script src="${SHIM_FILE.replace(/[.]/g, '\\.')}"></script>`, 'g');
/** The demo values' page for a check's preview: beside the entry, removed when the render is done. */
export const PREVIEW_PAGE = '__adudir_preview.html';
const MAX_FILES = 5000, MAX_BYTES = 600 * 1024 * 1024;
/** c5 11-11: a template made here declares ai.authoring.tool "adudir" (in motion-spec's accepted list since af7c0b45). */
export const AUTHORING_TOOL = 'adudir';
/** The demo video MotionGit's page plays (and takes its card and poster from): needed to publish, made by a check. */
export const PREVIEW_VIDEO = 'previews/demo.mp4';

/** @typedef {{ level: 'error' | 'warn' | 'info', code: string, message: string, path?: string }} Problem */

const isObject = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** A file the manifest names, else its usual place. @param {unknown} value @param {string} fallback */
const refOf = (value, fallback) => (typeof value === 'string' && !pathProblem(value) ? value : fallback);

/** A JSON file of `template/`, or why not. @param {string} dir @param {string} rel */
function readJson(dir, rel) {
  const file = join(dir, rel);
  if (!existsSync(file)) return { value: undefined, problem: null };
  try {
    const info = lstatSync(file);
    if (!info.isFile() || info.size > 4 * 1024 * 1024) return { value: undefined, problem: `${rel} 不是普通文件或太大` };
    return { value: JSON.parse(readFileSync(file, 'utf8')), problem: null };
  } catch (e) { return { value: undefined, problem: `${rel} 不是严格 JSON：${/** @type {Error} */ (e).message}` }; }
}

/** The project's `template/`, when there is one. @param {string} root */
export function templateDir(root) {
  const dir = join(root, TEMPLATE_DIR);
  try { const info = lstatSync(dir); return info.isDirectory() && !info.isSymbolicLink() ? dir : null; } catch { return null; }
}

/**
 * Whether the project has a template and what it says it is (for the desktop's two commands, shown only then).
 * @param {string} root
 * @returns {{ present: false } | { present: true, kind: 'page' | 'generator', id: string | null, name: string | null, version: string | null, entry: string | null, summary: string | null, width: number | null, height: number | null }}
 */
export function templateState(root) {
  const dir = templateDir(root);
  if (!dir) return { present: false };
  /* DECISIONS 41: a project made from a template has no template of its own to save or upload (its template/ is the
     template it was made from); the two commands are not shown at all */
  if (projectOrigin(root).templated) return { present: false };
  const { value: m } = readJson(dir, 'motion.json');
  if (!isObject(m) || m.format !== FORMAT_ID) return { present: false };
  const str = (/** @type {unknown} */ v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const int = (/** @type {unknown} */ v) => (Number.isSafeInteger(v) && Number(v) > 0 ? Number(v) : null);
  const { value: guide } = readJson(dir, refOf(m.ai?.guide, 'guide.json'));
  return { present: true, kind: isGenerator(m) ? 'generator' : 'page', id: str(m.template?.id), name: str(m.template?.name), version: str(m.template?.version), entry: str(m.runtime?.entry),
    summary: isObject(guide) ? str(guide.fit?.summary) : null, width: int(m.output?.width), height: int(m.output?.height) };
}

/**
 * The files of the package: every file under `template/` but links, hidden files, caches and keys (isForbidden),
 * integrity.json (made again), a downloaded copy's personal key file (motiongit.key.json: the downloader's own, never
 * passed on) and what the desktop added to an opened template's entry.
 * @param {string} root
 * @returns {{ files: { path: string, data: Buffer }[], skipped: string[] }}
 */
export function templateFiles(root) {
  const dir = templateDir(root);
  if (!dir) throw new Error('这个工程还没有 template/ 目录：先让阿杜把工程做成模板（生成模板骨架）');
  const { value: manifest } = readJson(dir, 'motion.json');
  const entry = isObject(manifest) && typeof manifest.runtime?.entry === 'string' ? manifest.runtime.entry : null;
  /** @type {{ path: string, data: Buffer }[]} */ const files = [];
  /** @type {string[]} */ const skipped = [];
  let bytes = 0;
  const walk = (/** @type {string} */ rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isSymbolicLink() || e.name.startsWith('.') || e.name === SHIM_FILE || e.name === PREVIEW_PAGE || (!rel && (e.name === 'integrity.json' || e.name === PERSONAL_KEY_FILE))
        || isForbidden(child) || isForbidden(`${child}/`)) { skipped.push(child); continue; }
      if (e.isDirectory()) { walk(child); continue; }
      if (!e.isFile()) { skipped.push(child); continue; }
      if (files.length >= MAX_FILES) throw new Error(`模板里的文件超过 ${MAX_FILES} 个`);
      let data = readFileSync(join(dir, child));
      bytes += data.length;
      if (bytes > MAX_BYTES) throw new Error('模板的文件合计超过 600 MB');
      if (child === entry && /\.html?$/i.test(child) && data.includes(SHIM_FILE)) data = Buffer.from(data.toString('utf8').replace(SHIM_TAG, ''));
      files.push({ path: child, data });
    }
  };
  walk('');
  return { files, skipped };
}

/** A finding said for a person: what is wrong and where. @param {Problem} p */
export const problemLine = (p) => `${p.level === 'error' ? '✗' : p.level === 'warn' ? '!' : '·'} ${plainWords(p.message)}${p.path ? `（${p.path}）` : ''}`;
/** The checker's words as the person reads them: no other companies' product names (its secret rule names one). @param {string} text */
export const plainWords = (text) => String(text).replace(/\s*\/\s*(?:OpenAI|ChatGPT|GPT|Codex)\b/gi, '').replace(/\b(?:OpenAI|ChatGPT|GPT|Codex)\b\s*(?:\/\s*)?/gi, '').replace(/Anthropic\s*风格\s*/g, '').replace(/\s+\//g, ' /').trim();

/** The page's own code (html, js, mjs, css under `dir`, not the host's __film/ nor the preview page), as one text: at
 * most 300 files and 4 MB read. @param {string} dir */
function pageCode(dir) {
  let text = '', files = 0;
  const walk = (/** @type {string} */ at) => {
    let entries; try { entries = readdirSync(at, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (files >= 300 || text.length > 4 * 1024 * 1024) return;
      if (e.isSymbolicLink() || e.name.startsWith('.') || e.name === '__film' || e.name === PREVIEW_PAGE || e.name === SHIM_FILE || e.name === 'node_modules') continue;
      const full = join(at, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!e.isFile() || !/\.(?:html?|m?js|css)$/i.test(e.name)) continue;
      try { if (statSync(full).size > 1.5 * 1024 * 1024) continue; text += `\n${readFileSync(full, 'utf8')}`; files++; } catch { /* unreadable: not the page's */ }
    }
  };
  walk(dir);
  return text;
}

/**
 * What the package cannot say about its source: the entry is a page of `template/`; the demo values are the declared
 * parameters, of their kinds and in their limits; each page parameter the schema names is in the entry; a demo video
 * (MotionGit publishes nothing without one: its page, card and poster come from it), an error unless `preview: false`
 * (a check that is about to make it: then said as a warning).
 * @param {string} root @param {{ preview?: boolean }} [o]
 * @returns {Problem[]}
 */
export function sourceProblems(root, o = {}) {
  /* DECISIONS 41: never a package of a project made from a template (C19 phase 2: a closed template's instance, kept
     sealed in the project, is one in any case, whatever its origin record says) */
  if (isClosedProject(root) || projectOrigin(root).templated) return [{ level: 'error', code: 'template.from-template', message: FROM_TEMPLATE_MESSAGE }];
  const dir = templateDir(root);
  if (!dir) return [{ level: 'error', code: 'template.missing', message: '这个工程还没有 template/ 目录：先让阿杜生成模板骨架' }];
  /** @type {Problem[]} */ const out = [];
  const add = (/** @type {Problem['level']} */ level, /** @type {string} */ code, /** @type {string} */ message, /** @type {string} */ path) => out.push({ level, code, message, path });
  const m = readJson(dir, 'motion.json');
  if (m.problem) { add('error', 'manifest.json', m.problem, 'motion.json'); return out; }
  if (!isObject(m.value)) { add('error', 'manifest.missing', '缺少 template/motion.json', 'motion.json'); return out; }
  const manifest = m.value;
  const entry = manifest.runtime?.entry;
  const generator = isGenerator(manifest);
  /* a generator template (many pages and a generator, adudir-template-generator.mjs): its own checks in place of the page's */
  if (generator) out.push(...generatorProblems(dir, manifest));
  else if (typeof entry !== 'string' || pathProblem(entry) || !/\.html?$/i.test(entry)) add('error', 'entry.invalid', 'runtime.entry 要写成模板里的一个页面（.html），如 src/index.html', 'motion.json');
  else if (!existsSync(join(dir, entry))) add('error', 'entry.missing', `入口页面不存在：${entry}`, 'motion.json');
  /* c5 11-12: what LICENSES.md says is not given away (a person's own song) never goes into a package, of either kind */
  out.push(...withheldMedia(dir));
  const p = readJson(dir, refOf(manifest.parameters?.schema, 'params.schema.json'));
  const preset = refOf(manifest.parameters?.defaultPreset, 'presets/demo.json');
  const d = readJson(dir, preset);
  if (p.problem) add('error', 'params.json', p.problem, 'params.schema.json');
  if (d.problem) add('error', 'preset.json', d.problem, preset);
  else if (d.value === undefined) add('error', 'preset.missing', `缺少演示参数 ${preset}`, preset);
  const props = isObject(p.value?.properties) ? p.value.properties : {};
  if (isObject(d.value)) {
    for (const [name, value] of Object.entries(d.value)) {
      const spec = props[name];
      if (!isObject(spec)) { add('error', 'preset.unknown', `演示参数里的 ${name} 没有在 params.schema.json 里声明`, preset); continue; }
      const kind = spec.type === 'integer' ? 'number' : spec.type;
      if (kind === 'number' && (typeof value !== 'number' || !Number.isFinite(value) || (spec.minimum != null && value < spec.minimum) || (spec.maximum != null && value > spec.maximum)))
        add('error', 'preset.value', `演示参数 ${name} 要是 ${spec.minimum ?? ''}–${spec.maximum ?? ''} 之间的数字`, preset);
      else if (kind === 'string' && (typeof value !== 'string' || (spec.maxLength != null && value.length > spec.maxLength) || (spec.pattern && !new RegExp(spec.pattern).test(value))))
        add('error', 'preset.value', `演示参数 ${name} 要是文字${spec.maxLength ? `（最多 ${spec.maxLength} 字）` : ''}${spec.pattern ? '，并符合格式' : ''}`, preset);
      else if (kind === 'boolean' && typeof value !== 'boolean') add('error', 'preset.value', `演示参数 ${name} 要是开或关（true / false）`, preset);
    }
    for (const name of Array.isArray(p.value?.required) ? p.value.required : []) if (!(name in d.value)) add('error', 'preset.required', `演示参数缺少必填的 ${name}`, preset);
  }
  /* a page parameter (x-film-param) is read by the page by its name: one the page no longer names is said */
  if (manifest.runtime?.profile === PAGE_PROFILE && typeof entry === 'string' && existsSync(join(dir, entry))) {
    const html = readFileSync(join(dir, entry), 'utf8');
    for (const [name, spec] of Object.entries(props)) {
      if (isObject(spec) && spec['x-film-param'] && !new RegExp(`\\b${name.replace(/[^\w]/g, '')}\\b`).test(html)) add('warn', 'params.unused', `参数 ${name} 在入口页面里找不到，改它可能不起作用`, entry);
    }
  }
  /* 复测 N6 (11-12): a page that takes its text from the declared defaults (window.film.params.title.default) never
     reads the value set on its root (--title): changing the parameter, the demo values included, changes nothing, and
     the check said nothing. Each parameter is read by useParams (param('title')) or as var(--title) / '--title'. */
  if (manifest.runtime?.profile === PAGE_PROFILE && typeof entry === 'string' && existsSync(join(dir, entry))) {
    const code = pageCode(join(dir, posix.dirname(entry) === '.' ? '' : posix.dirname(entry).split('/')[0]));
    const viaUseParams = /film-params\.mjs/.test(code) && /\buseParams\s*\(/.test(code);
    for (const [name, spec] of Object.entries(props)) {
      if (!isObject(spec) || !spec['x-film-param'] || !/^[A-Za-z_][\w]*$/.test(name)) continue;
      const asProperty = code.includes(`--${name}`);
      const asParam = new RegExp(`\\bparam\\s*\\(\\s*['"\`]${name}['"\`]\\s*\\)|\\bparam\\.all\\s*\\(`).test(code);
      if (!viaUseParams && !asProperty) add('error', 'params.not-read', `页面没有读取参数 ${name} 的值：用 useParams(window.film) 返回的 param('${name}')，或在样式里用 var(--${name})。只读 window.film.params 里的默认值时，改参数（包括演示参数）画面都不会变`, entry);
      else if (viaUseParams && !asProperty && !asParam) add('warn', 'params.not-read', `页面引入了 useParams，但没找到 param('${name}')：确认画面里的 ${name} 是从 param('${name}') 读的，不是直接用默认值`, entry);
    }
  }
  const video = manifest.preview?.video;
  if (typeof video !== 'string' || pathProblem(video) || !existsSync(join(dir, video)))
    add(o.preview === false && !generator ? 'warn' : 'error', 'preview.video', generator
      ? `还没有演示视频：用模板自带的配乐和真实素材出一条片子，放到 template/${PREVIEW_VIDEO}，motion.json 写 preview.video（上传和发布都需要它）`
      : '还没有演示视频：检查模板时会用演示参数渲染一段（上传和发布都需要它）', 'motion.json');
  const g = readJson(dir, refOf(manifest.ai?.guide, 'guide.json'));
  const summary = isObject(g.value) ? g.value.fit?.summary : null;
  if (typeof summary === 'string' && /TODO|待补|待填/.test(summary)) add('warn', 'guide.placeholder', 'guide.json 的 fit.summary 还是占位文字：用一句话写清这个模板做什么', 'guide.json');
  return out;
}

/** Follow existing ancestors so a new output through an alias cannot end up in its own package source. */
function checkTemplateOutput(/** @type {string} */ dir, /** @type {string} */ out) {
  const source = realpathSync(dir);
  for (let candidate = resolve(out); ; candidate = dirname(candidate)) {
    if (existsSync(candidate)) {
      const rel = relative(source, realpathSync(candidate));
      if (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`)) {
        throw new Error('请选择模板源目录以外的位置保存 .motion 文件。');
      }
    }
    if (candidate === dirname(candidate)) return;
  }
}

/**
 * Make the author package at `out`: the source checked (sourceProblems), `template/` packed by MotionGit's packer, then
 * checked by MotionGit's checker. A package that does not pass is not left at `out` (unless keepFailed).
 * @param {string} root @param {string} out
 * @param {{ keepFailed?: boolean, preview?: boolean }} [o] preview false: a missing demo video is a warning (a check)
 * @returns {Promise<{ ok: boolean, file: string | null, sha256: string, size: number, problems: Problem[], report: import('./motiongit-motion-spec.mjs').Report, id: string | null, version: string | null, name: string | null }>}
 */
export async function packTemplate(root, out, o = {}) {
  const dir = templateDir(root);
  if (dir) checkTemplateOutput(dir, out);
  const source = sourceProblems(root, { preview: o.preview });
  /* a generator template: run twice on its demo inputs, the outputs the same (or a warning when this computer cannot) */
  const manifest = dir ? readJson(dir, 'motion.json').value : null;
  if (dir && isGenerator(manifest) && !source.some((p) => p.level === 'error' && p.code.startsWith('generator.'))) source.push(...(await generatorRuns(dir, manifest)).filter((p) => p.level !== 'info'));
  const { files } = templateFiles(root);
  mkdirSync(dirname(out), { recursive: true });
  const tmp = `${out}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    const built = await buildPackage(files, tmp);
    const report = await inspectPackage(tmp, { expectAuthoring: ACCEPTED_AUTHORING });
    const problems = [...source, ...report.findings.filter((f) => f.level !== 'info').map((f) => /** @type {Problem} */ ({ level: f.level, code: f.code, message: f.message, ...(f.path ? { path: f.path } : {}) }))];
    const ok = report.ok && !source.some((p) => p.level === 'error');
    const keep = ok || o.keepFailed;
    if (keep) renameSync(tmp, out); else rmSync(tmp, { force: true });
    const t = report.manifest?.template ?? {};
    return { ok, file: keep ? out : null, sha256: built.sha256, size: built.size, problems, report,
      id: typeof t.id === 'string' ? t.id : null, version: typeof t.version === 'string' ? t.version : null, name: typeof t.name === 'string' ? t.name : null };
  } catch (e) { rmSync(tmp, { force: true }); throw e; }
}

/**
 * Check the template: its source (sourceProblems), then the package as MotionGit checks an upload (made in a temporary
 * folder and removed). `ok`: no error in either. `preview: false`: a missing demo video is only said (the check makes it).
 * @param {string} root @param {{ preview?: boolean }} [o]
 * @returns {Promise<{ ok: boolean, problems: Problem[], id: string | null, version: string | null, name: string | null, files: number }>}
 */
export async function checkTemplate(root, o = {}) {
  const source = sourceProblems(root, { preview: o.preview });
  if (source.some((p) => p.code === 'template.missing' || p.code === 'manifest.missing' || p.code === 'manifest.json')) return { ok: false, problems: source, id: null, version: null, name: null, files: 0 };
  const scratch = mkdtempSync(join(tmpdir(), 'adudir-template-check-'));
  try {
    const packed = await packTemplate(root, join(scratch, 'check.motion'), { keepFailed: true, preview: o.preview });
    return { ok: packed.ok, problems: packed.problems, id: packed.id, version: packed.version, name: packed.name, files: packed.report.fileCount };
  } finally { removeTree(scratch); }
}

/** A file name for the package: `<id>-<version>.motion`. @param {{ id: string | null, version: string | null, name?: string | null }} t */
export const packageName = (t) => `${(t.id || 'template').replace(/[^\w.-]/g, '-')}${t.version ? `-${t.version.replace(/[^\w.-]/g, '-')}` : ''}.motion`;

/** A value as the page reads it from `--<name>` (film-params.mjs encodeParam), for the preview's demo values. @param {any} spec @param {unknown} value */
function cssValue(spec, value) {
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number' && Number.isFinite(value)) return String(Number(value.toPrecision(12)));
  if (typeof value !== 'string') return null;
  const color = spec?.['x-film-param']?.type === 'color' || /^\^#/.test(String(spec?.pattern ?? ''));
  if (color) return /^#[0-9a-f]{3,8}$/i.test(value) ? value.toLowerCase() : null;
  return JSON.stringify(value.replace(/</g, '＜'));
}

/**
 * The entry with the demo values (presets/demo.json) on its root, as a page beside it: what a check's preview renders.
 * `remove()` takes it away again. The project path of the page and how long to render (at most 8 s of the template).
 * @param {string} root
 * @returns {{ page: string, seconds: number, remove: () => void }}
 */
export function previewPage(root) {
  const dir = templateDir(root);
  if (!dir) throw new Error('这个工程还没有 template/ 目录');
  const manifest = readJson(dir, 'motion.json').value ?? {};
  if (isGenerator(manifest)) throw new Error(`生成器模板的演示视频要用真实素材出一条片子，放到 template/${PREVIEW_VIDEO}`);
  const entry = manifest.runtime?.entry;
  if (typeof entry !== 'string' || pathProblem(entry) || !existsSync(join(dir, entry))) throw new Error('模板的入口页面不存在，没有预览');
  const schema = readJson(dir, refOf(manifest.parameters?.schema, 'params.schema.json')).value ?? {};
  const demo = readJson(dir, refOf(manifest.parameters?.defaultPreset, 'presets/demo.json')).value ?? {};
  const rules = Object.entries(isObject(demo) ? demo : {}).flatMap(([name, value]) => {
    if (!/^[a-z][A-Za-z0-9_]{0,39}$/.test(name)) return [];
    const css = cssValue(schema.properties?.[name], value);
    return css == null ? [] : [`--${name}: ${css};`];
  });
  const html = readFileSync(join(dir, entry), 'utf8').replace(SHIM_TAG, '');
  const style = `<style id="adudir-template-demo">:root { ${rules.join(' ')} }</style>`;
  const page = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}\n${style}`) : `${style}\n${html}`;
  const rel = posix.join(posix.dirname(entry), PREVIEW_PAGE);
  writeFileSync(join(dir, rel), page);
  const declared = Number(manifest.output?.durationSeconds);
  const seconds = Math.min(8, Number.isFinite(declared) && declared > 0 ? declared : 4);
  return { page: `${TEMPLATE_DIR}/${rel}`, seconds: Math.round(seconds * 100) / 100, remove: () => rmSync(join(dir, rel), { force: true }) };
}

/** A package's size for a person. @param {number} n */
export const sizeText = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Whether a path is a regular file. @param {string} file */
export const isFile = (file) => { try { return statSync(file).isFile(); } catch { return false; } };

/**
 * motion.json with its demo video declared (preview.video = previews/demo.mp4, the demo preset kept), as text to write;
 * null when it says so already. The video itself is the check's render of the entry with presets/demo.json.
 * @param {string} root
 */
export function previewManifest(root) {
  const dir = templateDir(root);
  if (!dir) return null;
  const { value } = readJson(dir, 'motion.json');
  if (!isObject(value) || value.preview?.video === PREVIEW_VIDEO) return null;
  const preview = isObject(value.preview) ? { ...value.preview } : {};
  for (const k of ['language', 'locales', 'card']) delete preview[k];
  return `${JSON.stringify({ ...value, preview: { preset: refOf(value.parameters?.defaultPreset, 'presets/demo.json'), ...preview, video: PREVIEW_VIDEO } }, null, 2)}\n`;
}
