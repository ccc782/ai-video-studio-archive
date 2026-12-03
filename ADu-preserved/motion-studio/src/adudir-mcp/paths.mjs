// @ts-check
// ADuDir C16 (AD-15): the project the tool bridge serves, and nothing else. Every path a tool is given is the project's:
// resolved against it, and refused when it leaves it (.., an absolute path elsewhere, a link pointing out).
import { guidanceText } from '../guidance/route.mjs';
import { existsSync, realpathSync } from 'node:fs';
import { linkAllowed } from '../media-links.mjs';
import { readReferences, refLink, REF_DIR } from '../adudir-ref-folders.mjs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

export class OutsideProject extends Error {}

/** The project folder (a folder with composition.html), as its real path. @param {string} dir */
export function projectRoot(dir) {
  const root = realpathSync(resolve(dir));
  if (!existsSync(join(root, 'composition.html'))) throw new Error(`${root}: no composition.html (adu-motion mcp --project <the project's folder>)`);
  return root;
}

/**
 * `path` (relative to the project, or absolute in it) as a real path inside `root`; throws OutsideProject otherwise.
 * A path that does not exist yet is checked by the nearest folder of it that does (a link there cannot lead out).
 * @param {string} root @param {string} path
 */
export function inside(root, path) {
  if (typeof path !== 'string' || !path.trim() || path.includes('\0')) throw new OutsideProject('a path in the project is needed');
  const wanted = isAbsolute(path) ? resolve(path) : resolve(root, path);
  let probe = wanted;
  while (!existsSync(probe) && dirname(probe) !== probe) probe = dirname(probe);
  const real = join(realpathSync(probe), relative(probe, wanted));
  const rel = relative(root, real);
  if (rel === '' ) return root;
  if (rel.startsWith('..') || isAbsolute(rel) || rel.split(sep)[0] === '..') throw new OutsideProject(`${path}: outside the project (${root}); the tools read and write the project only`);
  return real;
}

/** `path` as the project names it (forward slashes, relative). @param {string} root @param {string} path */
export const projectPath = (root, path) => relative(root, inside(root, path)).split(sep).join('/');

const under = (/** @type {string} */ base, /** @type {string} */ p) => { const back = relative(base, p); return !back || (back.split(sep)[0] !== '..' && !isAbsolute(back)); };

/**
 * 用户 11-13 (引用文件夹, adudir-ref-folders.mjs): `path` to READ — the project's (as `inside`), or a file of one of its
 * reference folders: named through the project (`assets/ref/r1/EP31/final.mp4`) or by where the folder is, and really
 * in that folder (a link in it that leads out is not), the folder one the person linked on this computer. Never for a
 * path written to: those stay `inside`. Returns the real path. @param {string} root @param {string} path
 */
export function readable(root, path) {
  try { return inside(root, path); } catch (e) {
    if (!(e instanceof OutsideProject)) throw e;
    const wanted = isAbsolute(path) ? resolve(path) : resolve(root, path);
    let real;
    try { real = realpathSync(wanted); } catch { throw e; }
    const lexical = relative(root, wanted).split(sep).join('/');
    for (const ref of readReferences(root)) {
      let base;
      try { base = realpathSync(refLink(root, ref.id)); } catch { continue; }
      if (!linkAllowed(base) || !under(base, real)) continue;
      if (lexical === `${REF_DIR}/${ref.id}` || lexical.startsWith(`${REF_DIR}/${ref.id}/`) || under(base, wanted)) return real;
    }
    // 总指挥 11-21: why, and how the file gets into the project (this route's words, guidance/)
    throw new OutsideProject(guidanceText().readOutside(path));
  }
}

/** `path` to read, as the project names it: a reference folder's file as `assets/ref/<id>/…`. @param {string} root @param {string} path */
export function readablePath(root, path) {
  try { return projectPath(root, path); } catch (e) {
    if (!(e instanceof OutsideProject)) throw e;
    const real = readable(root, path);
    for (const ref of readReferences(root)) {
      let base;
      try { base = realpathSync(refLink(root, ref.id)); } catch { continue; }
      if (under(base, real)) return [REF_DIR, ref.id, ...relative(base, real).split(sep).filter(Boolean)].join('/');
    }
    throw e;
  }
}
