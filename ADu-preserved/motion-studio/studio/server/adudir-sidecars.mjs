// ADuDir: typed edit ops for the engine's existing WebVTT and subtitle-style files.
// Caller paths are never accepted; the clip id/source and known style filename determine every write.
import { readFile, rm, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { inside } from './files.mjs';
import { parseVtt } from './transcripts.mjs';
import { checkSidecarOp } from './adudir-sidecar-ops.mjs';
import { LinkedPath, plainProjectFile } from '../../src/adudir-plain-path.mjs';
import { parseCues } from '../../src/adudir-cues.mjs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { existsSync, lstatSync } from 'node:fs';
import { writeAtomic } from './atomic.mjs';
import { fileVersion } from './adudir-file-versions.mjs';
const digest = text => text == null ? null : createHash('sha256').update(text).digest('hex').slice(0, 16);
// ADuDir: old files are bounded too, before they are read into the undo receipt.
async function readBounded(file) {
  try {
    if ((await stat(file)).size > 2 * 1024 * 1024) throw new Error('字幕文件超出读取范围');
    return await readFile(file, 'utf8');
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
export const sidecarOp = op => op.op === 'transcript' || op.op === 'captionStyle' || op.op === 'pageText' || op.op === 'cues' || op.op === 'fileText';
export function sidecarFile(root, relative) {
  if (relative !== '.adudir-motion/subtitles.json') return inside(root, relative);
  const folder = join(root, '.adudir-motion'), file = join(folder, 'subtitles.json');
  if (existsSync(folder) && (!lstatSync(folder).isDirectory() || lstatSync(folder).isSymbolicLink())) throw new Error('subtitle style directory changed');
  try { if (!lstatSync(file).isFile()) throw new Error('subtitle style file changed'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return file;
}
// ADuDir: both Error and the engine's EditError constructor are valid sidecar error types.
/** @param {string} root @param {import('./ops.mjs').FilmValue} film @param {import('./ops.mjs').Op[]} ops
 * @param {new (...args:any[])=>Error} [ErrorType] */
export async function prepareSidecars(root, film, ops, ErrorType = Error, beforeFilm = film) {
  const changes = [], paths = new Set();
  /* 总指挥 11-20: a text file written (or taken back) for an assistant is in the project's own folders — a link anywhere on
     its path, or as the file itself, refuses it (adudir-plain-path.mjs) */
  const plain = (op, relative) => {
    if (op.op !== 'fileText') return;
    try { plainProjectFile(root, relative); } catch (error) { if (error instanceof LinkedPath) throw new ErrorType(error.message, 'invalid'); throw error; }
  };
  for (const op of ops.filter(sidecarOp)) {
    const relative = checkSidecarOp(film, op, ErrorType, beforeFilm);
    plain(op, relative);   // (first: it says which part of the path is the link, where sidecarFile only says the path is not the project's)
    const file = sidecarFile(root, relative);
    if (op.op === 'transcript' && op.text != null && parseVtt(op.text).lines.some(line => line.endMs <= line.startMs || line.startMs < 0)) throw new ErrorType('WebVTT 时间无效', 'invalid');
    if (op.op === 'cues' && op.text != null) { try { parseCues(op.text); } catch (error) { throw new ErrorType(error instanceof Error ? error.message : String(error), 'invalid'); } }
    if (paths.has(file)) throw new ErrorType('一次提交重复写同一字幕源', 'invalid');
    paths.add(file);
    const before = await readBounded(file);
    if (digest(before) !== op.base) throw new ErrorType(op.op === 'pageText' ? '页面已有新修改，未覆盖当前文件' : op.op === 'fileText' ? '这个文件之后又被改过，未覆盖当前文件' : op.op === 'cues' ? '线索刚被改过（可能是助手），没有覆盖，请重新拖一次' : '字幕已有外部新修改，未覆盖当前文件', 'conflict');
    if (op.op === 'pageText' && before == null) throw new ErrorType('页面文件不存在', 'conflict');
    /* (.ts is also a video's extension: what is there now and is not text is never written over, nor kept as text to put back) */
    if (op.op === 'fileText' && before != null && before.includes('\0')) throw new ErrorType('这个位置上现在是一个不是文本的文件，没有覆盖', 'invalid');
    changes.push({ op: { ...op }, path: relative, before, after: op.text, beforeRev: digest(before), afterRev: digest(op.text) });
  }
  const written = [];
  const rollback = async () => {
    for (const change of [...written].reverse()) {
      const file = sidecarFile(root, change.path), current = await readBounded(file);
      if (digest(current) !== change.afterRev) continue;
      if (change.before == null) await rm(file, { force: true }); else await writeAtomic(file, change.before);
    }
  };
  return { changes, fileVersions: Object.fromEntries(changes.map(change => [change.path, fileVersion(change.after)])), rollback, async write() {
    for (const change of changes) {
      const file = sidecarFile(root, change.path), current = await readBounded(file);
      if (digest(current) !== change.beforeRev) throw new ErrorType('字幕在提交期间改变，未覆盖当前文件', 'conflict');
    }
    try {
      for (const change of changes) {
        const file = sidecarFile(root, change.path);
        await mkdir(dirname(file), { recursive: true });
        sidecarFile(root, change.path);
        plain(change.op, change.path);
        if (change.after == null) await rm(file, { force: true }); else await writeAtomic(file, change.after);
        written.push(change);
      }
    } catch (error) {
      await rollback();
      throw error;
    }
  } };
}
