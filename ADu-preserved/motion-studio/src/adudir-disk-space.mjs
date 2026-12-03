// @ts-check
// 总负责 11-14 (对比窗口 #35 / #36): a whole render ran out of disk at frame 244 of 9570 (ffmpeg「No space left on
// device」), after its estimate of about 3 min 20 s had said nothing of room; it did not say where its files go or how
// big they get, and the project's cache had grown to 1.7 GB with no way to clean it but by hand.
//
// Here: how much room a render needs (the film, and its chunks while they wait to be joined), said before it starts
// when a disk has too little; a render that runs out says which disk, where its chunks are and that the same command
// goes on from them; and a project's cache, what each part holds, and the parts the engine makes again cleaned.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, rmSync, statfsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { TOOL_DIR } from './project-format.mjs';
import { leases } from './adudir-machine-queue.mjs';
import { removeTree } from './remove-tree.mjs';

/** Bits a pixel of a frame of a film takes at least, as the render encodes it: below the least seen (a talk film, 5.7 Mbps
 * at 1080 × 1440 60 fps, 0.06), so a render is never refused for room it would not have needed (23 11-14). */
export const LOW_BPP = 0.04;
/** … and at most (a grainy vlog: 54 Mbps at 1080 × 1920 30 fps, 0.87). */
export const HIGH_BPP = 1.0;
/** Room left over on a disk while rendering: the system and the other programs writing meanwhile. */
export const HEADROOM = 512 * 2 ** 20;

/** The bytes free (for this user) on the disk holding `path`, or its nearest folder that is there; null when not known. */
export function freeBytes(/** @type {string} */ path) {
  let at = path;
  while (at && !existsSync(at)) { const up = dirname(at); if (up === at) return null; at = up; }
  try { const s = statfsSync(at); return Number(s.bavail) * Number(s.bsize); } catch { return null; }
}

/** The disk `path` is on: its mount point (`df`), else the path. */
export function diskOf(/** @type {string} */ path) {
  let at = path;
  while (at && !existsSync(at)) { const up = dirname(at); if (up === at) break; at = up; }
  const r = spawnSync('df', ['-P', at], { encoding: 'utf8' });
  const line = String(r.stdout ?? '').trim().split('\n')[1] ?? '';
  const m = /\s(\/.*)$/.exec(line.replace(/^\S+(\s+\d+){3}\s+\d+%/, ''));
  return m?.[1]?.trim() || at;
}

export const gb = (/** @type {number} */ bytes) => (bytes < 2 ** 30 ? `${Math.round(bytes / 2 ** 20)} MB` : `${(bytes / 2 ** 30).toFixed(bytes >= 10 * 2 ** 30 ? 0 : 1)} GB`);

/**
 * The bytes a render of `frames` frames `w` × `h` at `fps` writes, at least and at most (an alpha film, a few times more).
 * @param {{ w: number, h: number, fps: number, frames: number, alpha?: boolean }} o
 */
export function renderBytes({ w, h, fps, frames, alpha = false }) {
  const pixels = w * h * frames * (alpha ? 3 : 1);
  void fps;
  return { low: (pixels * LOW_BPP) / 8, high: (pixels * HIGH_BPP) / 8 };
}

/**
 * What a render needs on each disk — the chunks still to draw in `work`, the film whole in `out` (both there at once
 * while it is joined) — against what is free. `refuse`: a line when even the least it could need is not there;
 * `warn`: one when what it may need is not.
 * @param {{ work: string, out: string, left: { low: number, high: number }, whole: { low: number, high: number } }} o
 * @param {(path: string) => number | null} [free] @param {(path: string) => string} [disk]
 */
export function roomFor({ work, out, left, whole }, free = freeBytes, disk = diskOf) {
  const needs = new Map();
  for (const [path, bytes, what] of /** @type {const} */ ([[work, left, 'chunks'], [out, whole, 'film']])) {
    const d = disk(path), was = needs.get(d) ?? { low: 0, high: 0, path, what: [] };
    needs.set(d, { low: was.low + bytes.low, high: was.high + bytes.high, path: was.path, what: [...was.what, what] });
  }
  let refuse = null, warn = null;
  for (const [d, n] of needs) {
    const has = free(n.path);
    if (has == null) continue;
    const where = n.what.length > 1 ? `成片和中间片段都写在 ${d}` : n.what[0] === 'film' ? `成片写在 ${d}` : `中间片段写在 ${d}`;
    if (has < n.low + HEADROOM) {
      refuse = `磁盘空间不够：${where}，这次至少要 ${gb(n.low + HEADROOM)}（成片约 ${gb(whole.low)} 起，渲完合并前中间片段同样大），现在只剩 ${gb(has)}，还差 ${gb(n.low + HEADROOM - has)}。`;
      break;
    }
    if (has < n.high + HEADROOM) warn = `磁盘空间可能不够：${where}，画面细节多时最多要 ${gb(n.high + HEADROOM)}，现在剩 ${gb(has)}；渲到一半写满会停下，已渲好的片段会保留，腾出空间后再跑同一条命令接着渲。`;
  }
  return { refuse, warn };
}

/** Whether an error is a disk that filled up. */
export const outOfSpace = (/** @type {unknown} */ e) => /No space left on device|ENOSPC/i.test(String(/** @type {any} */ (e)?.message ?? e) + String(/** @type {any} */ (e)?.code ?? ''));

/* ------------------------------------------------------------------------------------------------------------ cache */

/** The parts of a project's cache (`.adudir-motion/cache/<name>`), what each holds, and whether the engine makes it again. */
/* `live`: read while a render, an export or the preview plays (cleaned then, a video the page opens again is gone:
   a black frame, a failed render) */
export const CACHE_PARTS = /** @type {const} */ ({
  seek: { what: '渲染和预览用的视频副本（快速定位、按显示尺寸缩小）', again: true, live: true },
  shots: { what: '整片渲染按镜头留的片段（下次没改的镜头直接拼）', again: true, live: true },
  render: { what: '没渲完的片段（再跑同一条命令接着渲）、局部渲染的成片', again: true, live: true },
  preview: { what: '闲时预览渲好的片段', again: true, live: true },
  look: { what: 'look 截的图', again: true, live: false },
  audit: { what: 'audit 截的图', again: true, live: false },
  mixes: { what: '混好的声音', again: true, live: true },
  duck: { what: '自动压低算好的音量', again: true, live: true },
  audio: { what: '声音分析', again: true, live: true },
  frames: { what: '素材抽帧', again: true, live: false },
  pageframes: { what: '页面抽帧', again: true, live: false },
  probe: { what: '素材信息', again: true, live: true },
  voiced: { what: '配音记录', again: false, live: false },
  export: { what: '导出用的工程快照', again: false, live: false },
});

const alive = (/** @type {number} */ pid) => {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return /** @type {any} */ (e).code === 'EPERM'; }
};

/**
 * 23 11-14: who is using `root`'s cache now, a line each (none: []): a render drawing into it (its chunks' `owner`, under
 * cache/render and cache/preview), and work in the machine's queue started in the project. The desktop app having it
 * open is asked by the caller (`open`). @param {string} root @param {{ open?: string[], machine?: string }} [o]
 */
export function cacheUsers(root, { open = [], machine } = {}) {
  const out = [];
  const cache = join(root, TOOL_DIR, 'cache');
  const owners = (/** @type {string} */ dir, /** @type {number} */ depth) => {
    let names;
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      if (e.isSymbolicLink()) continue;
      if (e.isFile() && e.name === 'owner') {
        let pid = NaN;
        try { pid = Number(readFileSync(join(dir, e.name), 'utf8')); } catch { /* none */ }
        if (alive(pid)) out.push(`正在渲染（进程 ${pid}，${dir}）`);
      } else if (e.isDirectory() && depth > 0) owners(join(dir, e.name), depth - 1);
    }
  };
  for (const part of ['render', 'preview']) owners(join(cache, part), 3);
  let real = root;
  try { real = realpathSync.native(root); } catch { /* as given */ }
  for (const l of machine ? leases(machine) : leases()) {
    if (!alive(l.pid) || typeof l.cwd !== 'string') continue;
    let cwd = l.cwd;
    try { cwd = realpathSync.native(cwd); } catch { /* as written */ }
    if (cwd === real || cwd.startsWith(`${real}/`)) out.push(`机器队列里的「${l.label}」（进程 ${l.pid}）`);
  }
  for (const why of open) out.push(why);
  return [...new Set(out)];
}

/** The bytes under `dir` (links not followed). */
function bytesUnder(/** @type {string} */ dir) {
  let n = 0;
  const walk = (/** @type {string} */ at) => {
    let names;
    try { names = readdirSync(at, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      const full = join(at, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) { try { n += statSync(full).size; } catch { /* gone */ } }
    }
  };
  walk(dir);
  return n;
}

/** A project's cache, part by part, largest first. @param {string} root */
export function cacheParts(root) {
  const cache = join(root, TOOL_DIR, 'cache');
  let names = [];
  try { if (lstatSync(cache).isSymbolicLink()) return []; names = readdirSync(cache, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; }
  return names.map((name) => ({ name, bytes: bytesUnder(join(cache, name)), ...(/** @type {Record<string, { what: string, again: boolean }>} */ (CACHE_PARTS)[name] ?? { what: '', again: false }) }))
    .sort((a, b) => b.bytes - a.bytes);
}

/**
 * The parts `names` of `root`'s cache emptied ("all": every part the engine makes again); a part it does not make again
 * is refused, named; one read while rendering or playing (`live`) is refused while `users` (cacheUsers) say it is in
 * use; a cache or part that is a link is never cleaned. Returns the bytes freed by part.
 * @param {string} root @param {string[]} names @param {{ users?: string[] }} [o]
 */
export function cleanCache(root, names, { users = [] } = {}) {
  /* 23 11-14: a cache that is a link (a workspace sharing another's) is not cleaned: it would be the other's */
  const cache = join(root, TOOL_DIR, 'cache');
  try { if (lstatSync(cache).isSymbolicLink()) throw new Error(`${cache} 是链接（和别的工程共用缓存），不在这里清`); }
  catch (e) { if (/** @type {any} */ (e).code !== 'ENOENT') throw e; return []; }
  const known = cacheParts(root);
  const wanted = names.includes('all') ? known.filter((p) => p.again).map((p) => p.name) : names;
  const out = [];
  for (const name of wanted) {
    const part = /** @type {Record<string, { what: string, again: boolean }>} */ (CACHE_PARTS)[name];
    if (!part) throw new Error(`没有 ${name} 这一类缓存（可清：${Object.entries(CACHE_PARTS).filter(([, p]) => p.again).map(([n]) => n).join('、')}）`);
    if (!part.again) throw new Error(`${name}（${part.what}）清了不会自动重新生成，不清`);
    if (/** @type {any} */ (part).live && users.length) throw new Error(`${name} 正在用：${users.join('；')}。等它结束再清（look、audit、frames、pageframes 现在就能清）`);
    const dir = join(cache, name);
    try { if (lstatSync(dir).isSymbolicLink()) throw new Error(`${dir} 是链接，不在这里清`); } catch (e) { if (/** @type {any} */ (e).code === 'ENOENT') continue; throw e; }
    const bytes = known.find((p) => p.name === name)?.bytes ?? 0;
    removeTree(dir);
    out.push({ name, bytes });
  }
  return out;
}

/** What could be cleaned to make room, a line (the parts the engine makes again, 100 MB or more). @param {string} root */
export function cleanHint(root, run = 'adu-motion', { person = false } = {}) {
  const parts = cacheParts(root).filter((p) => p.again && p.bytes >= 100 * 2 ** 20);
  if (!parts.length) return '';
  const total = parts.reduce((n, p) => n + p.bytes, 0);
  /* the desktop's export: no command for the person to run; what is there is said, not how */
  if (person) return `这个工程的缓存里有 ${gb(total)} 是能重新生成的文件`;
  return `本工程缓存里能重新生成的有 ${gb(total)}（${parts.map((p) => `${p.name} ${gb(p.bytes)}`).join('、')}）：${run} cache --clean ${parts.map((p) => p.name).join(',')}`;
}
