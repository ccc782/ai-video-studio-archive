// ADuDir: what identifies footage the person linked from where it is (media-links.mjs) without reading all of it: its
// size, and the hash of its size and its first and last 8 MiB. The export snapshot checks it on every export; a saved
// .motion keeps it for each link, so reopening knows the file is the same one (electron/motion-editor/linked-media.ts).
import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';

export const LINKED_SAMPLE_BYTES = 8 * 1024 ** 2;
/** The kinds of file a link may lead to: video, sound, pictures. */
export const LINKED_MEDIA = /\.(mov|mp4|m4v|mkv|webm|avi|mts|m2ts|mxf|mp3|wav|m4a|aac|flac|ogg|oga|opus|aif|aiff|png|jpe?g|webp|avif|gif|bmp|heic|heif|tiff?)$/i;

/**
 * The hash of a file's size and its first and last LINKED_SAMPLE_BYTES (the whole file when it is no longer than both).
 * @param {string} file @param {number} size @param {AbortSignal} [signal] @returns {Promise<string>}
 */
export async function linkedSample(file, size, signal) {
  const hash = createHash('sha256').update(`${size}\0`);
  const handle = await open(file, 'r');
  try {
    const whole = size <= 2 * LINKED_SAMPLE_BYTES;
    for (const at of whole ? [0] : [0, size - LINKED_SAMPLE_BYTES]) {
      signal?.throwIfAborted();
      const want = whole ? size : LINKED_SAMPLE_BYTES;
      const buffer = Buffer.alloc(want);
      const { bytesRead } = await handle.read(buffer, 0, want, at);
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally { await handle.close(); }
  return hash.digest('hex');
}
