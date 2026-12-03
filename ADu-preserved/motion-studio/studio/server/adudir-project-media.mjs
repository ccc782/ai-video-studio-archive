// @ts-check
// ADuDir: native media discovery includes nested template assets, never code/tool state or unapproved links.
import { readdir, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { clipKind } from '../../src/film-doc.mjs';
import { FileError, readable } from './files.mjs';
import { isRefPath } from '../../src/adudir-ref-folders.mjs';

/** @param {string} root */
export async function listProjectMedia(root) {
  /** @type {{ path: string, kind: string, size: number, mtime: number, added: number }[]} */
  const files = [];
  /** @type {string[]} */
  const folders = [];
  let visited = 0;
  /** @param {string} directory @param {string} prefix @param {Set<string>} parents */
  async function walk(directory, prefix, parents) {
    const physical = await realpath(directory);
    if (parents.has(physical)) return; // A directory alias must not recursively list itself.
    if (parents.size >= 128) throw new FileError('素材目录层级过深，未返回不完整的素材列表');
    const ancestors = new Set([...parents, physical]);
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || ['node_modules', '__pycache__'].includes(entry.name)) continue;
      if (++visited > 50_000) throw new FileError('工程文件过多，未返回不完整的素材列表');
      const relative = prefix + entry.name;
      /* 用户 11-13: a reference folder (assets/ref/<id>) is browsed in its own panel, not listed here (a folder of earlier
         films would fill the list, and past 50 000 files fail it) */
      if (isRefPath(relative)) continue;
      // A filesystem name is literal: '#' and '?' in it are not URL fragments.
      const kind = clipKind('media' + entry.name.slice(entry.name.lastIndexOf('.')));
      if (entry.isFile() && (!kind || kind === 'page')) continue;
      // Use the engine's serving boundary, including only explicitly approved assets/ links outside the project.
      let absolute;
      try { absolute = readable(root, relative); } catch { continue; }
      let info;
      try { info = await stat(absolute); } catch (error) {
        if (/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') continue;
        throw error;
      }
      if (info.isDirectory()) {
        folders.push(relative);
        await walk(join(directory, entry.name), relative + '/', ancestors);
        continue;
      }
      if (!info.isFile() || !kind || kind === 'page') continue;
      files.push({ path: relative, kind: kind === 'still' ? 'image' : kind === 'sound' ? 'audio' : kind,
        size: info.size, mtime: Math.round(info.mtimeMs), added: Math.round(info.mtimeMs) });
    }
  }
  await walk(root, '', new Set());
  return { files: files.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true })), folders: folders.sort() };
}
