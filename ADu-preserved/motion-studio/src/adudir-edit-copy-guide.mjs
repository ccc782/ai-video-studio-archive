import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { publicProductionGuide } from './adudir-template-production.mjs';

// Only the public guide of a page template imported into an edit copy. Personal deliveries
// and authored templates have their own readers. Never follow a link outside the copy.
function json(root, relative, max = 2 * 1024 * 1024) {
  const file = join(root, relative);
  if (realpathSync(file) !== file) return null;
  const stat = lstatSync(file);
  return stat.isFile() && stat.size <= max ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

/** @param {string} workspace */
export function editCopyGuide(workspace) {
  try {
    const root = realpathSync(workspace);
    const source = json(root, 'motion.json')?.project?.source;
    if (source?.kind !== 'motiongit-template') return null;
    const dir = join(root, 'template');
    const manifest = json(dir, 'motion.json');
    if (manifest?.format !== 'motiongit-template' || manifest.packageProfile === 'personal-download-v1') return null;
    const reference = manifest.ai?.guide ?? 'guide.json';
    /* 用户反馈 B261120-26、B261120-03、B261118-46、B261118-71（定制模板「闪机侠 · 科技评测」）: a local author package opened
       with no page that can play yet (the app wrote `project.source.entry: null`, motion-sessions.ts
       templateNeedsPreparation). Its pages draw only after the package's own program has made this episode's data
       (the adapter named in its manifest), and the app does not run a package's unsigned program. */
    /* What the note for an assistant names of such a package: only plain paths inside it and platform names it lists —
       never its free text (a package is someone else's file; its words are read by the assistant as data, from the file). */
    const packagePath = (/** @type {unknown} */ value) => typeof value === 'string' && /^[\w./-]{1,120}$/.test(value)
      && !value.split('/').some(part => !part || part === '..' || part.startsWith('.')) ? value : undefined;
    const isFile = (/** @type {string} */ relative) => { try { const file = join(dir, relative); return realpathSync(file) === file && lstatSync(file).isFile(); } catch { return false; } };
    const program = packagePath(manifest.runtime?.entry);
    const doc = [manifest.ai?.entry, 'README.md'].map(packagePath).find(path => path && /\.(?:md|txt)$/i.test(path) && isFile(path));
    const platforms = Array.isArray(manifest.runtime?.platforms) ? manifest.runtime.platforms.filter((/** @type {unknown} */ name) => ['macos', 'windows', 'linux'].includes(/** @type {string} */ (name))) : [];
    const result = { name: typeof manifest.template?.name === 'string' ? manifest.template.name : undefined,
      version: typeof manifest.template?.version === 'string' ? manifest.template.version : undefined, guide: null,
      ...(source.entry === null ? { needsPreparation: { ...(program ? { program } : {}), ...(doc ? { doc } : {}), ...(platforms.length ? { platforms } : {}) } } : {}) };
    if (typeof reference !== 'string' || !/\.json$/i.test(reference) || /[\\:\x00-\x1f]/.test(reference)
      || reference.split('/').some(part => !part || part.startsWith('.') || part.toLowerCase() === 'personal')) return result;
    let guide;
    try { guide = json(dir, reference); } catch { return result; }
    return { ...result, guide: publicProductionGuide(guide) };
  } catch { return null; }
}

/** The currently selected personal delivery, including on an older saved project.
 * Only the public template identity is used in the model's note. @param {string} workspace */
export function selectedPersonalTemplate(workspace) {
  try {
    const root = realpathSync(workspace);
    const saved = json(root, 'motion-assistant/state.json', 16 * 1024 * 1024);
    const template = saved?.snapshot?.template;
    if (saved?.profile === 'adudir.template-assistant/1' && typeof template?.name === 'string' && typeof template.version === 'string') {
      return { name: template.name.slice(0, 120), version: template.version.slice(0, 120) };
    }
  } catch { /* the template has no production record yet */ }
  return null;
}
