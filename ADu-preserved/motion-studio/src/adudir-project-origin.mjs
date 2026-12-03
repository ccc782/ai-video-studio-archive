// @ts-check
/**
 * Whether a project was made from a template (DECISIONS 41, the person 11-12, c5): only work made from scratch may be
 * saved as a template (.motion) or uploaded to MotionGit — a blank project's, the 「根据参考视频制作模板」 one's included.
 * Anything a template made, open or closed source, may not: a template card's 「使用模板」, a template .motion opened, AI
 * 一键成片 / the template expert, a closed-source (private AI) template, a VLOG cut on a style template, the deep
 * production running a template into the project.
 *
 * Said by the project itself, in two ways that back each other:
 *   - its record, written as it is made (motion.json project.origin: { made: 'template' | 'scratch' }) and carried by
 *     every save (project-format.mjs); 'template' is never taken back;
 *   - what a template leaves in it, which a project without a record (an older one) is judged by as well: motion.json
 *     project.source; an opened template in template/ (its integrity.json, the editor's shim beside its entry, a
 *     downloader's key file, or the film playing a page inside it — the author's own scaffold has none of these); the
 *     template assistant's state (motion-assistant/state.json naming a template) and its instances (motion-instances/);
 *     a private AI source (private-ai-source/, private-ai-pages/); a closed template's sealed instance (.adudir-motion/sealed/); a VLOG style (assets/style/, .adudir-motion/vlog-scenes.json);
 *     the template tools' instances and pages (.adudir-motion/templates/*\/template.json with an instance, pages/template-*,
 *     renders/t<n>-*).
 * Either is enough: a record taken out of motion.json leaves the rest, and the rest cleaned away leaves the record (and
 * the desktop's own list, template-origins in electron/motion-editor).
 */
import { existsSync, lstatSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** What a project made from a template is told, wherever it asks (the desktop, the deep production, adu-motion). */
export const FROM_TEMPLATE_MESSAGE = '这个工程是用模板做的，不能再保存成新模板，也不能上传到 MotionGit；想做自己的模板，可以新建一个空白工程从头做。';
const SHIM_FILE = '__motion_film_shim.js';
const PERSONAL_KEY_FILE = 'motiongit.key.json';

/** @param {string} file */
function json(file) {
  try { const info = lstatSync(file); if (!info.isFile() || info.size > 8 * 1024 * 1024) return null; return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}
/** @param {string} p */
const isDir = (p) => { try { const i = lstatSync(p); return i.isDirectory() && !i.isSymbolicLink(); } catch { return false; } };
/** @param {string} dir @returns {string[]} */
const names = (dir) => { try { return readdirSync(dir); } catch { return []; } };
/** @param {string} dir @param {string} name @param {number} depth */
function findFile(dir, name, depth) {
  if (depth < 0) return false;
  for (const e of (() => { try { return readdirSync(dir, { withFileTypes: true }); } catch { return []; } })()) {
    if (e.isFile() && e.name === name) return true;
    if (e.isDirectory() && !e.isSymbolicLink() && findFile(join(dir, e.name), name, depth - 1)) return true;
  }
  return false;
}

/**
 * @param {string} root the project
 * @returns {{ templated: boolean, why: string[] }} why: what said so (empty when made from scratch)
 */
export function projectOrigin(root) {
  /** @type {string[]} */
  const why = [];
  const manifest = json(join(root, 'motion.json'));
  const project = manifest?.project;
  if (project?.origin?.made === 'template') why.push(`origin:${project.origin.why ?? 'template'}`);
  if (project?.source && typeof project.source === 'object') why.push(`source:${project.source.kind ?? 'unknown'}`);
  /* an opened template in template/ (the author's own scaffold carries none of these) */
  const template = join(root, 'template');
  if (isDir(template)) {
    let composition = '';
    try { composition = readFileSync(join(root, 'composition.html'), 'utf8'); } catch { /* none */ }
    if (existsSync(join(template, 'integrity.json')) || existsSync(join(template, PERSONAL_KEY_FILE)) || findFile(template, SHIM_FILE, 4)
      || /\b(?:src|href)\s*=\s*["'](?:\.\/)?template\//i.test(composition)) why.push('template-instance');
  }
  const assistant = json(join(root, 'motion-assistant', 'state.json'));
  if (assistant && (assistant.snapshot?.template || assistant.template || assistant.snapshot?.expertIdentity)) why.push('template-assistant');
  if (names(join(root, 'motion-instances')).length) why.push('template-instances');
  if (isDir(join(root, 'private-ai-source')) || isDir(join(root, 'private-ai-pages'))) why.push('private-ai');
  /* a closed template's instance, sealed in the project (C19 phase 2: adudir-sealed.mjs) */
  if (names(join(root, '.adudir-motion', 'sealed')).length) why.push('closed-template');
  if (isDir(join(root, 'assets', 'style')) || existsSync(join(root, '.adudir-motion', 'vlog-scenes.json'))) why.push('vlog-style');
  const tools = join(root, '.adudir-motion', 'templates');
  if (names(tools).some((id) => json(join(tools, id, 'template.json'))?.instance)) why.push('template-tools');
  if (names(join(root, 'pages')).some((n) => /^template-\d+-/.test(n))) why.push('template-page');
  if (names(join(root, 'renders')).some((n) => /^t\d+-/.test(n))) why.push('template-render');
  return { templated: why.length > 0, why };
}

/**
 * The project's record of how it was made, written as it is made (and 'template' when a template is put into a project
 * made from scratch): never taken from 'template' back to 'scratch'.
 * @param {string} root @param {'template' | 'scratch'} made @param {string} [why] what made it so (a template's kind)
 */
export function markProjectOrigin(root, made, why) {
  const file = join(root, 'motion.json');
  const manifest = json(file);
  if (!manifest?.project || typeof manifest.project !== 'object') return false;
  const prior = manifest.project.origin;
  if (prior?.made === 'template' || (prior?.made === made)) return false;
  manifest.project.origin = { made, ...(why ? { why } : {}), at: new Date().toISOString() };
  const part = `${file}.${process.pid}.origin`;
  writeFileSync(part, JSON.stringify(manifest, null, 2));
  renameSync(part, file);
  return true;
}
