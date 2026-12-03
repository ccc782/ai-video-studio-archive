// ADuDir: bounded, private ACP turn snapshots. No Electron, shell, or renderer file writes.
import { constants, createReadStream, realpathSync, lstatSync, openSync, readSync, closeSync, renameSync, rmSync } from 'node:fs';
import { chmod, copyFile, link, lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, isAbsolute, join, sep } from 'node:path';
import { snapshot, changes } from './file-changes.mjs';
import { filmHtml, readFilmFile } from '../src/film-doc.mjs';

// ADuDir (11-10): a turn keeps only what it changed. Text files are copied at the start (small, needed to restore and
// to describe source edits); media is cloned (APFS: no extra space) and the clones of untouched media are dropped
// when the turn ends. A disk that cannot clone gets plain copies of small media up to COPY_BUDGET per turn; media
// beyond that has no backup, and a turn that changes such a file records its changes without offering undo.
// Finished turns, and journals left by earlier runs, are cleared oldest first past MAX_AGE or MAX_CACHE in total;
// the latest turn of this run stays.
const MAX_CACHE = 2 * 1024 ** 3;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const COPY_BUDGET = 512 * 1024 ** 2;
const COPY_FILE_MAX = 32 * 1024 ** 2;
const NO_CLONE = new Set(['ENOTSUP', 'EOPNOTSUPP', 'EXDEV', 'ENOSYS', 'EINVAL', 'ENOTTY', 'EPERM']);
const JOURNAL = /^turn-journal-/;
const TEXT = /\.(html?|css|[cm]?js|jsx|tsx?|json|md|txt|srt|vtt|svg|xml|ya?ml|toml|py|sh|csv)$/i;
const same = (a, b) => a?.hash === b?.hash;
const digest = async file => { const hash = createHash('sha256'); for await (const chunk of createReadStream(file)) hash.update(chunk); return hash.digest('hex'); };
const skeleton = text => filmHtml({ stage: { w: 1920, h: 1080 }, tracks: [] }, text).replace(/>\s+</g, '><').trim();
const unavailable = error => error instanceof Error ? error.message : String(error);

/** Whole-file rollback: stage first, then check and commit without an asynchronous gap. */
export async function restoreCheckpointFile(root, relative, bytes, expectedHash, guard = () => {}) {
  root = realpathSync(root);
  const file = join(root, relative);
  const checkPath = () => {
    if (!relative || isAbsolute(relative) || relative.includes('\\') || relative.split('/').some(s => !s || s === '.' || s === '..')) throw new Error('撤销路径无效');
    const parent = realpathSync(dirname(file));
    if (realpathSync(root) !== root || parent !== root && !parent.startsWith(root + sep)) throw new Error('工程路径已改变，撤销未执行');
    const info = (() => { try { return lstatSync(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } })();
    if (info && !info.isFile()) throw new Error('文件类型已改变，撤销未执行');
    return info;
  };
  checkPath();
  const temporary = join(dirname(file), `.adudir-undo-${randomUUID()}.tmp`);
  try {
    if (bytes !== null) await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
    for (let attempt = 0; ; attempt++) {
      guard();
      const info = checkPath();
      let hash;
      if (info) {
        const sum = createHash('sha256'), buffer = Buffer.alloc(64 * 1024), fd = openSync(file, 'r');
        try { let size; while ((size = readSync(fd, buffer, 0, buffer.length, null)) > 0) sum.update(buffer.subarray(0, size)); }
        finally { closeSync(fd); }
        hash = sum.digest('hex');
      }
      if (hash !== expectedHash) throw new Error(`${relative} 已有新修改，撤销已禁用，新修改已保留`);
      // No await between the latest digest and rename/unlink: queued host edits cannot be overwritten.
      try { if (bytes === null) rmSync(file, { force: true }); else renameSync(temporary, file); break; }
      catch (error) {
        // Preserve the engine's bounded Windows busy-file retry, rechecking identity and digest on every attempt.
        if (process.platform !== 'win32' || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || attempt >= 8) throw error;
        await new Promise(resolve => setTimeout(resolve, 20 * 2 ** attempt));
      }
    }
  } finally { if (bytes !== null) await rm(temporary, { force: true }); }
}

/** Bytes in a private journal tree (clones count in full: the conservative figure). */
async function treeBytes(directory) {
  let bytes = 0;
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) bytes += await treeBytes(path);
    else if (entry.isFile()) bytes += (await lstat(path).catch(() => null))?.size ?? 0;
  }
  return bytes;
}

/** Journals left by earlier runs (their turns can no longer be undone), oldest first, with when they were last used. */
async function earlierJournals(cacheDir, home) {
  const found = [];
  for (const entry of await readdir(cacheDir, { withFileTypes: true }).catch(() => [])) {
    const dir = join(cacheDir, entry.name);
    if (!entry.isDirectory() || !JOURNAL.test(entry.name) || dir === home) continue;
    let at = (await stat(dir).catch(() => null))?.mtimeMs;
    if (at === undefined) continue;
    for (const turn of await readdir(dir, { withFileTypes: true }).catch(() => [])) at = Math.max(at, (await stat(join(dir, turn.name)).catch(() => null))?.mtimeMs ?? 0);
    found.push({ dir, at, bytes: null });
  }
  return found.sort((a, b) => a.at - b.at);
}

/**
 * Clears the journals earlier runs left (their turns can no longer be undone) without opening one: those last used
 * before `since` (this run's start, so a journal this run opens is never touched), past `maxAge` first, then oldest
 * first while together over `maxCache`. Resolves with what went and how many bytes that was.
 */
export async function pruneEarlierTurnJournals(cacheDir, { since = Date.now(), now = Date.now, maxAge = MAX_AGE, maxCache = MAX_CACHE,
  remove = directory => rm(directory, { recursive: true, force: true }) } = {}) {
  const earlier = (await earlierJournals(cacheDir, null)).filter(item => item.at < since), removed = [];
  let freed = 0;
  for (const item of earlier) item.bytes = await treeBytes(item.dir);
  let total = earlier.reduce((n, item) => n + item.bytes, 0);
  for (const item of earlier) {
    if (now() - item.at <= maxAge && total <= maxCache) continue;
    try { await remove(item.dir); removed.push(item.dir); freed += item.bytes; total -= item.bytes; } catch { /* Tried again at the next start. */ }
  }
  return { removed, bytes: freed };
}

// ADuDir: document restoration is a main-process capability, never a renderer text edit.
export async function createTurnJournal({ cacheDir, checkFilm = () => {}, planFilm, planDocumentFilm, prepareUndoDescription, snapshot: takeSnapshot = snapshot,
  copySnapshot = (source, target) => copyFile(source, target),
  cloneSnapshot = (source, target) => copyFile(source, target, constants.COPYFILE_FICLONE_FORCE),
  removeSnapshot = directory => rm(directory, { recursive: true, force: true }),
  maxCache = MAX_CACHE, maxAge = MAX_AGE, copyBudget = COPY_BUDGET, now = Date.now,
}) {
  await mkdir(cacheDir, { recursive: true, mode: 0o700 }); await chmod(cacheDir, 0o700);
  const home = await mkdtemp(join(cacheDir, 'turn-journal-')); await chmod(home, 0o700);
  const turns = new Map();
  // Earlier runs' journals are never deleted wholesale: past MAX_AGE they go, then oldest first while over the cap.
  let earlier = [];
  const shrinkEarlier = async room => {
    for (const item of earlier) item.bytes ??= await treeBytes(item.dir);
    let total = earlier.reduce((n, item) => n + item.bytes, 0);
    for (const item of [...earlier]) {
      if (total <= room) break;
      try { await removeSnapshot(item.dir); earlier = earlier.filter(other => other !== item); total -= item.bytes; } catch { /* Retried at the next trim. */ }
    }
    return total;
  };
  let pruning = (async () => {
    earlier = await earlierJournals(cacheDir, home);
    for (const item of [...earlier]) {
      if (now() - item.at <= maxAge) continue;
      try { await removeSnapshot(item.dir); earlier = earlier.filter(other => other !== item); } catch { /* Retried at the next trim. */ }
    }
    await shrinkEarlier(maxCache);
  })().catch(() => {});
  // Failed partial copies have unknown size. Until removal succeeds, permit file
  // receipts but no further backup allocation, rather than charging them as zero.
  const garbage = new Set();
  let reaping = Promise.resolve();
  const reap = () => reaping = reaping.then(async () => {
    for (const directory of garbage) {
      try { await removeSnapshot(directory); garbage.delete(directory); } catch { /* Retry before any new backup. */ }
    }
  });
  const discard = record => {
    garbage.add(record.dir);
    record.before = undefined; record.after = undefined; record.bytes = 0;
  };
  let disposed = false;
  const safe = async (root, relative, create = false) => {
    if (!relative || isAbsolute(relative) || relative.includes('\\') || relative.split('/').some(s => !s || s === '.' || s === '..')) throw new Error('撤销路径无效');
    const file = join(root, relative);
    let ancestor = dirname(file);
    for (;;) {
      try { await lstat(ancestor); break; }
      catch (error) { if (error.code !== 'ENOENT' || ancestor === root) throw error; ancestor = dirname(ancestor); }
    }
    const parent = await realpath(ancestor);
    if (parent !== root && !parent.startsWith(root + sep)) throw new Error('工程路径已改变，撤销未执行');
    if (create) await mkdir(dirname(file), { recursive: true });
    const info = await lstat(file).catch(() => null);
    if (info && !info.isFile()) throw new Error('文件类型已改变，撤销未执行');
    return file;
  };
  const moved = '读取快照时工程已有新修改，未提供会覆盖这些修改的撤销';
  const copyChecked = async (root, path, info, to) => {
    const source = await safe(root, path);
    await mkdir(dirname(to), { recursive: true, mode: 0o700 });
    await copySnapshot(source, to);
    const hash = await digest(to), current = await stat(source);
    if (current.size !== info.size || current.mtimeMs !== info.mtimeMs || info.text !== undefined && createHash('sha256').update(info.text).digest('hex') !== hash) throw new Error(moved);
    return hash;
  };
  // Turn start: every text file is copied; media is cloned, or copied while small and within the turn's budget.
  const keepBefore = async (root, seen, directory) => {
    if (seen.cut) throw new Error('本轮工程超出快照范围，文件变更已记录，无法完整撤销');
    const files = new Map();
    let copied = 0;
    for (const [path, info] of seen.files) {
      if (garbage.size) {
        await reap();
        if (garbage.size) throw new Error('撤销缓存尚未清理完成，本轮无法创建撤销备份；文件变更仍会记录');
      }
      const to = join(directory, path);
      if (info.text !== undefined) { files.set(path, { path, size: info.size, backup: to, text: true, hash: await copyChecked(root, path, info, to) }); continue; }
      const source = await safe(root, path);
      await mkdir(dirname(to), { recursive: true, mode: 0o700 });
      let backup = to;
      try { await cloneSnapshot(source, to); }
      catch (error) {
        if (!NO_CLONE.has(error?.code)) throw error;
        await rm(to, { force: true });
        if (info.size <= COPY_FILE_MAX && copied + info.size <= copyBudget) { await copySnapshot(source, to); copied += info.size; }
        else backup = null;
      }
      const current = await stat(source);
      if (current.size !== info.size || current.mtimeMs !== info.mtimeMs) throw new Error(moved);
      files.set(path, { path, size: info.size, backup, text: false });
    }
    return files;
  };
  /** The paths a turn changed, by the two snapshots: text by content, other files by size and time. */
  const touched = (before, after) => [...new Set([...before.files.keys(), ...after.files.keys()])].sort().filter(path => {
    const was = before.files.get(path), now = after.files.get(path);
    if (!was || !now) return true;
    if (was.text !== undefined && now.text !== undefined) return was.text !== now.text;
    return was.size !== now.size || was.mtimeMs !== now.mtimeMs;
  });
  // Turn end: only changed files. Text (and the film) is copied; changed media is only hashed, since undo deletes or
  // restores it from the start-of-turn backup and needs the end state just to detect newer edits.
  const keepAfter = async (record, ended) => {
    const directory = join(record.dir, 'after'), after = new Map(), changed = [];
    for (const path of touched(record.source, ended)) {
      const was = record.before.get(path), info = ended.files.get(path);
      if (was && !was.backup) throw new Error(`本轮改动了较大的媒体文件 ${path}，没有备份，无法整轮撤销；文件变更已记录`);
      if (was && !was.hash) was.hash = await digest(was.backup);
      if (info) {
        if (info.text !== undefined || path === 'composition.html') { const to = join(directory, path); after.set(path, { path, size: info.size, backup: to, hash: await copyChecked(record.root, path, info, to) }); }
        else {
          const source = await safe(record.root, path), hash = await digest(source), current = await stat(source);
          if (current.size !== info.size || current.mtimeMs !== info.mtimeMs) throw new Error(moved);
          after.set(path, { path, size: info.size, hash });
        }
      }
      if (!same(was, after.get(path))) changed.push(path);
    }
    const kept = new Set(changed);
    for (const [path, was] of record.before) {
      if (kept.has(path)) continue;
      // Unchanged text stays readable at both ends for restore descriptions; unchanged media needs no backup.
      if (was.text) { if (ended.files.has(path)) { const to = join(directory, path); await mkdir(dirname(to), { recursive: true, mode: 0o700 }); await link(was.backup, to).catch(() => {}); } }
      else if (was.backup) { await rm(was.backup, { force: true }).then(() => { was.backup = null; }, () => {}); }
    }
    return { after, changed };
  };
  const get = (id, projectKey) => {
    if (disposed) throw new Error('撤销记录已结束');
    const record = turns.get(id);
    if (!record || record.projectKey !== projectKey) throw new Error('本轮撤销已过期或不属于当前工程');
    return record;
  };
  const trim = async () => {
    const finished = [...turns.values()].filter(t => !t.active && !t.busy);
    let bytes = finished.reduce((n, t) => n + (t.bytes ?? 0), 0);
    // Earlier runs give way first; then this run's oldest turns, always keeping the latest one.
    await pruning; pruning = shrinkEarlier(Math.max(0, maxCache - bytes)).catch(() => {}); await pruning;
    while (finished.length > 8 || finished.length > 1 && (bytes > maxCache || now() - finished[0].endedAt > maxAge)) {
      const first = finished.shift(); if (!first) break;
      turns.delete(first.id); bytes -= first.bytes ?? 0; discard(first);
    }
    await reap();
  };
  return {
    async begin(workspace, projectKey) {
      if (disposed) throw new Error('撤销记录已结束');
      const root = realpathSync(workspace), id = randomUUID(), dir = join(home, id);
      if ([...turns.values()].some(t => t.root === root && (t.active || t.busy))) throw new Error('本机助手仍在执行或撤销，请先等待完成');
      const record = { id, dir, root, projectKey, active: true, available: false, source: null };
      turns.set(id, record);
      try {
        record.source = await takeSnapshot(root);
        await reap();
        if (disposed) throw new Error('撤销记录已结束');
        if (garbage.size) throw new Error('撤销缓存尚未清理完成，本轮无法创建撤销备份；文件变更仍会记录');
        record.before = await keepBefore(root, record.source, join(dir, 'before'));
      }
      catch (error) {
        record.reason = unavailable(error); record.source ??= { files: new Map(), cut: true };
        discard(record); await reap();
      }
      if (disposed) { turns.delete(id); await rm(home, { recursive: true, force: true }); throw new Error('撤销记录已结束'); }
      return id;
    },
    noteHostEdit(workspace) { let root; try { root = realpathSync(workspace); } catch { return; } for (const turn of turns.values()) if (turn.active && turn.root === root) turn.hostEdit = true; },
    async finish(id, projectKey) {
      const record = get(id, projectKey);
      if (!record.active || record.finishing) throw new Error('本轮变更回执已生成或正在生成');
      record.finishing = true;
      let diff = { files: [], cut: true };
      try {
        const ended = await takeSnapshot(record.root);
        diff = await changes(record.root, record.source, ended);
        if (record.reason) throw new Error(record.reason);
        ({ after: record.after, changed: record.changed } = await keepAfter(record, ended));
        if (record.changed.includes('composition.html')) {
          const a = record.before.get('composition.html'), b = record.after.get('composition.html');
          const before = a ? await readFile(a.backup, 'utf8') : null, after = b ? await readFile(b.backup, 'utf8') : null;
          try {
            if (before === null || after === null || !readFilmFile(before).value || !readFilmFile(after).value || skeleton(before) !== skeleton(after)) throw new Error('本轮修改了 film 文档头或非协议内容');
            await checkFilm(before, after);
          } catch (error) {
            if (!planDocumentFilm) throw error;
            record.documentRestore = true;
          }
        }
        if (record.hostEdit) throw new Error('本轮执行期间有手工编辑，文件变更已保留，不用整轮快照覆盖这些修改');
        record.available = record.changed.length > 0;
        record.bytes = [...record.before.values(), ...record.after.values()].reduce((n, f) => n + (f.backup ? f.size : 0), 0);
      } catch (error) { record.available = false; record.reason = unavailable(error); }
      finally {
        record.active = false; record.source = null; record.endedAt = now();
        if (!record.available) discard(record);
        await trim(); if (disposed) await rm(home, { recursive: true, force: true });
      }
      if (disposed || !turns.has(id)) return { ...diff, undo: { id, available: false, reason: '本轮撤销记录已过期' } };
      return { ...diff, undo: { id, available: record.available, ...(record.reason ? { reason: record.reason } : {}) } };
    },
    async undo(id, projectKey) {
      const record = get(id, projectKey);
      if (!record.available || record.undone) throw new Error(record.reason || '本轮修改已撤销或快照不可用');
      if ([...turns.values()].some(t => t.root === record.root && (t.active || t.busy))) throw new Error('本机助手仍在执行或撤销，请先停止或等待完成');
      record.busy = true;
      try {
        const live = () => { if (get(id, projectKey) !== record) throw new Error('撤销记录已结束'); };
        const actions = [], verified = [];
        for (const path of record.changed) {
          const before = record.before.get(path), after = record.after.get(path);
          const currentPath = await safe(record.root, path, false);
          const exists = await lstat(currentPath).catch(() => null), hash = exists ? await digest(currentPath) : undefined;
          let bytes = before ? await readFile(before.backup) : null;
          if (hash !== after?.hash) {
            // ADuDir: reviewed decision B. Every whole-file restore requires the exact end-of-turn digest.
            record.available = false; record.reason = `${path} 在本轮后已有新修改，撤销已禁用，新修改已保留`;
            throw new Error(record.reason);
          }
          verified.push({ path, hash });
          if (path === 'composition.html') {
            actions.push(record.documentRestore
              ? await planDocumentFilm(record.root, before ? await readFile(before.backup) : null, after ? await readFile(after.backup) : null, live)
              : await planFilm(record.root, await readFile(before.backup, 'utf8'), await readFile(after.backup, 'utf8'), live));
          } else actions.push(async () => {
            await safe(record.root, path, bytes !== null);
            try { await restoreCheckpointFile(record.root, path, bytes, after?.hash, live); }
            catch (error) { record.available = false; record.reason = unavailable(error); throw error; }
          });
        }
        // Description reads cannot authorize or fail restoration; facts publish only after all writes succeed.
        let describe;
        try { describe = await prepareUndoDescription?.({ root: record.root, beforeRoot: join(record.dir, 'before'), afterRoot: join(record.dir, 'after') }); } catch {}
        // Validate every file before the first write; ordinary conflicts never produce a partial restore.
        for (const entry of verified) {
          const file = await safe(record.root, entry.path, false);
          const hash = await lstat(file).then(() => digest(file), error => { if (error.code === 'ENOENT') return undefined; throw error; });
          if (hash !== entry.hash) throw new Error('准备撤销期间工程发生新修改，未覆盖当前文件');
        }
        for (const action of actions) { live(); await action(); }
        record.undone = true; record.available = false;
        const files = [...record.changed], fileVersions = {}, beforeFileVersions = Object.fromEntries(files.map(path => [path, record.after.get(path)?.hash ?? null]));
        for (const path of files) {
          try { fileVersions[path] = await digest(await safe(record.root, path)); }
          catch (error) { if (error.code === 'ENOENT') fileVersions[path] = null; }
        }
        let sourceChanges;
        try { sourceChanges = await describe?.(); } catch {}
        return { ok: true, files, beforeFileVersions, fileVersions, ...(sourceChanges?.length ? { sourceChanges } : {}) };
      } finally { record.busy = false; }
    },
    /** Settles once the start-up cleanup of earlier runs' journals has finished (tests and diagnostics). */
    settled() { return pruning; },
    async dispose() { disposed = true; turns.clear(); await rm(home, { recursive: true, force: true }); },
  };
}
