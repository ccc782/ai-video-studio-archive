// @ts-check
/**
 * 总指挥 11-20: 「写入前必须按真实路径校验落点仍在工程工作区内，路径中任何一段是符号链接/junction 就拒绝（不要通过链接
 * 写到工程外）」 — a text file an assistant writes lands in the project's own folders and nowhere else.
 *
 * The tools' paths were already kept inside the project by their real path (a link leading out was refused). That is
 * not enough for a write: a project may hold links by design (footage linked instead of copied, reference folders), and
 * a link to another place inside the project is still a place the path does not say. So, for a file that is written:
 * every part of its path under the project that exists is looked at as it is (lstat) — a symbolic link or a junction
 * anywhere on the way, or as the file itself, refuses the write; so does a part that is not a folder. The parts that do
 * not exist yet are made as plain folders by the writer.
 */
import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

export class LinkedPath extends Error {}

/**
 * `rel` (the project's own spelling: `/` between parts, no `..`) as a file to write under `root`.
 * @param {string} root the project folder @param {string} rel @returns {string} the absolute path to write
 */
export function plainProjectFile(root, rel) {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) throw new LinkedPath(`${rel}: 不是工程里的路径，没有写入`);
  const parts = rel.split(/[\\/]/);
  if (parts.some((part) => !part || part === '.' || part === '..')) throw new LinkedPath(`${rel}: 不是工程里的路径，没有写入`);
  const base = realpathSync(root);
  let at = base;
  for (let i = 0; i < parts.length; i++) {
    at = join(at, parts[i]);
    const info = lstatSync(at, { throwIfNoEntry: false });
    if (!info) break;   // from here on nothing exists: plain folders are made, the file is new
    if (info.isSymbolicLink()) throw new LinkedPath(`${rel}: 路径里的「${parts.slice(0, i + 1).join('/')}」是一个链接，没有写入。助手只写工程自己文件夹里的文件，不通过链接写到别处`);
    if (i < parts.length - 1 ? !info.isDirectory() : !info.isFile()) throw new LinkedPath(`${rel}: 路径里的「${parts.slice(0, i + 1).join('/')}」不是${i < parts.length - 1 ? '文件夹' : '普通文件'}，没有写入`);
  }
  const file = join(base, ...parts), back = relative(base, file);
  if (!back || back.split(sep)[0] === '..' || isAbsolute(back)) throw new LinkedPath(`${rel}: 不是工程里的路径，没有写入`);
  return file;
}
