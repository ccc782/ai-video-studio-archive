// ADuDir: content receipts for editable VTTs and independent, bounded ASR inputs.
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdtemp, open, readdir, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { inside } from './files.mjs';
import { captionBase } from '../../src/adudir-media-captions.mjs';

export const TRANSCRIPT_PROFILE = 'adudir.transcript/1';
const INPUT_PROFILE = 'adudir.transcript-input/1';
const PREFIX = 'adudir-motion-transcript-input-';
const MAX_SOURCE_BYTES = 2 * 1024 ** 3;
const MAX_TRANSCRIPT_BYTES = 8 * 1024 ** 2;
const MARKER = 'NOTE ADUDIR transcript receipt ';
export const transcriptDigest = value => createHash('sha256').update(value).digest('hex');
const signature = info => [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].map(String).join(':');
const directoryIdentity = info => [info.dev, info.ino, info.birthtimeNs].map(String).join(':');
const same = (a, b) => a?.sha256 === b?.sha256 && a?.bytes === b?.bytes && a?.src === b?.src;
const isMissing = error => error?.code === 'ENOENT';

/** Hash through a verified handle. A restored mtime alone never certifies ASR reuse. */
async function readSource(root, src, signal, destination) {
  signal?.throwIfAborted();
  /* 23 11-14 (#9): a reference folder's file (assets/ref/…) is read where it is, a place the person linked (files.mjs
     readableLink); any other must really be in the project */
  const ref = captionBase(src) !== src;
  const absolute = inside(root, src, ref ? { read: true } : {}), canonical = await realpath(absolute);
  const canonicalRoot = await realpath(root);
  if (!ref) inside(canonicalRoot, relative(canonicalRoot, canonical));
  const handle = await open(canonical, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const before = await handle.stat({ bigint: true });
    if (!before.isFile() || before.size > MAX_SOURCE_BYTES) throw new Error('ASR requires a regular source file of at most 2 GiB; split the recording first.');
    const hash = createHash('sha256'), buffer = Buffer.allocUnsafe(1024 ** 2);
    let bytes = 0;
    while (true) {
      signal?.throwIfAborted();
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, bytes);
      if (!bytesRead) break;
      bytes += bytesRead;
      if (bytes > MAX_SOURCE_BYTES) throw new Error('The ASR source exceeded its size limit while reading.');
      hash.update(buffer.subarray(0, bytesRead));
      if (destination) await destination.writeFile(buffer.subarray(0, bytesRead));
    }
    const after = await handle.stat({ bigint: true });
    if (signature(before) !== signature(after) || bytes !== Number(after.size)
        || await realpath(inside(root, src, ref ? { read: true } : {})) !== canonical
        || signature(await lstat(canonical, { bigint: true })) !== signature(after)) throw new Error('The recording changed while reading; nothing was sent or written.');
    signal?.throwIfAborted();
    return { source: { src: relative(canonicalRoot, canonical).split(sep).join('/'), sha256: hash.digest('hex'), bytes }, canonical, signature: signature(after) };
  } finally { await handle.close(); }
}

export const inspectTranscriptSource = (root, src, signal) => readSource(root, src, signal);
// Display reads reuse only a previously hashed inode whose complete stat identity
// (including ctime) is unchanged. Paid reuse always calls the fresh reader above.
const displayedSources = new Map();
export async function displayTranscriptSource(root, src) {
  const canonical = await realpath(inside(root, src, captionBase(src) !== src ? { read: true } : {}));
  const current = signature(await lstat(canonical, { bigint: true }));
  const key = `${await realpath(root)}\0${src}\0${canonical}\0${current}`;
  if (displayedSources.has(key)) return displayedSources.get(key);
  const source = await inspectTranscriptSource(root, src, undefined);
  if (source.signature === current) {
    if (displayedSources.size >= 256) displayedSources.delete(displayedSources.keys().next().value);
    displayedSources.set(key, source);
  }
  return source;
}

export async function assertTranscriptSource(root, src, baseline, signal) {
  const current = await inspectTranscriptSource(root, src, signal);
  if (!same(current.source, baseline.source) || current.canonical !== baseline.canonical || current.signature !== baseline.signature) throw new Error('The recording changed during transcription; the result did not replace its subtitles.');
}

/** A transcript must remain bounded and in-project even when its name was replaced with a link. */
export async function readTranscriptBytes(root, path) {
  const absolute = inside(root, path);
  let handle;
  try { handle = await open(absolute, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)); }
  catch (error) { if (isMissing(error)) return null; throw error; }
  try {
    const before = await handle.stat({ bigint: true });
    if (!before.isFile() || before.size > MAX_TRANSCRIPT_BYTES) throw new Error('The subtitle file is not a regular file or exceeds 8 MiB.');
    const chunks = []; let total = 0;
    while (true) {
      const chunk = Buffer.allocUnsafe(Math.min(64 * 1024, MAX_TRANSCRIPT_BYTES + 1 - total));
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, total);
      if (!bytesRead) break;
      total += bytesRead;
      if (total > MAX_TRANSCRIPT_BYTES) throw new Error('The subtitle file grew beyond 8 MiB while reading.');
      chunks.push(chunk.subarray(0, bytesRead));
    }
    const bytes = Buffer.concat(chunks, total);
    if (signature(await handle.stat({ bigint: true })) !== signature(before)) throw new Error('The subtitle file changed while reading.');
    inside(root, path);
    return bytes;
  } finally { await handle.close(); }
}

/** An embedded receipt travels with the VTT; changing its text invalidates only machine reuse, never deletes it. */
export function transcriptReceipt(body) {
  const index = body.lastIndexOf(`\n${MARKER}`);
  if (index < 0) return { state: 'unverified', receipt: null, body };
  try {
    const record = body.slice(index + 1 + MARKER.length).trim();
    if (record.length > 8192 || !/^[A-Za-z0-9_-]+$/.test(record)) throw new Error('invalid receipt');
    const receipt = JSON.parse(Buffer.from(record, 'base64url').toString('utf8'));
    if (receipt.profile !== TRANSCRIPT_PROFILE || !/^[a-f0-9]{64}$/.test(receipt.source?.sha256 ?? '')
        || !Number.isSafeInteger(receipt.source.bytes) || receipt.source.bytes < 0 || typeof receipt.source.src !== 'string'
        || !['asr', 'tts', 'manual', 'translation'].includes(receipt.origin)
        || receipt.origin === 'asr' && !/^[a-f0-9]{64}$/.test(receipt.policy ?? '')
        || receipt.translation !== undefined && (receipt.origin !== 'translation'
          || !/^[a-f0-9]{64}$/.test(receipt.policy ?? '')
          || !/^[a-f0-9]{64}$/.test(receipt.translation?.source_transcript_sha256 ?? '')
          || !/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(receipt.translation?.language ?? ''))) throw new Error('invalid receipt');
    const original = body.slice(0, index);
    return { state: receipt.body_sha256 === transcriptDigest(original) ? 'certified' : 'edited', receipt, body: original };
  } catch { return { state: 'unverified', receipt: null, body }; }
}
export function withTranscriptReceipt(body, source, origin, policy, translation) {
  const receipt = { profile: TRANSCRIPT_PROFILE, source, origin, ...(policy ? { policy } : {}), ...(translation ? { translation } : {}), body_sha256: transcriptDigest(body) };
  return `${body}\n${MARKER}${Buffer.from(JSON.stringify(receipt)).toString('base64url')}\n`;
}

/** Equal bytes alone do not certify a different source path; filesystem aliases may match. */
export async function transcriptSourceMatches(root, current, recorded) {
  if (same(current.source, recorded)) return true;
  const canonical = await realpath(inside(root, recorded.src)).catch(() => null);
  return current.source.sha256 === recorded.sha256 && current.source.bytes === recorded.bytes && canonical === current.canonical;
}

/** A fresh hash is mandatory at paid-cache boundaries; display code may still read editable words without certification. */
export async function transcriptFreshness(root, src, path, { source, policy, signal } = {}) {
  const bytes = await readTranscriptBytes(root, path);
  if (bytes === null) return { state: 'missing', digest: null, receipt: null };
  const parsed = transcriptReceipt(bytes.toString('utf8')), digest = transcriptDigest(bytes);
  if (parsed.state !== 'certified') return { state: parsed.state, digest, receipt: parsed.receipt };
  const current = source ?? await inspectTranscriptSource(root, src, signal);
  // Existing receipts may name a case/symlink alias of this exact file.
  if (!await transcriptSourceMatches(root, current, parsed.receipt.source)) return { state: 'source-changed', digest, receipt: parsed.receipt };
  if (policy && parsed.receipt.origin === 'asr' && parsed.receipt.policy !== policy) return { state: 'policy-changed', digest, receipt: parsed.receipt };
  return { state: 'current', digest, receipt: parsed.receipt };
}

async function ownerOf(directory) {
  const info = await lstat(directory, { bigint: true }).catch(() => null);
  if (!info?.isDirectory() || await realpath(directory) !== join(await realpath(dirname(directory)), basename(directory))) return null;
  const marker = join(directory, 'owner.json'), file = await lstat(marker).catch(() => null);
  if (!file?.isFile() || file.size > 2048) return null;
  let handle, owner;
  try {
    handle = await open(marker, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const actual = await handle.stat();
    if (!actual.isFile() || actual.size > 2048) return null;
    const buffer = Buffer.alloc(2049), { bytesRead } = await handle.read(buffer);
    if (bytesRead > 2048) return null;
    owner = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8'));
  } catch { return null; }
  finally { await handle?.close(); }
  return owner?.profile === INPUT_PROFILE && owner.directory === directoryIdentity(info) && Number.isSafeInteger(owner.pid)
    && owner.pid > 0 && owner.pid < 2 ** 31 && /^[0-9a-f-]{36}$/.test(owner.token ?? '') && /^source\.[a-z0-9]{1,8}$/.test(owner.input ?? '') ? owner : null;
}
async function eraseOwned(directory, owner) {
  if (JSON.stringify(await ownerOf(directory)) !== JSON.stringify(owner)) throw new Error('ASR temporary directory ownership changed; preserved it.');
  const expected = new Set(['owner.json', owner.input, `speech${extname(owner.input)}`]);
  const files = await readdir(directory, { withFileTypes: true });
  if (files.some(file => !expected.has(file.name) || !file.isFile())) throw new Error('ASR temporary directory has unknown files; preserved it.');
  for (const file of files.sort((a, b) => Number(a.name === 'owner.json') - Number(b.name === 'owner.json'))) {
    if (directoryIdentity(await lstat(directory, { bigint: true })) !== owner.directory) throw new Error('ASR temporary directory identity changed; preserved it.');
    await unlink(join(directory, file.name));
  }
  await rmdir(directory);
}
export async function recoverTranscriptInputs() {
  const home = await realpath(tmpdir());
  for (const file of await readdir(home, { withFileTypes: true })) {
    if (!file.isDirectory() || !file.name.startsWith(PREFIX)) continue;
    const directory = join(home, file.name), owner = await ownerOf(directory);
    if (!owner) continue;
    let dead = false;
    try { process.kill(owner.pid, 0); } catch (error) { dead = error?.code === 'ESRCH'; }
    if (dead) await eraseOwned(directory, owner).catch(() => {});
  }
}
export async function freezeTranscriptInput(root, src, baseline, signal) {
  await recoverTranscriptInputs();
  const directory = await mkdtemp(join(await realpath(tmpdir()), PREFIX));
  const extension = extname(src).slice(1).toLowerCase(), input = `source.${/^[a-z0-9]{1,8}$/.test(extension) ? extension : 'bin'}`;
  const owner = { profile: INPUT_PROFILE, directory: directoryIdentity(await lstat(directory, { bigint: true })), pid: process.pid, token: randomUUID(), input };
  await writeFile(join(directory, 'owner.json'), JSON.stringify(owner), { flag: 'wx', mode: 0o600 });
  try {
    const destination = await open(join(directory, input), 'wx', 0o600);
    try {
      const copied = await readSource(root, src, signal, destination);
      if (!same(copied.source, baseline.source) || copied.canonical !== baseline.canonical || copied.signature !== baseline.signature) throw new Error('The recording changed before it could be frozen.');
      await destination.sync();
    } finally { await destination.close(); }
    return { path: join(directory, input), speechPath: join(directory, `speech${extname(input)}`), cleanup: () => eraseOwned(directory, owner) };
  } catch (error) { await eraseOwned(directory, owner); throw error; }
}
