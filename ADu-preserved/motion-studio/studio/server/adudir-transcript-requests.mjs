// ADuDir: producer ownership and interrupted-request receipts for the existing
// transcript cache. These are not another project/task completion database.
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, realpath, rename, rm, rmdir, unlink } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import { TOOL_DIR } from '../../src/project-format.mjs';
import { inside } from './files.mjs';
import { transcriptDigest } from './adudir-transcript-identity.mjs';

const PROFILE = 'adudir.transcript-producer/1';
const MAX_BYTES = 8 * 1024 ** 2;
const MAX_REQUESTS = 10_000;
const directoryIdentity = info => [info.dev, info.ino, info.birthtimeNs].map(String).join(':');
const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; } };
const busy = kind => new Error(kind === 'translation'
  ? 'These subtitles are already being translated in another process; wait for that request before starting another.'
  : 'This recording is already being transcribed in another process; wait for that request before starting another.');

async function directory(path) {
  await mkdir(path, { mode: 0o700 }).catch(error => { if (error.code !== 'EEXIST') throw error; });
  const info = await lstat(path);
  if (!info.isDirectory() || await realpath(path) !== path) throw new Error('The transcript cache directory changed; no request was submitted.');
  return path;
}

async function generations(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const records = entries.filter(entry => /^request-\d{12}$/.test(entry.name));
  if (records.some(entry => !entry.isDirectory()) || records.length >= MAX_REQUESTS) throw new Error('The transcript request history cannot be verified or reached its limit; no request was submitted.');
  return records.map(entry => entry.name).sort().reverse();
}

async function readRecord(path) {
  const directoryInfo = await lstat(dirname(path), { bigint: true });
  if (!directoryInfo.isDirectory() || await realpath(dirname(path)) !== dirname(path)) throw new Error('The transcript producer directory changed.');
  const handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const before = await handle.stat({ bigint: true });
    if (!before.isFile() || before.nlink !== 1n || before.size > MAX_BYTES) throw new Error('The transcript producer receipt is not a bounded private file.');
    const bytes = Buffer.alloc(Number(before.size) + 1);
    let total = 0;
    while (total < bytes.length) {
      const { bytesRead } = await handle.read(bytes, total, bytes.length - total, total);
      if (!bytesRead) break;
      total += bytesRead;
    }
    const after = await handle.stat({ bigint: true }), current = await lstat(path, { bigint: true });
    if (total !== Number(before.size) || before.size !== after.size || before.mtimeNs !== after.mtimeNs
        || before.ctimeNs !== after.ctimeNs || before.ino !== current.ino || before.dev !== current.dev || !current.isFile()) throw new Error('The transcript producer receipt changed while reading.');
    const record = JSON.parse(bytes.subarray(0, total).toString('utf8'));
    if (record.profile !== PROFILE || record.directory !== directoryIdentity(directoryInfo)
        || !Number.isSafeInteger(record.pid) || record.pid <= 0 || record.pid >= 2 ** 31
        || !/^[a-f0-9-]{36}$/.test(record.token ?? '') || typeof record.active !== 'boolean'
        || !['preparing', 'submitted', 'received', 'rejected'].includes(record.phase)
        || !/^[a-f0-9]{64}$/.test(record.target ?? '')) throw new Error('The transcript producer receipt cannot be verified.');
    return record;
  } finally { await handle.close(); }
}

async function writeRecord(path, value) {
  const bytes = Buffer.from(JSON.stringify(value));
  if (bytes.length > MAX_BYTES) throw new Error('The transcript result exceeds the 8 MiB receipt limit.');
  const tmp = join(dirname(path), `writing-${randomUUID()}.tmp`);
  try {
    const handle = await open(tmp, 'wx', 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); }
    finally { await handle.close(); }
    await rename(tmp, path);
  }
  finally { await rm(tmp, { force: true }); }
}

async function reclaimUnpublished(parent, target) {
  for (const entry of await readdir(parent, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^preparing-[a-f0-9-]{36}$/.test(entry.name)) continue;
    const path = join(parent, entry.name), receipt = join(path, 'request.json');
    try {
      const record = await readRecord(receipt);
      if (record.target !== target || record.phase !== 'preparing' || record.key !== null || alive(record.pid)) continue;
      const entries = await readdir(path);
      // Unknown/partial staging contents are preserved; only this complete,
      // never-submitted receipt proves that the dead process owned the folder.
      if (entries.length !== 1 || entries[0] !== 'request.json') continue;
      if (directoryIdentity(await lstat(path, { bigint: true })) !== record.directory) continue;
      await unlink(receipt); await rmdir(path);
    } catch { /* Another reclaimer may have finished, or ownership is unknown. */ }
  }
}

/**
 * Claim one VTT destination. A new owner publishes an already-nonempty directory
 * with an increasing generation number. Rename cannot replace a nonempty peer,
 * so simultaneous claim/recovery has exactly one winner on Windows and POSIX.
 * Published generation names are never removed/reused: a delayed contender
 * cannot delete or replace a newer owner's lock (the usual stale-lock ABA race).
 * PID reuse conservatively stays busy; no age-based lease can steal live work.
 * @param {string} root @param {string} transcriptPath @param {AbortSignal} [signal] @param {string} [kind]
 */
export async function claimTranscriptRequest(root, transcriptPath, signal, kind = 'asr') {
  signal?.throwIfAborted();
  const canonicalRoot = await realpath(root), targetPath = inside(canonicalRoot, transcriptPath);
  const canonicalTarget = join(await realpath(dirname(targetPath)), basename(targetPath));
  inside(canonicalRoot, relative(canonicalRoot, canonicalTarget));
  // Conservative folding also serializes distinct case-only names on a
  // case-sensitive volume; it never admits two owners of an APFS/NTFS alias.
  const target = transcriptDigest(relative(canonicalRoot, canonicalTarget).split(sep).join('/').normalize('NFC').toLowerCase());
  return claimTarget(canonicalRoot, target, signal, kind);
}

/** One paid input may produce independent VTTs for multiple paths in this project.
 * The descriptor includes bytes/size/input format; policy binds account/model.
 * @param {string} root @param {object} source @param {string} policy @param {AbortSignal} [signal] */
export async function claimTranscriptInput(root, source, policy, signal) {
  const target = transcriptDigest(JSON.stringify({ profile: 'adudir.asr-input-owner/1', source, policy }));
  return claimTarget(await realpath(root), target, signal);
}

/** Translation shares the durable producer protocol, with a distinct paid-input namespace. */
export async function claimTranslationInput(root, source, policy, signal) {
  const target = transcriptDigest(JSON.stringify({ profile: 'adudir.translation-input-owner/1', source, policy }));
  return claimTarget(await realpath(root), target, signal, 'translation');
}

async function claimTarget(canonicalRoot, target, signal, kind = 'asr') {
  signal?.throwIfAborted();
  let parent = canonicalRoot;
  // Unknown paid requests are durable project metadata, not disposable cache.
  for (const part of [TOOL_DIR, 'transcript-requests', target]) parent = await directory(join(parent, part));
  await reclaimUnpublished(parent, target);
  for (let attempt = 0; attempt < 5; attempt++) {
    signal?.throwIfAborted();
    const previous = await generations(parent), latest = previous[0];
    if (latest) {
      const owner = await readRecord(join(parent, latest, 'request.json'));
      if (owner.target !== target) throw new Error('The transcript request belongs to a different destination.');
      if (owner.active && alive(owner.pid)) throw busy(kind);
    }
    const number = latest ? Number(latest.slice(8)) + 1 : 0;
    const name = `request-${String(number).padStart(12, '0')}`;
    const staging = join(parent, `preparing-${randomUUID()}`), final = join(parent, name);
    await mkdir(staging, { mode: 0o700 });
    const record = { profile: PROFILE, target, directory: directoryIdentity(await lstat(staging, { bigint: true })),
      pid: process.pid, token: randomUUID(), active: true, phase: 'preparing', key: null, transcript: null, digest: null };
    let published = false;
    try {
      await writeRecord(join(staging, 'request.json'), record);
      signal?.throwIfAborted();
      try { await rename(staging, final); published = true; }
      catch (error) { if (['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(error.code)) continue; throw error; }
      const path = join(final, 'request.json');
      async function save() {
        const current = await readRecord(path);
        if (current.token !== record.token || current.directory !== record.directory || !current.active) throw new Error('The transcript request ownership changed.');
        await writeRecord(path, record);
      }
      return {
        /** @param {object} source @param {string} policy */
        async previous(source, policy) {
          const key = transcriptDigest(JSON.stringify({ source, policy }));
          for (const older of previous) {
            const saved = await readRecord(join(parent, older, 'request.json'));
            if (saved.target !== target) throw new Error('The transcript request destination changed.');
            if (saved.key !== key) continue;
            if (saved.phase === 'submitted') throw new Error(`The previous ${kind === 'translation' ? 'translation' : 'ASR'} request has an unknown result. It was not resent; check the provider request before continuing.`);
            if (saved.phase === 'received') {
              if (saved.digest !== transcriptDigest(JSON.stringify(saved.transcript))) throw new Error('The paid transcript receipt is damaged; no request was resubmitted.');
              return { found: true, transcript: saved.transcript };
            }
          }
          return { found: false, transcript: null };
        },
        /** Persist before the provider is invoked. @param {object} source @param {string} policy */
        async begin(source, policy) {
          record.key = transcriptDigest(JSON.stringify({ source, policy }));
          record.phase = 'submitted';
          await save();
        },
        /** Only normalized transcript data, never keys/provider raw metadata. @param {object|null} transcript */
        async received(transcript) {
          record.transcript = transcript;
          record.digest = transcriptDigest(JSON.stringify(transcript));
          record.phase = 'received';
          await save();
        },
        async rejected() {
          if (record.phase !== 'submitted') return;
          record.phase = 'rejected';
          await save();
        },
        async close() { record.active = false; await save(); },
      };
    } finally {
      // Only our unpublished directory; published history is durable evidence.
      if (!published) await rm(staging, { recursive: true, force: true });
    }
  }
  throw busy(kind);
}
