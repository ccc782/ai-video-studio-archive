// ADuDir: bounded content versions identify small source-file echoes, never media or a whole workspace scan.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { inside } from './files.mjs';

export const fileVersion = text => text === null ? null : createHash('sha256').update(text).digest('hex');
const MAX_FILE = 5 * 1024 * 1024, MAX_BATCH = 16 * 1024 * 1024;

/** Unknown, large, linked, changing or unreadable entries have no version: consumers must invalidate them. */
export async function changedFileVersions(root, paths) {
  const versions = Object.create(null);
  let remaining = MAX_BATCH;
  for (const relative of paths.slice(0, 64)) {
    if (!/\.(?:[cm]?js|json|html?|css|vtt|svg|txt)$/i.test(relative)) continue;
    let handle;
    try {
      // ADuDir: reuse the existing no-link sidecar boundary for this exact editor-only file, never arbitrary .film entries.
      const locate=relative==='.adudir-motion/subtitles.json'?(await import('./adudir-sidecars.mjs')).sidecarFile:inside;
      const file = locate(root, relative);
      try { handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); }
      catch (error) { if (error.code === 'ENOENT') versions[relative] = null; continue; }
      const before = await handle.stat({ bigint: true });
      if (!before.isFile() || before.size > BigInt(Math.min(MAX_FILE, remaining))) continue;
      const size = Number(before.size), bytes = Buffer.alloc(size + 1);
      remaining -= size;
      let read = 0;
      while (read < bytes.length) {
        const part = await handle.read(bytes, read, bytes.length - read, read);
        if (!part.bytesRead) break;
        read += part.bytesRead;
      }
      const after = await handle.stat({ bigint: true });
      locate(root, relative); // Recheck containment after IO as well.
      const current = await lstat(file, { bigint: true });
      if (current.isFile() && current.dev === after.dev && current.ino === after.ino && current.size === after.size && current.mtimeNs === after.mtimeNs && current.ctimeNs === after.ctimeNs
        && read === size && before.size === after.size && before.mtimeNs === after.mtimeNs && before.ctimeNs === after.ctimeNs) versions[relative] = fileVersion(bytes.subarray(0, read));
    } catch { /* No trustworthy version: still deliver the original file event. */ }
    finally { await handle?.close().catch(() => {}); }
  }
  return versions;
}
