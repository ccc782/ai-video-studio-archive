// @ts-check
/**
 * ADuDir C17 §1 / §5: the skeleton of `template/` made from the project itself (template_author_init). One page of the
 * film becomes the template's entry: the page and every file of the project it loads (its scripts, styles, pictures,
 * sounds, the vendor/ copies of built-in libraries) are copied under template/src/ at the same relative places, so its
 * references hold. Its declared parameters (window.film.params, SPEC §2.1) become params.schema.json and their defaults
 * presets/demo.json; motion.json, guide.json, README.md, the asset list and the license are written plain, to be made
 * better by the agent from the template guide. Nothing is executed: the page's script is parsed (acorn) and only its
 * literal values are read.
 *
 * This returns what to write; the tool writes it as a step of the person's activity (adudir-edit.mjs writeFiles /
 * recordMedia), so it can be taken back.
 */
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { FILM_FILE, kindOf, readFilmFile } from './film-doc.mjs';
import { readParamDecl } from './film-params.mjs';
import { FORMAT_ID, SPEC_VERSION } from './motiongit-motion-spec.mjs';
import { AUTHORING_TOOL, PAGE_PROFILE, TEMPLATE_DIR, templateDir } from './adudir-template-author.mjs';
import { isClosedProject } from './adudir-sealed.mjs';
import { FROM_TEMPLATE_MESSAGE } from './adudir-project-origin.mjs';

const FILM_PARAMS_FILE = fileURLToPath(new URL('./film-params.mjs', import.meta.url));
const ID = /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
/** Files the copy reads for what they load in turn. */
const SCANNED = /\.(?:html?|css|m?js|svg|json)$/i;
/** Files written as text (the same kinds an assistant's write_file may write); anything else is copied as it is. */
export const TEXT_FILE = /\.(?:html?|css|m?js|json|svg|vtt|txt|md)$/i;
const MAX_FILES = 2000, MAX_BYTES = 300 * 1024 * 1024;

const isObject = (/** @type {unknown} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What a page or its files load, as written (relative URLs only). @param {string} text @param {string} file */
export function references(text, file) {
  /** @type {Set<string>} */ const out = new Set();
  const take = (/** @type {string | undefined} */ raw) => {
    const ref = String(raw ?? '').trim().split(/[?#]/)[0];
    if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(ref) || ref.includes('${')) return;
    out.add(ref);
  };
  const all = (/** @type {RegExp} */ re) => { for (const m of text.matchAll(re)) take(m[1]); };
  if (/\.html?$/i.test(file) || /\.svg$/i.test(file)) all(/\b(?:src|href|poster|data|xlink:href)\s*=\s*["']([^"']+)["']/gi);
  all(/url\(\s*["']?([^"')]+?)["']?\s*\)/gi);
  all(/@import\s+["']([^"']+)["']/gi);
  if (/\.(?:html?|m?js)$/i.test(file)) {
    all(/\bimport\s+(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"']+)["']/g);
    all(/\bimport\(\s*["']([^"']+)["']\s*\)/g);
    all(/\bexport\s+[\w*{}\s,$]+?\s+from\s+["']([^"']+)["']/g);
    /* a file named in a string (a sound effect's src, a picture a canvas draws, a data file the page fetches) */
    all(/["'`]((?:\.{1,2}\/)?[\w@%+.\-/]+\.(?:png|jpe?g|webp|gif|avif|svg|mp4|webm|mov|m4v|mp3|wav|m4a|aac|ogg|opus|flac|json|woff2?|ttf|otf|css|m?js|vtt))["'`]/gi);
  }
  return [...out];
}

/** A literal's value (only literals: objects, arrays, strings, numbers, booleans, -n, null); undefined otherwise. @param {any} node @returns {any} */
function literal(node) {
  if (!node) return undefined;
  switch (node.type) {
    case 'Literal': return node.regex ? undefined : node.value;
    case 'TemplateLiteral': return node.expressions.length ? undefined : node.quasis.map((/** @type {any} */ q) => q.value.cooked).join('');
    case 'UnaryExpression': { /** @type {any} */ const v = literal(node.argument); return node.operator === '-' && typeof v === 'number' ? -v : node.operator === '+' && typeof v === 'number' ? v : node.operator === '!' && typeof v === 'number' ? !v : undefined; }
    case 'ArrayExpression': return node.elements.map(literal);
    case 'ObjectExpression': {
      /** @type {Record<string, unknown>} */ const out = {};
      for (const p of node.properties) {
        if (p.type !== 'Property' || p.computed || p.kind !== 'init') continue;
        const key = p.key.type === 'Identifier' ? p.key.name : p.key.type === 'Literal' ? String(p.key.value) : null;
        if (key == null || ['__proto__', 'prototype', 'constructor'].includes(key)) continue;
        const v = literal(p.value);
        if (v !== undefined) out[key] = v;
      }
      return out;
    }
    default: return undefined;
  }
}

/**
 * The film object a page's script declares (`window.film = { params, duration, frame… }`): its `params` and `duration`
 * as literals. The first object with a `frame` among its keys and `params` or `duration` beside it.
 * @param {string} code
 * @returns {{ params: Record<string, unknown> | null, duration: number | null } | null}
 */
export function filmLiterals(code) {
  /** @type {any} */ let ast;
  for (const sourceType of /** @type {const} */ (['module', 'script'])) {
    try { ast = parse(code, { ecmaVersion: 'latest', sourceType, allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true, allowHashBang: true }); break; } catch { ast = null; }
  }
  if (!ast) return null;
  /** @type {{ params: Record<string, unknown> | null, duration: number | null } | null} */ let found = null;
  const visit = (/** @type {any} */ node) => {
    if (found || !node || typeof node.type !== 'string') return;
    if (node.type === 'ObjectExpression') {
      const keyOf = (/** @type {any} */ p) => (p.type === 'Property' && !p.computed ? (p.key.type === 'Identifier' ? p.key.name : p.key.value) : null);
      const keys = node.properties.map(keyOf);
      if (keys.includes('frame') && (keys.includes('params') || keys.includes('duration'))) {
        const prop = (/** @type {string} */ k) => node.properties.find((/** @type {any} */ p) => keyOf(p) === k);
        const params = literal(prop('params')?.value), duration = literal(prop('duration')?.value);
        found = { params: isObject(params) ? /** @type {Record<string, unknown>} */ (params) : null, duration: typeof duration === 'number' && duration > 0 ? duration : null };
        return;
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === 'object' && typeof value.type === 'string') visit(value);
    }
  };
  visit(ast);
  return found;
}

/** The inline scripts of a page. @param {string} html */
export const inlineScripts = (html) => [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter((m) => !/\bsrc\s*=/.test(m[1])).map((m) => m[2]);

/**
 * A page's declared parameters as JSON Schema properties (C17 §1 params.schema.json): each keeps what it is to the page
 * (`x-film-param`): the value is `--<name>` on the page's root.
 * @param {import('./film-params.mjs').FilmParamSpec[]} params
 */
export function paramsSchema(params) {
  /** @type {Record<string, any>} */ const properties = {};
  for (const p of params) {
    const base = { title: p.label, ...(p.hint ? { description: p.hint } : {}), default: p.default };
    const film = { type: p.type, ...(p.unit ? { unit: p.unit } : {}), ...(p.multiline ? { multiline: true } : {}), ...(p.group ? { group: p.group } : {}), ...(p.step ? { step: p.step } : {}) };
    if (p.type === 'color') properties[p.name] = { type: 'string', pattern: '^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$', ...base, 'x-film-param': film };
    else if (p.type === 'number') properties[p.name] = { type: 'number', ...(p.min != null ? { minimum: p.min } : {}), ...(p.max != null ? { maximum: p.max } : {}), ...base, 'x-film-param': film };
    else if (p.type === 'text') properties[p.name] = { type: 'string', ...(p.maxLength ? { maxLength: p.maxLength } : {}), ...base, 'x-film-param': film };
    else properties[p.name] = { type: 'boolean', ...base, 'x-film-param': film };
  }
  return { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'object', additionalProperties: false,
    required: params.filter((p) => p.type === 'text').map((p) => p.name), properties };
}

/** A frame rate as MotionGit writes it. @param {number} fps */
export function fpsRatio(fps) {
  if (Math.abs(fps * 1001 / 1000 - Math.round(fps * 1001 / 1000)) < 1e-3 && !Number.isInteger(fps)) return { num: Math.round(fps * 1001 / 1000) * 1000, den: 1001 };
  return Number.isInteger(fps) ? { num: fps, den: 1 } : { num: Math.round(fps * 1000), den: 1000 };
}

/**
 * What `template/` is to hold, from the project at `root`: `{ texts: [{path, text}], copies: [{path, from}], … }` (paths
 * of the project, under template/). Refused when the project has a template already, has no page, or has several and
 * none is named.
 * @param {string} root
 * @param {{ id: string, name: string, summary?: string, page?: string, version?: string }} o
 */
export function scaffoldTemplate(root, o) {
  /* C19 phase 2: a closed template's project is never made a template */
  if (isClosedProject(root)) throw new Error(FROM_TEMPLATE_MESSAGE);
  const real = realpathSync(root);
  if (templateDir(real) && existsSync(join(real, TEMPLATE_DIR, 'motion.json'))) throw new Error('这个工程已经有模板（template/motion.json）：直接改 template/ 里的文件，不用再生成');
  const id = String(o.id ?? '').trim(), name = String(o.name ?? '').trim(), version = String(o.version ?? '1.0.0').trim();
  if (!ID.test(id)) throw new Error('id：模板的英文标识，只用小写字母、数字和中划线，3–64 位（如 title-card）');
  if (!name || name.length > 80) throw new Error('name：模板名称，1–80 个字');
  if (!SEMVER.test(version)) throw new Error('version：语义化版本，如 1.0.0');
  const summary = String(o.summary ?? '').trim().slice(0, 300) || `「${name}」：一条可以反复制作的视频，换上自己的文字即可出片。`;

  const read = readFilmFile(readFileSync(join(real, FILM_FILE), 'utf8'));
  if (!read.value) throw new Error(`${FILM_FILE} 读不出来：${read.problems.join('；')}`);
  const film = read.value;
  const clips = film.tracks.flatMap((t) => t.clips);
  const pageOf = (/** @type {string} */ src) => { const p = String(src).split(/[?#]/)[0]; return /\.html?$/i.test(p) ? p : `${p.replace(/\/$/, '')}/index.html`; };
  const pages = [...new Set(clips.filter((c) => kindOf(c) === 'page').map((c) => pageOf(c.src)))];
  let page = o.page ? pageOf(String(o.page).replace(/^\.\//, '')) : null;
  if (!page) {
    if (pages.length === 1) page = pages[0];
    else if (!pages.length) throw new Error('时间线上还没有页面：先做一页画面（一镜一个页面），再把它做成模板');
    else throw new Error(`时间线上有 ${pages.length} 个页面，用 page 说明做成模板的是哪一页：${pages.slice(0, 12).join('、')}`);
  }
  const inside = (/** @type {string} */ rel) => {
    const abs = resolve(real, rel), r = relative(real, abs);
    if (!r || r.startsWith('..') || resolve(r) === r) return null;
    const top = r.split(sep)[0];
    if (top === TEMPLATE_DIR || top.startsWith('.') || top === 'node_modules') return null;
    return r.split(sep).join('/');
  };
  if (!inside(page) || !existsSync(join(real, page))) throw new Error(`页面不存在：${page}`);
  const clip = clips.find((c) => kindOf(c) === 'page' && pageOf(c.src) === page);

  /* the page and what it loads, at the same places under template/src/ */
  /** @type {Map<string, string>} */ const found = new Map();
  /** @type {string[]} */ const notes = [];
  const queue = [page];
  let bytes = 0, usesParams = false;
  while (queue.length) {
    const rel = /** @type {string} */ (queue.shift());
    if (found.has(rel)) continue;
    const abs = join(real, rel);
    let size;
    try { const info = statSync(abs); if (!info.isFile()) continue; size = info.size; } catch { notes.push(`页面用到的 ${rel} 不在工程里，没有带进模板`); continue; }
    if (found.size >= MAX_FILES) throw new Error(`页面用到的文件超过 ${MAX_FILES} 个`);
    bytes += size;
    if (bytes > MAX_BYTES) throw new Error('页面用到的文件合计超过 300 MB，模板放不下：先把大视频换小');
    found.set(rel, abs);
    if (!SCANNED.test(rel) || size > 4 * 1024 * 1024) continue;
    const text = readFileSync(abs, 'utf8');
    for (const ref of references(text, rel)) {
      const target = posix.normalize(posix.join(posix.dirname(rel), ref));
      if (/(^|\/)__film\//.test(target)) {
        if (/__film\/film-params\.mjs$/.test(target)) usesParams = true;
        else notes.push(`页面用了阿杜导演自带的 ${ref.replace(/^.*__film\//, '')}：在阿杜导演里打开模板时可用，别处需要自备`);
        continue;
      }
      const ok = inside(target);
      if (!ok) { notes.push(`页面引用的 ${ref} 在工程外面或在不带走的目录里，没有带进模板`); continue; }
      if (!found.has(ok)) queue.push(ok);
    }
  }
  /** @type {{ path: string, text: string }[]} */ const texts = [];
  /** @type {{ path: string, from: string }[]} */ const copies = [];
  for (const [rel, abs] of found) {
    const to = `${TEMPLATE_DIR}/src/${rel}`;
    /* text as text (a write the person can take back, at most 2 MB each), anything else copied as it is */
    if (TEXT_FILE.test(rel) && statSync(abs).size <= 1.5 * 1024 * 1024) texts.push({ path: to, text: readFileSync(abs, 'utf8') });
    else copies.push({ path: to, from: abs });
  }
  /* film-params.mjs: the host serves it beside any page; the package carries its own copy so the page stands alone */
  if (usesParams) {
    const dir = posix.dirname(page);
    texts.push({ path: `${TEMPLATE_DIR}/src/${dir === '.' ? '' : `${dir}/`}__film/film-params.mjs`, text: readFileSync(FILM_PARAMS_FILE, 'utf8') });
  }

  /* its parameters and length, read from its own declaration (literals only) */
  const html = readFileSync(join(real, page), 'utf8');
  let lits = null;
  for (const code of inlineScripts(html)) { lits = filmLiterals(code); if (lits) break; }
  if (!lits) for (const [rel, abs] of found) if (/\.m?js$/i.test(rel)) { lits = filmLiterals(readFileSync(abs, 'utf8')); if (lits) break; }
  const decl = readParamDecl(lits?.params ? { params: lits.params } : null);
  for (const problem of decl.problems) notes.push(`页面参数：${problem}`);
  if (!decl.params.length) notes.push('页面没有声明可改参数（window.film.params）：至少把标题这类文字做成参数，模板才有可改的内容');
  const schema = paramsSchema(decl.params);
  const demo = Object.fromEntries(decl.params.map((p) => [p.name, p.default]));

  const w = film.stage.w, h = film.stage.h;
  let fps = Number(film.fps);
  if (!(fps > 0)) { try { fps = Number(JSON.parse(readFileSync(join(real, '.adudir-motion', 'settings.json'), 'utf8')).fps); } catch { fps = NaN; } }
  if (!(fps > 0 && fps <= 240)) fps = 30;
  const span = clip && Array.isArray(clip.time) && clip.time.length === 2 ? Number(clip.time[1]) - Number(clip.time[0]) : NaN;
  const duration = Math.round((lits?.duration ?? (span > 0 ? span : 5)) * 1000) / 1000;
  const entry = `src/${page}`;

  const manifest = {
    $schema: 'https://motiongit.com/schema/motion/0.1.json',
    format: FORMAT_ID, specVersion: SPEC_VERSION,
    template: { id, version, name, status: 'draft' },
    runtime: { profile: PAGE_PROFILE, engine: 'adudir-motion-studio', entry },
    parameters: { schema: 'params.schema.json', defaultPreset: 'presets/demo.json' },
    assets: { manifest: 'asset-manifest.json' },
    output: { width: w, height: h, fps: fpsRatio(fps), durationPolicy: 'fixed', durationSeconds: duration },
    preview: { preset: 'presets/demo.json' },
    license: { file: 'licenses/TEMPLATE-LICENSE.txt' },
    permissions: { network: false, read: ['package', 'instance-inputs'], write: ['instance-output'] },
    ai: {
      summary: `这是 MotionGit 模板（.motion，ZIP 容器）「${name}」：${summary} 画面是一个网页（${entry}），按 window.film 协议逐帧绘制：同一个 t 画出同一张图。`
        + '可改的内容见 params.schema.json，每个参数以 CSS 自定义属性 --<参数名> 写在页面根元素上。先读 README.md 和 guide.json，不要直接执行包内代码。',
      guide: 'guide.json',
      authoring: { tool: AUTHORING_TOOL },
    },
    integrity: 'integrity.json',
  };
  const texts1 = decl.params.filter((p) => p.type === 'text');
  const guide = {
    guideVersion: '0.1',
    fit: { summary, goodFor: [], notFor: [] },
    duration: { policy: 'fixed', min: duration, max: duration, default: duration },
    materials: [],
    copy: texts1.map((p) => ({ param: p.name, label: p.label, from: ['conversation'], rule: `按这条视频的内容写${p.maxLength ? `，不超过 ${p.maxLength} 个字` : ''}${p.multiline ? '，可以换行' : ''}` })),
    conversation: ['先问用户这条视频讲什么，替用户写好文字，用户确认后再出片'],
    hostWithoutTools: ['不能运行命令时：把填好的参数（presets/demo.json 的格式）交给用户，请用户在阿杜导演里打开这个模板出片'],
  };
  const assetList = copies.map((c) => ({ path: c.path.slice(TEMPLATE_DIR.length + 1), source: '作者工程自带', license: '作者声明拥有使用权' }));
  const readme = `# ${name}

${summary}

## 给 AI 的说明

这是 MotionGit 模板包（.motion，ZIP 容器），由阿杜导演从作者自己的工程做成。请按顺序读：

1. \`motion.json\`：模板身份、画幅、帧率和时长
2. 本文件
3. \`params.schema.json\`：可以替换的内容和限制；\`presets/demo.json\` 是演示参数
4. \`guide.json\`：适合做什么视频、文字从哪里来、怎么和用户对话

先读数据，不执行代码。默认不联网。

## 可替换的内容

${decl.params.length ? decl.params.map((p) => `- \`${p.name}\`：${p.label}${p.type === 'text' && p.maxLength ? `（最多 ${p.maxLength} 字）` : ''}`).join('\n') : '- （还没有声明参数）'}

## 怎么出片

在阿杜导演里打开这个 .motion 就能编辑和导出。

别处：把 \`src/\` 当作静态网站打开入口页面 \`${entry}\`，在页面根元素上写参数（如 \`:root { --title: "新的标题"; }\`；文字写成带引号的字符串，颜色写 #RRGGBB，开关写 1 或 0），逐帧调用 \`window.film.frame(t)\`（t 为秒）截图，输出 ${w}×${h}、${Math.round(fps * 1000) / 1000}fps、${duration} 秒。

## 素材与许可

模板里的图片、声音等素材来自作者自己的工程，作者确认拥有使用权；清单见 \`asset-manifest.json\`。
`;
  const license = `${name}\n\n本模板由作者制作，作者保留著作权。通过 MotionGit 分发，使用条款以 MotionGit 模板页为准。\n模板里的素材由作者确认拥有使用权。\n`;
  const json = (/** @type {unknown} */ v) => `${JSON.stringify(v, null, 2)}\n`;
  texts.push(
    { path: `${TEMPLATE_DIR}/motion.json`, text: json(manifest) },
    { path: `${TEMPLATE_DIR}/params.schema.json`, text: json(schema) },
    { path: `${TEMPLATE_DIR}/presets/demo.json`, text: json(demo) },
    { path: `${TEMPLATE_DIR}/guide.json`, text: json(guide) },
    { path: `${TEMPLATE_DIR}/asset-manifest.json`, text: json({ assets: assetList }) },
    { path: `${TEMPLATE_DIR}/README.md`, text: readme },
    { path: `${TEMPLATE_DIR}/licenses/TEMPLATE-LICENSE.txt`, text: license },
  );
  return { texts, copies, entry, page, params: decl.params.map((p) => p.name), duration, width: w, height: h, fps, notes: [...new Set(notes)] };
}
