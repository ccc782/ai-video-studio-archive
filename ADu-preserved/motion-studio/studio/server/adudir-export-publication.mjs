// All export formats write into one private, same-volume directory. Only checked outputs may leave it.
import { randomUUID } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { chmod, copyFile, link, lstat, mkdir, mkdtemp, open, readdir, readFile, realpath, rename, rm, rmdir } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { ArtifactError, artifactDigest, ensureFolder, inspectProcess, publishArtifactFile, validateVideoArtifact } from '../../src/artifact-publication.mjs';

const key = s => `${s.dev}:${s.ino}:${s.birthtimeNs}`;
const stat = file => lstat(file, { bigint: true });
const child = (root, file) => { const rel = relative(root, resolve(file)); if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || resolve(root, rel) !== resolve(file)) throw new ArtifactError('publication_path', '导出文件不属于当前任务'); return rel; };
async function exportReceiptDirectory(parent, create = false) {
  const directory = join(parent, '.adu-export-receipts');
  if (create) {
    await mkdir(directory, { recursive: true, mode: 0o700 }).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
  }
  const info = await stat(directory).catch(error => {
    if (!create && error.code === 'ENOENT') return null;
    throw error;
  });
  if (info && (!info.isDirectory() || info.isSymbolicLink() || await realpath(directory) !== directory)) {
    throw new ArtifactError('publication_receipt_location', '所选文件夹的导出回执位置无法使用，请换一个文件夹导出。');
  }
  return directory;
}

/** An export's own output is the person's file: never read-only, whatever the copy kept of its source's mode. */
const writable = async (file, info) => { if (!(info.mode & 0o200)) await chmod(file, (info.mode & 0o777) | 0o200); };
/**
 * Windows 真机 11-17 (RC4 W0094): a file copied out of the export's frozen snapshot (read-only, adudir-export-snapshots.mjs)
 * keeps its read-only attribute there (CopyFileW), and the publication's fsync, which needs a writable handle on Windows,
 * then failed with EPERM — shown as 「没有权限写入所选位置」. A copy the export makes is writable from the start.
 * @param {string} from @param {string} to @param {number} [mode] copyFile's flags
 */
export async function copyWritable(from, to, mode = 0) { await copyFile(from, to, mode); await writable(to, await lstat(to)); }
async function writableTree(folder, signal) {
  for (const name of await readdir(folder)) {
    signal?.throwIfAborted();
    const file = join(folder, name), info = await lstat(file);
    if (info.isDirectory()) await writableTree(file, signal); else if (info.isFile()) await writable(file, info);
  }
}
const syncJson = async (file, value) => { const handle = await open(file, 'wx', 0o600); try { await handle.writeFile(JSON.stringify(value)); await handle.sync(); } finally { await handle.close(); } };

// Non-native volumes may represent macOS file attributes as a separate ._<name> file.
// Check its header so an actual output whose name starts with ._ still gets validated.
async function isAppleDouble(file, name, info) {
  if (!name.startsWith('._') || !info.isFile() || info.size < 4n) return false;
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const current = await handle.stat({ bigint: true });
    if (!current.isFile() || key(current) !== key(info)) throw new ArtifactError('artifact_changed', '检查期间导出产物已被替换');
    const header = Buffer.alloc(4);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    return bytesRead === header.length && header.readUInt32BE(0) === 0x00051607;
  } finally { await handle.close(); }
}

async function inventory(root, signal) {
  const files = [], dirs = [], roots = [];
  const walk = async folder => {
    signal?.throwIfAborted();
    for (const name of (await readdir(folder)).sort()) {
      const file = join(folder, name), info = await stat(file), path = child(root, file);
      if (info.isSymbolicLink()) throw new ArtifactError('publication_symlink', '导出产物不能包含符号链接');
      if (await isAppleDouble(file, name, info)) continue;
      if (folder === root) roots.push({ name, kind: info.isDirectory() ? 'directory' : 'file', identity: key(info) });
      if (info.isDirectory()) { dirs.push({ path, identity: key(info) }); await walk(file); }
      else if (info.isFile()) files.push({ path, fileIdentity: key(info), ...(await artifactDigest(file, signal, { allowEmpty: true })) });
      else throw new ArtifactError('publication_file_type', '导出产物包含不支持的文件类型');
      if (files.length + dirs.length > 20_000) throw new ArtifactError('publication_limit', '导出文件数量过多');
    }
  };
  await walk(root); return { files, dirs, roots };
}

async function mediaProof(file, signal) {
  const ext = extname(file).toLowerCase();
  if (['.mp4', '.mov', '.webm'].includes(ext)) return validateVideoArtifact(file, { signal });
  if (['.wav', '.m4a', '.mp3', '.png', '.jpg', '.jpeg'].includes(ext)) {
    await inspectProcess('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-xerror', '-err_detect', 'explode', '-i', file, '-f', 'null', '-'], { signal, timeoutMs: 600_000 });
  }
  return artifactDigest(file, signal, { allowEmpty: true });
}

/** Crash cleanup is confined to a recorded inode and outputs still belonging to it. Unknown/replaced files survive. */
async function rollback(record, stage) {
  const parent = dirname(stage);
  for (const root of record.roots ?? []) {
    const final = join(parent, root.name);
    if (basename(root.name) !== root.name) continue;
    const info = await stat(final).catch(() => null);
    if (!info || info.isSymbolicLink()) continue;
    if (root.kind === 'directory') {
      if (key(info) === root.reservation) { await rmdir(final).catch(() => {}); continue; }
      if (key(info) !== root.identity) continue;
      const original = record.files.filter(f => f.path.startsWith(root.name + sep));
      const now = await inventory(final).catch(() => null);
      if (!now || now.files.length !== original.length || now.dirs.length !== record.dirs.filter(d => d.path.startsWith(root.name + sep)).length) continue;
      if (now.files.some(f => !original.some(o => o.path === join(root.name, f.path) && o.sha256 === f.sha256 && o.fileIdentity === f.fileIdentity))) continue;
      await rm(final, { recursive: true, force: true });
    } else {
      if (key(info) === root.reservation && info.size === 0n) { await rm(final); continue; }
      const proof = record.files.find(f => f.path === root.name);
      if (proof && key(info) === proof.fileIdentity && (await artifactDigest(final, undefined, { allowEmpty: true }).catch(() => null))?.sha256 === proof.sha256) await rm(final);
    }
  }
}

export async function recoverExportPublications(folder) {
  const parent = await realpath(folder), recovered = [];
  for (const name of await readdir(parent)) {
    if (!name.startsWith('.adu-export-') || name === '.adu-export-receipts') continue;
    const stage = join(parent, name), info = await stat(stage).catch(() => null);
    if (!info?.isDirectory() || info.isSymbolicLink()) continue;
    let record;
    try { record = JSON.parse(await readFile(join(stage, 'transaction.json'), 'utf8')); } catch { continue; }
    if (record.profile !== 'adudir.export-transaction/1' || record.stage !== key(info) || record.parent !== key(await stat(parent)) || !Number.isInteger(record.pid)) continue;
    try { process.kill(record.pid, 0); continue; } catch (error) { if (error.code !== 'ESRCH') continue; }
    let committed = record.state === 'committed';
    if (!committed && /^[a-zA-Z0-9-]+$/.test(record.id)) {
      try { const receipt = JSON.parse(await readFile(join(parent, '.adu-export-receipts', `${record.id}.json`), 'utf8')); committed = receipt.profile === 'adudir.export-receipt/1' && receipt.id === record.id && receipt.artifacts.length === record.files.length && receipt.artifacts.every(a => record.files.some(f => a.path === join(record.requestedParent ?? parent, f.path) && a.sha256 === f.sha256)); } catch { /* no commit receipt */ }
    }
    if (!committed) await rollback(record, stage);
    await rm(stage, { recursive: true, force: true });
    recovered.push({ id: record.id, state: committed ? 'committed' : record.state });
  }
  return recovered;
}

export async function createExportPublication(folder, { id = randomUUID(), signal, metadata = {} } = {}) {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new ArtifactError('publication_owner', '导出身份无效');
  signal?.throwIfAborted(); await ensureFolder(folder);
  const requestedParent = resolve(folder), parent = await realpath(folder);
  await exportReceiptDirectory(parent);
  const stage = await mkdtemp(join(parent, '.adu-export-')), content = join(stage, 'content');
  const stageIdentity = key(await stat(stage));
  let committed = false, disposed = false;
  const record = { profile: 'adudir.export-transaction/1', id, pid: process.pid, stage: stageIdentity, parent: key(await stat(parent)), requestedParent, state: 'writing', roots: [], files: [], dirs: [], metadata };
  const save = async () => { const next = join(stage, `journal-${randomUUID()}.json`); await syncJson(next, record); await rename(next, join(stage, 'transaction.json')); };
  const own = async () => { if (key(await stat(stage)) !== stageIdentity || (await realpath(stage)) !== stage) throw new ArtifactError('publication_owner_changed', '导出临时目录归属已改变'); };
  try { await mkdir(content); await save(); } catch (error) { await rm(stage, { recursive: true, force: true }); throw error; }
  const publicPath = file => join(requestedParent, child(content, file));
  return {
    directory: content,
    publicPath,
    async recordExecution(execution) { await own(); metadata.execution = execution; await save(); },
    async recordFailure(failure) {
      if (!failure.execution?.attempts?.length) return;
      await own();
      const receiptDir = await exportReceiptDirectory(parent, true);
      const file = join(stage, 'failure.json');
      await syncJson(file, { profile: 'adudir.export-failure/1', id, ...failure, metadata, finishedAt: Date.now() });
      await publishArtifactFile(file, join(receiptDir, `${id}.failed.json`));
    },
    choose(name, ext) {
      for (let index = 0; ; index++) {
        const candidate = `${name}${index ? ` ${index + 1}` : ''}${ext}`;
        if (basename(candidate) !== candidate) throw new ArtifactError('publication_path', '导出名称无效');
        if (!existsSync(join(parent, candidate)) && !existsSync(join(content, candidate))) return join(content, candidate);
      }
    },
    async publish(outputs, proofs = new Map()) {
      signal?.throwIfAborted(); await own();
      const requested = outputs.map(file => child(content, file));
      // Windows 真机 11-17 (W0094): an output left read-only (a format that copied a file as it was) would fail the writable
      // open fsync needs there with EPERM. Made writable before the inventory, so the identities it records stay true.
      if (process.platform === 'win32') await writableTree(content, signal);
      const listed = await inventory(content, signal);
      // A prior renderer receipt is reusable only for the same bytes. Every other media output is decoded here.
      for (const file of listed.files) {
        const path = join(content, file.path), known = proofs.get(path);
        const proof = known?.sha256 === file.sha256 && known.bytes === file.bytes ? known : metadata.ask?.kind === 'project' ? file : await mediaProof(path, signal);
        if (proof.sha256 !== file.sha256 || proof.bytes !== file.bytes) throw new ArtifactError('artifact_changed', '发布前导出内容发生变化');
        file.media = proof.media;
      }
      record.files = listed.files; record.dirs = listed.dirs;
      record.roots = listed.roots;
      if (!requested.length || requested.some(path => !listed.files.some(f => f.path === path) && !listed.dirs.some(d => d.path === path))) throw new ArtifactError('publication_empty', '导出没有完整产物');
      record.state = 'publishing'; await save();
      try {
        const receiptDir = await exportReceiptDirectory(parent, true);
        for (const file of record.files) {
          const path = join(content, file.path), current = await artifactDigest(path, signal, { allowEmpty: true });
          if (current.identity !== file.identity || current.sha256 !== file.sha256) throw new ArtifactError('artifact_changed', '发布前导出内容发生变化');
          // Windows 真机 11-16: FlushFileBuffers needs write access; a read-only handle fails with EPERM fsync (read-only
          // outputs were made writable before the inventory, 11-17)
          const handle = await open(path, process.platform === 'win32' ? 'r+' : 'r'); try { await handle.sync(); } finally { await handle.close(); }
        }
        for (const root of record.roots) {
          signal?.throwIfAborted(); await own();
          const from = join(content, root.name), to = join(parent, root.name);
          if (root.kind === 'file') await publishArtifactFile(from, to, { signal, onReservation: async info => { root.reservation = key(info); await save(); } });
          else {
            // Reserve with exclusive mkdir, then replace only that empty directory, never an existing user folder.
            await mkdir(to); root.reservation = key(await stat(to)); await save();
            if (key(await stat(to)) !== root.reservation) throw new ArtifactError('publication_owner_changed', '导出目标目录归属已改变');
            // Windows 真机 11-16: rename cannot replace a directory there (EPERM), not even the empty one reserved above: the
            // reservation is removed first. Anything put there meanwhile makes the rename fail; it is never replaced.
            if (process.platform === 'win32') await rmdir(to);
            await rename(from, to);
          }
        }
        const receipts = record.files.map(file => ({ profile: 'adudir.production-artifact/1', ownerId: id, path: join(requestedParent, file.path), sha256: file.sha256, bytes: file.bytes, publishedAt: Date.now(), ...(file.media ? { media: file.media } : {}) }));
        const receiptFile = join(receiptDir, `${id}.json`);
        await syncJson(join(stage, 'receipt.json'), { profile: 'adudir.export-receipt/1', id, outputs: requested.map(path => join(requestedParent, path)), artifacts: receipts, metadata });
        signal?.throwIfAborted();
        // Receipt visibility is the commit point. Cancellation after this cannot erase a finished export.
        await publishArtifactFile(join(stage, 'receipt.json'), receiptFile, { signal }); committed = true;
        record.state = 'committed'; await save().catch(() => {});
        return { outputs: requested.map(path => join(requestedParent, path)), artifacts: receipts, receiptPath: join(requestedParent, '.adu-export-receipts', `${id}.json`) };
      } catch (error) { if (!committed) await rollback(record, stage); if (error.code === 'EEXIST') throw new ArtifactError('publication_conflict', '目标已存在，请重新导出或选择新名称', { cause: error }); throw error; }
    },
    async dispose() { if (disposed) return; await own(); if (!committed) await rollback(record, stage); await rm(stage, { recursive: true, force: true }); disposed = true; },
  };
}
