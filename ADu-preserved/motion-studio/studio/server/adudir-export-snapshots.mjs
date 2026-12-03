// ADuDir: a source is hashed once, copied into an immutable content object, then referenced by export snapshots.
// Only our sealed objects may be linked. Mutable project media are never hard-linked into a snapshot or cache.
import { constants, createReadStream, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { chmod, copyFile, link, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { artifactDigest, publishArtifactFile } from '../../src/artifact-publication.mjs';
import { MANIFEST_FILE, TOOL_DIR } from '../../src/project-format.mjs';
import { linkAllowed, readableLink } from '../../src/media-links.mjs';
import { linkedSample } from '../../src/adudir-linked-identity.mjs';
import { readReferences, REF_DIR } from '../../src/adudir-ref-folders.mjs';
import { FILM_FILE, readFilmFile } from '../../src/film-doc.mjs';
import { filmClosure, projectPath } from './closure.mjs';
// Native .motion projects already admit 20,000 files / 4 GiB. A prepared
// 90-second template alone can contain more than 5,000 real source frames.
const MAX_FILES = 20000, MAX_BYTES = 4 * 1024 ** 3, MAX_CACHE = 8 * 1024 ** 3;
const MAX_MANIFEST_BYTES = 16 * 1024 ** 2;
const PROFILE = 'adudir.export-snapshot/3', HEX = /^[a-f0-9]{64}$/;
/* ADuDir: footage the person linked from elsewhere (media-links.mjs: a link in assets/ to a place they linked) is
   referenced, not copied: a VLOG's 4K footage is tens of GB. It is the same file when its size, version, inode and
   the hash of its first and last 8 MiB are; a link where links cannot be made (Windows without developer mode) is
   copied like any file, under the same limit. */
const LINKS_HERE = process.platform !== 'win32';
// ADuDir: vlog-scenes.json says a film is a VLOG's (a layered export's default; exports.mjs layeredExport).
// c5 11-12: a closed template's instance (index and blobs, sealed as kept) renders from the snapshot as from the project
const settings = new Set(['settings.json', 'subtitles.json', 'vlog-scenes.json', 'sealed']);
const identity = info => `${info.dev}:${info.ino}:${info.size}:${info.mtimeNs}:${info.ctimeNs}`;
const directoryIdentity = info => `${info.dev}:${info.ino}:${info.birthtimeNs}`;
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; } };
const pause = ms => new Promise(done => setTimeout(done, ms));
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const NO_LINK = new Set(['ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EPERM', 'EXDEV', 'EMLINK']);
// Compare canonical paths without folding case, since NTFS directories can be case-sensitive.
const within = (root, path) => path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
const referenceFolder = name => name.split('/', 3).join('/');

/** The hash of a file's size and its first and last 8 MiB (adudir-linked-identity.mjs, shared with a saved .motion). */
const sampleOf = (file, size, signal) => linkedSample(file, size, signal);

/** A linked file's identity where it really is (its size, version and inode), or null when it is not a file. */
async function linkedIdentity(file) {
  const target = await realpath(file);
  const info = await stat(target, { bigint: true });
  return info.isFile() ? { target, size: Number(info.size), identity: identity(info) } : null;
}

/** Expose the live project's files and only the used files of approved reference folders. */
async function referenceInputs(root, folders, files, links, signal) {
  const referenceRoot = name => folders.get(referenceFolder(name));
  const checked = async name => {
    signal.throwIfAborted();
    // Windows interprets decoded backslashes and colons as separators and alternate data streams.
    if (!LINKS_HERE && /[\\:]/.test(name)) return null;
    const target = await realpath(join(root, name)).catch(() => null);
    return target && within(referenceRoot(name) ?? root, target) ? target : null;
  };
  const source = async name => {
    const known = files.get(name) ?? links.get(name);
    if (known) return { target: known.target ?? await checked(name), size: known.size };
    if (!referenceRoot(name)) return null;
    const target = await checked(name);
    const info = target && await stat(target).catch(() => null);
    return info?.isFile() ? { target, size: info.size } : null;
  };
  const view = {
    async size(name) { return (await source(name))?.size ?? null; },
    async text(name) {
      const target = (await source(name))?.target;
      return target ? readFile(target, 'utf8') : null;
    },
    async list(name) {
      const target = await checked(name);
      const entries = target && await readdir(target, { withFileTypes: true }).catch(() => null);
      return entries ? entries.filter(entry => !entry.name.startsWith('.') && (entry.isFile() || entry.isSymbolicLink())).map(entry => entry.name) : null;
    },
  };

  const text = await view.text(FILM_FILE);
  if (text === null) return [];
  const film = readFilmFile(text).value;
  for (const track of film?.tracks ?? []) {
    for (const clip of track.clips) {
      const name = projectPath(clip.src, '');
      if (name && referenceRoot(name) && !await source(name)) throw new Error(`引用素材 ${name} 找不到或不在已授权的引用文件夹内，请重新关联后导出`);
    }
  }
  return [...(await filmClosure(view)).keys()].filter(name => referenceRoot(name));
}

async function inventory(root, signal, links = new Map()) {
  const files = new Map();
  const manifest = await lstat(join(root, MANIFEST_FILE)).catch(() => null);
  const declared = new Map((manifest?.isFile() ? readReferences(root) : []).map(ref => [`${REF_DIR}/${ref.id}`, ref]));
  const folders = new Map();
  const checkLimit = () => {
    if (files.size + links.size >= MAX_FILES) throw new Error('导出快照文件过多');
  };
  const keepLink = (name, linked) => {
    checkLimit();
    if (LINKS_HERE) links.set(name, linked);
    else files.set(name, { ...linked, linked: true });
  };
  const walk = async (dir, prefix = '', depth = 0) => {
    signal.throwIfAborted();
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
      const name = prefix + entry.name;
      if (entry.name === 'node_modules' || entry.name === '.git' || name.startsWith(TOOL_DIR + '/') && !settings.has(entry.name) && !name.startsWith(TOOL_DIR + '/sealed/')) continue;
      if (entry.isSymbolicLink()) {
        const path = join(root, name);
        const ref = declared.get(name);
        if (ref) {
          const target = await realpath(path).catch(() => null);
          if (!target || !linkAllowed(target) || !(await stat(target).catch(() => null))?.isDirectory()
            || target !== await realpath(ref.path).catch(() => null) || within(root, target) || within(target, root)) {
            throw new Error(`引用文件夹 ${ref.id} 已移动或未授权，请重新关联后导出`);
          }
          folders.set(name, target);
          continue;
        }
        const linked = readableLink(root, path) ? await linkedIdentity(path).catch(() => null) : null;
        /* 总指挥 11-20（B261120-30 / W0171：用户看不出是哪个链接）：说出被拦的路径；只请他复制素材，不提删除——
           删链接的方法不对会清空它指向的文件夹 */
        if (!linked) throw new Error(`导出快照不接受符号链接：${name}。请用「复制到工程」把这份素材放进工程后再导出（不要直接删这个链接）`);
        keepLink(name, linked);
        continue;
      }
      if (entry.isDirectory()) { if (depth >= 8) throw new Error('导出快照目录过深'); await walk(join(dir, entry.name), name + '/', depth + 1); }
      else if (entry.isFile()) {
        checkLimit();
        const info = await lstat(join(root, name), { bigint: true });
        files.set(name, { size: Number(info.size), identity: identity(info) });
      }
    }
  };
  await walk(root);
  if (folders.size) {
    for (const name of await referenceInputs(root, folders, files, links, signal)) {
      const folder = folders.get(referenceFolder(name));
      const linked = await linkedIdentity(join(root, name)).catch(() => null);
      if (!linked || !within(folder, linked.target)) throw new Error(`引用素材 ${name} 已移动，请重新关联后导出`);
      keepLink(name, linked);
    }
  }
  return files;
}
async function erase(root) {
  if (!root) return;
  const unlock = async dir => { await chmod(dir, 0o700); for (const entry of await readdir(dir, { withFileTypes: true })) if (entry.isDirectory()) await unlock(join(dir, entry.name)); };
  await unlock(root); await rm(root, { recursive: true, force: true });
}
async function privateDirectory(directory) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (!(await lstat(directory)).isDirectory() || (await realpath(directory)) !== join(await realpath(dirname(directory)), basename(directory))) throw new Error('导出缓存目录归属已改变');
  await chmod(directory, 0o700);
}

export function createExportSnapshots({ cacheDir, maxBytes = MAX_BYTES, maxCache = MAX_CACHE, maxSnapshots = 8, maxObjects = 40000, linkFile = link }) {
  const active = new Map(), checkedObjects = new Map();
  const objectsDir = join(dirname(cacheDir), 'export-objects-v2');
  let initialised;
  const stats = { sourceBytesHashed: 0, objectBytesHashed: 0, objectBytesWritten: 0, referencedBytes: 0, fallbackBytesCopied: 0, objectHits: 0 };
  const readOwner = async (file, limit = 512) => {
    const info = await lstat(file).catch(() => null);
    return info?.isFile() && info.size <= limit ? readFile(file, 'utf8').then(JSON.parse).catch(() => null) : null;
  };

  // A directory lock works on volumes without hard links. Its ownership file is written before any cache work.
  // A crash in the tiny mkdir/write gap remains an unknown lock: never delete an unowned directory to make progress.
  async function directoryLocked(signal, fn) {
    const folder = join(objectsDir, '.lock-directory'), until = Date.now() + 120000;
    let mine, incompleteSince = 0;
    for (;;) {
      signal.throwIfAborted();
      try { await mkdir(folder, { mode: 0o700 }); mine = directoryIdentity(await lstat(folder, { bigint: true })); break; }
      catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const info = await lstat(folder, { bigint: true }).catch(() => null); if (!info) continue;
        if (!info.isDirectory()) throw new Error('导出缓存锁归属不明');
        const owner = await readOwner(join(folder, 'owner.json'));
        if (owner?.profile === PROFILE && owner.directory === directoryIdentity(info) && Number.isSafeInteger(owner.pid) && owner.pid > 0) {
          incompleteSince = 0;
          if (!alive(owner.pid)) { if (directoryIdentity(await lstat(folder, { bigint: true })) === owner.directory) await rm(folder, { recursive: true }); continue; }
        } else {
          incompleteSince ||= Date.now();
          if (Date.now() - incompleteSince > 1000) throw new Error('导出缓存锁归属不明');
        }
        if (Date.now() >= until) throw new Error('导出缓存正在由另一个任务准备，请稍后重试');
        await pause(25);
      }
    }
    try {
      await writeFile(join(folder, 'owner.json'), JSON.stringify({ profile: PROFILE, pid: process.pid, directory: mine }), { flag: 'wx', mode: 0o600 });
      return await fn();
    } finally { if (directoryIdentity(await lstat(folder, { bigint: true })) === mine) await rm(folder, { recursive: true }); }
  }

  // Every process in this private profile uses the same portable lock primitive.
  const locked = directoryLocked;
  async function capacity(extra, additionalObjects = 0, keep = new Set()) {
    const entries = [];
    for (const name of await readdir(objectsDir)) {
      if (!HEX.test(name)) continue;
      const file = join(objectsDir, name), info = await lstat(file);
      if (!info.isFile()) throw new Error('导出缓存对象不是普通文件');
      const receipt = await readOwner(file + '.json');
      const owned = receipt?.profile === PROFILE && receipt.sha256 === name && receipt.bytes === info.size;
      // Unknown/crash-incomplete objects count towards the quota but are never guessed to be disposable.
      entries.push({ file, name, bytes: info.size, links: info.nlink, at: info.atimeMs, owned });
    }
    let bytes = entries.reduce((sum, entry) => sum + entry.bytes, 0) + [...active.values()].reduce((sum, entry) => sum + entry.fallbackBytes, 0), count = entries.length;
    for (const name of await readdir(cacheDir)) {
      if (!/^export-[A-Za-z0-9]{6}$/.test(name)) continue;
      const root = join(cacheDir, name); if ([...active.values()].some(record => record.root === root)) continue;
      const info = await lstat(root, { bigint: true }).catch(() => null);
      if (!info?.isDirectory()) continue;
      const receipt = await readOwner(join(root, TOOL_DIR, 'snapshot.json'), MAX_MANIFEST_BYTES);
      if (receipt?.profile === PROFILE && receipt.directory === directoryIdentity(info) && Number.isSafeInteger(receipt.fallbackBytes) && receipt.fallbackBytes >= 0) bytes += receipt.fallbackBytes;
    }
    for (const entry of entries.sort((a,b) => a.at - b.at)) {
      if (bytes + extra <= maxCache && count + additionalObjects <= maxObjects) break;
      // Hard links are the references, including snapshots held by another engine process.
      if (entry.links > 1 || !entry.owned || keep.has(entry.name)) continue;
      await rm(entry.file); await rm(entry.file + '.json', { force: true }); checkedObjects.delete(entry.name); bytes -= entry.bytes; count--;
    }
    if (bytes + extra > maxCache || count + additionalObjects > maxObjects) throw new Error('导出快照与缓存超出限额，请等待或取消现有导出');
  }
  async function validatedObject(file, expected, signal) {
    const info = await lstat(file, { bigint: true });
    if (!info.isFile() || Number(info.size) !== expected.bytes || (info.mode & 0o222n) !== 0n) throw new Error('导出缓存对象已改变');
    const cached = checkedObjects.get(expected.sha256);
    if (cached !== identity(info)) {
      const proof = await artifactDigest(file, signal, { allowEmpty: true }); stats.objectBytesHashed += proof.bytes;
      if (proof.sha256 !== expected.sha256 || proof.bytes !== expected.bytes) throw new Error('导出缓存对象摘要不符');
      checkedObjects.set(expected.sha256, proof.identity);
    }
  }
  async function reference(from, expected, to, record, signal, reservation) {
    const work = async () => {
      const file = join(objectsDir, expected.sha256);
      let hit = false;
      try { await validatedObject(file, expected, signal); hit = true; }
      catch (error) {
        const info = await lstat(file).catch(() => null);
        if (info && !info.isFile()) throw new Error('导出缓存对象不是普通文件');
        if (info?.nlink > 1) throw new Error('正在使用的导出快照对象已改变');
        if (info) { await rm(file); await rm(file + '.json', { force: true }); checkedObjects.delete(expected.sha256); }
        signal.throwIfAborted();
        if (!reservation) await capacity(expected.bytes, 1);
        const build = await mkdtemp(join(objectsDir, '.build-')), buildIdentity = directoryIdentity(await lstat(build, { bigint: true }));
        await writeFile(join(build, 'owner.json'), JSON.stringify({ profile: PROFILE, pid: process.pid, directory: buildIdentity }), { flag: 'wx', mode: 0o600 });
        const temp = join(build, 'payload');
        try {
          try { await copyFile(from, temp, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE_FORCE); }
          catch {
            await rm(temp, { force: true });
            await pipeline(createReadStream(from, { end: expected.bytes }), createWriteStream(temp, { flags: 'wx', mode: 0o600 }), { signal });
          }
          const proof = await artifactDigest(temp, signal, { allowEmpty: true }); stats.objectBytesHashed += proof.bytes;
          if (proof.sha256 !== expected.sha256 || proof.bytes !== expected.bytes) throw new Error('制作导出快照时素材已经变化');
          await chmod(temp, 0o444); signal.throwIfAborted();
          await publishArtifactFile(temp, file, { signal });
          await writeFile(file + '.json', JSON.stringify({ profile: PROFILE, sha256: proof.sha256, bytes: proof.bytes }), { flag: 'wx', mode: 0o600 });
          stats.objectBytesWritten += proof.bytes;
          if (reservation?.missing.delete(expected.sha256)) { reservation.bytes -= expected.bytes; reservation.count--; }
        } finally { if (directoryIdentity(await lstat(build, { bigint: true })) === buildIdentity) await rm(build, { recursive: true, force: true }); }
      }
      if (hit) {
        stats.objectHits++;
        // A producer may have exited after publishing the verified object but before its bookkeeping file.
        await writeFile(file + '.json', JSON.stringify({ profile: PROFILE, sha256: expected.sha256, bytes: expected.bytes }), { flag: 'wx', mode: 0o600 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
      }
      await mkdir(dirname(to), { recursive: true, mode: 0o700 });
      try { await linkFile(file, to); stats.referencedBytes += expected.bytes; }
      catch (error) {
        // On NTFS, Node can report the hard-link limit as UNKNOWN instead of EMLINK.
        const windowsLinkFailure = process.platform === 'win32' && error.code === 'UNKNOWN' && error.syscall === 'link';
        if (!NO_LINK.has(error.code) && !windowsLinkFailure) throw error;
        // Reserve the whole independent snapshot before the first copy, including across engine processes.
        const reserveFallback = record.fallbackBytes === 0;
        record.fallbackBytes = record.bytes;
        if (reserveFallback) await capacity(reservation?.bytes ?? 0, reservation?.count ?? 0, reservation?.keep ?? new Set([expected.sha256]));
        await record.saveWriting();
        await pipeline(createReadStream(file), createWriteStream(to, { flags: 'wx', mode: 0o600 }), { signal });
        const proof = await artifactDigest(to, signal, { allowEmpty: true }); stats.objectBytesHashed += proof.bytes;
        if (proof.sha256 !== expected.sha256 || proof.bytes !== expected.bytes) throw new Error('导出缓存对象摘要不符');
        stats.fallbackBytesCopied += expected.bytes;
        await chmod(to, 0o444);
      }
    };
    // A capture reserves all missing objects in one cache lock. Scanning the
    // entire cache for each source frame would make a cold import quadratic.
    if (reservation) await work(); else await locked(signal, work);
  }
  async function initialise() {
    await privateDirectory(cacheDir); await privateDirectory(objectsDir);
    for (const name of await readdir(objectsDir)) {
      if (!/^\.build-[A-Za-z0-9]{6}$/.test(name)) continue;
      const root = join(objectsDir, name), info = await lstat(root, { bigint: true });
      if (!info.isDirectory()) continue;
      const ownerFile = join(root, 'owner.json'), ownerInfo = await lstat(ownerFile).catch(() => null);
      if (!ownerInfo?.isFile() || ownerInfo.size > 512) continue;
      const owner = await readFile(ownerFile, 'utf8').then(JSON.parse).catch(() => null);
      if (owner?.profile === PROFILE && owner.directory === directoryIdentity(info) && Number.isSafeInteger(owner.pid) && owner.pid > 0 && !alive(owner.pid)) await rm(root, { recursive: true, force: true });
    }
    // Recover only a complete, identity-matched manifest whose owner has really exited. Unknown directories stay.
    for (const name of await readdir(cacheDir)) {
      if (!/^export-[A-Za-z0-9]{6}$/.test(name)) continue;
      const root = join(cacheDir, name), info = await lstat(root, { bigint: true });
      if (!info.isDirectory()) continue;
      const tools = await lstat(join(root, TOOL_DIR)).catch(() => null);
      if (!tools?.isDirectory()) continue;
      const meta = join(root, TOOL_DIR, 'snapshot.json'), metaInfo = await lstat(meta).catch(() => null);
      if (!metaInfo?.isFile() || metaInfo.size > MAX_MANIFEST_BYTES) continue;
      const receipt = await readFile(meta, 'utf8').then(JSON.parse).catch(() => null);
      if (receipt?.profile === PROFILE && receipt.directory === directoryIdentity(info) && Number.isSafeInteger(receipt.pid) && receipt.pid > 0 && !alive(receipt.pid)) await erase(root);
    }
  }
  return {
    capture(source, externalSignal) {
      const id = randomUUID(), controller = new AbortController();
      const record = { bytes: 0, fallbackBytes: 0, controller, root: null, directory: null, pending: null, removing: null, saveWriting: async () => {} };
      const abort = () => controller.abort(); externalSignal?.addEventListener('abort', abort, { once: true }); if (externalSignal?.aborted) abort();
      const remove = () => record.removing ??= (async () => {
        try {
          if (record.root) {
            const info = await lstat(record.root, { bigint: true }).catch(() => null);
            if (info && (!info.isDirectory() || directoryIdentity(info) !== record.directory)) throw new Error('快照目录归属已改变，未清理未知文件');
            if (info) await erase(record.root);
          }
        } finally { active.delete(id); externalSignal?.removeEventListener('abort', abort); }
      })();
      const pending = (async () => {
        try {
          controller.signal.throwIfAborted();
          if (active.size >= maxSnapshots) throw new Error('导出快照数量已达上限，请等待或取消现有导出');
          active.set(id, record);
          await (initialised ??= initialise().catch(error => { initialised = undefined; throw error; }));
          const sourceRoot = await realpath(source), linksBefore = new Map(), before = await inventory(sourceRoot, controller.signal, linksBefore);
          record.bytes = [...before.values()].reduce((sum, file) => sum + file.size, 0);
          if (record.bytes > maxBytes) {
            if ([...before.values()].some((file) => file.linked)) throw new Error('这台电脑上导出需要把链接的素材复制进快照，素材超过了 4 GiB 的上限：请把素材复制进工程，或在 macOS 上导出');
            throw new Error('导出工程超出快照限额');
          }
          /* each linked file's sample, once (verify reads it again) */
          const linked = [];
          for (const [name, file] of linksBefore) linked.push({ name, target: file.target, size: file.size, identity: file.identity, sample: await sampleOf(file.target, file.size, controller.signal) });
          record.root = await mkdtemp(join(cacheDir, 'export-')); record.directory = directoryIdentity(await lstat(record.root, { bigint: true })); await chmod(record.root, 0o700);
          await mkdir(join(record.root, TOOL_DIR), { mode: 0o700 });
          const metadata = join(record.root, TOOL_DIR, 'snapshot.json');
          await writeFile(metadata, JSON.stringify({ profile: PROFILE, id, pid: process.pid, directory: record.directory, state: 'writing' }), { flag: 'wx', mode: 0o600 });
          record.saveWriting = async () => {
            const temp = metadata + '.' + randomUUID();
            await writeFile(temp, JSON.stringify({ profile: PROFILE, id, pid: process.pid, directory: record.directory, state: 'writing', fallbackBytes: record.fallbackBytes }), { flag: 'wx', mode: 0o600 });
            await rename(temp, metadata);
          };
          const files = [], prepared = [];
          for (const [name, initial] of before) {
            controller.signal.throwIfAborted();
            const from = initial.target ?? join(sourceRoot, name), to = join(record.root, name);
            if (!initial.linked && !(await realpath(from)).startsWith(sourceRoot + sep)) throw new Error('制作导出快照时文件路径改变');
            const proof = await artifactDigest(from, controller.signal, { allowEmpty: true }); stats.sourceBytesHashed += proof.bytes;
            if (proof.identity !== initial.identity || proof.bytes !== initial.size) throw new Error('制作导出快照时文件类型或版本发生变化');
            prepared.push({ from, to, proof });
            files.push({ name, sha256: proof.sha256, bytes: proof.bytes });
          }
          await locked(controller.signal, async () => {
            const missing = new Map();
            for (const { proof } of prepared) {
              controller.signal.throwIfAborted();
              if (missing.has(proof.sha256)) continue;
              const file = join(objectsDir, proof.sha256);
              try { await validatedObject(file, proof, controller.signal); }
              catch {
                const info = await lstat(file).catch(() => null);
                if (info && !info.isFile()) throw new Error('导出缓存对象不是普通文件');
                if (info?.nlink > 1) throw new Error('正在使用的导出快照对象已改变');
                if (info) { await rm(file); await rm(file + '.json', { force: true }); checkedObjects.delete(proof.sha256); }
                missing.set(proof.sha256, proof.bytes);
              }
            }
            const reservation = { missing, keep: new Set(prepared.map(item => item.proof.sha256)), bytes: [...missing.values()].reduce((sum, bytes) => sum + bytes, 0), count: missing.size };
            await capacity(reservation.bytes, reservation.count, reservation.keep);
            for (const { from, to, proof } of prepared) {
              controller.signal.throwIfAborted();
              await reference(from, proof, to, record, controller.signal, reservation);
            }
          });
          /* the linked footage, as links to where it is */
          for (const file of linked) {
            controller.signal.throwIfAborted();
            const to = join(record.root, file.name);
            await mkdir(dirname(to), { recursive: true, mode: 0o700 });
            await symlink(file.target, to);
          }
          const linksAfter = new Map(), after = await inventory(sourceRoot, controller.signal, linksAfter);
          const changed = (initial, current) => initial.size !== current.size || [...initial].some(([name, file]) => {
            const now = current.get(name);
            return now?.identity !== file.identity || now?.target !== file.target;
          });
          if (changed(before, after) || changed(linksBefore, linksAfter)) throw new Error('制作导出快照时工程已有新修改，请重试');
          await mkdir(join(record.root, TOOL_DIR, 'cache'), { recursive: true, mode: 0o700 });
          const receipt = { profile: PROFILE, id, pid: process.pid, directory: directoryIdentity(await lstat(record.root, { bigint: true })), digest: digest({ files, linked }), bytes: record.bytes, fallbackBytes: record.fallbackBytes, files, linked };
          if (Buffer.byteLength(JSON.stringify(receipt)) > MAX_MANIFEST_BYTES) throw new Error('导出快照文件清单过大');
          const readyMetadata = metadata + '.' + randomUUID();
          await writeFile(readyMetadata, JSON.stringify({ ...receipt, state: 'ready' }), { flag: 'wx', mode: 0o444 }); await rename(readyMetadata, metadata);
          const freeze = async dir => { for (const entry of await readdir(dir, { withFileTypes: true })) if (entry.isDirectory() && join(dir, entry.name) !== join(record.root, TOOL_DIR)) await freeze(join(dir, entry.name)); await chmod(dir, 0o555); };
          await freeze(record.root); controller.signal.throwIfAborted();
          const root = /** @type {string} */ (record.root);
          return { root, digest: receipt.digest, bytes: receipt.bytes, remove,
            async verify(signal = controller.signal) {
              const info = await lstat(root, { bigint: true });
              if (!info.isDirectory() || directoryIdentity(info) !== receipt.directory) throw new Error('冻结输入目录归属已改变');
              for (const file of files) { const proof = await artifactDigest(join(root, file.name), signal, { allowEmpty: true }); if (proof.sha256 !== file.sha256 || proof.bytes !== file.bytes) throw new Error('冻结输入在导出期间发生变化，未发布成片'); }
              /* linked footage: the same file where it is, by its size, version, inode and sample; else said, never exported anew */
              for (const file of linked) {
                signal.throwIfAborted();
                const now = await linkedIdentity(join(root, file.name)).catch(() => null);
                if (!now || now.target !== file.target || now.identity !== file.identity || await sampleOf(file.target, file.size, signal) !== file.sample) {
                  throw new Error(`素材 ${file.name} 在导出期间被改动或移动了，请重新导出`);
                }
              }
              return receipt.digest;
            } };
        } catch (error) { await remove(); throw error; }
      })();
      record.pending = pending; return pending;
    },
    active: () => active.size,
    stats: () => ({ ...stats }),
    async prune() { await locked(new AbortController().signal, () => capacity(0)); },
    async dispose() { const records = [...active.values()]; for (const record of records) record.controller.abort(); await Promise.allSettled(records.map(record => record.pending.then(snapshot => snapshot.remove()))); },
  };
}
