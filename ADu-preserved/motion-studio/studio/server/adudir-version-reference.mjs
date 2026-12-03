// @ts-check
// ADuDir: bounded, read-only historic source context. No restore snapshots, authored writes or media copies.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { open, lstat } from 'node:fs/promises';
import { withHistoryRepo, HistoryError } from './history.mjs';
import { readVersion, readBlobs, mediaPath } from './history-store.mjs';
import { assertHistoryPath } from './adudir-history-portable.mjs';

const PAGE = 40, CHARS = 16384, MAX_TEXT = 5 * 1024 ** 2;
const textFile = (/** @type {string} */ path) => /\.(?:html?|[cm]?js|css|json|svg|vtt|srt|txt|md|ts|tsx|jsx)$/i.test(path);
/** @type {(message:string,status?:number)=>never} */
const fail = (/** @type {string} */ message, status = 400) => { throw new HistoryError(message, status, 'reference'); };
const fileSize = (/** @type {import('./history-store.mjs').Entry} */ entry) => { const size = entry.media?.size ?? entry.size; if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) fail('历史文件大小无效',409); return size; };
/** @param {string} root @param {string} commit @param {{path?:string;offset?:number;filesOffset?:number;metadataOnly?:boolean}} [options] */
export async function readNativeVersionReference(root, commit, options = {}) {
  if (typeof commit !== 'string' || !/^[a-f0-9]{40}$/.test(commit)) fail('请选择有效版本');
  if (!options || typeof options !== 'object' || Array.isArray(options)) fail('版本引用参数无效');
  const { path = 'composition.html', offset = 0, filesOffset = 0, metadataOnly = false } = options;
  if (typeof path !== 'string' || !Number.isSafeInteger(offset) || offset < 0 || offset > MAX_TEXT
    || !Number.isSafeInteger(filesOffset) || filesOffset < 0 || filesOffset > 20000 || typeof metadataOnly !== 'boolean') fail('版本引用参数无效');
  assertHistoryPath(path);
  return withHistoryRepo(root, async repo => {
    let reachable;
    try { reachable = (await repo.git(['for-each-ref', '--count=1', '--format=%(objectname)', '--contains=' + commit, 'refs/heads/', 'refs/tags/', 'refs/adudir-motion/parked/'])).trim(); }
    catch { fail('版本不在当前工程历史中', 404); }
    if (!reachable) fail('版本不在当前工程历史中', 404);
    const version = await readVersion(repo, commit);
    if (!version.has('composition.html') || version.size > 20000) fail('版本不是可引用的 Motion 工程或文件过多', 409);
    for (const [name, entry] of version) {
      assertHistoryPath(name);
      if (!['100644', '100755'].includes(entry.mode)) fail('历史版本包含链接', 409);
      fileSize(entry);
    }
    const entries = [...version].sort(([a], [b]) => a === b ? 0 : a === 'composition.html' ? -1 : b === 'composition.html' ? 1 : a.localeCompare(b, 'en'));
    if (filesOffset > entries.length) fail('版本文件页码越界');
    const info = (await repo.git(['show', '-s', '--format=%ct%x00%s', commit])).trim(), separator = info.indexOf('\0');
    const epoch = Number(info.slice(0, separator)) * 1000, rawMessage = info.slice(separator + 1).replace(/[\x00-\x1f\x7f]/g, ' ');
    let pathBudget = 0;
    const listed = entries.slice(filesOffset, filesOffset + PAGE).filter(([path]) => { pathBudget += path.length; return pathBudget <= 8192; });
    const files = listed.map(([path, entry]) => ({
      path, objectId: entry.oid, bytes: fileSize(entry),
      kind: textFile(path) ? 'text' : entry.media ? 'media' : 'other', ...(entry.media ? { sha256: entry.media.sha256 } : {}),
    }));
    let content = null;
    if (!metadataOnly) {
      const entry = version.get(path);
      if (!entry) fail('文件不在这个版本中', 404);
      const size = fileSize(entry), identity = { path, objectId: entry.oid, bytes: size };
      if (!textFile(path) || size > MAX_TEXT) content = { ...identity, available: false, reason: textFile(path) ? 'large' : 'media' };
      else {
        let bytes;
        if (entry.media) {
          const file = mediaPath(repo.gitDir, entry.media.sha256), handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch(() => fail('历史源文件无法读取或已损坏', 409));
          try {
            const before = await handle.stat({ bigint: true });
            if (!before.isFile() || before.size !== BigInt(size)) fail('历史源文件已损坏', 409);
            const data = Buffer.alloc(size + 1); let read = 0;
            while (read < data.length) { const part = await handle.read(data, read, data.length - read, read); if (!part.bytesRead) break; read += part.bytesRead; }
            const after = await handle.stat({ bigint: true }), current = await lstat(file, { bigint: true });
            if (read !== size || before.size !== after.size || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs
              || before.ino !== current.ino || before.dev !== current.dev || current.mtimeNs !== after.mtimeNs || current.ctimeNs !== after.ctimeNs) fail('历史源文件读取期间发生变化', 409);
            bytes = data.subarray(0, read);
            if (createHash('sha256').update(bytes).digest('hex') !== entry.media.sha256) fail('历史源文件摘要不一致', 409);
          } finally { await handle.close(); }
        } else {
          bytes = (await readBlobs(repo, [entry.oid])).get(entry.oid);
          if (!bytes || bytes.length !== size || createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex') !== entry.oid) fail('历史源文件摘要不一致', 409);
        }
        let text;
        try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* binary content is metadata-only */ }
        if (text === undefined || text.includes('\0')) content = { ...identity, available: false, reason: 'binary' };
        else {
          if (offset > text.length || offset && /[\uDC00-\uDFFF]/.test(text[offset])) fail('源码页码越界或位于字符内部');
          let end = Math.min(text.length, offset + CHARS);
          if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
          content = { ...identity, available: true, text: text.slice(offset, end), offset, next: end < text.length ? end : null, totalCharacters: text.length, unit: 'utf16' };
        }
      }
    }
    return { schema: 'adudir.motion.version/1', commit, message: rawMessage.slice(0, 120), messageTruncated: rawMessage.length > 120,
      at: Number.isFinite(epoch) && Math.abs(epoch) <= 8640000000000000 ? epoch : 0,
      totalFiles: entries.length, filesOffset, files, nextFiles: filesOffset + files.length < entries.length ? filesOffset + files.length : null, content };
  });
}
