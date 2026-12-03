// @ts-check
/**
 * ADuDir C17 §5: `adu-motion template pack|check|publish`, for assistants on the person's computer: the project's own
 * template/ (made with ADu Director) checked, packed and published with the account linked in ADu Director (its Key
 * file; never printed, never written anywhere else). The same code as the app's 「保存为模板」 and 「上传到 MotionGit」.
 */
import { spawnSync } from 'node:child_process';
import { FROM_TEMPLATE_MESSAGE, projectOrigin } from './adudir-project-origin.mjs';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PREVIEW_VIDEO, TEMPLATE_DIR, checkTemplate, packTemplate, packageName, previewManifest, previewPage, problemLine, sizeText, templateState } from './adudir-template-author.mjs';
import { TEMPLATE_CATEGORIES, metadataOf, pricingOf, publishTemplate, remoteProblemLine, statusText, templateApi } from './adudir-template-publish.mjs';
import { removeTree } from './remove-tree.mjs';

const RUN = process.env.ADUDIR_MOTION_RUN || 'adu-motion';
const BIN = fileURLToPath(new URL('../bin/adu-motion.mjs', import.meta.url));

export const TEMPLATE_HELP = `${RUN} template <pack | check | publish> [folder] [options]

  The project's own template (its template/ folder, made in ADu Director by 阿杜) as a MotionGit .motion.
  folder: the project (default: the one around the current folder).

  check                 check template/ as MotionGit checks an upload: one problem a line; exit 1 when it fails
    --preview           first render its entry with presets/demo.json (a few seconds) as its demo video,
                        template/previews/demo.mp4 (declared in motion.json): publishing needs one
    --json              the result as JSON
  pack                  the author package (checked first; nothing is written when it fails)
    --out <file>        where (default: .adudir-motion/cache/template/<id>-<version>.motion in the project)
  publish               pack, upload to MotionGit with the account linked in ADu Director, describe, submit
    --title <text>      its name on MotionGit (default: the template's name)
    --description <t>   a short description (default: guide.json fit.summary)
    --category <id>     ${TEMPLATE_CATEGORIES.map((c) => `${c.id} (${c.name})`).join(', ')}
    --tags <a,b>        up to 8 tags
    --cover <image>     a cover picture (PNG, JPEG or WebP, up to 10 MB)
    --price <yuan>      a price in CNY, only for accounts MotionGit offers it to; free sharing without it

  Publishing: an administrator's or a self-publishing account's template is published at once, the others go to
  MotionGit's review. Uploading the same template id again is its next version (raise motion.json template.version).`;

/** The project around `start`: the nearest folder with composition.html. @param {string} start */
function projectAround(start) {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'composition.html'))) return dir;
    if (dirname(dir) === dir) return null;
  }
}

/** @param {string[]} argv */
function options(argv) {
  /** @type {Record<string, string | true>} */ const o = {};
  /** @type {string[]} */ const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--json' || a === '--preview') o[a.slice(2)] = true;
    else if (a.startsWith('--')) {
      const [k, v] = a.includes('=') ? [a.slice(2, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a.slice(2), argv[++i]];
      if (v === undefined) throw new Error(`${a}: needs a value`);
      o[k] = v;
    } else rest.push(a);
  }
  return { o, rest };
}

/**
 * @param {string[]} argv
 * @param {{ key?: () => string | null, base?: string, fetch?: typeof fetch, cwd?: string, version?: string }} [deps] tests give their own
 * @returns {Promise<{ code: number, lines: string[] }>}
 */
export async function templateCommand(argv, deps = {}) {
  const [verb, ...more] = argv;
  let parsed;
  try { parsed = options(more); } catch (e) { return { code: 2, lines: [/** @type {Error} */ (e).message, '', TEMPLATE_HELP] }; }
  const { o, rest } = parsed;
  if (!verb || verb === '--help' || verb === '-h' || o.help) return { code: verb && !['--help', '-h'].includes(verb) && !['pack', 'check', 'publish'].includes(verb) ? 2 : 0, lines: [TEMPLATE_HELP] };
  if (!['pack', 'check', 'publish'].includes(verb)) return { code: 2, lines: [`${RUN} template: no ${verb} (pack, check or publish)`, '', TEMPLATE_HELP] };
  const root = projectAround(rest[0] ?? deps.cwd ?? process.cwd());
  if (!root) return { code: 2, lines: [`${RUN} template: not in an ADu Director project (no composition.html here or above)`] };
  /* DECISIONS 41: a project made from a template is never packed or published */
  if (projectOrigin(root).templated) return { code: 2, lines: [`${RUN} template: ${FROM_TEMPLATE_MESSAGE}`] };
  const state = templateState(root);
  if (!state.present) return { code: 2, lines: [`${RUN} template: this project has no template yet (template/motion.json). Make it in ADu Director with 阿杜 first.`] };

  if (verb === 'check') {
    /* --preview: the demo video made first (the entry with presets/demo.json, into template/previews/demo.mp4, declared in
       motion.json), then the whole check; without it a missing demo video is an error (publishing needs one) */
    const lines = [];
    if (o.preview && state.kind === 'generator') lines.push(`（生成器模板的演示视频要用真实素材出一条片子放到 template/${PREVIEW_VIDEO}，这里不渲染）`);
    else if (o.preview) {
      const first = await checkTemplate(root, { preview: false });
      if (!first.ok) return { code: 1, lines: ['没有通过：', ...first.problems.map(problemLine)] };
      const preview = previewPage(root), video = join(root, TEMPLATE_DIR, PREVIEW_VIDEO);
      mkdirSync(dirname(video), { recursive: true });
      let run;
      try { run = spawnSync(process.execPath, [BIN, 'render', preview.page, `0-${preview.seconds}`, '--out', video, '--overwrite'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
      finally { preview.remove(); }
      if (run.status !== 0 || !existsSync(video)) return { code: 1, lines: [`演示视频没有渲染出来：${String(run.stderr || run.stdout).trim().split('\n').slice(-4).join(' ')}`] };
      const manifest = previewManifest(root);
      if (manifest) writeFileSync(join(root, TEMPLATE_DIR, 'motion.json'), manifest);
      lines.push(`演示视频：${video}`);
    }
    const checked = await checkTemplate(root);
    lines.unshift(checked.ok ? `通过：${checked.name ?? ''} ${checked.version ?? ''}（${checked.files} 个文件）` : '没有通过：', ...checked.problems.map(problemLine));
    if (!checked.ok && checked.problems.some((p) => p.code === 'preview.video')) lines.push(`（演示视频：${RUN} template check --preview 会渲染一段）`);
    if (o.json) lines.push(JSON.stringify({ ok: checked.ok, id: checked.id, version: checked.version, problems: checked.problems }, null, 2));
    return { code: checked.ok ? 0 : 1, lines };
  }

  if (verb === 'pack') {
    const out = typeof o.out === 'string' ? resolve(o.out) : join(root, '.adudir-motion/cache/template', packageName(state));
    if (extname(out) !== '.motion') return { code: 2, lines: ['--out: a .motion file'] };
    const packed = await packTemplate(root, out);
    if (!packed.ok) return { code: 1, lines: ['没有打包：MotionGit 的检查没有通过。', ...packed.problems.map(problemLine)] };
    return { code: 0, lines: [`→ ${out}  ${sizeText(packed.size)}  sha256 ${packed.sha256}`, ...packed.problems.map(problemLine)] };
  }

  /* publish */
  const providers = await import('../studio/server/providers/motiongit.mjs');
  const version = deps.version ?? JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  const api = templateApi({ key: deps.key ?? (() => providers.accountKey()), base: deps.base ?? providers.apiBase(), client: `adudir/${version}`, fetch: deps.fetch });
  const scratch = mkdtempSync(join(tmpdir(), 'adudir-template-publish-'));
  try {
    const guideSummary = state.summary ?? '';
    const meta = metadataOf({ title: o.title ?? state.name ?? '', description: o.description ?? guideSummary, category: o.category, tags: o.tags });
    const paidAllowed = o.price !== undefined ? await api.paidTemplatesAvailable() : false;
    const pricing = pricingOf(o.price !== undefined ? { mode: 'paid', amount: o.price } : { mode: 'free' }, paidAllowed);
    let cover = null;
    if (typeof o.cover === 'string') {
      const ext = extname(o.cover).toLowerCase(), mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ['.jpg', '.jpeg'].includes(ext) ? 'image/jpeg' : null;
      if (!mime) return { code: 2, lines: ['--cover: a PNG, JPEG or WebP picture'] };
      cover = { mime, bytes: readFileSync(resolve(o.cover)) };
    }
    const file = join(scratch, packageName(state));
    const packed = await packTemplate(root, file);
    if (!packed.ok) return { code: 1, lines: ['没有上传：MotionGit 的检查没有通过。', ...packed.problems.map(problemLine)] };
    const lines = [`打包：${packageName(state)}（${sizeText(packed.size)}）`];
    const result = await publishTemplate(api, { file, meta, cover, pricing, onProgress: (p) => { if (p.stage !== 'upload') lines.push(`… ${({ check: 'MotionGit 检查中', cover: '上传封面', details: '写入名称和简介', submit: '提交' })[p.stage]}`); } });
    lines.push(`${statusText(result.status)}：${meta.title}${pricing.mode === 'paid' ? `（¥${pricing.amount_cny}）` : '（免费分享）'}`, ...(result.url ? [result.url] : []));
    return { code: 0, lines };
  } catch (e) {
    const err = /** @type {any} */ (e);
    return { code: 1, lines: [err?.message ?? String(e), ...(Array.isArray(err?.problems) ? err.problems.map(remoteProblemLine) : [])] };
  } finally { removeTree(scratch); }
}
