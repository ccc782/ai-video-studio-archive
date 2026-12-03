import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { COMPOSITION_FILE, MANIFEST_FILE, ProjectFormatError, validateProjectFormat } from './project-format.mjs';

export function readProjectFormat(root) {
  const entries = readdirSync(root), file = join(root, MANIFEST_FILE);
  let manifest = null;
  if (existsSync(file)) {
    if (!lstatSync(file).isFile() || lstatSync(file).isSymbolicLink() || lstatSync(file).size > 1 << 20) throw new ProjectFormatError('project_manifest_invalid', 'motion.json 必须是工程内的普通文件，且不超过 1 MiB');
    try { manifest = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new ProjectFormatError('project_manifest_invalid', 'motion.json 无法解析，请修正格式声明'); }
  }
  const result = validateProjectFormat(manifest, entries);
  const entry = lstatSync(join(root, COMPOSITION_FILE));
  if (!entry.isFile() || entry.isSymbolicLink()) throw new ProjectFormatError('project_entry_invalid', 'composition.html 必须是工程内的普通文件');
  return result;
}

export function rejectLegacyProject(root) {
  if (!existsSync(root)) return;
  const names = readdirSync(root), old = names.some(name => name.toLowerCase() === 'film.html');
  if (old || names.includes('.film')) throw new ProjectFormatError(old && names.includes(COMPOSITION_FILE) ? 'project_entry_conflict' : 'project_legacy', '发现已停用的旧工程入口，请按新格式重新建立工程');
}
