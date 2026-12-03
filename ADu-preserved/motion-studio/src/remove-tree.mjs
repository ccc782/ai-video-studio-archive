/**
 * 不跟进链接的目录删除（引擎这边的一份；应用主进程用 electron/remove-tree.mjs，两份同一个语义，
 * electron/remove-tree.test.mjs 用同一组用例测两份）。
 *
 * 不能用 rmSync(dir, { recursive: true })：引擎在 Electron 45 自带的 Node 24.22.0 下运行，在 Windows 上做同步递归删除时
 * 会顺着目录里的 junction 删掉链接目标里的文件（Windows 窗口 11-20 真机确认，W0161）。工程目录里的 assets/ref/<id>
 * 就是指向用户素材文件夹的 junction。这里的链接只摘掉链接本身，绝不进入链接指向的目录。路径不存在时什么也不做。
 */
import { lstatSync, readdirSync, rmdirSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

/** @param {string} target */
export function removeTree(target) {
  const st = lstatSync(target, { throwIfNoEntry: false });
  if (!st) return;
  if (st.isSymbolicLink()) { try { unlinkSync(target); } catch { rmdirSync(target); } return; }
  if (!st.isDirectory()) { rmSync(target, { force: true }); return; }
  for (const name of readdirSync(target)) removeTree(join(target, name));
  rmdirSync(target);
}
