/**
 * 清掉模板实例里的 Python 导入缓存（__pycache__ 文件夹、.pyc / .pyo 文件）。
 *
 * 模板的 helper 只把它列出的环境变量传给自己起的 Python，PYTHONDONTWRITEBYTECODE 到不了那里；模板自己装的 venv
 * 也没有应用放的 .pth。Python 一旦在实例的 adapter/ 里写下 __pycache__，模板的完整性检查（MotionGit split-root）
 * 之后每一步都会拒绝：「cache or secret path rejected: 'adapter/__pycache__'」，而且旧版本留下的会一直留着。
 * 签名的模板里本来就没有这些文件，删掉只会让 Python 下次重新编译，不影响结果。
 *
 * 只看实例自己的文件夹：符号链接 / junction 一律不进（不碰链接指向的用户文件），node_modules 和 .git 不看。
 * 出错不抛：清不掉时模板自己的检查会照常说明。
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { removeTree } from './remove-tree.mjs';

const SKIPPED = new Set(['node_modules', '.git']);
/** 最多看这么多个条目，避免实例异常庞大时卡住一步 */
const MAX_ENTRIES = 200_000;

/**
 * @param {string} root 模板实例目录
 * @returns {number} 删掉的条目数（文件夹算一个）
 */
export function clearPythonCaches(root) {
  let removed = 0, seen = 0;
  const pending = [root];
  while (pending.length && seen < MAX_ENTRIES) {
    const dir = /** @type {string} */ (pending.pop());
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (++seen > MAX_ENTRIES) break;
      // Windows 上 junction 也报告为符号链接：不跟进
      if (entry.isSymbolicLink()) continue;
      const at = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '__pycache__') { try { removeTree(at); removed++; } catch { /* 留给模板自己的检查说明 */ } }
        else if (!SKIPPED.has(entry.name)) pending.push(at);
      } else if (entry.name === '__pycache__' || /\.py[co]$/i.test(entry.name)) {
        try { removeTree(at); removed++; } catch { /* 同上 */ }
      }
    }
  }
  return removed;
}

/**
 * helper 命令参数里 `--instance` 后面的实例目录；没有就是 null。
 * @param {readonly unknown[]} args
 */
export function instanceOfArgs(args) {
  const at = args.indexOf('--instance');
  const value = at >= 0 ? args[at + 1] : undefined;
  return typeof value === 'string' && value ? value : null;
}
